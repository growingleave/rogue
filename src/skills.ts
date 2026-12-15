// 캐릭터와 스킬. 스킬은 판의 스킬 칸 하나로 놓이고, 스킬 칸 와이어의 파츠가 수치 해석표(GAME_DESIGN §14)대로 스킬을 바꾼다.
// 모든 수치는 임시값.
import { ADD_SPEC, BASE_ATTACK, cellKey, combine, intervalOf, type Activation, type AttackSpec, type Board, type Cell } from './board';
import type { EnemyBullet, Foe, Game, Pos } from './game';
import { MIN_MUL } from './parts';
import { TARGET_RANGE } from './tuning';

export type CharId = 'turret' | 'parry' | 'charge';
export type StartId = 'armored' | 'evasive' | 'overload' | 'counter' | 'long' | 'blade' | 'volley' | 'beam' | 'boost';
// 조준 모양: 지점(포탑), 방향(일제 방출·광선), 없음(패링·과급).
// hold: 누르고 있는 동안 쓰고, 그동안 마우스(폰은 버튼을 끈 쪽)로 방향을 돌린다.
export type AimKind = 'point' | 'dir' | 'hold' | 'none';

export interface StartDef {
  id: StartId;
  name: string;
  desc: string;
}

export interface CharDef {
  id: CharId;
  name: string;
  skill: string;
  desc: string;
  starts: StartDef[];
}

export const CHARACTERS: CharDef[] = [
  {
    id: 'turret',
    name: '포탑',
    skill: 'sk-turret',
    desc: '몸에서는 쏘지 않는다. 스킬로 포탑을 세우고(최대 2개), 판의 공격은 발동마다 모든 포탑에서 나간다. 포탑 둘레(150) 안의 적은 포탑을 먼저 노린다. 설치는 2번까지 저장되고 전투 시작 때 가득 차 있다. 입력의 이동·정지·피격·스침도 포탑 기준이다.',
    starts: [
      { id: 'armored', name: '장갑 포대', desc: '포탑 체력 ×2, 포탑에서 나가는 피해 +20%. 대신 설치 쿨타임 ×1.5.' },
      { id: 'evasive', name: '회피 기동', desc: '포탑이 가까운 적과 탄을 스스로 피해 움직이고, 적이 멀어지면 다시 다가간다(이동 입력이 산다).' },
      { id: 'overload', name: '과부하 포탑', desc: '포탑 체력이 저절로 닳아 10초면 다 닳는다. 포탑 체력이 닳을수록 판 공격 속도 증가(최대 +80%). 다 닳으면 터져 주위에 피해(스킬 칸의 명중 효과가 실린다).' },
    ],
  },
  {
    id: 'parry',
    name: '패링',
    skill: 'sk-parry',
    desc: '스킬을 누르면 잠깐 동안 막는다(그동안 무적). 막은 적 탄은 왔던 쪽으로 튕겨 나가고, 패링에 성공하면 주위를 휘둘러 반격한다.',
    starts: [
      { id: 'counter', name: '반격 신호', desc: '휘두르기 피해가 없다. 대신 패링에 성공하면 판의 모든 입력이 발동하고 입력 쿨타임을 처음부터 다시 센다. 패링 쿨타임 ×1.5.' },
      { id: 'long', name: '긴 판정', desc: '막는 시간(무적 시간) ×2.' },
      { id: 'blade', name: '날 세우기', desc: '휘두르기 피해 ×1.5, 패링 쿨타임 ×0.75. 적의 몸통 박치기도 막는다(패링 성공).' },
    ],
  },
  {
    id: 'charge',
    name: '충전',
    skill: 'sk-charge',
    desc: '판의 입력이 발동하면 바로 쏘지 않고 저장한다(최대 15). 스킬을 쓰면 4초 동안 판 공격력 +30%. 가득 차면 평소처럼 자동 발사된다. 스킬을 누르면 저장한 탄을 가까운 적들에게 나눠 한꺼번에 내보낸다.',
    starts: [
      { id: 'volley', name: '일제 방출', desc: '저장한 공격을 가까운 적들에게 한 발씩 나눠 한꺼번에 쏜다(적이 모자라면 다시 가까운 적부터). 한 번에 많이 쏠수록 각 탄 피해 증가(1발당 +6%).' },
      { id: 'beam', name: '광선 변환', desc: '발동은 게이지만 채운다. 누르고 있는 동안 강한 레이저를 쏘고(게이지가 닳는다) 그동안 움직이지 못한다. 레이저 방향은 직접 돌린다(PC는 스킬을 누른 채 마우스, 폰은 버튼을 끈 쪽). 판 입력의 효과는 싣지 않는다.' },
      { id: 'boost', name: '과급 변환', desc: '입력은 평소처럼 자동 발사되고 충전이 천천히 쌓인다. 누르면 충전만큼 잠시 판 공격 속도 증가(충전 1당 +10%).' },
    ],
  },
];

export const CHAR_BY_ID = new Map(CHARACTERS.map((c) => [c.id, c]));
export const startOf = (id: StartId): StartDef => CHARACTERS.flatMap((c) => c.starts).find((s) => s.id === id)!;


// 스킬 강화 풀(사용자 결정: 보스를 잡을 때마다 3장 중 1장). 수치는 모두 임시.
export type UpId =
  | 'entrench'
  | 'repair'
  | 'closecall'
  | 'rebuild'
  | 'aggro'
  | 'expand'
  | 'field'
  | 'grazefix'
  | 'light'
  | 'link'
  | 'shockwave'
  | 'recall'
  | 'escort'
  | 'double'
  | 'momentum'
  | 'absorb'
  | 'autoparry'
  | 'bladewire'
  | 'combo'
  | 'capacity'
  | 'recoil'
  | 'beamwire'
  | 'fixed'
  | 'stackboost'
  | 'recharge'
  | 'coolshield'
  | 'efficient'
  | 'surplus';

export interface UpDef {
  id: UpId;
  name: string;
  desc: string;
}

// 임시 수치.
export const UP = {
  entrench: { per: 0.08, max: 0.4 },
  repair: { range: 120, heal: 6 },
  closecall: { range: 100, need: 4, rate: 0.3 },
  rebuild: { cut: 3 },
  aggro: { range: 150 },
  expand: { max: 1, hp: 0.7 },
  field: { radius: 80, dps: 10, tick: 0.25, effectGap: 1 },
  grazefix: { heal: 4 },
  light: { cooldown: 0.7, hp: 0.7 },
  link: { dps: 20, tick: 0.25, width: 6, effectGap: 1 },
  shockwave: { push: 60, stun: 1 },
  recall: { refund: 0.5, hold: 0.6 },
  escort: { near: 80, far: 300, rate: 0.3 },
  double: { hurts: 2 },
  momentum: { time: 3, damage: 0.25 },
  absorb: { ratio: 0.5, max: 40 },
  autoparry: { cooldown: 8 },
  wire: 6,
  combo: { gap: 3, per: 0.2, max: 5 },
  capacity: { limit: 3, damage: 0.1 },
  recoil: { range: 100, push: 80, invuln: 0.5 },
  fixed: { shot: 3, beam: 10 },
  stackboost: { per: 0.05, max: 0.3 },
  recharge: { gain: 1 },
  coolshield: { per: 3 },
  surplus: { damage: 0.15 },
};

export const UPGRADES: Record<CharId, UpDef[]> = {
  turret: [
    { id: 'entrench', name: '진지 구축', desc: `포탑이 같은 자리에 오래 있을수록 공격 속도 증가(1초당 +${UP.entrench.per * 100}%, 최대 +${UP.entrench.max * 100}%).` },
    { id: 'repair', name: '수리', desc: `내 주위(${UP.repair.range}) 포탑을 초당 ${UP.repair.heal} 회복.` },
    { id: 'closecall', name: '아슬아슬', desc: `포탑 주위(${UP.closecall.range})에 적이나 탄이 ${UP.closecall.need}개 이상이면 공격 속도 +${UP.closecall.rate * 100}%.` },
    { id: 'rebuild', name: '재건', desc: `포탑이 파괴되면(과부하 폭발 포함) 설치 쿨타임 −${UP.rebuild.cut}초.` },
    { id: 'field', name: '전기장', desc: `포탑 둘레(${UP.field.radius})에 전기장: 안의 적에게 초당 공격력 × ${UP.field.dps / 10} 피해(명중 효과는 적마다 ${UP.field.effectGap}초에 한 번).` },
    { id: 'expand', name: '포탑 증설', desc: `세울 수 있는 포탑 +${UP.expand.max}개. 대신 포탑 체력 ×${UP.expand.hp}.` },
    { id: 'grazefix', name: '스침 수리', desc: `포탑 근처를 탄이 스치면 포탑 체력 +${UP.grazefix.heal}.` },
    { id: 'light', name: '경량 포탑', desc: `설치 쿨타임 ×${UP.light.cooldown}, 포탑 체력 ×${UP.light.hp}.` },
    { id: 'link', name: '연결선', desc: `포탑 두 개 사이의 선에 닿는 적에게 초당 공격력 × ${UP.link.dps / 10} 피해(명중 효과는 적마다 ${UP.link.effectGap}초에 한 번).` },
    { id: 'shockwave', name: '설치 충격', desc: `포탑을 세울 때 충격 범위의 적을 밀쳐 내고 ${UP.shockwave.stun}초 기절(보스 제외).` },
    { id: 'recall', name: '회수', desc: `스킬을 길게 누르면(PC는 R) 가장 가까운 포탑을 거둬들이고 설치 쿨타임 ${UP.recall.refund * 100}% 환급.` },
    { id: 'escort', name: '호위 거리', desc: `나와 가까운 포탑이 있을수록 공격 속도 증가(최대 +${UP.escort.rate * 100}%).` },
  ],
  parry: [
    { id: 'double', name: '이중 충격', desc: `패링 성공이 피격 ${UP.double.hurts}번으로 친다(피격 입력).` },
    { id: 'momentum', name: '기세', desc: `패링 성공 뒤 ${UP.momentum.time}초 동안 판 공격력 +${UP.momentum.damage * 100}%.` },
    { id: 'absorb', name: '흡수', desc: `막은 피해의 ${UP.absorb.ratio * 100}%를 보호막으로(최대 ${UP.absorb.max}).` },
    { id: 'autoparry', name: '자동 패링', desc: `${UP.autoparry.cooldown}초마다 맞을 공격 하나를 저절로 막는다(패링 성공).` },
    { id: 'bladewire', name: '칼날 배선', desc: `스킬 칸 와이어 한도 3 → ${UP.wire}칸.` },
    { id: 'combo', name: '연격', desc: `${UP.combo.gap}초 안에 다시 쓸 때마다 휘두르기 피해 +${UP.combo.per * 100}%(최대 ${UP.combo.max}번).` },
  ],
  charge: [
    { id: 'capacity', name: '대용량', desc: `방출량 한도 +${UP.capacity.limit}, 방출 피해 +${UP.capacity.damage * 100}%.` },
    { id: 'recoil', name: '방출 반동', desc: `방출할 때 주위(${UP.recoil.range})의 적을 밀쳐 내고 ${UP.recoil.invuln}초 무적.` },
    { id: 'beamwire', name: '광선 배선', desc: `스킬 칸 와이어 한도 3 → ${UP.wire}칸.` },
    { id: 'fixed', name: '고정 출력', desc: `스킬로 나가는 공격에 고정 피해: 일제 방출 탄마다 +${UP.fixed.shot}, 광선 초당 +${UP.fixed.beam}(과급은 효과 없음).` },
    { id: 'stackboost', name: '누적 과급', desc: `방출할 때마다 이번 전투 동안 판 공격 속도 +${UP.stackboost.per * 100}%(최대 +${UP.stackboost.max * 100}%).` },
    { id: 'recharge', name: '재충전', desc: `처치할 때마다 방출량 +${UP.recharge.gain}.` },
    { id: 'coolshield', name: '냉각 보호막', desc: `방출할 때 방출량 1당 보호막 +${UP.coolshield.per}.` },
    { id: 'efficient', name: '효율 변환', desc: '공격 속도에 건 와이어 부하 디버프가 절반.' },
    { id: 'surplus', name: '잉여 전력', desc: `방출량이 가득 찬 동안 판 공격력 +${UP.surplus.damage * 100}%.` },
  ],
};

// 기획서에 "후보(미확정)"로 적힌 강화: 사용자 결정으로 풀에서 뺐다(코드는 남겨 두고 고르기에 나오지 않는다).
export const CANDIDATE_UPS = new Set<UpId>(['grazefix', 'light', 'link', 'shockwave', 'recall', 'escort', 'coolshield', 'efficient', 'surplus']);

// 보스 뒤에 나오는 강화(확정한 것만).
export const POOL = (char: CharId): UpDef[] => UPGRADES[char].filter((u) => !CANDIDATE_UPS.has(u.id));

export const UP_BY_ID = new Map(Object.values(UPGRADES).flat().map((u) => [u.id, u]));

// 임시 수치.
export const SKILL = {
  // 설치는 최대 charges번까지 저장된다(전투 시작 때 가득).
  turret: { cooldown: 12, charges: 2, hp: 60, max: 2, reach: 260, shock: 50, shockCoef: 0.5, radius: 12, contact: 8, contactGap: 0.5 },
  armored: { hp: 2, damage: 1.2, cooldown: 1.5 },
  evasive: { speed: 110, sense: 100, keep: 220 },
  // rate: 체력이 0에 가까울 때의 판 공격 속도 증가(체력이 닳은 비율만큼 오른다).
  overload: { rate: 0.8, drain: 1 / 10, blast: 90, coef: 4 },
  parry: { cooldown: 2, window: 0.3, windowMax: 0.6, block: 80, swing: 110, swingCoef: 1, repeatDelay: 0.25, reflectCoef: 1, reflectSpeed: 1.5, reflectMinSpeed: 320, reflectLife: 1.5 },
  counter: { cooldown: 1.5 },
  long: { window: 2, windowMax: 1.2 },
  blade: { damage: 1.5, cooldown: 0.75 },
  charge: { limit: 15 },
  volley: { per: 0.06 },
  beam: { time: 0.3, length: 360, width: 8, dps: 100, tick: 0.1, turn: 8 },
  // 충전 스킬을 쓰면(방출·광선·과급) 잠깐 판 공격력 증가.
  chargeBuff: { damage: 0.3, time: 4 },
  boost: { gain: 0.5, per: 0.1, time: 3 },
};

// 스킬 칸 와이어에서 나온 수치. 형태 파츠는 이미 빠져 있다(판이 끈다). 부하는 없다.
export interface SkillStats {
  cell: Cell;
  spec: AttackSpec;
  // 공격력 배수(기본 10 대비), 쿨타임 배수, 사거리 배수, 크기 배수, 개수, 탄속 배수.
  power: number;
  cd: number;
  range: number;
  size: number;
  count: number;
  speed: number;
}

export function skillStats(board: Board): SkillStats | null {
  const cell = board.skillCell();
  if (!cell) return null;
  const effects = board.effectsOn(cell).map((e) => e.part);
  const spec = combine(effects, board.boostBonus(cell), BASE_ATTACK.damage, 'projectile');
  return {
    cell,
    spec,
    power: spec.damage / BASE_ATTACK.damage,
    cd: intervalOf(board, cell),
    range: spec.range,
    size: spec.size / BASE_ATTACK.size,
    count: spec.count,
    speed: spec.speed / BASE_ATTACK.speed,
  };
}

// 시작 방향을 아직 고르지 않았으면(null) 캐릭터 기본: 포탑은 자리를 찍고, 나머지는 조준 없음.
export function aimKind(start: StartId | null, char?: CharId): AimKind {
  if (char === 'turret' || start === 'armored' || start === 'evasive' || start === 'overload') return 'point';
  if (start === 'beam') return 'hold';
  return 'none';
}

const fix = (n: number, d = 1) => `${Number(n.toFixed(d))}`;

// 판에서 스킬 칸을 눌렀을 때 보여 줄 지금 수치.
export function skillLines(board: Board, sk: SkillRunner): string[] {
  const s = skillStats(board);
  if (!s) return [];
  const { char, start } = sk;
  const st = start ? startOf(start) : null;
  const out = [st ? `시작 방향: ${st.name} — ${st.desc}` : '시작 방향: 아직 없음(1구역 보스를 잡으면 고른다)'];
  if (char === 'turret') {
    out.push(
      `설치 쿨타임 ${fix(sk.fullCooldown(s))}초 · 설치 ${SKILL.turret.charges}번까지 저장(전투 시작 때 가득) · 포탑 체력 ${Math.round(sk.turretHp(s))} · 최대 ${sk.maxTurrets()}개`,
      `어그로: 포탑 둘레 ${UP.aggro.range} 안의 적은 포탑을 노린다(보스 제외)`,
      `설치 충격 범위 ${Math.round(SKILL.turret.shock * s.size)} · 피해 ${fix(s.power * 10 * SKILL.turret.shockCoef)}`,
    );
    if (start === 'overload') out.push(`판 공격 속도: 포탑 체력이 닳을수록 증가(최대 +${SKILL.overload.rate * 100}%) · 포탑 체력이 ${fix(1 / SKILL.overload.drain)}초면 다 닳음 · 터질 때 피해 ${fix(s.power * 10 * SKILL.overload.coef)} · 범위 ${Math.round(SKILL.overload.blast * s.size)}`);
    out.push('사거리·개수·성격 파츠: 효과 없음');
  } else if (char === 'parry') {
    out.push(
      `쿨타임 ${fix(sk.fullCooldown(s))}초 · 저장 ${s.count}번`,
      `막는 시간 ${fix(parryWindow(s, start), 2)}초 · 막는 범위 ${Math.round(SKILL.parry.block * s.size)} · 휘두르는 범위 ${Math.round(SKILL.parry.swing * s.size)}`,
      start === 'counter' ? '반격 휘두르기 피해 없음(반격 신호)' : `패링 성공 시 반격 휘두르기 피해 ${fix(parryDamage(s, start))}`,
      `막은 탄은 튕겨 나가 피해 ${fix(reflectDamage(s))}`,
    );
    if (s.spec.repeatCoef > 0) out.push(`연발: 잠깐 뒤 한 번 더 휘두름(피해 ×${fix(s.spec.repeatCoef, 2)})`);
    out.push('탄속·그 밖의 성격 파츠: 효과 없음');
  } else {
    const limit = sk.limit(s);
    if (start === 'volley' || start === null) {
      out.push(`저장 한도 ${limit} · 쌓이는 속도 ×${fix(1 / s.cd, 2)}`, `내보낼 때 각 탄 피해 ×${fix(s.power, 2)} · 사거리 ×${fix(s.range, 2)} · 크기 ×${fix(s.size, 2)} · 탄속 ×${fix(s.speed, 2)}`);
    } else if (start === 'beam') {
      out.push(
        `게이지 한도 ${limit} · 쌓이는 속도 ×${fix(1 / s.cd, 2)} · 게이지 1당 ${SKILL.beam.time}초`,
        `빔 초당 피해 ${fix(sk.beamDps(s))} · 길이 ${Math.round(SKILL.beam.length * s.range)} · 굵기 ${fix(SKILL.beam.width * s.size)} · 회전 ×${fix(s.speed, 2)}`,
        '누르고 있는 동안 쏘고, 쏘는 동안 움직이지 못한다',
      );
    } else {
      out.push(`충전 한도 ${limit} · 쌓이는 속도 ×${fix(SKILL.boost.gain / s.cd, 2)}(발동 1번당)`, `지속 ${fix(SKILL.boost.time * s.range)}초 · 충전 1당 공격 속도 +${SKILL.boost.per * 100}%`);
    }
  }
  if (char === 'charge') out.push(`쓰면 ${SKILL.chargeBuff.time}초 동안 판 공격력 +${SKILL.chargeBuff.damage * 100}%`);
  out.push(`스킬 칸 와이어: ${board.skillWireMax}칸까지, 부하 없음, 형태 파츠는 효과 없음`);
  if (sk.ups.size) out.push(`강화: ${[...sk.ups].map((u) => UP_BY_ID.get(u)!.name).join(', ')}`);
  return out;
}

const parryWindow = (s: SkillStats, start: StartId | null) => {
  const long = start === 'long';
  return Math.min(long ? SKILL.long.windowMax : SKILL.parry.windowMax, SKILL.parry.window * s.range * (long ? SKILL.long.window : 1));
};
const reflectDamage = (s: SkillStats) => 10 * s.power * SKILL.parry.reflectCoef;
const parryDamage = (s: SkillStats, start: StartId | null) => (start === 'counter' ? 0 : 10 * s.power * SKILL.parry.swingCoef * (start === 'blade' ? SKILL.blade.damage : 1));

interface Turret extends Pos {
  hp: number;
  maxHp: number;
  age: number;
  // 마지막으로 움직인 뒤 지난 시간(진지 구축).
  still: number;
  contactAt: number;
  // 자폭 드론: 굴러가는 중인지.
  dead: boolean;
}

interface Stored {
  attack: AttackSpec;
  source: string;
}

// 전투 중 스킬 상태. Game이 매 프레임 부른다.
export class SkillRunner {
  // 고른 강화.
  ups = new Set<UpId>();
  // 쿨타임: 다음 충전까지 남은 초와 저장된 횟수(패링 저장).
  cooldown = 0;
  charges = 1;
  turrets: Turret[] = [];
  // 패링: 막는 중 남은 시간, 이번 막기에서 성공했는지, 연발로 남은 휘두르기.
  parryLeft = 0;
  parried = false;
  private swings: { t: number; damage: number }[] = [];
  private flash = 0;
  // 연격 배수(쓸 때 정하고 성공할 때 쓴다), 튕겨 낸 탄.
  private comboMul = 1;
  reflected: { x: number; y: number; vx: number; vy: number; r: number; damage: number; life: number }[] = [];
  // 충전: 저장한 공격, 게이지(광선·과급), 소수 누적.
  stored: Stored[] = [];
  gauge = 0;
  private fill = 0;
  // 광선: 남은 시간, 각도, 틱.
  beamLeft = 0;
  beamAngle = 0;
  private beamTick = 0;
  private beamDone = new Set<number>();
  // 충전 스킬을 쓴 뒤 판 공격력 증가가 남은 시간.
  buffLeft = 0;
  // 과급: 남은 시간과 공격 속도 증가.
  boostLeft = 0;
  boostUp = 0;
  // 강화 상태: 보호막, 기세 남은 시간, 누적 과급, 연격, 자동 패링 쿨타임, 연결선 틱.
  shield = 0;
  momentumLeft = 0;
  stack = 0;
  combo = 0;
  private lastUse = -Infinity;
  autoCd = 0;
  private linkTick = 0;
  private linkHit = new Map<number, number>();
  private fieldTick = 0;
  private fieldHit = new Map<number, number>();
  // 이번 프레임에 포탑이 움직인 거리(회피 기동).
  private turretMoved = 0;
  // 조준 미리보기(월드 좌표). 끌거나 마우스로 겨누는 중일 때만.
  preview: Pos | null = null;
  // 광선을 돌릴 조준점(마우스). 없으면 가까운 적.
  aimPoint: Pos | null = null;

  constructor(
    readonly char: CharId,
    // 시작 방향. null이면 아직 안 골랐다(사용자 결정: 1구역 보스를 잡으면 고른다). 그동안은 캐릭터 기본 동작.
    public start: StartId | null,
    private board: Board,
  ) {}

  get aim(): AimKind {
    return aimKind(this.start, this.char);
  }

  setStart(id: StartId): void {
    this.start = id;
  }

  // 충전이 발동을 탄으로 저장하는지(일제 방출, 또는 시작 방향을 고르기 전 기본).
  private get stores(): boolean {
    return this.start === 'volley' || this.start === null;
  }

  has(id: UpId): boolean {
    return this.ups.has(id);
  }

  addUpgrade(id: UpId): void {
    this.ups.add(id);
    if (id === 'bladewire' || id === 'beamwire') this.board.skillWireMax = UP.wire;
    if (id === 'efficient') this.board.rateLoadRelief = true;
  }

  // 아직 고르지 않은 강화 중 n장을 뽑는다.
  offer(n = 3, rng: () => number = Math.random): UpDef[] {
    const pool = POOL(this.char).filter((u) => !this.ups.has(u.id));
    const out: UpDef[] = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    return out;
  }

  stats(): SkillStats | null {
    return skillStats(this.board);
  }

  get turretMode(): boolean {
    return this.char === 'turret';
  }

  maxCharges(s: SkillStats): number {
    if (this.char === 'turret') return SKILL.turret.charges;
    return this.char === 'parry' ? Math.max(1, s.count) : 1;
  }

  limit(s: SkillStats): number {
    return SKILL.charge.limit + Math.max(0, s.count - 1) + (this.has('capacity') ? UP.capacity.limit : 0);
  }

  fullCooldown(s: SkillStats): number {
    if (this.char === 'turret') {
      const k = this.start === 'armored' ? SKILL.armored.cooldown : 1;
      return SKILL.turret.cooldown * s.cd * k * (this.has('light') ? UP.light.cooldown : 1);
    }
    if (this.char === 'parry') {
      return SKILL.parry.cooldown * s.cd * (this.start === 'counter' ? SKILL.counter.cooldown : this.start === 'blade' ? SKILL.blade.cooldown : 1);
    }
    return 0;
  }

  turretHp(s: SkillStats): number {
    return SKILL.turret.hp * s.power * (this.start === 'armored' ? SKILL.armored.hp : 1) * (this.has('light') ? UP.light.hp : 1) * (this.has('expand') ? UP.expand.hp : 1);
  }

  // 세울 수 있는 포탑 수(기본 2, 포탑 증설 +1).
  maxTurrets(): number {
    return SKILL.turret.max + (this.has('expand') ? UP.expand.max : 0);
  }

  beamDps(s: SkillStats): number {
    return (SKILL.beam.dps * s.power + (this.has('fixed') ? UP.fixed.beam : 0)) * (this.has('capacity') ? 1 + UP.capacity.damage : 1);
  }

  // 전투가 끝나거나 새로 시작할 때.
  reset(): void {
    this.cooldown = 0;
    const s = this.stats();
    this.charges = s ? this.maxCharges(s) : 1;
    this.turrets = [];
    this.parryLeft = 0;
    this.swings = [];
    this.reflected = [];
    this.stored = [];
    this.gauge = 0;
    this.fill = 0;
    this.beamLeft = 0;
    this.boostLeft = 0;
    this.boostUp = 0;
    this.buffLeft = 0;
    this.shield = 0;
    this.momentumLeft = 0;
    this.stack = 0;
    this.combo = 0;
    this.autoCd = 0;
    this.linkHit.clear();
    this.fieldHit.clear();
    this.preview = null;
  }

  // 버튼 표시: 다시 쓸 수 있을 때까지의 비율(0이면 바로 쓸 수 있음)과 숫자.
  hud(): { wait: number; text: string; ready: boolean } {
    const s = this.stats();
    if (!s) return { wait: 0, text: '', ready: false };
    if (this.char === 'charge') {
      const limit = this.limit(s);
      const n = this.amount();
      const busy = this.boostLeft > 0;
      const beaming = this.beamLeft > 0;
      return { wait: busy ? 1 : 1 - n / limit, text: `${n}/${limit}`, ready: (n > 0 && !busy) || beaming };
    }
    const max = this.maxCharges(s);
    const full = this.fullCooldown(s);
    const wait = this.charges > 0 ? 0 : full > 0 ? this.cooldown / full : 0;
    const text = (this.char === 'parry' || this.char === 'turret') && max > 1 ? `${this.charges}` : '';
    return { wait, text, ready: this.charges > 0 };
  }

  // 방출량: 저장한 발 수 = 광선 게이지 = 과급 충전.
  amount(): number {
    return this.stores ? this.stored.length : Math.floor(this.gauge + 1e-9);
  }

  update(dt: number, game: Game): void {
    const s = this.stats();
    if (!s) return;
    this.flash = Math.max(0, this.flash - dt);
    this.momentumLeft = Math.max(0, this.momentumLeft - dt);
    this.autoCd = Math.max(0, this.autoCd - dt);
    // 쿨타임: 저장 횟수가 모자라면 하나씩 채운다.
    const max = this.maxCharges(s);
    if (this.charges > max) this.charges = max;
    if (this.charges < max) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) {
        this.charges++;
        this.cooldown = this.charges < max ? this.fullCooldown(s) : 0;
      }
    }
    if (this.char === 'parry') this.updateParry(dt, s, game);
    if (this.char === 'turret') this.updateTurrets(dt, s, game);
    if (this.char === 'charge') this.updateCharge(dt, s, game);
  }

  // 스킬 사용. at: 조준점(월드). null이면 자동 조준. 썼으면 true.
  use(game: Game, at: Pos | null): boolean {
    const s = this.stats();
    if (!s) return false;
    this.preview = null;
    if (this.char === 'charge') return this.release(game, s, at);
    if (this.charges <= 0) return false;
    if (this.char === 'parry') this.startParry(game, s);
    else this.placeTurret(game, s, at);
    if (this.charges === this.maxCharges(s)) this.cooldown = this.fullCooldown(s);
    this.charges--;
    return true;
  }

  // 판 입력의 쿨타임에 곱하는 값(과급·누적 과급·포탑 공격 속도 강화).
  rateMul(game?: Game): number {
    let up = this.stack;
    if (this.boostLeft > 0) up += this.boostUp;
    if (this.char === 'turret' && game) up += this.turretRate(game);
    return 1 / (1 + up);
  }

  // 판 공격에 곱하는 피해(장갑 포대·기세·잉여 전력).
  modify(a: AttackSpec): void {
    if (this.start === 'armored') a.damage *= SKILL.armored.damage;
    if (this.momentumLeft > 0) a.damage *= 1 + UP.momentum.damage;
    if (this.has('surplus') && this.full()) a.damage *= 1 + UP.surplus.damage;
    if (this.buffLeft > 0) a.damage *= 1 + SKILL.chargeBuff.damage;
  }

  // 광선을 쏘는 중(움직이지 못한다).
  get rooted(): boolean {
    return this.char === 'charge' && this.beamLeft > 0;
  }

  // 광선: 손을 떼면 멈춘다(남은 게이지는 그대로).
  stopBeam(): void {
    this.beamLeft = 0;
  }

  private full(): boolean {
    const s = this.stats();
    return this.char === 'charge' && !!s && this.amount() >= this.limit(s);
  }

  // 보호막이 먼저 받는다. 남은 피해를 돌려준다.
  absorb(amount: number): number {
    if (this.shield <= 0) return amount;
    const used = Math.min(this.shield, amount);
    this.shield -= used;
    return amount - used;
  }

  private addShield(n: number, max = Infinity): void {
    this.shield = Math.min(Math.max(this.shield, max), this.shield + n);
  }

  // 적 처치(재충전).
  onKill(): void {
    if (!this.has('recharge') || this.char !== 'charge') return;
    const s = this.stats();
    if (!s) return;
    const limit = this.limit(s);
    if (this.stores) {
      const last = this.stored[this.stored.length - 1];
      for (let i = 0; i < UP.recharge.gain && last && this.stored.length < limit; i++) this.stored.push({ ...last, attack: { ...last.attack } });
      if (!last) this.fill += UP.recharge.gain;
    } else if (this.beamLeft <= 0 && this.boostLeft <= 0) {
      this.gauge = Math.min(limit, this.gauge + UP.recharge.gain);
    }
  }

  // 적이 쫓는 자리(어그로: 포탑 둘레의 적은 포탑을 쫓는다).
  chaseTarget(f: Foe, game: Game): Pos {
    // 어그로: 포탑 캐릭터의 기본 패시브(사용자 결정).
    if (this.char !== 'turret') return game.player;
    let best: Pos = game.player;
    let bestD = UP.aggro.range + f.r;
    for (const t of this.turrets) {
      if (t.dead) continue;
      const d = Math.hypot(t.x - f.x, t.y - f.y);
      if (d <= bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  // ---- 패링 ----

  private startParry(game: Game, s: SkillStats): void {
    this.parryLeft = parryWindow(s, this.start);
    this.parried = false;
    this.combo = game.time - this.lastUse <= UP.combo.gap ? Math.min(UP.combo.max, this.combo + 1) : 0;
    this.lastUse = game.time;
    this.comboMul = this.has('combo') ? 1 + UP.combo.per * this.combo : 1;
  }

  // 반격: 패링에 성공하면 주위를 휘두른다(쓰기만 해서는 피해가 없다).
  private counter(game: Game): void {
    const s = this.stats();
    if (!s) return;
    const dmg = parryDamage(s, this.start) * this.comboMul;
    if (dmg <= 0) return;
    this.swing(game, s, dmg);
    if (s.spec.repeatCoef > 0) this.swings.push({ t: SKILL.parry.repeatDelay, damage: dmg * s.spec.repeatCoef });
  }

  // 막은 탄을 왔던 쪽으로 튕겨 낸다.
  private reflect(b: EnemyBullet): void {
    const s = this.stats();
    if (!s) return;
    const sp = Math.hypot(b.vx, b.vy);
    const speed = Math.max(SKILL.parry.reflectMinSpeed, sp * SKILL.parry.reflectSpeed);
    const k = sp > 1e-6 ? -speed / sp : 0;
    this.reflected.push({ x: b.x, y: b.y, vx: b.vx * k, vy: b.vy * k, r: b.r + 1, damage: reflectDamage(s), life: SKILL.parry.reflectLife });
  }

  private updateReflected(dt: number, s: SkillStats, game: Game): void {
    this.reflected = this.reflected.filter((b) => {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < 0 || b.y < 0 || b.x > game.worldW || b.y > game.worldH) return false;
      for (const d of game.live()) {
        if (Math.hypot(d.x - b.x, d.y - b.y) > d.r + b.r) continue;
        const a: AttackSpec = { ...s.spec, damage: b.damage };
        game.strikeFoe(d, b.damage, a, 'skill', '튕김');
        game.effects({ ...game.hitFrom(a, 'skill', d, Math.atan2(b.vy, b.vx)), splitCount: 0 }, d);
        return false;
      }
      return true;
    });
  }

  private swing(game: Game, s: SkillStats, damage: number): void {
    const { x, y } = game.player;
    const radius = SKILL.parry.swing * s.size;
    game.blasts.push({ x, y, radius, life: 0.25, color: 'rgb(200, 245, 255)' });
    const a: AttackSpec = { ...s.spec, form: 'swing', damage };
    for (const d of game.live()) {
      if (Math.hypot(d.x - x, d.y - y) > radius + d.r) continue;
      const ang = Math.atan2(d.y - y, d.x - x);
      game.strikeFoe(d, damage, a, 'skill', '패링');
      game.effects(game.hitFrom(a, 'skill', d, ang), d);
    }
  }

  private updateParry(dt: number, s: SkillStats, game: Game): void {
    this.parryLeft = Math.max(0, this.parryLeft - dt);
    this.updateReflected(dt, s, game);
    for (const w of this.swings) w.t -= dt;
    for (const w of this.swings.filter((x) => x.t <= 0)) this.swing(game, s, w.damage);
    this.swings = this.swings.filter((x) => x.t > 0);
  }

  get parrying(): boolean {
    return this.char === 'parry' && this.parryLeft > 0;
  }

  // 막는 중 적 탄이 막는 범위에 들어오면 지운다(패링 성공).
  parryBullet(b: EnemyBullet, game: Game): boolean {
    if (!this.parrying) return false;
    const s = this.stats();
    const block = SKILL.parry.block * (s?.size ?? 1);
    if (Math.hypot(b.x - game.player.x, b.y - game.player.y) > block + b.r) return false;
    this.reflect(b);
    this.success(game, b.damage);
    return true;
  }

  // 막는 중에는 피해를 받지 않는다. 날 세우기는 몸통 박치기 같은 다른 피해도 패링 성공으로 친다.
  // 자동 패링: 막는 중이 아니어도 쿨타임마다 한 번 막는다.
  blocksHurt(game: Game, amount: number): boolean {
    if (this.char !== 'parry') return false;
    if (this.parrying) {
      if (this.start === 'blade') this.success(game, amount);
      return true;
    }
    if (this.has('autoparry') && this.autoCd <= 0) {
      this.autoCd = UP.autoparry.cooldown;
      this.parried = false;
      this.success(game, amount);
      game.floater(game.player.x, game.player.y - 50, '자동 패링', '#bff3ff');
      return true;
    }
    return false;
  }

  private success(game: Game, blocked: number): void {
    this.flash = 0.2;
    if (this.has('absorb')) this.addShield(blocked * UP.absorb.ratio, UP.absorb.max);
    if (this.parried) return;
    this.parried = true;
    game.floater(game.player.x, game.player.y - 34, '패링!', '#bff3ff');
    game.vfx.hit(game.player.x, game.player.y, 0, '#bff3ff', true);
    if (this.has('double')) game.hurts += UP.double.hurts;
    if (this.has('momentum')) this.momentumLeft = UP.momentum.time;
    this.counter(game);
    if (this.start === 'counter') game.fireAll();
  }

  // ---- 포탑 ----

  private placeTurret(game: Game, s: SkillStats, at: Pos | null): void {
    const p = at ?? game.player;
    const reach = SKILL.turret.reach;
    const dx = p.x - game.player.x;
    const dy = p.y - game.player.y;
    const k = Math.min(1, reach / Math.max(1, Math.hypot(dx, dy)));
    const x = Math.min(Math.max(game.player.x + dx * k, 12), game.worldW - 12);
    const y = Math.min(Math.max(game.player.y + dy * k, 12), game.worldH - 12);
    if (this.turrets.length >= this.maxTurrets()) this.turrets.shift();
    const hp = this.turretHp(s);
    const t: Turret = { x, y, hp, maxHp: hp, age: 0, still: 0, contactAt: -Infinity, dead: false };
    this.turrets.push(t);
    // 설치 충격: 둘레의 적에게 작은 피해와 스킬 칸의 명중 효과. 강화하면 밀쳐 내고 기절.
    const radius = SKILL.turret.shock * s.size;
    const damage = s.power * 10 * SKILL.turret.shockCoef;
    game.blasts.push({ x, y, radius, life: 0.3, color: 'rgb(255, 200, 120)' });
    this.hitAround(game, s, x, y, radius, damage, '설치 충격');
    if (this.has('shockwave')) this.pushAround(game, x, y, radius, UP.shockwave.push, UP.shockwave.stun);
  }

  private pushAround(game: Game, x: number, y: number, radius: number, push: number, stun: number): void {
    for (const d of game.live()) {
      const dist = Math.hypot(d.x - x, d.y - y);
      if (dist > radius + d.r || d.boss) continue;
      const ang = Math.atan2(d.y - y, d.x - x);
      d.x = Math.min(Math.max(d.x + Math.cos(ang) * push, d.r), game.worldW - d.r);
      d.y = Math.min(Math.max(d.y + Math.sin(ang) * push, d.r), game.worldH - d.r);
      if (stun > 0) d.stunUntil = Math.max(d.stunUntil, game.time + stun);
    }
  }

  private hitAround(game: Game, s: SkillStats, x: number, y: number, radius: number, damage: number, tag: string): void {
    const a: AttackSpec = { ...s.spec, damage };
    for (const d of game.live()) {
      if (Math.hypot(d.x - x, d.y - y) > radius + d.r) continue;
      game.strikeFoe(d, damage, a, 'skill', tag);
      game.effects({ ...game.hitFrom(a, 'skill', d, Math.atan2(d.y - y, d.x - x)), splitCount: 0 }, d);
    }
  }

  // 회수: 가장 가까운 포탑을 거둬들이고 쿨타임 일부를 돌려받는다.
  recall(game: Game): boolean {
    if (!this.has('recall') || this.turrets.length === 0) return false;
    const s = this.stats();
    if (!s) return false;
    const p = game.player;
    const t = this.turrets.reduce((a, b) => (Math.hypot(b.x - p.x, b.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? b : a));
    this.turrets = this.turrets.filter((x) => x !== t);
    if (this.charges < this.maxCharges(s)) this.cooldown = Math.max(0, this.cooldown - this.fullCooldown(s) * UP.recall.refund);
    game.floater(t.x, t.y - 18, '회수', '#ffd76a');
    return true;
  }

  // 판의 공격이 나갈 포탑들(발동마다 모든 포탑이 쏜다, 사용자 결정). 포탑이 없으면 빈 목록(쏘지 않는다).
  origins(): Pos[] {
    return this.turrets.filter((t) => !t.dead);
  }

  // 판의 이동·정지 입력이 볼 움직인 거리(포탑 캐릭터는 포탑 기준).
  moved(playerMoved: number): number {
    return this.turretMode ? this.turretMoved : playerMoved;
  }

  // 포탑 공격 속도 증가(진지 구축·아슬아슬·호위 거리). 판 전체가 포탑에서 쏘므로 판의 공격 속도에 건다.
  private turretRate(game: Game): number {
    const live = this.turrets.filter((t) => !t.dead);
    if (live.length === 0) return 0;
    let up = 0;
    // 과부하: 포탑 체력이 닳을수록 빨라진다(포탑들의 닳은 비율 평균).
    if (this.start === 'overload') up += SKILL.overload.rate * (live.reduce((a, t) => a + (1 - Math.max(0, t.hp) / t.maxHp), 0) / live.length);
    if (this.has('entrench')) up += Math.min(UP.entrench.max, UP.entrench.per * Math.max(...live.map((t) => t.still)));
    if (this.has('closecall') && live.some((t) => this.crowdAt(t, game) >= UP.closecall.need)) up += UP.closecall.rate;
    if (this.has('escort')) {
      const d = Math.min(...live.map((t) => Math.hypot(t.x - game.player.x, t.y - game.player.y)));
      up += UP.escort.rate * Math.max(0, Math.min(1, (UP.escort.far - d) / (UP.escort.far - UP.escort.near)));
    }
    return up;
  }

  private crowdAt(t: Pos, game: Game): number {
    const r = UP.closecall.range;
    return game.live().filter((f) => Math.hypot(f.x - t.x, f.y - t.y) <= r + f.r).length + game.enemyBullets.filter((b) => Math.hypot(b.x - t.x, b.y - t.y) <= r).length;
  }

  // 적 탄이 포탑에 맞거나 스친다.
  bulletOnTurret(b: EnemyBullet, game: Game): boolean {
    for (const t of this.turrets) {
      if (t.dead) continue;
      const d = Math.hypot(b.x - t.x, b.y - t.y);
      if (d <= b.r + SKILL.turret.radius) {
        this.hurtTurret(t, b.damage, game);
        return true;
      }
      if (!b.grazed && d <= b.r + SKILL.turret.radius + 22) {
        b.grazed = true;
        game.grazes++;
        if (this.has('grazefix')) t.hp = Math.min(t.maxHp, t.hp + UP.grazefix.heal);
      }
    }
    return false;
  }

  private hurtTurret(t: Turret, amount: number, game: Game): void {
    t.hp -= amount * game.field.hurt;
    game.hurts++;
    game.floater(t.x, t.y - 18, `-${Math.round(amount)}`, '#ffb35c');
    if (t.hp <= 0) this.destroy(t, game);
  }

  // 포탑 파괴(부서짐·자폭).
  private destroy(t: Turret, game: Game): void {
    t.dead = true;
    game.blasts.push({ x: t.x, y: t.y, radius: 24, life: 0.3, color: 'rgb(255, 150, 70)' });
    const s = this.stats();
    if (this.start === 'overload' && s) {
      const radius = SKILL.overload.blast * s.size;
      game.blasts.push({ x: t.x, y: t.y, radius, life: 0.35, color: 'rgb(255, 120, 60)' });
      this.hitAround(game, s, t.x, t.y, radius, s.power * 10 * SKILL.overload.coef, '과부하 폭발');
    }
    if (this.has('rebuild') && this.cooldown > 0) this.cooldown = Math.max(0.01, this.cooldown - UP.rebuild.cut);
  }

  private updateTurrets(dt: number, s: SkillStats, game: Game): void {
    this.turretMoved = 0;
    for (const t of this.turrets) {
      if (t.dead) continue;
      t.age += dt;
      t.still += dt;
      // 몸통 박치기: 닿아 있으면 일정 간격으로 피해.
      for (const f of game.live()) {
        if (Math.hypot(f.x - t.x, f.y - t.y) > f.r + SKILL.turret.radius) continue;
        if (game.time - t.contactAt >= SKILL.turret.contactGap) {
          t.contactAt = game.time;
          this.hurtTurret(t, SKILL.turret.contact, game);
        }
        break;
      }
      if (t.dead) continue;
      if (this.has('repair') && Math.hypot(t.x - game.player.x, t.y - game.player.y) <= UP.repair.range) t.hp = Math.min(t.maxHp, t.hp + UP.repair.heal * dt);
      if (this.start === 'evasive') this.evade(t, dt, game);
      // 과부하: 체력이 저절로 닳는다(피격으로 치지 않는다). 다 닳으면 터진다.
      if (this.start === 'overload') {
        t.hp -= t.maxHp * SKILL.overload.drain * dt;
        if (t.hp <= 0) this.destroy(t, game);
      }
    }
    this.turrets = this.turrets.filter((t) => !t.dead);
    if (this.has('link')) this.updateLink(dt, s, game);
    if (this.has('field')) this.updateField(dt, s, game);
  }

  private linkLine(): [Pos, Pos] | null {
    const live = this.turrets.filter((t) => !t.dead);
    return live.length >= 2 ? [live[0], live[1]] : null;
  }

  private updateLink(dt: number, s: SkillStats, game: Game): void {
    const line = this.linkLine();
    if (!line) return;
    this.linkTick -= dt;
    if (this.linkTick > 0) return;
    this.linkTick += UP.link.tick;
    const damage = UP.link.dps * s.power * UP.link.tick;
    const a: AttackSpec = { ...s.spec, damage: UP.link.dps * s.power };
    for (const d of game.live()) {
      if (segDist(d, line[0], line[1]) > d.r + UP.link.width) continue;
      game.strikeFoe(d, damage, a, 'skill', '연결선');
      if (d.dead || game.time - (this.linkHit.get(d.id) ?? -Infinity) < UP.link.effectGap) continue;
      this.linkHit.set(d.id, game.time);
      game.effects({ ...game.hitFrom(a, 'skill', d, 0), splitCount: 0 }, d);
    }
  }

  // 전기장: 포탑 둘레 안의 적에게 틱마다 피해(포탑이 여럿이어도 적마다 한 번).
  private updateField(dt: number, s: SkillStats, game: Game): void {
    this.fieldTick -= dt;
    if (this.fieldTick > 0) return;
    this.fieldTick += UP.field.tick;
    const live = this.turrets.filter((t) => !t.dead);
    if (live.length === 0) return;
    const damage = UP.field.dps * s.power * UP.field.tick;
    const a: AttackSpec = { ...s.spec, damage: UP.field.dps * s.power };
    for (const d of game.live()) {
      const t = live.find((t) => Math.hypot(d.x - t.x, d.y - t.y) <= UP.field.radius + d.r);
      if (!t) continue;
      game.strikeFoe(d, damage, a, 'skill', '전기장');
      if (d.dead || game.time - (this.fieldHit.get(d.id) ?? -Infinity) < UP.field.effectGap) continue;
      this.fieldHit.set(d.id, game.time);
      game.effects({ ...game.hitFrom(a, 'skill', d, Math.atan2(d.y - t.y, d.x - t.x)), splitCount: 0 }, d);
    }
  }

  private evade(t: Turret, dt: number, game: Game): void {
    const sense = SKILL.evasive.sense;
    let vx = 0;
    let vy = 0;
    const push = (x: number, y: number, r: number) => {
      const dx = t.x - x;
      const dy = t.y - y;
      const d = Math.hypot(dx, dy);
      if (d > sense + r || d < 1e-6) return;
      const w = 1 - d / (sense + r);
      vx += (dx / d) * w;
      vy += (dy / d) * w;
    };
    for (const f of game.live()) push(f.x, f.y, f.r);
    for (const b of game.enemyBullets) push(b.x, b.y, b.r);
    let len = Math.hypot(vx, vy);
    // 피할 게 없으면 가장 가까운 적이 너무 멀 때(사거리 밖) 다가간다.
    if (len < 1e-6) {
      const f = game.nearestFoe(t.x, t.y, []);
      if (!f) return;
      const dx = f.x - t.x;
      const dy = f.y - t.y;
      const d = Math.hypot(dx, dy);
      if (d <= SKILL.evasive.keep + f.r) return;
      vx = dx / d;
      vy = dy / d;
      len = 1;
    }
    const step = SKILL.evasive.speed * dt * Math.min(1, len);
    const x0 = t.x;
    const y0 = t.y;
    t.x = Math.min(Math.max(t.x + (vx / len) * step, 12), game.worldW - 12);
    t.y = Math.min(Math.max(t.y + (vy / len) * step, 12), game.worldH - 12);
    const moved = Math.hypot(t.x - x0, t.y - y0);
    if (moved > 0) t.still = 0;
    this.turretMoved = Math.max(this.turretMoved, moved);
  }

  // ---- 충전 ----

  // 입력 발동을 저장한다. 저장했으면 true(쏘지 않는다). 과급은 쏘면서 충전만 쌓는다(false).
  store(act: Activation, cell: Cell): boolean {
    if (this.char !== 'charge') return false;
    const s = this.stats();
    if (!s) return false;
    const limit = this.limit(s);
    if (this.start === 'boost') {
      if (this.boostLeft <= 0) this.gauge = Math.min(limit, this.gauge + SKILL.boost.gain / s.cd);
      return false;
    }
    if (this.start === 'beam') {
      if (this.beamLeft > 0) return true;
      if (this.gauge >= limit) return false;
      this.gauge = Math.min(limit, this.gauge + 1 / s.cd);
      return true;
    }
    if (this.stored.length >= limit) return false;
    this.fill += 1 / s.cd;
    while (this.fill >= 1 && this.stored.length < limit) {
      this.fill -= 1;
      this.stored.push({ attack: { ...act.attack }, source: cellKey(cell) });
    }
    if (this.stored.length >= limit) this.fill = 0;
    return true;
  }

  private release(game: Game, s: SkillStats, at: Pos | null): boolean {
    const angle = this.aimAngle(game, at);
    let n = 0;
    if (this.stores) {
      // 시작 방향을 고르기 전(기본)에도 나눠 쏘기는 같고, 많이 쏠수록 붙는 피해 증가만 없다(임시).
      n = this.stored.length;
      if (n === 0) return false;
      const bonus = (this.start === 'volley' ? 1 + SKILL.volley.per * (n - 1) : 1) * (this.has('capacity') ? 1 + UP.capacity.damage : 1);
      const add = this.has('fixed') ? UP.fixed.shot : 0;
      // 적마다 나눠 쏜다: 가까운 적부터 한 발씩, 적이 모자라면 다시 가까운 적부터. 적이 없으면 겨눈 쪽.
      const p = game.player;
      let skip: number[] = [];
      for (const st of this.stored) {
        const a = withSkill(st.attack, s, bonus);
        a.damage += add;
        const range = TARGET_RANGE * a.range;
        let f = game.nearestFoe(p.x, p.y, skip, range);
        if (!f && skip.length > 0) {
          skip = [];
          f = game.nearestFoe(p.x, p.y, skip, range);
        }
        if (f) skip.push(f.id);
        game.launchDir(a, st.source, f ? Math.atan2(f.y - p.y, f.x - p.x) : angle);
      }
      this.stored = [];
      game.floater(game.player.x, game.player.y - 34, `${this.start === 'volley' ? '일제 방출' : '방출'} ${n}`, '#ffe36b');
    } else if (this.start === 'beam') {
      // 누르고 있는 동안 쏜다: 게이지는 쏘는 동안 닳고, 손을 떼거나(stopBeam) 다 닳으면 멈춘다.
      n = this.amount();
      if (n <= 0 || this.beamLeft > 0) return false;
      this.beamLeft = Infinity;
      this.beamAngle = angle;
      this.beamTick = 0;
      this.beamDone.clear();
    } else {
      n = this.amount();
      if (n <= 0 || this.boostLeft > 0) return false;
      this.gauge -= n;
      this.boostUp = SKILL.boost.per * n;
      this.boostLeft = SKILL.boost.time * s.range;
      game.floater(game.player.x, game.player.y - 34, `과급 +${Math.round(this.boostUp * 100)}%`, '#ffe36b');
    }
    // 방출할 때 붙는 강화.
    if (this.has('recoil')) {
      this.pushAround(game, game.player.x, game.player.y, UP.recoil.range, UP.recoil.push, 0);
      game.invuln = Math.max(game.invuln, UP.recoil.invuln);
      game.blasts.push({ x: game.player.x, y: game.player.y, radius: UP.recoil.range, life: 0.25, color: 'rgb(255, 227, 107)' });
    }
    if (this.has('stackboost')) this.stack = Math.min(UP.stackboost.max, this.stack + UP.stackboost.per);
    if (this.has('coolshield')) this.addShield(n * UP.coolshield.per);
    this.buffLeft = SKILL.chargeBuff.time;
    game.floater(game.player.x, game.player.y - 50, `공격력 +${SKILL.chargeBuff.damage * 100}%`, '#ffb35c');
    return true;
  }

  aimAngle(game: Game, at: Pos | null): number {
    const p = game.player;
    if (at && Math.hypot(at.x - p.x, at.y - p.y) > 1) return Math.atan2(at.y - p.y, at.x - p.x);
    const t = game.nearestFoe(p.x, p.y, []);
    return t ? Math.atan2(t.y - p.y, t.x - p.x) : 0;
  }

  private updateCharge(dt: number, s: SkillStats, game: Game): void {
    if (this.boostLeft > 0) this.boostLeft = Math.max(0, this.boostLeft - dt);
    this.buffLeft = Math.max(0, this.buffLeft - dt);
    if (this.beamLeft <= 0) return;
    this.gauge = Math.max(0, this.gauge - dt / SKILL.beam.time);
    if (this.gauge <= 0) this.beamLeft = 0;
    // 겨눈 쪽(마우스·끈 방향)으로 돌린다. 겨누지 않으면 그대로. 돌리는 속도는 탄속 배수.
    const p = game.player;
    const at = this.aimPoint;
    if (at && Math.hypot(at.x - p.x, at.y - p.y) > 1) {
      const want = Math.atan2(at.y - p.y, at.x - p.x);
      const diff = Math.atan2(Math.sin(want - this.beamAngle), Math.cos(want - this.beamAngle));
      const turn = SKILL.beam.turn * s.speed * dt;
      this.beamAngle += Math.max(-turn, Math.min(turn, diff));
    }
    this.beamTick -= dt;
    while (this.beamTick <= 0) {
      this.beamTick += SKILL.beam.tick;
      this.beamHit(game, s);
    }
  }

  beamLine(game: Game): [Pos, Pos, number] | null {
    if (this.beamLeft <= 0) return null;
    const s = this.stats();
    if (!s) return null;
    const p = game.player;
    const len = SKILL.beam.length * s.range;
    return [p, { x: p.x + Math.cos(this.beamAngle) * len, y: p.y + Math.sin(this.beamAngle) * len }, SKILL.beam.width * s.size];
  }

  private beamHit(game: Game, s: SkillStats): void {
    const line = this.beamLine(game);
    if (!line) return;
    const [p, q, w] = line;
    const dps = this.beamDps(s);
    const a: AttackSpec = { ...s.spec, form: 'laser', damage: dps };
    for (const d of game.live()) {
      if (segDist(d, p, q) > d.r + w) continue;
      game.strikeFoe(d, dps * SKILL.beam.tick, a, 'skill', '광선');
      if (this.beamDone.has(d.id) || d.dead) continue;
      this.beamDone.add(d.id);
      game.effects({ ...game.hitFrom(a, 'skill', d, this.beamAngle), splitCount: 0 }, d);
    }
  }

  // ---- 그리기 ----

  draw(g: CanvasRenderingContext2D, game: Game): void {
    const s = this.stats();
    const link = this.has('link') ? this.linkLine() : null;
    if (link) {
      g.strokeStyle = `rgba(255, 200, 120, ${0.45 + 0.2 * Math.sin(game.time * 10)})`;
      g.lineWidth = UP.link.width;
      g.beginPath();
      g.moveTo(link[0].x, link[0].y);
      g.lineTo(link[1].x, link[1].y);
      g.stroke();
    }
    if (this.has('field')) {
      for (const t of this.turrets) {
        if (t.dead) continue;
        g.fillStyle = `rgba(120, 200, 255, ${0.08 + 0.05 * Math.sin(game.time * 12 + t.x)})`;
        g.strokeStyle = `rgba(150, 220, 255, ${0.45 + 0.25 * Math.sin(game.time * 20 + t.y)})`;
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(t.x, t.y, UP.field.radius, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    }
    for (const t of this.turrets) {
      // 과부하: 체력이 적을수록 빠르게 깜빡인다.
      const low = this.start === 'overload' && t.hp < t.maxHp * 0.35 && Math.floor(game.time * 10) % 2 === 0;
      g.fillStyle = this.start === 'overload' ? (low ? '#ff5a3c' : '#ff8a4c') : this.start === 'armored' ? '#c9a46a' : '#ffb35c';
      g.fillRect(t.x - 10, t.y - 10, 20, 20);
      g.strokeStyle = '#e8fbff';
      g.lineWidth = 1.5;
      g.strokeRect(t.x - 10, t.y - 10, 20, 20);
      // 체력 막대
      g.fillStyle = 'rgba(0, 0, 0, 0.6)';
      g.fillRect(t.x - 12, t.y - 18, 24, 4);
      g.fillStyle = '#9be36a';
      g.fillRect(t.x - 12, t.y - 18, 24 * Math.max(0, t.hp / t.maxHp), 4);
    }
    if (this.parrying || this.flash > 0) {
      const r = SKILL.parry.block * (s?.size ?? 1);
      g.strokeStyle = this.flash > 0 ? 'rgba(255, 255, 255, 0.95)' : 'rgba(191, 243, 255, 0.8)';
      g.lineWidth = this.flash > 0 ? 4 : 2;
      g.beginPath();
      g.arc(game.player.x, game.player.y, r, 0, Math.PI * 2);
      g.stroke();
    }
    for (const b of this.reflected) {
      g.fillStyle = '#bff3ff';
      g.beginPath();
      g.arc(b.x, b.y, b.r + 1, 0, Math.PI * 2);
      g.fill();
    }
    if (this.shield > 0) {
      g.strokeStyle = 'rgba(143, 211, 255, 0.85)';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(game.player.x, game.player.y, 26, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#8fd3ff';
      g.font = 'bold 12px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText(`${Math.ceil(this.shield)}`, game.player.x, game.player.y + 42);
    }
    const beam = this.beamLine(game);
    if (beam) {
      const [p, q, w] = beam;
      g.strokeStyle = 'rgba(255, 240, 160, 0.85)';
      g.lineCap = 'round';
      g.lineWidth = w * 2;
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(q.x, q.y);
      g.stroke();
      g.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      g.lineWidth = Math.max(1, w * 0.6);
      g.stroke();
      g.lineCap = 'butt';
    }
    if (this.boostLeft > 0 || this.momentumLeft > 0) {
      g.strokeStyle = `rgba(255, 227, 107, ${0.4 + 0.3 * Math.sin(game.time * 12)})`;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(game.player.x, game.player.y, 22, 0, Math.PI * 2);
      g.stroke();
    }
    // 조준 미리보기
    const at = this.preview;
    if (at && s) {
      const p = game.player;
      g.setLineDash([6, 6]);
      g.strokeStyle = 'rgba(255, 227, 107, 0.8)';
      g.lineWidth = 2;
      if (this.aim === 'point') {
        const dx = at.x - p.x;
        const dy = at.y - p.y;
        const k = Math.min(1, SKILL.turret.reach / Math.max(1, Math.hypot(dx, dy)));
        g.beginPath();
        g.arc(p.x + dx * k, p.y + dy * k, SKILL.turret.shock * s.size, 0, Math.PI * 2);
        g.stroke();
      } else if (this.aim === 'dir') {
        const ang = this.aimAngle(game, at);
        const len = this.start === 'beam' ? SKILL.beam.length * s.range : 260;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x + Math.cos(ang) * len, p.y + Math.sin(ang) * len);
        g.stroke();
      }
      g.setLineDash([]);
    }
  }
}

// 저장한 공격에 스킬 칸 수치를 싣는다(일제 방출).
export function withSkill(a: AttackSpec, s: SkillStats, bonus = 1): AttackSpec {
  const out: AttackSpec = { ...a };
  out.damage = a.damage * Math.max(MIN_MUL, s.power) * bonus;
  out.speed = a.speed * s.speed;
  out.range = a.range * s.range;
  out.size = a.size * s.size;
  for (const key of ADD_SPEC) out[key] = a[key] + s.spec[key];
  return out;
}

function segDist(d: Foe | Pos, p: Pos, q: Pos): number {
  const vx = q.x - p.x;
  const vy = q.y - p.y;
  const len2 = vx * vx + vy * vy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((d.x - p.x) * vx + (d.y - p.y) * vy) / len2)) : 0;
  return Math.hypot(d.x - (p.x + vx * t), d.y - (p.y + vy * t));
}
