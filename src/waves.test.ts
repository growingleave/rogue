import { describe, expect, it } from 'vitest';
import { Board } from './board';
import { Game } from './game';
import { bossOfWave, isBossKind } from './bosses';
import { ENEMIES, WaveDirector, type EnemyKind, hpScale, isBossWave, planWave, waveBudget, waveDuration } from './waves';

let seed = 3;
const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

describe('planWave', () => {
  it('spends the wave budget on enemies that are unlocked by then', () => {
    for (let n = 1; n <= 9; n++) {
      const plan = planWave(n, rng);
      const cost = plan.reduce((s, x) => s + (isBossKind(x.kind) ? 0 : ENEMIES[x.kind as EnemyKind].cost), 0);
      // 보스 웨이브는 예산의 절반만 다른 적에 쓴다.
      const budget = isBossWave(n) ? Math.round(waveBudget(n) * 0.5) : waveBudget(n);
      expect(cost, `wave ${n}`).toBeLessThanOrEqual(budget);
      expect(cost, `wave ${n}`).toBeGreaterThan(budget - 5);
      for (const s of plan) if (!isBossKind(s.kind)) expect(ENEMIES[s.kind as EnemyKind].from, s.kind).toBeLessThanOrEqual(n);
    }
  });

  it('only has grunts in the first wave', () => {
    expect(new Set(planWave(1, rng).map((s) => s.kind))).toEqual(new Set(['grunt']));
  });

  it('spawns within the first three quarters of the wave, in order', () => {
    const plan = planWave(8, rng);
    for (let i = 1; i < plan.length; i++) expect(plan[i].t).toBeGreaterThanOrEqual(plan[i - 1].t);
    expect(plan[plan.length - 1].t).toBeLessThanOrEqual(waveDuration(8) * 0.75 + 0.5);
  });

  it('opens boss waves with the boss', () => {
    expect(isBossWave(5)).toBe(true);
    expect(planWave(5, rng)[0].kind).toBe(bossOfWave(5));
    expect(planWave(6, rng).some((s) => isBossKind(s.kind))).toBe(false);
    // 보스 웨이브마다 다른 보스가 나온다.
    expect(new Set([5, 10, 15, 20].map((n) => planWave(n, rng)[0].kind)).size).toBe(4);
  });

  it('makes enemies tougher every wave', () => {
    for (let n = 1; n < 20; n++) expect(hpScale(n + 1)).toBeGreaterThan(hpScale(n));
  });
});

describe('break between waves', () => {
  (globalThis as unknown as { window: object }).window ??= { devicePixelRatio: 1 };
  function setup() {
    const board = new Board(3, 3);
    board.set(1, 0, 'in-timer');
    const canvas = {
      width: 0,
      height: 0,
      getBoundingClientRect: () => ({ width: 1000, height: 600 }),
      getContext: () => ({ setTransform() {} }),
    } as unknown as HTMLCanvasElement;
    const step = { x: 0, y: 0 };
    const director = new WaveDirector(rng);
    const game = new Game(canvas, { move: () => step, joy: null, joyRadius: 50 } as never, board, director);
    game.resize();
    game.resetPlayer();
    return { game, director, step };
  }

  it('clears enemies, stops firing and puts the shop next to the player when a wave ends', () => {
    const { game, director } = setup();
    let cleared = 0;
    director.onClear = () => cleared++;
    director.start(1, game);
    for (let i = 0; i < 60 * (waveDuration(1) + 1) && cleared === 0; i++) game.update(1 / 60);
    expect(cleared).toBe(1);
    expect(game.foes).toHaveLength(0);
    expect(game.calm).toBe(true);
    expect(director.stand).not.toBeNull();
    const d = Math.hypot(director.stand!.x - game.player.x, director.stand!.y - game.player.y);
    expect(d).toBeGreaterThan(60);
    expect(d).toBeLessThan(200);
  });

  it('opens the shop once when the player walks into it, and again only after leaving', () => {
    const { game, director, step } = setup();
    director.openBreak(game);
    let opened = 0;
    director.onStand = () => opened++;
    const toward = Math.sign(director.stand!.x - game.player.x);
    const walk = (dx: number, frames: number, stopAt = Infinity) => {
      step.x = dx;
      for (let i = 0; i < frames && opened < stopAt; i++) game.update(1 / 60);
      step.x = 0;
    };
    walk(toward, 120, 1);
    expect(opened).toBe(1);
    // 상점에 서 있는 동안에는 다시 열리지 않는다.
    walk(0, 60);
    expect(opened).toBe(1);
    walk(-toward, 60);
    walk(toward, 120, 2);
    expect(opened).toBe(2);
  });

  it('starts the next wave without the shop', () => {
    const { game, director } = setup();
    director.openBreak(game);
    director.start(1, game);
    expect(director.stand).toBeNull();
    expect(game.calm).toBe(false);
  });
});
