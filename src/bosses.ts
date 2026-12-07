// 보스 4종과 보스가 쓰는 바닥 위험(예고 원, 충격파, 불길, 레이저). 모든 수치는 임시값.
// 체력 단계: 66%·33% 이하로 내려가면 다음 단계로 바뀌며 패턴이 강해진다.
import { PLAYER_RADIUS, type Foe, type Game } from './game';

export type BossKind = 'core' | 'crusher' | 'fortress' | 'mother' | 'clone';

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

export const BOSSES: Record<BossKind, BossDef> = {
  core: { name: '거대 코어', hp: 500, speed: 38, r: 34, contact: 25, gold: 40, color: '#ff3b3b', sides: 8, desc: '나선 탄막, 빈틈 있는 원형 탄막, 졸개 소환.' },
  crusher: { name: '파쇄 전차', hp: 520, speed: 60, r: 32, contact: 28, gold: 40, color: '#ff8a3b', sides: 3, desc: '예고선 뒤 벽까지 돌진, 벽 충돌 충격파, 불길, 파편.' },
  fortress: { name: '포격 요새', hp: 600, speed: 14, r: 40, contact: 25, gold: 40, color: '#c77dff', sides: 6, desc: '예측 포격, 회전 레이저, 사수 소환.' },
  mother: { name: '분열 모체', hp: 650, speed: 45, r: 38, contact: 22, gold: 40, color: '#5fd35a', sides: 12, desc: '벌레떼 소환, 66%·33%에서 분신 둘, 마지막 하나는 폭주.' },
  clone: { name: '모체 분신', hp: 0, speed: 70, r: 22, contact: 14, gold: 4, color: '#a8f07a', sides: 7, desc: '모체에서 갈라져 나온다. 탄막형과 돌진형.' },
};

// 보스 웨이브마다 나오는 보스(고정).
export const BOSS_OF_WAVE: Record<number, BossKind> = { 5: 'core', 10: 'crusher', 15: 'fortress', 20: 'mother' };
export const bossOfWave = (n: number): BossKind => BOSS_OF_WAVE[n] ?? 'core';
export const waveOfBoss = (k: BossKind): number => Number(Object.keys(BOSS_OF_WAVE).find((w) => BOSS_OF_WAVE[+w] === k) ?? 5);
export const isBossKind = (k: string): k is BossKind => k in BOSSES;

// 분신 체력: 모체 최대 체력의 비율(임시).
const CLONE_HP = 0.18;
const PHASES = [0.66, 0.33];

type Summon = (kind: string, x: number, y: number) => void;

// 바닥 위험. 예고(warn) 동안은 그림만 보이고, 끝나면 실제로 아프다.
type Hazard =
  | { kind: 'zone'; x: number; y: number; r: number; warn: number; dmg: number }
  | { kind: 'ring'; x: number; y: number; r: number; max: number; speed: number; dmg: number; hit: boolean }
  | { kind: 'fire'; x: number; y: number; r: number; life: number; dmg: number }
  | { kind: 'beam'; owner: number; angle: number; spin: number; len: number; warn: number; life: number; dmg: number };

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
  // 분신: 탄막형(0)·돌진형(1).
  role: number;
  enraged: boolean;
  lastFire: number;
}

export class BossFight {
  hazards: Hazard[] = [];
  brains = new Map<number, Brain>();
  // 웨이브의 주 보스(체력바에 표시).
  main: Foe | null = null;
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
    this.banner = 0;
    this.motherSplitDone = false;
  }

  register(foe: Foe, kind: BossKind, role = 0): void {
    this.brains.set(foe.id, {
      kind,
      phase: 1,
      state: 'walk',
      t: 1.2,
      cd: 1.5,
      cd2: 4,
      cd3: 6,
      dir: 0,
      spin: 0,
      count: 0,
      gap: 0,
      role,
      enraged: false,
      lastFire: 0,
    });
    if (kind !== 'clone') {
      this.main = foe;
      this.banner = 2.5;
    }
  }

  isBoss(f: Foe): boolean {
    return this.brains.has(f.id);
  }

  // 보스가 하나라도 살아 있는지(분신 포함).
  anyAlive(game: Game): boolean {
    return game.foes.some((f) => !f.dead && this.brains.has(f.id));
  }

  onKill(f: Foe): void {
    this.brains.delete(f.id);
    this.hazards = this.hazards.filter((h) => h.kind !== 'beam' || h.owner !== f.id);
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
    const dmg = this.dmgScale();
    const p = game.player;
    const toward = Math.atan2(p.y - f.y, p.x - f.x);
    const dist = Math.hypot(p.x - f.x, p.y - f.y);

    // 체력 단계
    const frac = f.hp / f.maxHp;
    const phase = frac > PHASES[0] ? 1 : frac > PHASES[1] ? 2 : 3;
    if (b.kind !== 'clone' && phase > b.phase) {
      b.phase = phase;
      game.floater(f.x, f.y - f.r - 18, `${phase}단계!`, '#ff9f9f');
      game.blasts.push({ x: f.x, y: f.y, radius: f.r + 30, life: 0.4, color: 'rgb(255, 120, 120)' });
      if (b.kind === 'mother') this.splitMother(f, game);
      if (b.kind === 'crusher') b.count = 0;
    }
    // 분열 모체: 분신이 다 나온 뒤 마지막 하나가 남으면 폭주한다.
    if ((b.kind === 'mother' || b.kind === 'clone') && !b.enraged && aliveCount === 1 && this.motherSplitDone) {
      b.enraged = true;
      game.floater(f.x, f.y - f.r - 18, '폭주!', '#ff6b6b');
    }
    const rage = b.enraged ? 0.6 : 1;

    let angle = toward;
    let speed = def.speed * game.speedFactor(f) * (b.enraged ? 1.6 : 1);

    switch (b.kind) {
      case 'core':
        speed = dist < 220 ? 0 : speed;
        this.core(f, b, dt, game, summon, dmg);
        break;
      case 'crusher': {
        const r = this.crusher(f, b, dt, game, dmg, toward);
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
          b.cd = 2.4 * rage;
        }
        if (b.cd2 <= 0) {
          summon('swarm', f.x + Math.cos(toward + Math.PI) * 60, f.y + Math.sin(toward + Math.PI) * 60);
          b.cd2 = 6 * rage;
        }
        break;
      case 'clone': {
        const r = this.clone(f, b, dt, game, dmg, toward, rage);
        angle = r.angle;
        speed = r.speed * (b.enraged ? 1.6 : 1);
        break;
      }
    }

    f.x += Math.cos(angle) * speed * dt;
    f.y += Math.sin(angle) * speed * dt;
    f.x = Math.min(Math.max(f.x, f.r), game.worldW - f.r);
    f.y = Math.min(Math.max(f.y, f.r), game.worldH - f.r);
    const contact = b.state === 'dash' ? def.contact * 1.4 : def.contact;
    if (Math.hypot(p.x - f.x, p.y - f.y) <= f.r + PLAYER_RADIUS) game.hurtPlayer(contact * dmg);
  }

  // 거대 코어: 1단계 나선, 2단계 빈틈 원형 탄막 + 졸개, 3단계 둘을 번갈아 빠르게.
  private core(f: Foe, b: Brain, dt: number, game: Game, summon: Summon, dmg: number): void {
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
    if (b.state === 'walk') b.state = b.phase === 2 ? 'ringwarn' : 'spiral';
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
          b.gap = this.rng() * Math.PI * 2;
        }
        break;
      case 'ringwarn':
        if (b.t <= 0) {
          const n = 30;
          const gapHalf = 0.42;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            const d = Math.atan2(Math.sin(a - b.gap), Math.cos(a - b.gap));
            if (Math.abs(d) < gapHalf) continue;
            game.shootAtPlayer(f.x, f.y, a, fast ? 165 : 140, 10 * dmg, 7);
          }
          b.count++;
          const more = fast ? b.count < 2 : true;
          if (more && !(b.phase === 2 && b.count >= 3)) {
            b.state = 'ringwarn';
            b.t = fast ? 0.7 : 1.6;
            b.gap = this.rng() * Math.PI * 2;
          } else {
            b.state = fast ? 'spiral' : 'rest';
            b.t = fast ? 2.5 : 1;
            b.count = 0;
          }
        }
        break;
    }
  }

  // 파쇄 전차: 걷기 → 예고선 → 벽까지 돌진 → 벽 충돌 충격파. 2단계 3연속 돌진+불길, 3단계 충돌 파편.
  private crusher(f: Foe, b: Brain, dt: number, game: Game, dmg: number, toward: number): { angle: number; speed: number } {
    const def = BOSSES.crusher;
    b.t -= dt;
    switch (b.state) {
      case 'walk':
        if (b.t <= 0) {
          b.state = 'wind';
          b.t = b.phase >= 2 && b.count > 0 ? 0.55 : 0.85;
          b.dir = toward;
        }
        return { angle: toward, speed: def.speed * game.speedFactor(f) };
      case 'wind':
        // 예고 중에는 플레이어를 살짝 따라 조준한다(마지막 0.3초는 고정).
        if (b.t > 0.3) b.dir += Math.atan2(Math.sin(toward - b.dir), Math.cos(toward - b.dir)) * Math.min(1, dt * 3);
        if (b.t <= 0) {
          b.state = 'dash';
          b.t = 2;
          b.lastFire = 0;
        }
        return { angle: b.dir, speed: 0 };
      case 'dash': {
        const speed = 720 * game.speedFactor(f);
        if (b.phase >= 2) {
          b.lastFire += speed * dt;
          if (b.lastFire >= 40) {
            b.lastFire = 0;
            this.hazards.push({ kind: 'fire', x: f.x, y: f.y, r: 24, life: 2.5, dmg: 6 * dmg });
          }
        }
        const nx = f.x + Math.cos(b.dir) * speed * dt;
        const ny = f.y + Math.sin(b.dir) * speed * dt;
        const hitWall = nx <= f.r || ny <= f.r || nx >= game.worldW - f.r || ny >= game.worldH - f.r;
        if (hitWall || b.t <= 0) {
          this.hazards.push({ kind: 'ring', x: f.x, y: f.y, r: f.r, max: 240, speed: 380, dmg: 14 * dmg, hit: false });
          game.blasts.push({ x: f.x, y: f.y, radius: 60, life: 0.3, color: 'rgb(255, 160, 80)' });
          if (b.phase >= 3) {
            for (let i = 0; i < 16; i++) game.shootAtPlayer(f.x, f.y, (i / 16) * Math.PI * 2 + this.rng() * 0.2, 210, 8 * dmg, 5);
          }
          b.count++;
          const chain = b.phase >= 2 ? 3 : 1;
          if (b.count < chain) {
            b.state = 'wind';
            b.t = 0.55;
            b.dir = toward;
          } else {
            b.state = 'stun';
            b.t = 1.1;
            b.count = 0;
          }
        }
        return { angle: b.dir, speed };
      }
      case 'stun':
        if (b.t <= 0) {
          b.state = 'walk';
          b.t = b.phase >= 3 ? 0.8 : 1.4;
        }
        return { angle: toward, speed: 0 };
    }
    return { angle: toward, speed: 0 };
  }

  // 포격 요새: 예측 포격, 2단계 회전 레이저 + 사수, 3단계 레이저 두 줄 + 포격 강화.
  private fortress(f: Foe, b: Brain, dt: number, game: Game, summon: Summon, dmg: number, toward: number): void {
    b.cd -= dt;
    b.cd2 -= dt;
    b.cd3 -= dt;
    if (b.cd <= 0) {
      const p = game.player;
      const lp = this.lastPlayer;
      const n = b.phase >= 3 ? 4 : 3;
      const spots: [number, number][] = [
        [p.x, p.y],
        [p.x + lp.vx * 1.1, p.y + lp.vy * 1.1],
      ];
      while (spots.length < n) {
        const a = this.rng() * Math.PI * 2;
        const d = 60 + this.rng() * 120;
        spots.push([p.x + Math.cos(a) * d, p.y + Math.sin(a) * d]);
      }
      for (const [x, y] of spots) this.hazards.push({ kind: 'zone', x, y, r: 70, warn: 1.1, dmg: 16 * dmg });
      b.cd = b.phase === 2 ? 3.2 : 2.2;
    }
    if (b.phase >= 2 && b.cd2 <= 0 && !this.hazards.some((h) => h.kind === 'beam' && h.owner === f.id)) {
      const spin = (this.rng() < 0.5 ? -1 : 1) * (b.phase >= 3 ? 0.75 : 0.6);
      const beams = b.phase >= 3 ? 2 : 1;
      for (let i = 0; i < beams; i++) {
        this.hazards.push({ kind: 'beam', owner: f.id, angle: toward + i * Math.PI, spin, len: 1000, warn: 1, life: 3.5, dmg: 12 * dmg });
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

  private motherSplitDone = false;

  // 분열 모체: 단계가 바뀔 때 분신 둘(탄막형·돌진형)을 내보낸다.
  private splitMother(f: Foe, game: Game): void {
    for (let role = 0; role < 2; role++) {
      const a = this.rng() * Math.PI * 2;
      const x = f.x + Math.cos(a) * (f.r + 30);
      const y = f.y + Math.sin(a) * (f.r + 30);
      const clone = game.addFoe('clone', x, y, BOSSES.clone.r, f.maxHp * CLONE_HP);
      this.register(clone, 'clone', role);
    }
    if (this.brains.get(f.id)!.phase >= 3) this.motherSplitDone = true;
  }

  private clone(f: Foe, b: Brain, dt: number, game: Game, dmg: number, toward: number, rage: number): { angle: number; speed: number } {
    const def = BOSSES.clone;
    b.cd -= dt;
    if (b.role === 0) {
      // 탄막형: 거리를 두고 원형 10발
      const dist = Math.hypot(game.player.x - f.x, game.player.y - f.y);
      if (b.cd <= 0) {
        for (let i = 0; i < 10; i++) game.shootAtPlayer(f.x, f.y, toward + (i / 10) * Math.PI * 2, 150, 8 * dmg, 6);
        b.cd = 1.6 * rage;
      }
      const angle = dist < 200 ? toward + Math.PI : dist > 300 ? toward : toward + Math.PI / 2;
      return { angle, speed: def.speed * game.speedFactor(f) };
    }
    // 돌진형: 예고선 → 짧은 돌진
    b.t -= dt;
    if (b.state === 'wind') {
      if (b.t <= 0) {
        b.state = 'dash';
        b.t = 0.45;
      }
      return { angle: b.dir, speed: 0 };
    }
    if (b.state === 'dash') {
      if (b.t <= 0) {
        b.state = 'walk';
        b.cd = 1.8 * rage;
      }
      return { angle: b.dir, speed: 540 * game.speedFactor(f) };
    }
    if (b.cd <= 0) {
      b.state = 'wind';
      b.t = 0.6;
      b.dir = toward;
      return { angle: toward, speed: 0 };
    }
    return { angle: toward, speed: def.speed * game.speedFactor(f) };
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
        case 'beam': {
          const o = game.foes.find((f) => f.id === h.owner && !f.dead);
          if (!o) continue;
          if (h.warn > 0) {
            h.warn -= dt;
            break;
          }
          h.life -= dt;
          h.angle += h.spin * dt;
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
          const k = 1 - h.warn / 1.1;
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
            g.strokeStyle = '#ffe0e6';
            g.lineWidth = 6;
            g.stroke();
          }
          break;
        }
      }
    }
    // 돌진 예고선
    for (const f of game.foes) {
      const b = this.brains.get(f.id);
      if (!b || b.state !== 'wind') continue;
      const len = b.kind === 'clone' ? 260 : rayToWall(f.x, f.y, b.dir, game.worldW, game.worldH);
      g.strokeStyle = `rgba(255, 80, 80, ${0.35 + 0.35 * blink})`;
      g.lineWidth = f.r * 1.4;
      g.lineCap = 'butt';
      g.beginPath();
      g.moveTo(f.x, f.y);
      g.lineTo(f.x + Math.cos(b.dir) * len, f.y + Math.sin(b.dir) * len);
      g.stroke();
    }
    // 거대 코어 원형 탄막 예고: 빈틈 쪽을 밝게 표시
    for (const f of game.foes) {
      const b = this.brains.get(f.id);
      if (!b || b.kind !== 'core' || b.state !== 'ringwarn') continue;
      const r = f.r + 26;
      g.lineWidth = 5;
      g.strokeStyle = `rgba(255, 80, 80, ${0.4 + 0.4 * blink})`;
      g.beginPath();
      g.arc(f.x, f.y, r, b.gap + 0.42, b.gap - 0.42 + Math.PI * 2);
      g.stroke();
      g.strokeStyle = 'rgba(125, 255, 160, 0.9)';
      g.beginPath();
      g.arc(f.x, f.y, r, b.gap - 0.42, b.gap + 0.42);
      g.stroke();
    }
  }

  drawFoe(g: CanvasRenderingContext2D, f: Foe, game: Game): void {
    const b = this.brains.get(f.id);
    if (!b) return;
    const def = BOSSES[b.kind];
    let color = def.color;
    if (b.enraged && Math.floor(game.time * 8) % 2) color = '#ff4040';
    if (b.state === 'wind' && Math.floor(game.time * 14) % 2) color = '#ffffff';
    if (f.flash > 0) color = '#ffffff';
    const rot = b.kind === 'crusher' ? (b.state === 'walk' ? Math.atan2(game.player.y - f.y, game.player.x - f.x) : b.dir) : game.time * (b.kind === 'core' ? 0.5 : 0.2);
    g.fillStyle = color;
    g.beginPath();
    polygon(g, f.x, f.y, f.r, def.sides, rot);
    g.fill();
    // 안쪽 코어(눈)
    g.fillStyle = 'rgba(10, 16, 30, 0.55)';
    g.beginPath();
    g.arc(f.x, f.y, f.r * 0.45, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = b.phase >= 3 || b.enraged ? '#ffe0e0' : '#fff3c4';
    g.beginPath();
    g.arc(f.x, f.y, f.r * (0.18 + 0.04 * Math.sin(game.time * 6)), 0, Math.PI * 2);
    g.fill();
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
    if (m) {
      const b = this.brains.get(m.id);
      const w = Math.min(360, game.w - 40);
      const x = (game.w - w) / 2;
      const y = game.h - 24;
      g.fillStyle = 'rgba(255, 255, 255, 0.12)';
      g.fillRect(x, y, w, 10);
      g.fillStyle = '#ff3b3b';
      g.fillRect(x, y, w * Math.max(0, m.hp / m.maxHp), 10);
      g.fillStyle = 'rgba(255, 255, 255, 0.8)';
      for (const t of PHASES) g.fillRect(x + w * t - 1, y - 2, 2, 14);
      g.textAlign = 'center';
      g.fillStyle = '#ffd0d0';
      g.font = '12px system-ui, sans-serif';
      g.fillText(`${BOSSES[b?.kind ?? 'core'].name} · ${b?.phase ?? 1}단계${b?.enraged ? ' · 폭주' : ''}`, game.w / 2, y - 6);
    }
    if (this.banner > 0 && this.main) {
      const b = this.brains.get(this.main.id);
      g.globalAlpha = Math.min(1, this.banner / 0.5);
      g.textAlign = 'center';
      g.font = 'bold 30px system-ui, sans-serif';
      g.fillStyle = '#ff6b6b';
      g.fillText(BOSSES[b?.kind ?? 'core'].name, game.w / 2, game.h * 0.3);
      g.font = '13px system-ui, sans-serif';
      g.fillStyle = '#ffd0d0';
      g.fillText(BOSSES[b?.kind ?? 'core'].desc, game.w / 2, game.h * 0.3 + 24);
      g.globalAlpha = 1;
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
