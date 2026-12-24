import './style.css';
import { Board } from './board';
import { DummyField } from './field';
import { Game } from './game';
import { Input } from './input';
import { REPAIR, Run, rollOffer, startBoard } from './shop';
import { renderMaint, renderShop, type Owned } from './shopui';
import { renderReward } from './rewardui';
import { MUTATIONS, NO_MODS, fieldMods } from './mutations';
import { FREE_REROLLS, MAXHP_UP, SHOP_LEVEL_GOLD, type Reward } from './rewards';
import { ENCHANT, ENCHANT_IDS, splitEnchant, withEnchant, type EnchantId } from './parts';
import { BOSSES, BOSS_TESTS, type BossKind } from './bosses';
import { BOARD_SIZE } from './tuning';
import { mountUI, type UIRoots } from './ui';
import { CROWD_LEVELS, ENEMIES, WaveDirector, hpScale } from './waves';
import { NODE_NAME, REST_HEAL, ZONES, makeZone, nodeLevel } from './map';
import { renderMap } from './mapui';
import { CHARACTERS, SkillRunner, skillLines } from './skills';
import { pickCards } from './pickui';
import { mountSkillButton } from './skillui';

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
// 스킬 버튼 표시(게임 모드).
let skillHud: (() => void) | null = null;

$('start-test').addEventListener('click', startTest);
$('start-game').addEventListener('click', () => void startGame());
$('home').addEventListener('click', () => {
  if (document.body.classList.contains('mode-game') && !confirm('처음 화면으로 가면 지금 게임이 사라진다. 갈까?')) return;
  location.hash = '';
  location.reload();
});
if (location.hash === '#game') void startGame();

// 폰 화면: 파츠 판을 숨기고 전투 화면을 넓게 본다. 다시 누르면 보인다.
$('fold').addEventListener('click', () => {
  const folded = document.body.classList.toggle('folded');
  $('fold').textContent = folded ? '판 보이기' : '판 숨기기';
  $('fold').setAttribute('aria-expanded', String(!folded));
});
// 폰 화면: 파츠 설명은 접혀 있다가 펼쳐야 보인다(사용자 요청: 설명이 자리를 차지해 아래 파츠를 찾기 힘들어서).
$('info-toggle').addEventListener('click', () => {
  const open = document.body.classList.toggle('info-open');
  $('info-toggle').textContent = open ? '설명 접기' : '설명 펼치기';
  $('info-toggle').setAttribute('aria-expanded', String(open));
});

function enter(mode: 'test' | 'game'): void {
  $('title').hidden = true;
  // 폰: 주소창 없이 전체 화면 + 가로로 고정해 본다(지원하는 브라우저만, 안 되면 그냥 넘어간다).
  if (matchMedia('(pointer: coarse)').matches && document.documentElement.requestFullscreen) {
    document.documentElement
      .requestFullscreen()
      .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
      .catch(() => {});
  }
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
  if (import.meta.env.DEV) Object.assign(window, { __rogue: { game: g, board } });

  $('tally-reset').addEventListener('click', () => g.resetTally());

  // 보스 시험: 고른 보스와 바로 싸운다. 체력이 0이 되면 다시 채워 계속 싸우고, 잡으면 허수아비로 돌아간다.
  const pick = $('boss-test') as HTMLSelectElement;
  pick.replaceChildren(new Option('보스·무리 시험', ''));
  for (const [kind, wave] of BOSS_TESTS) pick.append(new Option(`${BOSSES[kind].name} (웨이브 ${wave})`, kind));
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
    const wave = BOSS_TESTS.find(([k]) => k === kind)![1];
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

async function startGame(): Promise<void> {
  enter('game');
  location.hash = 'game';
  // 캐릭터 고르기. 그림은 지금 모두 같다.
  // 시작 방향은 1구역 보스 뒤, 스킬 강화는 2·3구역 보스 뒤에 고른다(사용자 결정: 4구역이 생겨 한 칸씩 미룸).
  const pickRoot = $('pick');
  const ci = await pickCards(pickRoot, '캐릭터 고르기', '캐릭터마다 스킬 하나가 판의 칸으로 들어간다.', CHARACTERS.map((c) => ({ name: c.name, desc: c.desc, tag: '스킬', art: true })));
  const char = CHARACTERS[ci];
  $('note').textContent = '게임 모드: 갈림길 지도에서 다음 칸을 골라 나아간다. 전투 중에는 판을 바꿀 수 없다. 모든 수치는 임시값이다.';

  const run = new Run();
  // 시작 판: 5x5 중 가운데 3x3이 열림, 타이머 + 속사(임시).
  const board = startBoard();
  board.set(2, 1, 'in-timer');
  board.set(2, 2, 'rapid');
  board.setWire({ r: 2, c: 1 }, [{ r: 2, c: 2 }]);
  // 스킬 칸(임시 자리). 옮길 수는 있지만 빼거나 팔 수 없다.
  board.set(1, 1, char.skill);

  const director = new WaveDirector();
  director.useStand = false;
  director.gold = () => run.gold;
  const g = new Game(canvas, input, board, director);
  game = g;
  g.skill = new SkillRunner(char.id, null, board);
  const skillBtn = $('skill-btn') as HTMLButtonElement;
  skillBtn.hidden = false;
  skillHud = mountSkillButton(skillBtn, canvas, g, () => phase === 'fight');
  const shop = $('shop');
  const mapRoot = $('map');
  const result = $('result');
  $('next-wave').hidden = true;
  // map: 지도에서 다음 칸 고르기(판 편집 가능). reward: 전투 칸 보상. shop: 전투 뒤 상점. maint: 정비 칸. fight: 전투 중(판 잠김).
  let phase: 'map' | 'reward' | 'shop' | 'maint' | 'fight' | 'over' = 'shop';

  // 구역 지도 상태.
  let zone = 0;
  let map = makeZone(zone);
  let current: number | null = null;
  let visited = new Set<number>();
  let selected: number | null = null;
  let message = '';
  // 받는 중인 보상.
  let reward: { reward: Reward; parts: string[]; picked: string | null; enchants: EnchantId[]; chosen: EnchantId | null; ask: Owned | null } | null = null;
  // 정비 칸에서 강화 비교 화면을 띄운 파츠.
  let maintAsk: Owned | null = null;
  // 정비 칸에서 고른 인챈트(run.enchantOffers의 번호).
  let maintEnchant: number | null = null;

  const ui = mountUI(roots, board, g, {
    run,
    buyCell: (r, c) => phase === 'shop' && run.buyCell(board, r, c),
    cellPrice: () => (phase === 'shop' ? run.cellPrice() : null),
    skillInfo: () => skillLines(board, g.skill!),
    onChange: () => (phase === 'shop' ? drawShop() : phase === 'maint' ? drawMaint() : phase === 'reward' ? drawReward() : phase === 'map' ? drawMap() : undefined) });
  running = () => phase === 'fight';

  director.onGold = (n) => {
    run.gold += n;
  };
  g.onEnchantGold = (n) => {
    run.gold += n;
  };
  // 전투가 끝날 때마다 상점이 열리고(보상이 있으면 보상 먼저), 상점을 나가면 지도로 간다(사용자 결정).
  director.onClear = () => {
    const node = map.nodes[current!];
    const level = nodeLevel(zone, node.row);
    const got = node.reward;
    g.setField(NO_MODS);
    afterFight();
    if (node.kind === 'boss') {
      if (zone + 1 >= ZONES) return finish(true);
      zone++;
      map = makeZone(zone);
      current = null;
      visited = new Set();
      g.hp = g.maxHp;
      message = `${BOSSES[director.boss ?? map.boss].name} 처치! 구역 ${zone + 1}로 넘어간다. 체력을 모두 회복했다.`;
    } else {
      message = `${director.title} 통과!`;
    }
    g.floater(g.player.x, g.player.y - 40, node.kind === 'boss' ? '보스 처치!' : '통과!', '#ffd76a');
    run.wave = level;
    const next = () => (got ? openReward(got, level) : toShop());
    // 보스를 잡으면 시작 방향(1구역) 또는 스킬 강화 3장 중 1장(사용자 결정: 보스 뒤에만). 마지막 구역은 위에서 끝난다.
    if (node.kind === 'boss') void pickUpgrade().then(next);
    else next();
  };

  async function pickUpgrade(): Promise<void> {
    const sk = g.skill!;
    if (sk.start === null) {
      setPhase('reward');
      const si = await pickCards($('pick'), `${char.name}: 시작 방향 고르기`, '보스 처치 보상: 한 번 고른다. 이 게임 동안 바뀌지 않는다.', char.starts.map((s) => ({ name: s.name, desc: s.desc, tag: char.name })));
      sk.setStart(char.starts[si].id);
      ui.refresh();
      return;
    }
    const offers = sk.offer();
    if (offers.length === 0) return;
    setPhase('reward');
    const i = await pickCards($('pick'), `${char.name} 스킬 강화`, '보스 처치 보상: 하나를 고른다.', offers.map((u) => ({ name: u.name, desc: u.desc, tag: '스킬 강화' })));
    sk.addUpgrade(offers[i].id);
    ui.refresh();
  }

  function toShop(): void {
    reward = null;
    run.openShop();
    openShop();
  }

  function openReward(r: Reward, level: number): void {
    const pool = [...ENCHANT_IDS];
    const enchants = r.kind === 'enchant' ? [0, 1, 2].map(() => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]) : [];
    reward = { reward: r, parts: r.kind === 'parts' ? [0, 1, 2].map(() => rollOffer(level, Math.random).id) : [], picked: null, enchants, chosen: null, ask: null };
    mapRoot.hidden = true;
    setPhase('reward');
    shop.hidden = false;
    drawReward();
  }

  function drawReward(): void {
    if (!reward) return;
    const r = reward;
    renderReward(shop, { ...r, run, board, hp: { now: g.hp, max: g.maxHp } }, {
      take: () => {
        if (r.reward.kind === 'gold') run.gold += r.reward.amount;
        if (r.reward.kind === 'heal') g.hp = Math.min(g.maxHp, g.hp + g.maxHp * r.reward.amount);
        if (r.reward.kind === 'parts') for (const id of r.parts) run.put(id);
        if (r.reward.kind === 'maxhp') {
          g.maxHp += MAXHP_UP;
          g.hp += MAXHP_UP;
        }
        if (r.reward.kind === 'reroll') run.freeRerolls += FREE_REROLLS;
        if (r.reward.kind === 'shoplevel' && !run.levelUpShop(true)) run.gold += SHOP_LEVEL_GOLD;
        if (r.reward.kind === 'pick') {
          if (!r.picked) return;
          run.put(`${r.picked}-`);
        }
        ui.refresh();
        toShop();
      },
      ask: (id, where) => {
        r.ask = { id, where };
        ui.preview(id);
        drawReward();
      },
      confirm: () => {
        if (r.ask && run.upgrade(r.ask.id, board, r.ask.where, true)) {
          ui.refresh();
          toShop();
        }
      },
      cancel: () => {
        r.ask = null;
        drawReward();
      },
      pick: (id) => {
        r.picked = id;
        ui.preview(`${id}-`);
        drawReward();
      },
      skip: toShop,
      preview: (id) => ui.preview(id),
      choose: (e) => {
        r.chosen = e;
        drawReward();
      },
      enchant: (id, where) => {
        if (r.chosen && run.enchant(id, r.chosen, board, where)) {
          ui.refresh();
          ui.preview(withEnchant(id, r.chosen));
          toShop();
        }
      },
    });
  }

  // 전투가 끝나면: 도박 배율을 지우고, 판의 성장 인챈트 파츠를 한 번씩 키운다.
  function afterFight(): void {
    board.gamble.clear();
    for (const { r, c, part } of board.entries()) {
      const { enchant, growth } = splitEnchant(part.id);
      if (enchant === 'growth' && growth < ENCHANT.growthMax) board.replace(r, c, withEnchant(part.id, 'growth', growth + 1));
    }
  }
  g.onDeath = () => finish(false);

  // 개발자용 숨은 명령: 전투 중에 키보드로 s·k·i·p을 차례로(2초 안에) 누르면 그 전투를 바로 통과한다.
  // 한글 입력 상태에서도 되도록 글자 대신 키 위치(code)로 본다.
  const SKIP_CODE = ['KeyS', 'KeyK', 'KeyI', 'KeyP'];
  let typed: { code: string; t: number }[] = [];
  window.addEventListener('keydown', (e) => {
    const now = performance.now();
    typed = [...typed.filter((k) => now - k.t < 2000), { code: e.code, t: now }].slice(-SKIP_CODE.length);
    if (typed.map((k) => k.code).join() !== SKIP_CODE.join() || phase !== 'fight') return;
    typed = [];
    if (director.skip(g)) g.floater(g.player.x, g.player.y - 60, '라운드 스킵(개발용)', '#ff9fb0');
  });

  function setPhase(p: typeof phase): void {
    phase = p;
    document.body.classList.toggle('phase-fight', p === 'fight');
    document.body.classList.toggle('phase-shop', p === 'shop' || p === 'maint' || p === 'reward');
    document.body.classList.toggle('phase-map', p === 'map');
    ui.setLocked(p === 'fight' || p === 'over');
    g.resize();
  }

  function showMap(): void {
    shop.hidden = true;
    setPhase('map');
    mapRoot.hidden = false;
    drawMap();
  }

  function drawMap(): void {
    renderMap(mapRoot, { map, current, visited, hp: g.hp, maxHp: g.maxHp, gold: run.gold, message, selected }, {
      select: (id) => {
        selected = id;
        drawMap();
      },
      go: pick,
    });
  }

  // 지도에서 칸 고르기.
  function pick(id: number): void {
    if (phase !== 'map') return;
    const node = map.nodes[id];
    selected = null;
    current = id;
    visited.add(id);
    const level = nodeLevel(zone, node.row);
    if (node.kind === 'maint') {
      message = '';
      run.enterMaint();
      maintAsk = null;
      maintEnchant = null;
      mapRoot.hidden = true;
      setPhase('maint');
      shop.hidden = false;
      drawMaint();
      return;
    }
    if (node.kind === 'rest') {
      const heal = Math.min(g.maxHp - g.hp, g.maxHp * REST_HEAL);
      g.hp += heal;
      message = `휴식: 체력 ${Math.round(heal)} 회복.`;
      drawMap();
      return;
    }
    mapRoot.hidden = true;
    setPhase('fight');
    const muts = node.mutations.map((m) => MUTATIONS[m].name).join('·');
    const title = `구역 ${zone + 1} · ${NODE_NAME[node.kind]}${muts ? ` · ${muts}` : ''}`;
    board.rollGamble();
    director.startFight(level, g, { boss: node.kind === 'boss' ? map.boss : null, elite: node.kind === 'elite', title, mods: fieldMods(node.mutations) });
  }

  function openShop(): void {
    mapRoot.hidden = true;
    setPhase('shop');
    shop.hidden = false;
    drawShop();
  }

  function closeShop(): void {
    showMap();
  }

  function drawMaint(): void {
    // 판을 고치다 비교 중인 파츠가 사라졌으면 비교 화면을 닫는다.
    if (maintAsk) {
      const w = maintAsk.where;
      const still = w === 'inv' ? run.count(maintAsk.id) > 0 : board.get(w.r, w.c)?.id === maintAsk.id;
      if (!still) maintAsk = null;
    }
    renderMaint(shop, run, board, maintAsk, maintEnchant, {
      ask: (id, where) => {
        maintAsk = { id, where };
        ui.preview(id);
        drawMaint();
      },
      confirm: () => {
        if (maintAsk && run.upgrade(maintAsk.id, board, maintAsk.where)) {
          maintAsk = null;
          ui.refresh();
          drawMaint();
        }
      },
      cancel: () => {
        maintAsk = null;
        drawMaint();
      },
      convert: (id, where) => {
        maintAsk = null;
        const to = run.convert(id, board, where);
        if (to) {
          ui.refresh();
          ui.preview(to);
          drawMaint();
        }
      },
      sell: (id, where) => {
        maintAsk = null;
        if (run.sellAt(id, board, where)) {
          ui.refresh();
          drawMaint();
        }
      },
      chooseEnchant: (i) => {
        maintAsk = null;
        maintEnchant = maintEnchant === i ? null : i;
        drawMaint();
      },
      enchant: (id, where) => {
        if (maintEnchant === null) return;
        const to = withEnchant(id, run.enchantOffers[maintEnchant].id);
        if (run.buyEnchant(maintEnchant, id, board, where)) {
          maintEnchant = null;
          ui.refresh();
          ui.preview(to);
          drawMaint();
        }
      },
      close: () => {
        message = '';
        showMap();
      },
      preview: (id) => ui.preview(id),
    });
  }

  function drawShop(): void {
    renderShop(shop, run, { now: g.hp, max: g.maxHp }, {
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
      repair: () => {
        if (g.hp >= g.maxHp || !run.repair()) return;
        g.hp = Math.min(g.maxHp, g.hp + g.maxHp * REPAIR.heal);
        drawShop();
      },
      close: closeShop,
      preview: (id) => ui.preview(id),
    }, board);
  }

  function refreshAll(): void {
    ui.refresh();
    drawShop();
  }

  function finish(win: boolean): void {
    if (phase === 'over') return;
    setPhase('over');
    director.active = false;
    shop.hidden = true;
    mapRoot.hidden = true;
    result.hidden = false;
    const title = document.createElement('h2');
    title.textContent = win ? '승리!' : '패배';
    const text = document.createElement('p');
    text.textContent = win
      ? `구역 ${ZONES}개를 모두 지났다. 처치 ${director.kills}`
      : `구역 ${zone + 1}에서 쓰러졌다. 처치 ${director.kills}`;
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

  // 개발 서버에서만: 브라우저 자동 확인용으로 게임 상태를 꺼내 둔다.
  if (import.meta.env.DEV) Object.assign(window, { __rogue: { game: g, run, board, pick, openReward, pickUpgrade, map: () => map } });
  watchSize();
  g.resize();
  g.resetPlayer();
  director.openBreak(g);
  director.title = '출발 준비';
  // 출발 전 상점(임시): 시작 골드로 먼저 산 뒤 지도로 나간다.
  run.openShop();
  openShop();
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
    skillHud?.();
    game.render();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
