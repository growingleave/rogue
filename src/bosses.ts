// 보스 4종과 보스가 쓰는 바닥 위험(예고 원, 충격파, 불길, 레이저). 모든 수치는 임시값.
// 체력 단계: 66%·33% 이하로 내려가면 다음 단계로 바뀌며 패턴이 강해진다(분열 모체는 단계 대신 죽으면 분열).
import { PLAYER_RADIUS, type Foe, type Game } from './game';
import { PLAYER_SPEED } from './tuning';

export type BossKind = 'core' | 'crusher' | 'fortress' | 'mother' | 'clone' | 'diver' | 'lancer';

export interface BossDef {
  name: string;
  hp: number;
  speed: number;
  r: number;
  contact: number;
  gold: number;
  color: string;
  // 그릴 때 다각형 꼭짓점 수.
  sides: number;
  desc: string;
}

// 골드: 수입 줄이기로 40 → 30(사용자 요청, 임시).
export const BOSSES: Record<BossKind, BossDef> = {
  core: { name: '거대 코어', hp: 500, speed: 38, r: 34, contact: 25, gold: 30, color: '#ff3b3b', sides: 8, desc: '나선 탄막, 빈틈 있는 원형 탄막, 졸개 소환.' },
  crusher: { name: '파쇄 전차', hp: 520, speed: 60, r: 32, contact: 28, gold: 30, color: '#ff8a3b', sides: 3, desc: '돌진, 떨다가 강화 돌진과 충격파, 연속 돌진, 불길, 파편.' },
  fortress: { name: '포격 요새', hp: 600, speed: 14, r: 40, contact: 25, gold: 30, color: '#c77dff', sides: 6, desc: '예측 포격, 두 줄 회전 레이저, 사수 소환.' },
  mother: { name: '분열 모체', hp: 400, speed: 45, r: 38, contact: 22, gold: 30, color: '#5fd35a', sides: 12, desc: '쓰러지면 분열체 둘로, 분열체는 다시 둘로 갈라진다.' },
  // 잠수 보스(사용자 기획): 3구역 보스(창날 군주와 둘 중 하나).
  // 잠수 중에는 맞힐 수 없어서 체력을 다른 2구역 보스(520·600)보다 낮췄다(임시).
  diver: { name: '심해 포식자', hp: 440, speed: 40, r: 34, contact: 24, gold: 30, color: '#3fb6ff', sides: 9, desc: '점프해 물에 들어가 그림자로 쫓아와서, 발밑에서 튀어나와 탄을 뿌린다.' },
  // 창날 군주(사용자 기획): 3구역 보스(심해 포식자와 둘 중 하나).
  // 하늘 휩쓸기·원형 투척 동안 맞힐 수 없어서 심해 포식자(440)보다 조금 높게만(임시).
  lancer: { name: '창날 군주', hp: 460, speed: 55, r: 34, contact: 22, gold: 30, color: '#e8c45a', sides: 5, desc: '창을 던져 바닥에 박고, 박힌 창을 한꺼번에 회수한다. 하늘로 올라 경고선을 따라 휩쓴다.' },
  clone: { name: '분열체', hp: 400, speed: 70, r: 24, contact: 14, gold: 4, color: '#a8f07a', sides: 7, desc: '모체에서 갈라져 나온다. 탄막형과 돌진형.' },
};

// 보스 웨이브마다 나오는 보스(고정).
export const BOSS_OF_WAVE: Record<number, BossKind> = { 5: 'core', 10: 'crusher', 15: 'fortress', 20: 'mother' };
export const bossOfWave = (n: number): BossKind => BOSS_OF_WAVE[n] ?? 'core';
export const waveOfBoss = (k: BossKind): number => Number(Object.keys(BOSS_OF_WAVE).find((w) => BOSS_OF_WAVE[+w] === k) ?? 5);
export const isBossKind = (k: string): k is BossKind => k in BOSSES;
// 보스 시험 메뉴: 보스 웨이브의 보스들 + 심해 포식자·창날 군주(3구역 보스 난이도 20).
export const BOSS_TESTS: [BossKind, number][] = [...Object.entries(BOSS_OF_WAVE).map(([w, k]): [BossKind, number] => [k, Number(w)]), ['diver', 20], ['lancer', 20]];

const PHASES = [0.66, 0.33];

// 거대 코어: 원형 탄막 발 수, 빈틈 크기, 빈틈이 옮겨 가는 각도(플레이어 방향·이전 빈틈 기준 최소 ±30도, 최대 ±60도).
const RING_SHOTS = 44;
const GAP_HALF = 0.42;
const GAP_MIN = Math.PI / 6;
const GAP_MAX = Math.PI / 3;

// 파쇄 전차: 돌진 거리, 벽 앞에서 멈추는 여유, 강화 돌진 선딜과 판정 배율, 5연속 돌진 예고 시간.
const DASH_LEN = 300;
const HEAVY_LEN = 460;
const WALL_GAP = 30;
const HEAVY_WIND = 1.2;
// 일반 돌진 선딜.
const DASH_WIND = 0.7;
// 연속 돌진(전차 2단계부터, 연속 돌진 분열체): 첫 예고, 이어지는 돌진 사이 예고, 횟수.
// 전차는 4번 뒤 플레이어를 보고 강화 돌진, 분열체는 3번.
const QUICK_WIND = 0.55;
const QUICK_REWIND = 0.3;
const QUICK_COUNT = 3;
const CRUSHER_QUICK = 4;
// 도약 내려찍기 예고 원 반지름.
const LEAP_R = 90;
// 폭주한 마지막 분열체: 탄막 둘(산탄·흩뿌림)을 이만큼씩 번갈아 쓴다.
const FRENZY_SWAP = 3;
const HEAVY_REACH = 1.35;
// 3단계 파편탄: 일반·연속 돌진은 적게, 강화 돌진은 많이.
const DEBRIS_LIGHT = 6;
const DEBRIS_HEAVY = 20;

// 포격 요새: 포격 원 반지름(포격 중심끼리 최소 거리이기도 하다).
const ART_R = 70;
// 포격 요새 3단계 레이저: 이만큼 돌다가 잠깐 멈추고 방향을 바꾼다.
const BEAM_TURN = 2.5;
const BEAM_PAUSE = 0.8;

// 분열 모체: 마지막 분열체 체력(첫 분열체는 BOSSES.clone.hp).
const LAST_CLONE_HP = 300;
// 분열체 역할. 0 탄막형·1 돌진형(첫 분열), 2·3은 탄막형에서, 4·5는 돌진형에서 갈라진다.
const ROLE_NAME = ['탄막', '돌진', '나선 탄막', '조준 산탄', '연속 돌진', '도약 내려찍기'];
const ROLE_COLOR = ['#8fe3c8', '#d8f07a', '#6fd0ff', '#a6a8ff', '#ffc46b', '#ff8f6b'];

// 심해 포식자(모든 수치 임시). 기본 동작(사용자 설명): 점프해서 물에 들어가고(착지 피해 + 물 흩뿌림),
// 검은 그림자로 플레이어보다 빠르게 다가오다가, 그림자 중심이 플레이어에 닿으면 멈추고 예고 원을 띄운 뒤 튀어나온다.
// 1단계: 기본 동작 1번 → 튀어나오며 원형 탄 → 딜타임.
// 2단계: 기본 동작을 3번 연달아. 들어간 곳(착지)·나온 곳(튀어나온 곳)에 감속 웅덩이. 마지막에 원형 탄 두 번.
// 3단계(사용자 선택: 소용돌이): 2단계 패턴과 번갈아, 맵 가운데로 점프해 들어가 플레이어를 끌어당기는 소용돌이 + 회전 탄막 4줄,
// 끝나면 가운데서 크게 튀어나와 퍼지는 물결.
// 딜타임: 물 위에 떠서 가끔 탄 하나만 쏜다(사용자 요청).
const DIVE = {
  // 물에 들어간 뒤 사라져 있는 시간(1단계, 2단계부터), 튀어나온 뒤 다시 점프하기 전 잠깐.
  // 물에 들어간 자리에서 그림자가 멈춰 있는 시간(1단계, 2단계부터). 그 뒤 그림자가 쫓아온다.
  hide: 0.7,
  hideFast: 0.35,
  // 그림자 속도: 플레이어(PLAYER_SPEED 220)보다 빠르게 ×1.25. 이만큼 쫓아도 못 닿으면 그 자리에서 튀어오른다.
  shadowSpeed: PLAYER_SPEED * 1.25,
  chaseMax: 4,
  pop: 0.35,
  // 점프는 플레이어가 있던 자리까지 날아간다(사용자 요청).
  leapWarn: 0.75,
  // 들어가기·나오기 범위를 넓혔다(사용자 요청: 70 → 95, 90 → 115).
  leapR: 95,
  leapDmg: 16,
  splash: 10,
  splashSpeed: 150,
  splashDmg: 8,
  riseR: 115,
  // 그림자가 닿은 뒤 튀어나오기까지 예고. 플레이어가 이 시간 동안 걸으면(220 × 0.6 = 132px) 반지름 115 밖으로 나갈 수 있다.
  popWarn: 0.6,
  riseDmg: 18,
  burst: 18,
  burstSpeed: 160,
  burstDmg: 9,
  rest: 3.0,
  restShot: 0.9,
  restDmg: 8,
  leaps2: 3,
  puddleR: 60,
  puddleLife: 7,
  puddleSlow: 0.55,
  vortexTime: 5,
  // 소용돌이를 넓고 세게(사용자 요청: 420 → 650, 초당 70 → 115px. 플레이어 이동 속도 220보다는 느리다).
  vortexR: 650,
  vortexPull: 115,
  vortexShot: 0.16,
  vortexArms: 4,
  vortexSpin: 1.5,
  vortexDmg: 7,
  bigWarn: 1.2,
  bigR: 140,
  bigDmg: 22,
  waveMax: 460,
  waveSpeed: 240,
  waveDmg: 14,
  // 2단계부터 연속 3번 뒤 튀어나오면 포격 5발(사용자 요청). 보스에서 목표까지 날아가고, 떨어지면 피해 + 감속 웅덩이.
  // 한 발마다 보스가 부풀었다가 쏘면서 줄어든다.
  shells: 5,
  shellGap: 0.55,
  shellSwell: 0.3,
  shellFlight: 0.9,
  shellR: 75,
  shellDmg: 16,
};
const WATER = '#6fc8ff';

// 창날 군주(사용자 기획, 수치는 모두 임시).
// 던지기(사용자 설명): 플레이어 쪽으로 창 3개(서로 30도), 2단계부터 5개(각도 유지). 창은 사라지지 않고 일정 거리를 날아간 뒤 바닥에 박힌다.
//   한 번의 패턴에서 1~3번 던진다.
// 회수(사용자 설명): 바닥에 박힌 창이 많아지면, 창마다 보스까지 돌아올 길을 경고로 보여 준 뒤 창들이 보스에게 돌아온다.
// 하늘 휩쓸기(2단계부터, 사용자 설명): 하늘로 날아올라 맵에 경고선 여러 개 → 보스가 경고선을 빠르게 지나가며 피해.
// 원형 투척(3단계, 사용자 설명): 잠시 무적이 되어 360도로 창 18개(20도 간격) → 10도 돌려 한 번 더(앞 공격의 빈틈 가운데로)
//   → 먼저 던진 18개 회수 → 다음 18개 회수.
const LANCE = {
  spread: Math.PI / 6,
  count1: 3,
  count2: 5,
  throwsMin: 1,
  throwsMax: 3,
  // 던지기 전 잠깐 멈칫, 날아갈 길을 붉은 점선으로 보여 주는 시간(사용자 요청: 회수처럼 발사 예고),
  // 던진 뒤 다음 예고까지(사용자 요청으로 던지기 사이를 줄임: 예전 0.7초 → 예고 포함 0.5초, 임시).
  wind: 0.1,
  aimWarn: 0.45,
  gap: 0.05,
  // 날아가는 속도(사용자 요청으로 430 → 600, 임시).
  speed: 600,
  // 사정거리(사용자 요청으로 430 → 2배). 벽에 닿으면 벽에 박힌다.
  dist: 860,
  dmg: 10,
  // 창 판정 반지름(날아갈 때·돌아올 때).
  hitR: 8,
  // 박힌 창이 이만큼 쌓이면 회수.
  recallAt: 12,
  // 회수 경고 시간, 원형 투척에서 앞 묶음 경고가 끝난 뒤 다음 묶음 경고까지(사용자 요청: 회수 사이를 짧게.
  // 예전에는 0.9초 경고 + 앞 묶음이 다 돌아올 때까지 기다림, 임시).
  recallWarn: 0.7,
  recallGap: 0.15,
  // 사용자 요청으로 720에서 조금 빠르게.
  recallSpeed: 900,
  recallDmg: 12,
  // 패턴 사이 걷는 시간, 플레이어와 이 거리까지만 다가온다.
  walk: 1.5,
  near: 240,
  // 하늘 휩쓸기: 날아오르기, 경고선 수, 경고 시간, 휩쓰는 속도, 띠 반폭, 선이 플레이어 둘레 이 거리 안을 지난다, 선 사이 쉬는 시간, 내려앉기.
  rise: 0.6,
  lines: 7,
  lineWarn: 1.4,
  // 띠 하나를 이 시간 만에 지나간다(사용자 요청: 몸이 움직이는 게 보이지 않게 순식간에, 잔상만).
  sweepTime: 0.07,
  lineHalf: 30,
  // 띠 방향은 180도를 띠 수로 고루 나누고 이만큼(라디안) 흔든다. 지나는 점은 맵 가장자리 10% 안쪽 아무 곳(사용자 요청: 맵 전체에 못 가는 구역).
  lineJitter: 0.3,
  lineEdge: 0.1,
  sweepGap: 0.08,
  slashLife: 0.35,
  land: 0.6,
  sweepDmg: 20,
  // 원형 투척: 무적으로 준비, 20도 간격 18개를 3번(사용자 요청).
  // 두 번째는 10도 돌려 첫 번째의 빈틈 가운데로, 세 번째는 5도 돌려 남은 빈틈 가운데로(임시).
  // 던지기마다 날아갈 길을 ringAim초 먼저 보여 주고(사용자 요청), 던진 뒤 ringGap초 뒤 다음 예고
  // (사용자 요청으로 던지기 사이를 줄임: 예전 0.6초 → 예고 포함 0.45초, 임시).
  ringWind: 0.3,
  ringStep: Math.PI / 9,
  ringTurns: [0, Math.PI / 18, Math.PI / 36],
  ringAim: 0.4,
  ringGap: 0.05,
  ringDist: 940,
};
const LANCE_COLOR = '#f2d27a';

type Summon = (kind: string, x: number, y: number) => void;

// 바닥 위험. 예고(warn) 동안은 그림만 보이고, 끝나면 실제로 아프다.
type Hazard =
  | { kind: 'zone'; x: number; y: number; r: number; warn: number; full: number; dmg: number }
  | { kind: 'ring'; x: number; y: number; r: number; max: number; speed: number; dmg: number; hit: boolean }
  | { kind: 'fire'; x: number; y: number; r: number; life: number; dmg: number }
  // 감속 웅덩이와 소용돌이(심해 포식자).
  | { kind: 'puddle'; x: number; y: number; r: number; life: number; slow: number }
  | { kind: 'vortex'; x: number; y: number; r: number; life: number; pull: number; dmg: number }
  // 포격탄: (sx, sy)에서 (x, y)로 포물선을 그리며 날아가 떨어지면 피해 + 감속 웅덩이.
  | { kind: 'shell'; sx: number; sy: number; x: number; y: number; r: number; t: number; full: number; dmg: number }
  // 창날 군주의 창: 날아가다(fly) 박히고(stuck), 회수 경고(warn) 뒤 보스에게 돌아간다(back). group: 원형 투척에서 몇 번째 던진 창인지.
  | {
      kind: 'spear';
      owner: number;
      x: number;
      y: number;
      angle: number;
      left: number;
      state: 'fly' | 'stuck' | 'warn' | 'back';
      tx: number;
      ty: number;
      wait: number;
      group: number;
      dmg: number;
      hit: boolean;
    }
  // 하늘 휩쓸기 경고선(띠).
  | { kind: 'skyline'; owner: number; id: number; ax: number; ay: number; bx: number; by: number; half: number }
  // 창 발사 예고: 보스에서 창이 날아갈 길(벽에서 끊김)을 붉은 점선으로(그림만).
  | { kind: 'aim'; owner: number; x: number; y: number; angle: number; len: number; life: number }
  // 휩쓸고 지나간 잔상(그림만).
  | { kind: 'slash'; owner: number; ax: number; ay: number; bx: number; by: number; half: number; life: number }
  | {
      kind: 'beam';
      owner: number;
      angle: number;
      spin: number;
      len: number;
      warn: number;
      life: number;
      dmg: number;
      // 있으면 끊기지 않고 돌다가 멈춘 뒤 방향을 바꾼다.
      turn?: { t: number; paused: boolean };
    };

interface Point {
  x: number;
  y: number;
}

interface Brain {
  kind: BossKind;
  phase: number;
  state: string;
  t: number;
  cd: number;
  cd2: number;
  cd3: number;
  dir: number;
  spin: number;
  count: number;
  // 원형 탄막의 빈틈 방향(예고 중 표시).
  gap: number;
  // 분열체 역할(ROLE_NAME 참고)과 세대(모체 0, 첫 분열 1, 마지막 분열 2).
  role: number;
  gen: number;
  // 웨이브 체력 배수(분열체 체력 계산용).
  scale: number;
  enraged: boolean;
  lastFire: number;
  // 돌진 경로(파쇄 전차)·도약 목표와 이번 돌진이 강화 돌진인지.
  path: Point[];
  heavy: boolean;
  // 연속 돌진에서 남은 돌진 수.
  quick: number;
  // 폭주한 마지막 분열체의 상태: 다음 이동 공격, 탄막 종류(0 산탄·1 흩뿌림)와 시간, 연사.
  fz: { next: 'dash' | 'leap'; mode: number; t: number; cd: number; burst: number; burstCd: number } | null;
  // 분열체 돌진 길이(예고선)와 도약 목표.
  len: number;
  // 심해 포식자가 포격을 마지막으로 쏜 시각(부풀었다 줄어드는 효과).
  shot?: number;
  // 창날 군주: 패턴 순서, 마지막으로 본 단계, 휩쓸 선과 지금 선, 이번 선에서 맞혔는지, 원형 투척 회수 순서.
  cycle?: number;
  seen?: number;
  lines?: { ax: number; ay: number; bx: number; by: number }[];
  line?: number;
  swept?: boolean;
  groups?: number[];
  // 창날 군주: 예고한 던지기 방향(예고가 끝나면 이 방향으로 던진다).
  aimed?: number[];
  // 원형 투척의 기준 방향(첫 묶음을 던질 때 정해 두고, 다음 묶음은 여기서 돌린다).
  ringBase?: number;
}

export class BossFight {
  hazards: Hazard[] = [];
  brains = new Map<number, Brain>();
  // 웨이브의 주 보스(체력바에 표시).
  main: Foe | null = null;
  // 주 보스 종류(모체가 쓰러진 뒤에도 분열체 체력바 이름에 쓴다).
  family: BossKind | null = null;
  // 등장 이름 표시가 남은 시간.
  banner = 0;
  private lastPlayer = { x: 0, y: 0, vx: 0, vy: 0 };

  constructor(
    private rng: () => number,
    private dmgScale: () => number,
  ) {}

  reset(): void {
    this.hazards = [];
    this.brains.clear();
    this.main = null;
    this.family = null;
    this.banner = 0;
  }

  register(foe: Foe, kind: BossKind, role = 0, gen = 0, scale = foe.maxHp / (BOSSES[kind].hp || 1)): void {
    foe.boss = true;
    this.brains.set(foe.id, {
      kind,
      phase: 1,
      state: 'walk',
      t: kind === 'clone' ? 0.6 : 1.2,
      cd: 1.5,
      cd2: kind === 'clone' ? 1.5 : 4,
      cd3: 6,
      dir: 0,
      spin: this.rng() * Math.PI * 2,
      count: 0,
      gap: 0,
      role,
      gen,
      scale,
      enraged: false,
      lastFire: 0,
      path: [],
      heavy: false,
      quick: 0,
      fz: null,
      len: 0,
    });
    if (kind !== 'clone') {
      this.main = foe;
      this.family = kind;
      this.banner = 2.5;
    }
  }

  isBoss(f: Foe): boolean {
    return this.brains.has(f.id);
  }

  // 보스가 하나라도 살아 있는지(분열체 포함).
  anyAlive(game: Game): boolean {
    return game.foes.some((f) => !f.dead && this.brains.has(f.id));
  }

  // 보스가 쓰러졌다. 분열 모체와 첫 분열체는 둘로 갈라진다.
  onKill(f: Foe, game: Game): void {
    const b = this.brains.get(f.id);
    this.brains.delete(f.id);
    this.hazards = this.hazards.filter((h) => !((h.kind === 'beam' || h.kind === 'spear' || h.kind === 'skyline' || h.kind === 'aim') && h.owner === f.id));
    if (!b) return;
    if (b.kind === 'mother') this.split(f, b, game, [0, 1], 1);
    else if (b.kind === 'clone' && b.gen === 1) this.split(f, b, game, b.role === 0 ? [2, 3] : [4, 5], 2);
  }

  private split(f: Foe, b: Brain, game: Game, roles: number[], gen: number): void {
    const hp = (gen === 1 ? BOSSES.clone.hp : LAST_CLONE_HP) * b.scale;
    const r = gen === 1 ? BOSSES.clone.r : BOSSES.clone.r * 0.8;
    const base = this.rng() * Math.PI * 2;
    roles.forEach((role, i) => {
      const a = base + i * Math.PI;
      const x = Math.min(Math.max(f.x + Math.cos(a) * (f.r + 12), r), game.worldW - r);
      const y = Math.min(Math.max(f.y + Math.sin(a) * (f.r + 12), r), game.worldH - r);
      const c = game.addFoe('clone', x, y, r, hp);
      this.register(c, 'clone', role, gen, b.scale);
      game.floater(x, y - r - 10, ROLE_NAME[role], ROLE_COLOR[role]);
    });
    game.blasts.push({ x: f.x, y: f.y, radius: f.r + 30, life: 0.4, color: 'rgb(140, 240, 120)' });
  }

  update(dt: number, game: Game, summon: Summon): void {
    this.banner = Math.max(0, this.banner - dt);
    const p = game.player;
    const lp = this.lastPlayer;
    if (dt > 0) {
      lp.vx = lp.vx * 0.8 + ((p.x - lp.x) / dt) * 0.2;
      lp.vy = lp.vy * 0.8 + ((p.y - lp.y) / dt) * 0.2;
    }
    lp.x = p.x;
    lp.y = p.y;

    const alive = game.foes.filter((f) => !f.dead && this.brains.has(f.id));
    for (const f of alive) this.think(f, this.brains.get(f.id)!, dt, game, summon, alive.length);
    this.updateHazards(dt, game);
  }

  // ---------- 보스별 행동 ----------

  private think(f: Foe, b: Brain, dt: number, game: Game, summon: Summon, aliveCount: number): void {
    const def = BOSSES[b.kind];
    const dmg = this.dmgScale() * game.weakFactor(f);
    const p = game.player;
    const toward = Math.atan2(p.y - f.y, p.x - f.x);
    const dist = Math.hypot(p.x - f.x, p.y - f.y);

    // 체력 단계(분열 모체 계열은 단계 대신 분열한다)
    const frac = f.hp / f.maxHp;
    const phase = frac > PHASES[0] ? 1 : frac > PHASES[1] ? 2 : 3;
    if (b.kind !== 'clone' && b.kind !== 'mother' && phase > b.phase) {
      b.phase = phase;
      game.floater(f.x, f.y - f.r - 18, `${phase}단계!`, '#ff9f9f');
      game.blasts.push({ x: f.x, y: f.y, radius: f.r + 30, life: 0.4, color: 'rgb(255, 120, 120)' });
    }
    // 분열 모체: 마지막 분열체가 하나만 남으면 폭주한다. 체력이 다 차고 네 분열체의 능력을 모두 쓴다.
    if (b.gen === 2 && !b.enraged && aliveCount === 1) {
      b.enraged = true;
      f.hp = f.maxHp;
      b.fz = { next: b.role === 5 ? 'leap' : 'dash', mode: b.role === 2 ? 1 : 0, t: FRENZY_SWAP, cd: 0.5, burst: 0, burstCd: 0 };
      b.state = 'walk';
      b.cd = 0.8;
      b.count = 0;
      b.path = [];
      game.floater(f.x, f.y - f.r - 18, '폭주!', '#ff6b6b');
      game.blasts.push({ x: f.x, y: f.y, radius: f.r + 40, life: 0.5, color: 'rgb(255, 90, 90)' });
    }
    const rage = b.enraged ? 0.6 : 1;

    let angle = toward;
    let speed = def.speed * game.speedFactor(f) * (b.enraged ? 1.6 : 1);

    switch (b.kind) {
      case 'core':
        speed = dist < 220 ? 0 : speed;
        this.core(f, b, dt, game, summon, dmg, toward);
        break;
      case 'crusher': {
        const r = this.crusher(f, b, dt, game, dmg, toward, 1);
        angle = r.angle;
        speed = r.speed;
        break;
      }
      case 'fortress':
        speed = dist < 300 ? 0 : speed;
        this.fortress(f, b, dt, game, summon, dmg, toward);
        break;
      case 'mother':
        b.cd -= dt;
        b.cd2 -= dt;
        if (b.cd <= 0) {
          // 플레이어 쪽 부채꼴 5발
          for (let i = -2; i <= 2; i++) game.shootAtPlayer(f.x, f.y, toward + i * 0.22, 160, 9 * dmg, 6);
          b.cd = 2.4;
        }
        if (b.cd2 <= 0) {
          summon('swarm', f.x + Math.cos(toward + Math.PI) * 60, f.y + Math.sin(toward + Math.PI) * 60);
          b.cd2 = 6;
        }
        break;
      case 'diver': {
        const r = this.diver(f, b, dt, game, dmg, toward);
        angle = r.angle;
        speed = r.speed;
        break;
      }
      case 'lancer': {
        const r = this.lancer(f, b, dt, game, dmg, toward, dist);
        angle = r.angle;
        speed = r.speed;
        break;
      }
      case 'clone': {
        const r = b.fz ? this.frenzy(f, b, b.fz, dt, game, dmg, toward) : this.clone(f, b, dt, game, dmg, toward, dist, rage);
        angle = r.angle;
        speed = r.speed;
        break;
      }
    }

    f.x += Math.cos(angle) * speed * dt;
    f.y += Math.sin(angle) * speed * dt;
    f.x = Math.min(Math.max(f.x, f.r), game.worldW - f.r);
    f.y = Math.min(Math.max(f.y, f.r), game.worldH - f.r);
    // 도약 중에는 공중이라, 잠수 중에는 물속이라 닿아도 아프지 않다. 강화 돌진은 판정이 넓다.
    if (b.state === 'leap' || f.submerged) return;
    const dashing = b.state === 'dash';
    const reach = dashing && b.heavy ? f.r * HEAVY_REACH : f.r;
    const contact = dashing ? def.contact * 1.4 : def.contact;
    if (Math.hypot(p.x - f.x, p.y - f.y) <= reach + PLAYER_RADIUS) game.hurtPlayer(contact * dmg);
  }

  // 거대 코어: 1단계 나선, 2단계 빈틈 원형 탄막 + 졸개, 3단계 둘을 번갈아 빠르게.
  // 빈틈은 첫 번째는 플레이어 방향에서, 이어지는 것은 이전 빈틈에서 30~60도 옮겨 간 자리에 나온다(좌우 무작위).
  private core(f: Foe, b: Brain, dt: number, game: Game, summon: Summon, dmg: number, toward: number): void {
    b.t -= dt;
    b.cd2 -= dt;
    if (b.phase >= 2 && b.cd2 <= 0) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        summon('grunt', f.x + Math.cos(a) * 60, f.y + Math.sin(a) * 60);
      }
      b.cd2 = 8;
    }
    const fast = b.phase >= 3;
    const spread = () => (this.rng() < 0.5 ? -1 : 1) * (GAP_MIN + this.rng() * (GAP_MAX - GAP_MIN));
    if (b.state === 'walk') {
      b.state = b.phase === 2 ? 'ringwarn' : 'spiral';
      if (b.state === 'ringwarn') {
        b.t = 0.6;
        b.gap = toward + spread();
      }
    }
    switch (b.state) {
      case 'spiral': {
        b.cd -= dt;
        const arms = fast ? 3 : 2;
        if (b.cd <= 0) {
          for (let i = 0; i < arms; i++) game.shootAtPlayer(f.x, f.y, b.spin + (i / arms) * Math.PI * 2, fast ? 170 : 140, 8 * dmg, 6);
          b.spin += fast ? 0.42 : 0.35;
          b.cd = 0.12;
        }
        if (b.t <= 0) {
          b.state = 'rest';
          b.t = fast ? 0.6 : 1.2;
          b.count = 0;
        }
        break;
      }
      case 'rest':
        if (b.t <= 0) {
          b.state = b.phase >= 2 ? 'ringwarn' : 'spiral';
          b.t = b.phase >= 2 ? 0.6 : 3;
          b.gap = toward + spread();
        }
        break;
      case 'ringwarn':
        if (b.t <= 0) {
          for (let i = 0; i < RING_SHOTS; i++) {
            const a = b.gap + GAP_HALF + ((i + 0.5) / RING_SHOTS) * (Math.PI * 2 - GAP_HALF * 2);
            game.shootAtPlayer(f.x, f.y, a, fast ? 165 : 140, 10 * dmg, 6);
          }
          b.count++;
          const more = fast ? b.count < 2 : true;
          if (more && !(b.phase === 2 && b.count >= 3)) {
            b.state = 'ringwarn';
            b.t = fast ? 0.7 : 1.6;
            b.gap += spread();
          } else {
            b.state = fast ? 'spiral' : 'rest';
            b.t = fast ? 2.5 : 1;
            b.count = 0;
          }
        }
        break;
    }
  }

  // 파쇄 전차. 1단계: 일반 돌진 둘 다음 강화 돌진(더 떨고 선딜이 길며 더 멀리·넓게, 끝에 충격파).
  // 2단계부터: 연속 돌진(짧은 예고로 다시 조준하며 4번) 뒤 플레이어를 보고 강화 돌진.
  // 2단계부터 지나간 자리에 불길, 3단계는 돌진이 끝날 때마다 파편탄. 돌진은 벽 앞에서 멈춘다.
  private crusher(f: Foe, b: Brain, dt: number, game: Game, dmg: number, toward: number, rage: number): { angle: number; speed: number } {
    const def = BOSSES[b.kind];
    b.t -= dt;
    const track = (lock: number) => {
      if (b.t > lock) b.dir += Math.atan2(Math.sin(toward - b.dir), Math.cos(toward - b.dir)) * Math.min(1, dt * 3);
    };
    switch (b.state) {
      case 'walk':
        if (b.t <= 0) {
          b.dir = toward;
          if (b.phase >= 2) {
            b.quick = CRUSHER_QUICK;
            b.state = 'wind';
            b.t = QUICK_WIND;
          } else {
            b.count++;
            b.state = b.count % 3 === 0 ? 'charge' : 'wind';
            b.t = b.state === 'charge' ? HEAVY_WIND : DASH_WIND;
          }
        }
        return { angle: toward, speed: def.speed * game.speedFactor(f) };
      case 'wind':
      case 'charge':
        // 예고 중에는 플레이어를 살짝 따라 조준한다(마지막 0.15~0.4초는 고정).
        track(b.state === 'charge' ? 0.4 : b.quick ? 0.15 : 0.3);
        if (b.t <= 0) {
          b.heavy = b.state === 'charge';
          const len = this.dashLen(f, b, game);
          b.path = [{ x: f.x + Math.cos(b.dir) * len, y: f.y + Math.sin(b.dir) * len }];
          b.state = 'dash';
          b.t = 3;
          b.lastFire = 0;
        }
        return { angle: b.dir, speed: 0 };
      case 'dash': {
        const speed = 720 * game.speedFactor(f);
        let step = speed * dt;
        if (b.phase >= 2) {
          b.lastFire += step;
          if (b.lastFire >= 40) {
            b.lastFire = 0;
            this.hazards.push({ kind: 'fire', x: f.x, y: f.y, r: 24, life: 2.5, dmg: 6 * dmg });
          }
        }
        // 경로 끝까지 달린다.
        while (step > 0 && b.path.length) {
          const q = b.path[0];
          const dx = q.x - f.x;
          const dy = q.y - f.y;
          const d = Math.hypot(dx, dy);
          if (d > 0.001) b.dir = Math.atan2(dy, dx);
          if (d > step) {
            f.x += (dx / d) * step;
            f.y += (dy / d) * step;
            step = 0;
          } else {
            f.x = q.x;
            f.y = q.y;
            step -= d;
            b.path.shift();
            this.dashEnd(f, b, game, dmg);
          }
        }
        if (b.t <= 0) b.path = [];
        if (!b.path.length) {
          if (b.quick > 1) {
            // 연속 돌진: 짧은 예고로 다시 조준해 바로 다음 돌진.
            b.quick--;
            b.state = 'wind';
            b.t = QUICK_REWIND;
            b.dir = toward;
          } else if (b.quick === 1) {
            // 연속 돌진의 마지막: 플레이어를 보고 강화 돌진.
            b.quick = 0;
            b.state = 'charge';
            b.t = HEAVY_WIND * 0.8;
            b.dir = toward;
          } else {
            b.state = 'stun';
            b.t = b.heavy ? 1.1 : 0.6;
          }
        }
        return { angle: b.dir, speed: 0 };
      }
      case 'stun':
        if (b.t <= 0) {
          b.state = 'walk';
          b.t = (b.phase >= 3 ? 0.8 : 1.4) * rage;
        }
        return { angle: toward, speed: 0 };
    }
    return { angle: toward, speed: 0 };
  }

  // 돌진 한 구간이 끝났다: 강화 돌진은 충격파, 3단계는 파편탄.
  private dashEnd(f: Foe, b: Brain, game: Game, dmg: number): void {
    if (b.heavy) {
      this.hazards.push({ kind: 'ring', x: f.x, y: f.y, r: f.r, max: 280, speed: 220, dmg: 14 * dmg, hit: false });
      game.blasts.push({ x: f.x, y: f.y, radius: 70, life: 0.35, color: 'rgb(255, 160, 80)' });
    }
    if (b.phase >= 3) {
      const n = b.heavy ? DEBRIS_HEAVY : DEBRIS_LIGHT;
      const off = this.rng() * Math.PI * 2;
      for (let i = 0; i < n; i++) game.shootAtPlayer(f.x, f.y, off + (i / n) * Math.PI * 2 + this.rng() * 0.15, 210, 8 * dmg, 5);
    }
  }

  // 지금 방향으로 돌진할 거리(벽 앞에서 멈춘다).
  dashLen(f: Foe, b: Brain, game: Game): number {
    return this.reach(f.x, f.y, b.dir, b.state === 'charge' ? HEAVY_LEN : DASH_LEN, f.r, game);
  }

  private reach(x: number, y: number, dir: number, len: number, r: number, game: Game): number {
    const m = r + WALL_GAP;
    return Math.max(0, Math.min(len, rayToWall(x - m, y - m, dir, game.worldW - m * 2, game.worldH - m * 2)));
  }

  // 포격 요새: 예측 포격 5발, 2단계 회전 레이저 두 줄 + 사수, 3단계 레이저가 끊기지 않고 돌며 멈췄다가 방향을 바꾼다 + 포격 6발.
  private fortress(f: Foe, b: Brain, dt: number, game: Game, summon: Summon, dmg: number, toward: number): void {
    b.cd -= dt;
    b.cd2 -= dt;
    b.cd3 -= dt;
    if (b.cd <= 0) {
      const p = game.player;
      const lp = this.lastPlayer;
      const n = b.phase >= 3 ? 6 : 5;
      // 포격 중심끼리는 최소 반지름(ART_R)만큼 떨어진다. 예측 위치가 너무 가까우면 빼고 주변에서 다시 뽑는다.
      const spots: [number, number][] = [[p.x, p.y]];
      const free = (x: number, y: number) => spots.every(([sx, sy]) => Math.hypot(x - sx, y - sy) >= ART_R);
      const px = p.x + lp.vx * 1.1;
      const py = p.y + lp.vy * 1.1;
      if (free(px, py)) spots.push([px, py]);
      for (let tries = 0; spots.length < n && tries < 200; tries++) {
        const a = this.rng() * Math.PI * 2;
        const d = 60 + this.rng() * (140 + tries);
        const x = p.x + Math.cos(a) * d;
        const y = p.y + Math.sin(a) * d;
        if (free(x, y)) spots.push([x, y]);
      }
      for (const [x, y] of spots) this.hazards.push({ kind: 'zone', x, y, r: ART_R, warn: 1.1, full: 1.1, dmg: 16 * dmg });
      b.cd = b.phase === 2 ? 3.2 : 2.2;
    }
    const hasBeam = this.hazards.some((h) => h.kind === 'beam' && h.owner === f.id);
    if (b.phase >= 2 && !hasBeam && (b.cd2 <= 0 || b.phase >= 3)) {
      const forever = b.phase >= 3;
      const spin = (this.rng() < 0.5 ? -1 : 1) * (forever ? 0.75 : 0.6);
      for (let i = 0; i < 2; i++) {
        this.hazards.push({
          kind: 'beam',
          owner: f.id,
          angle: toward + i * Math.PI,
          spin,
          len: 1000,
          warn: 1,
          life: forever ? Infinity : 3.5,
          dmg: 12 * dmg,
          turn: forever ? { t: BEAM_TURN, paused: false } : undefined,
        });
      }
      b.cd2 = 7;
    }
    if (b.phase >= 2 && b.cd3 <= 0) {
      for (let i = 0; i < 2; i++) {
        const a = toward + Math.PI + (i ? 0.8 : -0.8);
        summon('shooter', f.x + Math.cos(a) * 70, f.y + Math.sin(a) * 70);
      }
      b.cd3 = 9;
    }
  }

  // 분열체. 첫 분열: 탄막형(0)·돌진형(1). 마지막 분열은 더 강하다:
  // 탄막형에서 나선 탄막(2)·조준 산탄(3), 돌진형에서 연속 돌진(4)·도약 내려찍기(5).
  private clone(f: Foe, b: Brain, dt: number, game: Game, dmg: number, toward: number, dist: number, rage: number): { angle: number; speed: number } {
    const sp = BOSSES.clone.speed * game.speedFactor(f);
    // 거리를 두고 맴돈다.
    const keep = (lo: number, hi: number) => (dist < lo ? toward + Math.PI : dist > hi ? toward : toward + Math.PI / 2);
    b.cd -= dt;
    b.t -= dt;
    switch (b.role) {
      case 0:
        if (b.cd <= 0) {
          for (let i = 0; i < 10; i++) game.shootAtPlayer(f.x, f.y, toward + (i / 10) * Math.PI * 2, 150, 8 * dmg, 6);
          b.cd = 1.6 * rage;
        }
        return { angle: keep(200, 300), speed: sp };
      case 2:
        // 나선 2줄을 쉬지 않고 뿌리고, 4초마다 원형 8발.
        if (b.cd <= 0) {
          for (let i = 0; i < 2; i++) game.shootAtPlayer(f.x, f.y, b.spin + (i / 2) * Math.PI * 2, 150, 8 * dmg, 6);
          b.spin += 0.45;
          b.cd = 0.24 * rage;
        }
        b.cd2 -= dt;
        if (b.cd2 <= 0) {
          for (let i = 0; i < 8; i++) game.shootAtPlayer(f.x, f.y, toward + (i / 8) * Math.PI * 2, 130, 8 * dmg, 6);
          b.cd2 = 4 * rage;
        }
        return { angle: keep(220, 320), speed: sp * 0.8 };
      case 3:
        // 플레이어를 노린 3발 부채꼴을 2번 빠르게.
        if (b.cd <= 0 && b.count === 0) {
          b.count = 2;
          b.cd2 = 0;
          b.cd = 2 * rage;
        }
        if (b.count > 0) {
          b.cd2 -= dt;
          if (b.cd2 <= 0) {
            for (let i = -1; i <= 1; i++) game.shootAtPlayer(f.x, f.y, toward + i * 0.2, 200, 8 * dmg, 5);
            b.count--;
            b.cd2 = 0.2;
          }
        }
        return { angle: keep(180, 280), speed: sp * 1.1 };
      case 1:
      case 4:
        return this.cloneDash(f, b, game, toward, rage, b.role === 4 ? QUICK_COUNT : 1);
      case 5:
        return this.cloneLeap(f, b, game, dmg, rage);
    }
    return { angle: toward, speed: sp };
  }

  // 돌진형(1): 예고선 → 짧은 돌진. 연속 돌진(4): 더 빠른 돌진을 짧은 예고로 3번 이어서(파쇄 전차 2단계와 같은 흐름).
  private cloneDash(f: Foe, b: Brain, game: Game, toward: number, rage: number, count: number, wind = 1): { angle: number; speed: number } {
    const strong = count > 1;
    const speed = (strong ? 640 : 540) * game.speedFactor(f);
    const time = strong ? 0.34 : 0.45;
    if (b.state === 'wind') {
      if (b.t <= 0) {
        b.state = 'dash';
        b.t = time;
      }
      return { angle: b.dir, speed: 0 };
    }
    if (b.state === 'dash') {
      if (b.t <= 0) {
        b.count++;
        if (b.count < count) {
          b.state = 'wind';
          b.t = QUICK_REWIND * wind;
          b.dir = toward;
        } else {
          b.state = 'walk';
          b.count = 0;
          b.cd = (strong ? 1.6 : 1.8) * rage;
        }
      }
      return { angle: b.dir, speed };
    }
    if (b.cd <= 0) {
      b.state = 'wind';
      b.t = (strong ? QUICK_WIND : 0.6) * wind;
      b.dir = toward;
      b.len = speed * time;
      return { angle: toward, speed: 0 };
    }
    return { angle: toward, speed: BOSSES.clone.speed * game.speedFactor(f) };
  }

  // 도약 내려찍기(5): 플레이어 자리에 넓은 원을 예고하고 뛰어올라 그 자리에 내려찍는다(원형 10발).
  private cloneLeap(f: Foe, b: Brain, game: Game, dmg: number, rage: number, r = LEAP_R, shots = 10, warn = 0.9): { angle: number; speed: number } {
    const p = game.player;
    if (b.state === 'leap') {
      const q = b.path[0];
      if (b.t <= 0 || !q) {
        if (q) {
          f.x = q.x;
          f.y = q.y;
        }
        for (let i = 0; i < shots; i++) game.shootAtPlayer(f.x, f.y, (i / shots) * Math.PI * 2 + this.rng() * 0.3, 170, 8 * dmg, 6);
        b.state = 'rest';
        b.t = 0.7;
        b.cd = 2 * rage;
        b.path = [];
        return { angle: 0, speed: 0 };
      }
      const d = Math.hypot(q.x - f.x, q.y - f.y);
      return { angle: Math.atan2(q.y - f.y, q.x - f.x), speed: d / Math.max(b.t, 1 / 60) };
    }
    if (b.state === 'rest') {
      if (b.t <= 0) b.state = 'walk';
      return { angle: 0, speed: 0 };
    }
    if (b.cd <= 0) {
      const x = Math.min(Math.max(p.x, f.r), game.worldW - f.r);
      const y = Math.min(Math.max(p.y, f.r), game.worldH - f.r);
      b.path = [{ x, y }];
      b.state = 'leap';
      b.t = warn;
      b.len = warn;
      this.hazards.push({ kind: 'zone', x, y, r, warn, full: warn, dmg: 14 * dmg });
    }
    return { angle: Math.atan2(p.y - f.y, p.x - f.x), speed: BOSSES.clone.speed * game.speedFactor(f) * 0.9 };
  }

  // 심해 포식자. 상태: rest(딜타임) → leap(점프해 들어감) → hidden(그림자, 잠깐 멈춤) → chase(그림자가 쫓아옴) → rise(닿은 자리 예고 원 → 튀어나옴)
  // → 2단계부터 pop(잠깐 물 위) → leap … 3번 → burst(원형 탄) → rest. 3단계는 rest 뒤 번갈아 가운데로 leap → vortex → big.
  private diver(f: Foe, b: Brain, dt: number, game: Game, dmg: number, toward: number): { angle: number; speed: number } {
    const p = game.player;
    const m = f.r + 30;
    const clampX = (x: number) => Math.min(Math.max(x, m), game.worldW - m);
    const clampY = (y: number) => Math.min(Math.max(y, m), game.worldH - m);
    const splash = (n: number, speed: number, d: number) => {
      const off = this.rng() * Math.PI * 2;
      for (let i = 0; i < n; i++) game.shootAtPlayer(f.x, f.y, off + (i / n) * Math.PI * 2, speed, d * dmg, 6, WATER);
    };
    const puddle = (x: number, y: number, r = DIVE.puddleR) => {
      if (b.phase >= 2) this.hazards.push({ kind: 'puddle', x, y, r, life: DIVE.puddleLife, slow: DIVE.puddleSlow });
    };
    // 점프해서 물에 들어간다: 착지 자리를 예고하고 그리로 날아간다.
    const leap = (x: number, y: number) => {
      f.submerged = false;
      b.dir = Math.atan2(y - f.y, x - f.x);
      b.path = [{ x, y }];
      b.state = 'leap';
      b.t = DIVE.leapWarn;
      b.len = DIVE.leapWarn;
      this.hazards.push({ kind: 'zone', x, y, r: DIVE.leapR, warn: DIVE.leapWarn, full: DIVE.leapWarn, dmg: DIVE.leapDmg * dmg });
    };
    // 플레이어가 있는 자리까지 점프.
    const leapForward = () => leap(clampX(p.x), clampY(p.y));
    const still = { angle: 0, speed: 0 };
    b.t -= dt;
    switch (b.state) {
      case 'walk':
      case 'rest': {
        // 딜타임: 물 위에서 천천히 다가오며 가끔 탄 하나.
        b.cd -= dt;
        if (b.cd <= 0) {
          game.shootAtPlayer(f.x, f.y, toward, 170, DIVE.restDmg * dmg, 6, WATER);
          b.cd = DIVE.restShot;
        }
        if (b.t > 0) return { angle: toward, speed: BOSSES.diver.speed * game.speedFactor(f) };
        if (b.phase >= 3 && b.quick === 0) {
          // 소용돌이: 맵 가운데로 점프해 들어간다.
          b.quick = 1;
          leap(game.worldW / 2, game.worldH / 2);
        } else {
          b.quick = 0;
          b.count = b.phase >= 2 ? DIVE.leaps2 : 1;
          leapForward();
        }
        return still;
      }
      case 'leap': {
        const q = b.path[0];
        if (b.t > 0 && q) {
          const d = Math.hypot(q.x - f.x, q.y - f.y);
          return { angle: Math.atan2(q.y - f.y, q.x - f.x), speed: d / Math.max(b.t, 1 / 60) };
        }
        if (q) {
          f.x = q.x;
          f.y = q.y;
        }
        // 착지: 물 흩뿌림, 들어간 자리에 웅덩이(2단계부터), 그대로 물에 들어가 사라진다.
        splash(DIVE.splash, DIVE.splashSpeed, DIVE.splashDmg);
        puddle(f.x, f.y);
        b.path = [];
        f.submerged = true;
        game.blasts.push({ x: f.x, y: f.y, radius: f.r + 16, life: 0.3, color: 'rgb(110, 190, 255)' });
        if (b.quick === 1) {
          b.state = 'vortex';
          b.t = DIVE.vortexTime;
          b.cd = 0;
          this.hazards.push({ kind: 'vortex', x: f.x, y: f.y, r: DIVE.vortexR, life: DIVE.vortexTime, pull: DIVE.vortexPull, dmg: 10 * dmg });
          return still;
        }
        b.state = 'hidden';
        b.t = b.phase >= 2 ? DIVE.hideFast : DIVE.hide;
        return still;
      }
      case 'hidden':
        // 물에 들어간 자리에서 잠깐 멈춰 있다가(검은 그림자) 쫓기 시작한다.
        if (b.t > 0) return still;
        b.state = 'chase';
        b.t = DIVE.chaseMax;
        return still;
      case 'chase': {
        // 검은 그림자가 플레이어보다 빠르게 다가오다, 그림자 중심이 플레이어에 닿으면 튀어오른다(사용자 요청).
        // 너무 오래 못 닿으면 그 자리에서 튀어오른다.
        const d = Math.hypot(p.x - f.x, p.y - f.y);
        if (d > PLAYER_RADIUS && b.t > 0) return { angle: toward, speed: Math.min(DIVE.shadowSpeed * game.speedFactor(f), d / dt) };
        if (d <= PLAYER_RADIUS + DIVE.shadowSpeed * dt) {
          f.x = clampX(p.x);
          f.y = clampY(p.y);
        }
        // 닿으면 그 자리에 멈추고 예고 원을 띄운 뒤 튀어나온다(사용자 요청: 피할 수 있게).
        this.hazards.push({ kind: 'zone', x: f.x, y: f.y, r: DIVE.riseR, warn: DIVE.popWarn, full: DIVE.popWarn, dmg: DIVE.riseDmg * dmg });
        b.state = 'rise';
        b.t = DIVE.popWarn;
        return still;
      }
      case 'rise':
        if (b.t > 0) return still;
        // 튀어나온다. 나온 자리에 웅덩이(2단계부터).
        f.submerged = false;
        puddle(f.x, f.y);
        b.count--;
        if (b.count > 0) {
          splash(DIVE.splash, DIVE.splashSpeed, DIVE.splashDmg);
          b.state = 'pop';
          b.t = DIVE.pop;
          return still;
        }
        splash(DIVE.burst, DIVE.burstSpeed, DIVE.burstDmg);
        b.state = 'burst';
        b.t = 0.45;
        return still;
      case 'pop':
        if (b.t <= 0) leapForward();
        return still;
      case 'burst':
        if (b.t > 0) return still;
        if (b.phase >= 2) {
          // 포격 5발: 한 발마다 부풀었다가(shellSwell) 쏜다.
          b.state = 'shell';
          b.cd3 = DIVE.shells;
          b.cd = DIVE.shellSwell;
          return still;
        }
        b.state = 'rest';
        b.t = DIVE.rest;
        b.cd = 0.6;
        return still;
      case 'shell': {
        b.cd -= dt;
        if (b.cd > 0) return still;
        // 플레이어가 움직이던 쪽을 조금 앞질러 노린다.
        const lp = this.lastPlayer;
        const x = clampX(p.x + lp.vx * DIVE.shellFlight * 0.6);
        const y = clampY(p.y + lp.vy * DIVE.shellFlight * 0.6);
        this.hazards.push({ kind: 'shell', sx: f.x, sy: f.y, x, y, r: DIVE.shellR, t: DIVE.shellFlight, full: DIVE.shellFlight, dmg: DIVE.shellDmg * dmg });
        b.shot = game.time;
        b.cd3--;
        if (b.cd3 > 0) {
          b.cd = DIVE.shellGap;
          return still;
        }
        b.state = 'rest';
        b.t = DIVE.rest;
        b.cd = 0.8;
        return still;
      }
      case 'vortex':
        // 물속에서 회전 탄막 4줄.
        b.spin += DIVE.vortexSpin * dt;
        b.cd -= dt;
        if (b.cd <= 0) {
          for (let i = 0; i < DIVE.vortexArms; i++) game.shootAtPlayer(f.x, f.y, b.spin + (i / DIVE.vortexArms) * Math.PI * 2, 140, DIVE.vortexDmg * dmg, 6, WATER);
          b.cd = DIVE.vortexShot;
        }
        if (b.t > 0) return still;
        b.state = 'big';
        b.t = DIVE.bigWarn;
        this.hazards.push({ kind: 'zone', x: f.x, y: f.y, r: DIVE.bigR, warn: DIVE.bigWarn, full: DIVE.bigWarn, dmg: DIVE.bigDmg * dmg });
        return still;
      case 'big':
        if (b.t > 0) return still;
        // 가운데서 크게 튀어나와 퍼지는 물결과 큰 웅덩이.
        f.submerged = false;
        this.hazards.push({ kind: 'ring', x: f.x, y: f.y, r: f.r, max: DIVE.waveMax, speed: DIVE.waveSpeed, dmg: DIVE.waveDmg * dmg, hit: false });
        splash(16, DIVE.splashSpeed, DIVE.splashDmg);
        puddle(f.x, f.y, DIVE.puddleR * 1.6);
        b.state = 'rest';
        b.t = DIVE.rest + 0.6;
        b.cd = 0.8;
        return still;
    }
    return still;
  }

  // 창날 군주. 패턴: 1단계 던지기만, 2단계 던지기·던지기·하늘 휩쓸기, 3단계 원형 투척·던지기·하늘 휩쓸기·던지기.
  // 박힌 창이 LANCE.recallAt개 이상이면 다음 패턴 대신 회수.
  private lancer(f: Foe, b: Brain, dt: number, game: Game, dmg: number, toward: number, dist: number): { angle: number; speed: number } {
    const still = { angle: 0, speed: 0 };
    const p = game.player;
    const mine = () => this.hazards.filter((h): h is Extract<Hazard, { kind: 'spear' }> => h.kind === 'spear' && h.owner === f.id);
    // 창 하나를 던진다(바닥에 박힐 때까지 dist만큼 날아간다).
    const spear = (angle: number, dist: number, group = 0) =>
      this.hazards.push({ kind: 'spear', owner: f.id, x: f.x, y: f.y, angle, left: dist, state: 'fly', tx: 0, ty: 0, wait: 0, group, dmg: LANCE.dmg * dmg, hit: false });
    // 회수: 고른 창들이 경고 뒤 지금 보스 자리로 돌아온다.
    const recall = (pick: (h: Extract<Hazard, { kind: 'spear' }>) => boolean) => {
      for (const h of mine()) {
        if (h.state !== 'stuck' || !pick(h)) continue;
        h.state = 'warn';
        h.wait = LANCE.recallWarn;
        h.tx = f.x;
        h.ty = f.y;
        h.dmg = LANCE.recallDmg * dmg;
        h.hit = false;
      }
      b.state = 'recall';
    };
    if (b.seen !== b.phase) {
      // 단계가 바뀌면 그 단계의 패턴을 처음부터(3단계는 원형 투척부터).
      b.seen = b.phase;
      b.cycle = 0;
    }
    b.t -= dt;
    b.cd -= dt;
    switch (b.state) {
      case 'walk': {
        if (b.t > 0) return dist > LANCE.near ? { angle: toward, speed: BOSSES.lancer.speed * game.speedFactor(f) } : still;
        if (mine().filter((h) => h.state === 'stuck').length >= LANCE.recallAt) {
          recall(() => true);
          return still;
        }
        const c = b.cycle ?? 0;
        b.cycle = c + 1;
        const plan = b.phase === 1 ? 'throw' : b.phase === 2 ? (['throw', 'throw', 'sky'] as const)[c % 3] : (['ring', 'throw', 'sky', 'throw'] as const)[c % 4];
        if (plan === 'throw') {
          b.state = 'throw';
          b.count = LANCE.throwsMin + Math.floor(this.rng() * (LANCE.throwsMax - LANCE.throwsMin + 1));
          b.cd = LANCE.wind;
        } else if (plan === 'sky') {
          b.state = 'rise';
          b.t = LANCE.rise;
          f.submerged = true;
        } else {
          // 원형 투척: 잠시 무적(맞힐 수 없다).
          b.state = 'ring';
          f.submerged = true;
          b.count = LANCE.ringTurns.length;
          b.cd = LANCE.ringWind;
        }
        return still;
      }
      case 'throw': {
        if (b.cd > 0) return still;
        if (!b.aimed) {
          // 예고: 플레이어 쪽으로 정한 방향을 붉은 점선으로 보여 주고, 끝나면 그 방향 그대로 던진다.
          const n = b.phase >= 2 ? LANCE.count2 : LANCE.count1;
          b.aimed = [];
          for (let i = 0; i < n; i++) {
            const a = toward + (i - (n - 1) / 2) * LANCE.spread;
            b.aimed.push(a);
            this.hazards.push({ kind: 'aim', owner: f.id, x: f.x, y: f.y, angle: a, len: reach(f.x, f.y, a, LANCE.dist, game), life: LANCE.aimWarn });
          }
          b.cd = LANCE.aimWarn;
          return still;
        }
        for (const a of b.aimed) spear(a, LANCE.dist);
        b.aimed = undefined;
        b.count--;
        if (b.count > 0) {
          b.cd = LANCE.gap;
          return still;
        }
        b.state = 'walk';
        b.t = LANCE.walk;
        return still;
      }
      case 'recall': {
        // 앞 묶음의 경고가 끝나 돌아오기 시작하면 잠깐(recallGap) 뒤 다음 묶음(원형 투척의 다음 18개) 경고.
        // 남은 묶음이 없으면 다 돌아온 뒤 걷기.
        if (mine().some((h) => h.state === 'warn')) {
          b.cd = LANCE.recallGap;
          return still;
        }
        if (b.groups?.length) {
          if (b.cd > 0) return still;
          const next = b.groups.shift();
          recall((h) => h.group === next);
          return still;
        }
        if (mine().some((h) => h.state === 'back')) return still;
        b.state = 'walk';
        b.t = LANCE.walk;
        return still;
      }
      case 'ring': {
        if (b.cd > 0) return still;
        // 20도 간격 18개, 묶음마다 앞 공격의 빈틈 가운데로 돌려서. 먼저 날아갈 길을 예고하고 그대로 던진다.
        const group = LANCE.ringTurns.length + 1 - b.count;
        if (!b.aimed) {
          if (group === 1) b.ringBase = toward;
          const off = LANCE.ringTurns[group - 1];
          const n = Math.round((Math.PI * 2) / LANCE.ringStep);
          b.aimed = [];
          for (let i = 0; i < n; i++) {
            const a = (b.ringBase ?? toward) + off + i * LANCE.ringStep;
            b.aimed.push(a);
            this.hazards.push({ kind: 'aim', owner: f.id, x: f.x, y: f.y, angle: a, len: reach(f.x, f.y, a, LANCE.ringDist, game), life: LANCE.ringAim });
          }
          b.cd = LANCE.ringAim;
          return still;
        }
        for (const a of b.aimed) spear(a, LANCE.ringDist, group);
        b.aimed = undefined;
        b.count--;
        if (b.count > 0) {
          b.cd = LANCE.ringGap;
          return still;
        }
        // 다 던지면 무적이 풀리고, 창이 박히기를 기다렸다가 던진 순서대로 18개씩 회수.
        b.state = 'ringwait';
        return still;
      }
      case 'ringwait':
        if (mine().some((h) => h.state === 'fly')) return still;
        f.submerged = false;
        b.groups = LANCE.ringTurns.slice(1).map((_, i) => i + 2);
        recall((h) => h.group === 1);
        return still;
      case 'rise': {
        if (b.t > 0) return still;
        // 경고선: 맵 끝에서 끝까지. 첫 선만 플레이어를 지나고, 나머지는 방향을 고루 나눠
        // 맵 곳곳(가장자리 쪽도)을 지나 못 가는 구역을 맵 전체에 만든다.
        const m = f.r;
        const lines: NonNullable<Brain['lines']> = [];
        const base = this.rng() * Math.PI;
        for (let i = 0; i < LANCE.lines; i++) {
          const a = base + (i * Math.PI) / LANCE.lines + (this.rng() - 0.5) * LANCE.lineJitter;
          const edge = LANCE.lineEdge;
          const cx = i === 0 ? p.x : game.worldW * (edge + (1 - 2 * edge) * this.rng());
          const cy = i === 0 ? p.y : game.worldH * (edge + (1 - 2 * edge) * this.rng());
          const seg = clipLine(cx, cy, a, m, m, game.worldW - m, game.worldH - m);
          if (seg) lines.push(seg);
        }
        b.lines = lines;
        b.line = 0;
        lines.forEach((l, id) => this.hazards.push({ kind: 'skyline', owner: f.id, id, ...l, half: LANCE.lineHalf }));
        b.state = 'lines';
        b.t = LANCE.lineWarn;
        return still;
      }
      case 'lines':
      case 'skygap': {
        if (b.t > 0) return still;
        const l = b.lines?.[b.line ?? 0];
        if (!l) {
          b.state = 'land';
          b.t = LANCE.land;
          return still;
        }
        // 가까운 끝에서 시작한다.
        if (Math.hypot(l.bx - f.x, l.by - f.y) < Math.hypot(l.ax - f.x, l.ay - f.y)) [l.ax, l.ay, l.bx, l.by] = [l.bx, l.by, l.ax, l.ay];
        f.x = l.ax;
        f.y = l.ay;
        b.swept = false;
        b.len = Math.hypot(l.bx - l.ax, l.by - l.ay);
        b.state = 'sweep';
        this.hazards.push({ kind: 'slash', owner: f.id, ax: l.ax, ay: l.ay, bx: l.ax, by: l.ay, half: LANCE.lineHalf, life: LANCE.slashLife });
        return still;
      }
      case 'sweep': {
        const l = b.lines![b.line!];
        const x0 = f.x;
        const y0 = f.y;
        const d = Math.hypot(l.bx - f.x, l.by - f.y);
        const step = Math.min(d, (b.len / LANCE.sweepTime) * dt);
        if (d > 0) {
          f.x += ((l.bx - f.x) / d) * step;
          f.y += ((l.by - f.y) / d) * step;
        }
        b.dir = Math.atan2(l.by - l.ay, l.bx - l.ax);
        const trail = this.hazards.find((h): h is Extract<Hazard, { kind: 'slash' }> => h.kind === 'slash' && h.owner === f.id && h.ax === l.ax && h.ay === l.ay);
        if (trail) {
          trail.bx = f.x;
          trail.by = f.y;
          trail.life = LANCE.slashLife;
        }
        if (!b.swept && segDist(p.x, p.y, x0, y0, f.x, f.y) <= LANCE.lineHalf + PLAYER_RADIUS) {
          b.swept = true;
          game.hurtPlayer(LANCE.sweepDmg * dmg);
        }
        if (step < d) return still;
        // 이 선은 끝. 경고선을 지우고 다음 선으로.
        this.hazards = this.hazards.filter((h) => !(h.kind === 'skyline' && h.owner === f.id && h.id === b.line));
        b.line = (b.line ?? 0) + 1;
        b.state = 'skygap';
        b.t = LANCE.sweepGap;
        return still;
      }
      case 'land':
        if (b.t > 0) return still;
        f.submerged = false;
        this.hazards = this.hazards.filter((h) => !(h.kind === 'skyline' && h.owner === f.id));
        game.blasts.push({ x: f.x, y: f.y, radius: f.r + 20, life: 0.3, color: 'rgb(242, 210, 122)' });
        b.state = 'walk';
        b.t = LANCE.walk;
        return still;
    }
    b.state = 'walk';
    b.t = LANCE.walk;
    return still;
  }

  // 폭주한 마지막 분열체: 연속 돌진 3번과 도약 내려찍기 1번을 쉬지 않고 번갈아 하면서, 산탄과 흩뿌림(나선)을 계속 번갈아 쏜다.
  // 원래 자기 능력만 폭주로 강해진다(나선 3줄·산탄 5발 3연사·돌진 4번·넓고 빠른 도약).
  private frenzy(
    f: Foe,
    b: Brain,
    z: NonNullable<Brain['fz']>,
    dt: number,
    game: Game,
    dmg: number,
    toward: number,
  ): { angle: number; speed: number } {
    const own = b.role;
    b.cd -= dt;
    b.t -= dt;
    // 이동 공격
    let move: { angle: number; speed: number };
    const inLeap = b.state === 'leap' || b.state === 'rest';
    const inDash = b.state === 'wind' || b.state === 'dash';
    const was = b.state;
    if (inDash || (!inLeap && z.next === 'dash')) {
      move = this.cloneDash(f, b, game, toward, own === 4 ? 0.6 : 1, own === 4 ? QUICK_COUNT + 1 : QUICK_COUNT, own === 4 ? 0.8 : 1);
      if (was === 'dash' && b.state === 'walk') {
        // 돌진이 끝나면 바로 도약 예고.
        z.next = 'leap';
        b.cd = 0;
      }
    } else {
      const strong = own === 5;
      move = this.cloneLeap(f, b, game, dmg, strong ? 0.6 : 1, strong ? LEAP_R * 1.3 : LEAP_R, strong ? 14 : 10, strong ? 0.75 : 0.9);
      if (was === 'leap' && b.state === 'rest') {
        // 내려찍으면 쉬지 않고 바로 돌진 예고.
        z.next = 'dash';
        b.state = 'walk';
        b.cd = 0;
      }
    }
    // 탄막: 산탄과 흩뿌림을 번갈아
    z.t -= dt;
    if (z.t <= 0) {
      z.mode ^= 1;
      z.t = FRENZY_SWAP;
      z.cd = 0.3;
      z.burst = 0;
    }
    z.cd -= dt;
    if (z.mode === 0) {
      const strong = own === 3;
      if (z.cd <= 0 && z.burst === 0) {
        z.burst = strong ? 3 : 2;
        z.burstCd = 0;
        z.cd = strong ? 1.2 : 2;
      }
      if (z.burst > 0) {
        z.burstCd -= dt;
        if (z.burstCd <= 0) {
          const k = strong ? 2 : 1;
          for (let i = -k; i <= k; i++) game.shootAtPlayer(f.x, f.y, toward + i * 0.18, 200, 8 * dmg, 5);
          z.burst--;
          z.burstCd = 0.18;
        }
      }
    } else if (z.cd <= 0) {
      const strong = own === 2;
      const arms = strong ? 3 : 2;
      for (let i = 0; i < arms; i++) game.shootAtPlayer(f.x, f.y, b.spin + (i / arms) * Math.PI * 2, 150, 8 * dmg, 6);
      b.spin += 0.45;
      z.cd = strong ? 0.16 : 0.24;
    }
    return move;
  }

  // ---------- 바닥 위험 ----------

  private updateHazards(dt: number, game: Game): void {
    const p = game.player;
    const out: Hazard[] = [];
    for (const h of this.hazards) {
      switch (h.kind) {
        case 'zone':
          h.warn -= dt;
          if (h.warn <= 0) {
            game.blasts.push({ x: h.x, y: h.y, radius: h.r, life: 0.3, color: 'rgb(255, 90, 90)' });
            if (Math.hypot(p.x - h.x, p.y - h.y) <= h.r + PLAYER_RADIUS * 0.5) game.hurtPlayer(h.dmg);
            continue;
          }
          break;
        case 'ring':
          h.r += h.speed * dt;
          if (!h.hit && Math.abs(Math.hypot(p.x - h.x, p.y - h.y) - h.r) <= 10 + PLAYER_RADIUS) {
            h.hit = true;
            game.hurtPlayer(h.dmg);
          }
          if (h.r >= h.max) continue;
          break;
        case 'fire':
          h.life -= dt;
          if (Math.hypot(p.x - h.x, p.y - h.y) <= h.r + PLAYER_RADIUS * 0.6) game.hurtPlayer(h.dmg);
          if (h.life <= 0) continue;
          break;
        case 'shell':
          h.t -= dt;
          if (h.t <= 0) {
            game.blasts.push({ x: h.x, y: h.y, radius: h.r, life: 0.3, color: 'rgb(110, 190, 255)' });
            if (Math.hypot(p.x - h.x, p.y - h.y) <= h.r + PLAYER_RADIUS * 0.5) game.hurtPlayer(h.dmg);
            out.push({ kind: 'puddle', x: h.x, y: h.y, r: DIVE.puddleR, life: DIVE.puddleLife, slow: DIVE.puddleSlow });
            continue;
          }
          break;
        case 'spear': {
          if (h.state === 'fly') {
            const step = Math.min(h.left, LANCE.speed * dt);
            const x0 = h.x;
            const y0 = h.y;
            h.x = Math.min(Math.max(h.x + Math.cos(h.angle) * step, 4), game.worldW - 4);
            h.y = Math.min(Math.max(h.y + Math.sin(h.angle) * step, 4), game.worldH - 4);
            h.left -= step;
            const wall = Math.hypot(h.x - x0, h.y - y0) < step - 0.01;
            if (!h.hit && segDist(p.x, p.y, x0, y0, h.x, h.y) <= LANCE.hitR + PLAYER_RADIUS) {
              h.hit = true;
              game.hurtPlayer(h.dmg);
            }
            if (h.left <= 0 || wall) h.state = 'stuck';
          } else if (h.state === 'warn') {
            h.wait -= dt;
            if (h.wait <= 0) h.state = 'back';
          } else if (h.state === 'back') {
            const dx = h.tx - h.x;
            const dy = h.ty - h.y;
            const d = Math.hypot(dx, dy);
            const step = Math.min(d, LANCE.recallSpeed * dt);
            const x0 = h.x;
            const y0 = h.y;
            if (d > 0) {
              h.x += (dx / d) * step;
              h.y += (dy / d) * step;
              h.angle = Math.atan2(-dy, -dx);
            }
            if (!h.hit && segDist(p.x, p.y, x0, y0, h.x, h.y) <= LANCE.hitR + PLAYER_RADIUS) {
              h.hit = true;
              game.hurtPlayer(h.dmg);
            }
            if (step >= d) continue;
          }
          break;
        }
        case 'skyline':
          break;
        case 'slash':
        case 'aim':
          h.life -= dt;
          if (h.life <= 0) continue;
          break;
        case 'puddle':
          h.life -= dt;
          if (Math.hypot(p.x - h.x, p.y - h.y) <= h.r + PLAYER_RADIUS * 0.5) game.slowPlayer(h.slow);
          if (h.life <= 0) continue;
          break;
        case 'vortex': {
          // 가운데로 끌어당긴다(플레이어 이동 속도보다 느려서 걸어 나갈 수 있다). 한가운데는 아프다.
          h.life -= dt;
          const dx = h.x - p.x;
          const dy = h.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d < h.r && d > 1) {
            const step = Math.min(d, h.pull * dt);
            p.x += (dx / d) * step;
            p.y += (dy / d) * step;
          }
          if (d <= 40 + PLAYER_RADIUS) game.hurtPlayer(h.dmg);
          if (h.life <= 0) continue;
          break;
        }
        case 'beam': {
          const o = game.foes.find((f) => f.id === h.owner && !f.dead);
          if (!o) continue;
          if (h.warn > 0) {
            h.warn -= dt;
            break;
          }
          h.life -= dt;
          if (h.turn) {
            // 돌다가 잠깐 멈추고, 다시 돌 때는 반대 방향으로.
            h.turn.t -= dt;
            if (h.turn.t <= 0) {
              if (h.turn.paused) h.spin = -h.spin;
              h.turn.paused = !h.turn.paused;
              h.turn.t = h.turn.paused ? BEAM_PAUSE : BEAM_TURN;
            }
          }
          if (!h.turn?.paused) h.angle += h.spin * dt;
          if (beamDist(o.x, o.y, h.angle, h.len, p.x, p.y) <= 9 + PLAYER_RADIUS) game.hurtPlayer(h.dmg);
          if (h.life <= 0) continue;
          break;
        }
      }
      out.push(h);
    }
    this.hazards = out;
  }

  // 바닥 위험과 예고(적보다 아래에 그린다).
  drawBack(g: CanvasRenderingContext2D, game: Game): void {
    const blink = 0.5 + 0.5 * Math.sin(game.time * 20);
    for (const h of this.hazards) {
      switch (h.kind) {
        case 'zone': {
          const k = 1 - h.warn / h.full;
          g.fillStyle = `rgba(255, 60, 60, ${0.1 + 0.15 * k})`;
          g.strokeStyle = `rgba(255, 90, 90, ${0.5 + 0.4 * blink})`;
          g.lineWidth = 2;
          g.beginPath();
          g.arc(h.x, h.y, h.r, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.fillStyle = 'rgba(255, 90, 90, 0.35)';
          g.beginPath();
          g.arc(h.x, h.y, h.r * Math.max(0, Math.min(1, k)), 0, Math.PI * 2);
          g.fill();
          break;
        }
        case 'ring':
          g.strokeStyle = `rgba(255, 170, 90, ${0.9 * (1 - h.r / h.max) + 0.1})`;
          g.lineWidth = 8;
          g.beginPath();
          g.arc(h.x, h.y, h.r, 0, Math.PI * 2);
          g.stroke();
          break;
        case 'fire':
          g.fillStyle = `rgba(255, 100, 40, ${0.25 + 0.2 * Math.min(1, h.life) + 0.1 * blink})`;
          g.beginPath();
          g.arc(h.x, h.y, h.r, 0, Math.PI * 2);
          g.fill();
          break;
        case 'shell': {
          // 떨어질 자리 예고 원(포격 요새처럼 안쪽이 차오름)과, 보스에서 날아가는 포탄(포물선).
          const k = 1 - h.t / h.full;
          g.fillStyle = `rgba(80, 160, 255, ${0.08 + 0.12 * k})`;
          g.strokeStyle = `rgba(140, 200, 255, ${0.5 + 0.4 * blink})`;
          g.lineWidth = 2;
          g.beginPath();
          g.arc(h.x, h.y, h.r, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.fillStyle = 'rgba(110, 190, 255, 0.3)';
          g.beginPath();
          g.arc(h.x, h.y, h.r * k, 0, Math.PI * 2);
          g.fill();
          const bx = h.sx + (h.x - h.sx) * k;
          const by = h.sy + (h.y - h.sy) * k - Math.sin(Math.PI * k) * (80 + 0.25 * Math.hypot(h.x - h.sx, h.y - h.sy));
          g.fillStyle = 'rgba(0, 0, 0, 0.3)';
          g.beginPath();
          g.arc(h.sx + (h.x - h.sx) * k, h.sy + (h.y - h.sy) * k, 7, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#bfe6ff';
          g.strokeStyle = '#3fb6ff';
          g.lineWidth = 3;
          g.beginPath();
          g.arc(bx, by, 10, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          break;
        }
        case 'puddle': {
          const a = Math.min(1, h.life);
          g.fillStyle = `rgba(70, 160, 255, ${0.22 * a})`;
          g.strokeStyle = `rgba(140, 210, 255, ${0.5 * a})`;
          g.lineWidth = 2;
          g.beginPath();
          g.arc(h.x, h.y, h.r, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          break;
        }
        case 'vortex': {
          // 안쪽으로 감겨 드는 호 여러 개.
          const a = Math.min(1, h.life);
          g.lineWidth = 3;
          for (let i = 0; i < 4; i++) {
            const rr = h.r * (1 - ((game.time * 0.35 + i / 4) % 1));
            g.strokeStyle = `rgba(110, 190, 255, ${0.35 * a * (rr / h.r) + 0.05})`;
            g.beginPath();
            g.arc(h.x, h.y, rr, -game.time * 2 + i, -game.time * 2 + i + Math.PI * 1.2);
            g.stroke();
          }
          g.fillStyle = `rgba(20, 60, 120, ${0.45 * a})`;
          g.beginPath();
          g.arc(h.x, h.y, 40, 0, Math.PI * 2);
          g.fill();
          break;
        }
        case 'beam': {
          const o = game.foes.find((f) => f.id === h.owner);
          if (!o) break;
          const ex = o.x + Math.cos(h.angle) * h.len;
          const ey = o.y + Math.sin(h.angle) * h.len;
          g.lineCap = 'round';
          if (h.warn > 0) {
            g.strokeStyle = `rgba(255, 80, 80, ${0.3 + 0.4 * blink})`;
            g.lineWidth = 3;
            g.setLineDash([12, 10]);
            g.beginPath();
            g.moveTo(o.x, o.y);
            g.lineTo(ex, ey);
            g.stroke();
            g.setLineDash([]);
          } else {
            g.strokeStyle = 'rgba(255, 60, 90, 0.45)';
            g.lineWidth = 22;
            g.beginPath();
            g.moveTo(o.x, o.y);
            g.lineTo(ex, ey);
            g.stroke();
            // 멈춰서 방향을 바꾸기 직전에는 가운데가 노랗게 깜빡인다.
            g.strokeStyle = h.turn?.paused && blink > 0.5 ? '#ffe28a' : '#ffe0e6';
            g.lineWidth = 6;
            g.stroke();
          }
          break;
        }
        case 'skyline': {
          // 하늘 휩쓸기 경고: 두 줄 사이 띠.
          const nx = -Math.sin(Math.atan2(h.by - h.ay, h.bx - h.ax)) * h.half;
          const ny = Math.cos(Math.atan2(h.by - h.ay, h.bx - h.ax)) * h.half;
          g.fillStyle = `rgba(255, 70, 70, ${0.08 + 0.08 * blink})`;
          g.beginPath();
          g.moveTo(h.ax + nx, h.ay + ny);
          g.lineTo(h.bx + nx, h.by + ny);
          g.lineTo(h.bx - nx, h.by - ny);
          g.lineTo(h.ax - nx, h.ay - ny);
          g.closePath();
          g.fill();
          g.strokeStyle = `rgba(255, 90, 90, ${0.5 + 0.4 * blink})`;
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(h.ax + nx, h.ay + ny);
          g.lineTo(h.bx + nx, h.by + ny);
          g.moveTo(h.ax - nx, h.ay - ny);
          g.lineTo(h.bx - nx, h.by - ny);
          g.stroke();
          break;
        }
        case 'aim': {
          // 발사 예고: 창이 날아갈 길(회수 경고와 같은 붉은 점선).
          g.strokeStyle = `rgba(255, 80, 80, ${0.35 + 0.45 * blink})`;
          g.lineWidth = 3;
          g.setLineDash([10, 8]);
          g.beginPath();
          g.moveTo(h.x, h.y);
          g.lineTo(h.x + Math.cos(h.angle) * h.len, h.y + Math.sin(h.angle) * h.len);
          g.stroke();
          g.setLineDash([]);
          break;
        }
        case 'slash': {
          // 휩쓸고 지나간 잔상: 밝은 띠가 빠르게 사라진다.
          const a = Math.max(0, h.life / LANCE.slashLife);
          g.lineCap = 'round';
          g.strokeStyle = `rgba(242, 210, 122, ${0.45 * a})`;
          g.lineWidth = h.half * 2;
          g.beginPath();
          g.moveTo(h.ax, h.ay);
          g.lineTo(h.bx, h.by);
          g.stroke();
          g.strokeStyle = `rgba(255, 250, 225, ${0.9 * a})`;
          g.lineWidth = 5;
          g.stroke();
          g.lineCap = 'butt';
          break;
        }
        case 'spear': {
          // 회수 경고: 창에서 돌아갈 자리까지 붉은 점선.
          if (h.state === 'warn') {
            g.strokeStyle = `rgba(255, 80, 80, ${0.35 + 0.45 * blink})`;
            g.lineWidth = 3;
            g.setLineDash([10, 8]);
            g.beginPath();
            g.moveTo(h.x, h.y);
            g.lineTo(h.tx, h.ty);
            g.stroke();
            g.setLineDash([]);
          }
          const len = 26;
          const cx = Math.cos(h.angle);
          const cy = Math.sin(h.angle);
          // 박힌 창: 바닥 자국 + 조금 짧게(꽂힌 느낌).
          const k = h.state === 'stuck' || h.state === 'warn' ? 0.7 : 1;
          if (h.state === 'stuck' || h.state === 'warn') {
            g.fillStyle = 'rgba(0, 0, 0, 0.35)';
            g.beginPath();
            g.ellipse(h.x, h.y, 7, 4, 0, 0, Math.PI * 2);
            g.fill();
          }
          g.lineCap = 'round';
          g.strokeStyle = h.state === 'stuck' ? '#b89a4a' : LANCE_COLOR;
          g.lineWidth = 4;
          g.beginPath();
          g.moveTo(h.x - cx * len * k, h.y - cy * len * k);
          g.lineTo(h.x, h.y);
          g.stroke();
          // 창끝
          g.fillStyle = h.state === 'warn' && blink > 0.5 ? '#ff6b6b' : '#fff3c4';
          g.beginPath();
          g.moveTo(h.x + cx * 8, h.y + cy * 8);
          g.lineTo(h.x - cy * 4, h.y + cx * 4);
          g.lineTo(h.x + cy * 4, h.y - cx * 4);
          g.closePath();
          g.fill();
          break;
        }
      }
    }
    // 돌진 예고선(파쇄 전차 강화 돌진은 더 굵고 밝게)
    for (const f of game.foes) {
      const b = this.brains.get(f.id);
      if (!b) continue;
      g.lineCap = 'butt';
      if (b.state !== 'wind' && b.state !== 'charge') continue;
      const heavy = b.state === 'charge';
      const len = b.kind === 'clone' ? b.len : this.dashLen(f, b, game);
      g.strokeStyle = heavy ? `rgba(255, 50, 30, ${0.45 + 0.4 * blink})` : `rgba(255, 80, 80, ${0.35 + 0.35 * blink})`;
      g.lineWidth = heavy ? f.r * 2 * HEAVY_REACH : f.r * 1.4;
      g.beginPath();
      g.moveTo(f.x, f.y);
      g.lineTo(f.x + Math.cos(b.dir) * len, f.y + Math.sin(b.dir) * len);
      g.stroke();
      if (heavy) {
        // 끝에서 퍼질 충격파 자리
        g.strokeStyle = `rgba(255, 170, 90, ${0.25 + 0.3 * blink})`;
        g.lineWidth = 2;
        g.beginPath();
        g.arc(f.x + Math.cos(b.dir) * len, f.y + Math.sin(b.dir) * len, f.r * HEAVY_REACH + 10, 0, Math.PI * 2);
        g.stroke();
      }
    }
    // 거대 코어 원형 탄막 예고: 빈틈 쪽을 밝게 표시
    for (const f of game.foes) {
      const b = this.brains.get(f.id);
      if (!b || b.kind !== 'core' || b.state !== 'ringwarn') continue;
      const r = f.r + 26;
      g.lineWidth = 5;
      g.strokeStyle = `rgba(255, 80, 80, ${0.4 + 0.4 * blink})`;
      g.beginPath();
      g.arc(f.x, f.y, r, b.gap + GAP_HALF, b.gap - GAP_HALF + Math.PI * 2);
      g.stroke();
      g.strokeStyle = 'rgba(125, 255, 160, 0.9)';
      g.beginPath();
      g.arc(f.x, f.y, r, b.gap - GAP_HALF, b.gap + GAP_HALF);
      g.stroke();
    }
  }

  drawFoe(g: CanvasRenderingContext2D, f: Foe, game: Game): void {
    const b = this.brains.get(f.id);
    if (!b) return;
    const def = BOSSES[b.kind];
    // 창날 군주: 하늘에 있는 동안은 휩쓸 때만 보이고, 원형 투척 중(무적)에는 보호막과 함께 보인다.
    const lanceShown = b.kind === 'lancer' && (b.state === 'ring' || b.state === 'ringwait' || b.state === 'rise');
    if (b.kind === 'lancer' && f.submerged && !lanceShown) return;
    // 잠수 중: 몸은 보이지 않고, 들어간 뒤 쫓아오는 동안은 검은 그림자만 보인다(사용자 요청).
    if (f.submerged && !lanceShown) {
      if (b.state === 'hidden' || b.state === 'chase') {
        g.fillStyle = 'rgba(0, 0, 0, 0.5)';
        g.beginPath();
        g.ellipse(f.x, f.y, f.r * 1.1, f.r * 0.8, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(0, 0, 0, 0.35)';
        g.beginPath();
        g.ellipse(f.x, f.y, f.r * 1.4, f.r * 1.05, 0, 0, Math.PI * 2);
        g.fill();
      }
      return;
    }
    let color = b.kind === 'clone' ? ROLE_COLOR[b.role] : def.color;
    if (b.enraged && Math.floor(game.time * 8) % 2) color = '#ff4040';
    if (b.state === 'wind' && Math.floor(game.time * 14) % 2) color = '#ffffff';
    // 창날 군주: 던지기 직전 깜빡인다(예고).
    if (b.kind === 'lancer' && (b.state === 'throw' || b.state === 'ring') && b.cd > 0 && b.cd < 0.4 && Math.floor(game.time * 16) % 2) color = '#ffffff';
    if (b.state === 'charge' && Math.floor(game.time * 22) % 2) color = '#ffffff';
    if (f.flash > 0) color = '#ffffff';
    const rot = b.kind === 'crusher' ? (b.state === 'walk' ? Math.atan2(game.player.y - f.y, game.player.x - f.x) : b.dir) : game.time * (b.kind === 'core' ? 0.5 : 0.2);
    // 강화 돌진 준비: 부들부들 떤다(선딜이 끝나 갈수록 세게).
    let x = f.x;
    let y = f.y;
    if (b.state === 'charge') {
      const k = 2 + 4 * Math.max(0, 1 - b.t / HEAVY_WIND);
      x += Math.sin(game.time * 97) * k;
      y += Math.cos(game.time * 83) * k;
    }
    // 도약 중: 그림자를 남기고 떠오른다.
    let r = f.r;
    // 심해 포식자 포격: 쏘기 전에 부풀었다가 쏘면서 줄어든다.
    if (b.kind === 'diver') {
      const swell = b.state === 'shell' ? Math.max(0, 1 - b.cd / DIVE.shellSwell) : 0;
      const after = b.shot !== undefined ? Math.max(0, 1 - (game.time - b.shot) / 0.15) : 0;
      r *= 1 + 0.25 * Math.max(swell, after);
    }
    // 창날 군주가 날아오른다: 그림자를 남기고 위로 작아지며 사라진다. 휩쓸 때는 잔상.
    if (b.kind === 'lancer' && b.state === 'rise') {
      const k = 1 - Math.max(0, b.t) / LANCE.rise;
      g.fillStyle = `rgba(0, 0, 0, ${0.35 * (1 - k)})`;
      g.beginPath();
      g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      g.fill();
      y -= k * 120;
      r *= 1 - 0.5 * k;
      g.globalAlpha = 1 - k;
    }
    if (b.state === 'leap') {
      g.fillStyle = 'rgba(0, 0, 0, 0.35)';
      g.beginPath();
      g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      g.fill();
      const up = Math.sin(Math.PI * Math.min(1, Math.max(0, 1 - b.t / (b.len || 0.9))));
      y -= up * 40;
      r *= 1 + up * 0.25;
    }
    g.fillStyle = color;
    g.beginPath();
    polygon(g, x, y, r, def.sides, rot);
    g.fill();
    // 안쪽 코어(눈)
    g.fillStyle = 'rgba(10, 16, 30, 0.55)';
    g.beginPath();
    g.arc(x, y, r * 0.45, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = b.phase >= 3 || b.enraged ? '#ffe0e0' : '#fff3c4';
    g.beginPath();
    g.arc(x, y, r * (0.18 + 0.04 * Math.sin(game.time * 6)), 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    // 원형 투척 중 무적: 보호막.
    if (b.kind === 'lancer' && (b.state === 'ring' || b.state === 'ringwait')) {
      g.strokeStyle = `rgba(255, 240, 180, ${0.6 + 0.3 * Math.sin(game.time * 18)})`;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(f.x, f.y, f.r + 10, 0, Math.PI * 2);
      g.stroke();
    }
    if (b.kind === 'clone' && f.hp < f.maxHp) {
      const w = f.r * 2;
      g.fillStyle = 'rgba(0, 0, 0, 0.5)';
      g.fillRect(f.x - f.r, f.y - f.r - 8, w, 4);
      g.fillStyle = '#ff6b6b';
      g.fillRect(f.x - f.r, f.y - f.r - 8, w * Math.max(0, f.hp / f.maxHp), 4);
    }
  }

  // 화면 아래 보스 체력바(단계 눈금 포함)와 등장 이름.
  hud(g: CanvasRenderingContext2D, game: Game): void {
    const m = this.main && !this.main.dead ? this.main : null;
    // 모체가 쓰러진 뒤에는 남은 분열체 체력을 합쳐 보여 준다.
    const rest = m ? [] : game.foes.filter((f) => !f.dead && this.brains.has(f.id));
    if (m || rest.length) {
      const b = m ? this.brains.get(m.id) : undefined;
      const hp = m ? m.hp : rest.reduce((s, f) => s + Math.max(0, f.hp), 0);
      const max = m ? m.maxHp : rest.reduce((s, f) => s + f.maxHp, 0);
      const kind = this.family ?? 'core';
      const w = Math.min(360, game.sw - 40);
      const x = (game.sw - w) / 2;
      const y = game.sh - 24;
      g.fillStyle = 'rgba(255, 255, 255, 0.12)';
      g.fillRect(x, y, w, 10);
      g.fillStyle = '#ff3b3b';
      g.fillRect(x, y, w * Math.max(0, hp / max), 10);
      g.fillStyle = 'rgba(255, 255, 255, 0.8)';
      if (kind !== 'mother') for (const t of PHASES) g.fillRect(x + w * t - 1, y - 2, 2, 14);
      g.textAlign = 'center';
      g.fillStyle = '#ffd0d0';
      g.font = '12px system-ui, sans-serif';
      const rage = rest.some((f) => this.brains.get(f.id)?.enraged);
      const label = kind === 'mother' ? (m ? '쓰러지면 분열' : `분열체 ${rest.length}${rage ? ' · 폭주' : ''}`) : `${b?.phase ?? 1}단계`;
      g.fillText(`${BOSSES[kind].name} · ${label}`, game.sw / 2, y - 6);
    }
    if (this.banner > 0 && this.main) {
      const b = this.brains.get(this.main.id);
      g.globalAlpha = Math.min(1, this.banner / 0.5);
      g.textAlign = 'center';
      g.font = 'bold 30px system-ui, sans-serif';
      g.fillStyle = '#ff6b6b';
      g.fillText(BOSSES[b?.kind ?? 'core'].name, game.sw / 2, game.sh * 0.3);
      g.font = '13px system-ui, sans-serif';
      g.fillStyle = '#ffd0d0';
      g.fillText(BOSSES[b?.kind ?? 'core'].desc, game.sw / 2, game.sh * 0.3 + 24);
      g.globalAlpha = 1;
    }
  }
}

// 점 (px, py)와 선분 (ax, ay)-(bx, by) 사이 거리.
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const l2 = vx * vx + vy * vy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2)) : 0;
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

// (cx, cy)를 지나는 angle 방향 직선을 사각형 안으로 자른 선분. 안 지나면 null.
// (x, y)에서 angle 방향으로 dist까지 가되 맵 끝(4px 안쪽)에 닿으면 거기까지의 거리.
function reach(x: number, y: number, angle: number, dist: number, game: Game): number {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  let t = dist;
  if (c > 1e-9) t = Math.min(t, (game.worldW - 4 - x) / c);
  if (c < -1e-9) t = Math.min(t, (4 - x) / c);
  if (s > 1e-9) t = Math.min(t, (game.worldH - 4 - y) / s);
  if (s < -1e-9) t = Math.min(t, (4 - y) / s);
  return Math.max(0, t);
}

export function clipLine(cx: number, cy: number, angle: number, x0: number, y0: number, x1: number, y1: number): { ax: number; ay: number; bx: number; by: number } | null {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let lo = -Infinity;
  let hi = Infinity;
  for (const [o, d, a, b] of [
    [cx, dx, x0, x1],
    [cy, dy, y0, y1],
  ]) {
    if (Math.abs(d) < 1e-9) {
      if (o < a || o > b) return null;
      continue;
    }
    const t1 = (a - o) / d;
    const t2 = (b - o) / d;
    lo = Math.max(lo, Math.min(t1, t2));
    hi = Math.min(hi, Math.max(t1, t2));
  }
  if (!(hi > lo)) return null;
  return { ax: cx + dx * lo, ay: cy + dy * lo, bx: cx + dx * hi, by: cy + dy * hi };
}

function polygon(g: CanvasRenderingContext2D, x: number, y: number, r: number, n: number, rot: number): void {
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    if (i === 0) g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}

// 점(px, py)에서 (x, y)에서 angle 방향으로 len만큼 뻗은 선분까지의 거리.
export function beamDist(x: number, y: number, angle: number, len: number, px: number, py: number): number {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const t = Math.max(0, Math.min(len, (px - x) * dx + (py - y) * dy));
  return Math.hypot(px - (x + dx * t), py - (y + dy * t));
}

// (x, y)에서 angle 방향으로 맵 끝까지의 거리.
function rayToWall(x: number, y: number, angle: number, w: number, h: number): number {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const tx = dx > 0 ? (w - x) / dx : dx < 0 ? -x / dx : Infinity;
  const ty = dy > 0 ? (h - y) / dy : dy < 0 ? -y / dy : Infinity;
  return Math.max(0, Math.min(tx, ty));
}
