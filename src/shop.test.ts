import { describe, expect, it } from 'vitest';
import { Board } from './board';
import { ALL_PARTS, PARTS, PART_BY_ID, TEST_ONLY_PARTS, gradePart } from './parts';
import { cellPrice, startBoard, PRICE_OVERRIDE, Run, SHOP_LEVELS, gradeOdds, partPrice, rerollPrice, sellPrice, repairPrice, upgradeOf, upgradePrice, convertOf, convertPrice, ENCHANT_PRICE, MAINT_ENCHANTS } from './shop';
import { PART_VALUE } from './values';

const seq = (...xs: number[]) => {
  let i = 0;
  return () => xs[i++ % xs.length];
};

describe('graded parts', () => {
  it('grows only upsides for the upgraded grade, leaving downsides alone', () => {
    const od = gradePart(PART_BY_ID.get('overdrive')!, 1);
    expect(od.id).toBe('overdrive+');
    expect(od.mod!.damageMul).toBeCloseTo(1 + 0.4 * 1.2);
    expect(od.mod!.rate).toBeCloseTo(-0.3);
  });

  it('shrinks upsides and grows downsides for the degraded grade', () => {
    const rapid = gradePart(PART_BY_ID.get('rapid')!, -1);
    expect(rapid.mod!.rate).toBeCloseTo(0.56);
    expect(rapid.mod!.damageMul).toBeCloseTo(0.74);
  });

  it('keeps counts whole and gives inputs more or less base damage', () => {
    // 정수 능력은 강화형에서 최소 1 늘어난다: 산탄 2 → 3, 전방위 4 → 5.
    expect(gradePart(PART_BY_ID.get('shotgun')!, 1).mod!.extraCount).toBe(3);
    expect(gradePart(PART_BY_ID.get('omni')!, 1).mod!.omni).toBe(5);
    expect(gradePart(PART_BY_ID.get('shotgun')!, -1).mod!.extraCount).toBe(1);
    expect(gradePart(PART_BY_ID.get('in-timer')!, 1).damage).toBe(12);
    expect(gradePart(PART_BY_ID.get('in-timer')!, -1).damage).toBe(7.5);
  });

  it('has no grades for scaler parts and no projectile part any more', () => {
    expect(PART_BY_ID.has('scale-up+')).toBe(false);
    expect(PART_BY_ID.has('projectile')).toBe(false);
    // 증폭기·반전기는 등급이 없고, 숨긴 파츠(휘두르기·터렛·스킬 칸 3개)와 시험 중 파츠는 목록에서 빠진다.
    expect(ALL_PARTS.length).toBe((PARTS.length - 5 - TEST_ONLY_PARTS.size) * 4 - 2 * 3);
    expect(ALL_PARTS.some((p) => p.kind === 'skill' || p.id === 'turret')).toBe(false);
    expect(ALL_PARTS.some((p) => p.base === 'swing' || p.id === 'swing')).toBe(false);
    expect(PART_BY_ID.has('swing')).toBe(true);
  });
});

describe('prices', () => {
  it('prices every part from its measured value, or a temporary price until measured', () => {
    for (const p of ALL_PARTS) {
      if (PRICE_OVERRIDE[p.base ?? p.id] === undefined && p.grade !== 2) expect(PART_VALUE[p.id], p.id).toBeTypeOf('number');
      expect(partPrice(p.id), p.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('makes upgraded parts cost at least as much as degraded ones', () => {
    for (const p of PARTS.filter((x) => x.coefScale === undefined)) {
      expect(partPrice(`${p.id}+`), p.id).toBeGreaterThanOrEqual(partPrice(`${p.id}-`));
    }
  });

  it('sells for half the price, rounded down', () => {
    expect(sellPrice('explode')).toBe(Math.floor(partPrice('explode') / 2));
  });
});

describe('Run', () => {
  it('buys an offer into the inventory and spends gold', () => {
    const run = new Run(seq(0.5));
    run.gold = 100;
    run.openShop();
    const o = run.offers[0];
    expect(run.buy(0)).toBe(true);
    expect(run.gold).toBe(100 - o.price);
    expect(run.count(o.id)).toBe(1);
    expect(run.buy(0)).toBe(false);
  });

  it('refuses purchases it cannot afford', () => {
    const run = new Run(seq(0.5));
    run.gold = 0;
    run.openShop();
    expect(run.buy(0)).toBe(false);
    expect(run.reroll()).toBe(false);
  });

  it('raises the reroll price within a shop and resets it in the next shop', () => {
    const run = new Run(seq(0.1, 0.7, 0.3));
    run.gold = 100;
    run.openShop();
    expect(run.reroll()).toBe(true);
    expect(run.reroll()).toBe(true);
    expect(run.gold).toBe(100 - rerollPrice(0) - rerollPrice(1));
    run.openShop();
    expect(run.rerolls).toBe(0);
  });

  it('starts with the middle 3x3 open and buys closed cells one by one, each costing more', () => {
    const run = new Run();
    const board = startBoard();
    expect(board.closedCount()).toBe(16);
    expect(board.inBounds(0, 0)).toBe(false);
    board.set(0, 0, 'power');
    expect(board.get(0, 0)).toBeNull();
    board.set(2, 1, 'in-timer');
    expect(board.setWire({ r: 2, c: 1 }, [{ r: 2, c: 0 }])).toBe(false);
    run.gold = cellPrice(0) - 1;
    expect(run.buyCell(board, 2, 0)).toBe(false);
    run.gold = 1000;
    expect(run.buyCell(board, 2, 1)).toBe(false);
    expect(run.buyCell(board, 2, 0)).toBe(true);
    expect(run.gold).toBe(1000 - cellPrice(0));
    expect(board.setWire({ r: 2, c: 1 }, [{ r: 2, c: 0 }])).toBe(true);
    expect(run.cellPrice()).toBe(cellPrice(1));
    expect(cellPrice(1)).toBeGreaterThan(cellPrice(0));
    // 떨어진 칸도 원하는 대로 살 수 있다.
    expect(run.buyCell(board, 0, 4)).toBe(true);
    let total = cellPrice(0) + cellPrice(1);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (board.isClosed(r, c)) { total += run.cellPrice(); expect(run.buyCell(board, r, c)).toBe(true); }
    expect(board.closedCount()).toBe(0);
    expect(total).toBeGreaterThan(140);
  });

  it('sells inventory parts', () => {
    const run = new Run();
    run.gold = 0;
    run.put('explode');
    expect(run.sell('explode')).toBe(true);
    expect(run.gold).toBe(sellPrice('explode'));
    expect(run.sell('explode')).toBe(false);
  });
});

describe('shop lock and level', () => {
  it('keeps unsold offers in the next shop while locked and refills bought slots', () => {
    const run = new Run(seq(0.1, 0.7, 0.3, 0.9, 0.5));
    run.gold = 1000;
    run.openShop();
    const before = run.offers.map((o) => o.id);
    run.buy(0);
    run.toggleLock();
    run.openShop();
    expect(run.offers).toHaveLength(SHOP_LEVELS[0].offers);
    expect(run.offers.slice(0, 3).map((o) => o.id)).toEqual(before.slice(1));
    expect(run.offers.every((o) => !o.sold)).toBe(true);
  });

  it('rolls a fresh shop when not locked', () => {
    const run = new Run(seq(0.1, 0.7, 0.3, 0.9, 0.5));
    run.openShop();
    const first = run.offers;
    run.openShop();
    expect(run.offers).not.toBe(first);
    expect(run.offers.every((o) => !o.sold)).toBe(true);
  });

  it('levels the shop up for gold and adds offers right away', () => {
    const run = new Run(seq(0.4, 0.2));
    run.gold = 1000;
    run.openShop();
    for (let i = 1; i < SHOP_LEVELS.length; i++) {
      expect(run.levelUpShop()).toBe(true);
      expect(run.offers).toHaveLength(SHOP_LEVELS[i].offers);
    }
    expect(run.levelUpShop()).toBe(false);
    run.openShop();
    expect(run.offers).toHaveLength(SHOP_LEVELS[SHOP_LEVELS.length - 1].offers);
    expect(run.gold).toBe(1000 - SHOP_LEVELS.reduce((a, l) => a + l.price, 0));
  });

  it('refuses a shop level-up it cannot afford', () => {
    const run = new Run();
    run.gold = 0;
    run.openShop();
    expect(run.levelUpShop()).toBe(false);
    expect(run.shopLevel).toBe(0);
  });
});

describe('part upgrade at the maintenance node', () => {
  it('raises a part one grade: degraded -> normal -> + -> ++, and not past that', () => {
    expect(upgradeOf('rapid-')).toBe('rapid');
    expect(upgradeOf('rapid')).toBe('rapid+');
    expect(upgradeOf('rapid+')).toBe('rapid++');
    expect(upgradeOf('rapid++')).toBeNull();
    expect(upgradeOf('scale-up')).toBeNull();
    expect(upgradePrice('rapid+')).toBeGreaterThan(upgradePrice('rapid'));
  });

  it('grows the double upgrade further, integer abilities by at least 2', () => {
    expect(PART_BY_ID.get('shotgun++')!.mod!.extraCount).toBe(4);
    expect(PART_BY_ID.get('omni++')!.mod!.omni).toBe(6);
    expect(PART_BY_ID.get('in-timer++')!.damage).toBe(14);
    expect(PART_BY_ID.get('overdrive++')!.mod!.damageMul).toBeCloseTo(1 + 0.4 * 1.4);
    expect(PART_BY_ID.get('overdrive++')!.mod!.rate).toBe(PART_BY_ID.get('overdrive')!.mod!.rate);
    expect(partPrice('rapid++')).toBeGreaterThanOrEqual(partPrice('rapid+'));
  });

  it('charges more for each repair bought in the same shop', () => {
    const run = new Run(() => 0.5);
    run.gold = 100;
    expect(run.repair()).toBe(true);
    expect(run.repair()).toBe(true);
    expect(run.gold).toBe(100 - repairPrice(0) - repairPrice(1));
    expect(repairPrice(1)).toBeGreaterThan(repairPrice(0));
    run.openShop();
    expect(run.repairs).toBe(0);
  });

  it('upgrades owned parts and board parts, keeping the wire, for gold', () => {
    const run = new Run(() => 0.5);
    run.gold = 100;
    run.put('explode');
    expect(run.upgrade('explode', new Board(3, 3), 'inv')).toBe(true);
    expect(run.count('explode')).toBe(0);
    expect(run.count('explode+')).toBe(1);
    expect(run.gold).toBe(100 - upgradePrice('explode'));
    const board = new Board(3, 3);
    board.set(1, 0, 'in-timer');
    board.set(1, 1, 'rapid');
    board.setWire({ r: 1, c: 0 }, [{ r: 1, c: 1 }]);
    expect(run.upgrade('in-timer', board, { r: 1, c: 0 })).toBe(true);
    expect(board.get(1, 0)!.id).toBe('in-timer+');
    expect(board.wire({ r: 1, c: 0 })).toEqual([{ r: 1, c: 1 }]);
    run.gold = 0;
    expect(run.upgrade('rapid', board, { r: 1, c: 1 })).toBe(false);
    expect(board.get(1, 1)!.id).toBe('rapid');
  });

  it('makes upgraded parts rarer in the shop', () => {
    expect(gradeOdds(1).up).toBeLessThan(0.05);
    expect(gradeOdds(20).up).toBeLessThanOrEqual(0.15);
  });
});

describe('maintenance: convert and sell', () => {
  it('converts into a different part of the same kind, keeping the grade', () => {
    for (let i = 0; i < 40; i++) {
      const rng = () => (i + 0.5) / 40;
      const a = PART_BY_ID.get(convertOf('rapid+', rng)!)!;
      expect(a.kind).toBe('effect');
      expect(a.base ?? a.id).not.toBe('rapid');
      if (a.base) expect(a.grade).toBe(1);
      const b = PART_BY_ID.get(convertOf('in-timer', rng)!)!;
      expect(b.kind).toBe('input');
      expect(b.id).not.toBe('in-timer');
      expect(PART_BY_ID.get(convertOf('shotgun++', rng)!)!.grade ?? 2).toBe(2);
    }
  });

  it('raises the convert price after the first two, and resets it on entering maintenance', () => {
    expect([0, 1, 2, 3].map(convertPrice)).toEqual([3, 3, 5, 7]);
    const run = new Run(() => 0.3);
    run.gold = 100;
    const board = new Board(3, 3);
    board.set(1, 0, 'in-timer');
    board.set(1, 1, 'rapid');
    board.setWire({ r: 1, c: 0 }, [{ r: 1, c: 1 }]);
    const to = run.convert('rapid', board, { r: 1, c: 1 })!;
    expect(board.get(1, 1)!.id).toBe(to);
    expect(board.wire({ r: 1, c: 0 })).toEqual([{ r: 1, c: 1 }]);
    run.put('explode');
    run.convert('explode', board, 'inv');
    run.convert([...run.inventory.keys()][0], board, 'inv');
    expect(run.gold).toBe(100 - 3 - 3 - 5);
    run.enterMaint();
    expect(convertPrice(run.converts)).toBe(3);
  });

  it('offers 3 different enchants per visit, each sold once', () => {
    const run = new Run(seq(0.1, 0.5, 0.9, 0.3));
    run.enterMaint();
    const ids = run.enchantOffers.map((o) => o.id);
    expect(ids).toHaveLength(MAINT_ENCHANTS);
    expect(new Set(ids).size).toBe(MAINT_ENCHANTS);
    run.gold = ENCHANT_PRICE * 2;
    const board = new Board(3, 3);
    board.set(1, 1, 'rapid');
    expect(run.buyEnchant(0, 'rapid', board, { r: 1, c: 1 })).toBe(true);
    expect(board.get(1, 1)!.id).toBe(`rapid*${ids[0]}`);
    expect(run.gold).toBe(ENCHANT_PRICE);
    // 이미 판 인챈트, 이미 인챈트가 붙은 파츠에는 안 된다.
    run.put('explode');
    expect(run.buyEnchant(0, 'explode', board, 'inv')).toBe(false);
    expect(run.buyEnchant(1, `rapid*${ids[0]}`, board, { r: 1, c: 1 })).toBe(false);
    expect(run.gold).toBe(ENCHANT_PRICE);
    expect(run.buyEnchant(1, 'explode', board, 'inv')).toBe(true);
    expect(run.buyEnchant(2, `explode*${ids[1]}`, board, 'inv')).toBe(false);
    expect(run.gold).toBe(0);
    run.enterMaint();
    expect(run.enchantOffers.every((o) => !o.sold)).toBe(true);
  });

  it('sells parts from the board too', () => {
    const run = new Run(() => 0.3);
    const board = new Board(3, 3);
    board.set(1, 1, 'rapid');
    const gold = run.gold;
    expect(run.sellAt('rapid', board, { r: 1, c: 1 })).toBe(true);
    expect(board.get(1, 1)).toBeNull();
    expect(run.gold).toBe(gold + sellPrice('rapid'));
  });
});

describe('new rewards on the run', () => {
  it('uses free rerolls first and levels up the shop for free', () => {
    const run = new Run(() => 0.5);
    run.gold = 0;
    run.freeRerolls = 2;
    expect(run.reroll()).toBe(true);
    expect(run.reroll()).toBe(true);
    expect(run.reroll()).toBe(false);
    expect(run.rerolls).toBe(0);
    expect(run.levelUpShop(true)).toBe(true);
    expect(run.shopLevel).toBe(1);
    expect(run.gold).toBe(0);
  });
});

