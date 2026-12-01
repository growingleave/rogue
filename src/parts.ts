// 모든 수치는 초안용 임시값이다.
import {
  BRANCH_DAMAGE,
  BRANCH_LENGTH,
  BURN_TIME,
  LASER_TICKS,
  LASER_TICK_DAMAGE,
  LASER_TIME,
  PLAYER_SPEED,
  SHOCK_RADIUS,
} from './tuning';

export type PartKind = 'input' | 'effect' | 'boost';
export type Form = 'projectile' | 'laser' | 'shockwave';
export type Trigger = 'timer' | 'move' | 'still' | 'hits' | 'damage';
export type RangeShape = 'plus' | 'x' | 'ring' | 'row' | 'col';

const FORM_NAME: Record<Form, string> = { projectile: '투사체', laser: '레이저', shockwave: '충격파' };

export const RANGE_NAME: Record<RangeShape, string> = {
  plus: '십자 (상하좌우 4칸)',
  x: '대각선 4칸',
  ring: '주변 8칸',
  row: '같은 가로줄 전체',
  col: '같은 세로줄 전체',
};

// 효과 파츠의 계수. 피해 계수는 모두 "공격 피해 × 계수"로 계산한다.
export interface EffectMod {
  damageMul?: number;
  speedMul?: number;
  // 공격 속도 증감. +0.8 = 1.8배 자주 발동, -0.3 = 쿨타임 1.3배. 어느 쪽도 0에 닿지 않는다.
  rate?: number;
  sizeMul?: number;
  extraCount?: number;
  explodeRadius?: number;
  explodeCoef?: number;
  splitCount?: number;
  splitCoef?: number;
  burnCoef?: number;
  pierce?: number;
  homing?: number;
}

export interface PartDef {
  id: string;
  name: string;
  kind: PartKind;
  icon: string;
  desc: string;
  trigger?: Trigger;
  damage?: number;
  cooldown?: number;
  // 적중 누적·피해 누적: 쿨타임 1초당 필요한 적중 수·피해량. 기준값 = 쿨타임 × per.
  per?: number;
  // 입력 파츠의 와이어 용량.
  wire?: number;
  // 와이어에서 차지하는 칸 수. 없으면 1.
  weight?: number;
  // 공격 형태 파츠. 한 와이어에서 첫 번째 형태 파츠만 작동한다.
  form?: Form;
  mod?: EffectMod;
  // 독립 파츠의 범위.
  range?: RangeShape;
  boostDamage?: number;
  // 범위 안 입력 파츠의 공격 속도 증감. rate와 같은 규칙.
  accelRate?: number;
  // 계수 배율 파츠: 범위 안 파츠 설명의 모든 숫자(장점과 단점 모두)에 곱한다.
  coefScale?: number;
  // 등급: 1 = 강화형, -1 = 저하형. base는 원래 파츠 id.
  grade?: Grade;
  base?: string;
}

export type Grade = 1 | -1;

export const PARTS: PartDef[] = [
  {
    id: 'in-timer',
    name: '타이머',
    kind: 'input',
    icon: '◷',
    trigger: 'timer',
    damage: 10,
    cooldown: 1,
    wire: 6,
    desc: '쿨타임마다 와이어를 따라 신호를 보내 가장 가까운 적을 공격한다.',
  },
  {
    id: 'in-move',
    name: '이동',
    kind: 'input',
    icon: '⇝',
    trigger: 'move',
    damage: 8,
    cooldown: 0.5,
    wire: 6,
    desc: '움직인 거리가 쌓이면 와이어를 따라 신호를 보내 공격한다. 멈춰 있으면 발동하지 않는다.',
  },
  {
    id: 'in-still',
    name: '정지',
    kind: 'input',
    icon: '■',
    trigger: 'still',
    damage: 14,
    cooldown: 0.8,
    wire: 7,
    desc: '멈춰 있는 동안 쿨타임마다 공격한다. 움직이는 동안은 쌓이지 않는다.',
  },
  {
    id: 'in-hits',
    name: '적중 누적',
    kind: 'input',
    icon: '◎',
    trigger: 'hits',
    damage: 12,
    cooldown: 1,
    per: 10,
    wire: 7,
    desc: '다른 와이어의 공격이 적에게 맞은 횟수가 쌓이면 공격한다. 자기 와이어의 적중은 세지 않는다.',
  },
  {
    id: 'in-damage',
    name: '피해 누적',
    kind: 'input',
    icon: '∑',
    trigger: 'damage',
    damage: 15,
    cooldown: 1,
    per: 100,
    wire: 8,
    desc: '다른 와이어가 준 피해가 쌓이면 공격한다. 화상 같은 지속 피해도 센다. 자기 와이어의 피해는 세지 않는다.',
  },
  {
    id: 'sniper',
    name: '저격',
    kind: 'effect',
    icon: '저',
    desc: '한 발이 강하고 빠르지만 느리게 쏜다.',
    mod: { damageMul: 2.2, speedMul: 1.6, rate: -0.5 },
  },
  {
    id: 'shotgun',
    name: '산탄',
    kind: 'effect',
    icon: '산',
    desc: '여러 발을 부채꼴로 쏜다.',
    mod: { extraCount: 2, damageMul: 0.6 },
  },
  {
    id: 'rapid',
    name: '속사',
    kind: 'effect',
    icon: '속',
    desc: '자주 쏜다.',
    mod: { rate: 0.8, damageMul: 0.8 },
  },
  {
    id: 'giant',
    name: '거대화',
    kind: 'effect',
    icon: '거',
    desc: '탄이 커지고 강해지지만 느려진다.',
    mod: { sizeMul: 1.8, damageMul: 1.3, speedMul: 0.85 },
  },
  {
    id: 'power',
    name: '공격력',
    kind: 'effect',
    icon: '공',
    desc: '와이어에 이으면 그 공격이 강해진다.',
    mod: { damageMul: 1.3 },
  },
  {
    id: 'overdrive',
    name: '과출력',
    kind: 'effect',
    icon: '과',
    desc: '공격이 크게 강해지지만 느리게 쏜다.',
    mod: { damageMul: 1.5, rate: -0.3 },
  },
  {
    id: 'explode',
    name: '폭발',
    kind: 'effect',
    icon: '폭',
    desc: '맞은 곳에서 폭발한다.',
    mod: { explodeRadius: 55, explodeCoef: 0.5 },
  },
  {
    id: 'split',
    name: '분열',
    kind: 'effect',
    icon: '분',
    desc: '맞으면 작은 탄으로 갈라진다. 레이저는 처음 닿은 적에서 갈래로 갈라진다.',
    weight: 2,
    mod: { splitCount: 3, splitCoef: 0.5 },
  },
  {
    id: 'burn',
    name: '화상',
    kind: 'effect',
    icon: '화',
    desc: '맞은 적이 불탄다.',
    mod: { burnCoef: 0.5 },
  },
  {
    id: 'pierce',
    name: '관통',
    kind: 'effect',
    icon: '관',
    desc: '탄이 적을 뚫고 지나간다. 레이저에는 효과가 없다.',
    mod: { pierce: 2 },
  },
  {
    id: 'homing',
    name: '유도',
    kind: 'effect',
    icon: '유',
    desc: '탄이 적 쪽으로 휘어 따라간다. 레이저는 적 쪽으로 구부러진다.',
    mod: { homing: 5 },
  },
  {
    id: 'laser',
    name: '레이저',
    kind: 'effect',
    icon: '레',
    desc: '투사체 대신 잠깐 유지되는 레이저를 쏜다. 레이저 위의 모든 적을 맞힌다. 폭발·화상은 적마다 한 번만 터진다.',
    weight: 2,
    form: 'laser',
    mod: { damageMul: 0.8 },
  },
  {
    id: 'shockwave',
    name: '충격파',
    kind: 'effect',
    icon: '◌',
    form: 'shockwave',
    desc: '공격이 퍼져 나가는 고리가 된다. 고리가 지나가는 적을 모두 한 번씩 맞힌다.',
    mod: { damageMul: 0.7 },
  },
  {
    id: 'boost',
    name: '강화',
    kind: 'boost',
    icon: '+',
    range: 'plus',
    boostDamage: 0.3,
    desc: '와이어에 잇지 않아도 범위 안의 입력·효과 파츠가 만드는 공격을 강하게 한다.',
  },
  {
    id: 'boost-wide',
    name: '범위 강화',
    kind: 'boost',
    icon: '⊕',
    range: 'ring',
    boostDamage: 0.15,
    desc: '강화보다 약하지만 주변 8칸에 영향을 준다.',
  },
  {
    id: 'accel',
    name: '가속',
    kind: 'boost',
    icon: '»',
    range: 'plus',
    accelRate: 0.33,
    desc: '와이어에 잇지 않아도 범위 안의 입력 파츠를 더 자주 발동시킨다.',
  },
  {
    id: 'scale-up',
    name: '증폭기',
    kind: 'boost',
    icon: '×2',
    range: 'x',
    coefScale: 2,
    desc: '범위 안 파츠 설명의 모든 숫자를 2배로 만든다. 장점과 단점이 모두 2배가 된다.',
  },
  {
    id: 'scale-flip',
    name: '반전기',
    kind: 'boost',
    icon: '×-1',
    range: 'plus',
    coefScale: -1,
    desc: '범위 안 파츠 설명의 모든 숫자에 -1을 곱한다. 장점은 단점이 되고 단점은 장점이 된다.',
  },
  {
    id: 'scale-half',
    name: '감쇠기',
    kind: 'boost',
    icon: '×½',
    range: 'ring',
    coefScale: 0.5,
    desc: '범위 안 파츠 설명의 모든 숫자를 절반으로 만든다. 장점과 단점이 모두 약해진다.',
  },
];



// 공격 속도 증감을 쿨타임 배수로. +v면 1/(1+v), -v면 1+v.
export const cooldownMulOf = (rate: number) => (rate >= 0 ? 1 / (1 + rate) : 1 - rate);

// 곱하는 계수(피해·탄속·크기)의 하한(임시값). "모든 숫자 ×2"로 0 아래로 내려가는 것을 막는다.
export const MIN_MUL = 0.1;

const MUL_KEYS = ['damageMul', 'speedMul', 'sizeMul'] as const;
const ADD_KEYS = [
  'rate',
  'extraCount',
  'explodeRadius',
  'explodeCoef',
  'splitCount',
  'splitCoef',
  'burnCoef',
  'pierce',
  'homing',
] as const;

// 곱하는 계수는 설명에 보이는 증감(%)에 k를 곱한다. 예: ×1.5(+50%) → k=2면 +100%(×2).
const scaleMul = (m: number, k: number) => Math.max(MIN_MUL, 1 + (m - 1) * k);

// 배율 k를 적용한 파츠: 파츠 설명에 보이는 모든 숫자에 k를 곱한다.
// 곱하는 계수는 증감(%)에, 더하는 계수(탄 수·폭발 계수 등)는 값 자체에 곱한다.
// 예: 과출력 피해 +50%, 공격 속도 -30% → k=2면 +100%, -60% / k=-1이면 -50%, +30% / k=0.5면 +25%, -15%.
// 공격 속도는 +쪽(더 자주)과 -쪽(쿨타임이 길어짐) 모두 0에 닿지 않아, ×2를 해도 폭주하지 않는다.
// 계수 배율 파츠(증폭기 등)와 와이어의 신호 감쇠가 모두 이 함수를 쓴다.
export function scalePart(p: PartDef, k: number): PartDef {
  if (k === 1 || p.coefScale !== undefined || p.kind === 'input') return p;
  const out: PartDef = { ...p };
  if (p.mod) {
    const mod: EffectMod = { ...p.mod };
    for (const key of MUL_KEYS) if (mod[key] !== undefined) mod[key] = scaleMul(mod[key]!, k);
    for (const key of ADD_KEYS) if (mod[key] !== undefined) mod[key] = mod[key]! * k;
    out.mod = mod;
  }
  if (p.boostDamage !== undefined) out.boostDamage = p.boostDamage * k;
  if (p.accelRate !== undefined) out.accelRate = p.accelRate * k;
  return out;
}

// 강화형: 장점 ×1.5, 단점 ×0.6. 저하형: 장점 ×0.7, 단점 ×1.3. 입력 파츠는 기본 피해 ×1.3 / ×0.75. (모두 임시값)
export const GRADE_RULE = {
  1: { good: 1.5, bad: 0.6, input: 1.3, suffix: '+', label: '강화형' },
  [-1]: { good: 0.7, bad: 1.3, input: 0.75, suffix: '-', label: '저하형' },
} as const;

const COUNT_KEYS = new Set(['extraCount', 'splitCount', 'pierce']);

// 등급 파츠: 장점과 단점을 따로 키우거나 줄인다. 계수 배율 파츠(증폭기 등)에는 등급이 없다.
export function gradePart(p: PartDef, g: Grade): PartDef {
  const rule = GRADE_RULE[g];
  const out: PartDef = {
    ...p,
    id: `${p.id}${rule.suffix}`,
    name: `${p.name}${rule.suffix}`,
    grade: g,
    base: p.id,
    desc: `${rule.label}: 장점 ×${rule.good}, 단점 ×${rule.bad}. ${p.desc}`,
  };
  const adjust = (dev: number) => dev * (dev > 0 ? rule.good : rule.bad);
  if (p.kind === 'input') {
    out.damage = Math.round((p.damage ?? 0) * rule.input * 10) / 10;
    out.desc = `${rule.label}: 기본 피해 ×${rule.input}. ${p.desc}`;
  }
  if (p.mod) {
    const mod: EffectMod = { ...p.mod };
    for (const key of MUL_KEYS) if (mod[key] !== undefined) mod[key] = 1 + adjust(mod[key]! - 1);
    for (const key of ADD_KEYS) {
      if (mod[key] === undefined) continue;
      const v = adjust(mod[key]!);
      mod[key] = COUNT_KEYS.has(key) ? Math.max(1, Math.round(v)) : Math.round(v * 100) / 100;
    }
    out.mod = mod;
  }
  if (p.boostDamage !== undefined) out.boostDamage = adjust(p.boostDamage);
  if (p.accelRate !== undefined) out.accelRate = adjust(p.accelRate);
  return out;
}

export const gradable = (p: PartDef) => p.coefScale === undefined;

// 강화형·저하형까지 모든 파츠. PARTS는 기본 파츠만이다(테스트 모드 목록).
export const ALL_PARTS: PartDef[] = PARTS.flatMap((p) =>
  gradable(p) ? [p, gradePart(p, 1), gradePart(p, -1)] : [p],
);

export const PART_BY_ID = new Map(ALL_PARTS.map((p) => [p.id, p]));

// 좋은 수치는 good(파란 글자), 나쁜 수치는 bad(빨간 글자), 설명은 plain.
export type Tone = 'good' | 'bad' | 'plain';
export interface StatLine {
  text: string;
  tone: Tone;
}

const num = (v: number) => Number(v.toFixed(2)).toString();
const pct = (v: number) => `${Math.round(v * 100)}%`;
const signed = (v: number) => (v >= 0 ? `+${num(v)}` : num(v));
// 곱하는 계수를 증감 %로: ×1.5 → +50%, ×0.55 → -45%.
const change = (m: number) => {
  const d = Math.round((m - 1) * 100);
  return d >= 0 ? `+${d}%` : `${d}%`;
};
// 클수록 좋은 값이면 up = true.
const toneOf = (v: number, up: boolean): Tone => (v === 0 ? 'plain' : v > 0 === up ? 'good' : 'bad');

export function statLines(p: PartDef): StatLine[] {
  const out: StatLine[] = [];
  const plain = (text: string) => out.push({ text, tone: 'plain' });
  if (p.kind === 'input') {
    const cd = p.cooldown ?? 0;
    plain(`기본 피해 ${num(p.damage ?? 0)}`);
    plain(`쿨타임 ${num(cd)}초`);
    if (p.trigger === 'move') {
      plain(`쿨타임 ${num(cd)}초 × 이동속도 ${PLAYER_SPEED} = ${num(cd * PLAYER_SPEED)}px 움직일 때마다 발동`);
    } else if (p.trigger === 'still') {
      plain(`멈춰 있는 동안 ${num(cd)}초마다 발동`);
    } else if (p.trigger === 'hits') {
      plain(`쿨타임 ${num(cd)}초 × ${p.per} = 적중 ${num(cd * (p.per ?? 0))}번마다 발동`);
    } else if (p.trigger === 'damage') {
      plain(`쿨타임 ${num(cd)}초 × ${p.per} = 피해 ${num(cd * (p.per ?? 0))}마다 발동`);
    }
    plain(`와이어 용량 ${p.wire ?? 0}칸`);
  }
  if ((p.weight ?? 1) > 1) out.push({ text: `무게 ${p.weight}: 와이어 ${p.weight}칸을 차지`, tone: 'bad' });
  if (p.range) plain(`범위: ${RANGE_NAME[p.range]}`);
  const m = p.mod ?? {};
  if (p.form) plain(`공격 형태: ${FORM_NAME[p.form]}. 한 와이어에서 첫 번째 형태 파츠만 작동`);
  if (p.form === 'laser') {
    plain(`레이저: ${num(LASER_TIME)}초 동안 ${LASER_TICKS}번 연타, 1번 피해 = 공격 피해 × ${num(LASER_TICK_DAMAGE)}`);
  }
  if (p.form === 'shockwave') plain(`충격파: 반경 ${SHOCK_RADIUS}px까지 퍼짐`);
  const mul = (v: number | undefined, label: string, up = true) => {
    if (v !== undefined) out.push({ text: `${label} ${change(v)}`, tone: toneOf(v - 1, up) });
  };
  const add = (v: number | undefined, text: (v: number) => string) => {
    if (v !== undefined) out.push({ text: text(v), tone: toneOf(v, true) });
  };
  mul(m.damageMul, '피해');
  add(m.rate, (v) => `공격 속도 ${change(1 + v)}`);
  mul(m.speedMul, '탄속·레이저 길이·충격파 반경');
  mul(m.sizeMul, '탄 크기');
  add(m.extraCount, (v) => `탄 수 ${signed(v)}`);
  add(m.explodeRadius, (v) => `폭발 반경 ${num(v)}px`);
  add(m.explodeCoef, (v) => `폭발 피해 = 공격 피해 × ${num(v)}`);
  add(m.splitCount, (v) => `분열: 작은 탄 ${num(v)}개 / 레이저는 ${num(v)}갈래`);
  add(
    m.splitCoef,
    (v) =>
      `조각 피해 = 공격 피해 × ${num(v)} / 갈래 피해 = 공격 피해 × ${num(BRANCH_DAMAGE)}, 갈래 길이 ${pct(BRANCH_LENGTH)}`,
  );
  add(m.burnCoef, (v) => `화상: 초당 공격 피해 × ${num(v)}, ${BURN_TIME}초`);
  add(m.pierce, (v) => `관통 ${signed(v)}명`);
  add(m.homing, (v) => `유도 세기 ${num(v)} (초당 회전 각도, 라디안)`);
  add(p.boostDamage, (v) => `범위 안 파츠의 공격 피해 ${v >= 0 ? '+' : ''}${pct(v)}`);
  add(p.accelRate, (v) => `범위 안 입력 파츠 공격 속도 ${change(1 + v)}`);
  if (p.coefScale !== undefined) plain(`범위 안 파츠 설명의 모든 숫자 ×${num(p.coefScale)}`);
  return out;
}
