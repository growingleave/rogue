import { activate, cellKey, intervalOf, BASE_ATTACK, type AttackSpec, type Board, type Cell } from './board';
import type { Input } from './input';
import type { SkillRunner } from './skills';
import { distToPath, forkPaths, laserPath, type Point } from './laser';
import { ACTION_SHEET, PLAYER_DRAW_HEIGHT, WALK_SHEET, loadPlayerSheets, sheetImage, type Sheet } from './sprites';
import { ENCHANT, FORM_NAME, MIN_MUL } from './parts';
import { NO_MODS, type FieldMods } from './mutations';
import { Vfx } from './vfx';
import {
  AURA_RADIUS,
  AURA_TICKS,
  AURA_TICK_DAMAGE,
  AURA_TIME,
  BOOMERANG_TURN,
  BOUNCE_FALLOFF,
  BOUNCE_RANGE,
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
  MINE_FLIGHT,
  MINE_LIFE,
  MINE_RADIUS,
  MINE_THROW,
  MINE_TRIGGER,
  RHYTHM_BEATS,
  WEAK_TIME,
  INFERNO_BLAST,
  INFERNO_BLAST_RADIUS,
  INFERNO_DECAY,
  INFERNO_FIXED,
  INFERNO_GAUGE,
  INFERNO_TAKEN,
  INFERNO_TICK,
  INFERNO_TIME,
  ROT_TIME,
  ARC_RANGE,
  ARC_WIDTH,
  ARC_LINKS,
  ARC_MEMORY,
  ARC_STRIKE,
  ARC_TICK,
  NET_COEF,
  NET_LINKS,
  NET_RANGE,
  NET_TICK,
  NET_TIME,
  SHOCKED_TIME,
  BRANCH_DAMAGE,
  BRANCH_LENGTH,
  BURN_TIME,
  EMBER_RADIUS,
  EXPLODE_GAP,
  EMBER_TIME,
  LASER_LENGTH,
  LASER_TICKS,
  LASER_TICK_DAMAGE,
  LASER_TIME,
  MARK_TIME,
  MAX_PROJECTILES,
  MAX_TURRETS,
  PLAYER_SPEED,
  ORBIT_RADIUS,
  ORBIT_SETTLE,
  ORBIT_SOLO_DAMAGE,
  ORBIT_SPEED,
  ORBIT_TIME,
  POISON_STACKS,
  POISON_TIME,
  REPEAT_DELAY,
  SHOCK_CLOSE,
  SHOCK_FAR_DAMAGE,
  SHOCK_NEAR_DAMAGE,
  SHOCK_RADIUS,
  SHOCK_STUN,
  SHOCK_RANGE,
  SHOCK_TIME,
  SLOW_TIME,
  SPLIT_BOOMERANG_OUT,
  SPLIT_ORBIT_RADIUS,
  SPLIT_ORBIT_TIME,
  STRIKE_DELAY,
  STRIKE_RADIUS,
  MINI_STRIKE_DELAY,
  MINI_STRIKE_DIST,
  MINI_STRIKE_SIZE,
  SWING_ANGLE,
  SWING_EXTRA,
  SWING_RADIUS,
  TARGET_RANGE,
  TURRET_TICK,
  TURRET_TIME,
} from './tuning';

export const PLAYER_RADIUS = 12;
// 화면이 낮거나 좁으면(폰 가로 화면) 카메라를 뒤로 빼서 적어도 이만큼(월드 px)은 보이게 한다(임시).
export const MIN_VIEW = 560;
const SPREAD = 0.2;
export const DPS_WINDOW = 5;
const INVULN_TIME = 0.6;
// 같은 적에게 명중 파편을 다시 띄우기까지의 최소 간격(초, 임시).
const SPARK_GAP = 0.06;

// 명중 파편 색: 탄환 색과 같은 규칙(폭발 주황, 화상 붉은 주황, 독 연두, 기본 하늘색).
function hitColor(a: AttackSpec): string {
  if (a.explodeRadius > 0) return '#ffb35c';
  if (a.burnCoef > 0 || a.emberCoef > 0) return '#ff6b4a';
  if (a.poisonCoef > 0) return '#9be36a';
  return '#7fe8ff';
}
// 적 탄이 이 거리(플레이어 가장자리에서) 안을 맞지 않고 지나가면 스침.
const GRAZE_GAP = 22;
const BASE_SIZE = BASE_ATTACK.size;

// 피해 기록 한 줄(입력 또는 그 안의 파츠).
export interface DamageRow {
  name: string;
  total: number;
  share: number;
  dps: number;
  parts: { name: string; total: number; share: number; dps: number }[];
}

// 공격받는 대상. 테스트 모드의 허수아비(체력 무한)와 웨이브의 적이 모두 Foe다.
export interface Foe {
  id: number;
  kind: string;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  // 화상은 입력마다 따로 걸리고 각자 시간이 흐른다. 피해는 가장 센 하나만 들어간다.
  // burnDps·burnSource·burnInferno는 그 가장 센 화상, burnUntil은 마지막 화상이 꺼지는 시각.
  burns: { dps: number; until: number; source: string; inferno: boolean }[];
  burnDps: number;
  burnUntil: number;
  burnShown: number;
  burnSource: string;
  poison: { dps: number; until: number; source: string }[];
  mark: number;
  markUntil: number;
  slow: number;
  slowUntil: number;
  // 감전 기절이 풀리는 시각. 기절한 적은 움직이지도 공격하지도 않는다.
  stunUntil: number;
  // 보스(분열체 포함): 처형·기절이 듣지 않고 넉백이 약하다.
  boss: boolean;
  // 보호막 변이: 남은 막을 공격 수.
  shield: number;
  flash: number;
  // 마지막으로 명중 파편을 띄운 시각. 레이저처럼 자주 맞을 때 파편이 너무 많아지지 않게 한다.
  sparkAt: number;
  dead: boolean;
  // 약화: 이 시각까지 이 적이 주는 피해가 weak 비율만큼 준다(보스는 절반).
  weak?: number;
  weakUntil?: number;
  // 폭발: 이 적을 맞혀 터진 마지막 시각. 연타로 맞아도 EXPLODE_GAP초에 한 번만 터진다(사용자 요청).
  explodedAt?: number;
  // 시너지 불바다: 화염 게이지(heat, 초), 점화가 끝나는 시각, 폭발에 쓸 공격 피해와 출처,
  // 점화 중 지속 화염 피해의 고정 피해 간격 타이머, 지금 화상이 불바다 공격에서 왔는지.
  heat?: number;
  ignitedUntil?: number;
  heatDamage?: number;
  heatSource?: string;
  fixedTick?: number;
  burnInferno?: boolean;
  // 잠수 중(보스): 조준·명중·지속 피해·범위 피해를 받지 않는다.
  submerged?: boolean;
  // 시너지 붕괴: rotUntil까지 걸린 상태이상 1종마다 받는 피해 +rot. 감전 상태가 끝나는 시각.
  rot?: number;
  rotUntil?: number;
  shockedUntil?: number;
  // 감전망(뇌전 3개): 이때까지 그물에 걸려 있다. 줄 피해(틱마다)와 그 출처.
  netUntil?: number;
  netDamage?: number;
  netSource?: string;
}

export interface EnemyBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  damage: number;
  life: number;
  grazed: boolean;
  // 없으면 기본 주황. 물 탄은 파랑.
  color?: string;
}

// 판에 무엇이 나오는지 정한다: 테스트 허수아비(DummyField), 웨이브(WaveDirector), 수치 측정용 배치.
export interface Director {
  resize?(game: Game): void;
  update?(dt: number, game: Game): void;
  onKill?(foe: Foe, game: Game): void;
  drawBack?(g: CanvasRenderingContext2D, game: Game): void;
  drawFoe(g: CanvasRenderingContext2D, foe: Foe, game: Game): void;
  hud?(g: CanvasRenderingContext2D, game: Game): void;
}

// 공격이 나가는 자리(보통 플레이어, 포탑 캐릭터는 포탑). 오래 남는 공격은 만든 자리를 따라간다.
export interface Pos {
  x: number;
  y: number;
}

// source: 이 공격을 만든 입력 파츠의 칸 키. 적중 누적·피해 누적이 자기 와이어를 빼고 세는 데 쓴다.
interface Projectile {
  // 궤도가 도는 중심·부메랑이 돌아오는 자리(addProjectile이 정한다).
  at?: Pos;
  spec: AttackSpec;
  source: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  size: number;
  damage: number;
  life: number;
  maxLife: number;
  explodeRadius: number;
  splitCount: number;
  pierce: number;
  bounce: number;
  homing: number;
  hit: number[];
  child: boolean;
  // 부메랑: 날아가는 중(out)·돌아오는 중(back). outLeft초 뒤 돌아온다. 튕긴 적이 있으면 튕김을 다 쓰면 바로 돌아온다.
  boomerang: 'out' | 'back' | null;
  outLeft: number;
  bounced: boolean;
  age: number;
  // 궤도: null이 아니면 vx/vy 대신 플레이어 주위를 돈다. 처음 ORBIT_SETTLE초 동안
  // 반지름은 orbitFrom에서 orbitRadius로, 각도는 orbitAngle에서 orbitOffset만큼 더 돌아간 자리로 부드럽게 옮겨 간다.
  orbitAngle: number | null;
  orbitRadius: number;
  orbitFrom: number;
  orbitOffset: number;
  // 같은 공격으로 함께 나간 탄 묶음 번호(전류가 이 묶음끼리 잇는다). addProjectile이 정한다.
  volley?: number;
}

// 부메랑이 너무 오래 떠돌지 않게 하는 안전장치(초).
const BOOMERANG_MAX_AGE = 6;

// 명중 하나의 정보. 폭발·분열·넉백 등은 이 값을 기준으로 한다.
export interface Hit {
  spec: AttackSpec;
  source: string;
  damage: number;
  x: number;
  y: number;
  angle: number;
  speed: number;
  size: number;
  explodeRadius: number;
  splitCount: number;
  child: boolean;
}

// origin이 없으면 플레이어를 따라다니며 가장 가까운 적을 겨눈다.
interface Beam {
  at: Pos;
  source: string;
  attack: AttackSpec;
  offset: number;
  life: number;
  ticksLeft: number;
  nextTick: number;
  path: Point[];
  branches: Point[][];
  forkFrom: number | null;
  effectsDone: Set<number>;
}

interface Ring {
  source: string;
  attack: AttackSpec;
  x: number;
  y: number;
  r: number;
  maxR: number;
  delay: number;
  hit: Set<number>;
}

interface Aura {
  at: Pos;
  source: string;
  attack: AttackSpec;
  radius: number;
  life: number;
  ticksLeft: number;
  nextTick: number;
  effectsDone: Set<number>;
}

interface Strike {
  source: string;
  attack: AttackSpec;
  x: number;
  y: number;
  radius: number;
  t: number;
  damage: number;
  // 분열로 생긴 작은 낙뢰는 다시 갈라지지 않는다.
  child: boolean;
  volley: number;
}

// 터렛: 설치된 자리에서 스스로 쏜다.
interface Turret {
  source: string;
  attack: AttackSpec;
  x: number;
  y: number;
  life: number;
  nextTick: number;
}

interface Ember {
  source: string;
  x: number;
  y: number;
  radius: number;
  dps: number;
  life: number;
  // 불바다 공격이 남긴 잔불이면 화염 게이지를 올린다(heatDamage는 폭발에 쓸 공격 피해).
  inferno: boolean;
  heatDamage: number;
  // 이 바닥을 남긴 적. 적 한 명당 바닥은 하나만 남는다(사용자 요청: 연타로 맞아도).
  foe?: number;
}

// 잠깐 보이는 선(낙뢰, 감전)과 부채꼴(휘두르기).
interface Zap {
  points: Point[];
  life: number;
  color: string;
}

interface Slash {
  x: number;
  y: number;
  angle: number;
  width: number;
  radius: number;
  life: number;
}

export interface Blast {
  x: number;
  y: number;
  radius: number;
  life: number;
  color?: string;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface Delayed {
  t: number;
  attack: AttackSpec;
  source: string;
}

// 화염방사: 플레이어 앞 부채꼴. 매 틱 가장 가까운 적 쪽으로 다시 겨눈다(offset은 후방·전방위로 돌린 각도).
interface Flame {
  at: Pos;
  source: string;
  attack: AttackSpec;
  angle: number;
  offset: number;
  life: number;
  ticksLeft: number;
  nextTick: number;
  effectsDone: Set<number>;
}

// 투척 지뢰: (fx, fy)에서 (x, y)로 MINE_FLIGHT초 동안 날아가 떨어진 뒤 적을 기다린다.
interface Mine {
  source: string;
  attack: AttackSpec;
  fx: number;
  fy: number;
  x: number;
  y: number;
  age: number;
}

// 메아리: 잠깐 뒤 이 입력의 신호가 메아리를 빼고 와이어를 한 번 더 돈다.
interface Echo {
  t: number;
  cell: Cell;
}

export class Game {
  onActivate: (cells: Cell[]) => void = () => {};
  onDeath: () => void = () => {};

  // 체력은 웨이브 모드에서만 줄어든다. 수치는 임시값.
  maxHp = 100;
  hp = 100;
  // 황금 인챈트로 얻은 골드(게임 모드가 받는다).
  onEnchantGold: (n: number) => void = () => {};
  // 이번 전투 칸의 변이 배수(src/mutations.ts). 전투가 끝나면 NO_MODS로 돌린다.
  field: FieldMods = NO_MODS;
  invuln = 0;
  // 웨이브 사이 정비 시간: 적이 없으니 공격을 쏘지 않고 이동만 한다.
  calm = false;
  // 화면(보이는 영역) 크기와 맵 크기. 맵이 화면보다 크면 카메라가 플레이어를 따라간다.
  // w·h는 화면에 보이는 월드 크기(작은 화면에서는 zoom만큼 넓게 본다).
  w = 0;
  h = 0;
  zoom = 1;
  // 글자·체력바 등 화면 위 표시(hud)는 줌과 상관없이 화면 px로 그린다. sw·sh는 그 화면 크기.
  sw = 0;
  sh = 0;
  worldW = 0;
  worldH = 0;
  cam = { x: 0, y: 0 };
  time = 0;
  player = { x: 0, y: 0 };
  // 지금 공격이 나가는 자리. 평소에는 플레이어 자신이고, 포탑 캐릭터는 쏘는 동안 포탑으로 바꾼다.
  org: Pos = this.player;
  // 캐릭터 스킬(게임 모드에서 캐릭터를 고르면 생긴다).
  skill: SkillRunner | null = null;
  foes: Foe[] = [];
  enemyBullets: EnemyBullet[] = [];
  blasts: Blast[] = [];
  showDamage = true;

  private ctx: CanvasRenderingContext2D;
  private placed = false;
  // 주인공 애니메이션: 바라보는 방향(1 오른쪽, -1 왼쪽), 걷는 시간, 공격 애니메이션 경과 시간(-1이면 재생 안 함).
  private facing = 1;
  private walking = false;
  private walkTime = 0;
  private attackTime = -1;
  private worldSet = false;
  private nextId = 1;
  private projectiles: Projectile[] = [];
  private spawned: Projectile[] = [];
  private beams: Beam[] = [];
  private rings: Ring[] = [];
  private auras: Aura[] = [];
  private strikes: Strike[] = [];
  private turrets: Turret[] = [];
  private embers: Ember[] = [];
  private zaps: Zap[] = [];
  private slashes: Slash[] = [];
  private delayed: Delayed[] = [];
  private flames: Flame[] = [];
  private mines: Mine[] = [];
  private echoes: Echo[] = [];
  // 전류: 탄 묶음 번호, 이번 프레임의 전기 줄(그리기용), 투사체 줄 피해 주기.
  private volley = 0;
  private arcs: [Point, Point][] = [];
  private arcClock = 0;
  // 전류(낙뢰): 입력마다 마지막으로 떨어진 낙뢰 자리와 때.
  private lastStrike = new Map<string, { x: number; y: number; t: number }>();
  // 감전망: 그물에 걸린 적끼리 잇는 줄(그리기용)과 피해 주기.
  private nets: [Point, Point][] = [];
  private netClock = 0;
  // 3박자: 입력(칸 키)마다 몇 번째 발동인지.
  private beats = new Map<string, number>();
  private floaters: Floater[] = [];
  readonly vfx = new Vfx();
  progress = new Map<string, number>();
  private events: { source: string; hits: number; damage: number }[] = [];
  // 이번 프레임에 일어난 처치·피격·스침 수. 처치·피격·스침 입력이 센다.
  kills = 0;
  hurts = 0;
  grazes = 0;
  private damageLog: { t: number; amount: number }[] = [];
  // 피해 기록(테스트 모드): 파츠(이름표)마다 모은 피해와 최근 DPS_WINDOW초 기록.
  // 열쇠는 입력 칸(source)과 이름표.
  private tally = new Map<string, Map<string, number>>();
  private tallyLog: { t: number; source: string; tag: string; amount: number }[] = [];
  private tallyFrom = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private input: Input,
    private board: Board,
    private director: Director,
  ) {
    this.ctx = canvas.getContext('2d')!;
    loadPlayerSheets();
    this.resize();
  }

  // 무엇이 나오는지 정하는 쪽을 바꾼다(테스트 모드의 보스 시험). 판의 적·탄을 비우고 맵 크기를 다시 정한다.
  setDirector(d: Director): void {
    this.director = d;
    this.resetTally();
    this.clearField();
    this.calm = false;
    this.worldSet = false;
    this.resize();
  }

  // 맵 크기를 정한다. 정하지 않으면 맵은 화면과 같다(테스트 모드).
  setWorld(w: number, h: number): void {
    this.worldW = w;
    this.worldH = h;
    this.worldSet = true;
  }

  addFoe(kind: string, x: number, y: number, r: number, hp = Infinity): Foe {
    const foe: Foe = {
      id: this.nextId++,
      kind,
      x,
      y,
      r,
      hp,
      maxHp: hp,
      burns: [],
      burnDps: 0,
      burnUntil: 0,
      burnShown: 0,
      burnSource: '',
      poison: [],
      mark: 0,
      markUntil: 0,
      slow: 0,
      slowUntil: 0,
      stunUntil: 0,
      boss: false,
      flash: 0,
      sparkAt: -1,
      dead: false,
      shield: this.field.shield,
    };
    this.foes.push(foe);
    return foe;
  }

  // 빙결로 느려진 적의 이동속도 배수.
  // 이 적이 주는 피해 배수(약화).
  weakFactor(f: Foe): number {
    if (!f.weak || (f.weakUntil ?? 0) <= this.time) return 1;
    return 1 - f.weak * (f.boss ? 0.5 : 1);
  }

  // 전투 칸 변이를 건다. 부하 변이는 판이 들고 있다(판 화면의 부하 표시에도 보인다).
  setField(mods: FieldMods): void {
    this.field = mods;
    this.board.loadExtra = mods.load;
    // 좁은 전장: 맵 크기가 바뀌므로 다시 맞춘다(감독이 field.world를 보고 정한다).
    this.resize();
  }

  speedFactor(f: Foe): number {
    if (f.stunUntil > this.time) return 0;
    return (f.slowUntil > this.time ? 1 - f.slow : 1) * this.field.speed;
  }

  // 적이 플레이어를 맞힌다. 맞은 뒤 잠깐은 다시 맞지 않는다.
  hurtPlayer(amount: number): void {
    if (this.invuln > 0 || this.hp <= 0) return;
    // 패링 중에는 맞지 않는다.
    if (this.skill?.blocksHurt(this, amount)) return;
    // 견고 인챈트: 판에 붙은 수만큼 받는 피해가 준다.
    amount *= this.field.hurt * Math.max(ENCHANT.sturdyMin, 1 - ENCHANT.sturdy * this.board.countEnchant('sturdy'));
    // 보호막(흡수·냉각 보호막)이 먼저 받는다.
    const left = this.skill ? this.skill.absorb(amount) : amount;
    if (left < amount) this.floater(this.player.x, this.player.y - 34, `보호막 ${Math.round(amount - left)}`, '#8fd3ff');
    amount = left;
    if (amount <= 0) {
      this.invuln = INVULN_TIME;
      return;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.invuln = INVULN_TIME;
    // 포탑 캐릭터의 피격 입력은 포탑 기준으로 센다.
    if (!this.skill?.turretMode) this.hurts++;
    this.floater(this.player.x, this.player.y - 20, `-${Math.round(amount)}`, '#ff6b6b');
    this.vfx.hurt(this.player.x, this.player.y);
    if (this.hp <= 0) this.onDeath();
  }

  // 플레이어 감속(보스 장판). 잠깐만 걸고, 계속 밟고 있으면 계속 다시 건다.
  slowUntil = 0;
  slowMul = 1;
  slowPlayer(mul: number, time = 0.1): void {
    this.slowMul = this.slowUntil > this.time ? Math.min(this.slowMul, mul) : mul;
    this.slowUntil = this.time + time;
  }

  shootAtPlayer(x: number, y: number, angle: number, speed: number, damage: number, r = 5, color?: string): void {
    this.enemyBullets.push({
      color,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r,
      damage,
      life: 5,
      grazed: false,
    });
  }

  floater(x: number, y: number, text: string, color: string): void {
    this.floaters.push({ x, y, text, color, life: 0.8 });
  }

  // 플레이어 쪽 공격과 적·적 탄을 모두 지운다(웨이브가 끝날 때).
  clearField(): void {
    this.slowUntil = 0;
    this.foes = [];
    this.enemyBullets = [];
    this.projectiles = [];
    this.spawned = [];
    this.beams = [];
    this.rings = [];
    this.auras = [];
    this.strikes = [];
    this.turrets = [];
    this.embers = [];
    this.delayed = [];
    this.flames = [];
    this.mines = [];
    this.echoes = [];
    this.skill?.reset();
    this.progress.clear();
    this.events = [];
  }

  // 플레이어를 맵 가운데로 돌려놓는다(새 웨이브).
  resetPlayer(): void {
    this.player.x = this.worldW / 2;
    this.player.y = this.worldH / 2;
    this.invuln = 0;
    this.updateCamera();
  }

  // 맞힐 수 있는 적: 살아 있고 잠수 중이 아닌 적.
  live(): Foe[] {
    return this.foes.filter((f) => !f.dead && !f.submerged);
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.zoom = rect.width > 0 && rect.height > 0 ? Math.min(1, rect.width / MIN_VIEW, rect.height / MIN_VIEW) : 1;
    this.w = rect.width / this.zoom;
    this.h = rect.height / this.zoom;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.sw = rect.width;
    this.sh = rect.height;
    this.ctx.setTransform(dpr * this.zoom, 0, 0, dpr * this.zoom, 0, 0);
    this.director.resize?.(this);
    if (!this.worldSet) {
      this.worldW = this.w;
      this.worldH = this.h;
    }
    if (!this.placed && this.w > 0) {
      this.player.x = this.worldW * 0.2;
      this.player.y = this.worldH * 0.5;
      this.placed = true;
    }
    this.clampPlayer();
    this.updateCamera();
  }

  update(dt: number): void {
    this.time += dt;
    const moved = this.movePlayer(dt);
    if (this.skill && !this.calm) this.skill.update(dt, this);
    if (!this.calm) this.runInputs(dt, this.skill?.moved(moved) ?? moved);
    this.runDelayed(dt);
    this.runEchoes(dt);
    this.updateBeams(dt);
    this.updateFlames(dt);
    this.updateMines(dt);
    this.updateRings(dt);
    this.updateAuras(dt);
    this.updateStrikes(dt);
    this.updateTurrets(dt);
    this.moveProjectiles(dt);
    this.updateArcs(dt);
    this.updateNets(dt);
    this.tickDots(dt);
    this.director.update?.(dt, this);
    this.moveEnemyBullets(dt);
    this.foes = this.foes.filter((f) => !f.dead);
    this.invuln = Math.max(0, this.invuln - dt);
    this.tickVisuals(dt);
    this.updateCamera();
  }

  private updateCamera(): void {
    const fit = (p: number, view: number, world: number) =>
      world <= view ? (world - view) / 2 : Math.min(Math.max(p - view / 2, 0), world - view);
    this.cam.x = fit(this.player.x, this.w, this.worldW);
    this.cam.y = fit(this.player.y, this.h, this.worldH);
  }

  private moveEnemyBullets(dt: number): void {
    this.enemyBullets = this.enemyBullets.filter((b) => {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (this.skill?.parryBullet(b, this) || this.skill?.bulletOnTurret(b, this)) return false;
      const d = Math.hypot(b.x - this.player.x, b.y - this.player.y);
      if (d <= b.r + PLAYER_RADIUS) {
        this.hurtPlayer(b.damage);
        return false;
      }
      if (!b.grazed && d <= b.r + PLAYER_RADIUS + GRAZE_GAP && !this.skill?.turretMode) {
        b.grazed = true;
        this.grazes++;
      }
      return b.life > 0 && this.inWorld(b.x, b.y, 20);
    });
  }

  private inWorld(x: number, y: number, margin: number): boolean {
    return x > -margin && x < this.worldW + margin && y > -margin && y < this.worldH + margin;
  }

  private movePlayer(dt: number): number {
    // 광선을 쏘는 동안은 움직이지 못한다.
    const m = this.skill?.rooted ? { x: 0, y: 0 } : this.input.move();
    const x0 = this.player.x;
    const y0 = this.player.y;
    const slow = this.slowUntil > this.time ? this.slowMul : 1;
    this.player.x += m.x * PLAYER_SPEED * slow * dt;
    this.player.y += m.y * PLAYER_SPEED * slow * dt;
    this.clampPlayer();
    const moved = Math.hypot(this.player.x - x0, this.player.y - y0);
    this.walking = moved > 0;
    if (this.walking) this.walkTime += dt;
    if (Math.abs(m.x) > 0.05) this.facing = m.x > 0 ? 1 : -1;
    if (this.attackTime >= 0) {
      this.attackTime += dt;
      if (this.attackTime >= ACTION_SHEET.attack.count / ACTION_SHEET.attack.fps) this.attackTime = -1;
    }
    return moved;
  }

  private clampPlayer(): void {
    this.player.x = Math.min(Math.max(this.player.x, PLAYER_RADIUS), this.worldW - PLAYER_RADIUS);
    this.player.y = Math.min(Math.max(this.player.y, PLAYER_RADIUS), this.worldH - PLAYER_RADIUS);
  }

  // 모든 입력의 발동 기준은 쿨타임에서 나온다. 그래서 속사·가속 같은 쿨타임 파츠가 모든 입력에 똑같이 듣는다.
  // 한 프레임에 한 번만 발동하고, 남는 진행도는 한 번 분량까지만 남겨 연쇄가 폭주하지 않게 한다.
  private runInputs(dt: number, moved: number): void {
    const live = new Set<string>();
    const events = this.events;
    const counts = { kill: this.kills, hurt: this.hurts, graze: this.grazes };
    this.events = [];
    this.kills = 0;
    this.hurts = 0;
    this.grazes = 0;
    // 피해 누적 입력이 낸 피해는 다른 피해 누적 입력을 채우지 않는다(사용자 결정: 서로 발동시키는 고리 방지).
    const damageInputs = new Set(
      this.board
        .inputs()
        .filter((c) => this.board.get(c.r, c.c)!.trigger === 'damage')
        .map(cellKey),
    );
    const rate = this.skill?.rateMul(this) ?? 1;
    for (const cell of this.board.inputs()) {
      const part = this.board.get(cell.r, cell.c)!;
      const me = cellKey(cell);
      const k = `${me}:${part.id}`;
      live.add(k);
      const cd = intervalOf(this.board, cell) * rate;
      let need = cd;
      let gain = dt;
      if (part.trigger === 'move') {
        need = cd * PLAYER_SPEED;
        gain = moved;
      } else if (part.trigger === 'still') {
        gain = moved > 0 ? 0 : dt;
      } else if (part.trigger === 'hits' || part.trigger === 'damage') {
        need = cd * (part.per ?? 1);
        gain = events
          .filter((e) => e.source !== me && !(part.trigger === 'damage' && damageInputs.has(e.source)))
          .reduce((s, e) => s + (part.trigger === 'hits' ? e.hits : e.damage), 0);
      } else if (part.trigger === 'kill' || part.trigger === 'hurt' || part.trigger === 'graze') {
        need = cd * (part.per ?? 1);
        gain = counts[part.trigger];
      }
      let p = (this.progress.get(k) ?? 0) + gain;
      if (p >= need) {
        p = Math.min(p - need, need);
        this.fire(cell);
      }
      this.progress.set(k, p);
    }
    for (const k of [...this.progress.keys()]) if (!live.has(k)) this.progress.delete(k);
  }

  // echo: 메아리로 한 번 더 도는 신호. 메아리 파츠는 빼고 돌아서 다시 메아리를 부르지 않는다.
  fire(cell: Cell, echo = false): boolean {
    // 포탑 캐릭터: 발동마다 모든 포탑에서 쏜다. 포탑이 없으면 쏘지 않는다.
    if (this.skill?.turretMode) {
      const at = this.skill.origins();
      if (at.length === 0) return false;
      return this.fireFrom(cell, echo, at);
    }
    return this.fireFrom(cell, echo, [this.player]);
  }

  private fireFrom(cell: Cell, echo: boolean, origins: Pos[]): boolean {
    const act = activate(this.board, cell);
    if (act) act.attack.range *= this.field.range;
    // 충전 캐릭터: 쏘지 않고 저장한다(가득 차면 평소처럼 쏜다).
    if (act && !echo && this.skill?.store(act, cell)) {
      this.onActivate(act.cells);
      return true;
    }
    if (!act) return false;
    // 표적이 있는 발사 지점만 쏜다.
    const from = origins.filter((o) => this.aimAt(act.attack, o));
    if (from.length === 0) return false;
    const target = this.aimAt(act.attack, from[0])!;
    this.skill?.modify(act.attack);
    const source = cellKey(cell);
    const a = act.attack;
    if (a.rhythm > 0) {
      const n = this.beats.get(source) ?? 0;
      this.beats.set(source, n + 1);
      a.damage *= Math.max(MIN_MUL, 1 + (RHYTHM_BEATS[n % RHYTHM_BEATS.length] - 1) * a.rhythm);
    }
    if (a.crisis > 0 && this.hp <= this.maxHp * CRISIS_AT) a.damage *= 1 + a.crisis;
    try {
      for (const o of from) {
        this.org = o;
        this.launch(from.length > 1 ? { ...a } : a, source);
      }
    } finally {
      this.org = this.player;
    }
    this.onActivate(echo ? act.cells.filter((c) => this.board.get(c.r, c.c)?.mod?.echoChance === undefined) : act.cells);
    if (!echo && a.echoChance > 0 && Math.random() < a.echoChance) this.echoes.push({ t: ECHO_DELAY, cell });
    // 서 있을 때 쏘면 공격 동작을 보여 주고 표적 쪽을 본다. 걷는 중에는 걷기 동작을 유지한다.
    if (!this.walking && from[0] === this.player) {
      this.attackTime = 0;
      this.facing = target.x >= this.player.x ? 1 : -1;
    }
    return true;
  }

  // 이 공격이 노릴 적이 있는지. 전방위·오라처럼 조준이 필요 없는 공격도 사거리 안에 적이 있어야 쏜다.
  // 조준 거리는 사거리 배수만큼 늘거나 준다.
  // 화염방사는 불이 닿는 거리 안에 적이 있을 때만 뿜는다.
  aimAt(a: AttackSpec, from: Pos = this.org): Foe | null {
    const range = a.form === 'flame' ? this.flameShape(a).length + 20 : TARGET_RANGE * a.range;
    return this.nearestFoe(from.x, from.y, [], range);
  }

  launch(a: AttackSpec, source: string): void {
    const target = this.aimAt(a);
    if (!target) return;
    this.volley++;
    const angle = Math.atan2(target.y - this.org.y, target.x - this.org.x);
    for (const [ang, mul] of this.angles(a, angle)) {
      this.launchOne(mul === 1 ? a : { ...a, damage: a.damage * mul }, ang, angle, source);
    }
    if (a.repeatCoef > 0) {
      this.delayed.push({ t: REPEAT_DELAY, attack: { ...a, damage: a.damage * a.repeatCoef, repeatCoef: 0 }, source });
    }
  }

  // 정해진 방향으로 쏜다(충전의 일제 방출).
  launchDir(a: AttackSpec, source: string, angle: number): void {
    this.volley++;
    for (const [ang, mul] of this.angles(a, angle)) {
      this.launchOne(mul === 1 ? a : { ...a, damage: a.damage * mul }, ang, angle, source);
    }
    if (a.repeatCoef > 0) {
      this.delayed.push({ t: REPEAT_DELAY, attack: { ...a, damage: a.damage * a.repeatCoef, repeatCoef: 0 }, source });
    }
  }

  // 반격 신호: 판의 모든 입력을 한 번씩 발동하고 입력 진행도를 처음부터 다시 센다.
  fireAll(): void {
    for (const cell of this.board.inputs()) this.fire(cell);
    for (const k of this.progress.keys()) this.progress.set(k, 0);
  }

  // 적이 쫓아갈 자리(어그로 강화면 포탑일 수 있다).
  chaseTarget(f: Foe): Pos {
    return this.skill?.chaseTarget(f, this) ?? this.player;
  }

  // 화면 좌표(캔버스 px) → 월드 좌표.
  toWorld(sx: number, sy: number): Pos {
    return { x: this.cam.x + sx / this.zoom, y: this.cam.y + sy / this.zoom };
  }

  // 전방위·후방 사격·무작위가 정하는 발사 방향들과 각 방향의 피해 배수. 방향이 없는 형태는 한 번만.
  private angles(a: AttackSpec, aim: number): [number, number][] {
    if (a.form === 'shockwave' || a.form === 'aura' || a.form === 'strike' || a.form === 'orbit' || a.form === 'turret' || a.form === 'mine') {
      return [[aim, 1]];
    }
    const out: [number, number][] =
      a.omni > 0
        ? Array.from({ length: a.omni }, (_, i) => [aim + (i * Math.PI * 2) / a.omni, 1] as [number, number])
        : [[aim, 1]];
    if (a.backCoef > 0) out.push([aim + Math.PI, a.backCoef]);
    if (a.scatter > 0) for (const o of out) o[0] += (Math.random() * 2 - 1) * a.scatter;
    return out;
  }

  private launchOne(a: AttackSpec, angle: number, aim: number, source: string): void {
    switch (a.form) {
      case 'laser':
        return this.fireLaser(a, angle - aim, source);
      case 'shockwave':
        return this.fireShockwave(a, source);
      case 'swing':
        return this.swing(a, angle, source);
      case 'aura':
        return this.fireAura(a, source);
      case 'strike':
        return this.fireStrike(a, source);
      case 'orbit':
        return this.fireOrbit(a, source);
      case 'turret':
        return this.placeTurret(a, source);
      case 'flame':
        return this.fireFlame(a, angle - aim, source);
      case 'mine':
        return this.throwMines(a, angle, source);
      default:
        return this.shoot(a, angle, source);
    }
  }

  private runEchoes(dt: number): void {
    if (this.echoes.length === 0) return;
    const due = this.echoes.filter((e) => (e.t -= dt) <= 0);
    this.echoes = this.echoes.filter((e) => e.t > 0);
    for (const e of due) {
      if (this.fire(e.cell, true)) this.floater(this.player.x, this.player.y - 34, '메아리', '#b8f0ff');
    }
  }

  private runDelayed(dt: number): void {
    if (this.delayed.length === 0) return;
    const due = this.delayed.filter((d) => (d.t -= dt) <= 0);
    this.delayed = this.delayed.filter((d) => d.t > 0);
    for (const d of due) this.launch(d.attack, d.source);
  }

  nearestFoe(x: number, y: number, skip: number[], range = Infinity): Foe | null {
    let best: Foe | null = null;
    let bestD = range;
    for (const d of this.foes) {
      if (d.dead || d.submerged || skip.includes(d.id)) continue;
      const dist = Math.hypot(d.x - x, d.y - y);
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }

  private offsets(count: number): number[] {
    return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * SPREAD);
  }

  private shoot(a: AttackSpec, base: number, source: string, origin: Point = [this.org.x, this.org.y]): void {
    const boomerang = a.form === 'boomerang';
    const [ox, oy] = origin;
    // 날아가는 거리 = 기본 사거리(기본 탄속 × 기본 수명) × 사거리 배수. 탄속이 빠르면 같은 거리를 더 빨리 간다.
    const life = (BASE_ATTACK.speed * BASE_ATTACK.lifetime * a.range) / a.speed;
    for (const ang of this.offsets(a.count).map((o) => base + o)) {
      this.addProjectile({
        spec: a,
        source,
        x: ox,
        y: oy,
        vx: Math.cos(ang) * a.speed,
        vy: Math.sin(ang) * a.speed,
        speed: a.speed,
        size: a.size,
        damage: a.damage,
        life,
        maxLife: life,
        explodeRadius: a.explodeRadius,
        splitCount: a.splitCount,
        pierce: boomerang ? Infinity : a.pierce,
        bounce: a.bounce,
        homing: a.homing,
        hit: [],
        child: false,
        boomerang: boomerang ? 'out' : null,
        outLeft: life * BOOMERANG_TURN,
        bounced: false,
        age: 0,
        orbitAngle: null,
        orbitRadius: 0,
        orbitFrom: 0,
        orbitOffset: 0,
      });
    }
  }

  // 레이저는 잠깐 유지되며 여러 번 연달아 피해를 준다.
  // 유도: 적 쪽으로 구부러짐. 관통: 효과 없음. 분열: 처음 닿은 적에서 갈래로 갈라짐.
  private fireLaser(a: AttackSpec, turn: number, source: string): void {
    for (const offset of this.offsets(a.count)) {
      this.beams.push({
        at: this.org,
        source,
        attack: a,
        offset: offset + turn,
        life: LASER_TIME,
        ticksLeft: LASER_TICKS,
        nextTick: 0,
        path: [],
        branches: [],
        forkFrom: null,
        effectsDone: new Set(),
      });
    }
  }

  private fireShockwave(a: AttackSpec, source: string): void {
    for (let i = 0; i < a.count; i++) {
      this.rings.push({
        source,
        attack: a,
        x: this.org.x,
        y: this.org.y,
        r: 0,
        maxR: SHOCK_RADIUS * a.range,
        delay: i * 0.12,
        hit: new Set(),
      });
    }
  }

  // 휘두르기: 조준 방향 부채꼴 안의 적을 한 번에 모두 맞힌다.
  private swing(a: AttackSpec, angle: number, source: string): void {
    const radius = SWING_RADIUS * (a.size / BASE_SIZE) * Math.sqrt(a.range);
    const width = SWING_ANGLE + SWING_EXTRA * (a.count - 1);
    const { x, y } = this.org;
    this.slashes.push({ x, y, angle, width, radius, life: 0.18 });
    for (const d of this.live()) {
      const dist = Math.hypot(d.x - x, d.y - y);
      if (dist > radius + d.r) continue;
      const diff = Math.atan2(Math.sin(Math.atan2(d.y - y, d.x - x) - angle), Math.cos(Math.atan2(d.y - y, d.x - x) - angle));
      if (Math.abs(diff) > width / 2 && dist > d.r) continue;
      this.strikeFoe(d, a.damage, a, source);
      this.effects(this.hitFrom(a, source, d, Math.atan2(d.y - y, d.x - x)), d);
    }
  }

  private fireAura(a: AttackSpec, source: string): void {
    this.auras.push({
      at: this.org,
      source,
      attack: a,
      radius: AURA_RADIUS * (a.size / BASE_SIZE) * a.range * (1 + 0.3 * (a.count - 1)),
      life: AURA_TIME,
      ticksLeft: AURA_TICKS,
      nextTick: 0,
      effectsDone: new Set(),
    });
  }

  private updateAuras(dt: number): void {
    for (const au of this.auras) {
      au.life -= dt;
      au.nextTick -= dt;
      while (au.ticksLeft > 0 && au.nextTick <= 0) {
        au.ticksLeft--;
        au.nextTick += AURA_TIME / AURA_TICKS;
        for (const d of this.live()) {
          if (Math.hypot(d.x - au.at.x, d.y - au.at.y) > au.radius + d.r) continue;
          this.strikeFoe(d, au.attack.damage * AURA_TICK_DAMAGE, au.attack, au.source);
          if (au.effectsDone.has(d.id) || d.dead) continue;
          au.effectsDone.add(d.id);
          this.effects(this.hitFrom(au.attack, au.source, d, Math.atan2(d.y - au.at.y, d.x - au.at.x)), d);
        }
      }
    }
    this.auras = this.auras.filter((au) => au.life > 0);
  }

  // 낙뢰: 가까운 적부터 탄 수만큼 골라, 그 자리에 잠깐 뒤 번개가 떨어진다.
  private fireStrike(a: AttackSpec, source: string): void {
    const picked: number[] = [];
    for (let i = 0; i < a.count; i++) {
      const t = this.nearestFoe(this.org.x, this.org.y, picked, TARGET_RANGE * a.range);
      if (!t) break;
      picked.push(t.id);
      this.strikes.push({ source, attack: a, x: t.x, y: t.y, radius: STRIKE_RADIUS * (a.size / BASE_SIZE), t: STRIKE_DELAY, damage: a.damage, child: false, volley: this.volley });
    }
  }

  private updateStrikes(dt: number): void {
    const due = this.strikes.filter((s) => (s.t -= dt) <= 0);
    this.strikes = this.strikes.filter((s) => s.t > 0);
    // 전류: 함께 떨어진 낙뢰끼리 한 번 잇는다. 하나뿐이면 같은 입력이 바로 전에(ARC_MEMORY초 안) 떨어뜨린 자리와 잇는다.
    for (const group of this.groupBy(due.filter((s) => s.attack.arcCoef > 0), (s) => s.volley)) {
      const s = group[0];
      const nodes: { x: number; y: number }[] = [...group];
      const last = this.lastStrike.get(s.source);
      if (group.length === 1 && last && this.time - last.t <= ARC_MEMORY) nodes.push(last);
      this.lastStrike.set(s.source, { x: s.x, y: s.y, t: this.time });
      this.arcHit(this.arcLinks(nodes), s.damage * s.attack.arcCoef * ARC_STRIKE, s.attack, s.source, 0.25);
    }
    for (const s of due) {
      const h = s.child ? 130 : 260;
      this.blasts.push({ x: s.x, y: s.y, radius: s.radius, life: 0.25, color: 'rgb(170, 200, 255)' });
      this.zaps.push({ points: [[s.x, s.y - h], [s.x + 12, s.y - h * 0.58], [s.x - 10, s.y - h * 0.27], [s.x, s.y]], life: 0.2, color: '#cfe3ff' });
      for (const d of this.live()) {
        if (Math.hypot(d.x - s.x, d.y - s.y) > s.radius + d.r) continue;
        this.strikeFoe(d, s.damage * (1 + s.attack.volt), s.attack, s.source, s.child ? '분열' : FORM_NAME.strike);
        // 낙뢰의 분열은 작은 낙뢰로 처리하므로 작은 탄은 만들지 않는다.
        this.effects({ ...this.hitFrom(s.attack, s.source, d, Math.atan2(d.y - s.y, d.x - s.x)), damage: s.damage, splitCount: 0, child: s.child }, d);
      }
      const n = s.attack.splitCount;
      if (!s.child && n > 0) {
        this.volley++;
        for (let k = 0; k < n; k++) {
          const ang = (k * Math.PI * 2) / n;
          const dist = s.radius * MINI_STRIKE_DIST;
          this.strikes.push({
            source: s.source,
            attack: s.attack,
            x: s.x + Math.cos(ang) * dist,
            y: s.y + Math.sin(ang) * dist,
            radius: s.radius * MINI_STRIKE_SIZE,
            t: MINI_STRIKE_DELAY,
            damage: s.damage * s.attack.splitCoef,
            child: true,
            volley: this.volley,
          });
        }
      }
    }
  }

  // 궤도: 공격이 똑바로 날아가는 대신 플레이어 주위를 돈다. 피해·분열 등은 평소 공격과 같고, 날아가는 길만 다르다.
  // 사거리는 도는 시간이 된다. 관통이 없으면 처음 맞힌 적에서 사라지는 대신 피해가 커지고,
  // 관통이 있으면 관통 수만큼 뚫고 계속 돈다(한 번 맞힌 적은 다시 맞히지 않음). 탄 수가 늘면 도는 구체도 늘어난다.
  private fireOrbit(a: AttackSpec, source: string): void {
    const n = a.count;
    const radius = ORBIT_RADIUS * (a.size / BASE_SIZE);
    const life = ORBIT_TIME * a.range;
    const damage = a.pierce > 0 ? a.damage : a.damage * ORBIT_SOLO_DAMAGE;
    for (let i = 0; i < n; i++) {
      const angle = (i * Math.PI * 2) / n;
      this.addProjectile({
        spec: a,
        source,
        // 플레이어 자리에서 나와 궤도로 퍼져 나간다.
        x: this.org.x,
        y: this.org.y,
        vx: 0,
        vy: 0,
        speed: a.speed,
        size: a.size,
        damage,
        life,
        maxLife: life,
        explodeRadius: a.explodeRadius,
        splitCount: a.splitCount,
        pierce: a.pierce,
        bounce: 0,
        homing: 0,
        hit: [],
        child: false,
        boomerang: null,
        outLeft: 0,
        bounced: false,
        age: 0,
        orbitAngle: angle,
        orbitRadius: radius,
        orbitFrom: 0,
        orbitOffset: 0,
      });
    }
  }

  // 화염방사: 플레이어 앞 짧은 부채꼴. 잠깐 동안 여러 번 피해를 주고, 명중 효과는 적마다 한 번만.
  private fireFlame(a: AttackSpec, offset: number, source: string): void {
    const target = this.aimAt(a);
    const aim = target ? Math.atan2(target.y - this.org.y, target.x - this.org.x) : 0;
    this.flames.push({ at: this.org, source, attack: a, angle: aim + offset, offset, life: FLAME_TIME, ticksLeft: FLAME_TICKS, nextTick: 0, effectsDone: new Set() });
  }

  private flameShape(a: AttackSpec): { length: number; half: number } {
    return { length: FLAME_LENGTH * a.range, half: FLAME_ANGLE + (FLAME_EXTRA / 2) * (a.count - 1) };
  }

  private updateFlames(dt: number): void {
    for (const f of this.flames) {
      const a = f.attack;
      const target = this.aimAt(a, f.at);
      if (target) f.angle = Math.atan2(target.y - f.at.y, target.x - f.at.x) + f.offset;
      f.life -= dt;
      f.nextTick -= dt;
      const { length, half } = this.flameShape(a);
      while (f.ticksLeft > 0 && f.nextTick <= 0) {
        f.ticksLeft--;
        f.nextTick += FLAME_TIME / FLAME_TICKS;
        for (const d of this.live()) {
          const dx = d.x - f.at.x;
          const dy = d.y - f.at.y;
          const dist = Math.hypot(dx, dy);
          if (dist > length + d.r) continue;
          const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - f.angle), Math.cos(Math.atan2(dy, dx) - f.angle)));
          if (dist > d.r && diff > half + Math.asin(Math.min(1, d.r / dist))) continue;
          const ignited = this.ignited(d);
          this.strikeFoe(d, a.damage * FLAME_TICK_DAMAGE * this.fireMul(d), a, f.source);
          if (ignited) this.fixedHit(d, f.source);
          else if (a.inferno) this.heat(d, FLAME_TIME / FLAME_TICKS, a.damage, f.source);
          if (f.effectsDone.has(d.id) || d.dead) continue;
          f.effectsDone.add(d.id);
          this.effects(this.hitFrom(a, f.source, d, Math.atan2(dy, dx)), d);
        }
      }
    }
    this.flames = this.flames.filter((f) => f.life > 0 || f.ticksLeft > 0);
  }

  // 투척 지뢰: 가까운 적부터 탄 수만큼 골라 그쪽으로 던진다. 짧게만 날아가므로 먼 적에게는 앞에 떨어진다.
  private throwMines(a: AttackSpec, aim: number, source: string): void {
    const picked: number[] = [];
    const reach = MINE_THROW * a.range;
    const offsets = this.offsets(a.count);
    for (let i = 0; i < a.count; i++) {
      const t = this.nearestFoe(this.org.x, this.org.y, picked, TARGET_RANGE * a.range);
      if (t) picked.push(t.id);
      const ang = t ? Math.atan2(t.y - this.org.y, t.x - this.org.x) : aim + offsets[i] * 2;
      const dist = t ? Math.min(reach, Math.hypot(t.x - this.org.x, t.y - this.org.y)) : reach;
      if (this.mines.length >= MAX_MINES) this.detonate(this.mines.shift()!);
      this.mines.push({
        source,
        attack: a,
        fx: this.org.x,
        fy: this.org.y,
        x: this.org.x + Math.cos(ang) * dist,
        y: this.org.y + Math.sin(ang) * dist,
        age: 0,
      });
    }
  }

  private updateMines(dt: number): void {
    const keep: Mine[] = [];
    for (const m of this.mines) {
      m.age += dt;
      const armed = m.age >= MINE_FLIGHT;
      const near = armed && this.live().some((d) => Math.hypot(d.x - m.x, d.y - m.y) <= MINE_TRIGGER + d.r);
      if (near || m.age >= MINE_FLIGHT + MINE_LIFE) this.detonate(m);
      else keep.push(m);
    }
    this.mines = keep;
  }

  private detonate(m: Mine): void {
    const a = m.attack;
    const radius = MINE_RADIUS * (a.size / BASE_SIZE);
    this.blasts.push({ x: m.x, y: m.y, radius, life: 0.3, color: 'rgb(255, 150, 70)' });
    let first = true;
    for (const d of this.live()) {
      if (Math.hypot(d.x - m.x, d.y - m.y) > radius + d.r) continue;
      this.strikeFoe(d, a.damage, a, m.source);
      // 분열은 처음 맞은 적 하나에서만 갈라진다(여럿이 한꺼번에 갈라지지 않게).
      this.effects({ ...this.hitFrom(a, m.source, d, Math.atan2(d.y - m.y, d.x - m.x)), splitCount: first ? a.splitCount : 0 }, d);
      first = false;
    }
  }

  // 터렛: 지금 선 자리에 설치되어 스스로 쏜다. 한 번에 MAX_TURRETS개까지만 있을 수 있다(오래된 것부터 사라짐).
  private placeTurret(a: AttackSpec, source: string): void {
    if (this.turrets.length >= MAX_TURRETS) this.turrets.shift();
    this.turrets.push({ source, attack: a, x: this.player.x, y: this.player.y, life: TURRET_TIME, nextTick: 0 });
  }

  private updateTurrets(dt: number): void {
    for (const t of this.turrets) {
      t.life -= dt;
      t.nextTick -= dt;
      while (t.nextTick <= 0 && t.life > 0) {
        t.nextTick += TURRET_TICK;
        const target = this.nearestFoe(t.x, t.y, [], TARGET_RANGE * t.attack.range);
        if (!target) continue;
        const angle = Math.atan2(target.y - t.y, target.x - t.x);
        this.volley++;
        this.shoot(t.attack, angle, t.source, [t.x, t.y]);
      }
    }
    this.turrets = this.turrets.filter((t) => t.life > 0);
  }

  // 충격파는 퍼지면서 고리에 닿은 적을 한 번씩 맞힌다. 관통·유도는 효과가 없다.
  private updateRings(dt: number): void {
    for (const ring of this.rings) {
      if (ring.delay > 0) {
        ring.delay -= dt;
        continue;
      }
      ring.r += (ring.maxR / SHOCK_TIME) * dt;
      for (const d of this.live()) {
        const band = d.r + ring.attack.size * 2;
        if (ring.hit.has(d.id) || Math.abs(Math.hypot(d.x - ring.x, d.y - ring.y) - ring.r) > band) continue;
        ring.hit.add(d.id);
        // 가까울수록 아프다: 최대 피해 범위(반경의 SHOCK_CLOSE) 안은 ×NEAR, 끝으로 갈수록 ×FAR까지 줄어든다.
        const k = Math.max(0, (ring.r / ring.maxR - SHOCK_CLOSE) / (1 - SHOCK_CLOSE));
        const mul = SHOCK_NEAR_DAMAGE + (SHOCK_FAR_DAMAGE - SHOCK_NEAR_DAMAGE) * Math.min(1, k);
        const a = { ...ring.attack, damage: ring.attack.damage * mul };
        this.strikeFoe(d, a.damage, a, ring.source);
        this.effects(this.hitFrom(a, ring.source, d, Math.atan2(d.y - ring.y, d.x - ring.x)), d);
      }
    }
    this.rings = this.rings.filter((ring) => ring.r < ring.maxR);
  }

  hitFrom(a: AttackSpec, source: string, d: Foe, angle: number): Hit {
    return {
      spec: a,
      source,
      damage: a.damage,
      x: d.x,
      y: d.y,
      angle,
      speed: a.speed,
      size: a.size,
      explodeRadius: a.explodeRadius,
      splitCount: a.splitCount,
      child: false,
    };
  }

  private updateBeams(dt: number): void {
    const all = this.live().map((d) => ({ x: d.x, y: d.y, r: d.r, id: d.id }));
    for (const b of this.beams) {
      const a = b.attack;
      const target = this.nearestFoe(b.at.x, b.at.y, [], TARGET_RANGE * a.range);
      const toTarget = target ? Math.atan2(target.y - b.at.y, target.x - b.at.x) : 0;
      const length = LASER_LENGTH * a.range;
      const turn = a.homing / a.speed;
      const from: Point = [b.at.x, b.at.y];
      b.life -= dt;
      b.path = laserPath(from, toTarget + b.offset, length, turn, all);
      const fork = forkPaths(b.path, all, a.size * 1.2, a.splitCount, length * BRANCH_LENGTH, turn);
      b.branches = fork?.branches ?? [];
      b.forkFrom = fork?.target.id ?? null;
      b.nextTick -= dt;
      while (b.ticksLeft > 0 && b.nextTick <= 0) {
        this.laserTick(b);
        b.ticksLeft--;
        b.nextTick += LASER_TIME / LASER_TICKS;
      }
    }
    this.beams = this.beams.filter((b) => b.life > 0 || b.ticksLeft > 0);
  }

  private laserTick(b: Beam): void {
    for (const d of this.live()) {
      const reach = d.r + b.attack.size * 1.2;
      if (distToPath(d.x, d.y, b.path) <= reach) this.laserHit(b, d, 1);
      for (const branch of b.branches) {
        if (d.dead) break;
        if (d.id !== b.forkFrom && distToPath(d.x, d.y, branch) <= reach) this.laserHit(b, d, BRANCH_DAMAGE);
      }
    }
  }

  // 틱마다 피해를 주지만, 폭발·화상 같은 명중 효과는 레이저 한 번에 적마다 한 번만 터진다.
  private laserHit(b: Beam, d: Foe, mul: number): void {
    const a = b.attack;
    this.strikeFoe(d, a.damage * LASER_TICK_DAMAGE * mul, a, b.source, mul === 1 ? FORM_NAME.laser : '분열');
    if (b.effectsDone.has(d.id) || d.dead) return;
    b.effectsDone.add(d.id);
    const hit = this.hitFrom(a, b.source, d, Math.atan2(d.y - b.at.y, d.x - b.at.x));
    // 레이저의 분열은 갈래로 처리했으므로 작은 탄은 만들지 않는다.
    this.effects({ ...hit, damage: a.damage * mul, splitCount: 0 }, d);
  }

  // 역탄: 플레이어에게 가까운 적일수록 아프고, 조준 거리 끝에서는 약하다.
  private closeMul(a: AttackSpec, d: Foe): number {
    if (a.closeShot <= 0) return 1;
    const t = Math.min(1, Math.hypot(d.x - this.player.x, d.y - this.player.y) / (TARGET_RANGE * a.range));
    return Math.max(MIN_MUL, 1 + a.closeShot * (CLOSE_NEAR - (CLOSE_NEAR + CLOSE_FAR) * t));
  }

  // 직접 맞힘: 적중으로 세고, 치명타·표식을 적용해 피해를 주고, 흡혈한다.
  strikeFoe(d: Foe, amount: number, a: AttackSpec, source: string, tag = FORM_NAME[a.form]): void {
    if (d.dead) return;
    amount *= this.closeMul(a, d);
    this.countHit(source);
    const crit = a.critChance > 0 && Math.random() < a.critChance;
    const dealt = this.damage(d, crit ? amount * 2 : amount, crit ? '#ffe066' : '#e8f4ff', source, tag, crit ? '#ffe066' : hitColor(a), crit);
    if (a.lifesteal > 0 && dealt > 0) this.hp = Math.min(this.maxHp, this.hp + dealt * a.lifesteal);
    if (a.executeAt > 0 && !d.dead && !d.boss && d.hp <= d.maxHp * a.executeAt) {
      this.floater(d.x, d.y - d.r - 10, '처형', '#ff9fb0');
      if (Number.isFinite(d.hp)) this.tallyAdd('처형', d.hp, source);
      this.hurtFoe(d, d.hp, source);
    }
  }

  // 명중 효과: 화상·독·표식·빙결·넉백·감전·잔불·폭발·분열.
  effects(h: Hit, d: Foe): void {
    const a = h.spec;
    const base = h.damage * this.closeMul(a, d);
    this.burn(d, base * a.burnCoef * (1 + a.infernoBurn), h.source, a.inferno > 0);
    if (a.inferno) {
      d.heatDamage = base;
      d.heatSource = h.source;
    }
    if (a.rot > 0) {
      d.rot = (d.rotUntil ?? 0) > this.time ? Math.max(d.rot ?? 0, a.rot) : a.rot;
      d.rotUntil = this.time + ROT_TIME;
    }
    if (a.weaken > 0) {
      d.weak = (d.weakUntil ?? 0) > this.time ? Math.max(d.weak ?? 0, a.weaken) : a.weaken;
      d.weakUntil = this.time + WEAK_TIME;
    }
    if (a.poisonCoef > 0) {
      d.poison.push({ dps: base * a.poisonCoef, until: this.time + POISON_TIME, source: h.source });
      if (d.poison.length > POISON_STACKS) d.poison.shift();
    }
    if (a.markCoef > 0) {
      d.mark = d.markUntil > this.time ? Math.max(d.mark, a.markCoef) : a.markCoef;
      d.markUntil = this.time + MARK_TIME;
    }
    if (a.slow > 0) {
      d.slow = d.slowUntil > this.time ? Math.max(d.slow, a.slow) : a.slow;
      d.slowUntil = this.time + SLOW_TIME;
    }
    if (a.knockback > 0 && !d.dead) {
      const push = a.knockback / Math.max(1, d.r / 13) / (d.boss ? 4 : 1);
      d.x = Math.min(Math.max(d.x + Math.cos(h.angle) * push, d.r), this.worldW - d.r);
      d.y = Math.min(Math.max(d.y + Math.sin(h.angle) * push, d.r), this.worldH - d.r);
    }
    if (a.shockCoef > 0) {
      // 맞은 적 근처의 다른 적 여럿(shockCount명)에게 튀고, 튄 적은 잠깐 기절한다(보스 제외).
      // 맞은 적과 튄 적은 잠깐 감전 상태(붕괴가 세는 상태이상). 뇌전 3개면 감전망에도 걸린다.
      d.shockedUntil = this.time + SHOCKED_TIME;
      const amount = base * a.shockCoef * (1 + a.volt);
      const net = (f: Foe) => {
        if (a.storm <= 0) return;
        const prev = (f.netUntil ?? 0) > this.time ? f.netDamage ?? 0 : 0;
        f.netUntil = this.time + NET_TIME;
        f.netDamage = Math.max(prev, base * NET_COEF * (1 + a.volt));
        f.netSource = h.source;
      };
      net(d);
      const skip = [d.id];
      for (let i = 0; i < Math.max(1, a.shockCount); i++) {
        const next = this.nearestFoe(d.x, d.y, skip, SHOCK_RANGE);
        if (!next) break;
        skip.push(next.id);
        this.damage(next, amount, '#bfe0ff', h.source, '감전');
        if (!next.boss) next.stunUntil = Math.max(next.stunUntil, this.time + SHOCK_STUN);
        next.shockedUntil = this.time + SHOCKED_TIME;
        net(next);
        this.zaps.push({ points: [[d.x, d.y], [(d.x + next.x) / 2 + 8, (d.y + next.y) / 2 - 8], [next.x, next.y]], life: 0.15, color: '#bfe0ff' });
      }
    }
    if (a.emberCoef > 0) {
      // 적 한 명당 잔불 바닥은 하나만: 다시 맞으면 그 적의 예전 바닥을 지우고 새 자리에 깐다.
      this.embers = this.embers.filter((e) => e.foe !== d.id);
      this.embers.push({
        foe: d.id,
        source: h.source,
        x: h.x,
        y: h.y,
        radius: EMBER_RADIUS * (h.size / BASE_SIZE),
        dps: base * a.emberCoef,
        life: EMBER_TIME,
        inferno: a.inferno > 0,
        heatDamage: base,
      });
    }
    // 폭발: 같은 적을 연타해도 그 적에게서는 EXPLODE_GAP초에 한 번만 터진다.
    if (h.explodeRadius > 0 && a.explodeCoef > 0 && this.time - (d.explodedAt ?? -Infinity) >= EXPLODE_GAP) {
      d.explodedAt = this.time;
      this.explode(h.x, h.y, h.explodeRadius, base * a.explodeCoef, h.source);
    }
    if (h.splitCount > 0 && !h.child) {
      this.volley++;
      // 갈라진 작은 탄은 형태를 따른다: 부메랑이면 잠깐 날아갔다 돌아오고, 궤도면 위성처럼 플레이어 주위를 돈다.
      const boomerang = a.form === 'boomerang';
      const orbit = a.form === 'orbit';
      const start = h.angle + Math.PI / 2;
      const speed = h.speed * 0.8;
      // 궤도의 작은 탄은 맞은 자리에서 출발해, 바깥 궤도(SPLIT_ORBIT_RADIUS)로 옮겨 가며 서로 고르게 벌어진다.
      const orbitRadius = SPLIT_ORBIT_RADIUS * (a.size / BASE_SIZE);
      const orbitStart = Math.atan2(h.y - this.player.y, h.x - this.player.x);
      const orbitFrom = Math.hypot(h.x - this.player.x, h.y - this.player.y);
      for (let i = 0; i < h.splitCount; i++) {
        const ang = start + (i * Math.PI * 2) / h.splitCount;
        const orbitAngle = orbit ? orbitStart : null;
        const life = orbit ? SPLIT_ORBIT_TIME : 0.6;
        this.addProjectile({
          spec: a,
          source: h.source,
          x: h.x,
          y: h.y,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          speed,
          size: h.size * 0.7,
          damage: base * a.splitCoef,
          life,
          maxLife: life,
          explodeRadius: h.explodeRadius * 0.6,
          splitCount: 0,
          pierce: boomerang ? Infinity : 0,
          bounce: 0,
          homing: boomerang || orbit ? 0 : a.homing,
          hit: [d.id],
          child: true,
          boomerang: boomerang ? 'out' : null,
          outLeft: SPLIT_BOOMERANG_OUT,
          bounced: false,
          age: 0,
          orbitAngle,
          orbitRadius,
          orbitFrom,
          orbitOffset: ((i + 1) * Math.PI * 2) / (h.splitCount + 1),
        });
      }
    }
  }

  // 걸린 상태이상: 화상·독·빙결·감전. 붕괴가 센다.
  statuses(d: Foe): { burn: boolean; poison: boolean; slow: boolean; shock: boolean } {
    return {
      burn: d.burnUntil > this.time,
      poison: d.poison.some((p) => p.until > this.time),
      slow: d.slowUntil > this.time,
      shock: (d.shockedUntil ?? 0) > this.time,
    };
  }

  // 붕괴: 받는 피해 배수 = 1 + 단계 값 × 걸린 상태이상 종류 수.
  rotMul(d: Foe): number {
    if ((d.rotUntil ?? 0) <= this.time || !d.rot) return 1;
    const n = Object.values(this.statuses(d)).filter(Boolean).length;
    return 1 + d.rot * n;
  }

  // 시너지 불바다 점화 중인지.
  private ignited(d: Foe): boolean {
    return (d.ignitedUntil ?? 0) > this.time;
  }

  // 받는 화염 피해(화염방사·화상·잔불) 배수: 점화 중이면 늘어난다.
  private fireMul(d: Foe): number {
    return this.ignited(d) ? 1 + INFERNO_TAKEN : 1;
  }

  // 불바다 화염 게이지를 올린다. 가득 차면 점화: 화염 폭발 한 번, 그 뒤 잠깐 받는 화염 피해 증가와 고정 피해.
  private heat(d: Foe, amount: number, damage: number, source: string): void {
    if (d.dead || this.ignited(d)) return;
    d.heat = (d.heat ?? 0) + amount;
    if (d.heat < INFERNO_GAUGE) return;
    d.heat = 0;
    d.ignitedUntil = this.time + INFERNO_TIME;
    d.fixedTick = 0;
    this.floater(d.x, d.y - d.r - 18, '불바다!', '#ff8a3c');
    this.blasts.push({ x: d.x, y: d.y, radius: INFERNO_BLAST_RADIUS, life: 0.4, color: 'rgb(255, 110, 40)' });
    for (const o of this.live()) {
      if (Math.hypot(o.x - d.x, o.y - d.y) <= INFERNO_BLAST_RADIUS + o.r) this.damage(o, damage * INFERNO_BLAST, '#ff7a3c', source, '불바다', '#ff7a3c', true);
    }
  }

  // 점화 중 화염 피해를 받을 때마다 들어가는 고정 피해(표식 같은 배수 없이 그대로).
  private fixedHit(d: Foe, source: string): void {
    if (d.dead) return;
    this.record('불바다', INFERNO_FIXED, source);
    if (this.showDamage) {
      this.floaters.push({ x: d.x + (Math.random() - 0.5) * 30, y: d.y - d.r - 14, text: `${INFERNO_FIXED}`, color: '#ffd08a', life: 0.6 });
    }
    this.hurtFoe(d, INFERNO_FIXED, source);
  }

  // 약한 화상이 센 화상의 시간을 늘리거나 피해 기록을 가져가지 않도록 입력마다 따로 둔다(버그 수정).
  private burn(d: Foe, dps: number, source: string, inferno = false): void {
    if (dps <= 0) return;
    const mine = d.burns.find((b) => b.source === source);
    if (mine) Object.assign(mine, { dps, until: this.time + BURN_TIME, inferno });
    else d.burns.push({ dps, until: this.time + BURN_TIME, source, inferno });
    this.settleBurn(d);
  }

  // 꺼진 화상을 지우고 가장 센 화상을 burnDps·burnSource·burnInferno에 둔다.
  private settleBurn(d: Foe): void {
    d.burns = d.burns.filter((b) => b.until > this.time);
    let top: Foe['burns'][number] | null = null;
    for (const b of d.burns) if (!top || b.dps > top.dps) top = b;
    d.burnDps = top?.dps ?? 0;
    d.burnSource = top?.source ?? '';
    d.burnInferno = top?.inferno ?? false;
    d.burnUntil = d.burns.reduce((t, b) => Math.max(t, b.until), 0);
  }

  private explode(x: number, y: number, radius: number, damage: number, source: string): void {
    if (radius <= 0) return;
    this.blasts.push({ x, y, radius, life: 0.25 });
    for (const o of this.live()) {
      if (Math.hypot(o.x - x, o.y - y) <= radius + o.r) this.damage(o, damage, '#ffb35c', source, '폭발');
    }
  }

  // 적중은 공격이 적에게 직접 닿은 횟수다. 폭발 범위 피해와 지속 피해는 적중이 아니다.
  private countHit(source: string): void {
    this.events.push({ source, hits: 1, damage: 0 });
  }

  private groupBy<T, K>(items: T[], key: (t: T) => K): T[][] {
    const m = new Map<K, T[]>();
    for (const t of items) {
      const k = key(t);
      const g = m.get(k);
      if (g) g.push(t);
      else m.set(k, [t]);
    }
    return [...m.values()];
  }

  // 가까운 것끼리 잇기: 각자 range 안에서 가장 가까운 k개와 줄로 잇는다(같은 줄은 한 번).
  private nearLinks<T extends { x: number; y: number }>(items: T[], range: number, k: number): [T, T][] {
    const links: [T, T][] = [];
    const seen = new Set<string>();
    items.forEach((f, i) => {
      const near = items
        .map((o, j) => ({ o, j, d: Math.hypot(o.x - f.x, o.y - f.y) }))
        .filter((e) => e.j !== i && e.d <= range)
        .sort((p, q) => p.d - q.d)
        .slice(0, k);
      for (const { o, j } of near) {
        const key = i < j ? `${i}:${j}` : `${j}:${i}`;
        if (seen.has(key)) continue;
        seen.add(key);
        links.push([f, o]);
      }
    });
    return links;
  }

  // 전류 줄(낙뢰): 함께 떨어진 낙뢰마다 ARC_RANGE 안의 가까운 낙뢰 ARC_LINKS개와 잇는다.
  private arcLinks(group: { x: number; y: number }[]): [Point, Point][] {
    return this.nearLinks(group, ARC_RANGE, ARC_LINKS).map(([p, q]) => [
      [p.x, p.y],
      [q.x, q.y],
    ]);
  }

  private arcDamage(d: Foe, amount: number, source: string): void {
    this.damage(d, amount, '#9fd4ff', source, '전류');
  }

  // 줄에 닿은 적마다 한 번씩 전기 피해. life > 0이면 잠깐 보이는 번개로 남긴다.
  private arcHit(links: [Point, Point][], amount: number, a: AttackSpec, source: string, life = 0): void {
    if (links.length === 0) return;
    const hit = new Set<number>();
    for (const [p, q] of links) {
      if (life > 0) this.zaps.push({ points: this.jagged(p, q), life, color: '#9fd4ff' });
      for (const d of this.live()) {
        if (hit.has(d.id) || distToPath(d.x, d.y, [p, q]) > d.r + ARC_WIDTH) continue;
        hit.add(d.id);
        this.arcDamage(d, amount * (1 + a.volt), source);
      }
    }
  }

  private jagged(p: Point, q: Point): Point[] {
    const n = Math.max(2, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 24));
    const nx = -(q[1] - p[1]);
    const ny = q[0] - p[0];
    const len = Math.hypot(nx, ny) || 1;
    const out: Point[] = [p];
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const j = (Math.random() * 2 - 1) * 7;
      out.push([p[0] + (q[0] - p[0]) * t + (nx / len) * j, p[1] + (q[1] - p[1]) * t + (ny / len) * j]);
    }
    out.push(q);
    return out;
  }

  // 감전망: 그물에 걸린 적마다 가까운 다른 그물 적(NET_LINKS명, NET_RANGE 안)과 줄로 잇는다.
  // NET_TICK초마다 줄에 닿은 적(이어진 적 포함)에게 한 번씩 피해. 혼자면 줄이 없다.
  private updateNets(dt: number): void {
    const caught = this.foes.filter((f) => !f.dead && !f.submerged && (f.netUntil ?? 0) > this.time);
    const links = this.nearLinks(caught, NET_RANGE, NET_LINKS);
    this.nets = links.map(([p, q]) => [[p.x, p.y], [q.x, q.y]]);
    if (links.length === 0) {
      this.netClock = 0;
      return;
    }
    this.netClock += dt;
    if (this.netClock < NET_TICK) return;
    this.netClock -= NET_TICK;
    const hit = new Set<number>();
    for (const [p, q] of links) {
      const amount = Math.max(p.netDamage ?? 0, q.netDamage ?? 0);
      const source = p.netSource ?? q.netSource ?? '';
      for (const d of this.live()) {
        if (hit.has(d.id) || distToPath(d.x, d.y, [[p.x, p.y], [q.x, q.y]]) > d.r + 4) continue;
        hit.add(d.id);
        this.damage(d, amount, '#c8b4ff', source, '감전망');
      }
    }
  }

  // 전류 줄(투사체): 같은 입력의 탄을 쏜 순서대로 잇는다. 한 번에 여러 발(산탄 등)은 부채꼴 순서로 잇고,
  // 앞 발사와는 가장 가까운 탄끼리 잇는다. 가장 최근 발사의 탄은 플레이어와 이어져 있다가, 다음 탄이 나오면 그 탄과 이어진다.
  // 거리 제한은 없다(탄은 날아갈 수 있는 거리가 정해져 있다).
  private chainLinks(group: Projectile[]): [Point, Point][] {
    const pt = (p: { x: number; y: number }): Point => [p.x, p.y];
    const volleys = this.groupBy(group, (p) => p.volley ?? 0).sort((a, b) => (a[0].volley ?? 0) - (b[0].volley ?? 0));
    const out: [Point, Point][] = [];
    const closest = (from: { x: number; y: number }, list: Projectile[]) =>
      list.reduce((a, b) => (Math.hypot(b.x - from.x, b.y - from.y) < Math.hypot(a.x - from.x, a.y - from.y) ? b : a));
    volleys.forEach((v, i) => {
      for (let k = 1; k < v.length; k++) out.push([pt(v[k - 1]), pt(v[k])]);
      if (i === 0) return;
      // 앞 발사와는 가장 가까운 한 쌍을 잇는다.
      let best: [Projectile, Projectile] = [volleys[i - 1][0], v[0]];
      let bestD = Infinity;
      for (const a of volleys[i - 1]) {
        const b = closest(a, v);
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < bestD) [bestD, best] = [d, [a, b]];
      }
      out.push([pt(best[0]), pt(best[1])]);
    });
    const newest = volleys[volleys.length - 1];
    if (newest) out.push([pt(this.player), pt(closest(this.player, newest))]);
    return out;
  }

  // 전류(투사체): 같은 입력에서 나간 탄끼리 줄을 잇고(chainLinks), ARC_TICK초마다 줄에 닿은 적에게 피해.
  private updateArcs(dt: number): void {
    const groups = this.groupBy(this.projectiles.filter((p) => p.spec.arcCoef > 0), (p) => p.source);
    this.arcs = groups.flatMap((g) => this.chainLinks(g));
    if (this.arcs.length === 0) {
      this.arcClock = 0;
      return;
    }
    this.arcClock += dt;
    if (this.arcClock < ARC_TICK) return;
    this.arcClock -= ARC_TICK;
    for (const g of groups) {
      const p = g.reduce((a, b) => (b.damage > a.damage ? b : a));
      this.arcHit(this.chainLinks(g), p.damage * p.spec.arcCoef, p.spec, p.source);
    }
  }

  // 투사체 목록을 도는 중에도 새 투사체가 생기므로(분열) 대기열에 모았다가 프레임 끝에 합친다.
  private addProjectile(p: Projectile): void {
    p.volley = this.volley;
    p.at ??= this.org;
    this.spawned.push(p);
  }

  private moveProjectiles(dt: number): void {
    const margin = 40;
    this.projectiles = this.projectiles.filter((p) => {
      p.age += dt;
      const age = Math.min(1, p.age / p.maxLife);
      // 궤도는 날아가면서 빨라지는 가속탄 효과를 받지 않는다(제자리를 돈다).
      const boost = p.orbitAngle !== null ? 1 : 1 + p.spec.accelShot * age;
      if (p.orbitAngle !== null) {
        // 궤도: 평소처럼 날아가지 않고 플레이어를 중심으로 돈다. 효과·피해는 평소 공격과 같다.
        p.orbitAngle += ORBIT_SPEED * dt;
        const t = Math.min(1, p.age / ORBIT_SETTLE);
        const e = 1 - (1 - t) * (1 - t);
        const r = p.orbitFrom + (p.orbitRadius - p.orbitFrom) * e;
        const ang = p.orbitAngle + p.orbitOffset * e;
        const at = p.at ?? this.player;
        p.x = at.x + Math.cos(ang) * r;
        p.y = at.y + Math.sin(ang) * r;
      } else {
        if (p.boomerang) {
          if (p.age > BOOMERANG_MAX_AGE) return false;
          p.life = Math.max(p.life, 0.05);
          if (p.boomerang === 'out' && (p.outLeft -= dt) <= 0) this.turnBack(p);
        }
        if (p.boomerang === 'back') {
          const dx = (p.at ?? this.player).x - p.x;
          const dy = (p.at ?? this.player).y - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist < PLAYER_RADIUS + p.size) return false;
          p.vx = (dx / dist) * p.speed;
          p.vy = (dy / dist) * p.speed;
        } else if (p.homing > 0) this.steer(p, dt);
        p.x += p.vx * boost * dt;
        p.y += p.vy * boost * dt;
      }
      p.life -= dt;
      const hit = this.foes.find(
        (d) => !d.dead && !d.submerged && !p.hit.includes(d.id) && Math.hypot(d.x - p.x, d.y - p.y) <= d.r + p.size,
      );
      if (hit) {
        const damage = p.damage * boost;
        this.strikeFoe(hit, damage, p.spec, p.source, p.child ? '분열' : FORM_NAME[p.spec.form]);
        // 전류: 탄은 줄 끝에 있으므로 맞은 적도 줄 피해를 한 번 받는다.
        if (p.spec.arcCoef > 0) this.arcDamage(hit, p.damage * p.spec.arcCoef * (1 + p.spec.volt), p.source);
        this.effects(
          {
            spec: p.spec,
            source: p.source,
            damage,
            x: p.x,
            y: p.y,
            angle: Math.atan2(p.vy, p.vx),
            speed: p.speed,
            size: p.size,
            explodeRadius: p.explodeRadius,
            splitCount: p.splitCount,
            child: p.child,
          },
          hit,
        );
        p.hit.push(hit.id);
        if (p.boomerang === 'out') {
          // 부메랑 + 튕김: 다음 적에게 방향을 바꾸고, 튕김을 다 쓰거나 다음 적이 없으면 돌아온다.
          if (p.bounce > 0) {
            const next = this.nearestFoe(p.x, p.y, p.hit, BOUNCE_RANGE);
            if (next) {
              p.bounce--;
              p.bounced = true;
              p.damage *= BOUNCE_FALLOFF;
              const dist = Math.hypot(next.x - p.x, next.y - p.y);
              const ang = Math.atan2(next.y - p.y, next.x - p.x);
              p.vx = Math.cos(ang) * p.speed;
              p.vy = Math.sin(ang) * p.speed;
              p.outLeft = Math.max(p.outLeft, dist / p.speed + 0.1);
            } else this.turnBack(p);
          } else if (p.bounced) this.turnBack(p);
        } else if (p.boomerang === 'back') {
          // 돌아오는 길에는 모두 뚫고 지나간다.
        } else if (p.pierce > 0) p.pierce--;
        else if (p.bounce > 0) {
          // 튕김: 다음으로 가까운 적에게 방향을 바꾼다. 없으면 사라진다.
          const next = this.nearestFoe(p.x, p.y, p.hit, BOUNCE_RANGE);
          if (!next) return false;
          p.bounce--;
          p.damage *= BOUNCE_FALLOFF;
          const ang = Math.atan2(next.y - p.y, next.x - p.x);
          p.vx = Math.cos(ang) * p.speed;
          p.vy = Math.sin(ang) * p.speed;
          p.life = Math.max(p.life, p.maxLife * 0.5);
        } else return false;
      }
      return p.life > 0 && this.inWorld(p.x, p.y, margin);
    });
    for (const p of this.spawned) {
      if (this.projectiles.length >= MAX_PROJECTILES) this.projectiles.shift();
      this.projectiles.push(p);
    }
    this.spawned = [];
  }

  // 부메랑을 돌아오게 한다. 돌아오는 길에 같은 적을 다시 맞힐 수 있다.
  private turnBack(p: Projectile): void {
    p.boomerang = 'back';
    p.hit = [];
  }

  private steer(p: Projectile, dt: number): void {
    const target = this.nearestFoe(p.x, p.y, p.hit);
    if (!target) return;
    const cur = Math.atan2(p.vy, p.vx);
    const want = Math.atan2(target.y - p.y, target.x - p.x);
    const diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
    const turn = Math.max(-p.homing * dt, Math.min(p.homing * dt, diff));
    p.vx = Math.cos(cur + turn) * p.speed;
    p.vy = Math.sin(cur + turn) * p.speed;
  }

  // 피해를 주고, 실제로 깎은 체력을 돌려준다(흡혈용). 표식이 있으면 더 아프다.
  // tag: 피해 기록(테스트 모드)에 어떤 파츠의 피해로 셀지.
  damage(d: Foe, amount: number, color: string, source: string, tag: string, spark = color, big = false): number {
    if (d.dead) return 0;
    // 보호막 변이: 처음 맞는 공격을 막는다(지속 피해는 막지 않는다).
    if (d.shield > 0) {
      d.shield--;
      d.flash = 0.1;
      if (this.showDamage) this.floaters.push({ x: d.x, y: d.y - d.r - 8, text: '막음', color: '#8fd3ff', life: 0.6 });
      return 0;
    }
    if (d.markUntil > this.time) amount *= 1 + d.mark;
    amount *= this.rotMul(d);
    this.record(tag, amount, source);
    d.flash = 0.1;
    if (big || this.time - d.sparkAt >= SPARK_GAP) {
      d.sparkAt = this.time;
      const dir = Math.atan2(d.y - this.player.y, d.x - this.player.x);
      this.vfx.hit(d.x - Math.cos(dir) * d.r * 0.6, d.y - Math.sin(dir) * d.r * 0.6, dir, spark, big);
    }
    if (this.showDamage) {
      this.floaters.push({
        x: d.x + (Math.random() - 0.5) * 40,
        y: d.y - d.r - 6 - Math.random() * 16,
        text: amount >= 10 ? Math.round(amount).toString() : amount.toFixed(1),
        color,
        life: 0.7,
      });
    }
    const before = Math.max(0, d.hp);
    this.hurtFoe(d, amount, source);
    return before === Infinity ? amount : before - Math.max(0, d.hp);
  }

  // source: 피해를 준 입력 칸. 그 와이어의 흡혈·황금 인챈트가 처치에 반응한다(지속 피해 처치는 세지 않는다).
  private hurtFoe(d: Foe, amount: number, source?: string): void {
    d.hp -= amount;
    if (d.hp <= 0 && !d.dead) {
      d.dead = true;
      this.kills++;
      this.director.onKill?.(d, this);
      this.skill?.onKill();
      if (source) this.killEnchants(d, source);
    }
  }

  private killEnchants(d: Foe, source: string): void {
    const [r, c] = source.split(',').map(Number);
    const ench = this.board.enchantsOn({ r, c });
    const leech = ench.filter((e) => e === 'leech').length * ENCHANT.leech;
    const gold = ench.filter((e) => e === 'golden').length * ENCHANT.golden;
    if (leech > 0 && this.hp > 0) this.hp = Math.min(this.maxHp, this.hp + leech);
    if (gold > 0) {
      this.onEnchantGold(gold);
      this.floater(d.x, d.y - d.r - 16, `+${gold}`, '#ffd76a');
    }
  }

  // 화상·독·잔불 같은 지속 피해. 적중이 아니라 피해로만 센다.
  private tickDots(dt: number): void {
    for (const d of this.live()) {
      // 재생 변이.
      if (this.field.regen > 0 && Number.isFinite(d.maxHp) && d.hp < d.maxHp) d.hp = Math.min(d.maxHp, d.hp + d.maxHp * this.field.regen * dt);
      // 화염(화상·잔불)과 독을 따로 모은다. 화염은 불바다 점화 중 더 아프다.
      let fire = 0;
      let poison = 0;
      // 피해 기록용: [이름표, 초당 피해(배수 전), 입력].
      const parts: [string, number, string][] = [];
      let source = '';
      let heated = false;
      let heatDamage = 0;
      let heatSource = '';
      this.settleBurn(d);
      if (d.burnUntil > this.time) {
        fire += d.burnDps;
        parts.push(['화상', d.burnDps, d.burnSource]);
        source = d.burnSource;
        if (d.burnInferno) {
          heated = true;
          heatDamage = d.heatDamage ?? 0;
          heatSource = d.heatSource ?? d.burnSource;
        }
      }
      if (d.poison.length > 0) {
        d.poison = d.poison.filter((p) => p.until > this.time);
        for (const p of d.poison) {
          poison += p.dps;
          parts.push(['독', p.dps, p.source]);
          source = p.source;
        }
      }
      // 잔불 바닥이 겹쳐도 가장 센 바닥 하나만 태운다(버그 수정: 뭉친 적에게 바닥 수만큼 쌓이던 것).
      let ember: Ember | null = null;
      for (const e of this.embers) {
        if (Math.hypot(d.x - e.x, d.y - e.y) <= e.radius + d.r && (!ember || e.dps > ember.dps)) ember = e;
      }
      if (ember) {
        fire += ember.dps;
        parts.push(['잔불', ember.dps, ember.source]);
        source = ember.source;
        if (ember.inferno) {
          heated = true;
          heatDamage = ember.heatDamage;
          heatSource = ember.source;
        }
      }
      if (heated) this.heat(d, dt, heatDamage, heatSource);
      else if (d.heat) d.heat = Math.max(0, d.heat - INFERNO_DECAY * dt);
      if (fire > 0 && this.ignited(d)) {
        d.fixedTick = (d.fixedTick ?? 0) - dt;
        if (d.fixedTick <= 0) {
          d.fixedTick += INFERNO_TICK;
          this.fixedHit(d, source);
        }
      }
      const dps = (fire * this.fireMul(d) + poison) * this.rotMul(d);
      if (dps <= 0 || d.dead) continue;
      const amount = dps * dt;
      // 피해 기록은 화상·잔불·독과 그 입력으로 나눠 센다.
      const k = this.rotMul(d) * dt;
      const fm = this.fireMul(d);
      for (const [tag, v, src] of parts) this.record(tag, v * (tag === '독' ? 1 : fm) * k, src);
      this.hurtFoe(d, amount);
      d.burnShown += amount;
      if (d.burnShown >= 3 && this.showDamage) {
        this.floaters.push({
          x: d.x + (Math.random() - 0.5) * 24,
          y: d.y - d.r - 6,
          text: d.burnShown.toFixed(1),
          color: '#ff6b4a',
          life: 0.6,
        });
        d.burnShown = 0;
      }
    }
    for (const e of this.embers) e.life -= dt;
    this.embers = this.embers.filter((e) => e.life > 0);
  }

  private tickVisuals(dt: number): void {
    for (const d of this.foes) d.flash = Math.max(0, d.flash - dt);
    this.blasts = this.blasts.filter((b) => (b.life -= dt) > 0);
    this.zaps = this.zaps.filter((z) => (z.life -= dt) > 0);
    this.slashes = this.slashes.filter((s) => (s.life -= dt) > 0);
    this.vfx.update(dt);
    this.floaters = this.floaters.filter((f) => {
      f.y -= 40 * dt;
      return (f.life -= dt) > 0;
    });
    const cutoff = this.time - DPS_WINDOW;
    while (this.damageLog.length > 0 && this.damageLog[0].t < cutoff) this.damageLog.shift();
  }

  // 피해 하나를 DPS·입력 발동(피해 누적)·피해 기록에 넣는다.
  private record(tag: string, amount: number, source: string): void {
    this.damageLog.push({ t: this.time, amount });
    this.events.push({ source, hits: 0, damage: amount });
    this.tallyAdd(tag, amount, source);
  }

  private tallyAdd(tag: string, amount: number, source: string): void {
    let m = this.tally.get(source);
    if (!m) this.tally.set(source, (m = new Map()));
    m.set(tag, (m.get(tag) ?? 0) + amount);
    this.tallyLog.push({ t: this.time, source, tag, amount });
  }

  resetTally(): void {
    this.tally.clear();
    this.tallyLog = [];
    this.tallyFrom = this.time;
  }

  // 입력 칸 이름: 그 칸의 입력 파츠 이름. 같은 입력이 여럿이면 칸 위치를 붙인다. 지금 판에 없으면 (빠짐).
  private inputName(source: string): string {
    const [r, c] = source.split(',').map(Number);
    const part = Number.isFinite(r) && Number.isFinite(c) ? this.board.get(r, c) : null;
    if (part?.kind !== 'input') return '(판에서 빠진 입력)';
    const same = this.board.inputs().filter((cell) => this.board.get(cell.r, cell.c)?.id === part.id).length;
    return same > 1 ? `${part.name} (${r + 1}행 ${c + 1}열)` : part.name;
  }

  // 입력별 피해, 그 안에서 파츠별 피해. 총 피해·비율·최근 DPS_WINDOW초 초당 피해, 큰 순.
  // 입력의 비율은 전체 중, 파츠의 비율은 그 입력 안에서.
  damageByInput(): DamageRow[] {
    const cutoff = this.time - DPS_WINDOW;
    while (this.tallyLog.length > 0 && this.tallyLog[0].t < cutoff) this.tallyLog.shift();
    const recent = new Map<string, number>();
    for (const e of this.tallyLog) {
      recent.set(e.source, (recent.get(e.source) ?? 0) + e.amount);
      recent.set(`${e.source}|${e.tag}`, (recent.get(`${e.source}|${e.tag}`) ?? 0) + e.amount);
    }
    const window = Math.max(1e-9, Math.min(DPS_WINDOW, this.time - this.tallyFrom));
    const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
    const all = [...this.tally.values()].reduce((a, m) => a + sum(m), 0);
    return [...this.tally.entries()]
      .map(([source, m]) => {
        const total = sum(m);
        const parts = [...m.entries()]
          .map(([tag, v]) => ({ name: tag, total: v, share: total > 0 ? v / total : 0, dps: (recent.get(`${source}|${tag}`) ?? 0) / window }))
          .sort((a, b) => b.total - a.total);
        return { name: this.inputName(source), total, share: all > 0 ? total / all : 0, dps: (recent.get(source) ?? 0) / window, parts };
      })
      .sort((a, b) => b.total - a.total);
  }

  // 테스트 모드 화면 왼쪽 위에 피해 기록 표를 그린다. 입력 줄 아래에 그 입력의 파츠 줄을 들여 쓴다.
  drawTally(g: CanvasRenderingContext2D, x: number, y: number): void {
    const groups = this.damageByInput();
    if (groups.length === 0) return;
    const fmt = (v: number) => (v >= 1000 ? Math.round(v).toLocaleString('ko-KR') : v >= 10 ? Math.round(v).toString() : v.toFixed(1));
    const rows: { row: { name: string; total: number; share: number; dps: number }; head: boolean }[] = [];
    for (const gr of groups) {
      rows.push({ row: gr, head: true });
      for (const p of gr.parts) rows.push({ row: p, head: false });
    }
    g.save();
    const lineH = 16;
    const w = 236;
    g.fillStyle = 'rgba(6, 14, 24, 0.72)';
    g.fillRect(x - 6, y - 13, w, lineH * (rows.length + 1) + 8);
    g.font = '12px system-ui, sans-serif';
    g.textAlign = 'left';
    g.fillStyle = '#8fb3c9';
    g.fillText('피해 기록', x, y);
    g.textAlign = 'right';
    g.fillText('총 피해', x + 120, y);
    g.fillText('비율', x + 164, y);
    g.fillText('초당', x + 220, y);
    rows.forEach(({ row, head }, i) => {
      const ry = y + lineH * (i + 1);
      g.font = head ? 'bold 12px system-ui, sans-serif' : '12px system-ui, sans-serif';
      g.fillStyle = head ? '#4fe3ff' : '#e8f4ff';
      g.textAlign = 'left';
      g.fillText(head ? row.name : `  ${row.name}`, x + (head ? 0 : 8), ry);
      g.textAlign = 'right';
      g.fillText(fmt(row.total), x + 120, ry);
      g.fillText(`${Math.round(row.share * 100)}%`, x + 164, ry);
      g.fillText(fmt(row.dps), x + 220, ry);
    });
    g.restore();
  }

  dps(): number {
    const total = this.damageLog.reduce((s, e) => s + e.amount, 0);
    return total / Math.max(1, Math.min(DPS_WINDOW, this.time));
  }

  // 주인공: 스프라이트를 불러왔으면 걷기·공격·서 있기 프레임을, 아니면 원을 그린다.
  private drawPlayer(g: CanvasRenderingContext2D): void {
    // 걷는 중에는 걷기 시트, 서서 쏠 때는 공격 프레임, 그 밖에는 공격 첫 프레임(서 있기).
    const W = WALK_SHEET;
    const A = ACTION_SHEET;
    let S: Sheet;
    let frame: number;
    if (this.walking) {
      S = W;
      frame = W.walk.start + (Math.floor(this.walkTime * W.walk.fps) % W.walk.count);
    } else {
      S = A;
      frame = A.attack.start + (this.attackTime >= 0 ? Math.min(A.attack.count - 1, Math.floor(this.attackTime * A.attack.fps)) : 0);
    }
    const sheet = sheetImage(S);
    if (!sheet) {
      g.fillStyle = '#4fe3ff';
      g.beginPath();
      g.arc(this.player.x, this.player.y, PLAYER_RADIUS, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#e8fbff';
      g.lineWidth = 2;
      g.stroke();
      return;
    }
    const k = PLAYER_DRAW_HEIGHT / S.bodyHeight;
    const sx = (frame % S.columns) * S.frame;
    const sy = Math.floor(frame / S.columns) * S.frame;
    // 발밑 그림자
    g.fillStyle = 'rgba(0, 0, 0, 0.35)';
    g.beginPath();
    g.ellipse(this.player.x, this.player.y + (S.footY - S.centerY) * k, 14, 4, 0, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.translate(this.player.x, this.player.y);
    g.scale(this.facing * S.faces * k, k);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(sheet, sx, sy, S.frame, S.frame, -S.centerX, -S.centerY, S.frame, S.frame);
    g.restore();
  }

  projectileCount(): number {
    return this.projectiles.length;
  }

  // 지금 플레이어 주위를 도는 탄들의 플레이어로부터의 거리(테스트·확인용).
  orbitDistances(): number[] {
    return this.projectiles
      .filter((p) => p.orbitAngle !== null)
      .map((p) => Math.hypot(p.x - this.player.x, p.y - this.player.y));
  }

  turretCount(): number {
    return this.turrets.length;
  }

  render(): void {
    const g = this.ctx;
    g.fillStyle = '#050d1a';
    g.fillRect(0, 0, this.w, this.h);
    g.save();
    const [sx, sy] = this.vfx.shakeOffset();
    g.translate(-this.cam.x + sx, -this.cam.y + sy);

    g.fillStyle = '#0a1628';
    g.fillRect(0, 0, this.worldW, this.worldH);
    g.strokeStyle = 'rgba(80, 200, 230, 0.07)';
    g.lineWidth = 1;
    const x0 = Math.max(0, Math.floor(this.cam.x / 40) * 40);
    const y0 = Math.max(0, Math.floor(this.cam.y / 40) * 40);
    const x1 = Math.min(this.worldW, this.cam.x + this.w);
    const y1 = Math.min(this.worldH, this.cam.y + this.h);
    for (let x = x0; x <= x1; x += 40) {
      g.beginPath();
      g.moveTo(x, Math.max(0, this.cam.y));
      g.lineTo(x, y1);
      g.stroke();
    }
    for (let y = y0; y <= y1; y += 40) {
      g.beginPath();
      g.moveTo(Math.max(0, this.cam.x), y);
      g.lineTo(x1, y);
      g.stroke();
    }

    for (const e of this.embers) {
      g.fillStyle = `rgba(255, 110, 50, ${0.15 + 0.15 * Math.min(1, e.life)})`;
      g.beginPath();
      g.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
      g.fill();
    }
    for (const s of this.strikes) {
      g.strokeStyle = 'rgba(170, 200, 255, 0.7)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(s.x, s.y, s.radius * (1 - s.t / STRIKE_DELAY) + 4, 0, Math.PI * 2);
      g.stroke();
    }

    this.director.drawBack?.(g, this);
    for (const d of this.foes) this.director.drawFoe(g, d, this);
    // 보호막 변이: 막을 공격이 남은 적은 파란 테두리.
    g.strokeStyle = 'rgba(143, 211, 255, 0.9)';
    g.lineWidth = 2;
    for (const d of this.foes) {
      if (d.dead || d.submerged || d.shield <= 0) continue;
      g.beginPath();
      g.arc(d.x, d.y, d.r + 4, 0, Math.PI * 2);
      g.stroke();
    }
    for (const d of this.foes) {
      if (d.submerged) continue;
      if (d.poison.length > 0) {
        g.fillStyle = '#9be36a';
        for (let i = 0; i < d.poison.length; i++) g.fillRect(d.x - d.r + i * 5, d.y + d.r + 3, 3, 3);
      }
      if (d.markUntil > this.time) {
        g.strokeStyle = '#ff9fb0';
        g.lineWidth = 1.5;
        g.strokeRect(d.x - d.r - 4, d.y - d.r - 4, (d.r + 4) * 2, (d.r + 4) * 2);
      }
      if (d.slowUntil > this.time) {
        g.strokeStyle = '#9fdcff';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(d.x, d.y, d.r + 5, 0, Math.PI * 2);
        g.stroke();
      }
      // 불바다: 적 오른쪽 위 도넛 모양 화염 게이지. 점화 중에는 남은 시간을 보여 주고 적 둘레가 일렁인다.
      const ignited = this.ignited(d);
      if ((d.heat ?? 0) > 0 || ignited) {
        const cx = d.x + d.r + 11;
        const cy = d.y - d.r - 4;
        const frac = ignited ? ((d.ignitedUntil ?? 0) - this.time) / INFERNO_TIME : (d.heat ?? 0) / INFERNO_GAUGE;
        const flick = 0.5 + 0.5 * Math.sin(this.time * 18 + d.id);
        g.lineWidth = 4;
        g.strokeStyle = 'rgba(50, 20, 8, 0.85)';
        g.beginPath();
        g.arc(cx, cy, 8, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = ignited ? `rgb(255, ${Math.round(70 + 60 * flick)}, 30)` : '#ffa040';
        g.beginPath();
        g.arc(cx, cy, 8, -Math.PI / 2, -Math.PI / 2 + Math.min(1, frac) * Math.PI * 2);
        g.stroke();
        if (ignited) {
          g.strokeStyle = `rgba(255, ${Math.round(110 + 80 * flick)}, 40, 0.9)`;
          g.lineWidth = 3;
          g.beginPath();
          g.arc(d.x, d.y, d.r + 4 + flick * 3, 0, Math.PI * 2);
          g.stroke();
        }
      }
      // 붕괴: 적 왼쪽 위에 상태이상 4칸(화상·독·빙결·감전). 걸린 것만 밝다.
      if ((d.rotUntil ?? 0) > this.time) {
        const st = this.statuses(d);
        const pips: [boolean, string][] = [[st.burn, '255, 107, 74'], [st.poison, '155, 227, 106'], [st.slow, '159, 220, 255'], [st.shock, '255, 227, 107']];
        g.fillStyle = 'rgba(20, 10, 30, 0.8)';
        g.fillRect(d.x - d.r - 18, d.y - d.r - 14, 15, 15);
        pips.forEach(([on, rgb], i) => {
          g.fillStyle = `rgba(${rgb}, ${on ? 1 : 0.2})`;
          g.fillRect(d.x - d.r - 17 + (i % 2) * 7, d.y - d.r - 13 + Math.floor(i / 2) * 7, 6, 6);
        });
      }
      // 약화: 발밑에 보라색 아래 화살표.
      if ((d.weakUntil ?? 0) > this.time) {
        g.fillStyle = '#c49bff';
        g.beginPath();
        g.moveTo(d.x + d.r + 2, d.y - 4);
        g.lineTo(d.x + d.r + 10, d.y - 4);
        g.lineTo(d.x + d.r + 6, d.y + 3);
        g.closePath();
        g.fill();
      }
      // 기절: 머리 위에 노란 번개 표시.
      if (d.stunUntil > this.time) {
        g.strokeStyle = '#ffe36b';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(d.x - 5, d.y - d.r - 12);
        g.lineTo(d.x + 1, d.y - d.r - 7);
        g.lineTo(d.x - 2, d.y - d.r - 5);
        g.lineTo(d.x + 5, d.y - d.r);
        g.stroke();
      }
    }

    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#9ff6ff';
    const line = (pts: Point[]) => {
      if (pts.length < 2) return;
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (const [x, y] of pts.slice(1)) g.lineTo(x, y);
      g.stroke();
    };
    for (const b of this.beams) {
      g.globalAlpha = Math.max(0.3, b.life / LASER_TIME);
      g.lineWidth = b.attack.size * 2.4;
      line(b.path);
      g.lineWidth = b.attack.size * 1.6;
      for (const branch of b.branches) line(branch);
    }
    for (const z of this.zaps) {
      g.globalAlpha = Math.min(1, z.life / 0.15);
      g.strokeStyle = z.color;
      g.lineWidth = 3;
      line(z.points);
    }
    g.globalAlpha = 0.85;
    g.strokeStyle = '#9fd4ff';
    g.lineWidth = 2;
    for (const [p, q] of this.arcs) line(this.jagged(p, q));
    g.strokeStyle = '#c8b4ff';
    for (const [p, q] of this.nets) line(this.jagged(p, q));
    g.globalAlpha = 1;
    g.lineCap = 'butt';
    g.lineJoin = 'miter';

    for (const s of this.slashes) {
      g.fillStyle = `rgba(200, 245, 255, ${0.35 * (s.life / 0.18)})`;
      g.beginPath();
      g.moveTo(s.x, s.y);
      g.arc(s.x, s.y, s.radius, s.angle - s.width / 2, s.angle + s.width / 2);
      g.closePath();
      g.fill();
    }
    for (const au of this.auras) {
      g.fillStyle = `rgba(120, 230, 255, ${0.12 + 0.1 * (au.life / AURA_TIME)})`;
      g.strokeStyle = 'rgba(120, 230, 255, 0.6)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(au.at.x, au.at.y, au.radius, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }

    for (const f of this.flames) {
      if (f.life <= 0) continue;
      const { length, half } = this.flameShape(f.attack);
      const { x, y } = f.at;
      const grad = g.createRadialGradient(x, y, 4, x, y, length);
      const k = Math.min(1, f.life / FLAME_TIME + 0.3);
      grad.addColorStop(0, `rgba(255, 240, 160, ${0.55 * k})`);
      grad.addColorStop(0.5, `rgba(255, 140, 50, ${0.45 * k})`);
      grad.addColorStop(1, 'rgba(255, 70, 30, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(x, y);
      g.arc(x, y, length, f.angle - half, f.angle + half);
      g.closePath();
      g.fill();
    }

    for (const m of this.mines) {
      const t = Math.min(1, m.age / MINE_FLIGHT);
      const mx = m.fx + (m.x - m.fx) * t;
      const my = m.fy + (m.y - m.fy) * t - Math.sin(t * Math.PI) * 30;
      if (t >= 1) {
        g.strokeStyle = 'rgba(255, 150, 70, 0.25)';
        g.lineWidth = 1;
        g.beginPath();
        g.arc(m.x, m.y, MINE_TRIGGER, 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = '#5a6470';
      g.beginPath();
      g.arc(mx, my, 7, 0, Math.PI * 2);
      g.fill();
      const blink = t >= 1 && Math.floor(m.age * 6) % 2 === 0;
      g.fillStyle = blink ? '#ff5a3c' : '#ffb35c';
      g.beginPath();
      g.arc(mx, my, 3, 0, Math.PI * 2);
      g.fill();
    }

    for (const ring of this.rings) {
      if (ring.delay > 0) continue;
      g.strokeStyle = `rgba(180, 140, 255, ${0.9 - (ring.r / ring.maxR) * 0.6})`;
      g.lineWidth = ring.attack.size * 2;
      g.beginPath();
      g.arc(ring.x, ring.y, Math.max(1, ring.r), 0, Math.PI * 2);
      g.stroke();
    }

    for (const t of this.turrets) {
      g.fillStyle = '#ffb35c';
      g.fillRect(t.x - 9, t.y - 9, 18, 18);
      g.strokeStyle = '#e8fbff';
      g.lineWidth = 1.5;
      g.strokeRect(t.x - 9, t.y - 9, 18, 18);
      g.strokeStyle = 'rgba(255, 200, 120, 0.85)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(t.x, t.y, 14, -Math.PI / 2, -Math.PI / 2 + (Math.max(0, t.life) / TURRET_TIME) * Math.PI * 2);
      g.stroke();
    }

    for (const b of this.blasts) {
      g.globalAlpha = Math.min(1, b.life / 0.25);
      g.strokeStyle = b.color ?? 'rgb(255, 170, 80)';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;

    for (const p of this.projectiles) {
      const a = p.spec;
      g.fillStyle = p.orbitAngle !== null
        ? '#c9a0ff'
        : p.boomerang
        ? '#d6c3ff'
        : p.explodeRadius > 0
          ? '#ffb35c'
          : a.burnCoef > 0 || a.emberCoef > 0
            ? '#ff6b4a'
            : a.poisonCoef > 0
              ? '#9be36a'
              : '#bff3ff';
      g.beginPath();
      g.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      g.fill();
    }

    for (const b of this.enemyBullets) {
      g.fillStyle = b.color ?? '#ff7a4a';
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      g.fill();
    }

    this.skill?.draw(g, this);
    g.globalAlpha = this.invuln > 0 && Math.floor(this.invuln * 12) % 2 === 0 ? 0.4 : 1;
    this.drawPlayer(g);
    g.globalAlpha = 1;
    this.vfx.draw(g);

    g.textAlign = 'center';
    g.font = 'bold 14px system-ui, sans-serif';
    for (const f of this.floaters) {
      g.globalAlpha = Math.min(1, f.life / 0.3);
      g.fillStyle = f.color;
      g.fillText(f.text, f.x, f.y);
    }
    g.globalAlpha = 1;
    g.restore();
    // 안개 변이: 플레이어 주변만 밝고 멀수록 어둡다(보이는 것만, 판정에는 쓰지 않는다).
    if (this.field.range < 1 && !this.calm) {
      const px = this.player.x - this.cam.x;
      const py = this.player.y - this.cam.y;
      const fog = g.createRadialGradient(px, py, 120, px, py, Math.max(this.w, this.h) * 0.6);
      fog.addColorStop(0, 'rgba(150, 165, 180, 0)');
      fog.addColorStop(1, 'rgba(150, 165, 180, 0.45)');
      g.fillStyle = fog;
      g.fillRect(0, 0, this.w, this.h);
    }
    this.vfx.drawScreen(g, this.w, this.h);

    // 조이스틱과 hud는 화면 px 그대로 그린다.
    const dpr = window.devicePixelRatio || 1;
    g.save();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const joy = this.input.joy;
    if (joy) {
      g.strokeStyle = 'rgba(232, 251, 255, 0.35)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(joy.ox, joy.oy, this.input.joyRadius, 0, Math.PI * 2);
      g.stroke();
      const dx = joy.x - joy.ox;
      const dy = joy.y - joy.oy;
      const len = Math.hypot(dx, dy);
      const k = len > this.input.joyRadius ? this.input.joyRadius / len : 1;
      g.fillStyle = 'rgba(232, 251, 255, 0.45)';
      g.beginPath();
      g.arc(joy.ox + dx * k, joy.oy + dy * k, 18, 0, Math.PI * 2);
      g.fill();
    }

    this.director.hud?.(g, this);
    g.restore();
  }
}
