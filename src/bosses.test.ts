import { describe, expect, it } from 'vitest';
import { Board } from './board';
import { BOSSES, BOSS_OF_WAVE, beamDist, isBossKind, type BossKind } from './bosses';
import { Game } from './game';
import { WaveDirector } from './waves';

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
  const wave = Number(Object.keys(BOSS_OF_WAVE).find((w) => BOSS_OF_WAVE[+w] === kind));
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

  for (const kind of ['core', 'crusher', 'fortress', 'mother'] as BossKind[]) {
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

  it('crusher leaves a shockwave when it hits a wall', () => {
    const { d, step } = setup('crusher');
    let rings = 0;
    for (let i = 0; i < 12 * 60 && rings === 0; i++) {
      step(1 / 60);
      rings = d.bosses.hazards.filter((h) => h.kind === 'ring').length;
    }
    expect(rings).toBeGreaterThan(0);
  });

  it('fortress marks artillery circles before they explode, and fires a beam in phase 2', () => {
    const { d, step, boss } = setup('fortress');
    step(3);
    expect(d.bosses.hazards.some((h) => h.kind === 'zone')).toBe(true);
    boss().hp = boss().maxHp * 0.5;
    step(3);
    expect(d.bosses.hazards.some((h) => h.kind === 'beam')).toBe(true);
  });

  it('mother splits into two clones at each phase and the fight ends only when all are down', () => {
    const { game, d, step, boss } = setup('mother');
    let cleared = 0;
    d.onClear = () => cleared++;
    step(1.5);
    const m = boss();
    m.hp = m.maxHp * 0.6;
    step(0.1);
    const clones = () => game.foes.filter((f) => f.kind === 'clone' && !f.dead);
    expect(clones()).toHaveLength(2);
    m.hp = m.maxHp * 0.3;
    step(0.1);
    expect(clones()).toHaveLength(4);
    // 모체를 먼저 잡아도 분신이 남으면 끝나지 않는다.
    m.hp = 0.001;
    game.foes.forEach((f) => f === m && (f.hp = 0.001));
    (game as unknown as { hurtFoe: (f: unknown, n: number) => void }).hurtFoe(m, 1);
    step(0.1);
    expect(cleared).toBe(0);
    for (const c of clones()) (game as unknown as { hurtFoe: (f: unknown, n: number) => void }).hurtFoe(c, 1e9);
    step(0.1);
    expect(cleared).toBe(1);
  });

  it('measures distance to a beam segment', () => {
    expect(beamDist(0, 0, 0, 100, 50, 10)).toBeCloseTo(10);
    expect(beamDist(0, 0, 0, 100, 150, 0)).toBeCloseTo(50);
    expect(BOSSES.clone.hp).toBe(0);
  });
});
