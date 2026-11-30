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
  cooldownMul?: number;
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
  // 공격 형태 파츠. 와이어를 구간으로 나눈다.
  form?: Form;
  mod?: EffectMod;
  // 독립 파츠의 범위.
  range?: RangeShape;
  boostDamage?: number;
  accelMul?: number;
  // 계수 배율 파츠: 범위 안 파츠의 모든 계수(장점과 단점 모두)에 곱한다.
  coefScale?: number;
}

export const PARTS: PartDef[] = [
  {
    id: 'in-timer',
    name: '타이머',
    kind: 'input',
    icon: '◷',
    trigger: 'timer',
    damage: 10,
    cooldown: 1,
    wire: 4,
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
    wire: 4,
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
    wire: 5,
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
    wire: 5,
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
    wire: 6,
    desc: '다른 와이어가 준 피해가 쌓이면 공격한다. 화상 같은 지속 피해도 센다. 자기 와이어의 피해는 세지 않는다.',
  },
  {
    id: 'sniper',
    name: '저격',
    kind: 'effect',
    icon: '저',
    desc: '한 발이 강하고 빠르지만 느리게 쏜다.',
    mod: { damageMul: 2.2, speedMul: 1.6, cooldownMul: 1.5 },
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
    mod: { cooldownMul: 0.55, damageMul: 0.8 },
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
    mod: { damageMul: 1.5, cooldownMul: 1.3 },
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
    id: 'projectile',
    name: '투사체',
    kind: 'effect',
    icon: '•',
    form: 'projectile',
    desc: '공격 형태를 투사체로 정한다. 와이어 처음이 아니면 앞 공격이 맞은 자리에서 투사체가 이어서 나간다.',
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
    accelMul: 0.75,
    desc: '와이어에 잇지 않아도 범위 안의 입력 파츠를 더 자주 발동시킨다.',
  },
  {
    id: 'scale-up',
    name: '증폭기',
    kind: 'boost',
    icon: '×2',
    range: 'x',
    coefScale: 2,
    desc: '범위 안 파츠의 모든 계수를 2배로 만든다. 장점과 단점이 모두 2배가 된다.',
  },
  {
    id: 'scale-flip',
    name: '반전기',
    kind: 'boost',
    icon: '×-1',
    range: 'plus',
    coefScale: -1,
    desc: '범위 안 파츠의 모든 계수를 뒤집는다. 장점은 단점이 되고 단점은 장점이 된다.',
  },
  {
    id: 'scale-half',
    name: '감쇠기',
    kind: 'boost',
    icon: '×½',
    range: 'ring',
    coefScale: 0.5,
    desc: '범위 안 파츠의 모든 계수를 절반으로 만든다. 장점과 단점이 모두 약해진다.',
  },
];

export const PART_BY_ID = new Map(PARTS.map((p) => [p.id, p]));

// 곱하는 계수의 하한. 거듭제곱 방식에서는 거의 닿지 않는 안전장치다.
export const MIN_MUL = 0.1;

const MUL_KEYS = ['damageMul', 'speedMul', 'cooldownMul', 'sizeMul'] as const;
const ADD_KEYS = [
  'extraCount',
  'explodeRadius',
  'explodeCoef',
  'splitCount',
  'splitCoef',
  'burnCoef',
  'pierce',
  'homing',
] as const;

const scaleMul = (m: number, k: number) => Math.max(MIN_MUL, m ** k);

// 계수 배율 k를 적용한 파츠. 곱하는 계수는 k번 곱하고(거듭제곱), 더하는 계수는 값 자체에 k를 곱한다.
// 예: 피해 ×1.5, 쿨타임 ×1.3 → k=2면 피해 ×2.25, 쿨타임 ×1.69 / k=-1이면 역수라 피해 ×0.67, 쿨타임 ×0.77.
// 강화의 피해 +30%는 피해 ×1.3으로 보고 같은 방식으로 바꾼다.
export function scalePart(p: PartDef, k: number): PartDef {
  if (k === 1 || p.coefScale !== undefined || p.kind === 'input') return p;
  const out: PartDef = { ...p };
  if (p.mod) {
    const mod: EffectMod = { ...p.mod };
    for (const key of MUL_KEYS) if (mod[key] !== undefined) mod[key] = scaleMul(mod[key]!, k);
    for (const key of ADD_KEYS) if (mod[key] !== undefined) mod[key] = mod[key]! * k;
    out.mod = mod;
  }
  if (p.boostDamage !== undefined) out.boostDamage = scaleMul(1 + p.boostDamage, k) - 1;
  if (p.accelMul !== undefined) out.accelMul = scaleMul(p.accelMul, k);
  return out;
}

const num = (v: number) => Number(v.toFixed(2)).toString();
const pct = (v: number) => `${Math.round(v * 100)}%`;
const signed = (v: number) => (v >= 0 ? `+${num(v)}` : num(v));

export function statLines(p: PartDef): string[] {
  const out: string[] = [];
  if (p.kind === 'input') {
    const cd = p.cooldown ?? 0;
    out.push(`기본 피해 ${num(p.damage ?? 0)}`, `쿨타임 ${num(cd)}초`);
    if (p.trigger === 'move') {
      out.push(`쿨타임 ${num(cd)}초 × 이동속도 ${PLAYER_SPEED} = ${num(cd * PLAYER_SPEED)}px 움직일 때마다 발동`);
    } else if (p.trigger === 'still') {
      out.push(`멈춰 있는 동안 ${num(cd)}초마다 발동`);
    } else if (p.trigger === 'hits') {
      out.push(`쿨타임 ${num(cd)}초 × ${p.per} = 적중 ${num(cd * (p.per ?? 0))}번마다 발동`);
    } else if (p.trigger === 'damage') {
      out.push(`쿨타임 ${num(cd)}초 × ${p.per} = 피해 ${num(cd * (p.per ?? 0))}마다 발동`);
    }
    out.push(`와이어 용량 ${p.wire ?? 0}칸`);
  }
  if ((p.weight ?? 1) > 1) out.push(`무게 ${p.weight}: 와이어 ${p.weight}칸을 차지`);
  if (p.range) out.push(`범위: ${RANGE_NAME[p.range]}`);
  const m = p.mod ?? {};
  if (p.form) {
    out.push(`공격 형태: ${FORM_NAME[p.form]}. 와이어 중간에 있으면 앞 공격이 맞은 자리에서 이어서 발동`);
  }
  if (p.form === 'laser') {
    out.push(`레이저: ${num(LASER_TIME)}초 동안 ${LASER_TICKS}번 연타, 1번 피해 = 공격 피해 × ${num(LASER_TICK_DAMAGE)}`);
  }
  if (p.form === 'shockwave') out.push(`충격파: 반경 ${SHOCK_RADIUS}px까지 퍼짐`);
  if (m.damageMul !== undefined) out.push(`피해 ×${num(m.damageMul)}`);
  if (m.speedMul !== undefined) out.push(`탄속·레이저 길이·충격파 반경 ×${num(m.speedMul)}`);
  if (m.cooldownMul !== undefined) out.push(`쿨타임 ×${num(m.cooldownMul)}`);
  if (m.sizeMul !== undefined) out.push(`탄 크기 ×${num(m.sizeMul)}`);
  if (m.extraCount !== undefined) out.push(`탄 수 ${signed(m.extraCount)}`);
  if (m.explodeRadius !== undefined) out.push(`폭발 반경 ${num(m.explodeRadius)}px`);
  if (m.explodeCoef !== undefined) out.push(`폭발 피해 = 공격 피해 × ${num(m.explodeCoef)}`);
  if (m.splitCount !== undefined) {
    out.push(`분열: 작은 탄 ${num(m.splitCount)}개 / 레이저는 ${num(m.splitCount)}갈래`);
  }
  if (m.splitCoef !== undefined) {
    out.push(
      `조각 피해 = 공격 피해 × ${num(m.splitCoef)} / 갈래 피해 = 공격 피해 × ${num(BRANCH_DAMAGE)}, 갈래 길이 ${pct(BRANCH_LENGTH)}`,
    );
  }
  if (m.burnCoef !== undefined) out.push(`화상: 초당 공격 피해 × ${num(m.burnCoef)}, ${BURN_TIME}초`);
  if (m.pierce !== undefined) out.push(`관통 ${signed(m.pierce)}명`);
  if (m.homing !== undefined) out.push(`유도 세기 ${num(m.homing)} (초당 회전 각도, 라디안)`);
  if (p.boostDamage !== undefined) out.push(`범위 안 파츠의 공격 피해 ${p.boostDamage >= 0 ? '+' : ''}${pct(p.boostDamage)}`);
  if (p.accelMul !== undefined) out.push(`범위 안 입력 파츠 쿨타임 ×${num(p.accelMul)}`);
  if (p.coefScale !== undefined) out.push(`범위 안 파츠의 모든 계수 ×${num(p.coefScale)}`);
  return out;
}
