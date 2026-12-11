import { describe, expect, it, vi } from 'vitest';
vi.mock('./tuning', async (orig) => ({ ...(await orig<typeof import('./tuning')>()), LOAD_BONUS: 0, LOAD_PENALTY: 0 }));
import { Board, activate, intervalOf } from './board';
import { ENCHANT, PART_BY_ID, baseId, keepEnchant, splitEnchant, synergiesOf, withEnchant } from './parts';
import { Run, convertOf, partPrice, upgradeOf } from './shop';
import { Game } from './game';
import { DummyField } from './field';

(globalThis as unknown as { window: object }).window ??= { devicePixelRatio: 1 };

const at = (r: number, c: number) => ({ r, c });

// 타이머(1,0) → 효과(1,1) → 효과(1,2).
function wired(a: string, b = 'pierce'): Board {
  const board = new Board(3, 3);
  board.set(1, 0, 'in-timer');
  board.set(1, 1, a);
  board.set(1, 2, b);
  board.setWire(at(1, 0), [at(1, 1), at(1, 2)]);
  return board;
}

const dmg = (board: Board) => activate(board, at(1, 0))!.attack.damage;

describe('enchanted part ids', () => {
  it('makes enchanted parts on demand, keeping grade, base and synergy', () => {
    const p = PART_BY_ID.get('flame+*sharp')!;
    expect(p.enchant).toBe('sharp');
    expect(p.grade).toBe(1);
    expect(baseId(p)).toBe('flame');
    expect(p.name).toContain('†');
    expect(synergiesOf(p).map((s) => s.id)).toEqual(synergiesOf(PART_BY_ID.get('flame')!).map((s) => s.id));
    expect(PART_BY_ID.has('flame*nope')).toBe(false);
  });

  it('splits, sets and keeps enchants through upgrade and conversion, at the same price', () => {
    expect(splitEnchant('rapid+*growth.3')).toEqual({ plain: 'rapid+', enchant: 'growth', growth: 3 });
    expect(withEnchant('rapid*sharp', 'haste')).toBe('rapid*haste');
    expect(keepEnchant('rapid*twin', 'giant+')).toBe('giant+*twin');
    expect(upgradeOf('rapid*sharp')).toBe('rapid+*sharp');
    expect(upgradeOf('rapid++*sharp')).toBeNull();
    expect(splitEnchant(convertOf('rapid*sharp', () => 0.5)!).enchant).toBe('sharp');
    expect(partPrice('rapid*sharp')).toBe(partPrice('rapid'));
  });
});

describe('enchant effects', () => {
  it('sharp adds attack, burn adds a burn coefficient', () => {
    const plain = dmg(wired('explode'));
    expect(dmg(wired('explode*sharp'))).toBeCloseTo(plain + ENCHANT.sharp);
    expect(activate(wired('explode*burn'), at(1, 0))!.attack.burnCoef).toBeCloseTo(ENCHANT.burn);
  });

  it('haste speeds the wire up, light drops the part from the load', () => {
    expect(intervalOf(wired('explode*haste'), at(1, 0))).toBeCloseTo(intervalOf(wired('explode'), at(1, 0)) / (1 + ENCHANT.haste));
    expect(wired('explode*light').loadOf(at(1, 0)).count).toBe(1);
    expect(wired('explode').loadOf(at(1, 0)).count).toBe(2);
  });

  it('resonance adds +1 per resonance part on the whole board', () => {
    const board = wired('explode*resonance');
    const one = dmg(board);
    board.set(2, 2, 'giant*resonance');
    expect(dmg(board)).toBeCloseTo(one + 1);
  });

  it('neighbor and gamble scale the upsides of a cell', () => {
    const board = wired('rapid');
    board.set(0, 1, 'pierce*neighbor');
    expect(board.effective(1, 1)!.mod!.rate).toBeCloseTo(0.8 * (1 + ENCHANT.neighbor));
    expect(board.effective(1, 1)!.mod!.damageMul).toBeCloseTo(0.8);
    const g = wired('rapid*gamble');
    g.rollGamble(() => 0);
    expect(g.effective(1, 1)!.mod!.rate).toBeCloseTo(0.8 * ENCHANT.gambleMin);
    g.gamble.clear();
    expect(g.effective(1, 1)!.mod!.rate).toBeCloseTo(0.8);
  });

  it('growth grows the upsides by stacks', () => {
    expect(PART_BY_ID.get('rapid*growth.5')!.mod!.rate).toBeCloseTo(0.8 * (1 + 5 * ENCHANT.growth));
  });

  it('sturdy cuts damage taken, leech heals and golden pays on kills', () => {
    const canvas = {
      width: 0,
      height: 0,
      getBoundingClientRect: () => ({ width: 1000, height: 600 }),
      getContext: () => ({ setTransform() {} }),
    } as unknown as HTMLCanvasElement;
    const board = wired('explode*leech', 'pierce*golden');
    board.set(0, 0, 'giant*sturdy');
    const game = new Game(canvas, { move: () => ({ x: 0, y: 0 }), joy: null, joyRadius: 50 } as never, board, new DummyField());
    game.hp = 50;
    game.hurtPlayer(10);
    expect(game.hp).toBeCloseTo(50 - 10 * (1 - ENCHANT.sturdy));
    let gold = 0;
    game.onEnchantGold = (n) => (gold += n);
    const before = game.hp;
    const foe = game.addFoe('t', 100, 100, 10, 5);
    (game as unknown as { hurtFoe(d: unknown, n: number, s: string): void }).hurtFoe(foe, 10, '1,0');
    expect(game.hp).toBe(before + ENCHANT.leech);
    expect(gold).toBe(ENCHANT.golden);
  });

  it('twin upgrades another copy of the same part for free', () => {
    const run = new Run(() => 0.5);
    run.gold = 100;
    const board = new Board(3, 3);
    board.set(1, 1, 'rapid*twin');
    run.put('rapid');
    expect(run.upgrade('rapid*twin', board, { r: 1, c: 1 })).toBe(true);
    expect(board.get(1, 1)!.id).toBe('rapid+*twin');
    expect(run.count('rapid+')).toBe(1);
    expect(run.count('rapid')).toBe(0);
  });

  it('puts one enchant on a part, not two', () => {
    const run = new Run();
    const board = new Board(3, 3);
    run.put('rapid');
    expect(run.enchant('rapid', 'sharp', board, 'inv')).toBe(true);
    expect(run.count('rapid*sharp')).toBe(1);
    expect(run.enchant('rapid*sharp', 'haste', board, 'inv')).toBe(false);
  });
});
