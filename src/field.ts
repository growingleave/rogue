import { DPS_WINDOW, type Director, type Foe, type Game } from './game';
import { MAX_PROJECTILES } from './tuning';

const DUMMY_RADIUS = 20;

// 테스트 모드: 체력이 무한인 허수아비를 화면 비율 위치에 세운다. 수치 측정 스크립트도 이 배치를 쓴다.
export class DummyField implements Director {
  private placed = new Map<number, [number, number]>();

  constructor(
    private spots: [number, number][] = [
      [0.72, 0.28],
      [0.78, 0.72],
      [0.5, 0.52],
    ],
    private hp = Infinity,
  ) {}

  resize(game: Game): void {
    if (this.placed.size === 0 && game.w > 0) {
      for (const [fx, fy] of this.spots) {
        const foe = game.addFoe('dummy', 0, 0, DUMMY_RADIUS, this.hp);
        this.placed.set(foe.id, [fx, fy]);
      }
    }
    for (const foe of game.foes) {
      const spot = this.placed.get(foe.id);
      if (!spot) continue;
      foe.x = spot[0] * game.w;
      foe.y = spot[1] * game.h;
    }
  }

  drawFoe(g: CanvasRenderingContext2D, d: Foe, game: Game): void {
    g.strokeStyle = '#8a6a43';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(d.x, d.y + 4);
    g.lineTo(d.x, d.y + d.r + 14);
    g.moveTo(d.x - d.r - 8, d.y + 6);
    g.lineTo(d.x + d.r + 8, d.y + 6);
    g.stroke();

    g.fillStyle = d.flash > 0 ? '#ffffff' : '#c9a46a';
    g.beginPath();
    g.arc(d.x, d.y - 4, d.r - 4, 0, Math.PI * 2);
    g.fill();

    if (d.burnUntil > game.time) {
      g.strokeStyle = '#ff6b4a';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(d.x, d.y - 4, d.r, 0, Math.PI * 2);
      g.stroke();
    }
  }

  hud(g: CanvasRenderingContext2D, game: Game): void {
    g.textAlign = 'left';
    g.font = '13px system-ui, sans-serif';
    g.fillStyle = '#e8f4ff';
    g.fillText(`DPS ${game.dps().toFixed(1)} (최근 ${DPS_WINDOW}초)`, 12, 22);
    g.fillStyle = '#8fb3c9';
    g.fillText(`투사체 ${game.projectileCount()}/${MAX_PROJECTILES}`, 12, 40);
    game.drawTally(g, 12, 66);
  }
}
