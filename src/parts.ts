// 모든 수치는 초안용 임시값이다.
import {
  AURA_RADIUS,
  AURA_TICKS,
  AURA_TICK_DAMAGE,
  AURA_TIME,
  BRANCH_DAMAGE,
  BRANCH_LENGTH,
  BURN_TIME,
  EMBER_TIME,
  LASER_TICKS,
  LASER_TICK_DAMAGE,
  LASER_TIME,
  MARK_TIME,
  MAX_TURRETS,
  ORBIT_RADIUS,
  ORBIT_SOLO_DAMAGE,
  ORBIT_TIME,
  PLAYER_SPEED,
  POISON_STACKS,
  POISON_TIME,
  REPEAT_DELAY,
  SHOCK_CLOSE,
  SHOCK_FAR_DAMAGE,
  SHOCK_NEAR_DAMAGE,
  SHOCK_RADIUS,
  SHOCK_STUN,
  SLOW_TIME,
  STRIKE_DELAY,
  STRIKE_RADIUS,
  SWING_RADIUS,
  TURRET_TICK,
  TURRET_TIME,
  BOUNCE_FALLOFF,
  CLOSE_FAR,
  CLOSE_NEAR,
  CRISIS_AT,
  ECHO_DELAY,
  FLAME_ANGLE,
  FLAME_EXTRA,
  FLAME_LENGTH,
  FLAME_TICKS,
  FLAME_TICK_DAMAGE,
  FLAME_TIME,
  MAX_MINES,
  MINE_LIFE,
  MINE_RADIUS,
  MINE_THROW,
  MINE_TRIGGER,
  RHYTHM_BEATS,
  WEAK_TIME,
  INFERNO_BLAST,
  INFERNO_FIXED,
  INFERNO_TAKEN,
  INFERNO_TIME,
  INFERNO_BURN_UP,
  ROT_PER,
  ROT_TIME,
  NET_COEF,
  NET_TICK,
  STORM_VOLT,
  ARC_TICK,
  ARC_STRIKE,
} from './tuning';

export type PartKind = 'input' | 'effect' | 'boost';
export type Form =
  | 'projectile'
  | 'laser'
  | 'shockwave'
  | 'swing'
  | 'aura'
  | 'strike'
  | 'boomerang'
  | 'orbit'
  | 'turret'
  | 'flame'
  | 'mine';
export type Trigger = 'timer' | 'move' | 'still' | 'hits' | 'damage' | 'kill' | 'hurt' | 'graze';
// 파츠 목록 탭: 입력, 형태, 성격, 명중, 독립.
export type PartGroup = 'input' | 'form' | 'trait' | 'hit' | 'boost';
export type RangeShape = 'plus' | 'x' | 'ring' | 'row' | 'col' | 'right';

export const FORM_NAME: Record<Form, string> = {
  projectile: '투사체',
  laser: '레이저',
  shockwave: '충격파',
  swing: '휘두르기',
  aura: '오라',
  strike: '낙뢰',
  boomerang: '부메랑',
  orbit: '궤도',
  turret: '터렛',
  flame: '화염방사',
  mine: '투척 지뢰',
};

const FORM_RULE: Partial<Record<Form, string>> = {
  flame: `화염방사: 조준 방향 ${Math.round((FLAME_ANGLE * 2 * 180) / Math.PI)}° 부채꼴, 길이 ${FLAME_LENGTH}px × 사거리. ${FLAME_TIME}초 동안 ${FLAME_TICKS}번, 1번 피해 = 공격 피해 × ${FLAME_TICK_DAMAGE}. 탄 수가 하나 늘 때마다 각도 +${Math.round((FLAME_EXTRA * 180) / Math.PI)}°. 불이 닿는 거리 안에 적이 있을 때만 뿜음`,
  mine: `투척 지뢰: 가까운 적 쪽으로 던지되 ${MINE_THROW}px × 사거리까지만 날아감. 떨어진 뒤 적이 ${MINE_TRIGGER}px 안에 오거나 ${MINE_LIFE}초가 지나면 반경 ${MINE_RADIUS}px 폭발. 탄 수만큼 던짐. 지뢰는 최대 ${MAX_MINES}개(넘으면 오래된 것부터 터짐)`,
  swing: `휘두르기: 조준 방향 120° 부채꼴, 반경 ${SWING_RADIUS}px. 탄 수가 하나 늘 때마다 각도 +40°`,
  aura: `오라: 플레이어 둘레 반경 ${AURA_RADIUS}px × 사거리, ${AURA_TIME}초 동안 ${AURA_TICKS}번, 1번 피해 = 공격 피해 × ${AURA_TICK_DAMAGE}. 탄 수가 하나 늘 때마다 반경 +30%`,
  strike: `낙뢰: ${STRIKE_DELAY}초 뒤 목표 자리에 반경 ${STRIKE_RADIUS}px 번개. 탄 수만큼 가까운 적 여럿에게`,
  boomerang: '부메랑: 날아갔다 돌아옴. 모든 적을 뚫고, 갈 때와 올 때 모두 맞힘. 유도면 가는 길에 휘고, 튕김이면 맞힌 뒤 다음 적으로 튕기다 돌아옴',
  orbit: `궤도: 공격이 똑바로 날아가는 대신 플레이어 주위 반경 ${ORBIT_RADIUS}px를 돈다. 도는 시간 ${ORBIT_TIME}초 × 사거리. 관통이 없으면 처음 맞힌 적에서 사라지는 대신 피해 ×${ORBIT_SOLO_DAMAGE}, 관통이 있으면 관통 수만큼 뚫고 계속 돈다. 탄 수가 하나 늘 때마다 구체가 하나 늘어남`,
  turret: `터렛: 지금 선 자리에 설치되어 ${TURRET_TIME}초 동안 ${TURRET_TICK}초마다 스스로 쏨(투사체, 사거리 안 가장 가까운 적을 겨눔). 터렛은 최대 ${MAX_TURRETS}개까지 있을 수 있고, 더 놓으면 오래된 것부터 사라짐`,
};

export const RANGE_NAME: Record<RangeShape, string> = {
  plus: '십자 (상하좌우 4칸)',
  x: '대각선 4칸',
  ring: '주변 8칸',
  row: '같은 가로줄 전체',
  col: '같은 세로줄 전체',
  right: '오른쪽 1칸',
};

// 효과 파츠의 계수. 피해 계수는 모두 "공격 피해 × 계수"로 계산한다.
export interface EffectMod {
  damageMul?: number;
  // 고정 공격력 증가: 기본 공격력 10에 더한 뒤 입력 계수를 곱한다(아이작식, 사용자 결정).
  damageAdd?: number;
  speedMul?: number;
  // 사거리 배수.
  rangeMul?: number;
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
  // 성격
  repeatCoef?: number;
  backCoef?: number;
  omni?: number;
  scatter?: number;
  accelShot?: number;
  // 명중
  poisonCoef?: number;
  shockCoef?: number;
  // 감전이 튀는 적 수.
  shockCount?: number;
  bounce?: number;
  markCoef?: number;
  critChance?: number;
  emberCoef?: number;
  slow?: number;
  knockback?: number;
  executeAt?: number;
  lifesteal?: number;
  // 테스트 중인 파츠
  echoChance?: number;
  rhythm?: number;
  closeShot?: number;
  crisis?: number;
  weaken?: number;
  arcCoef?: number;
  minimal?: number;
}

// 촉매 파츠: 범위 안 효과 파츠의 특정 계수를 늘린다(폭발 증폭기, 화염 촉매).
export interface Catalyst {
  keys: (keyof EffectMod)[];
  bonus: number;
  label: string;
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
  // 입력 파츠의 적정 효과 파츠 개수(임시값). 어려운 입력일수록 많다. 와이어 부하는 tuning.ts LOAD_* 참고.
  fit?: number;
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
  // 범위 안 입력 파츠의 공격 피해 증감(과충전·냉각기).
  inputBoost?: number;
  // 범위 안 입력 파츠의 적정 파츠 개수 증가(확장).
  wireBonus?: number;
  catalyst?: Catalyst;
  // 명중 효과 파츠(목록 탭 구분용).
  hit?: boolean;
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
    fit: 4,
    desc: '',
  },
  {
    id: 'in-move',
    name: '이동',
    kind: 'input',
    icon: '⇝',
    trigger: 'move',
    damage: 7,
    cooldown: 0.5,
    fit: 4,
    desc: '',
  },
  {
    id: 'in-still',
    name: '정지',
    kind: 'input',
    icon: '■',
    trigger: 'still',
    damage: 14,
    cooldown: 0.8,
    fit: 5,
    desc: '',
  },
  {
    id: 'in-hits',
    name: '적중 누적',
    kind: 'input',
    icon: '◎',
    trigger: 'hits',
    damage: 20,
    cooldown: 1,
    per: 5,
    fit: 5,
    desc: '',
  },
  {
    id: 'in-damage',
    name: '피해 누적',
    kind: 'input',
    icon: '∑',
    trigger: 'damage',
    damage: 30,
    cooldown: 1,
    per: 50,
    fit: 6,
    desc: '',
  },
  {
    id: 'in-kill',
    name: '처치',
    kind: 'input',
    icon: '☠',
    trigger: 'kill',
    damage: 40,
    cooldown: 1,
    per: 1,
    fit: 5,
    desc: '',
  },
  {
    id: 'in-hurt',
    name: '피격',
    kind: 'input',
    icon: '✚',
    trigger: 'hurt',
    damage: 25,
    cooldown: 1,
    per: 1,
    fit: 6,
    desc: '',
  },
  {
    id: 'in-graze',
    name: '스침',
    kind: 'input',
    icon: '≈',
    trigger: 'graze',
    damage: 30,
    cooldown: 0.5,
    per: 2,
    fit: 6,
    desc: '',
  },
  {
    id: 'sniper',
    name: '저격',
    kind: 'effect',
    icon: '저',
    desc: '한 발이 강하고 빠르지만 느리게 쏜다.',
    mod: { damageMul: 2.2, speedMul: 1.6, rangeMul: 1.3, rate: -0.5 },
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
    mod: { sizeMul: 1.8, damageAdd: 3, speedMul: 0.85 },
  },
  {
    id: 'power',
    name: '공격력',
    kind: 'effect',
    icon: '공',
    desc: '와이어에 이으면 그 공격이 강해진다.',
    mod: { damageAdd: 3 },
  },
  {
    id: 'overdrive',
    name: '과출력',
    kind: 'effect',
    icon: '과',
    desc: '공격이 크게 강해지지만 느리게 쏜다.',
    mod: { damageMul: 1.8, rate: -0.3 },
  },
  {
    id: 'long',
    name: '장거리',
    kind: 'effect',
    icon: '장',
    desc: '탄이 더 멀리, 레이저가 더 길게 나간다.',
    mod: { rangeMul: 1.6, damageAdd: 1 },
  },
  {
    id: 'mini',
    name: '소형화',
    kind: 'effect',
    icon: '소',
    desc: '탄이 작아지는 대신 한 발 더 쏜다.',
    mod: { sizeMul: 0.6, extraCount: 1, damageMul: 0.75 },
  },
  {
    id: 'charge',
    name: '차징',
    kind: 'effect',
    icon: '차',
    desc: '오래 모아 크고 강하게 쏜다.',
    mod: { rate: -0.8, damageMul: 2.5, sizeMul: 1.3 },
  },
  {
    id: 'repeat',
    name: '연발',
    kind: 'effect',
    icon: '연',
    desc: '잠깐 뒤 같은 공격을 한 번 더 한다.',
    mod: { repeatCoef: 0.5 },
  },
  {
    id: 'back',
    name: '후방 사격',
    kind: 'effect',
    icon: '후',
    desc: '반대쪽으로도 같은 공격을 한다. 방향이 없는 형태(충격파·오라·낙뢰·궤도·터렛·투척 지뢰)에는 효과가 없다.',
    mod: { backCoef: 1 },
  },
  {
    id: 'omni',
    name: '전방위',
    kind: 'effect',
    icon: '방',
    weight: 2,
    desc: '조준을 무시하고 네 방향으로 쏜다. 방향이 없는 형태에는 효과가 없다.',
    mod: { omni: 4, damageMul: 0.7 },
  },
  {
    id: 'wild',
    name: '무작위',
    kind: 'effect',
    icon: '무',
    desc: '방향이 제멋대로 흔들리는 대신 매우 강하다. 유도를 붙이면 흔들린 탄이 적에게 휘어 간다.',
    mod: { scatter: 0.6, damageMul: 2 },
  },
  {
    id: 'accelshot',
    name: '가속탄',
    kind: 'effect',
    icon: '가',
    desc: '탄이 날아갈수록 빨라지고 강해진다. 투사체·부메랑에만 효과가 있다.',
    mod: { accelShot: 0.6 },
  },
  {
    id: 'junk',
    name: '쓰레기',
    kind: 'effect',
    icon: '쓰',
    desc: '공격력·공격 속도·사거리·탄속이 모두 떨어진다. 반전기 왼쪽에 두면 모두 오른다.',
    mod: { damageMul: 0.7, rate: -0.3, rangeMul: 0.7, speedMul: 0.7 },
  },
  {
    id: 'explode',
    hit: true,
    name: '폭발',
    kind: 'effect',
    icon: '폭',
    desc: '맞은 곳에서 폭발한다.',
    mod: { explodeRadius: 55, explodeCoef: 0.5 },
  },
  {
    id: 'split',
    hit: true,
    name: '분열',
    kind: 'effect',
    icon: '분',
    desc: '맞으면 작은 탄으로 갈라진다. 레이저는 처음 닿은 적에서 사방으로 갈래가 퍼지고, 낙뢰는 둘레에 작은 낙뢰가 떨어진다. 부메랑의 작은 탄은 돌아오고, 궤도의 작은 탄은 플레이어 주위를 돈다.',
    weight: 2,
    mod: { splitCount: 3, splitCoef: 0.5 },
  },
  {
    id: 'burn',
    hit: true,
    name: '화상',
    kind: 'effect',
    icon: '화',
    desc: '맞은 적이 불탄다.',
    mod: { burnCoef: 0.65 },
  },
  {
    id: 'pierce',
    hit: true,
    name: '관통',
    kind: 'effect',
    icon: '관',
    desc: '탄이 적을 뚫고 지나간다. 레이저에는 효과가 없다.',
    mod: { pierce: 2 },
  },
  {
    id: 'homing',
    hit: true,
    name: '유도',
    kind: 'effect',
    icon: '유',
    desc: '탄이 적 쪽으로 휘어 따라간다. 레이저는 적 쪽으로 구부러지고, 부메랑은 가는 길에 휜다.',
    mod: { homing: 5 },
  },
  {
    id: 'poison',
    name: '독',
    kind: 'effect',
    icon: '독',
    hit: true,
    desc: '맞은 적이 중독된다. 여러 번 맞으면 겹친다.',
    mod: { poisonCoef: 0.2 },
  },
  {
    id: 'shock',
    name: '감전',
    kind: 'effect',
    icon: '감',
    hit: true,
    desc: '맞은 적 근처의 다른 적 여럿에게 피해가 튀고, 튄 적은 잠깐 기절한다(보스 제외).',
    mod: { shockCoef: 0.5, shockCount: 3 },
  },
  {
    id: 'bounce',
    name: '튕김',
    kind: 'effect',
    icon: '튕',
    hit: true,
    desc: '맞으면 다음으로 가까운 적에게 튕겨 간다. 튕길수록 피해가 줄어든다. 투사체·부메랑에만 효과가 있다. 부메랑은 튕김을 다 쓰면 돌아온다.',
    mod: { bounce: 2 },
  },
  {
    id: 'mark',
    name: '표식',
    kind: 'effect',
    icon: '표',
    hit: true,
    desc: '맞은 적이 잠시 모든 공격에 더 아프게 맞는다.',
    mod: { markCoef: 0.25 },
  },
  {
    id: 'crit',
    name: '치명타',
    kind: 'effect',
    icon: '치',
    hit: true,
    desc: '가끔 피해가 2배가 된다.',
    mod: { critChance: 0.15 },
  },
  {
    id: 'ember',
    name: '잔불',
    kind: 'effect',
    icon: '잔',
    hit: true,
    desc: '맞은 자리에 잠깐 불바닥이 남는다.',
    mod: { emberCoef: 0.3 },
  },
  {
    id: 'freeze',
    name: '빙결',
    kind: 'effect',
    icon: '빙',
    hit: true,
    desc: '맞은 적이 잠시 느려진다.',
    mod: { slow: 0.4 },
  },
  {
    id: 'knock',
    name: '넉백',
    kind: 'effect',
    icon: '넉',
    hit: true,
    desc: '맞은 적을 밀어낸다. 큰 적일수록 덜 밀린다.',
    mod: { knockback: 60 },
  },
  {
    id: 'execute',
    name: '처형',
    kind: 'effect',
    icon: '처',
    hit: true,
    desc: '체력이 조금 남은 적을 바로 쓰러뜨린다. 보스에게는 효과가 없다.',
    mod: { executeAt: 0.2 },
  },
  {
    id: 'leech',
    name: '흡혈',
    kind: 'effect',
    icon: '흡',
    hit: true,
    desc: '준 피해의 일부만큼 체력을 회복한다. 게임 모드에서만 의미가 있다.',
    mod: { lifesteal: 0.03 },
  },
  {
    id: 'laser',
    name: '레이저',
    kind: 'effect',
    icon: '레',
    desc: '투사체 대신 잠깐 유지되는 레이저를 쏜다. 레이저 위의 모든 적을 맞힌다. 폭발·화상은 적마다 한 번만 터진다.',
    weight: 2,
    form: 'laser',
  },
  {
    id: 'shockwave',
    name: '충격파',
    kind: 'effect',
    icon: '◌',
    form: 'shockwave',
    desc: '공격이 퍼져 나가는 고리가 된다. 고리가 지나가는 적을 모두 한 번씩 맞히고, 가까운 적일수록 아프다. 사거리가 늘면 고리와 최대 피해 범위가 함께 넓어진다.',
  },
  {
    id: 'swing',
    name: '휘두르기',
    kind: 'effect',
    icon: '⌒',
    form: 'swing',
    desc: '가까운 적 쪽으로 넓게 벤다. 범위 안의 적을 모두 맞힌다. 관통·유도는 효과가 없다.',
    mod: { damageMul: 1.4 },
  },
  {
    id: 'aura',
    name: '오라',
    kind: 'effect',
    icon: '◎',
    form: 'aura',
    desc: '플레이어 둘레에 잠깐 피해를 주는 영역이 생긴다. 사거리가 늘면 영역이 넓어진다. 폭발·화상 같은 명중 효과는 오라 한 번에 적마다 한 번만.',
  },
  {
    id: 'strike',
    name: '낙뢰',
    kind: 'effect',
    icon: 'ϟ',
    form: 'strike',
    desc: '목표 자리에 잠깐 뒤 번개가 떨어진다. 탄이 날아가지 않아 빗나가지 않지만 늦게 맞는다.',
    mod: { damageMul: 1.5 },
  },
  {
    id: 'boomerang',
    name: '부메랑',
    kind: 'effect',
    icon: '↺',
    form: 'boomerang',
    desc: '날아갔다가 플레이어에게 돌아온다. 적을 모두 뚫고 지나가며 갈 때와 올 때 모두 맞힌다. 튕김을 붙이면 맞힌 적에서 다음 적으로 튕긴 뒤 돌아온다.',
    mod: { damageMul: 0.9 },
  },
  {
    id: 'orbit',
    name: '궤도',
    kind: 'effect',
    icon: '⊙',
    form: 'orbit',
    desc: '지금 공격이 똑바로 날아가지 않고 플레이어 주위를 돈다. 관통이 없으면 한 번 맞히고 사라지지만 더 아프고, 관통을 붙이면 여러 적을 맞히며 계속 돈다.',
  },
  {
    id: 'turret',
    name: '터렛',
    kind: 'effect',
    icon: '⊡',
    weight: 2,
    form: 'turret',
    mod: { damageMul: 0.65 },
    desc: '공격 대신 그 자리에 터렛을 설치해, 터렛이 잠깐 동안 같은 공격을 대신 쏜다. 터렛은 한 번에 일정 수까지만 있을 수 있다.',
  },
  // ---------- 시험 중(테스트 모드 전용, 수치 임시) ----------
  {
    id: 'flame',
    name: '화염방사',
    kind: 'effect',
    icon: '火',
    form: 'flame',
    desc: '조준 방향 짧은 부채꼴로 잠깐 동안 불을 뿜는다. 범위 안의 적을 계속 태운다. 폭발·화상 같은 명중 효과는 한 번에 적마다 한 번만.',
  },
  {
    id: 'mine',
    name: '투척 지뢰',
    kind: 'effect',
    icon: '雷',
    form: 'mine',
    mod: { damageMul: 1.6 },
    desc: '가까운 적 쪽으로 지뢰를 짧게 던진다. 적이 다가오거나 잠시 뒤 터진다. 멀리는 못 던진다.',
  },
  {
    id: 'echo',
    name: '메아리',
    kind: 'effect',
    icon: '메',
    desc: '가끔 신호가 메아리를 빼고 와이어를 한 번 더 돈다. 입력이 한 번 더 발동한 것과 같다.',
    mod: { echoChance: 0.25 },
  },
  {
    id: 'rhythm',
    name: '3박자',
    kind: 'effect',
    icon: '3',
    desc: '이 입력이 발동할 때마다 약하게, 조금 세게, 아주 세게를 반복한다.',
    mod: { rhythm: 1 },
  },
  {
    id: 'closeshot',
    name: '역탄',
    kind: 'effect',
    icon: '역',
    desc: '가까운 적일수록 아프고 먼 적일수록 약하다.',
    mod: { closeShot: 1 },
  },
  {
    id: 'crisis',
    name: '위기',
    kind: 'effect',
    icon: '위',
    desc: '체력이 낮을 때만 크게 강해진다. 게임 모드와 보스 시험에서만 의미가 있다.',
    mod: { crisis: 1.5 },
  },
  {
    id: 'weaken',
    name: '약화',
    kind: 'effect',
    icon: '약',
    hit: true,
    desc: '맞은 적이 잠깐 동안 주는 피해가 줄어든다. 게임 모드와 보스 시험에서만 의미가 있다.',
    mod: { weaken: 0.3 },
  },
  {
    id: 'arc',
    name: '전류',
    kind: 'effect',
    icon: '≈',
    desc: '이 입력에서 나간 탄(투사체·부메랑·궤도·낙뢰)끼리 전기가 흘러, 그 사이를 지나는 적에게 피해를 준다. 가장 최근 탄은 다음 탄이 나올 때까지 플레이어와 이어져 있다.',
    mod: { arcCoef: 0.3 },
  },
  {
    id: 'minimal',
    name: '미니멀',
    kind: 'effect',
    icon: '미',
    desc: '와이어에 효과 파츠가 이것 하나뿐이면 강해진다.',
    mod: { minimal: 0.8 },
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
    id: 'overcharge',
    name: '과충전',
    kind: 'boost',
    icon: '⇑',
    range: 'plus',
    accelRate: -0.5,
    inputBoost: 0.8,
    desc: '범위 안 입력 파츠가 느리게 발동하는 대신 공격이 크게 강해진다.',
  },
  {
    id: 'cooler',
    name: '냉각기',
    kind: 'boost',
    icon: '❄',
    range: 'plus',
    accelRate: 0.67,
    inputBoost: -0.25,
    desc: '범위 안 입력 파츠가 자주 발동하는 대신 공격이 약해진다. 과충전의 반대.',
  },
  {
    id: 'extend',
    name: '확장',
    kind: 'boost',
    icon: '⇔',
    range: 'plus',
    wireBonus: 2,
    desc: '범위 안 입력 파츠가 과부하 없이 더 많은 파츠를 달 수 있다.',
  },
  {
    id: 'fire-cat',
    name: '화염 촉매',
    kind: 'boost',
    icon: '♨',
    range: 'ring',
    catalyst: { keys: ['burnCoef', 'emberCoef'], bonus: 1, label: '화상·잔불 피해' },
    desc: '범위 안 효과 파츠의 화상·잔불 피해를 키운다.',
  },
  {
    id: 'scale-up',
    name: '증폭기',
    kind: 'boost',
    icon: '×2',
    range: 'right',
    coefScale: 2,
    desc: '범위 안 파츠 설명의 모든 숫자를 2배로 만든다. 장점과 단점이 모두 2배가 된다.',
  },
  {
    id: 'scale-flip',
    name: '반전기',
    kind: 'boost',
    icon: '×-1',
    range: 'right',
    coefScale: -1,
    desc: '범위 안 파츠 설명의 모든 숫자에 -1을 곱한다. 장점은 단점이 되고 단점은 장점이 된다.',
  },
];



// 공격 속도 증감을 쿨타임 배수로. +v면 1/(1+v), -v면 1+v.
export const cooldownMulOf = (rate: number) => (rate >= 0 ? 1 / (1 + rate) : 1 - rate);

// 곱하는 계수(피해·탄속·크기)의 하한(임시값). "모든 숫자 ×2"로 0 아래로 내려가는 것을 막는다.
export const MIN_MUL = 0.1;

const MUL_KEYS = ['damageMul', 'speedMul', 'rangeMul', 'sizeMul'] as const;
const ADD_KEYS = [
  'rate',
  'damageAdd',
  'extraCount',
  'explodeRadius',
  'explodeCoef',
  'splitCount',
  'splitCoef',
  'burnCoef',
  'pierce',
  'homing',
  'repeatCoef',
  'backCoef',
  'omni',
  'scatter',
  'accelShot',
  'poisonCoef',
  'shockCoef',
  'shockCount',
  'bounce',
  'markCoef',
  'critChance',
  'emberCoef',
  'slow',
  'knockback',
  'executeAt',
  'lifesteal',
  'echoChance',
  'rhythm',
  'closeShot',
  'crisis',
  'weaken',
  'arcCoef',
  'minimal',
] as const;

// 클수록 나쁜 계수(무작위의 흔들림). 등급과 색을 정할 때 반대로 본다.
const BAD_UP = new Set<string>(['scatter']);

// 곱하는 계수는 설명에 보이는 증감(%)에 k를 곱한다. 예: ×1.5(+50%) → k=2면 +100%(×2).
const scaleMul = (m: number, k: number) => Math.max(MIN_MUL, 1 + (m - 1) * k);

// 배율 k를 적용한 파츠: 파츠 설명에 보이는 모든 숫자에 k를 곱한다.
// 곱하는 계수는 증감(%)에, 더하는 계수(탄 수·폭발 계수 등)는 값 자체에 곱한다.
// 예: 과출력 피해 +50%, 공격 속도 -30% → k=2면 +100%, -60% / k=-1이면 -50%, +30% / k=0.5면 +25%, -15%.
// 공격 속도는 +쪽(더 자주)과 -쪽(쿨타임이 길어짐) 모두 0에 닿지 않아, ×2를 해도 폭주하지 않는다.
// 계수 배율 파츠(증폭기 등)가 이 함수를 쓴다.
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
  if (p.inputBoost !== undefined) out.inputBoost = p.inputBoost * k;
  if (p.wireBonus !== undefined) out.wireBonus = p.wireBonus * k;
  if (p.catalyst) out.catalyst = { ...p.catalyst, bonus: p.catalyst.bonus * k };
  return out;
}

// 강화형: 장점 ×1.5, 단점 ×0.6. 저하형: 장점 ×0.7, 단점 ×1.3. 입력 파츠는 기본 피해 ×1.3 / ×0.75. (모두 임시값)
export const GRADE_RULE = {
  1: { good: 1.5, bad: 0.6, input: 1.3, suffix: '+', label: '강화형' },
  [-1]: { good: 0.7, bad: 1.3, input: 0.75, suffix: '-', label: '저하형' },
} as const;

const COUNT_KEYS = new Set(['extraCount', 'splitCount', 'pierce', 'omni', 'bounce', 'shockCount']);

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
    out.desc = `${rule.label}: 기본 피해 ×${rule.input}. ${p.desc}`.trim();
  }
  if (p.mod) {
    const mod: EffectMod = { ...p.mod };
    for (const key of MUL_KEYS) if (mod[key] !== undefined) mod[key] = 1 + adjust(mod[key]! - 1);
    for (const key of ADD_KEYS) {
      if (mod[key] === undefined) continue;
      const v = BAD_UP.has(key) ? -adjust(-mod[key]!) : adjust(mod[key]!);
      mod[key] = COUNT_KEYS.has(key) ? Math.max(1, Math.round(v)) : Math.round(v * 100) / 100;
    }
    out.mod = mod;
  }
  if (p.boostDamage !== undefined) out.boostDamage = adjust(p.boostDamage);
  if (p.accelRate !== undefined) out.accelRate = adjust(p.accelRate);
  if (p.inputBoost !== undefined) out.inputBoost = adjust(p.inputBoost);
  if (p.wireBonus !== undefined) out.wireBonus = Math.max(1, Math.round(adjust(p.wireBonus)));
  if (p.catalyst) out.catalyst = { ...p.catalyst, bonus: adjust(p.catalyst.bonus) };
  return out;
}

export function partGroup(p: PartDef): PartGroup {
  if (p.kind !== 'effect') return p.kind;
  if (p.form) return 'form';
  return p.hit ? 'hit' : 'trait';
}

export const gradable = (p: PartDef) => p.coefScale === undefined;

// 잠시 빼 둔 파츠: 상점·파츠 목록에 나오지 않는다(코드와 기존 배치는 남겨 둔다).
export const HIDDEN_PARTS = new Set(['swing']);

// 시험 중인 파츠: 테스트 모드 파츠 목록에만 나오고, 게임 모드(상점·인벤토리)에는 나오지 않는다.
export const TEST_ONLY_PARTS = new Set(['flame', 'mine', 'echo', 'rhythm', 'closeshot', 'crisis', 'weaken', 'minimal', 'arc']);

// 게임 모드 상점에 나오는 파츠인지.
export const inShop = (p: PartDef) => !HIDDEN_PARTS.has(p.id) && !TEST_ONLY_PARTS.has(p.id);

const withGrades = (p: PartDef) => (gradable(p) ? [p, gradePart(p, 1), gradePart(p, -1)] : [p]);

// 강화형·저하형까지 게임 모드 파츠(숨긴 파츠·시험 중 파츠 제외). 상점과 게임 모드 파츠 목록이 쓴다.
export const ALL_PARTS: PartDef[] = PARTS.filter(inShop).flatMap(withGrades);

// 숨긴 파츠까지 모든 파츠를 id로 찾는다.
export const PART_BY_ID = new Map(PARTS.flatMap(withGrades).map((p) => [p.id, p]));

// 시너지: 정해진 파츠들을 한 와이어에 연달아(사이에 다른 칸 없이) 이으면 추가 효과가 생긴다. 순서는 상관없다.
// 모은 개수에 따라 단계(tiers)가 있다. 한 파츠는 시너지 하나에만 센다. 수치는 임시.
export interface SynergyTier {
  count: number;
  text: string;
  // 이어지는 설명(들여 쓴 줄).
  more?: string;
}

export interface Synergy {
  id: string;
  name: string;
  parts: string[];
  tiers: SynergyTier[];
  // 모든 단계에 공통인 설명. 단계 줄 위에 한 줄로 보인다.
  desc?: string;
  // 시험 중: 테스트 모드에서만 발동하고 보인다.
  testOnly?: boolean;
}

const pctOf = (v: number) => `${Math.round(v * 100)}%`;
const burnUp = `화상 피해 +${pctOf(INFERNO_BURN_UP)}`;

export const SYNERGIES: Synergy[] = [
  {
    id: 'inferno',
    name: '불바다',
    parts: ['flame', 'burn', 'ember'],
    tiers: [
      { count: 2, text: burnUp },
      {
        count: 3,
        text: `이 와이어로 불 피해를 주면 적의 게이지가 오름`,
        more: `가득 차면 폭발(공격 피해 ×${INFERNO_BLAST}), ${INFERNO_TIME}초 동안 받는 불 피해 +${pctOf(INFERNO_TAKEN)}, 불 피해마다 고정 피해 ${INFERNO_FIXED}`,
      },
    ],
    testOnly: true,
  },
  {
    id: 'rot',
    name: '붕괴',
    parts: ['shock', 'burn', 'freeze', 'poison'],
    desc: `맞은 적은 ${ROT_TIME}초 동안 걸린 상태이상 1종마다 받는 피해 증가`,
    tiers: ROT_PER.map((v, i) => ({ count: i + 2, text: `+${pctOf(v)}` })),
    testOnly: true,
  },
  {
    id: 'storm',
    name: '뇌전',
    parts: ['arc', 'strike', 'shock'],
    tiers: [
      { count: 2, text: `전기 피해(전류·감전·낙뢰) +${pctOf(STORM_VOLT)}` },
      { count: 3, text: `감전된 적끼리 전기 줄로 이어져, 줄에 닿은 적에게 ${NET_TICK}초마다 공격 피해 × ${NET_COEF}` },
    ],
    testOnly: true,
  },
];

// 등급 파츠(화상+ 등)는 원래 파츠로 센다.
export const baseId = (p: PartDef) => p.base ?? p.id;
// 이 파츠가 들어가는 시너지들(화상처럼 둘 이상일 수 있다. 판에서는 그중 하나에만 센다).
export const synergiesOf = (p: PartDef): Synergy[] => SYNERGIES.filter((s) => s.parts.includes(baseId(p)));
export const synergyMembers = (s: Synergy) => s.parts.map((id) => PART_BY_ID.get(id)?.name ?? id);

// 좋은 수치는 good(파란 글자), 나쁜 수치는 bad(빨간 글자), 설명은 plain.
export type Tone = 'good' | 'bad' | 'plain';
// 능력치 색(사용자 결정): 공격력·공격 속도·탄속·사거리·탄 크기·탄 수에 각각 고유 색. 색 값은 style.css(임시).
export type StatKey = 'power' | 'speed' | 'velocity' | 'range' | 'size' | 'count';

export interface Mark {
  text: string;
  cls: StatKey | Tone;
}

export interface StatLine {
  text: string;
  tone: Tone;
  // 부분 색(사용자 결정): 무엇이 바뀌는지는 능력치 색('speed' = 공격 속도, 연두), 좋아지는지 나빠지는지는 good/bad.
  // 있으면 줄 전체 색 대신 이 부분들만 칠한다. 앞에서부터 차례로 찾는다.
  marks?: Mark[];
}

const num = (v: number) => Number(v.toFixed(2)).toString();
const pct = (v: number) => `${Math.round(v * 100)}%`;
const signedPct = (v: number) => `${v >= 0 ? '+' : ''}${pct(v)}`;
const signed = (v: number) => (v >= 0 ? `+${num(v)}` : num(v));
// 곱하는 계수를 증감 %로: ×1.5 → +50%, ×0.55 → -45%.
const change = (m: number) => {
  const d = Math.round((m - 1) * 100);
  return d >= 0 ? `+${d}%` : `${d}%`;
};
// 클수록 좋은 값이면 up = true.
const toneOf = (v: number, up: boolean): Tone => (v === 0 ? 'plain' : v > 0 === up ? 'good' : 'bad');

// 능력치 줄: 능력치 이름(word)은 능력치 색, 값은 좋으면 파랑·나쁘면 빨강.
function statLine(label: string, value: string, tone: Tone, key: StatKey, word = label): StatLine {
  return { text: `${label} ${value}`, tone, marks: [{ text: word, cls: key }, { text: value, cls: tone }] };
}

export function statLines(p: PartDef): StatLine[] {
  const out: StatLine[] = [];
  const plain = (text: string) => out.push({ text, tone: 'plain' });
  if (p.kind === 'input') {
    const cd = p.cooldown ?? 0;
    const n = num(cd * (p.per ?? 1));
    out.push({ text: `기본 피해 ${num(p.damage ?? 0)} (공격력 계수 ×${num((p.damage ?? 0) / 10)})`, tone: 'plain', marks: [{ text: '공격력', cls: 'power' }] });
    // 공격 속도에 따라 바뀌는 값(초·거리·횟수)은 공격 속도 색으로 칠한다.
    const sec = `${num(cd)}초`;
    const when: Record<string, [string, string]> = {
      timer: [sec, `${sec}마다 발동`],
      move: [`${num(cd * PLAYER_SPEED)}px`, `${num(cd * PLAYER_SPEED)}px 움직일 때마다 발동`],
      still: [sec, `멈춰 있는 동안 ${sec}마다 발동`],
      hits: [`${n}번`, `다른 와이어 적중 ${n}번마다 발동`],
      damage: [n, `다른 와이어 피해 ${n}마다 발동`],
      kill: [`${n}번`, `적 처치 ${n}번마다 발동`],
      hurt: [`${n}번`, `피격 ${n}번마다 발동`],
      graze: [`${n}번`, `적 탄 스침 ${n}번마다 발동`],
    };
    const w = p.trigger ? when[p.trigger] : undefined;
    if (w) out.push({ text: `공격 속도: ${w[1]}`, tone: 'plain', marks: [{ text: '공격 속도', cls: 'speed' }, { text: w[0], cls: 'speed' }] });
    if (p.fit !== undefined) plain(`적정 파츠 ${p.fit}개`);
  }
  if ((p.weight ?? 1) > 1) out.push({ text: `무게 ${p.weight}: 와이어 부하를 파츠 ${p.weight}개만큼 차지`, tone: 'bad' });
  if (p.range) plain(`범위: ${RANGE_NAME[p.range]}`);
  const m = p.mod ?? {};
  if (p.form) plain(`공격 형태: ${FORM_NAME[p.form]}. 한 와이어에서 첫 번째 형태 파츠만 작동`);
  if (p.form === 'laser') {
    plain(`레이저: ${num(LASER_TIME)}초 동안 ${LASER_TICKS}번 연타, 1번 피해 = 공격 피해 × ${num(LASER_TICK_DAMAGE)}`);
  }
  if (p.form === 'shockwave') {
    plain(
      `충격파: 반경 ${SHOCK_RADIUS}px × 사거리까지 퍼짐. 반경의 ${pct(SHOCK_CLOSE)} 안은 피해 ×${num(SHOCK_NEAR_DAMAGE)}, 끝으로 갈수록 줄어 끝에서 ×${num(SHOCK_FAR_DAMAGE)}`,
    );
  }
  if (p.form && FORM_RULE[p.form]) plain(FORM_RULE[p.form]!);
  const add = (v: number | undefined, text: (v: number) => string) => {
    if (v !== undefined) out.push({ text: text(v), tone: toneOf(v, true) });
  };
  // 아이작식(사용자 결정): 고정 증가는 기본 공격력·공격 속도에 더하고, 배율은 따로 곱한다.
  if (m.damageAdd !== undefined) out.push(statLine('공격력', `${m.damageAdd >= 0 ? '+' : ''}${num(m.damageAdd)}`, toneOf(m.damageAdd, true), 'power'));
  if (m.damageMul !== undefined) out.push(statLine('공격력 배율', `×${num(m.damageMul)}`, toneOf(m.damageMul - 1, true), 'power', '공격력'));
  if (m.rate !== undefined) {
    out.push(m.rate >= 0 ? statLine('공격 속도', `+${num(m.rate)}`, 'good', 'speed') : statLine('공격 속도 배율', `×${num(1 / cooldownMulOf(m.rate))}`, 'bad', 'speed', '공격 속도'));
  }
  const mulLine = (v: number | undefined, label: string, key: StatKey) => {
    if (v !== undefined) out.push(statLine(label, change(v), toneOf(v - 1, true), key));
  };
  mulLine(m.speedMul, '탄속', 'velocity');
  mulLine(m.rangeMul, '사거리', 'range');
  mulLine(m.sizeMul, '탄 크기', 'size');
  if (m.extraCount !== undefined) out.push(statLine('탄 수', signed(m.extraCount), toneOf(m.extraCount, true), 'count'));
  add(m.explodeRadius, (v) => `폭발 반경 ${num(v)}px`);
  add(m.explodeCoef, (v) => `폭발 피해 = 공격 피해 × ${num(v)}`);
  add(m.splitCount, (v) => `분열: 작은 탄 ${num(v)}개 / 레이저는 ${num(v)}갈래(360° ÷ ${num(v)}) / 낙뢰는 작은 낙뢰 ${num(v)}개`);
  add(
    m.splitCoef,
    (v) =>
      `조각 피해 = 공격 피해 × ${num(v)} / 갈래 피해 = 공격 피해 × ${num(BRANCH_DAMAGE)}, 갈래 길이 ${pct(BRANCH_LENGTH)}`,
  );
  add(m.burnCoef, (v) => `화상: 초당 공격 피해 × ${num(v)}, ${BURN_TIME}초`);
  add(m.pierce, (v) => `관통 ${signed(v)}명`);
  add(m.homing, (v) => `유도 세기 ${num(v)} (초당 회전 각도, 라디안)`);
  add(m.repeatCoef, (v) => `연발: ${REPEAT_DELAY}초 뒤 한 번 더, 피해 = 공격 피해 × ${num(v)}`);
  add(m.backCoef, (v) => `후방 사격: 반대쪽으로도, 피해 = 공격 피해 × ${num(v)}`);
  add(m.omni, (v) => `전방위: ${Math.round(v)}방향으로 쏨 (조준 무시)`);
  if (m.scatter !== undefined) {
    out.push({ text: `방향이 무작위로 ±${Math.round((m.scatter * 180) / Math.PI)}° 흔들림`, tone: toneOf(m.scatter, false) });
  }
  add(m.accelShot, (v) => `가속탄: 날아갈수록 빨라지고 피해 최대 ${v >= 0 ? '+' : ''}${pct(v)}`);
  add(m.poisonCoef, (v) => `독: 초당 공격 피해 × ${num(v)}, ${POISON_TIME}초, 최대 ${POISON_STACKS}번 겹침`);
  add(m.shockCoef, (v) => `감전: 근처 적에게 공격 피해 × ${num(v)}, 튄 적은 ${SHOCK_STUN}초 기절 (보스 제외)`);
  add(m.shockCount, (v) => `감전이 튀는 적 ${Math.round(v)}명`);
  add(m.bounce, (v) => `튕김: 다음 적에게 ${signed(v)}번 더, 튕길 때마다 피해 ×${num(BOUNCE_FALLOFF)}`);
  add(m.markCoef, (v) => `표식: ${MARK_TIME}초 동안 받는 피해 ${v >= 0 ? '+' : ''}${pct(v)}`);
  add(m.critChance, (v) => `치명타: ${pct(v)} 확률로 피해 2배`);
  add(m.emberCoef, (v) => `잔불: 맞은 자리에 ${EMBER_TIME}초 불바닥, 초당 공격 피해 × ${num(v)}`);
  add(m.slow, (v) => `빙결: 이동속도 -${pct(v)}, ${SLOW_TIME}초`);
  add(m.knockback, (v) => `넉백: ${num(v)}px 밀어냄`);
  add(m.executeAt, (v) => `처형: 체력 ${pct(v)} 이하인 적을 바로 처치 (보스 제외)`);
  add(m.lifesteal, (v) => `흡혈: 준 피해의 ${pct(v)}만큼 회복`);
  add(m.echoChance, (v) => `메아리: ${pct(v)} 확률로 ${ECHO_DELAY}초 뒤 신호가 메아리를 빼고 와이어를 한 번 더 돎`);
  add(m.rhythm, (v) => `3박자: 이 입력의 발동마다 피해 ${RHYTHM_BEATS.map((b) => `×${num(Math.max(MIN_MUL, 1 + (b - 1) * v))}`).join(' → ')} 반복`);
  add(m.closeShot, (v) => `역탄: 가까우면 피해 ${signedPct(CLOSE_NEAR * v)}, 조준 거리 끝에서 ${signedPct(-CLOSE_FAR * v)}`);
  add(m.crisis, (v) => `위기: 체력 ${pct(CRISIS_AT)} 이하일 때 피해 ${signedPct(v)}`);
  add(m.arcCoef, (v) => `전류: 쏜 순서대로 탄끼리, 가장 최근 탄은 플레이어와 이어짐. 줄에 닿은 적에게 ${ARC_TICK}초마다, 탄에 맞은 적에게 한 번 공격 피해 × ${num(v)} (낙뢰 줄은 떨어질 때 × ${num(v * ARC_STRIKE)})`);
  add(m.weaken, (v) => `약화: 맞은 적이 ${WEAK_TIME}초 동안 주는 피해 -${pct(v)} (보스는 절반)`);
  add(m.minimal, (v) => `미니멀: 와이어의 효과 파츠가 이것 하나뿐이면 피해 ${signedPct(v)}`);
  if (p.boostDamage !== undefined) out.push(statLine('범위 안 파츠의 공격 피해', `${p.boostDamage >= 0 ? '+' : ''}${pct(p.boostDamage)}`, toneOf(p.boostDamage, true), 'power', '공격 피해'));
  if (p.accelRate !== undefined) {
    out.push(statLine('범위 안 입력 파츠 공격 속도 배율', `×${num(1 / cooldownMulOf(p.accelRate))}`, toneOf(p.accelRate, true), 'speed', '공격 속도'));
  }
  if (p.inputBoost !== undefined) out.push(statLine('범위 안 입력 파츠의 공격 피해', `${p.inputBoost >= 0 ? '+' : ''}${pct(p.inputBoost)}`, toneOf(p.inputBoost, true), 'power', '공격 피해'));
  add(p.wireBonus, (v) => `범위 안 입력 파츠 적정 파츠 개수 ${signed(Math.round(v))}개`);
  if (p.catalyst) {
    const c = p.catalyst;
    out.push({ text: `범위 안 효과 파츠의 ${c.label} ${c.bonus >= 0 ? '+' : ''}${pct(c.bonus)}`, tone: toneOf(c.bonus, true) });
  }
  if (p.coefScale !== undefined) plain(`범위 안 파츠 설명의 모든 숫자 ×${num(p.coefScale)}`);
  return out;
}
