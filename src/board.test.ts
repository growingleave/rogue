import { describe, expect, it } from 'vitest';
import { BASE_ATTACK, Board, activate, intervalOf } from './board';
import { PART_BY_ID, cooldownMulOf, scalePart, statLines } from './parts';
import { PLAYER_SPEED, SIGNAL_DECAY } from './tuning';

const at = (r: number, c: number) => ({ r, c });
const texts = (id: string) => statLines(PART_BY_ID.get(id)!).map((l) => l.text);

describe('ranges', () => {
  it('builds each shape and drops cells off the board', () => {
    const b = new Board();
    expect(b.rangeCells(at(0, 0), 'plus')).toEqual([at(1, 0), at(0, 1)]);
    expect(b.rangeCells(at(1, 1), 'x')).toEqual([at(0, 0), at(0, 2), at(2, 0), at(2, 2)]);
    expect(b.rangeCells(at(1, 1), 'ring')).toHaveLength(8);
    expect(b.rangeCells(at(2, 1), 'row')).toEqual([at(2, 0), at(2, 2), at(2, 3)]);
    expect(b.rangeCells(at(2, 1), 'col')).toEqual([at(0, 1), at(1, 1), at(3, 1)]);
  });

  it('lets a wide boost reach diagonal parts that a plus boost cannot', () => {
    const b = new Board();
    b.set(1, 1, 'in-timer');
    b.set(0, 0, 'boost');
    expect(activate(b, at(1, 1))!.attack.damage).toBeCloseTo(10);
    b.set(0, 0, 'boost-wide');
    expect(activate(b, at(1, 1))!.attack.damage).toBeCloseTo(11.5);
  });
});

describe('coefficient scaling', () => {
  it('multiplies every shown change: +80% becomes +160% when doubled', () => {
    const od = PART_BY_ID.get('overdrive')!;
    const doubled = scalePart(od, 2).mod!;
    expect(doubled.damageMul).toBeCloseTo(2.6);
    expect(doubled.rate).toBeCloseTo(-0.6);
    const flipped = scalePart(od, -1).mod!;
    expect(flipped.damageMul).toBeCloseTo(0.2);
    expect(flipped.rate).toBeCloseTo(0.3);
    const halved = scalePart(od, 0.5).mod!;
    expect(halved.damageMul).toBeCloseTo(1.4);
    expect(halved.rate).toBeCloseTo(-0.15);
  });

  it('doubles attack speed without letting the cooldown collapse', () => {
    const rapid = PART_BY_ID.get('rapid')!;
    const doubled = scalePart(rapid, 2).mod!;
    expect(doubled.rate).toBeCloseTo(1.6);
    expect(cooldownMulOf(doubled.rate!)).toBeCloseTo(1 / 2.6);
    expect(doubled.damageMul).toBeCloseTo(0.6);
    const flipped = scalePart(rapid, -1).mod!;
    expect(cooldownMulOf(flipped.rate!)).toBeCloseTo(1.8);
    expect(flipped.damageMul).toBeCloseTo(1.2);
  });

  it('turns attack speed into a cooldown multiplier that is symmetric under a flip', () => {
    expect(cooldownMulOf(0)).toBe(1);
    expect(cooldownMulOf(0.3)).toBeCloseTo(1 / 1.3);
    expect(cooldownMulOf(-0.3)).toBeCloseTo(1.3);
    expect(cooldownMulOf(5)).toBeGreaterThan(0);
  });

  it('scales additive coefficients and boost bonuses linearly', () => {
    expect(scalePart(PART_BY_ID.get('explode')!, 2).mod).toEqual({ explodeRadius: 110, explodeCoef: 1 });
    expect(scalePart(PART_BY_ID.get('boost')!, 2).boostDamage).toBeCloseTo(0.6);
    expect(scalePart(PART_BY_ID.get('boost')!, -1).boostDamage).toBeCloseTo(-0.3);
    expect(scalePart(PART_BY_ID.get('accel')!, 2).accelRate).toBeCloseTo(0.66);
  });

  it('applies scaler parts to the one cell on their right', () => {
    const b = new Board();
    b.set(0, 1, 'in-timer');
    b.set(1, 1, 'overdrive');
    b.setWire(at(0, 1), [at(1, 1)]);
    b.set(1, 0, 'scale-up');
    expect(activate(b, at(0, 1))!.attack.damage).toBeCloseTo(26);
    expect(intervalOf(b, at(0, 1))).toBeCloseTo(1.6);
    b.set(1, 0, null);
    // 오른쪽이 아니면(아래·대각선) 효과가 없다.
    b.set(2, 1, 'scale-up');
    b.set(2, 2, 'scale-up');
    expect(activate(b, at(0, 1))!.attack.damage).toBeCloseTo(18);
    b.set(2, 1, null);
    b.set(2, 2, null);
    b.set(1, 0, 'scale-flip');
    expect(activate(b, at(0, 1))!.attack.damage).toBeCloseTo(2);
    expect(intervalOf(b, at(0, 1))).toBeCloseTo(1 / 1.3);
  });

  it('turns a flipped shotgun into a single, stronger shot', () => {
    const b = new Board();
    b.set(0, 1, 'in-timer');
    b.set(1, 1, 'shotgun');
    b.set(1, 0, 'scale-flip');
    b.setWire(at(0, 1), [at(1, 1)]);
    const a = activate(b, at(0, 1))!.attack;
    expect(a.count).toBe(1);
    expect(a.damage).toBeCloseTo(14);
  });

  it('turns junk into an all-round upgrade when flipped', () => {
    const b = new Board();
    b.set(0, 1, 'in-timer');
    b.set(1, 1, 'junk');
    b.setWire(at(0, 1), [at(1, 1)]);
    const worse = activate(b, at(0, 1))!.attack;
    expect(worse.damage).toBeCloseTo(7);
    expect(worse.range).toBeCloseTo(0.7);
    expect(intervalOf(b, at(0, 1))).toBeCloseTo(1.3);
    b.set(1, 0, 'scale-flip');
    const better = activate(b, at(0, 1))!.attack;
    expect(better.damage).toBeCloseTo(13);
    expect(better.range).toBeCloseTo(1.3);
    expect(better.speed).toBeGreaterThan(worse.speed);
    expect(intervalOf(b, at(0, 1))).toBeCloseTo(1 / 1.3);
  });
});

describe('signal decay', () => {
  it('weakens each later effect part on the wire by the decay rate', () => {
    const b = new Board(1, 8);
    b.set(0, 0, 'in-timer');
    for (let c = 1; c <= 4; c++) b.set(0, c, 'power');
    b.setWire(at(0, 0), [at(0, 1), at(0, 2), at(0, 3), at(0, 4)]);
    const expected = [0, 1, 2, 3].reduce((m, i) => m * (1 + 0.3 * SIGNAL_DECAY ** i), 10);
    expect(activate(b, at(0, 0))!.attack.damage).toBeCloseTo(expected);
    expect(b.signalAt(at(0, 3))).toBeCloseTo(SIGNAL_DECAY ** 2);
  });

  it('counts only effect parts, so empty cells on the wire do not weaken the signal', () => {
    const b = new Board(1, 8);
    b.set(0, 0, 'in-timer');
    b.set(0, 3, 'power');
    b.set(0, 5, 'explode');
    b.setWire(at(0, 0), [at(0, 1), at(0, 2), at(0, 3), at(0, 4), at(0, 5)]);
    expect(b.effectIndex(at(0, 3))).toBe(0);
    expect(b.effectIndex(at(0, 5))).toBe(1);
    expect(b.effective(0, 5)!.mod!.explodeCoef).toBeCloseTo(0.5 * SIGNAL_DECAY);
  });

  it('leaves parts off a wire at full strength', () => {
    const b = new Board();
    b.set(2, 2, 'explode');
    expect(b.effectIndex(at(2, 2))).toBe(-1);
    expect(b.signalAt(at(2, 2))).toBe(1);
  });
});

describe('wires', () => {
  it('connects only orthogonally adjacent cells, starting next to the input', () => {
    const b = new Board();
    b.set(1, 0, 'in-timer');
    expect(b.setWire(at(1, 0), [at(1, 1), at(2, 1)])).toBe(true);
    expect(b.setWire(at(1, 0), [at(2, 1)])).toBe(false);
    expect(b.setWire(at(1, 0), [at(1, 1), at(2, 2)])).toBe(false);
  });

  it('may pass through empty cells but never revisit a cell or its own input', () => {
    const b = new Board();
    b.set(1, 1, 'in-timer');
    expect(b.setWire(at(1, 1), [at(1, 2), at(1, 3)])).toBe(true);
    expect(b.setWire(at(1, 1), [at(1, 2), at(1, 1)])).toBe(false);
    expect(b.setWire(at(1, 1), [at(1, 2), at(2, 2), at(2, 1), at(2, 2)])).toBe(false);
  });

  it('cannot share cells with another wire or cross another input', () => {
    const b = new Board();
    b.set(0, 0, 'in-timer');
    b.set(2, 0, 'in-move');
    expect(b.setWire(at(0, 0), [at(0, 1), at(1, 1)])).toBe(true);
    expect(b.setWire(at(2, 0), [at(2, 1), at(1, 1)])).toBe(false);
    expect(b.setWire(at(2, 0), [at(1, 0), at(0, 0)])).toBe(false);
    expect(b.setWire(at(2, 0), [at(2, 1), at(2, 2)])).toBe(true);
  });

  it('is limited by the capacity of its input', () => {
    const b = new Board(2, 10);
    b.set(0, 0, 'in-timer');
    b.set(1, 0, 'in-damage');
    const row = (r: number, n: number) => Array.from({ length: n }, (_, i) => at(r, i + 1));
    expect(b.capacity(at(0, 0))).toBe(6);
    expect(b.setWire(at(0, 0), row(0, 6))).toBe(true);
    expect(b.setWire(at(0, 0), row(0, 7))).toBe(false);
    expect(b.capacity(at(1, 0))).toBe(8);
    expect(b.setWire(at(1, 0), row(1, 8))).toBe(true);
  });

  it('counts heavy parts by their weight', () => {
    const b = new Board(1, 8);
    b.set(0, 0, 'in-timer');
    b.set(0, 1, 'laser');
    b.set(0, 2, 'split');
    expect(b.cost([at(0, 1), at(0, 2)])).toBe(4);
    expect(b.setWire(at(0, 0), [at(0, 1), at(0, 2), at(0, 3), at(0, 4)])).toBe(true);
    expect(b.setWire(at(0, 0), [at(0, 1), at(0, 2), at(0, 3), at(0, 4), at(0, 5)])).toBe(false);
  });

  it('cuts a wire where a heavy part makes it overflow', () => {
    const b = new Board(1, 8);
    b.set(0, 0, 'in-timer');
    const row = (n: number) => Array.from({ length: n }, (_, i) => at(0, i + 1));
    b.setWire(at(0, 0), row(6));
    b.set(0, 2, 'laser');
    expect(b.wire(at(0, 0))).toEqual(row(5));
  });

  it('drops the wire when its input is removed or replaced', () => {
    const b = new Board();
    b.set(0, 0, 'in-timer');
    b.setWire(at(0, 0), [at(0, 1)]);
    b.set(0, 0, 'sniper');
    expect(b.wire(at(0, 0))).toEqual([]);
    expect(b.wireOwner(at(0, 1))).toBeNull();
  });

  it('cuts another wire where a new input is placed on it', () => {
    const b = new Board();
    b.set(0, 0, 'in-timer');
    b.setWire(at(0, 0), [at(0, 1), at(0, 2), at(0, 3)]);
    b.set(0, 2, 'in-move');
    expect(b.wire(at(0, 0))).toEqual([at(0, 1)]);
  });
});

describe('move', () => {
  it('moves a part to an empty cell and keeps wires passing through', () => {
    const b = new Board();
    b.set(0, 0, 'in-timer');
    b.set(0, 1, 'sniper');
    b.setWire(at(0, 0), [at(0, 1), at(0, 2)]);
    expect(b.move(at(0, 1), at(2, 2))).toBe(true);
    expect(b.get(0, 1)).toBeNull();
    expect(b.get(2, 2)?.id).toBe('sniper');
    expect(b.wire(at(0, 0))).toEqual([at(0, 1), at(0, 2)]);
  });

  it('refuses occupied targets and empty sources', () => {
    const b = new Board();
    b.set(0, 0, 'sniper');
    b.set(0, 1, 'shotgun');
    expect(b.move(at(0, 0), at(0, 1))).toBe(false);
    expect(b.move(at(3, 3), at(2, 2))).toBe(false);
  });

  it('resets the wire of a moved input', () => {
    const b = new Board();
    b.set(0, 0, 'in-timer');
    b.setWire(at(0, 0), [at(0, 1)]);
    b.move(at(0, 0), at(3, 3));
    expect(b.wire(at(3, 3))).toEqual([]);
    expect(b.wireOwner(at(0, 1))).toBeNull();
  });
});

describe('statLines', () => {
  it('shows base damage and cooldown for inputs, and the move distance', () => {
    const lines = texts('in-move');
    expect(lines).toContain('기본 피해 8');
    expect(lines).toContain('쿨타임 0.5초');
    expect(lines.join(' ')).toContain(`${0.5 * PLAYER_SPEED}px`);
  });

  it('expresses count-based inputs as cooldown times a factor', () => {
    expect(texts('in-hits')).toContain('쿨타임 1초 × 10 = 적중 10번마다 발동');
    expect(texts('in-damage')).toContain('쿨타임 1초 × 100 = 피해 100마다 발동');
    expect(texts('laser')).toContain('무게 2: 와이어 2칸을 차지');
  });

  it('lists every modifier of an effect as a change, marking upsides good and downsides bad', () => {
    expect(statLines(PART_BY_ID.get('sniper')!)).toEqual([
      { text: '피해 +120%', tone: 'good' },
      { text: '공격 속도 -50%', tone: 'bad' },
      { text: '탄속 +60%', tone: 'good' },
      { text: '사거리 +30%', tone: 'good' },
    ]);
    expect(statLines(PART_BY_ID.get('rapid')!)).toEqual([
      { text: '피해 -20%', tone: 'bad' },
      { text: '공격 속도 +80%', tone: 'good' },
    ]);
    expect(statLines(PART_BY_ID.get('laser')!).find((l) => l.text.startsWith('무게'))?.tone).toBe('bad');
  });

  it('doubles every shown number under a doubling scaler', () => {
    const lines = statLines(scalePart(PART_BY_ID.get('overdrive')!, 2)).map((l) => l.text);
    expect(lines).toEqual(['피해 +160%', '공격 속도 -60%']);
    const flipped = statLines(scalePart(PART_BY_ID.get('explode')!, -1));
    expect(flipped).toContainEqual({ text: '폭발 피해 = 공격 피해 × -0.5', tone: 'bad' });
  });
});

describe('activate', () => {
  it('fires a plain projectile with the input base damage when the wire has no effects', () => {
    const b = new Board();
    b.set(0, 0, 'in-timer');
    b.set(2, 0, 'in-move');
    b.setWire(at(0, 0), [at(0, 1)]);
    expect(activate(b, at(0, 0))!.attack).toEqual({ ...BASE_ATTACK, damage: 10 });
    expect(activate(b, at(2, 0))!.attack.damage).toBe(8);
  });

  it('combines effects along the wire and ignores parts off the wire', () => {
    const b = new Board();
    b.set(0, 0, 'in-timer');
    b.set(0, 1, 'shotgun');
    b.set(1, 1, 'pierce');
    b.set(1, 2, 'explode');
    b.set(0, 2, 'burn');
    b.setWire(at(0, 0), [at(0, 1), at(1, 1)]);
    const a = activate(b, at(0, 0))!;
    expect(a.cells).toEqual([at(0, 0), at(0, 1), at(1, 1)]);
    expect(a.attack.count).toBe(3);
    expect(a.attack.pierce).toBe(2);
    expect(a.attack.explodeRadius).toBe(0);
    expect(a.attack.burnCoef).toBe(0);
    expect(a.attack.damage).toBeCloseTo(10 * 0.6);
  });

  it('uses the form part on the wire wherever it is', () => {
    const b = new Board();
    b.set(0, 0, 'in-timer');
    b.set(0, 1, 'shotgun');
    b.set(0, 2, 'laser');
    b.setWire(at(0, 0), [at(0, 1), at(0, 2)]);
    const a = activate(b, at(0, 0))!.attack;
    expect(a.form).toBe('laser');
    expect(a.count).toBe(3);
    expect(a.damage).toBeCloseTo(10 * 0.6);
  });

  it('gives the same attack whichever order shotgun and laser come in', () => {
    const b = new Board();
    b.set(0, 0, 'in-timer');
    b.set(0, 1, 'laser');
    b.set(0, 2, 'shotgun');
    b.setWire(at(0, 0), [at(0, 1), at(0, 2)]);
    const a = activate(b, at(0, 0))!.attack;
    expect(a.form).toBe('laser');
    expect(a.count).toBe(3);
  });

  it('keeps only the first form part; later ones do nothing and do not weaken the signal', () => {
    const b = new Board(1, 8);
    b.set(0, 0, 'in-timer');
    b.set(0, 1, 'laser');
    b.set(0, 2, 'shockwave');
    b.set(0, 3, 'burn');
    b.setWire(at(0, 0), [at(0, 1), at(0, 2), at(0, 3)]);
    const a = activate(b, at(0, 0))!.attack;
    expect(a.form).toBe('laser');
    expect(a.damage).toBeCloseTo(10);
    expect(b.isOff(at(0, 2))).toBe(true);
    expect(b.isOff(at(0, 1))).toBe(false);
    expect(b.effectIndex(at(0, 3))).toBe(1);
    expect(a.burnCoef).toBeCloseTo(0.65 * SIGNAL_DECAY);
  });

  it('adds boost damage once per boost next to the input or a wired effect', () => {
    const b = new Board();
    b.set(1, 0, 'in-timer');
    b.set(1, 1, 'sniper');
    b.set(0, 1, 'boost');
    b.set(2, 0, 'boost');
    b.set(3, 3, 'boost');
    b.setWire(at(1, 0), [at(1, 1)]);
    expect(activate(b, at(1, 0))!.attack.damage).toBeCloseTo(10 * 2.2 * 1.6);
  });
});

describe('intervalOf', () => {
  it('scales the timer by wired effects and adjacent accel parts', () => {
    const b = new Board();
    b.set(0, 0, 'in-timer');
    b.set(0, 1, 'rapid');
    b.set(1, 0, 'accel');
    b.set(1, 1, 'sniper');
    b.setWire(at(0, 0), [at(0, 1)]);
    expect(intervalOf(b, at(0, 0))).toBeCloseTo(1 / 1.8 / 1.33);
  });

  it('gives move inputs a cooldown in seconds like timers', () => {
    const b = new Board();
    b.set(0, 0, 'in-move');
    expect(intervalOf(b, at(0, 0))).toBe(0.5);
  });

  it('is infinite for parts that are not inputs', () => {
    const b = new Board();
    b.set(0, 0, 'sniper');
    expect(intervalOf(b, at(0, 0))).toBe(Infinity);
  });
});

describe('new boosts', () => {
  it('lets an extend part lengthen nearby wires and cuts them when it leaves', () => {
    const b = new Board(1, 10);
    b.set(0, 1, 'in-timer');
    b.set(0, 0, 'extend');
    expect(b.capacity(at(0, 1))).toBe(8);
    const row = Array.from({ length: 8 }, (_, i) => at(0, i + 2));
    expect(b.setWire(at(0, 1), row)).toBe(true);
    b.set(0, 0, null);
    expect(b.wire(at(0, 1))).toHaveLength(6);
  });

  it('gives overcharge damage to inputs only and slows them', () => {
    const b = new Board();
    b.set(1, 0, 'in-timer');
    b.set(0, 0, 'overcharge');
    expect(activate(b, at(1, 0))!.attack.damage).toBeCloseTo(18);
    expect(intervalOf(b, at(1, 0))).toBeCloseTo(1.5);
  });

  it('treats wider scatter as a downside when grading', () => {
    expect(PART_BY_ID.get('wild+')!.mod!.scatter).toBeLessThan(PART_BY_ID.get('wild')!.mod!.scatter!);
    expect(PART_BY_ID.get('wild-')!.mod!.scatter).toBeGreaterThan(PART_BY_ID.get('wild')!.mod!.scatter!);
    expect(statLines(PART_BY_ID.get('wild')!).find((l) => l.text.startsWith('방향'))?.tone).toBe('bad');
  });
});
