// 화면 효과(파티클). 게임 계산에는 영향을 주지 않는 그림만 다룬다.
// 도트 캐릭터와 맞추려고 파티클은 작은 네모 픽셀로 그린다. 모든 수치는 임시값.

// 화면에 동시에 있을 수 있는 파티클 수(임시). 넘으면 오래된 것부터 지운다.
export const MAX_PARTICLES = 400;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  drag: number;
  // 꼬리: 날아가는 방향 뒤로 길게 그린다(불꽃 줄기처럼 보이게).
  streak: boolean;
}

// 측정·테스트가 Math.random 순서에 기대므로, 효과는 따로 굴리는 난수를 쓴다.
let seed = 12345;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export class Vfx {
  particles: Particle[] = [];
  // 플레이어 피격: 화면 흔들림과 붉은 테두리가 남은 시간.
  shake = 0;
  hurtFlash = 0;

  private add(p: Particle): void {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push(p);
  }

  // 명중: 맞은 자리에서 맞은 방향 쪽으로 파편이 튄다. 처음에 작은 섬광이 번쩍인다.
  hit(x: number, y: number, dir: number, color: string, big: boolean): void {
    this.add({ x, y, vx: 0, vy: 0, life: 0.07, maxLife: 0.07, size: big ? 12 : 8, color: '#ffffff', drag: 0, streak: false });
    const n = big ? 11 : 6;
    for (let i = 0; i < n; i++) {
      const a = dir + (rand() - 0.5) * 1.8;
      const speed = 140 + rand() * (big ? 300 : 200);
      const life = 0.2 + rand() * 0.2;
      this.add({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life,
        maxLife: life,
        size: rand() < 0.4 ? 4 : 3,
        color: rand() < 0.3 ? '#ffffff' : color,
        drag: 5,
        streak: true,
      });
    }
  }

  // 피격: 플레이어 주위로 붉은 파편이 퍼지고, 화면이 짧게 흔들리며 가장자리가 붉게 번쩍인다.
  hurt(x: number, y: number): void {
    for (let i = 0; i < 14; i++) {
      const a = rand() * Math.PI * 2;
      const speed = 80 + rand() * 140;
      const life = 0.25 + rand() * 0.2;
      this.add({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life,
        maxLife: life,
        size: rand() < 0.4 ? 5 : 4,
        color: rand() < 0.3 ? '#ffd0d0' : '#ff4a4a',
        drag: 4,
        streak: false,
      });
    }
    this.shake = SHAKE_TIME;
    this.hurtFlash = HURT_FLASH_TIME;
  }

  update(dt: number): void {
    this.shake = Math.max(0, this.shake - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    for (const p of this.particles) {
      p.life -= dt;
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k;
      p.vy *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  // 화면 흔들림 양(px). 시간이 지날수록 약해진다.
  shakeOffset(): [number, number] {
    if (this.shake <= 0) return [0, 0];
    const amp = SHAKE_PX * (this.shake / SHAKE_TIME);
    return [(rand() - 0.5) * 2 * amp, (rand() - 0.5) * 2 * amp];
  }

  // 맵 좌표에서 그린다(카메라 이동이 적용된 상태).
  draw(g: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      g.globalAlpha = Math.min(1, (p.life / p.maxLife) * 1.5);
      const s = p.size;
      if (p.streak) {
        g.strokeStyle = p.color;
        g.lineWidth = s;
        g.lineCap = 'butt';
        g.beginPath();
        g.moveTo(p.x - p.vx * STREAK, p.y - p.vy * STREAK);
        g.lineTo(p.x, p.y);
        g.stroke();
      } else {
        g.fillStyle = p.color;
        g.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
      }
    }
    g.globalAlpha = 1;
  }

  // 화면 좌표에서 그린다: 피격 시 화면 가장자리 붉은 테두리.
  drawScreen(g: CanvasRenderingContext2D, w: number, h: number): void {
    if (this.hurtFlash <= 0) return;
    const a = 0.45 * (this.hurtFlash / HURT_FLASH_TIME);
    const grad = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    grad.addColorStop(0, 'rgba(255, 40, 40, 0)');
    grad.addColorStop(1, `rgba(255, 40, 40, ${a})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  }
}

// 꼬리 길이: 속도 × 이 시간(초). 느려지면 꼬리도 짧아진다(임시).
const STREAK = 0.035;

// 피격 연출 길이·세기(임시).
const SHAKE_TIME = 0.2;
const SHAKE_PX = 6;
const HURT_FLASH_TIME = 0.3;
