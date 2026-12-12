import { describe, expect, it } from 'vitest';
import { ELITE, MAINT_ROW, ZONES, ZONE_BOSSES, ZONE_ROWS, choices, makeZone, nodeLevel } from './map';
import { BOSS_ARENA, BOSS_HP_BUFF, ENEMIES, WORLD_H, WORLD_W, WaveDirector, bossHpBuff, hpScale } from './waves';
import { Game } from './game';
import { Board } from './board';
import { NO_MODS, fieldMods } from './mutations';

(globalThis as unknown as { window: object }).window ??= { devicePixelRatio: 1 };

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('zone map', () => {
  it('has 2~3 nodes per row, a boss at the top, and every node reachable from the first row', () => {
    for (let seed = 1; seed <= 50; seed++) {
      for (let zone = 0; zone < ZONES; zone++) {
        const map = makeZone(zone, seeded(seed));
        expect(ZONE_BOSSES[zone]).toContain(map.boss);
        for (let row = 0; row < ZONE_ROWS; row++) {
          const line = map.nodes.filter((n) => n.row === row);
          expect(line.length).toBeGreaterThanOrEqual(2);
          expect(line.length).toBeLessThanOrEqual(3);
          for (const n of line) expect(n.next.length).toBeGreaterThan(0);
        }
        expect(map.nodes.filter((n) => n.kind === 'boss')).toHaveLength(1);
        // 첫 두 줄은 모두 전투, MAINT_ROW 줄에 정비, 보스 앞 줄에 휴식.
        expect(map.nodes.filter((n) => n.row === 0).every((n) => n.kind === 'fight')).toBe(true);
        expect(map.nodes.filter((n) => n.row === 1).every((n) => n.kind === 'fight')).toBe(true);
        // 정예는 지금 지도에 나오지 않는다. 변이는 전투 칸에만, 보상은 변이가 있을 때만.
        expect(map.nodes.some((n) => n.kind === 'elite')).toBe(false);
        for (const n of map.nodes) {
          if (n.kind !== 'fight') expect(n.mutations).toHaveLength(0);
          if (n.kind === 'fight') expect(n.reward !== null).toBe(n.mutations.length > 0);
          expect(new Set(n.mutations).size).toBe(n.mutations.length);
        }
        expect(map.nodes.some((n) => n.row === MAINT_ROW && n.kind === 'maint')).toBe(true);
        expect(map.nodes.some((n) => n.row === ZONE_ROWS - 1 && n.kind === 'rest')).toBe(true);
        // 모든 칸에 갈 수 있다.
        const seen = new Set<number>();
        let front = choices(map, null);
        while (front.length) {
          for (const n of front) seen.add(n.id);
          front = [...new Set(front.flatMap((n) => n.next))].map((id) => map.nodes[id]);
        }
        expect(seen.size).toBe(map.nodes.length);
        // id는 배열 위치와 같다.
        map.nodes.forEach((n, i) => expect(n.id).toBe(i));
      }
    }
  });

  it('maps rows to old wave levels, ending on wave 20', () => {
    expect(nodeLevel(0, 0)).toBe(1);
    expect(nodeLevel(0, ZONE_ROWS)).toBe(6);
    expect(nodeLevel(ZONES - 1, ZONE_ROWS)).toBe(20);
    for (let row = 1; row <= ZONE_ROWS; row++) expect(nodeLevel(0, row)).toBeGreaterThanOrEqual(nodeLevel(0, row - 1));
  });
});

describe('map fights', () => {
  const canvas = {
    width: 0,
    height: 0,
    getBoundingClientRect: () => ({ width: 1000, height: 600 }),
    getContext: () => ({ setTransform() {} }),
  } as unknown as HTMLCanvasElement;
  const input = { move: () => ({ x: 0, y: 0 }), joy: null, joyRadius: 50 } as never;

  it('keeps hp between fights, makes elites tougher and richer', () => {
    const d = new WaveDirector(seeded(3));
    const g = new Game(canvas, input, new Board(3, 3), d);
    g.hp = 40;
    d.startFight(3, g, { elite: true, title: '정예' });
    expect(g.hp).toBe(40);
    const foe = d.spawn('grunt', 100, 100, g);
    expect(foe.maxHp).toBeCloseTo(ENEMIES.grunt.hp * hpScale(3) * ELITE.hp);
    let gold = 0;
    d.onGold = (n) => (gold += n);
    d.startFight(3, g, { title: '전투' });
    d.spawn('grunt', 100, 100, g);
    expect(d.hpMul).toBe(1);
    expect(gold).toBe(0);
  });

  it('applies field mutations to enemies, damage taken, speed and range, then clears them', () => {
    const board = new Board(3, 3);
    const d = new WaveDirector(seeded(3));
    const g = new Game(canvas, input, board, d);
    d.startFight(3, g, { title: '전투', mods: fieldMods(['tough', 'fierce', 'swift', 'overload']) });
    const foe = d.spawn('grunt', 100, 100, g);
    expect(foe.maxHp).toBeCloseTo(ENEMIES.grunt.hp * hpScale(3) * 1.3);
    expect(g.speedFactor(foe)).toBeCloseTo(1.2);
    expect(board.loadExtra).toBe(1);
    g.hp = 100;
    g.hurtPlayer(10);
    expect(g.hp).toBeCloseTo(87);
    g.setField(NO_MODS);
    expect(board.loadExtra).toBe(0);
    // 재생·보호막·좁은 전장.
    const wide = g.worldW;
    d.startFight(3, g, { title: '전투', mods: fieldMods(['regen', 'shield', 'narrow']) });
    expect(g.worldW).toBe(Math.round(wide * 0.6));
    const tough = d.spawn('grunt', 100, 100, g);
    expect(tough.shield).toBe(1);
    const hit = (g as unknown as { damage(d: unknown, n: number, c: string, s: string, t: string): number }).damage.bind(g);
    expect(hit(tough, 5, '#fff', '', '시험')).toBe(0);
    expect(tough.shield).toBe(0);
    expect(hit(tough, 5, '#fff', '', '시험')).toBeCloseTo(5);
    tough.hp = tough.maxHp / 2;
    (g as unknown as { tickDots(dt: number): void }).tickDots(1);
    expect(tough.hp).toBeCloseTo(tough.maxHp * 0.53);
    g.setField(NO_MODS);
    expect(g.worldW).toBe(wide);
    expect(g.speedFactor(foe)).toBe(1);
  });

  it('shrinks the map for boss fights, the crusher least', () => {
    const d = new WaveDirector(seeded(3));
    const g = new Game(canvas, input, new Board(3, 3), d);
    d.startFight(3, g, { title: '전투' });
    expect([g.worldW, g.worldH]).toEqual([WORLD_W, WORLD_H]);
    for (const boss of ['core', 'crusher', 'fortress', 'mother'] as const) {
      d.startFight(6, g, { boss, title: '보스' });
      expect(g.worldW).toBe(Math.round(WORLD_W * BOSS_ARENA[boss]));
      expect(BOSS_ARENA[boss]).toBeLessThan(1);
      if (boss !== 'crusher') expect(BOSS_ARENA[boss]).toBeLessThan(BOSS_ARENA.crusher);
    }
    d.startFight(7, g, { title: '전투' });
    expect(g.worldW).toBe(WORLD_W);
  });

  it('skips the current fight with the hidden developer command', () => {
    const d = new WaveDirector(seeded(3));
    const g = new Game(canvas, input, new Board(3, 3), d);
    let cleared = 0;
    let gold = 0;
    d.onClear = () => cleared++;
    d.onGold = (n) => (gold += n);
    expect(d.skip(g)).toBe(false);
    d.startFight(3, g, { boss: 'core', title: '보스' });
    expect(d.skip(g)).toBe(true);
    expect(cleared).toBe(1);
    expect(gold).toBeGreaterThan(0);
    expect(d.skip(g)).toBe(false);
  });

  it('interpolates boss hp buff between known waves', () => {
    expect(bossHpBuff(5)).toBe(BOSS_HP_BUFF[5]);
    expect(bossHpBuff(6)).toBeCloseTo(BOSS_HP_BUFF[5] + (BOSS_HP_BUFF[10] - BOSS_HP_BUFF[5]) / 5);
    expect(bossHpBuff(13)).toBeGreaterThan(BOSS_HP_BUFF[10]);
    expect(bossHpBuff(13)).toBeLessThan(BOSS_HP_BUFF[15]);
  });
});
