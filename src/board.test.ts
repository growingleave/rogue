import { describe, expect, it, vi } from 'vitest';
import { BASE_ATTACK, Board, activate, combine, intervalOf } from './board';
import { PART_BY_ID, cooldownMulOf, scalePart, statLines } from './parts';
import { PLAYER_SPEED } from './tuning';

// 와이어 부하(적정 개수 버프·과부하)는 load.test.ts에서 따로 확인한다. 여기서는 다른 계산만 보도록 끈다.
vi.mock('./tuning', async (orig) => ({ ...(await orig<typeof import('./tuning')>()), LOAD_BONUS: 0, LOAD_PENALTY: 0 }));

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
  it('multiplies every shown change: +40% becomes +80% when doubled', () => {
    const od = PART_BY_ID.get('overdrive')!;
    const doubled = scalePart(od, 2).mod!;
    expect(doubled.damageMul).toBeCloseTo(1.8);
    expect(doubled.damageAdd).toBeCloseTo(4);
    expect(doubled.rate).toBeCloseTo(-0.6);
    const flipped = scalePart(od, -1).mod!;
    expect(flipped.damageMul).toBeCloseTo(0.6);
    expect(flipped.damageAdd).toBeCloseTo(-2);
    expect(flipped.rate).toBeCloseTo(0.3);
    const halved = scalePart(od, 0.5).mod!;
    expect(halved.damageMul).toBeCloseTo(1.2);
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
    expect(scalePart(PART_BY_ID.get('explode')!, 2).mod).toEqual({ explodeRadius: 110, explodeCoef: 0.56 });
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
    // 과출력 ×1.4 +2 → 2배: ×1.8 +4.
    expect(activate(b, at(0, 1))!.attack.damage).toBeCloseTo((10 + 4) * 1.8);
    expect(intervalOf(b, at(0, 1))).toBeCloseTo(1.6);
    b.set(1, 0, null);
    // 오른쪽이 아니면(아래·대각선) 효과가 없다.
    b.set(2, 1, 'scale-up');
    b.set(2, 2, 'scale-up');
    expect(activate(b, at(0, 1))!.attack.damage).toBeCloseTo((10 + 2) * 1.4);
    b.set(2, 1, null);
    b.set(2, 2, null);
    b.set(1, 0, 'scale-flip');
    expect(activate(b, at(0, 1))!.attack.damage).toBeCloseTo((10 - 2) * 0.6);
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
    expect(a.damage).toBeCloseTo(10 * 1.45);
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

  it('has no length limit and keeps the wire when a heavy part lands on it', () => {
    const b = new Board(1, 12);
    b.set(0, 0, 'in-timer');
    const row = Array.from({ length: 11 }, (_, i) => at(0, i + 1));
    expect(b.setWire(at(0, 0), row)).toBe(true);
    b.set(0, 2, 'laser');
    expect(b.wire(at(0, 0))).toEqual(row);
  });

  it('counts heavy parts by their weight toward the wire load', () => {
    const b = new Board(1, 8);
    b.set(0, 0, 'in-timer');
    b.set(0, 1, 'laser');
    b.set(0, 2, 'split');
    b.set(0, 3, 'power');
    b.setWire(at(0, 0), [at(0, 1), at(0, 2), at(0, 3), at(0, 4)]);
    expect(b.loadOf(at(0, 0)).count).toBe(5);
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
  it('shows attack, the trigger condition and the fit count for inputs', () => {
    const lines = texts('in-move');
    expect(lines).toEqual(['공격력 7 (공격력 계수 ×0.7)', `공격 속도: ${0.5 * PLAYER_SPEED}px 움직일 때마다 발동`, '적정 파츠 4개']);
  });

  it('expresses count-based inputs as a plain condition', () => {
    expect(texts('in-hits')).toContain('공격 속도: 다른 와이어 적중 5번마다 발동');
    expect(statLines(PART_BY_ID.get('in-hits')!)[1].marks).toEqual([
      { text: '공격 속도', cls: 'speed' },
      { text: '5번', cls: 'speed' },
    ]);
    // 공격 속도 감소: "공격 속도"는 공격 속도 색, 값은 나쁨(빨강).
    expect(statLines(PART_BY_ID.get('sniper')!)[2].marks).toEqual([
      { text: '공격 속도', cls: 'speed' },
      { text: '×0.67', cls: 'bad' },
    ]);
    expect(texts('in-damage')).toContain('공격 속도: 다른 와이어 피해 50마다 발동');
    expect(texts('laser')).toContain('무게 2: 부하 2개로 셈');
  });

  it('lists every modifier of an effect as a change, marking upsides good and downsides bad', () => {
    const tt = (id: string) => statLines(PART_BY_ID.get(id)!).map(({ text, tone }) => ({ text, tone }));
    expect(tt('sniper')).toEqual([
      { text: '공격력 +2', tone: 'good' },
      { text: '공격력 배율 ×1.6', tone: 'good' },
      { text: '공격 속도 배율 ×0.67', tone: 'bad' },
      { text: '탄속 +60%', tone: 'good' },
      { text: '사거리 +30%', tone: 'good' },
    ]);
    expect(tt('rapid')).toEqual([
      { text: '공격력 배율 ×0.8', tone: 'bad' },
      { text: '공격 속도 +0.8', tone: 'good' },
    ]);
    expect(tt('power')).toEqual([{ text: '공격력 +3', tone: 'good' }]);
    // 능력치 이름은 능력치 색, 값은 좋음/나쁨 색.
    expect(statLines(PART_BY_ID.get('sniper')!).map((l) => l.marks?.[0].cls)).toEqual(['power', 'power', 'speed', 'velocity', 'range']);
    expect(statLines(PART_BY_ID.get('sniper')!)[3].marks![1]).toEqual({ text: '+60%', cls: 'good' });
    expect(tt('accel')).toContainEqual({ text: '범위 안 입력 파츠 공격 속도 배율 ×1.33', tone: 'good' });
    expect(statLines(PART_BY_ID.get('cooler')!).length).toBeGreaterThan(0);
    expect(statLines(PART_BY_ID.get('laser')!).find((l) => l.text.startsWith('무게'))?.tone).toBe('bad');
  });

  it('doubles every shown number under a doubling scaler', () => {
    const lines = statLines(scalePart(PART_BY_ID.get('overdrive')!, 2)).map((l) => l.text);
    expect(lines).toEqual(['공격력 +4', '공격력 배율 ×1.8', '공격 속도 배율 ×0.63']);
    const flipped = statLines(scalePart(PART_BY_ID.get('explode')!, -1));
    expect(flipped).toContainEqual({ text: '폭발 피해 = 공격력 × -0.28', tone: 'bad' });
  });
});

describe('activate', () => {
  it('fires a plain projectile with the input base damage when the wire has no effects', () => {
    const b = new Board();
    b.set(0, 0, 'in-timer');
    b.set(2, 0, 'in-move');
    b.setWire(at(0, 0), [at(0, 1)]);
    expect(activate(b, at(0, 0))!.attack).toEqual({ ...BASE_ATTACK, damage: 10 });
    expect(activate(b, at(2, 0))!.attack.damage).toBe(7);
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
    expect(a.attack.pierce).toBe(1);
    expect(a.attack.explodeRadius).toBe(0);
    expect(a.attack.burnCoef).toBe(0);
    expect(a.attack.damage).toBeCloseTo(10 * 0.55);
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
    expect(a.damage).toBeCloseTo(10 * 0.55);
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

  it('keeps only the first form part; later ones do nothing', () => {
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
    expect(a.burnCoef).toBeCloseTo(0.4);
  });

  it('adds boost damage once per boost next to the input or a wired effect', () => {
    const b = new Board();
    b.set(1, 0, 'in-timer');
    b.set(1, 1, 'sniper');
    b.set(0, 1, 'boost');
    b.set(2, 0, 'boost');
    b.set(3, 3, 'boost');
    b.setWire(at(1, 0), [at(1, 1)]);
    expect(activate(b, at(1, 0))!.attack.damage).toBeCloseTo((10 + 2) * 1.6 * 1.6);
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

  it('adds flat attack speed and multiplies multipliers and decreases', () => {
    const b = new Board(2, 4);
    b.set(0, 0, 'in-timer');
    b.set(0, 1, 'rapid');
    b.set(0, 2, 'rapid');
    b.set(0, 3, 'sniper');
    b.set(1, 0, 'accel');
    b.setWire(at(0, 0), [at(0, 1), at(0, 2), at(0, 3)]);
    // 속사 +0.8 두 개 = 2.6배, 가속 ×1.33, 저격 ×1/1.5.
    expect(1 / intervalOf(b, at(0, 0))).toBeCloseTo(2.6 * 1.33 / 1.5);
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
  it('lets an extend part raise the fit count of nearby inputs', () => {
    const b = new Board(1, 10);
    b.set(0, 1, 'in-timer');
    expect(b.loadOf(at(0, 1)).fit).toBe(4);
    b.set(0, 0, 'extend');
    expect(b.loadOf(at(0, 1)).fit).toBe(6);
    b.set(0, 0, null);
    expect(b.loadOf(at(0, 1)).fit).toBe(4);
  });

  it('gives overcharge damage to inputs only and slows them', () => {
    const b = new Board();
    b.set(1, 0, 'in-timer');
    b.set(0, 0, 'overcharge');
    expect(activate(b, at(1, 0))!.attack.damage).toBeCloseTo(18);
    expect(intervalOf(b, at(1, 0))).toBeCloseTo(1.5);
  });

  it('treats wider scatter as a downside when grading', () => {
    // 강화형은 단점(흔들림)을 그대로 두고 장점(공격력)만 올린다.
    expect(PART_BY_ID.get('wild+')!.mod!.scatter).toBe(PART_BY_ID.get('wild')!.mod!.scatter!);
    expect(PART_BY_ID.get('wild+')!.mod!.damageMul!).toBeGreaterThan(PART_BY_ID.get('wild')!.mod!.damageMul!);
    expect(PART_BY_ID.get('wild-')!.mod!.scatter).toBeGreaterThan(PART_BY_ID.get('wild')!.mod!.scatter!);
    expect(statLines(PART_BY_ID.get('wild')!).find((l) => l.text.startsWith('방향'))?.tone).toBe('bad');
  });
});

describe('damage multipliers', () => {
  const dmg = (ids: string[]) => combine(ids.map((id) => PART_BY_ID.get(id)!)).damage;
  it('adds flat attack before the input coefficient and multiplies the rest', () => {
    // 공격력 +3 두 개: 10 + 6.
    expect(dmg(['power', 'power'])).toBeCloseTo(16);
    // 입력 계수: 이동(7) 9.1, 처치(40) 52.
    expect(combine([PART_BY_ID.get('power')!], 0, 7).damage).toBeCloseTo(9.1);
    expect(combine([PART_BY_ID.get('power')!], 0, 40).damage).toBeCloseTo(52);
    // 감소(×1 미만)와 형태 배율은 모두 곱한다.
    expect(dmg(['sniper', 'shotgun'])).toBeCloseTo(12 * 1.6 * 0.55);
    expect(dmg(['strike', 'sniper', 'power'])).toBeCloseTo(15 * 1.5 * 1.6);
    // 공격력 배율을 올리는 파츠는 겹치지 않는다: 가장 큰 배율 하나만(저격 ×1.6 > 과출력 ×1.4). 고정 증가는 모두 더한다.
    expect(dmg(['sniper', 'overdrive'])).toBeCloseTo(14 * 1.6);
    expect(dmg(['overdrive', 'sniper', 'charge'])).toBeCloseTo(18 * 1.6);
  });

  it('marks the multiplier parts that do not apply because a bigger one is on the same wire', () => {
    const b = new Board(1, 5);
    b.set(0, 0, 'in-timer');
    b.set(0, 1, 'overdrive');
    b.set(0, 2, 'sniper');
    b.set(0, 3, 'shotgun');
    b.setWire(at(0, 0), [at(0, 1), at(0, 2), at(0, 3)]);
    expect([...b.ignoredMuls()]).toEqual(['0,1']);
    b.set(0, 2, null);
    expect(b.ignoredMuls().size).toBe(0);
  });
});
