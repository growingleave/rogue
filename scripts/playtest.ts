// 자동 플레이 점검: 피하는 봇이 기준 빌드 셋(시작·중간·후반)으로 웨이브 1~20을 돌며 걸린 시간과 받은 피해를 센다.
// 체력은 줄지 않게 해서 끝까지 돈다(받은 피해가 체력 100을 넘으면 실제로는 진 웨이브). 실행: npm run playtest
import { Board } from '../src/board';
import { Game } from '../src/game';
import { WaveDirector, LAST_WAVE } from '../src/waves';
(globalThis as any).window = { devicePixelRatio: 1 };
for (const build of ['start', 'mid', 'late']) {
  const board = new Board(5, 5);
  board.set(1, 0, 'in-timer'); board.set(1, 1, 'rapid');
  const parts: [number, number, string][] = build === 'late'
    ? [[1,2,'explode+'],[1,3,'pierce+'],[2,3,'power+'],[3,0,'in-still+'],[3,1,'laser+'],[3,2,'burn+'],[2,1,'boost+'],[0,0,'in-move'],[0,1,'shotgun+'],[0,2,'explode+'],[2,0,'accel+']]
    : build === 'mid' ? [[1,2,'explode'],[1,3,'pierce'],[2,3,'power']] : [];
  for (const [r, c, id] of parts) board.set(r, c, id);
  if (build === 'late') { board.setWire({r:3,c:0},[{r:3,c:1},{r:3,c:2}]); board.setWire({r:0,c:0},[{r:0,c:1},{r:0,c:2}]); }
  board.setWire({ r: 1, c: 0 }, build === 'start' ? [{ r: 1, c: 1 }] : [{ r: 1, c: 1 }, { r: 1, c: 2 }, { r: 1, c: 3 }, { r: 2, c: 3 }]);
  const canvas = { width: 0, height: 0, getBoundingClientRect: () => ({ width: 900, height: 600 }), getContext: () => ({ setTransform() {} }) } as any;
  const d = new WaveDirector();
  let game: any;
  // 피하는 봇: 적과 적 탄에서 멀어지고, 가운데로 살짝 끌린다.
  const move = () => {
    let x = (game.worldW / 2 - game.player.x) * 0.002, y = (game.worldH / 2 - game.player.y) * 0.002;
    for (const f of game.foes) { const dx = game.player.x - f.x, dy = game.player.y - f.y; const d2 = dx * dx + dy * dy + 1; x += dx / d2 * 60; y += dy / d2 * 60; }
    for (const b of game.enemyBullets) { const dx = game.player.x - b.x, dy = game.player.y - b.y; const d2 = dx * dx + dy * dy + 1; x += dx / d2 * 120; y += dy / d2 * 120; }
    // 가장 가까운 적이 280px보다 멀면 다가간다(사람처럼 싸울 거리를 유지).
    let near: any = null; let nd = Infinity;
    for (const f of game.foes) { const d = Math.hypot(f.x - game.player.x, f.y - game.player.y); if (d < nd) { nd = d; near = f; } }
    if (near && nd > 280) { x += (near.x - game.player.x) / nd * 0.02; y += (near.y - game.player.y) / nd * 0.02; }
    const l = Math.hypot(x, y); return l > 0.01 ? { x: x / l, y: y / l } : { x: 0, y: 0 };
  };
  game = new Game(canvas, { joy: null, joyRadius: 50, move } as any, board, d);
  game.showDamage = false;
  let hits = 0;
  const real = game.hurtPlayer.bind(game);
  game.hurtPlayer = (n: number) => { if (game.invuln <= 0) hits += n; real(n); game.hp = 100; };
  const out: string[] = [];
  for (let n = 1; n <= LAST_WAVE; n++) {
    let cleared = false;
    d.onClear = () => { cleared = true; };
    d.start(n, game);
    hits = 0;
    let time = 0;
    while (!cleared && time < 180) { time += 1 / 60; game.update(1 / 60); }
    out.push(`w${n}:${cleared ? time.toFixed(0) + 's' : 'X'} 받은피해${hits.toFixed(0)}`);
  }
  console.log(build, out.join(' | '));
}
