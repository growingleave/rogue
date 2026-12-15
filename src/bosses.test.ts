import { describe, expect, it } from 'vitest';
import { Board } from './board';
import { BOSSES, BOSS_OF_WAVE, BOSS_TESTS, beamDist, isBossKind, type BossKind } from './bosses';
import { Game, PLAYER_RADIUS } from './game';
import { BOSS_HP_BUFF, CROWD_LEVELS, CROWD_SIZE, ENEMIES, WaveDirector, hpScale } from './waves';

(globalThis as unknown as { window: object }).window ??= { devicePixelRatio: 1 };

let seed = 7;
const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function setup(kind: BossKind) {
  const board = new Board(3, 3);
  const canvas = {
    width: 0,
    height: 0,
    getBoundingClientRect: () => ({ width: 1000, height: 600 }),
    getContext: () => ({ setTransform() {} }),
  } as unknown as HTMLCanvasElement;
  const d = new WaveDirector(rng);
  const game = new Game(canvas, { move: () => ({ x: 0, y: 0 }), joy: null, joyRadius: 50 } as never, board, d);
  game.showDamage = false;
  game.resetPlayer();
  game.onDeath = () => (game.hp = game.maxHp);
  const wave = BOSS_TESTS.find(([k]) => k === kind)![1];
  d.startBossTest(kind, wave, game);
  const step = (s: number) => {
    for (let i = 0; i < s * 60; i++) game.update(1 / 60);
  };
  const boss = () => game.foes.find((f) => f.kind === kind && !f.dead)!;
  return { game, d, step, boss };
}

describe('bosses', () => {
  it('has a different boss on each boss wave', () => {
    expect(Object.values(BOSS_OF_WAVE).sort()).toEqual(['core', 'crusher', 'fortress', 'mother']);
    expect(isBossKind('mother')).toBe(true);
    expect(isBossKind('grunt')).toBe(false);
  });

  for (const kind of ['core', 'crusher', 'fortress', 'mother', 'diver', 'lancer'] as BossKind[]) {
    it(`${kind} spawns in a boss test and attacks the player`, () => {
      const { game, step, boss } = setup(kind);
      step(1.5);
      expect(boss()).toBeTruthy();
      let hurt = 0;
      const real = game.hurtPlayer.bind(game);
      game.hurtPlayer = (n: number) => {
        hurt += n;
        real(n);
      };
      step(20);
      expect(hurt, kind).toBeGreaterThan(0);
    });
  }

  it('spawns the boss in the middle of the map, stepping aside only if the player stands there', () => {
    const { game, d, step, boss } = setup('core');
    step(1.5);
    let b = boss();
    expect(Math.hypot(b.x - game.worldW / 2, b.y - game.worldH / 2)).toBeLessThanOrEqual(115);
    expect(Math.hypot(b.x - game.player.x, b.y - game.player.y)).toBeGreaterThanOrEqual(109);
    game.player.x = 100;
    game.player.y = 100;
    d.startBossTest('fortress', 15, game);
    step(1.5);
    b = game.foes.find((f) => f.kind === 'fortress' && !f.dead)!;
    expect(Math.hypot(b.x - game.worldW / 2, b.y - game.worldH / 2)).toBeLessThan(25);
  });

  it('moves to the next phase below 66% and 33% health', () => {
    const { game, d, step, boss } = setup('core');
    step(1.5);
    const b = boss();
    b.hp = b.maxHp * 0.6;
    step(0.1);
    expect(d.bosses.brains.get(b.id)!.phase).toBe(2);
    b.hp = b.maxHp * 0.3;
    step(0.1);
    expect(d.bosses.brains.get(b.id)!.phase).toBe(3);
    expect(game.foes.length).toBeGreaterThan(0);
  });

  it('core moves each ring gap 30 to 60 degrees from the player direction, then from the previous gap', () => {
    const { game, d, step, boss } = setup('core');
    step(1.5);
    const b = boss();
    b.hp = b.maxHp * 0.6;
    const br = d.bosses.brains.get(b.id)!;
    const diff = (a: number, c: number) => Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c)));
    let prev: number | null = null;
    let checked = 0;
    for (let i = 0; i < 12 * 60; i++) {
      const was = br.state;
      const p = game.player;
      const toward = Math.atan2(p.y - b.y, p.x - b.x);
      step(1 / 60);
      if (br.state === 'ringwarn' && was !== 'ringwarn') {
        expect(diff(br.gap, toward)).toBeLessThanOrEqual(Math.PI / 3 + 0.05);
        expect(diff(br.gap, toward)).toBeGreaterThanOrEqual(Math.PI / 6 - 0.05);
        prev = br.gap;
        checked++;
      } else if (br.state === 'ringwarn' && prev !== null && br.gap !== prev) {
        expect(diff(br.gap, prev)).toBeLessThanOrEqual(Math.PI / 3 + 1e-6);
        expect(diff(br.gap, prev)).toBeGreaterThanOrEqual(Math.PI / 6 - 1e-6);
        prev = br.gap;
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(3);
  });

  it('crusher stops before the wall, and only its charged dash leaves a shockwave', () => {
    const { game, d, step, boss } = setup('crusher');
    step(1.5);
    const b = boss();
    const br = d.bosses.brains.get(b.id)!;
    let dashes = 0;
    let ringsBeforeHeavy = 0;
    let heavyRing = false;
    for (let i = 0; i < 20 * 60 && !heavyRing; i++) {
      const was = br.state;
      step(1 / 60);
      if (was === 'dash' && br.state !== 'dash') {
        dashes++;
        expect(Math.min(b.x, b.y, game.worldW - b.x, game.worldH - b.y)).toBeGreaterThanOrEqual(b.r + 29);
      }
      const rings = d.bosses.hazards.filter((h) => h.kind === 'ring').length;
      if (rings && !br.heavy) ringsBeforeHeavy++;
      if (rings && br.heavy) heavyRing = true;
    }
    expect(dashes).toBe(3);
    expect(ringsBeforeHeavy).toBe(0);
    expect(heavyRing).toBe(true);
  });

  it('crusher phase 2 dashes four times with short re-aims, then charges at the player', () => {
    const { d, step, boss } = setup('crusher');
    step(1.5);
    const b = boss();
    b.hp = b.maxHp * 0.5;
    const br = d.bosses.brains.get(b.id)!;
    let i = 0;
    for (; i < 10 * 60 && br.quick === 0; i++) step(1 / 60);
    expect(br.quick).toBe(4);
    let dashes = 0;
    for (; i < 20 * 60 && br.state !== 'charge'; i++) {
      const was = br.state;
      step(1 / 60);
      if (was === 'dash' && br.state !== 'dash') dashes++;
    }
    expect(dashes).toBe(4);
    let ring = false;
    for (; i < 20 * 60 && br.state !== 'stun'; i++) {
      step(1 / 60);
      ring ||= d.bosses.hazards.some((h) => h.kind === 'ring');
    }
    expect(br.heavy).toBe(true);
    expect(ring).toBe(true);
  });

  it('the quick-dash clone dashes three times in a row like crusher phase 2', () => {
    const { game, d, step, boss } = setup('mother');
    step(1.5);
    const kill = (f: unknown) => (game as unknown as { hurtFoe: (f: unknown, n: number) => void }).hurtFoe(f, 1e9);
    kill(boss());
    step(0.1);
    for (const f of game.foes.filter((f) => f.kind === 'clone' && !f.dead)) kill(f);
    step(0.1);
    const c = game.foes.find((f) => !f.dead && d.bosses.brains.get(f.id)?.role === 4)!;
    const br = d.bosses.brains.get(c.id)!;
    let i = 0;
    for (; i < 10 * 60 && br.state !== 'wind'; i++) step(1 / 60);
    expect(br.t).toBeGreaterThan(0.5);
    let dashes = 0;
    for (; i < 20 * 60 && br.state !== 'walk'; i++) {
      const was = br.state;
      step(1 / 60);
      if (was === 'dash' && br.state !== 'dash') dashes++;
    }
    expect(dashes).toBe(3);
  });

  it('the last clone left refills its health and uses all four abilities', () => {
    const { game, d, step, boss } = setup('mother');
    step(1.5);
    const kill = (f: unknown) => (game as unknown as { hurtFoe: (f: unknown, n: number) => void }).hurtFoe(f, 1e9);
    kill(boss());
    step(0.1);
    for (const f of game.foes.filter((f) => f.kind === 'clone' && !f.dead)) kill(f);
    step(0.1);
    const four = game.foes.filter((f) => f.kind === 'clone' && !f.dead);
    const last = four.find((f) => d.bosses.brains.get(f.id)!.role === 3)!;
    last.hp = 1;
    for (const f of four) if (f !== last) kill(f);
    step(0.1);
    const br = d.bosses.brains.get(last.id)!;
    expect(br.enraged).toBe(true);
    expect(last.hp).toBe(last.maxHp);
    const seen = new Set<string>();
    const modes = new Set<number>();
    let dashes = 0;
    for (let i = 0; i < 20 * 60; i++) {
      const was = br.state;
      step(1 / 60);
      seen.add(br.state);
      modes.add(br.fz!.mode);
      if (was === 'dash' && br.state !== 'dash') dashes++;
      game.hp = game.maxHp;
    }
    expect(seen.has('dash')).toBe(true);
    expect(seen.has('leap')).toBe(true);
    expect(dashes).toBeGreaterThanOrEqual(3);
    expect([...modes].sort()).toEqual([0, 1]);
    // 돌진과 내려찍기 사이에 쉬는 시간이 없다: 다음 예고가 바로 시작되고, 그동안에도 탄을 쏜다.
    let gap = 0;
    let longest = 0;
    let shotsWhileMoving = 0;
    for (let i = 0; i < 15 * 60; i++) {
      const before = game.enemyBullets.length;
      step(1 / 60);
      if (br.state === 'walk' || br.state === 'rest') gap++;
      else gap = 0;
      longest = Math.max(longest, gap);
      if ((br.state === 'dash' || br.state === 'leap' || br.state === 'wind') && game.enemyBullets.length > before) shotsWhileMoving++;
      game.hp = game.maxHp;
    }
    expect(longest).toBeLessThanOrEqual(2);
    expect(shotsWhileMoving).toBeGreaterThan(5);
  });

  it('fortress artillery centers are at least one radius apart', () => {
    const { d, step } = setup('fortress');
    let pairs = 0;
    for (let k = 0; k < 40; k++) {
      step(0.5);
      const zones = d.bosses.hazards.filter((h) => h.kind === 'zone') as { x: number; y: number; r: number; warn: number }[];
      const fresh = zones.filter((z) => z.warn > 1.1 - 0.5);
      for (let i = 0; i < fresh.length; i++)
        for (let j = i + 1; j < fresh.length; j++) {
          pairs++;
          expect(Math.hypot(fresh[i].x - fresh[j].x, fresh[i].y - fresh[j].y)).toBeGreaterThanOrEqual(fresh[i].r);
        }
    }
    expect(pairs).toBeGreaterThan(20);
  });

  it('fortress fires 5 artillery circles, two beams from phase 2, and an endless reversing beam in phase 3', () => {
    const { d, step, boss } = setup('fortress');
    step(3);
    expect(d.bosses.hazards.filter((h) => h.kind === 'zone').length).toBeGreaterThanOrEqual(5);
    boss().hp = boss().maxHp * 0.5;
    step(3);
    const beams = () => d.bosses.hazards.filter((h) => h.kind === 'beam');
    expect(beams()).toHaveLength(2);
    boss().hp = boss().maxHp * 0.2;
    step(6);
    const b = beams()[0] as Extract<(typeof d.bosses.hazards)[number], { kind: 'beam' }>;
    expect(b.turn).toBeTruthy();
    const spin = b.spin;
    let paused = false;
    for (let i = 0; i < 8 * 60 && b.spin === spin; i++) {
      step(1 / 60);
      if (b.turn!.paused) {
        paused = true;
        const a = b.angle;
        step(1 / 60);
        if (b.turn!.paused) expect(b.angle).toBe(a);
      }
    }
    expect(paused).toBe(true);
    expect(b.spin).toBe(-spin);
    expect(beams()).toContain(b);
  });

  it('mother splits into two on death, each splits again into four different bosses, and the fight ends when all are down', () => {
    const { game, d, step, boss } = setup('mother');
    let cleared = 0;
    d.onClear = () => cleared++;
    step(1.5);
    const m = boss();
    const scale = m.maxHp / BOSSES.mother.hp;
    expect(BOSSES.mother.hp).toBe(400);
    // 체력이 줄어도 단계로는 분열하지 않는다.
    m.hp = m.maxHp * 0.2;
    step(0.1);
    const clones = () => game.foes.filter((f) => f.kind === 'clone' && !f.dead);
    expect(clones()).toHaveLength(0);
    const kill = (f: unknown) => (game as unknown as { hurtFoe: (f: unknown, n: number) => void }).hurtFoe(f, 1e9);
    kill(m);
    step(0.1);
    expect(clones()).toHaveLength(2);
    expect(clones()[0].maxHp).toBeCloseTo(400 * scale);
    expect(cleared).toBe(0);
    for (const c of clones()) kill(c);
    step(0.1);
    const last = clones();
    expect(last).toHaveLength(4);
    expect(last[0].maxHp).toBeCloseTo(300 * scale);
    expect(last.map((f) => d.bosses.brains.get(f.id)!.role).sort()).toEqual([2, 3, 4, 5]);
    step(6);
    expect(cleared).toBe(0);
    for (const c of clones()) kill(c);
    step(0.1);
    expect(cleared).toBe(1);
  });

  it('diver is only in the boss test for now, at zone 2 level', () => {
    expect(BOSS_TESTS).toContainEqual(['diver', 20]);
    expect(Object.values(BOSS_OF_WAVE)).not.toContain('diver');
  });

  it('lancer is only in the boss test for now', () => {
    expect(BOSS_TESTS).toContainEqual(['lancer', 20]);
    expect(Object.values(BOSS_OF_WAVE)).not.toContain('lancer');
  });

  type Spear = { kind: 'spear'; owner: number; x: number; y: number; angle: number; state: string; group: number; tx: number; ty: number };
  const spears = (d: WaveDirector) => d.bosses.hazards.filter((h) => h.kind === 'spear') as unknown as Spear[];

  it('lancer shows the spear paths before each throw, then throws along them; throws come 0.5s apart', () => {
    const { game, d, step, boss } = setup('lancer');
    step(1.5);
    const b = boss();
    const br = d.bosses.brains.get(b.id)!;
    game.player.x = b.x - 300;
    game.player.y = b.y;
    let guard = 0;
    while (br.state !== 'throw' && guard++ < 600) step(1 / 60);
    br.count = 2;
    const aims = () => d.bosses.hazards.filter((h) => h.kind === 'aim') as { angle: number; life: number }[];
    while (aims().length === 0 && guard++ < 1200) step(1 / 60);
    const shown = aims().map((h) => h.angle);
    expect(shown.length).toBe(3);
    expect(spears(d).length).toBe(0);
    // 예고 중에 플레이어가 옮겨도 예고한 방향 그대로 던진다.
    game.player.y = b.y + 300;
    let t = 0;
    while (spears(d).length === 0 && guard++ < 1200) {
      step(1 / 60);
      t += 1 / 60;
    }
    expect(t).toBeGreaterThan(0.4);
    expect(spears(d).map((h) => h.angle)).toEqual(shown);
    t = 0;
    while (spears(d).length === 3 && guard++ < 1200) {
      step(1 / 60);
      t += 1 / 60;
    }
    expect(spears(d).length).toBe(6);
    expect(t).toBeLessThan(0.6);
  });

  it('lancer phase 1 throws 3 spears 30 degrees apart that fly a set distance and stay stuck in the ground', () => {
    const { game, d, step, boss } = setup('lancer');
    step(1.5);
    const b = boss();
    const br = d.bosses.brains.get(b.id)!;
    game.player.x = b.x - 500;
    game.player.y = b.y;
    let guard = 0;
    while (br.state !== 'throw' && guard++ < 600) step(1 / 60);
    while (spears(d).length === 0 && guard++ < 1200) step(1 / 60);
    const s0 = spears(d);
    expect(s0.length).toBe(3);
    const angles = s0.map((h) => h.angle).sort((x, y) => x - y);
    expect(angles[1] - angles[0]).toBeCloseTo(Math.PI / 6);
    expect(angles[2] - angles[1]).toBeCloseTo(Math.PI / 6);
    const sx = s0[0].x;
    const sy = s0[0].y;
    step(3);
    const first = spears(d).slice(0, 3);
    expect(first.every((h) => h.state === 'stuck')).toBe(true);
    // 첫 프레임에 이미 조금 날아간 자리에서 잰다. 다 날아가거나 벽에 닿으면 박힌다.
    for (const h of first) {
      const flown = Math.hypot(h.x - sx, h.y - sy);
      const wall = h.x <= 5 || h.y <= 5 || h.x >= game.worldW - 5 || h.y >= game.worldH - 5;
      expect(flown).toBeLessThanOrEqual(860);
      expect(wall || flown > 840).toBe(true);
    }
    // 회수 전까지는 사라지지 않는다.
    step(1.5);
    if (br.state !== 'recall') expect(first.every((h) => spears(d).includes(h) && h.state === 'stuck')).toBe(true);
  });

  it('lancer recalls the stuck spears after a warning once enough pile up, and they fly back to the boss', () => {
    const { game, d, step, boss } = setup('lancer');
    step(1.5);
    const b = boss();
    const br = d.bosses.brains.get(b.id)!;
    const real = game.hurtPlayer.bind(game);
    let hurt = 0;
    game.hurtPlayer = (n: number) => {
      hurt += n;
      real(n);
    };
    let guard = 0;
    while (br.state !== 'recall' && guard++ < 60 * 60) step(1 / 60);
    expect(br.state).toBe('recall');
    const warned = spears(d).filter((h) => h.state === 'warn');
    expect(warned.length).toBeGreaterThanOrEqual(12);
    expect(warned.every((h) => h.tx === b.x && h.ty === b.y)).toBe(true);
    // 플레이어를 돌아오는 길 한가운데에 세운다.
    const w = warned[0];
    game.player.x = (w.x + w.tx) / 2;
    game.player.y = (w.y + w.ty) / 2;
    hurt = 0;
    step(2.5);
    expect(spears(d).filter((h) => h.state === 'warn' || h.state === 'back').length).toBe(0);
    expect(spears(d).filter((h) => h.state === 'stuck').length).toBeLessThan(warned.length);
    expect(hurt).toBeGreaterThan(0);
  });

  it('lancer phase 2 throws 5 spears and flies up to sweep along warning lines', () => {
    const { game, d, step, boss } = setup('lancer');
    step(1.5);
    const b = boss();
    const br = d.bosses.brains.get(b.id)!;
    b.hp = b.maxHp * 0.6;
    step(0.05);
    expect(br.phase).toBe(2);
    let guard = 0;
    const n0 = spears(d).length;
    while (spears(d).length === n0 && guard++ < 60 * 10) step(1 / 60);
    expect(spears(d).length - n0).toBe(5);
    guard = 0;
    while (br.state !== 'lines' && guard++ < 60 * 30) step(1 / 60);
    expect(br.state).toBe('lines');
    expect(b.submerged).toBe(true);
    const lines = d.bosses.hazards.filter((h) => h.kind === 'skyline');
    expect(lines.length).toBeGreaterThanOrEqual(3);
    // 첫 선은 플레이어를 지난다. 그 위에 서 있으면 휩쓸 때 맞는다.
    const real = game.hurtPlayer.bind(game);
    let hurt = 0;
    game.hurtPlayer = (n: number) => {
      hurt += n;
      real(n);
    };
    guard = 0;
    while (br.state !== 'walk' && guard++ < 60 * 10) step(1 / 60);
    expect(hurt).toBeGreaterThan(0);
    expect(b.submerged).toBe(false);
    expect(d.bosses.hazards.filter((h) => h.kind === 'skyline').length).toBe(0);
  });

  it('lancer phase 3: invulnerable while throwing three 18-spear rings (turned 10 then 5 degrees), then recalls them ring by ring', () => {
    const { game, d, step, boss } = setup('lancer');
    step(1.5);
    const b = boss();
    const br = d.bosses.brains.get(b.id)!;
    b.hp = b.maxHp * 0.3;
    let guard = 0;
    while (br.state !== 'ring' && guard++ < 60 * 10) step(1 / 60);
    expect(br.state).toBe('ring');
    expect(b.submerged).toBe(true);
    const live = () => (game as unknown as { live(): unknown[] }).live().includes(b);
    expect(live()).toBe(false);
    // 던지기 전에 18개의 날아갈 길을 먼저 보여 준다.
    while (!d.bosses.hazards.some((h) => h.kind === 'aim') && guard++ < 60 * 10) step(1 / 60);
    expect(d.bosses.hazards.filter((h) => h.kind === 'aim').length).toBe(18);
    expect(spears(d).filter((h) => h.group > 0).length).toBe(0);
    while (br.state === 'ring' && guard++ < 60 * 20) step(1 / 60);
    const g1 = spears(d).filter((h) => h.group === 1);
    const g2 = spears(d).filter((h) => h.group === 2);
    const g3 = spears(d).filter((h) => h.group === 3);
    expect(g1.length).toBe(18);
    expect(g2.length).toBe(18);
    expect(g3.length).toBe(18);
    const norm = (a: number) => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const d0 = norm(g2[0].angle - g1[0].angle);
    expect(d0).toBeCloseTo(Math.PI / 18);
    expect(norm(g3[0].angle - g1[0].angle)).toBeCloseTo(Math.PI / 36);
    guard = 0;
    while (br.state !== 'recall' && guard++ < 60 * 10) step(1 / 60);
    expect(live()).toBe(true);
    // 먼저 던진 18개만 먼저 돌아온다.
    expect(spears(d).filter((h) => h.state === 'warn' && h.group === 1).length).toBe(18);
    expect(spears(d).filter((h) => h.group > 1 && h.state !== 'stuck').length).toBe(0);
    guard = 0;
    // 앞 묶음이 돌아오기 시작하고 잠깐 뒤, 앞 묶음이 다 돌아오기 전에 다음 묶음 경고가 뜬다.
    while (!spears(d).some((h) => h.group === 2 && h.state === 'warn') && guard++ < 60 * 10) step(1 / 60);
    expect(spears(d).some((h) => h.group === 1 && h.state === 'back')).toBe(true);
    while (spears(d).some((h) => h.group === 1) && guard++ < 60 * 10) step(1 / 60);
    step(1 / 60);
    expect(spears(d).filter((h) => h.group === 2 && (h.state === 'warn' || h.state === 'back')).length).toBe(18);
    guard = 0;
    while (spears(d).some((h) => h.group === 2) && guard++ < 60 * 10) step(1 / 60);
    step(1 / 60);
    expect(spears(d).filter((h) => h.group === 3 && (h.state === 'warn' || h.state === 'back')).length).toBe(18);
  });

  it('a boss test on a non-boss wave does not end when the wave time runs out', () => {
    const { d, step, boss } = setup('diver');
    let cleared = false;
    d.onClear = () => (cleared = true);
    step(50);
    expect(cleared).toBe(false);
    expect(d.active).toBe(true);
    expect(boss()).toBeTruthy();
  });

  it('diver: jumps in, waits as a shadow, chases faster than the player, pops out on touch, then a firing-only break', () => {
    const { game, d, step, boss } = setup('diver');
    step(1.5);
    const b = boss();
    const br = d.bosses.brains.get(b.id)!;
    const live = () => (game as unknown as { live(): unknown[] }).live().includes(b);
    const seen: string[] = [];
    let hiddenLive = false;
    let hideMoved = false;
    let hideAt: { x: number; y: number } | null = null;
    for (let i = 0; i < 12 * 60; i++) {
      const was = br.state;
      step(1 / 60);
      if (br.state !== was) seen.push(br.state);
      if (br.state === 'hidden' && was !== 'hidden') hideAt = { x: b.x, y: b.y };
      if (br.state === 'hidden' && hideAt && (b.x !== hideAt.x || b.y !== hideAt.y)) hideMoved = true;
      if (b.submerged && live()) hiddenLive = true;
    }
    expect(hiddenLive).toBe(false);
    expect(hideMoved).toBe(false);
    expect(seen.slice(0, 6)).toEqual(['leap', 'hidden', 'chase', 'rise', 'burst', 'rest']);
    expect(d.bosses.hazards.some((h) => h.kind === 'puddle')).toBe(false);
  });

  it('diver shadow catches a player running away, stops with a warning, and the pop-out can be dodged by walking away', () => {
    const { game, d, step, boss } = setup('diver');
    step(1.5);
    const b = boss();
    const br = d.bosses.brains.get(b.id)!;
    for (let i = 0; i < 5 * 60 && br.state !== 'chase'; i++) step(1 / 60);
    expect(br.state).toBe('chase');
    // 그림자에서 멀어지는 쪽으로 플레이어 속도로 달린다.
    let t = 0;
    for (; t < 4 && br.state === 'chase'; t += 1 / 60) {
      const a = Math.atan2(game.player.y - b.y, game.player.x - b.x);
      game.player.x = Math.min(Math.max(game.player.x + Math.cos(a) * 220 / 60, 20), game.worldW - 20);
      game.player.y = Math.min(Math.max(game.player.y + Math.sin(a) * 220 / 60, 20), game.worldH - 20);
      step(1 / 60);
    }
    expect(br.state).toBe('rise');
    // 닿은 자리에 예고 원이 뜨고, 그 자리에서 멈춘다.
    const z = d.bosses.hazards.find((h) => h.kind === 'zone') as { x: number; y: number; r: number; warn: number };
    expect(Math.hypot(z.x - game.player.x, z.y - game.player.y)).toBeLessThan(PLAYER_RADIUS + 5);
    expect(z.warn).toBeGreaterThan(0.5);
    // 예고 동안 한쪽으로 걸으면 피할 수 있다.
    let hurt = 0;
    const real = game.hurtPlayer.bind(game);
    game.hurtPlayer = (n: number) => {
      hurt += n;
      real(n);
    };
    game.enemyBullets = [];
    const away = game.player.x > game.worldW / 2 ? -1 : 1;
    for (let i = 0; i < 60 && br.state === 'rise'; i++) {
      game.player.x += (away * 220) / 60;
      step(1 / 60);
    }
    expect(Math.hypot(b.x - z.x, b.y - z.y)).toBeLessThan(1);
    expect(b.submerged).toBe(false);
    expect(Math.hypot(game.player.x - z.x, game.player.y - z.y)).toBeGreaterThan(z.r);
    expect(hurt).toBe(0);
  });

  it('diver phase 2 does it three times and leaves slowing puddles where it goes in and comes out', () => {
    const { game, d, step, boss } = setup('diver');
    step(1.5);
    const b = boss();
    b.hp = b.maxHp * 0.6;
    const br = d.bosses.brains.get(b.id)!;
    let leaps = 0;
    let rises = 0;
    const made = new Set<object>();
    for (let i = 0; i < 15 * 60 && br.state !== 'burst'; i++) {
      const was = br.state;
      step(1 / 60);
      for (const h of d.bosses.hazards) if (h.kind === 'puddle') made.add(h);
      if (br.state === 'leap' && was !== 'leap') leaps++;
      if (br.state === 'chase' && was !== 'chase') rises++;
    }
    expect(br.phase).toBe(2);
    expect(leaps).toBe(3);
    expect(rises).toBe(3);
    // 들어간 곳 3 + 나온 곳 3(웅덩이는 7초라 처음 것은 끝날 즈음 사라질 수 있다).
    expect(made.size).toBe(6);
    const puddles = d.bosses.hazards.filter((h) => h.kind === 'puddle');
    // 웅덩이에 서 있으면 느려진다.
    const q = puddles[puddles.length - 1] as { x: number; y: number };
    game.player.x = q.x;
    game.player.y = q.y;
    step(1 / 60);
    expect(game.slowUntil).toBeGreaterThan(game.time);
    expect(game.slowMul).toBeLessThan(1);
  });

  it('diver jumps all the way to where the player stands', () => {
    const { game, d, step, boss } = setup('diver');
    step(1.5);
    const br = d.bosses.brains.get(boss().id)!;
    for (let i = 0; i < 5 * 60 && br.state !== 'leap'; i++) step(1 / 60);
    const z = d.bosses.hazards.find((h) => h.kind === 'zone') as { x: number; y: number };
    expect(Math.hypot(z.x - game.player.x, z.y - game.player.y)).toBeLessThan(1);
  });

  it('diver phase 2 fires 5 shells one by one after the third pop-out; each lands, hurts and leaves a puddle', () => {
    const { game, d, step, boss } = setup('diver');
    step(1.5);
    const b = boss();
    b.hp = b.maxHp * 0.6;
    const br = d.bosses.brains.get(b.id)!;
    for (let i = 0; i < 15 * 60 && br.state !== 'shell'; i++) step(1 / 60);
    expect(br.state).toBe('shell');
    const shells = new Set<object>();
    const shotTimes: number[] = [];
    for (let i = 0; i < 6 * 60 && br.state === 'shell'; i++) {
      step(1 / 60);
      for (const h of d.bosses.hazards) {
        if (h.kind === 'shell' && !shells.has(h)) {
          shells.add(h);
          shotTimes.push(game.time);
          // 보스 자리에서 날아간다.
          expect(Math.hypot((h as { sx: number }).sx - b.x, (h as { sy: number }).sy - b.y)).toBeLessThan(1);
        }
      }
    }
    expect(shells.size).toBe(5);
    expect(shotTimes[1] - shotTimes[0]).toBeGreaterThan(0.4);
    const before = new Set(d.bosses.hazards.filter((h) => h.kind === 'puddle'));
    let hurt = 0;
    const real = game.hurtPlayer.bind(game);
    game.hurtPlayer = (n: number) => {
      hurt += n;
      real(n);
    };
    step(1.2);
    expect(d.bosses.hazards.filter((h) => h.kind === 'shell')).toHaveLength(0);
    // 떨어진 포탄마다 새 웅덩이.
    expect(d.bosses.hazards.filter((h) => h.kind === 'puddle' && !before.has(h)).length).toBeGreaterThanOrEqual(1);
    expect(hurt).toBeGreaterThan(0);
  });

  it('diver phase 3 alternates a center vortex that pulls the player in, then a big leap with a wave', () => {
    const { game, d, step, boss } = setup('diver');
    step(1.5);
    const b = boss();
    b.hp = b.maxHp * 0.3;
    const br = d.bosses.brains.get(b.id)!;
    for (let i = 0; i < 20 * 60 && br.state !== 'vortex'; i++) step(1 / 60);
    expect(br.state).toBe('vortex');
    expect(b.submerged).toBe(true);
    const cx = game.worldW / 2;
    const cy = game.worldH / 2;
    game.player.x = cx + 250;
    game.player.y = cy;
    step(1);
    expect(game.player.x).toBeLessThan(cx + 250 - 40);
    for (let i = 0; i < 10 * 60 && br.state !== 'rest'; i++) step(1 / 60);
    expect(b.submerged).toBe(false);
    expect(d.bosses.hazards.some((h) => h.kind === 'ring')).toBe(true);
  });

  it('measures distance to a beam segment', () => {
    expect(beamDist(0, 0, 0, 100, 50, 10)).toBeCloseTo(10);
    expect(beamDist(0, 0, 0, 100, 150, 0)).toBeCloseTo(50);
    expect(BOSSES.clone.hp).toBe(400);
  });
});

describe('boss health buff', () => {
  it('gets more extra health the later the boss comes', () => {
    const buffs = [5, 10, 15, 20].map((w) => BOSS_HP_BUFF[w]);
    for (let i = 1; i < buffs.length; i++) expect(buffs[i]).toBeGreaterThan(buffs[i - 1]);
    const { boss, step } = setup('fortress');
    step(1.5);
    const b = boss();
    expect(b.maxHp).toBeCloseTo(BOSSES.fortress.hp * hpScale(15) * BOSS_HP_BUFF[15]);
  });
});

describe('crowd test', () => {
  it('keeps a crowd of approaching enemies coming, with health by level, and never ends', () => {
    const board = new Board(3, 3);
    const canvas = {
      width: 0,
      height: 0,
      getBoundingClientRect: () => ({ width: 1000, height: 600 }),
      getContext: () => ({ setTransform() {} }),
    } as unknown as HTMLCanvasElement;
    const d = new WaveDirector(rng);
    const game = new Game(canvas, { move: () => ({ x: 0, y: 0 }), joy: null, joyRadius: 50 } as never, board, d);
    game.showDamage = false;
    game.onDeath = () => (game.hp = game.maxHp);
    let cleared = false;
    d.onClear = () => (cleared = true);
    d.startCrowdTest(3, game);
    for (let i = 0; i < 90 * 60; i++) game.update(1 / 60);
    expect(cleared).toBe(false);
    expect(d.active).toBe(true);
    const alive = game.foes.filter((f) => !f.dead);
    expect(alive.length).toBeGreaterThanOrEqual(CROWD_SIZE - 6);
    expect(alive.every((f) => ['grunt', 'runner', 'swarm', 'brute'].includes(f.kind))).toBe(true);
    const grunt = alive.find((f) => f.kind === 'grunt')!;
    expect(grunt.maxHp).toBeCloseTo(ENEMIES.grunt.hp * hpScale(CROWD_LEVELS[2].wave));
  });
});
