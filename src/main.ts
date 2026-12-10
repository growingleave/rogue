import './style.css';
import { Board } from './board';
import { DummyField } from './field';
import { Game } from './game';
import { Input } from './input';
import { Run } from './shop';
import { renderShop } from './shopui';
import { BOSSES, BOSS_OF_WAVE, type BossKind } from './bosses';
import { BOARD_SIZE } from './tuning';
import { mountUI, type UIRoots } from './ui';
import { CROWD_LEVELS, ENEMIES, LAST_WAVE, WaveDirector, hpScale } from './waves';

const $ = (id: string) => document.getElementById(id)!;

const canvas = $('arena') as HTMLCanvasElement;
const roots: UIRoots = {
  board: $('board'),
  palette: $('palette'),
  info: $('info'),
  presets: $('presets') as HTMLSelectElement,
  wire: $('wire') as HTMLButtonElement,
  clear: $('clear') as HTMLButtonElement,
};
const input = new Input(canvas);

// 매 프레임 전투를 진행할지. 상점·결과 화면에서는 멈춘다.
let running = () => false;
let game: Game | null = null;

$('start-test').addEventListener('click', startTest);
$('start-game').addEventListener('click', startGame);
$('home').addEventListener('click', () => {
  if (document.body.classList.contains('mode-game') && !confirm('처음 화면으로 가면 지금 게임이 사라진다. 갈까?')) return;
  location.hash = '';
  location.reload();
});
if (location.hash === '#game') startGame();

// 폰 화면: 파츠 판을 아래로 내려 숨기고 전투 화면을 넓게 본다. 다시 누르면 올라온다.
$('fold').addEventListener('click', () => {
  const folded = document.body.classList.toggle('folded');
  $('fold').textContent = folded ? '판 올리기 ▲' : '판 내리기 ▼';
  $('fold').setAttribute('aria-expanded', String(!folded));
});

function enter(mode: 'test' | 'game'): void {
  $('title').hidden = true;
  document.body.classList.add(`mode-${mode}`);
}

function startTest(): void {
  enter('test');
  const board = new Board(BOARD_SIZE, BOARD_SIZE);
  board.testMode = true;
  const g = new Game(canvas, input, board, new DummyField());
  game = g;
  mountUI(roots, board, g);
  running = () => true;
  watchSize();

  $('tally-reset').addEventListener('click', () => g.resetTally());

  // 보스 시험: 고른 보스와 바로 싸운다. 체력이 0이 되면 다시 채워 계속 싸우고, 잡으면 허수아비로 돌아간다.
  const pick = $('boss-test') as HTMLSelectElement;
  pick.replaceChildren(new Option('보스·무리 시험', ''));
  for (const [wave, kind] of Object.entries(BOSS_OF_WAVE)) pick.append(new Option(`${BOSSES[kind].name} (웨이브 ${wave})`, kind));
  CROWD_LEVELS.forEach((_, i) => pick.append(new Option(`무리 시험 ${i + 1}단계`, `crowd-${i + 1}`)));
  pick.append(new Option('허수아비로 돌아가기', 'dummy'));
  let downs = 0;
  const backToDummies = () => {
    g.setDirector(new DummyField());
    g.hp = g.maxHp;
    pick.value = '';
  };
  pick.addEventListener('change', () => {
    const v = pick.value;
    if (!v) return;
    if (v === 'dummy') return backToDummies();
    if (v.startsWith('crowd-')) {
      const level = Number(v.slice(6));
      const d = new WaveDirector();
      downs = 0;
      g.setDirector(d);
      d.startCrowdTest(level, g);
      const { wave } = CROWD_LEVELS[level - 1];
      $('note').textContent = `무리 시험 ${level}단계: 다가오는 적이 끝없이 몰려온다(웨이브 ${wave} 기준 체력·피해, 졸개 체력 ${Math.round(ENEMIES.grunt.hp * hpScale(wave))}). 쓰러지면 체력을 채워 계속한다. 끝내려면 "허수아비로 돌아가기".`;
      pick.blur();
      return;
    }
    const kind = v as BossKind;
    const wave = Number(Object.keys(BOSS_OF_WAVE).find((w) => BOSS_OF_WAVE[+w] === kind));
    const d = new WaveDirector();
    downs = 0;
    d.onClear = () => {
      const time = d.elapsed;
      backToDummies();
      const msg = `${BOSSES[kind].name} 처치! ${time.toFixed(1)}초 · 쓰러짐 ${downs}번`;
      g.floater(g.player.x, g.player.y - 50, msg, '#ffd76a');
      $('note').textContent = `보스 시험 결과: ${msg}`;
    };
    g.setDirector(d);
    d.startBossTest(kind, wave, g);
    $('note').textContent = `보스 시험: ${BOSSES[kind].name}(웨이브 ${wave} 기준 체력·피해). 체력이 0이 되면 다시 채워 계속 싸운다. 판은 싸우는 중에도 바꿀 수 있다.`;
    pick.blur();
  });
  g.onDeath = () => {
    downs++;
    g.hp = g.maxHp;
    g.floater(g.player.x, g.player.y - 40, `쓰러짐 ${downs}번 (시험이라 계속)`, '#ff6b6b');
  };
}

function startGame(): void {
  enter('game');
  location.hash = 'game';
  $('note').textContent = '게임 모드: 웨이브 중에는 판을 바꿀 수 없다. 모든 수치는 임시값이다.';

  const run = new Run();
  // 시작 판: 3x3, 타이머 + 속사(임시).
  const board = new Board(3, 3);
  board.set(1, 0, 'in-timer');
  board.set(1, 1, 'rapid');
  board.setWire({ r: 1, c: 0 }, [{ r: 1, c: 1 }]);

  const director = new WaveDirector();
  director.gold = () => run.gold;
  const g = new Game(canvas, input, board, director);
  game = g;
  const shop = $('shop');
  const result = $('result');
  const nextWave = $('next-wave') as HTMLButtonElement;
  // break: 웨이브 사이 정비 시간(이동 가능, 옆에 상점). shop: 상점 창이 열린 상태(전투 화면 멈춤).
  let phase: 'break' | 'shop' | 'fight' | 'over' = 'break';

  const ui = mountUI(roots, board, g, { run, onChange: () => phase === 'shop' && drawShop() });
  running = () => phase === 'fight' || phase === 'break';

  director.onGold = (n) => {
    run.gold += n;
  };
  director.onClear = (n) => {
    run.wave = n;
    if (n >= LAST_WAVE) return finish(true);
    g.floater(g.player.x, g.player.y - 40, `웨이브 ${n} 통과!`, '#ffd76a');
    openBreak();
  };
  director.onStand = openShop;
  g.onDeath = () => finish(false);
  nextWave.addEventListener('click', startWave);

  function setPhase(p: typeof phase): void {
    phase = p;
    document.body.classList.toggle('phase-fight', p === 'fight');
    document.body.classList.toggle('phase-shop', p === 'shop');
    document.body.classList.toggle('phase-break', p === 'break');
    nextWave.hidden = p !== 'break';
    g.resize();
  }

  // 웨이브가 끝나면 적이 사라지고 플레이어 옆에 상점이 생긴다. 상점 물건은 이때 한 번 정해진다.
  function openBreak(): void {
    run.openShop();
    ui.setLocked(false);
    shop.hidden = true;
    setPhase('break');
  }

  function openShop(): void {
    if (phase !== 'break') return;
    setPhase('shop');
    shop.hidden = false;
    drawShop();
  }

  function closeShop(): void {
    shop.hidden = true;
    setPhase('break');
  }

  function drawShop(): void {
    renderShop(shop, run, {
      buy: (i) => {
        if (run.buy(i)) refreshAll();
      },
      reroll: () => {
        if (run.reroll()) refreshAll();
      },
      lock: () => {
        run.toggleLock();
        drawShop();
      },
      levelUp: () => {
        if (run.levelUpShop()) refreshAll();
      },
      expand: () => {
        if (run.expand(board)) {
          ui.rebuild();
          drawShop();
        }
      },
      close: closeShop,
      preview: (id) => ui.preview(id),
    });
  }

  function refreshAll(): void {
    ui.refresh();
    drawShop();
  }

  function startWave(): void {
    if (phase !== 'break') return;
    shop.hidden = true;
    ui.setLocked(true);
    setPhase('fight');
    director.start(run.wave + 1, g);
  }

  function finish(win: boolean): void {
    if (phase === 'over') return;
    setPhase('over');
    director.active = false;
    shop.hidden = true;
    result.hidden = false;
    const title = document.createElement('h2');
    title.textContent = win ? '승리!' : '패배';
    const text = document.createElement('p');
    text.textContent = win
      ? `웨이브 ${LAST_WAVE}까지 모두 막았다. 처치 ${director.kills}`
      : `웨이브 ${director.wave}에서 쓰러졌다. 처치 ${director.kills}`;
    const again = document.createElement('button');
    again.className = 'big';
    again.textContent = '다시 하기';
    again.addEventListener('click', () => {
      location.hash = 'game';
      location.reload();
    });
    const home = document.createElement('button');
    home.className = 'big alt';
    home.textContent = '처음 화면';
    home.addEventListener('click', () => {
      location.hash = '';
      location.reload();
    });
    result.replaceChildren(title, text, again, home);
  }

  watchSize();
  g.resize();
  g.resetPlayer();
  director.openBreak(g);
  openBreak();
}

function watchSize(): void {
  new ResizeObserver(() => game?.resize()).observe(canvas);
}

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game) {
    if (running()) game.update(dt);
    game.render();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
