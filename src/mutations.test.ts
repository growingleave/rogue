import { describe, expect, it } from 'vitest';
import { MUTATION_IDS, NO_MODS, fieldMods, rollMutations } from './mutations';
import { rollReward } from './rewards';
import { Board } from './board';

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('field mutations', () => {
  it('combines several mutations into one set of multipliers', () => {
    expect(fieldMods([])).toEqual(NO_MODS);
    const m = fieldMods(['fog', 'overload', 'tough', 'fierce', 'horde', 'swift', 'regen', 'shield', 'narrow']);
    expect(m.regen).toBeCloseTo(0.03);
    expect(m.shield).toBe(1);
    expect(m.world).toBeCloseTo(0.6);
    expect(m.range).toBeCloseTo(0.7);
    expect(m.load).toBe(1);
    expect(m.hp).toBeCloseTo(1.3);
    expect(m.hurt).toBeCloseTo(1.3);
    expect(m.budget).toBeCloseTo(1.4);
    expect(m.speed).toBeCloseTo(1.2);
  });

  it('rolls 0 to 3 different mutations, sometimes none and sometimes several', () => {
    const rng = seeded(7);
    const sizes = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const ms = rollMutations(rng);
      expect(new Set(ms).size).toBe(ms.length);
      for (const m of ms) expect(MUTATION_IDS).toContain(m);
      sizes.add(ms.length);
    }
    expect([...sizes].sort()).toEqual([0, 1, 2, 3]);
  });

  it('gives no reward without mutations, and more gold or healing with more mutations', () => {
    expect(rollReward(5, 0, () => 0)).toBeNull();
    expect(rollReward(5, 1, () => 0)).toEqual({ kind: 'gold', amount: 9 });
    expect(rollReward(5, 3, () => 0)!.amount).toBe(27);
    expect(rollReward(5, 2, () => 0.25)).toEqual({ kind: 'heal', amount: 0.3 });
  });

  it('adds the overload mutation to every wire load', () => {
    const board = new Board(3, 3);
    board.set(1, 0, 'in-timer');
    board.set(1, 1, 'rapid');
    board.setWire({ r: 1, c: 0 }, [{ r: 1, c: 1 }]);
    expect(board.loadOf({ r: 1, c: 0 }).count).toBe(1);
    board.loadExtra = 1;
    expect(board.loadOf({ r: 1, c: 0 }).count).toBe(2);
  });
});
