import './style.css';
import { Board } from './board';
import { Game } from './game';
import { Input } from './input';
import { BOARD_SIZE } from './tuning';
import { mountUI } from './ui';

const $ = (id: string) => document.getElementById(id)!;

const canvas = $('arena') as HTMLCanvasElement;
const board = new Board(BOARD_SIZE, BOARD_SIZE);
const game = new Game(canvas, new Input(canvas), board);

mountUI(
  {
    board: $('board'),
    palette: $('palette'),
    info: $('info'),
    presets: $('presets') as HTMLSelectElement,
    wire: $('wire') as HTMLButtonElement,
    clear: $('clear') as HTMLButtonElement,
  },
  board,
  game,
);

new ResizeObserver(() => game.resize()).observe(canvas);

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt);
  game.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
