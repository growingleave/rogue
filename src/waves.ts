// 웨이브 방어 모드. 모든 수치는 임시값이며, 적 체력 곡선은 scripts/values.ts의 피해 측정으로 맞춘다.
import { PLAYER_RADIUS, type Director, type Foe, type Game } from './game';

export type EnemyKind =
  | 'grunt'
  | 'runner'
  | 'swarm'
  | 'shooter'
  | 'bomber'
  | 'charger'
  | 'brute'
  | 'splitter'
  | 'mini'
  | 'boss';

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

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  grunt: { name: '졸개', hp: 20, speed: 70, r: 13, contact: 8, gold: 1, color: '#e0605a', cost: 1, from: 1, weight: 3, desc: '곧장 다가온다.' },
  runner: { name: '질주병', hp: 10, speed: 135, r: 10, contact: 6, gold: 1, color: '#ff9f43', cost: 1, from: 2, weight: 2, desc: '빠르게 흔들리며 다가온다.' },
  swarm: { name: '벌레떼', hp: 6, speed: 105, r: 8, contact: 4, gold: 1, color: '#d9c84a', cost: 5, from: 3, group: 6, weight: 1.5, desc: '여섯 마리가 한 곳에서 몰려온다.' },
  shooter: { name: '사수', hp: 25, speed: 60, r: 13, contact: 6, gold: 3, color: '#b98cff', cost: 3, from: 4, weight: 1.5, desc: '거리를 두고 빛난 뒤 탄을 쏜다.' },
  bomber: { name: '자폭병', hp: 16, speed: 100, r: 12, contact: 0, gold: 2, color: '#ffd23f', cost: 2, from: 6, weight: 1.2, desc: '가까이 오면 멈춰 깜빡이다 터진다. 먼저 잡으면 터지지 않는다.' },
  charger: { name: '돌진병', hp: 45, speed: 55, r: 15, contact: 14, gold: 3, color: '#4bd0a0', cost: 3, from: 7, weight: 1.2, desc: '선으로 방향을 예고한 뒤 빠르게 돌진한다.' },
  brute: { name: '중장병', hp: 110, speed: 42, r: 22, contact: 18, gold: 5, color: '#c46a3a', cost: 5, from: 8, weight: 1, desc: '느리지만 단단하고 아프다.' },
  splitter: { name: '분열체', hp: 45, speed: 58, r: 17, contact: 10, gold: 2, color: '#7bd35a', cost: 4, from: 9, weight: 1, desc: '죽으면 빠른 조각 셋으로 갈라진다.' },
  mini: { name: '조각', hp: 9, speed: 120, r: 8, contact: 5, gold: 0, color: '#7bd35a', cost: 0, from: 99, desc: '분열체에서 나온다.' },
  boss: { name: '거대 코어', hp: 500, speed: 38, r: 34, contact: 25, gold: 40, color: '#ff3b3b', cost: 0, from: 99, desc: '사방으로 탄을 뿌리고 졸개를 부른다.' },
};

export const LAST_WAVE = 20;
export const isBossWave = (n: number) => n > 0 && n % 5 === 0;
// 적 체력 배수. 측정 결과에 맞춘 임시 곡선(docs/DEVELOPMENT_PLAN.md 참고).
export const hpScale = (n: number) => 1 + 0.58 * Math.max(0, n - 1) ** 0.8;
export const damageScale = (n: number) => 1 + 0.06 * (n - 1);
export const waveBudget = (n: number) => Math.round(8 + 4 * n);
export const waveDuration = (n: number) => Math.min(20 + 2 * n, 45);
// 웨이브를 넘기면 받는 골드.
export const clearBonus = (n: number) => 3 + n;

export interface Spawn {
  kind: EnemyKind;
  t: number;
}

// 웨이브 n의 등장 계획. 예산 안에서 나올 수 있는 적을 무작위로 뽑아, 웨이브 시간의 앞 75%에 흩뿌린다.
// 보스 웨이브는 처음에 보스가 나오고, 예산의 절반만큼 다른 적이 함께 나온다.
export function planWave(n: number, rng: () => number = Math.random): Spawn[] {
  const kinds = (Object.keys(ENEMIES) as EnemyKind[]).filter((k) => ENEMIES[k].cost > 0 && ENEMIES[k].from <= n);
  const boss = isBossWave(n);
  let budget = boss ? Math.round(waveBudget(n) * 0.5) : waveBudget(n);
  const span = (boss ? 40 : waveDuration(n)) * 0.75;
  const out: Spawn[] = boss ? [{ kind: 'boss', t: 1 }] : [];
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
  kind: EnemyKind;
  x: number;
  y: number;
  t: number;
}

const MARKER_TIME = 0.8;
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

  private plan: Spawn[] = [];
  private markers: Marker[] = [];
  private states = new Map<number, EnemyState>();
  private boss: Foe | null = null;

  constructor(private rng: () => number = Math.random) {}

  start(n: number, game: Game): void {
    this.wave = n;
    this.elapsed = 0;
    this.plan = planWave(n, this.rng);
    this.markers = [];
    this.states.clear();
    this.boss = null;
    game.clearField();
    game.resetPlayer();
    game.hp = game.maxHp;
    this.active = true;
  }

  timeLeft(): number {
    return Math.max(0, waveDuration(this.wave) - this.elapsed);
  }

  update(dt: number, game: Game): void {
    if (!this.active) return;
    this.elapsed += dt;
    while (this.plan.length > 0 && this.plan[0].t <= this.elapsed) {
      const s = this.plan.shift()!;
      const [x, y] = this.edgePoint(game);
      this.markers.push({ kind: s.kind, x, y, t: MARKER_TIME });
    }
    this.markers = this.markers.filter((m) => {
      m.t -= dt;
      if (m.t > 0) return true;
      const group = ENEMIES[m.kind].group ?? 1;
      for (let i = 0; i < group; i++) {
        const a = (i / group) * Math.PI * 2;
        const off = group > 1 ? 18 : 0;
        this.spawn(m.kind, m.x + Math.cos(a) * off, m.y + Math.sin(a) * off, game);
      }
      return false;
    });
    for (const f of game.foes) if (!f.dead) this.think(f, dt, game);
    this.separate(game);
    if (!isBossWave(this.wave) && this.elapsed >= waveDuration(this.wave)) this.finish(game);
  }

  private finish(game: Game): void {
    if (!this.active) return;
    this.active = false;
    game.clearField();
    this.onGold(clearBonus(this.wave));
    this.onClear(this.wave);
  }

  spawn(kind: EnemyKind, x: number, y: number, game: Game): Foe {
    const def = ENEMIES[kind];
    const foe = game.addFoe(kind, x, y, def.r, def.hp * hpScale(this.wave));
    this.states.set(foe.id, { kind, state: 'walk', t: 0, cd: 1 + this.rng() * 1.5, cd2: 4, dir: 0 });
    if (kind === 'boss') this.boss = foe;
    return foe;
  }

  // 화면 가장자리에서 등장한다. 플레이어와 너무 가까우면 반대쪽으로 옮긴다.
  private edgePoint(game: Game): [number, number] {
    const m = 24;
    const side = Math.floor(this.rng() * 4);
    const u = this.rng();
    let x = side < 2 ? m + u * (game.w - 2 * m) : side === 2 ? m : game.w - m;
    let y = side === 0 ? m : side === 1 ? game.h - m : m + u * (game.h - 2 * m);
    if (Math.hypot(x - game.player.x, y - game.player.y) < 180) {
      x = game.w - x;
      y = game.h - y;
    }
    return [x, y];
  }

  private think(f: Foe, dt: number, game: Game): void {
    const st = this.states.get(f.id);
    if (!st) return;
    const def = ENEMIES[st.kind];
    const dmg = damageScale(this.wave);
    const px = game.player.x;
    const py = game.player.y;
    const dist = Math.hypot(px - f.x, py - f.y);
    const toward = Math.atan2(py - f.y, px - f.x);
    let angle = toward;
    let speed = def.speed;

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
          speed = 500;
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
            if (Math.hypot(px - f.x, py - f.y) <= BOMB_RADIUS + PLAYER_RADIUS) game.hurtPlayer(20 * dmg);
          }
        } else if (dist < f.r + PLAYER_RADIUS + 30) {
          st.state = 'fuse';
          st.t = 0.6;
          speed = 0;
        }
        break;
      }
      case 'boss': {
        st.cd -= dt;
        st.cd2 -= dt;
        if (st.cd <= 0) {
          const n = 14;
          for (let i = 0; i < n; i++) game.shootAtPlayer(f.x, f.y, toward + (i / n) * Math.PI * 2, 150, 10 * dmg, 6);
          st.cd = f.hp < f.maxHp / 2 ? 2 : 3;
        }
        if (st.cd2 <= 0) {
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2;
            this.spawn('grunt', f.x + Math.cos(a) * 50, f.y + Math.sin(a) * 50, game);
          }
          st.cd2 = 7;
        }
        break;
      }
    }

    f.x += Math.cos(angle) * speed * dt;
    f.y += Math.sin(angle) * speed * dt;
    f.x = Math.min(Math.max(f.x, f.r), game.w - f.r);
    f.y = Math.min(Math.max(f.y, f.r), game.h - f.r);
    if (def.contact > 0 && Math.hypot(px - f.x, py - f.y) <= f.r + PLAYER_RADIUS) game.hurtPlayer(def.contact * dmg);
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
        const ka = a.kind === 'boss' ? 0 : b.kind === 'boss' ? 2 : 1;
        const kb = 2 - ka;
        a.x -= (dx / d) * push * ka;
        a.y -= (dy / d) * push * ka;
        b.x += (dx / d) * push * kb;
        b.y += (dy / d) * push * kb;
      }
    }
  }

  onKill(f: Foe, game: Game): void {
    const st = this.states.get(f.id);
    this.states.delete(f.id);
    if (!st || !this.active) return;
    this.kills++;
    const gold = ENEMIES[st.kind].gold;
    if (gold > 0) {
      this.onGold(gold);
      game.floater(f.x, f.y - f.r - 4, `+${gold}`, '#ffd76a');
    }
    if (st.kind === 'splitter') {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        this.spawn('mini', f.x + Math.cos(a) * 14, f.y + Math.sin(a) * 14, game);
      }
    }
    if (st.kind === 'boss') this.finish(game);
  }

  drawBack(g: CanvasRenderingContext2D, game: Game): void {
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
    const st = this.states.get(f.id);
    const def = ENEMIES[(st?.kind ?? f.kind) as EnemyKind] ?? ENEMIES.grunt;
    let color = def.color;
    if (st?.state === 'aim' || st?.state === 'fuse') color = Math.floor(game.time * 14) % 2 ? '#ffffff' : def.color;
    if (f.flash > 0) color = '#ffffff';
    g.fillStyle = color;
    g.beginPath();
    switch (st?.kind) {
      case 'shooter':
      case 'boss':
        polygon(g, f.x, f.y, f.r, st.kind === 'boss' ? 8 : 4, game.time * (st.kind === 'boss' ? 0.5 : 0));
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
    if (f.hp < f.maxHp && st?.kind !== 'boss') {
      const w = f.r * 2;
      g.fillStyle = 'rgba(0, 0, 0, 0.5)';
      g.fillRect(f.x - f.r, f.y - f.r - 7, w, 3);
      g.fillStyle = '#7dff9a';
      g.fillRect(f.x - f.r, f.y - f.r - 7, w * Math.max(0, f.hp / f.maxHp), 3);
    }
  }

  hud(g: CanvasRenderingContext2D, game: Game): void {
    if (this.wave === 0) return;
    g.textAlign = 'left';
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillStyle = '#e8f4ff';
    const boss = this.boss && !this.boss.dead ? this.boss : null;
    const right = isBossWave(this.wave) ? '보스 웨이브' : `남은 시간 ${Math.ceil(this.timeLeft())}초`;
    g.fillText(`웨이브 ${this.wave}/${LAST_WAVE} · ${right}`, 12, 22);
    bar(g, 12, 30, 140, 10, game.hp / game.maxHp, '#4fe3ff');
    g.font = '12px system-ui, sans-serif';
    g.fillText(`체력 ${Math.ceil(game.hp)}/${game.maxHp}`, 158, 39);
    g.textAlign = 'right';
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillStyle = '#ffd76a';
    g.fillText(`골드 ${this.gold()}`, game.w - 12, 22);
    if (boss) {
      const w = Math.min(320, game.w - 40);
      bar(g, (game.w - w) / 2, game.h - 24, w, 10, boss.hp / boss.maxHp, '#ff3b3b');
      g.textAlign = 'center';
      g.fillStyle = '#ffd0d0';
      g.font = '12px system-ui, sans-serif';
      g.fillText(ENEMIES.boss.name, game.w / 2, game.h - 30);
    }
  }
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
