// 캐릭터와 스킬. 스킬은 판의 스킬 칸 하나로 놓이고, 스킬 칸 와이어의 파츠가 수치 해석표(GAME_DESIGN §14)대로 스킬을 바꾼다.
// 모든 수치는 임시값.
import { ADD_SPEC, BASE_ATTACK, cellKey, combine, intervalOf, type Activation, type AttackSpec, type Board, type Cell } from './board';
import type { EnemyBullet, Foe, Game, Pos } from './game';
import { MIN_MUL } from './parts';

export type CharId = 'turret' | 'parry' | 'charge';
export type StartId = 'armored' | 'evasive' | 'drone' | 'counter' | 'long' | 'blade' | 'volley' | 'beam' | 'boost';
// 조준 모양: 지점(포탑), 방향(일제 방출·광선), 없음(패링·과급).
export type AimKind = 'point' | 'dir' | 'none';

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
    desc: '몸에서는 쏘지 않는다. 스킬로 포탑을 세우고(최대 2개), 판의 공격은 포탑에서 나간다. 입력의 이동·정지·피격·스침도 포탑 기준이다.',
    starts: [
      { id: 'armored', name: '장갑 포대', desc: '포탑 체력 ×2, 포탑에서 나가는 피해 +20%. 대신 설치 쿨타임 ×1.5.' },
      { id: 'evasive', name: '회피 기동', desc: '포탑이 가까운 적과 탄을 스스로 피해 움직인다(이동 입력이 산다).' },
      { id: 'drone', name: '자폭 드론', desc: '설치 쿨타임 ×0.5. 세운 지 3초 뒤 가까운 적에게 굴러가 자폭한다(스킬 칸의 명중 효과가 실린다).' },
    ],
  },
  {
    id: 'parry',
    name: '패링',
    skill: 'sk-parry',
    desc: '스킬을 누르면 잠깐 동안 막는다(그동안 무적). 막는 범위의 적 탄은 사라지고, 주위를 휘둘러 피해를 준다.',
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
    desc: '판의 입력이 발동하면 바로 쏘지 않고 저장한다(최대 6). 가득 차면 평소처럼 자동 발사된다. 스킬을 누르면 겨눈 방향으로 한꺼번에 내보낸다.',
    starts: [
      { id: 'volley', name: '일제 방출', desc: '저장한 공격을 한꺼번에 쏜다. 한 번에 많이 쏠수록 각 탄 피해 증가(1발당 +6%).' },
      { id: 'beam', name: '광선 변환', desc: '발동은 게이지만 채운다. 누르면 게이지만큼 레이저를 쏘고, 쏘는 동안 겨눈 쪽으로 돌릴 수 있다. 판 입력의 효과는 싣지 않는다.' },
      { id: 'boost', name: '과급 변환', desc: '입력은 평소처럼 자동 발사되고 충전이 천천히 쌓인다. 누르면 충전만큼 잠시 판 공격 속도 증가(충전 1당 +10%).' },
    ],
  },
];

export const CHAR_BY_ID = new Map(CHARACTERS.map((c) => [c.id, c]));
export const startOf = (id: StartId): StartDef => CHARACTERS.flatMap((c) => c.starts).find((s) => s.id === id)!;

// 임시 수치.
export const SKILL = {
  turret: { cooldown: 6, hp: 60, max: 2, reach: 260, shock: 50, shockCoef: 0.5, radius: 12, contact: 8, contactGap: 0.5 },
  armored: { hp: 2, damage: 1.2, cooldown: 1.5 },
  evasive: { speed: 110, sense: 100 },
  drone: { cooldown: 0.5, fuse: 3, speed: 160, blast: 70, coef: 3 },
  parry: { cooldown: 2, window: 0.3, windowMax: 0.6, block: 40, swing: 70, swingCoef: 1, repeatDelay: 0.25 },
  counter: { cooldown: 1.5 },
  long: { window: 2, windowMax: 1.2 },
  blade: { damage: 1.5, cooldown: 0.75 },
  charge: { limit: 6 },
  volley: { per: 0.06 },
  beam: { time: 0.3, length: 360, width: 6, dps: 40, tick: 0.1, turn: 3 },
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

export function aimKind(start: StartId): AimKind {
  if (start === 'armored' || start === 'evasive' || start === 'drone') return 'point';
  if (start === 'volley' || start === 'beam') return 'dir';
  return 'none';
}

const fix = (n: number, d = 1) => `${Number(n.toFixed(d))}`;

// 판에서 스킬 칸을 눌렀을 때 보여 줄 지금 수치.
export function skillLines(board: Board, char: CharId, start: StartId): string[] {
  const s = skillStats(board);
  if (!s) return [];
  const st = startOf(start);
  const out = [`시작 방향: ${st.name} — ${st.desc}`];
  if (char === 'turret') {
    out.push(
      `설치 쿨타임 ${fix(turretCooldown(s, start))}초 · 포탑 체력 ${Math.round(turretHp(s, start))} · 최대 ${SKILL.turret.max}개`,
      `설치 충격 범위 ${Math.round(SKILL.turret.shock * s.size)} · 피해 ${fix(s.power * 10 * SKILL.turret.shockCoef)}`,
    );
    if (start === 'drone') out.push(`자폭 피해 ${fix(s.power * 10 * SKILL.drone.coef)} · 범위 ${Math.round(SKILL.drone.blast * s.size)} · 굴러가는 속도 ${Math.round(SKILL.drone.speed * s.speed)}`);
    out.push('사거리·개수·성격 파츠: 효과 없음');
  } else if (char === 'parry') {
    out.push(
      `쿨타임 ${fix(parryCooldown(s, start))}초 · 저장 ${s.count}번`,
      `막는 시간 ${fix(parryWindow(s, start), 2)}초 · 막는 범위 ${Math.round(SKILL.parry.block * s.size)} · 휘두르는 범위 ${Math.round(SKILL.parry.swing * s.size)}`,
      start === 'counter' ? '휘두르기 피해 없음(반격 신호)' : `휘두르기 피해 ${fix(parryDamage(s, start))}`,
    );
    if (s.spec.repeatCoef > 0) out.push(`연발: 잠깐 뒤 한 번 더 휘두름(피해 ×${fix(s.spec.repeatCoef, 2)})`);
    out.push('탄속·그 밖의 성격 파츠: 효과 없음');
  } else {
    const limit = chargeLimit(s);
    if (start === 'volley') {
      out.push(`저장 한도 ${limit} · 쌓이는 속도 ×${fix(1 / s.cd, 2)}`, `내보낼 때 각 탄 피해 ×${fix(s.power, 2)} · 사거리 ×${fix(s.range, 2)} · 크기 ×${fix(s.size, 2)} · 탄속 ×${fix(s.speed, 2)}`);
    } else if (start === 'beam') {
      out.push(
        `게이지 한도 ${limit} · 쌓이는 속도 ×${fix(1 / s.cd, 2)} · 게이지 1당 ${SKILL.beam.time}초`,
        `빔 초당 피해 ${fix(SKILL.beam.dps * s.power)} · 길이 ${Math.round(SKILL.beam.length * s.range)} · 굵기 ${fix(SKILL.beam.width * s.size)} · 회전 ×${fix(s.speed, 2)}`,
      );
    } else {
      out.push(`충전 한도 ${limit} · 쌓이는 속도 ×${fix((SKILL.boost.gain * 1) / s.cd, 2)}(발동 1번당)`, `지속 ${fix(SKILL.boost.time * s.range)}초 · 충전 1당 공격 속도 +${SKILL.boost.per * 100}%`);
    }
  }
  out.push('스킬 칸 와이어: 3칸까지, 부하 없음, 형태 파츠는 효과 없음');
  return out;
}

const turretCooldown = (s: SkillStats, start: StartId) =>
  SKILL.turret.cooldown * s.cd * (start === 'armored' ? SKILL.armored.cooldown : start === 'drone' ? SKILL.drone.cooldown : 1);
const turretHp = (s: SkillStats, start: StartId) => SKILL.turret.hp * s.power * (start === 'armored' ? SKILL.armored.hp : 1);
const parryCooldown = (s: SkillStats, start: StartId) =>
  SKILL.parry.cooldown * s.cd * (start === 'counter' ? SKILL.counter.cooldown : start === 'blade' ? SKILL.blade.cooldown : 1);
const parryWindow = (s: SkillStats, start: StartId) => {
  const long = start === 'long';
  return Math.min(SKILL.parry.windowMax * (long ? SKILL.long.windowMax / SKILL.parry.windowMax : 1), SKILL.parry.window * s.range * (long ? SKILL.long.window : 1));
};
const parryDamage = (s: SkillStats, start: StartId) => (start === 'counter' ? 0 : 10 * s.power * SKILL.parry.swingCoef * (start === 'blade' ? SKILL.blade.damage : 1));
const chargeLimit = (s: SkillStats) => SKILL.charge.limit + Math.max(0, s.count - 1);

interface Turret extends Pos {
  hp: number;
  maxHp: number;
  age: number;
  contactAt: number;
  // 자폭 드론: 굴러가는 중인지.
  rolling: boolean;
  dead: boolean;
}

interface Stored {
  attack: AttackSpec;
  source: string;
}

// 전투 중 스킬 상태. Game이 매 프레임 부른다.
export class SkillRunner {
  readonly aim: AimKind;
  // 쿨타임: 다음 충전까지 남은 초와 저장된 횟수(패링 저장).
  cooldown = 0;
  charges = 1;
  turrets: Turret[] = [];
  // 패링: 막는 중 남은 시간, 이번 막기에서 성공했는지, 연발로 남은 휘두르기.
  parryLeft = 0;
  parried = false;
  private swings: { t: number; damage: number }[] = [];
  private flash = 0;
  // 충전: 저장한 공격, 게이지(광선·과급), 소수 누적.
  stored: Stored[] = [];
  gauge = 0;
  private fill = 0;
  // 광선: 남은 시간, 각도, 틱.
  beamLeft = 0;
  beamAngle = 0;
  private beamTick = 0;
  private beamDone = new Set<number>();
  // 과급: 남은 시간과 공격 속도 증가.
  boostLeft = 0;
  boostUp = 0;
  // 포탑 발사 차례.
  private turn = 0;
  // 이번 프레임에 포탑이 움직인 거리(회피 기동).
  private turretMoved = 0;
  // 조준 미리보기(월드 좌표). 끌거나 마우스로 겨누는 중일 때만.
  preview: Pos | null = null;
  // 광선을 돌릴 조준점(마우스). 없으면 가까운 적.
  aimPoint: Pos | null = null;

  constructor(
    readonly char: CharId,
    readonly start: StartId,
    private board: Board,
  ) {
    this.aim = aimKind(start);
  }

  stats(): SkillStats | null {
    return skillStats(this.board);
  }

  get turretMode(): boolean {
    return this.char === 'turret';
  }

  maxCharges(s: SkillStats): number {
    return this.char === 'parry' ? Math.max(1, s.count) : 1;
  }

  // 전투가 끝나거나 새로 시작할 때.
  reset(): void {
    this.cooldown = 0;
    const s = this.stats();
    this.charges = s ? this.maxCharges(s) : 1;
    this.turrets = [];
    this.parryLeft = 0;
    this.swings = [];
    this.stored = [];
    this.gauge = 0;
    this.fill = 0;
    this.beamLeft = 0;
    this.boostLeft = 0;
    this.boostUp = 0;
    this.preview = null;
  }

  private fullCooldown(s: SkillStats): number {
    if (this.char === 'turret') return turretCooldown(s, this.start);
    if (this.char === 'parry') return parryCooldown(s, this.start);
    return 0;
  }

  // 버튼 표시: 다시 쓸 수 있을 때까지의 비율(0이면 바로 쓸 수 있음)과 숫자.
  hud(): { wait: number; text: string; ready: boolean } {
    const s = this.stats();
    if (!s) return { wait: 0, text: '', ready: false };
    if (this.char === 'charge') {
      const limit = chargeLimit(s);
      const n = this.start === 'volley' ? this.stored.length : Math.floor(this.gauge);
      const busy = this.beamLeft > 0 || this.boostLeft > 0;
      return { wait: busy ? 1 : 1 - n / limit, text: `${n}/${limit}`, ready: n > 0 && !busy };
    }
    const max = this.maxCharges(s);
    const full = this.fullCooldown(s);
    const wait = this.charges > 0 ? 0 : full > 0 ? this.cooldown / full : 0;
    const text = this.char === 'parry' && max > 1 ? `${this.charges}` : this.char === 'turret' ? `${this.turrets.length}/${SKILL.turret.max}` : '';
    return { wait, text, ready: this.charges > 0 };
  }

  update(dt: number, game: Game): void {
    const s = this.stats();
    if (!s) return;
    this.flash = Math.max(0, this.flash - dt);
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

  // ---- 패링 ----

  private startParry(game: Game, s: SkillStats): void {
    this.parryLeft = parryWindow(s, this.start);
    this.parried = false;
    const dmg = parryDamage(s, this.start);
    if (dmg > 0) {
      this.swing(game, s, dmg);
      if (s.spec.repeatCoef > 0) this.swings.push({ t: SKILL.parry.repeatDelay, damage: dmg * s.spec.repeatCoef });
    }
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
    this.success(game);
    return true;
  }

  // 막는 중에는 피해를 받지 않는다. 날 세우기는 몸통 박치기 같은 다른 피해도 패링 성공으로 친다.
  blocksHurt(game: Game): boolean {
    if (!this.parrying) return false;
    if (this.start === 'blade') this.success(game);
    return true;
  }

  private success(game: Game): void {
    this.flash = 0.2;
    if (this.parried) return;
    this.parried = true;
    game.floater(game.player.x, game.player.y - 34, '패링!', '#bff3ff');
    game.vfx.hit(game.player.x, game.player.y, 0, '#bff3ff', true);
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
    if (this.turrets.length >= SKILL.turret.max) this.turrets.shift();
    const hp = turretHp(s, this.start);
    const t: Turret = { x, y, hp, maxHp: hp, age: 0, contactAt: -Infinity, rolling: false, dead: false };
    this.turrets.push(t);
    // 설치 충격: 둘레의 적에게 작은 피해와 스킬 칸의 명중 효과.
    const radius = SKILL.turret.shock * s.size;
    const damage = s.power * 10 * SKILL.turret.shockCoef;
    game.blasts.push({ x, y, radius, life: 0.3, color: 'rgb(255, 200, 120)' });
    this.hitAround(game, s, x, y, radius, damage, '설치 충격');
  }

  private hitAround(game: Game, s: SkillStats, x: number, y: number, radius: number, damage: number, tag: string): void {
    const a: AttackSpec = { ...s.spec, damage };
    for (const d of game.live()) {
      if (Math.hypot(d.x - x, d.y - y) > radius + d.r) continue;
      game.strikeFoe(d, damage, a, 'skill', tag);
      game.effects({ ...game.hitFrom(a, 'skill', d, Math.atan2(d.y - y, d.x - x)), splitCount: 0 }, d);
    }
  }

  // 판의 공격이 나갈 포탑(돌아가며). 포탑이 없으면 null(쏘지 않는다).
  origin(): Pos | null {
    const live = this.turrets.filter((t) => !t.dead && !t.rolling);
    if (live.length === 0) return null;
    this.turn = (this.turn + 1) % live.length;
    return live[this.turn];
  }

  // 판의 이동·정지 입력이 볼 움직인 거리(포탑 캐릭터는 포탑 기준).
  moved(playerMoved: number): number {
    return this.turretMode ? this.turretMoved : playerMoved;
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
      }
    }
    return false;
  }

  private hurtTurret(t: Turret, amount: number, game: Game): void {
    t.hp -= amount * game.field.hurt;
    game.hurts++;
    game.floater(t.x, t.y - 18, `-${Math.round(amount)}`, '#ffb35c');
    if (t.hp <= 0) {
      t.dead = true;
      game.blasts.push({ x: t.x, y: t.y, radius: 24, life: 0.3, color: 'rgb(255, 150, 70)' });
    }
  }

  private updateTurrets(dt: number, s: SkillStats, game: Game): void {
    this.turretMoved = 0;
    for (const t of this.turrets) {
      if (t.dead) continue;
      t.age += dt;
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
      if (this.start === 'evasive') this.evade(t, dt, game);
      if (this.start === 'drone') this.roll(t, dt, s, game);
    }
    this.turrets = this.turrets.filter((t) => !t.dead);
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
    const len = Math.hypot(vx, vy);
    if (len < 1e-6) return;
    const step = SKILL.evasive.speed * dt * Math.min(1, len);
    const x0 = t.x;
    const y0 = t.y;
    t.x = Math.min(Math.max(t.x + (vx / len) * step, 12), game.worldW - 12);
    t.y = Math.min(Math.max(t.y + (vy / len) * step, 12), game.worldH - 12);
    this.turretMoved = Math.max(this.turretMoved, Math.hypot(t.x - x0, t.y - y0));
  }

  private roll(t: Turret, dt: number, s: SkillStats, game: Game): void {
    if (t.age < SKILL.drone.fuse) return;
    const target = game.nearestFoe(t.x, t.y, []);
    t.rolling = true;
    if (!target) return;
    const dx = target.x - t.x;
    const dy = target.y - t.y;
    const d = Math.hypot(dx, dy);
    if (d <= target.r + SKILL.turret.radius) {
      t.dead = true;
      const radius = SKILL.drone.blast * s.size;
      game.blasts.push({ x: t.x, y: t.y, radius, life: 0.35, color: 'rgb(255, 120, 60)' });
      this.hitAround(game, s, t.x, t.y, radius, s.power * 10 * SKILL.drone.coef, '자폭');
      return;
    }
    const step = Math.min(d, SKILL.drone.speed * s.speed * dt);
    t.x += (dx / d) * step;
    t.y += (dy / d) * step;
  }

  // 장갑 포대: 포탑에서 나가는 피해 증가.
  modify(a: AttackSpec): void {
    if (this.start === 'armored') a.damage *= SKILL.armored.damage;
  }

  // ---- 충전 ----

  // 입력 발동을 저장한다. 저장했으면 true(쏘지 않는다). 과급은 쏘면서 충전만 쌓는다(false).
  store(act: Activation, cell: Cell): boolean {
    if (this.char !== 'charge') return false;
    const s = this.stats();
    if (!s) return false;
    const limit = chargeLimit(s);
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
    if (this.start === 'volley') {
      const n = this.stored.length;
      if (n === 0) return false;
      const bonus = 1 + SKILL.volley.per * (n - 1);
      for (const st of this.stored) game.launchDir(withSkill(st.attack, s, bonus), st.source, angle);
      this.stored = [];
      game.floater(game.player.x, game.player.y - 34, `일제 방출 ${n}`, '#ffe36b');
      return true;
    }
    if (this.start === 'beam') {
      const g = Math.floor(this.gauge);
      if (g <= 0 || this.beamLeft > 0) return false;
      this.gauge -= g;
      this.beamLeft = g * SKILL.beam.time;
      this.beamAngle = angle;
      this.beamTick = 0;
      this.beamDone.clear();
      return true;
    }
    const c = Math.floor(this.gauge);
    if (c <= 0 || this.boostLeft > 0) return false;
    this.gauge -= c;
    this.boostUp = SKILL.boost.per * c;
    this.boostLeft = SKILL.boost.time * s.range;
    game.floater(game.player.x, game.player.y - 34, `과급 +${Math.round(this.boostUp * 100)}%`, '#ffe36b');
    return true;
  }

  // 판 입력의 쿨타임에 곱하는 값(과급 중이면 짧아진다).
  rateMul(): number {
    return this.boostLeft > 0 ? 1 / (1 + this.boostUp) : 1;
  }

  aimAngle(game: Game, at: Pos | null): number {
    const p = game.player;
    if (at && Math.hypot(at.x - p.x, at.y - p.y) > 1) return Math.atan2(at.y - p.y, at.x - p.x);
    const t = game.nearestFoe(p.x, p.y, []);
    return t ? Math.atan2(t.y - p.y, t.x - p.x) : 0;
  }

  private updateCharge(dt: number, s: SkillStats, game: Game): void {
    if (this.boostLeft > 0) this.boostLeft = Math.max(0, this.boostLeft - dt);
    if (this.beamLeft <= 0) return;
    this.beamLeft = Math.max(0, this.beamLeft - dt);
    // 겨눈 쪽(마우스, 없으면 가까운 적)으로 돌린다. 돌리는 속도는 탄속 배수.
    const want = this.aimAngle(game, this.aimPoint);
    const diff = Math.atan2(Math.sin(want - this.beamAngle), Math.cos(want - this.beamAngle));
    const turn = SKILL.beam.turn * s.speed * dt;
    this.beamAngle += Math.max(-turn, Math.min(turn, diff));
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
    const damage = SKILL.beam.dps * s.power * SKILL.beam.tick;
    const a: AttackSpec = { ...s.spec, form: 'laser', damage: SKILL.beam.dps * s.power };
    for (const d of game.live()) {
      if (segDist(d, p, q) > d.r + w) continue;
      game.strikeFoe(d, damage, a, 'skill', '광선');
      if (this.beamDone.has(d.id) || d.dead) continue;
      this.beamDone.add(d.id);
      game.effects({ ...game.hitFrom(a, 'skill', d, this.beamAngle), splitCount: 0 }, d);
    }
  }

  // ---- 그리기 ----

  draw(g: CanvasRenderingContext2D, game: Game): void {
    const s = this.stats();
    for (const t of this.turrets) {
      const blink = t.rolling || (this.start === 'drone' && t.age > SKILL.drone.fuse - 1 && Math.floor(t.age * 8) % 2 === 0);
      g.fillStyle = this.start === 'drone' ? (blink ? '#ff5a3c' : '#ffb35c') : this.start === 'armored' ? '#c9a46a' : '#ffb35c';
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
    if (this.boostLeft > 0) {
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
