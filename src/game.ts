import { activate, cellKey, intervalOf, BASE_ATTACK, type AttackSpec, type Board, type Cell } from './board';
import type { Input } from './input';
import { distToPath, forkPaths, laserPath, type Point } from './laser';
import {
  BRANCH_DAMAGE,
  BRANCH_LENGTH,
  BURN_TIME,
  LASER_LENGTH,
  LASER_TICKS,
  LASER_TICK_DAMAGE,
  LASER_TIME,
  MAX_PROJECTILES,
  PLAYER_SPEED,
  SHOCK_RADIUS,
  SHOCK_TIME,
} from './tuning';

export const PLAYER_RADIUS = 12;
const SPREAD = 0.2;
export const DPS_WINDOW = 5;
const INVULN_TIME = 0.6;

// 공격받는 대상. 테스트 모드의 허수아비(체력 무한)와 웨이브의 적이 모두 Foe다.
export interface Foe {
  id: number;
  kind: string;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  burnDps: number;
  burnUntil: number;
  burnShown: number;
  burnSource: string;
  flash: number;
  dead: boolean;
}

interface EnemyBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  damage: number;
  life: number;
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

// source: 이 공격을 만든 입력 파츠의 칸 키. 적중 누적·피해 누적이 자기 와이어를 빼고 세는 데 쓴다.
// next: 이 공격이 맞은 자리에서 이어서 발동할 뒤 구간들.
interface Projectile {
  source: string;
  next: AttackSpec[];
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  damage: number;
  life: number;
  explodeRadius: number;
  explodeCoef: number;
  splitCount: number;
  splitCoef: number;
  burnDps: number;
  pierce: number;
  homing: number;
  hit: number[];
  child: boolean;
}

// origin이 없으면 플레이어를 따라다니며 가장 가까운 적을 겨눈다. 뒤 구간 레이저는 맞은 자리에서 고정 방향으로 나간다.
interface Beam {
  source: string;
  next: AttackSpec[];
  origin: Point | null;
  angle: number;
  skip: number;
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
  next: AttackSpec[];
  attack: AttackSpec;
  x: number;
  y: number;
  r: number;
  maxR: number;
  delay: number;
  hit: Set<number>;
}

export interface Blast {
  x: number;
  y: number;
  radius: number;
  life: number;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export class Game {
  onActivate: (cells: Cell[]) => void = () => {};

  onDeath: () => void = () => {};
  // 체력은 웨이브 모드에서만 줄어든다. 수치는 임시값.
  maxHp = 100;
  hp = 100;
  invuln = 0;
  w = 0;
  h = 0;
  time = 0;
  player = { x: 0, y: 0 };
  foes: Foe[] = [];
  showDamage = true;

  private ctx: CanvasRenderingContext2D;
  private placed = false;
  private nextId = 1;
  private enemyBullets: EnemyBullet[] = [];
  private projectiles: Projectile[] = [];
  private spawned: Projectile[] = [];
  private beams: Beam[] = [];
  private rings: Ring[] = [];
  blasts: (Blast & { color?: string })[] = [];
  private floaters: Floater[] = [];
  private progress = new Map<string, number>();
  private events: { source: string; hits: number; damage: number }[] = [];
  private damageLog: { t: number; amount: number }[] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    private input: Input,
    private board: Board,
    private director: Director,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
  }

  // 새 대상을 만든다. 체력을 주지 않으면 무한(허수아비)이다.
  addFoe(kind: string, x: number, y: number, r: number, hp = Infinity): Foe {
    const foe: Foe = {
      id: this.nextId++,
      kind,
      x,
      y,
      r,
      hp,
      maxHp: hp,
      burnDps: 0,
      burnUntil: 0,
      burnShown: 0,
      burnSource: '',
      flash: 0,
      dead: false,
    };
    this.foes.push(foe);
    return foe;
  }

  // 적이 플레이어를 맞힌다. 맞은 뒤 잠깐은 다시 맞지 않는다.
  hurtPlayer(amount: number): void {
    if (this.invuln > 0 || this.hp <= 0) return;
    this.hp = Math.max(0, this.hp - amount);
    this.invuln = INVULN_TIME;
    this.floater(this.player.x, this.player.y - 20, `-${Math.round(amount)}`, '#ff6b6b');
    if (this.hp <= 0) this.onDeath();
  }

  shootAtPlayer(x: number, y: number, angle: number, speed: number, damage: number, r = 5): void {
    this.enemyBullets.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r, damage, life: 5 });
  }

  floater(x: number, y: number, text: string, color: string): void {
    this.floaters.push({ x, y, text, color, life: 0.8 });
  }

  // 플레이어 쪽 공격과 적·적 탄을 모두 지운다(웨이브가 끝날 때).
  clearField(): void {
    this.foes = [];
    this.enemyBullets = [];
    this.projectiles = [];
    this.spawned = [];
    this.beams = [];
    this.rings = [];
    this.progress.clear();
    this.events = [];
  }

  // 플레이어를 가운데로 돌려놓는다(새 웨이브).
  resetPlayer(): void {
    this.player.x = this.w / 2;
    this.player.y = this.h / 2;
    this.invuln = 0;
  }

  private live(): Foe[] {
    return this.foes.filter((f) => !f.dead);
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.w = rect.width;
    this.h = rect.height;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!this.placed && this.w > 0) {
      this.player.x = this.w * 0.2;
      this.player.y = this.h * 0.5;
      this.placed = true;
    }
    this.director.resize?.(this);
    this.clampPlayer();
  }

  update(dt: number): void {
    this.time += dt;
    const moved = this.movePlayer(dt);
    this.runInputs(dt, moved);
    this.updateBeams(dt);
    this.updateRings(dt);
    this.moveProjectiles(dt);
    this.tickBurns(dt);
    this.director.update?.(dt, this);
    this.moveEnemyBullets(dt);
    this.foes = this.foes.filter((f) => !f.dead);
    this.invuln = Math.max(0, this.invuln - dt);
    this.tickVisuals(dt);
  }

  private moveEnemyBullets(dt: number): void {
    this.enemyBullets = this.enemyBullets.filter((b) => {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (Math.hypot(b.x - this.player.x, b.y - this.player.y) <= b.r + PLAYER_RADIUS) {
        this.hurtPlayer(b.damage);
        return false;
      }
      return b.life > 0 && b.x > -20 && b.x < this.w + 20 && b.y > -20 && b.y < this.h + 20;
    });
  }

  private movePlayer(dt: number): number {
    const m = this.input.move();
    const x0 = this.player.x;
    const y0 = this.player.y;
    this.player.x += m.x * PLAYER_SPEED * dt;
    this.player.y += m.y * PLAYER_SPEED * dt;
    this.clampPlayer();
    return Math.hypot(this.player.x - x0, this.player.y - y0);
  }

  private clampPlayer(): void {
    this.player.x = Math.min(Math.max(this.player.x, PLAYER_RADIUS), this.w - PLAYER_RADIUS);
    this.player.y = Math.min(Math.max(this.player.y, PLAYER_RADIUS), this.h - PLAYER_RADIUS);
  }

  // 모든 입력의 발동 기준은 쿨타임에서 나온다. 그래서 속사·가속 같은 쿨타임 파츠가 모든 입력에 똑같이 듣는다.
  // 한 프레임에 한 번만 발동하고, 남는 진행도는 한 번 분량까지만 남겨 연쇄가 폭주하지 않게 한다.
  private runInputs(dt: number, moved: number): void {
    const live = new Set<string>();
    const events = this.events;
    this.events = [];
    for (const cell of this.board.inputs()) {
      const part = this.board.get(cell.r, cell.c)!;
      const me = cellKey(cell);
      const k = `${me}:${part.id}`;
      live.add(k);
      const cd = intervalOf(this.board, cell);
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
          .filter((e) => e.source !== me)
          .reduce((s, e) => s + (part.trigger === 'hits' ? e.hits : e.damage), 0);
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

  private fire(cell: Cell): void {
    const target = this.nearestFoe(this.player.x, this.player.y, []);
    const act = activate(this.board, cell);
    if (!target || !act) return;
    const angle = Math.atan2(target.y - this.player.y, target.x - this.player.x);
    // 이어 터지기(맞은 자리에서 다음 공격)는 지금 쓰지 않는다. 나중에 특수 조합에서 next로 쓸 수 있게 남겨둔다.
    this.launch(act.attack, [], null, angle, cellKey(cell), -1);
    this.onActivate(act.cells);
  }

  // origin이 null이면 플레이어에게서 쏜다. skip은 이 공격이 다시 맞히지 않을 적(이어 터진 자리의 적).
  private launch(a: AttackSpec, next: AttackSpec[], origin: Point | null, angle: number, source: string, skip: number): void {
    if (a.form === 'laser') this.fireLaser(a, next, origin, angle, source, skip);
    else if (a.form === 'shockwave') this.fireShockwave(a, next, origin, source, skip);
    else this.shoot(a, next, origin, angle, source, skip);
  }

  // 앞 구간의 공격이 맞은 자리에서 뒤 구간을 발동한다. 맞은 적을 빼고 가장 가까운 적을 겨눈다.
  private follow(next: AttackSpec[], x: number, y: number, hitId: number, source: string, fallback: number): void {
    if (next.length === 0) return;
    const [a, ...rest] = next;
    const target = this.nearestFoe(x, y, [hitId]);
    const angle = target ? Math.atan2(target.y - y, target.x - x) : fallback;
    this.launch(a, rest, [x, y], angle, source, hitId);
  }

  private nearestFoe(x: number, y: number, skip: number[]): Foe | null {
    let best: Foe | null = null;
    let bestD = Infinity;
    for (const d of this.foes) {
      if (d.dead || skip.includes(d.id)) continue;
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

  private shoot(a: AttackSpec, next: AttackSpec[], origin: Point | null, base: number, source: string, skip: number): void {
    const [x, y] = origin ?? [this.player.x, this.player.y];
    for (const ang of this.offsets(a.count).map((o) => base + o)) {
      this.addProjectile({
        source,
        next,
        x,
        y,
        vx: Math.cos(ang) * a.speed,
        vy: Math.sin(ang) * a.speed,
        size: a.size,
        damage: a.damage,
        life: a.lifetime,
        explodeRadius: a.explodeRadius,
        explodeCoef: a.explodeCoef,
        splitCount: a.splitCount,
        splitCoef: a.splitCoef,
        burnDps: a.damage * a.burnCoef,
        pierce: a.pierce,
        homing: a.homing,
        hit: skip >= 0 ? [skip] : [],
        child: false,
      });
    }
  }

  // 레이저는 잠깐 유지되며 여러 번 연달아 피해를 준다.
  // 유도: 적 쪽으로 구부러짐. 관통: 효과 없음. 분열: 처음 닿은 적에서 갈래로 갈라짐.
  private fireLaser(a: AttackSpec, next: AttackSpec[], origin: Point | null, angle: number, source: string, skip: number): void {
    for (const offset of this.offsets(a.count)) {
      this.beams.push({
        source,
        next,
        origin,
        angle,
        skip,
        attack: a,
        offset,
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

  private fireShockwave(a: AttackSpec, next: AttackSpec[], origin: Point | null, source: string, skip: number): void {
    const [x, y] = origin ?? [this.player.x, this.player.y];
    for (let i = 0; i < a.count; i++) {
      this.rings.push({
        source,
        next,
        attack: a,
        x,
        y,
        r: 0,
        maxR: SHOCK_RADIUS * (a.speed / BASE_ATTACK.speed),
        delay: i * 0.12,
        hit: new Set(skip >= 0 ? [skip] : []),
      });
    }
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
        const ang = Math.atan2(d.y - ring.y, d.x - ring.x);
        const a = ring.attack;
        this.onHit(
          {
            source: ring.source,
            next: ring.next,
            x: d.x,
            y: d.y,
            vx: Math.cos(ang) * a.speed,
            vy: Math.sin(ang) * a.speed,
            size: a.size,
            damage: a.damage,
            life: 0,
            explodeRadius: a.explodeRadius,
            explodeCoef: a.explodeCoef,
            splitCount: a.splitCount,
            splitCoef: a.splitCoef,
            burnDps: a.damage * a.burnCoef,
            pierce: 0,
            homing: 0,
            hit: [],
            child: false,
          },
          d,
        );
      }
    }
    this.rings = this.rings.filter((ring) => ring.r < ring.maxR);
  }

  private updateBeams(dt: number): void {
    const target = this.nearestFoe(this.player.x, this.player.y, []);
    const toTarget = target ? Math.atan2(target.y - this.player.y, target.x - this.player.x) : 0;
    const all = this.live().map((d) => ({ x: d.x, y: d.y, r: d.r, id: d.id }));
    for (const b of this.beams) {
      const a = b.attack;
      const length = LASER_LENGTH * (a.speed / BASE_ATTACK.speed);
      const turn = a.homing / a.speed;
      const targets = all.filter((t) => t.id !== b.skip);
      const from: Point = b.origin ?? [this.player.x, this.player.y];
      const base = b.origin ? b.angle : toTarget;
      b.life -= dt;
      b.path = laserPath(from, base + b.offset, length, turn, targets);
      const fork = forkPaths(b.path, targets, a.size * 1.2, a.splitCount, length * BRANCH_LENGTH, turn);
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
      if (d.id === b.skip) continue;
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
    this.countHit(b.source);
    this.damage(d, a.damage * LASER_TICK_DAMAGE * mul, '#e8f4ff', b.source);
    if (b.effectsDone.has(d.id)) return;
    b.effectsDone.add(d.id);
    this.burn(d, a.damage * mul * a.burnCoef, b.source);
    this.explode(d.x, d.y, a.explodeRadius, a.damage * mul * a.explodeCoef, b.source);
    const [ox, oy] = b.origin ?? [this.player.x, this.player.y];
    this.follow(b.next, d.x, d.y, d.id, b.source, Math.atan2(d.y - oy, d.x - ox));
  }

  private burn(d: Foe, dps: number, source: string): void {
    if (dps <= 0) return;
    d.burnDps = Math.max(d.burnUntil > this.time ? d.burnDps : 0, dps);
    d.burnUntil = this.time + BURN_TIME;
    d.burnSource = source;
  }

  private explode(x: number, y: number, radius: number, damage: number, source: string): void {
    if (radius <= 0) return;
    this.blasts.push({ x, y, radius, life: 0.25 });
    for (const o of this.live()) {
      if (Math.hypot(o.x - x, o.y - y) <= radius + o.r) this.damage(o, damage, '#ffb35c', source);
    }
  }

  // 적중은 공격이 적에게 직접 닿은 횟수다. 폭발 범위 피해와 지속 피해는 적중이 아니다.
  private countHit(source: string): void {
    this.events.push({ source, hits: 1, damage: 0 });
  }

  // 투사체 목록을 도는 중에도 새 투사체가 생기므로(분열, 이어 터지기) 대기열에 모았다가 프레임 끝에 합친다.
  private addProjectile(p: Projectile): void {
    this.spawned.push(p);
  }

  private moveProjectiles(dt: number): void {
    const margin = 40;
    this.projectiles = this.projectiles.filter((p) => {
      if (p.homing > 0) this.steer(p, dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      const hit = this.foes.find(
        (d) => !d.dead && !p.hit.includes(d.id) && Math.hypot(d.x - p.x, d.y - p.y) <= d.r + p.size,
      );
      if (hit) {
        this.onHit(p, hit);
        p.hit.push(hit.id);
        if (p.pierce <= 0) return false;
        p.pierce--;
      }
      return (
        p.life > 0 && p.x > -margin && p.x < this.w + margin && p.y > -margin && p.y < this.h + margin
      );
    });
    for (const p of this.spawned) {
      if (this.projectiles.length >= MAX_PROJECTILES) this.projectiles.shift();
      this.projectiles.push(p);
    }
    this.spawned = [];
  }

  private steer(p: Projectile, dt: number): void {
    const target = this.nearestFoe(p.x, p.y, p.hit);
    if (!target) return;
    const speed = Math.hypot(p.vx, p.vy);
    const cur = Math.atan2(p.vy, p.vx);
    const want = Math.atan2(target.y - p.y, target.x - p.x);
    const diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
    const turn = Math.max(-p.homing * dt, Math.min(p.homing * dt, diff));
    p.vx = Math.cos(cur + turn) * speed;
    p.vy = Math.sin(cur + turn) * speed;
  }

  private onHit(p: Projectile, d: Foe): void {
    this.countHit(p.source);
    this.damage(d, p.damage, '#e8f4ff', p.source);
    this.burn(d, p.burnDps, p.source);
    this.explode(p.x, p.y, p.explodeRadius, p.damage * p.explodeCoef, p.source);
    if (!p.child) this.follow(p.next, d.x, d.y, d.id, p.source, Math.atan2(p.vy, p.vx));
    if (p.splitCount > 0 && !p.child) {
      const base = Math.atan2(p.vy, p.vx) + Math.PI / 2;
      const speed = Math.hypot(p.vx, p.vy) * 0.8;
      for (let i = 0; i < p.splitCount; i++) {
        const ang = base + (i * Math.PI * 2) / p.splitCount;
        this.addProjectile({
          ...p,
          next: [],
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          size: p.size * 0.7,
          damage: p.damage * p.splitCoef,
          burnDps: p.burnDps * p.splitCoef,
          life: 0.6,
          explodeRadius: p.explodeRadius * 0.6,
          splitCount: 0,
          pierce: 0,
          hit: [d.id],
          child: true,
        });
      }
    }
  }

  private damage(d: Foe, amount: number, color: string, source: string): void {
    if (d.dead) return;
    this.damageLog.push({ t: this.time, amount });
    this.events.push({ source, hits: 0, damage: amount });
    d.flash = 0.1;
    if (this.showDamage) {
      this.floaters.push({
        x: d.x + (Math.random() - 0.5) * 40,
        y: d.y - d.r - 6 - Math.random() * 16,
        text: amount >= 10 ? Math.round(amount).toString() : amount.toFixed(1),
        color,
        life: 0.7,
      });
    }
    this.hurtFoe(d, amount);
  }

  private hurtFoe(d: Foe, amount: number): void {
    d.hp -= amount;
    if (d.hp <= 0 && !d.dead) {
      d.dead = true;
      this.director.onKill?.(d, this);
    }
  }

  private tickBurns(dt: number): void {
    for (const d of this.live()) {
      if (d.burnUntil <= this.time) continue;
      const amount = d.burnDps * dt;
      this.damageLog.push({ t: this.time, amount });
      this.events.push({ source: d.burnSource, hits: 0, damage: amount });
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
  }

  private tickVisuals(dt: number): void {
    for (const d of this.foes) d.flash = Math.max(0, d.flash - dt);
    this.blasts = this.blasts.filter((b) => (b.life -= dt) > 0);
    this.floaters = this.floaters.filter((f) => {
      f.y -= 40 * dt;
      return (f.life -= dt) > 0;
    });
    const cutoff = this.time - DPS_WINDOW;
    while (this.damageLog.length > 0 && this.damageLog[0].t < cutoff) this.damageLog.shift();
  }

  dps(): number {
    const total = this.damageLog.reduce((s, e) => s + e.amount, 0);
    return total / Math.max(1, Math.min(DPS_WINDOW, this.time));
  }

  render(): void {
    const g = this.ctx;
    g.fillStyle = '#0a1628';
    g.fillRect(0, 0, this.w, this.h);

    g.strokeStyle = 'rgba(80, 200, 230, 0.07)';
    g.lineWidth = 1;
    for (let x = 0; x < this.w; x += 40) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, this.h);
      g.stroke();
    }
    for (let y = 0; y < this.h; y += 40) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(this.w, y);
      g.stroke();
    }

    this.director.drawBack?.(g, this);
    for (const d of this.foes) this.director.drawFoe(g, d, this);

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
    g.globalAlpha = 1;
    g.lineCap = 'butt';
    g.lineJoin = 'miter';

    for (const ring of this.rings) {
      if (ring.delay > 0) continue;
      g.strokeStyle = `rgba(180, 140, 255, ${0.9 - (ring.r / ring.maxR) * 0.6})`;
      g.lineWidth = ring.attack.size * 2;
      g.beginPath();
      g.arc(ring.x, ring.y, Math.max(1, ring.r), 0, Math.PI * 2);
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
      g.fillStyle = p.explodeRadius > 0 ? '#ffb35c' : p.burnDps > 0 ? '#ff6b4a' : '#bff3ff';
      g.beginPath();
      g.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      g.fill();
    }

    g.fillStyle = '#ff7a4a';
    for (const b of this.enemyBullets) {
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      g.fill();
    }

    g.globalAlpha = this.invuln > 0 && Math.floor(this.invuln * 12) % 2 === 0 ? 0.4 : 1;
    g.fillStyle = '#4fe3ff';
    g.beginPath();
    g.arc(this.player.x, this.player.y, PLAYER_RADIUS, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#e8fbff';
    g.lineWidth = 2;
    g.stroke();
    g.globalAlpha = 1;

    g.textAlign = 'center';
    g.font = 'bold 14px system-ui, sans-serif';
    for (const f of this.floaters) {
      g.globalAlpha = Math.min(1, f.life / 0.3);
      g.fillStyle = f.color;
      g.fillText(f.text, f.x, f.y);
    }
    g.globalAlpha = 1;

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
  }

  projectileCount(): number {
    return this.projectiles.length;
  }
}
