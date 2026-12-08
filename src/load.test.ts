import { describe, expect, it } from 'vitest';
import { Board, activate, loadMul } from './board';
import { LOAD_BONUS, LOAD_MIN, LOAD_PENALTY } from './tuning';

const at = (r: number, c: number) => ({ r, c });

describe('wire load', () => {
  it('gives a steady bonus for each part under the fit count', () => {
    expect(loadMul(3, 3)).toBe(1);
    expect(loadMul(2, 3)).toBeCloseTo(1 + LOAD_BONUS);
    expect(loadMul(0, 3)).toBeCloseTo(1 + 3 * LOAD_BONUS);
  });

  it('takes away more with each part over the fit count', () => {
    // −10%, −20%, −40%, −80%: 넘을수록 두 배씩 깎인다.
    expect([4, 5, 6, 7].map((n) => loadMul(n, 3))).toEqual([4, 5, 6, 7].map((n) => expect.closeTo(1 - LOAD_PENALTY * 2 ** (n - 4))));
    expect(loadMul(4, 3)).toBeCloseTo(0.9);
    expect(loadMul(7, 3)).toBeCloseTo(0.2);
    expect(loadMul(30, 3)).toBe(LOAD_MIN);
  });

  it('applies once to the whole attack, whatever order the parts are in', () => {
    const build = (ids: string[]) => {
      const b = new Board(1, 8);
      b.set(0, 0, 'in-timer');
      ids.forEach((id, i) => b.set(0, i + 1, id));
      b.setWire(at(0, 0), ids.map((_, i) => at(0, i + 1)));
      return b;
    };
    const one = build(['power', 'overdrive', 'explode', 'burn', 'sniper']);
    const two = build(['sniper', 'burn', 'explode', 'overdrive', 'power']);
    const a = activate(one, at(0, 0))!.attack;
    expect(a.damage).toBeCloseTo(activate(two, at(0, 0))!.attack.damage);
    expect(a.damage).toBeCloseTo(10 * 1.3 * 1.8 * 2.2 * loadMul(5, 4));
    expect(a.burnCoef).toBeCloseTo(0.65);
    expect(one.loadOf(at(0, 0))).toMatchObject({ count: 5, fit: 4 });
  });

  it('does not count empty cells or a second form part that does nothing', () => {
    const b = new Board(1, 8);
    b.set(0, 0, 'in-timer');
    b.set(0, 2, 'laser');
    b.set(0, 4, 'shockwave');
    b.setWire(at(0, 0), [at(0, 1), at(0, 2), at(0, 3), at(0, 4)]);
    // 레이저는 무게 2라 2개로 센다. 뒤의 충격파는 효과가 없어 세지 않는다.
    expect(b.loadOf(at(0, 0)).count).toBe(2);
  });

  it('lets harder inputs carry more parts before overload', () => {
    const fit = (id: string) => {
      const b = new Board(1, 2);
      b.set(0, 0, id);
      return b.loadOf(at(0, 0)).fit;
    };
    expect(fit('in-timer')).toBeLessThan(fit('in-hits'));
    expect(fit('in-hits')).toBeLessThan(fit('in-damage'));
  });
});
