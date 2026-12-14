// 측정 환경: 실제 전투 코드를 화면 없이 돌려 DPS를 잰다. values.ts(파츠 가치)와 waves.ts(적 체력 곡선)가 쓴다.
import { Board } from '../src/board';
import { Game, type Director, type Foe } from '../src/game';

(globalThis as unknown as { window: object }).window = { devicePixelRatio: 1 };

export const SECONDS = 40;
const DT = 1 / 60;

const W = 900;
const H = 600;
export const FOE_COUNT = 14;
const FOE_SPEED = 55;

// 측정 환경 두 가지: crowd = 적 14마리가 몰려오는 곳(범위 공격이 여러 마리를 맞혀 크게 나온다),
// single = 죽지 않는 큰 적 하나가 쫓아오는 곳(보스전처럼 한 마리만 때릴 때).
export type BenchMode = 'crowd' | 'single';
let mode: BenchMode = 'crowd';
export const setBenchMode = (m: BenchMode) => {
  mode = m;
};
const SINGLE = { r: 30, hp: 1e9, speed: 45 };

// 웨이브와 비슷한 측정 환경: 화면 가장자리에서 체력 25~120짜리 적이 계속 나와, 좌우로 흔들리며 플레이어에게 걸어온다.
// 항상 14마리가 있도록 채운다. 플레이어는 큰 원을 그리며 계속 움직이고(정지 입력만 멈춤), 맞아도 죽지 않는다.
// 준 피해는 적 체력만큼만 센다(남는 피해는 버림).
class Bench implements Director {
  dealt = 0;
  private seed = 7;
  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
  update(dt: number, game: Game): void {
    if (mode === 'single' && game.foes.length === 0) game.addFoe('bench', game.player.x + 320, game.player.y, SINGLE.r, SINGLE.hp);
    while (mode === 'crowd' && game.foes.filter((f) => !f.dead).length < FOE_COUNT) {
      const side = Math.floor(this.rand() * 4);
      const u = this.rand();
      const x = side < 2 ? u * W : side === 2 ? 10 : W - 10;
      const y = side === 0 ? 10 : side === 1 ? H - 10 : u * H;
      game.addFoe('bench', x, y, 13, 25 + this.rand() * 95);
    }
    for (const f of game.foes) {
      const dx = game.player.x - f.x;
      const dy = game.player.y - f.y;
      const d = Math.hypot(dx, dy);
      if (d > 40) {
        const a = Math.atan2(dy, dx) + Math.sin(game.time * 2 + f.id) * 0.9;
        const speed = mode === 'single' ? SINGLE.speed : FOE_SPEED;
        f.x += Math.cos(a) * speed * game.speedFactor(f) * dt;
        f.y += Math.sin(a) * speed * game.speedFactor(f) * dt;
      }
    }
    const live = game.foes.filter((f) => !f.dead);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i];
        const b = live[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const o = a.r + b.r - d;
        if (o <= 0) continue;
        a.x -= (dx / d) * o * 0.5;
        a.y -= (dy / d) * o * 0.5;
        b.x += (dx / d) * o * 0.5;
        b.y += (dy / d) * o * 0.5;
      }
    }
  }
  onKill(f: Foe): void {
    this.dealt += f.maxHp;
  }
  drawFoe(): void {}
}

export type Setup = (b: Board) => void;

// moving을 정하지 않으면 계속 움직일 때와 멈춰 설 때의 평균이다(사람은 피하다가 서서 싸우기도 한다).
export function dps(setup: Setup, moving?: boolean): number {
  if (moving === undefined) return (run(setup, true) + run(setup, false)) / 2;
  return run(setup, moving);
}

function run(setup: Setup, moving: boolean): number {
  // 치명타·무작위 같은 확률을 매번 같은 순서로 뽑아, 다시 재도 같은 값이 나오게 한다.
  let seed = 12345;
  Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const board = new Board(5, 5);
  setup(board);
  const canvas = {
    width: 0,
    height: 0,
    getBoundingClientRect: () => ({ width: W, height: H }),
    getContext: () => ({ setTransform() {} }),
  } as unknown as HTMLCanvasElement;
  let t = 0;
  const input = {
    joy: null,
    joyRadius: 50,
    move: () => (moving ? { x: Math.cos(t * 0.8), y: Math.sin(t * 0.8) } : { x: 0, y: 0 }),
  };
  const bench = new Bench();
  const game = new Game(canvas, input as never, board, bench);
  game.showDamage = false;
  game.hurtPlayer = () => {};
  for (let i = 0; i < SECONDS / DT; i++) {
    t += DT;
    game.update(DT);
  }
  const alive = game.foes.filter((f) => !f.dead).reduce((s, f) => s + (f.maxHp - Math.max(0, f.hp)), 0);
  return (bench.dealt + alive) / SECONDS;
}

export const at = (r: number, c: number) => ({ r, c });
export const timerWith = (...ids: string[]): Setup => (b) => {
  b.set(1, 0, 'in-timer');
  ids.forEach((id, i) => b.set(1, i + 1, id));
  b.setWire(at(1, 0), ids.map((_, i) => at(1, i + 1)));
};
// 적중·피해 누적 입력을 재려고, 다른 와이어(타이머+속사)가 적중을 공급한다.
export const supplier: Setup = (b) => {
  b.set(3, 0, 'in-timer');
  b.set(3, 1, 'rapid');
  b.setWire(at(3, 0), [at(3, 1)]);
};

