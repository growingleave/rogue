// 웨이브 방어 모드. 모든 수치는 임시값이며, 적 체력 곡선은 scripts/values.ts의 피해 측정으로 맞춘다.
import { BOSSES, BossFight, bossOfWave, isBossKind, type BossKind } from './bosses';
import { PLAYER_RADIUS, type Director, type Foe, type Game } from './game';
import { ELITE } from './map';
import { NO_MODS, type FieldMods } from './mutations';

export type EnemyKind =
  | 'grunt'
  | 'runner'
  | 'swarm'
  | 'shooter'
  | 'bomber'
  | 'charger'
  | 'brute'
  | 'splitter'
  | 'mini';

export interface EnemyDef {
  name: string;
  hp: number;
  speed: number;
  r: number;
  contact: number;
  gold: number;
  color: string;
  // 웨이브 예산에서 차지하는 값. 0이면 웨이브 계획에 들어가지 않는다(소환으로만 나옴).
  cost: number;
  // 이 웨이브부터 나온다.
  from: number;
  // 한 번에 같이 나오는 수.
  group?: number;
  weight?: number;
  desc: string;
}

// 적 수를 늘린 대신 한 마리의 체력과 골드는 낮다. 골드는 기댓값이다(0.4 = 40% 확률로 1골드).
export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  grunt: { name: '졸개', hp: 10, speed: 70, r: 13, contact: 8, gold: 0.4, color: '#e0605a', cost: 1, from: 1, weight: 3, desc: '곧장 다가온다.' },
  runner: { name: '질주병', hp: 5, speed: 135, r: 10, contact: 6, gold: 0.4, color: '#ff9f43', cost: 1, from: 2, weight: 2, desc: '빠르게 흔들리며 다가온다.' },
  swarm: { name: '벌레떼', hp: 3, speed: 105, r: 8, contact: 4, gold: 0.3, color: '#d9c84a', cost: 5, from: 3, group: 6, weight: 1.5, desc: '여섯 마리가 한 곳에서 몰려온다.' },
  shooter: { name: '사수', hp: 12, speed: 60, r: 13, contact: 6, gold: 1.2, color: '#b98cff', cost: 3, from: 4, weight: 1.5, desc: '거리를 두고 빛난 뒤 탄을 쏜다.' },
  bomber: { name: '자폭병', hp: 8, speed: 100, r: 12, contact: 0, gold: 0.8, color: '#ffd23f', cost: 2, from: 6, weight: 1.2, desc: '가까이 오면 멈춰 깜빡이다 터진다. 먼저 잡으면 터지지 않는다.' },
  charger: { name: '돌진병', hp: 22, speed: 55, r: 15, contact: 14, gold: 1.2, color: '#4bd0a0', cost: 3, from: 7, weight: 1.2, desc: '선으로 방향을 예고한 뒤 빠르게 돌진한다.' },
  brute: { name: '중장병', hp: 55, speed: 42, r: 22, contact: 18, gold: 2, color: '#c46a3a', cost: 5, from: 8, weight: 1, desc: '느리지만 단단하고 아프다.' },
  splitter: { name: '분열체', hp: 22, speed: 58, r: 17, contact: 10, gold: 0.8, color: '#7bd35a', cost: 4, from: 9, weight: 1, desc: '죽으면 빠른 조각 셋으로 갈라진다.' },
  mini: { name: '조각', hp: 5, speed: 120, r: 8, contact: 5, gold: 0, color: '#7bd35a', cost: 0, from: 99, desc: '분열체에서 나온다.' },
};

// 맵 크기(화면보다 크다). 카메라가 플레이어를 따라간다.
export const WORLD_W = 2400;
export const WORLD_H = 1600;
// 보스전 맵 크기 배율(사용자 요청: 보스전은 맵을 줄인다, 수치 임시).
// 좁을수록 힘든 보스는 덜 줄인다: 파쇄 전차(긴 돌진·불길·충격파)가 가장 넓고, 심해 포식자는 사용자 요청으로 ×0.65, 분열 모체(분열체가 늘어남), 포격 요새, 거대 코어(탄막) 순.
export const BOSS_ARENA: Record<BossKind, number> = { core: 0.6, fortress: 0.65, mother: 0.7, crusher: 0.8, clone: 0.7, diver: 0.65, lancer: 0.75 };

export const LAST_WAVE = 20;
export const isBossWave = (n: number) => n > 0 && n % 5 === 0;
// 적 체력 배수. 측정 결과에 맞춘 임시 곡선(docs/DEVELOPMENT_PLAN.md 참고).
export const hpScale = (n: number) => 1 + 0.58 * Math.max(0, n - 1) ** 0.8;
// 보스 체력 추가 배수(임시): 앞 보스는 조금, 뒤 보스일수록 많이. 분열 모체의 분열체도 같은 배수를 따른다.
export const BOSS_HP_BUFF: Record<number, number> = { 5: 1.15, 10: 1.4, 15: 1.8, 20: 2.3 };
// 표에 없는 단계(구역 지도의 보스 칸 6·13 등)는 앞뒤 값 사이를 직선으로 잇는다.
export function bossHpBuff(n: number): number {
  const keys = Object.keys(BOSS_HP_BUFF).map(Number).sort((a, b) => a - b);
  if (BOSS_HP_BUFF[n] !== undefined) return BOSS_HP_BUFF[n];
  let [x0, y0] = [1, 1];
  for (const x1 of keys) {
    const y1 = BOSS_HP_BUFF[x1];
    if (n <= x1) return y0 + ((y1 - y0) * (n - x0)) / (x1 - x0);
    [x0, y0] = [x1, y1];
  }
  return y0;
}
// 무리 시험(테스트 모드, 임시): 몰려오는 적만 계속 나온다. 단계마다 체력·피해는 이 웨이브 기준.
export const CROWD_LEVELS: { wave: number }[] = [{ wave: 3 }, { wave: 10 }, { wave: 18 }];
// 화면에 늘 이만큼 있도록 채운다. 다가오는 적만 섞는다.
export const CROWD_SIZE = 30;
const CROWD_KINDS: EnemyKind[] = ['grunt', 'grunt', 'runner', 'swarm', 'brute'];
export const damageScale = (n: number) => 1 + 0.06 * (n - 1);
// 예산 1 = 졸개 한 마리. 이전보다 적을 2.5배 많이 내보낸다.
export const waveBudget = (n: number) => Math.round(2.5 * (8 + 4 * n));
export const waveDuration = (n: number) => Math.min(20 + 2 * n, 45);
// 웨이브를 넘기면 받는 골드.
// 웨이브 완료 골드. 뒤로 갈수록 골드가 넘쳐 과성장해서 늘어나는 폭을 절반으로 줄였다(사용자 요청, 임시: 3 + n → 3 + n/2).
export const clearBonus = (n: number) => 3 + Math.round(n / 2);
// 적 처치 골드 배율(사용자 요청으로 수입 줄이기, 임시).
export const KILL_GOLD = 0.7;

export interface Spawn {
  kind: EnemyKind | BossKind;
  t: number;
}

// 웨이브 n의 등장 계획. 예산 안에서 나올 수 있는 적을 무작위로 뽑아, 웨이브 시간의 앞 75%에 흩뿌린다.
// 보스 웨이브는 처음에 보스가 나오고, 예산의 절반만큼 다른 적이 함께 나온다.
// boss: 이 웨이브의 보스(없으면 null). budgetMul: 예산 배수(정예 칸).
export function planWave(
  n: number,
  rng: () => number = Math.random,
  boss: BossKind | null = isBossWave(n) ? bossOfWave(n) : null,
  budgetMul = 1,
): Spawn[] {
  const kinds = (Object.keys(ENEMIES) as EnemyKind[]).filter((k) => ENEMIES[k].cost > 0 && ENEMIES[k].from <= n);
  let budget = Math.round(waveBudget(n) * budgetMul * (boss ? 0.5 : 1));
  const span = (boss ? 40 : waveDuration(n)) * 0.75;
  const out: Spawn[] = boss ? [{ kind: boss, t: 1 }] : [];
  while (budget > 0) {
    const fits = kinds.filter((k) => ENEMIES[k].cost <= budget);
    if (fits.length === 0) break;
    const total = fits.reduce((s, k) => s + (ENEMIES[k].weight ?? 1), 0);
    let pick = rng() * total;
    let kind = fits[0];
    for (const k of fits) {
      pick -= ENEMIES[k].weight ?? 1;
      if (pick <= 0) {
        kind = k;
        break;
      }
    }
    budget -= ENEMIES[kind].cost;
    out.push({ kind, t: 0.5 + rng() * span });
  }
  return out.sort((a, b) => a.t - b.t);
}

interface EnemyState {
  kind: EnemyKind;
  state: 'walk' | 'aim' | 'wind' | 'dash' | 'fuse';
  t: number;
  cd: number;
  cd2: number;
  dir: number;
}

interface Marker {
  kind: EnemyKind | BossKind;
  x: number;
  y: number;
  t: number;
}

const MARKER_TIME = 0.8;
// 정비 시간 상점: 플레이어와의 거리, 크기(px, 임시값).
const STAND_GAP = 110;
const STAND_R = 26;
const BOMB_RADIUS = 70;

export class WaveDirector implements Director {
  wave = 0;
  elapsed = 0;
  active = false;
  kills = 0;
  // 화면 HUD에 보여줄 골드. 실제 골드는 Run이 가진다.
  gold = () => 0;
  onClear: (wave: number) => void = () => {};
  onGold: (amount: number) => void = () => {};
  // 웨이브 사이에 플레이어 옆에 나타나는 상점. 다가가면 onStand가 불린다.
  stand: { x: number; y: number } | null = null;
  onStand: () => void = () => {};
  private atStand = false;

  private plan: Spawn[] = [];
  private markers: Marker[] = [];
  private states = new Map<number, EnemyState>();
  // 보스와 보스가 만드는 바닥 위험(src/bosses.ts).
  readonly bosses: BossFight;
  // 보스 시험(테스트 모드): 이 보스만 나오고, 잡으면 onClear만 부른다(상점 없음).
  test: BossKind | null = null;
  // 무리 시험 단계(1·2·3). 0이면 아님.
  crowd = 0;
  // 이번 전투의 보스(없으면 null).
  boss: BossKind | null = null;
  // 정예 칸: 일반 적 체력 배수, 통과 골드 배수.
  hpMul = 1;
  goldMul = 1;
  // 구역 지도(게임 모드): 전투가 끝나도 상점 단말기를 놓지 않는다. 화면 위 제목도 지도에서 정한다.
  useStand = true;
  title = '';
  private decor: Decor[] = [];

  constructor(private rng: () => number = Math.random) {
    this.bosses = new BossFight(rng, () => damageScale(this.wave));
  }

  resize(game: Game): void {
    // 좁은 전장 변이면 맵이 작아진다. 보스전은 보스마다 정한 만큼 작아진다.
    const boss = this.test ?? this.boss;
    const s = game.field.world * (boss ? BOSS_ARENA[boss] : 1);
    game.setWorld(Math.round(WORLD_W * s), Math.round(WORLD_H * s));
    if (this.decor.length === 0) this.decor = makeDecor(WORLD_W, WORLD_H);
  }

  start(n: number, game: Game): void {
    this.boss = isBossWave(n) ? bossOfWave(n) : null;
    this.hpMul = 1;
    this.goldMul = 1;
    this.begin(n, planWave(n, this.rng), game);
    game.hp = game.maxHp;
  }

  // 구역 지도의 전투 칸. 체력은 채우지 않는다(사용자 결정: 체력 유지 + 휴식 칸).
  // mods: 전투 칸 변이(src/mutations.ts). 적 체력·수는 여기서, 나머지는 game.setField로 건다.
  startFight(level: number, game: Game, opts: { boss?: BossKind | null; elite?: boolean; title: string; mods?: FieldMods }): void {
    const elite = opts.elite ?? false;
    const mods = opts.mods ?? NO_MODS;
    this.boss = opts.boss ?? null;
    this.hpMul = (elite ? ELITE.hp : 1) * mods.hp;
    this.goldMul = elite ? ELITE.gold : 1;
    this.title = opts.title;
    this.begin(level, planWave(level, this.rng, this.boss, (elite ? ELITE.budget : 1) * mods.budget), game);
    game.setField(mods);
  }

  private begin(n: number, plan: Spawn[], game: Game): void {
    this.wave = n;
    this.elapsed = 0;
    this.plan = plan;
    this.markers = [];
    this.states.clear();
    this.bosses.reset();
    this.stand = null;
    game.clearField();
    game.calm = false;
    this.active = true;
  }

  // 정비 시간: 적이 사라지고 플레이어 왼쪽 옆(임시 110px)에 상점이 나타난다.
  openBreak(game: Game): void {
    this.active = false;
    game.clearField();
    this.bosses.reset();
    game.calm = true;
    const { x, y } = game.player;
    // 오른쪽 위 미니맵과 겹치지 않게 왼쪽에 둔다. 맵 끝이면 오른쪽.
    const side = x - STAND_GAP - STAND_R > 0 ? -1 : 1;
    this.stand = this.useStand ? { x: x + side * STAND_GAP, y } : null;
    this.atStand = false;
  }

  timeLeft(): number {
    return Math.max(0, waveDuration(this.wave) - this.elapsed);
  }

  update(dt: number, game: Game): void {
    if (!this.active) {
      this.checkStand(game);
      return;
    }
    this.elapsed += dt;
    if (this.crowd) this.refillCrowd(game);
    while (this.plan.length > 0 && this.plan[0].t <= this.elapsed) {
      const s = this.plan.shift()!;
      const [x, y] = isBossKind(s.kind) ? this.bossPoint(game) : this.spawnPoint(game);
      this.markers.push({ kind: s.kind, x, y, t: MARKER_TIME });
    }
    this.markers = this.markers.filter((m) => {
      m.t -= dt;
      if (m.t > 0) return true;
      const group = isBossKind(m.kind) ? 1 : ENEMIES[m.kind].group ?? 1;
      for (let i = 0; i < group; i++) {
        const a = (i / group) * Math.PI * 2;
        const off = group > 1 ? 18 : 0;
        this.spawn(m.kind, m.x + Math.cos(a) * off, m.y + Math.sin(a) * off, game);
      }
      return false;
    });
    for (const f of game.foes) if (!f.dead && !this.bosses.isBoss(f)) this.think(f, dt, game);
    this.bosses.update(dt, game, (kind, x, y) => this.spawn(kind as EnemyKind, x, y, game));
    this.separate(game);
    if (!this.crowd && !this.boss && this.elapsed >= waveDuration(this.wave)) this.finish(game);
  }

  // 상점에 닿는 순간 한 번만 연다. 상점에서 나온 뒤에는 한 번 떨어졌다 다시 와야 다시 열린다.
  private checkStand(game: Game): void {
    if (!this.stand) return;
    const near = Math.hypot(game.player.x - this.stand.x, game.player.y - this.stand.y) <= STAND_R + 14;
    if (near && !this.atStand) this.onStand();
    this.atStand = near;
  }

  // 개발용 라운드 스킵(숨은 명령): 지금 전투를 바로 통과한 것으로 친다(통과 골드는 받는다).
  skip(game: Game): boolean {
    if (!this.active || this.crowd) return false;
    this.finish(game);
    return true;
  }

  private finish(game: Game): void {
    if (!this.active) return;
    if (this.test) {
      this.active = false;
      game.clearField();
      this.bosses.reset();
      this.onClear(this.wave);
      return;
    }
    this.openBreak(game);
    this.onGold(clearBonus(this.wave) * this.goldMul);
    this.onClear(this.wave);
  }

  spawn(kind: EnemyKind | BossKind, x: number, y: number, game: Game): Foe {
    if (isBossKind(kind)) {
      const b = BOSSES[kind];
      const foe = game.addFoe(kind, x, y, b.r, b.hp * hpScale(this.wave) * bossHpBuff(this.wave));
      this.bosses.register(foe, kind);
      return foe;
    }
    const def = ENEMIES[kind];
    const foe = game.addFoe(kind, x, y, def.r, def.hp * hpScale(this.wave) * this.hpMul);
    this.states.set(foe.id, { kind, state: 'walk', t: 0, cd: 1 + this.rng() * 1.5, cd2: 4, dir: 0 });
    return foe;
  }

  // 보스 시험: 웨이브 배율은 그 보스가 나오는 웨이브 기준, 다른 적은 나오지 않는다.
  startBossTest(kind: BossKind, wave: number, game: Game): void {
    this.test = kind;
    this.start(wave, game);
    // 보스 웨이브가 아닌 웨이브(심해 포식자의 13)로 시험해도 보스전으로 친다: 시간이 다 돼도 끝나지 않는다(버그 수정).
    this.boss = kind;
    this.plan = [{ kind, t: 0.3 }];
    // 보스가 맵 가운데에 나오므로 플레이어는 그 아래쪽에서 시작한다(보스가 화면 안에 보이게).
    this.resize(game);
    game.resetPlayer();
    game.player.y = Math.min(game.worldH - 40, game.player.y + Math.min(250, game.h * 0.35));
  }

  // 무리 시험: 다가오는 적만 끝없이 나온다. 시간 제한·상점·골드 없음.
  startCrowdTest(level: number, game: Game): void {
    this.crowd = level;
    this.start(CROWD_LEVELS[level - 1].wave, game);
    this.boss = null;
    this.plan = [];
    this.resize(game);
    game.resetPlayer();
  }

  // 살아 있는 적과 나올 예정인 적이 CROWD_SIZE보다 적으면 화면 밖에서 더 부른다.
  private refillCrowd(game: Game): void {
    const coming = this.markers.reduce((n, m) => n + (isBossKind(m.kind) ? 1 : ENEMIES[m.kind].group ?? 1), 0);
    let count = game.foes.filter((f) => !f.dead).length + coming;
    while (count < CROWD_SIZE) {
      const kind = CROWD_KINDS[Math.floor(this.rng() * CROWD_KINDS.length)];
      const [x, y] = this.spawnPoint(game);
      this.markers.push({ kind, x, y, t: MARKER_TIME });
      count += ENEMIES[kind].group ?? 1;
    }
  }

  // 보스는 맵 가운데에 나온다. 플레이어가 가운데에 서 있으면 겹치지 않을 만큼만 비켜 나온다.
  private bossPoint(game: Game): [number, number] {
    const p = game.player;
    const cx = game.worldW / 2;
    const cy = game.worldH / 2;
    const gap = 110;
    const d = Math.hypot(cx - p.x, cy - p.y);
    if (d >= gap) return [cx, cy];
    const a = d > 1 ? Math.atan2(cy - p.y, cx - p.x) : -Math.PI / 2;
    return [p.x + Math.cos(a) * gap, p.y + Math.sin(a) * gap];
  }

  // 화면 바로 바깥(맵 안)에서 등장한다. 맵 가장자리에 막혀 플레이어와 너무 가까우면 다른 방향을 고른다.
  private spawnPoint(game: Game): [number, number] {
    const m = 24;
    const reach = Math.hypot(game.w, game.h) / 2 + 40;
    let best: [number, number] = [m, m];
    let bestD = -1;
    for (let i = 0; i < 6; i++) {
      const a = this.rng() * Math.PI * 2;
      const x = Math.min(Math.max(game.player.x + Math.cos(a) * reach, m), game.worldW - m);
      const y = Math.min(Math.max(game.player.y + Math.sin(a) * reach, m), game.worldH - m);
      const d = Math.hypot(x - game.player.x, y - game.player.y);
      if (d >= 220) return [x, y];
      if (d > bestD) {
        bestD = d;
        best = [x, y];
      }
    }
    return best;
  }

  private think(f: Foe, dt: number, game: Game): void {
    const st = this.states.get(f.id);
    if (!st) return;
    // 감전 기절: 움직이지도 쏘지도 않는다.
    if (f.stunUntil > game.time) return;
    const def = ENEMIES[st.kind];
    const dmg = damageScale(this.wave) * game.weakFactor(f);
    // 쫓는 자리: 보통 플레이어, 어그로 강화면 가까운 포탑.
    const chase = game.chaseTarget(f);
    const px = chase.x;
    const py = chase.y;
    const dist = Math.hypot(px - f.x, py - f.y);
    const toward = Math.atan2(py - f.y, px - f.x);
    let angle = toward;
    let speed = def.speed * game.speedFactor(f);

    switch (st.kind) {
      case 'runner':
      case 'mini':
        angle += Math.sin(game.time * 5 + f.id) * 0.6;
        break;
      case 'shooter': {
        if (dist > 260) angle = toward;
        else if (dist < 170) angle = toward + Math.PI;
        else angle = toward + (f.id % 2 ? 1 : -1) * Math.PI * 0.5;
        st.cd -= dt;
        if (st.state === 'aim') {
          speed = 0;
          st.t -= dt;
          if (st.t <= 0) {
            game.shootAtPlayer(f.x, f.y, toward, 190, 8 * dmg);
            st.state = 'walk';
            st.cd = 2.4;
          }
        } else if (st.cd <= 0) {
          st.state = 'aim';
          st.t = 0.45;
        }
        break;
      }
      case 'charger': {
        st.cd -= dt;
        if (st.state === 'wind') {
          speed = 0;
          st.t -= dt;
          if (st.t <= 0) {
            st.state = 'dash';
            st.t = 0.5;
          }
        } else if (st.state === 'dash') {
          angle = st.dir;
          speed = 500 * game.speedFactor(f);
          st.t -= dt;
          if (st.t <= 0) {
            st.state = 'walk';
            st.cd = 2.5;
          }
        } else if (dist < 280 && st.cd <= 0) {
          st.state = 'wind';
          st.t = 0.7;
          st.dir = toward;
          speed = 0;
        }
        break;
      }
      case 'bomber': {
        if (st.state === 'fuse') {
          speed = 0;
          st.t -= dt;
          if (st.t <= 0) {
            f.dead = true;
            game.blasts.push({ x: f.x, y: f.y, radius: BOMB_RADIUS, life: 0.35, color: 'rgb(255, 90, 60)' });
            if (Math.hypot(game.player.x - f.x, game.player.y - f.y) <= BOMB_RADIUS + PLAYER_RADIUS) game.hurtPlayer(20 * dmg);
          }
        } else if (dist < f.r + PLAYER_RADIUS + 30) {
          st.state = 'fuse';
          st.t = 0.6;
          speed = 0;
        }
        break;
      }
    }

    f.x += Math.cos(angle) * speed * dt;
    f.y += Math.sin(angle) * speed * dt;
    f.x = Math.min(Math.max(f.x, f.r), game.worldW - f.r);
    f.y = Math.min(Math.max(f.y, f.r), game.worldH - f.r);
    if (def.contact > 0 && Math.hypot(game.player.x - f.x, game.player.y - f.y) <= f.r + PLAYER_RADIUS) game.hurtPlayer(def.contact * dmg);
  }

  // 적끼리 겹치지 않게 살짝 밀어낸다. 보스는 밀리지 않는다.
  private separate(game: Game): void {
    const foes = game.foes.filter((f) => !f.dead);
    for (let i = 0; i < foes.length; i++) {
      for (let j = i + 1; j < foes.length; j++) {
        const a = foes[i];
        const b = foes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const overlap = a.r + b.r - d;
        if (overlap <= 0) continue;
        const push = overlap / 2;
        const ka = isBossKind(a.kind) ? 0 : isBossKind(b.kind) ? 2 : 1;
        const kb = 2 - ka;
        a.x -= (dx / d) * push * ka;
        a.y -= (dy / d) * push * ka;
        b.x += (dx / d) * push * kb;
        b.y += (dy / d) * push * kb;
      }
    }
  }

  onKill(f: Foe, game: Game): void {
    if (this.bosses.isBoss(f)) {
      this.bosses.onKill(f, game);
      if (!this.active) return;
      this.kills++;
      const gold = BOSSES[f.kind as BossKind].gold;
      if (!this.test) {
        this.onGold(gold);
        game.floater(f.x, f.y - f.r - 4, `+${gold}`, '#ffd76a');
      }
      // 분신까지 모두 쓰러지면 보스 웨이브 통과.
      if (!this.bosses.anyAlive(game)) this.finish(game);
      return;
    }
    const st = this.states.get(f.id);
    this.states.delete(f.id);
    if (!st || !this.active) return;
    this.kills++;
    const g = ENEMIES[st.kind].gold * KILL_GOLD;
    const gold = Math.floor(g) + (this.rng() < g - Math.floor(g) ? 1 : 0);
    if (gold > 0 && !this.crowd) {
      this.onGold(gold);
      game.floater(f.x, f.y - f.r - 4, `+${gold}`, '#ffd76a');
    }
    if (st.kind === 'splitter') {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        this.spawn('mini', f.x + Math.cos(a) * 14, f.y + Math.sin(a) * 14, game);
      }
    }
  }

  drawBack(g: CanvasRenderingContext2D, game: Game): void {
    drawDecor(g, this.decor, game);
    if (this.stand) drawStand(g, this.stand.x, this.stand.y, game.time);
    this.bosses.drawBack(g, game);
    g.lineWidth = 3;
    for (const m of this.markers) {
      g.strokeStyle = `rgba(255, 90, 90, ${0.4 + 0.6 * Math.abs(Math.sin(m.t * 12))})`;
      const s = 9;
      g.beginPath();
      g.moveTo(m.x - s, m.y - s);
      g.lineTo(m.x + s, m.y + s);
      g.moveTo(m.x + s, m.y - s);
      g.lineTo(m.x - s, m.y + s);
      g.stroke();
    }
    for (const f of game.foes) {
      const st = this.states.get(f.id);
      if (!st) continue;
      if (st.kind === 'charger' && st.state === 'wind') {
        g.strokeStyle = 'rgba(255, 80, 80, 0.55)';
        g.lineWidth = f.r * 1.2;
        g.beginPath();
        g.moveTo(f.x, f.y);
        g.lineTo(f.x + Math.cos(st.dir) * 250, f.y + Math.sin(st.dir) * 250);
        g.stroke();
      }
      if (st.kind === 'bomber' && st.state === 'fuse') {
        g.fillStyle = 'rgba(255, 80, 60, 0.18)';
        g.beginPath();
        g.arc(f.x, f.y, BOMB_RADIUS, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  drawFoe(g: CanvasRenderingContext2D, f: Foe, game: Game): void {
    if (this.bosses.isBoss(f)) return this.bosses.drawFoe(g, f, game);
    const st = this.states.get(f.id);
    const def = ENEMIES[(st?.kind ?? f.kind) as EnemyKind] ?? ENEMIES.grunt;
    let color = def.color;
    if (st?.state === 'aim' || st?.state === 'fuse') color = Math.floor(game.time * 14) % 2 ? '#ffffff' : def.color;
    if (f.flash > 0) color = '#ffffff';
    g.fillStyle = color;
    g.beginPath();
    switch (st?.kind) {
      case 'shooter':
        polygon(g, f.x, f.y, f.r, 4, 0);
        break;
      case 'charger':
        polygon(g, f.x, f.y, f.r, 3, st.state === 'walk' ? Math.atan2(game.player.y - f.y, game.player.x - f.x) : st.dir);
        break;
      case 'brute':
        g.rect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
        break;
      default:
        g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    }
    g.fill();
    if (f.burnUntil > game.time) {
      g.strokeStyle = '#ff6b4a';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(f.x, f.y, f.r + 3, 0, Math.PI * 2);
      g.stroke();
    }
    if (f.hp < f.maxHp) {
      const w = f.r * 2;
      g.fillStyle = 'rgba(0, 0, 0, 0.5)';
      g.fillRect(f.x - f.r, f.y - f.r - 7, w, 3);
      g.fillStyle = '#7dff9a';
      g.fillRect(f.x - f.r, f.y - f.r - 7, w * Math.max(0, f.hp / f.maxHp), 3);
    }
  }

  hud(g: CanvasRenderingContext2D, game: Game): void {
    g.textAlign = 'left';
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillStyle = '#e8f4ff';
    if (this.crowd) {
      g.fillText(`무리 시험 ${this.crowd}단계 (웨이브 ${this.wave} 기준 체력) · 처치 ${this.kills} · ${this.elapsed.toFixed(0)}초 · DPS ${game.dps().toFixed(1)}`, 12, 22);
    } else if (this.test) {
      g.fillText(`보스 시험: ${BOSSES[this.test].name} (웨이브 ${this.wave} 기준) · ${this.elapsed.toFixed(1)}초 · DPS ${game.dps().toFixed(1)}`, 12, 22);
    } else if (this.active) {
      const right = this.boss ? (this.title ? BOSSES[this.boss].name : '보스 웨이브') : `남은 시간 ${Math.ceil(this.timeLeft())}초`;
      g.fillText(`${this.title || `웨이브 ${this.wave}/${LAST_WAVE}`} · ${right}`, 12, 22);
    } else if (this.title) {
      g.fillText(this.title, 12, 22);
    } else {
      g.fillText(`정비 시간 · 다음 웨이브 ${this.wave + 1}/${LAST_WAVE}`, 12, 22);
    }
    bar(g, 12, 30, 140, 10, game.hp / game.maxHp, '#4fe3ff');
    g.font = '12px system-ui, sans-serif';
    g.fillText(`체력 ${Math.ceil(game.hp)}/${game.maxHp}`, 158, 39);
    if (this.test || this.crowd) game.drawTally(g, 12, 66);
    g.textAlign = 'right';
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillStyle = '#ffd76a';
    if (!this.test && !this.crowd) g.fillText(`골드 ${this.gold()}`, game.sw - 12, 22);
    this.minimap(g, game);
    this.bosses.hud(g, game);
  }

  // 오른쪽 위 작은 지도: 맵 전체, 지금 보이는 곳, 적과 플레이어.
  private minimap(g: CanvasRenderingContext2D, game: Game): void {
    const mw = Math.min(130, game.sw * 0.3);
    const k = mw / game.worldW;
    const mh = game.worldH * k;
    const x0 = game.sw - mw - 10;
    const y0 = 50;
    g.fillStyle = 'rgba(5, 13, 26, 0.75)';
    g.fillRect(x0, y0, mw, mh);
    g.strokeStyle = 'rgba(79, 227, 255, 0.5)';
    g.lineWidth = 1;
    g.strokeRect(x0, y0, mw, mh);
    g.strokeStyle = 'rgba(232, 244, 255, 0.45)';
    g.strokeRect(x0 + game.cam.x * k, y0 + game.cam.y * k, game.w * k, game.h * k);
    for (const f of game.foes) {
      // 잠수한 보스는 작은 지도에서도 사라진다.
      if (f.submerged) continue;
      const boss = isBossKind(f.kind);
      g.fillStyle = boss ? '#ff3b3b' : '#ff7a6a';
      const s = boss ? 4 : 2;
      g.fillRect(x0 + f.x * k - s / 2, y0 + f.y * k - s / 2, s, s);
    }
    if (this.stand) {
      g.fillStyle = '#ffd76a';
      g.fillRect(x0 + this.stand.x * k - 2.5, y0 + this.stand.y * k - 2.5, 5, 5);
    }
    g.fillStyle = '#4fe3ff';
    g.beginPath();
    g.arc(x0 + game.player.x * k, y0 + game.player.y * k, 2.5, 0, Math.PI * 2);
    g.fill();
  }
}

// 정비 시간 상점: 노란 테두리의 작은 단말기와 '상점' 글자. 그림이 생기기 전 임시 표현.
function drawStand(g: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  const r = STAND_R;
  const pulse = 0.5 + 0.5 * Math.sin(t * 3);
  g.fillStyle = `rgba(255, 215, 106, ${0.08 + 0.08 * pulse})`;
  g.beginPath();
  g.arc(x, y, r + 14, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#1a2436';
  g.strokeStyle = '#ffd76a';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(x - r, y - r, r * 2, r * 2, 6);
  g.fill();
  g.stroke();
  g.fillStyle = 'rgba(79, 227, 255, 0.35)';
  g.fillRect(x - r + 6, y - r + 6, r * 2 - 12, r - 6);
  g.fillStyle = '#ffd76a';
  g.font = 'bold 13px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('상점', x, y + r - 6);
  g.font = '11px system-ui, sans-serif';
  g.fillStyle = `rgba(255, 215, 106, ${0.5 + 0.5 * pulse})`;
  g.fillText('다가가면 열림', x, y - r - 8);
}

// 맵 바닥 장식: 금속판, 회로선, 환풍구, 빛나는 노드. 적과 헷갈리지 않게 어둡고 푸른색만 쓴다.
interface Decor {
  kind: 'plate' | 'trace' | 'vent' | 'node';
  x: number;
  y: number;
  w: number;
  h: number;
  pts?: [number, number][];
}

function makeDecor(W: number, H: number): Decor[] {
  let seed = 20240607;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const out: Decor[] = [];
  const cell = 160;
  for (let gy = 0; gy < H; gy += cell) {
    for (let gx = 0; gx < W; gx += cell) {
      const roll = rand();
      const x = gx + rand() * (cell - 60) + 10;
      const y = gy + rand() * (cell - 60) + 10;
      if (roll < 0.3) out.push({ kind: 'plate', x, y, w: 50 + rand() * 90, h: 40 + rand() * 70 });
      else if (roll < 0.55) {
        const pts: [number, number][] = [[x, y]];
        let cx = x;
        let cy = y;
        for (let i = 0; i < 3; i++) {
          if (i % 2 === 0) cx += (rand() < 0.5 ? -1 : 1) * (40 + rand() * 80);
          else cy += (rand() < 0.5 ? -1 : 1) * (40 + rand() * 80);
          pts.push([cx, cy]);
        }
        const xs = pts.map((p) => p[0]);
        const ys = pts.map((p) => p[1]);
        out.push({ kind: 'trace', x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), pts });
      } else if (roll < 0.68) out.push({ kind: 'vent', x, y, w: 46, h: 30 });
      else if (roll < 0.8) out.push({ kind: 'node', x, y, w: 0, h: 0 });
    }
  }
  return out;
}

function drawDecor(g: CanvasRenderingContext2D, decor: Decor[], game: Game): void {
  const vx = game.cam.x - 20;
  const vy = game.cam.y - 20;
  const vw = game.w + 40;
  const vh = game.h + 40;
  for (const d of decor) {
    if (d.x + d.w < vx || d.x > vx + vw || d.y + d.h < vy || d.y > vy + vh) continue;
    if (d.kind === 'plate') {
      g.fillStyle = 'rgba(30, 64, 100, 0.28)';
      g.strokeStyle = 'rgba(79, 227, 255, 0.12)';
      g.lineWidth = 1;
      g.fillRect(d.x, d.y, d.w, d.h);
      g.strokeRect(d.x, d.y, d.w, d.h);
      g.fillStyle = 'rgba(120, 180, 220, 0.18)';
      for (const [cx, cy] of [[d.x + 5, d.y + 5], [d.x + d.w - 5, d.y + 5], [d.x + 5, d.y + d.h - 5], [d.x + d.w - 5, d.y + d.h - 5]]) {
        g.fillRect(cx - 1.5, cy - 1.5, 3, 3);
      }
    } else if (d.kind === 'trace' && d.pts) {
      g.strokeStyle = 'rgba(79, 227, 255, 0.16)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(d.pts[0][0], d.pts[0][1]);
      for (const [x, y] of d.pts.slice(1)) g.lineTo(x, y);
      g.stroke();
      g.fillStyle = 'rgba(79, 227, 255, 0.3)';
      for (const [x, y] of [d.pts[0], d.pts[d.pts.length - 1]]) {
        g.beginPath();
        g.arc(x, y, 3, 0, Math.PI * 2);
        g.fill();
      }
    } else if (d.kind === 'vent') {
      g.fillStyle = 'rgba(10, 24, 40, 0.8)';
      g.fillRect(d.x, d.y, d.w, d.h);
      g.strokeStyle = 'rgba(120, 160, 200, 0.22)';
      g.lineWidth = 2;
      for (let i = 1; i < 5; i++) {
        g.beginPath();
        g.moveTo(d.x + 4, d.y + (d.h * i) / 5);
        g.lineTo(d.x + d.w - 4, d.y + (d.h * i) / 5);
        g.stroke();
      }
    } else {
      const pulse = 0.25 + 0.2 * Math.sin(game.time * 2 + d.x);
      g.fillStyle = `rgba(79, 227, 255, ${pulse})`;
      g.beginPath();
      g.arc(d.x, d.y, 4, 0, Math.PI * 2);
      g.fill();
    }
  }
  // 맵 경계
  g.strokeStyle = 'rgba(79, 227, 255, 0.6)';
  g.lineWidth = 6;
  g.strokeRect(-3, -3, game.worldW + 6, game.worldH + 6);
  g.strokeStyle = 'rgba(255, 200, 80, 0.25)';
  g.lineWidth = 2;
  g.setLineDash([18, 12]);
  g.strokeRect(10, 10, game.worldW - 20, game.worldH - 20);
  g.setLineDash([]);
}

function polygon(g: CanvasRenderingContext2D, x: number, y: number, r: number, n: number, rot: number): void {
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    if (i === 0) g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}

function bar(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, k: number, color: string): void {
  g.fillStyle = 'rgba(255, 255, 255, 0.12)';
  g.fillRect(x, y, w, h);
  g.fillStyle = color;
  g.fillRect(x, y, w * Math.max(0, Math.min(1, k)), h);
}
