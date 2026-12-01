import { describe, expect, it } from 'vitest';
import { ENEMIES, hpScale, isBossWave, planWave, waveBudget, waveDuration } from './waves';

let seed = 3;
const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

describe('planWave', () => {
  it('spends the wave budget on enemies that are unlocked by then', () => {
    for (let n = 1; n <= 9; n++) {
      const plan = planWave(n, rng);
      const cost = plan.reduce((s, x) => s + ENEMIES[x.kind].cost, 0);
      // 보스 웨이브는 예산의 절반만 다른 적에 쓴다.
      const budget = isBossWave(n) ? Math.round(waveBudget(n) * 0.5) : waveBudget(n);
      expect(cost, `wave ${n}`).toBeLessThanOrEqual(budget);
      expect(cost, `wave ${n}`).toBeGreaterThan(budget - 5);
      for (const s of plan) if (s.kind !== 'boss') expect(ENEMIES[s.kind].from, s.kind).toBeLessThanOrEqual(n);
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
    expect(planWave(5, rng)[0].kind).toBe('boss');
    expect(planWave(6, rng).some((s) => s.kind === 'boss')).toBe(false);
  });

  it('makes enemies tougher every wave', () => {
    for (let n = 1; n < 20; n++) expect(hpScale(n + 1)).toBeGreaterThan(hpScale(n));
  });
});
