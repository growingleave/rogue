import { activate, intervalOf, isSource, loadMul, type Board, type Cell, type LoadStat, type SynergyRun } from './board';
import type { Game } from './game';
import { ALL_PARTS, FORM_NAME, HIDDEN_PARTS, PARTS, PART_BY_ID, partGroup, statLines, synergiesOf, synergyMembers, type PartDef, type PartGroup, type StatKey, type StatLine, type Synergy } from './parts';
import { sellPrice, type Run } from './shop';
import { PLAYER_SPEED, TARGET_RANGE } from './tuning';

const SVG_NS = 'http://www.w3.org/2000/svg';

const LOAD_STAT_NAME: Record<LoadStat, string> = { damage: '공격력', rate: '공격 속도' };
const LOAD_STAT_KEY: Record<LoadStat, StatKey> = { damage: 'power', rate: 'speed' };
const loadPct = (mul: number) => Math.round((mul - 1) * 100);
const signedPct = (pct: number) => (pct > 0 ? `+${pct}%` : pct < 0 ? `−${-pct}%` : '±0%');
function loadText(mul: number, stat: LoadStat, form: 'short' | 'value' | 'long'): string {
  const pct = loadPct(mul);
  return form === 'short' ? `${stat === 'damage' ? '공' : '속'} ${signedPct(pct)}` : form === 'value' ? signedPct(pct) : `${LOAD_STAT_NAME[stat]} ${signedPct(pct)}`;
}
const UNIT = 100;

function span(cls: string, text: string): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = cls;
  el.textContent = text;
  return el;
}

// 설명 한 줄 그리기. 부분 색(marks)이 있으면 그 부분만, 없으면 줄 전체를 tone 색으로 칠한다.
export function fillStat(el: HTMLElement, line: StatLine): void {
  if (!line.marks?.length) {
    el.textContent = line.text;
    if (line.tone !== 'plain') el.classList.add(`stat-${line.tone}`);
    return;
  }
  let rest = line.text;
  for (const m of line.marks) {
    const i = rest.indexOf(m.text);
    if (i < 0) continue;
    if (i > 0) el.append(rest.slice(0, i));
    el.append(span(m.cls === 'good' || m.cls === 'bad' || m.cls === 'plain' ? `stat-${m.cls}` : `c-${m.cls}`, m.text));
    rest = rest.slice(i + m.text.length);
  }
  if (rest) el.append(rest);
}


const KIND_NAME: Record<PartDef['kind'], string> = {
  input: '입력 파츠',
  effect: '효과 파츠',
  boost: '독립 파츠',
  skill: '캐릭터 스킬',
};

export const TABS: { group: PartGroup; label: string }[] = [
  { group: 'input', label: '입력' },
  { group: 'form', label: '형태' },
  { group: 'trait', label: '성격' },
  { group: 'hit', label: '명중' },
  { group: 'boost', label: '독립' },
];

type At = [number, number];

interface Preset {
  name: string;
  parts: [number, number, string][];
  wires: [At, At[]][];
}

const PRESETS: Preset[] = [
  { name: '저격총', parts: [[1, 0, 'in-timer'], [1, 1, 'sniper']], wires: [[[1, 0], [[1, 1]]]] },
  { name: '샷건', parts: [[1, 0, 'in-timer'], [1, 1, 'shotgun']], wires: [[[1, 0], [[1, 1]]]] },
  { name: '기관총', parts: [[1, 0, 'in-timer'], [1, 1, 'rapid']], wires: [[[1, 0], [[1, 1]]]] },
  {
    name: '레이저',
    parts: [
      [1, 0, 'in-timer'],
      [1, 1, 'laser'],
      [1, 2, 'burn'],
      [0, 1, 'boost'],
    ],
    wires: [[[1, 0], [[1, 1], [1, 2]]]],
  },
  {
    name: '이동 사격',
    parts: [
      [2, 0, 'in-move'],
      [2, 1, 'shotgun'],
      [2, 2, 'homing'],
      [3, 2, 'pierce'],
      [3, 0, 'accel'],
    ],
    wires: [[[2, 0], [[2, 1], [2, 2], [3, 2]]]],
  },
  {
    name: '정지 레이저',
    parts: [
      [1, 0, 'in-still'],
      [1, 1, 'laser'],
      [1, 2, 'split'],
      [2, 2, 'explode'],
    ],
    wires: [[[1, 0], [[1, 1], [1, 2], [2, 2]]]],
  },
  {
    name: '산탄 충격파',
    parts: [
      [1, 0, 'in-timer'],
      [1, 1, 'shockwave'],
      [1, 2, 'shotgun'],
      [1, 3, 'burn'],
    ],
    wires: [[[1, 0], [[1, 1], [1, 2], [1, 3]]]],
  },
  {
    name: '유도 레이저',
    parts: [
      [1, 0, 'in-still'],
      [1, 1, 'laser'],
      [1, 2, 'homing'],
      [1, 3, 'explode'],
    ],
    wires: [[[1, 0], [[1, 1], [1, 2], [1, 3]]]],
  },
  {
    name: '증폭 과출력',
    parts: [
      [0, 1, 'in-timer'],
      [1, 1, 'overdrive'],
      [1, 0, 'scale-up'],
      [2, 2, 'boost-wide'],
    ],
    wires: [[[0, 1], [[1, 1]]]],
  },
  {
    name: '반전 산탄',
    parts: [
      [0, 1, 'in-timer'],
      [1, 1, 'shotgun'],
      [1, 0, 'scale-flip'],
    ],
    wires: [[[0, 1], [[1, 1]]]],
  },
  {
    name: '반전 쓰레기',
    parts: [
      [0, 1, 'in-timer'],
      [1, 1, 'junk'],
      [1, 0, 'scale-flip'],
    ],
    wires: [[[0, 1], [[1, 1]]]],
  },
  {
    name: '누적 연계',
    parts: [
      [0, 0, 'in-timer'],
      [0, 1, 'shotgun'],
      [0, 2, 'rapid'],
      [0, 3, 'homing'],
      [2, 0, 'in-hits'],
      [2, 1, 'giant'],
      [2, 2, 'explode'],
      [3, 0, 'in-damage'],
      [3, 1, 'sniper'],
      [3, 2, 'burn'],
    ],
    wires: [
      [[0, 0], [[0, 1], [0, 2], [0, 3]]],
      [[2, 0], [[2, 1], [2, 2]]],
      [[3, 0], [[3, 1], [3, 2]]],
    ],
  },
];

function weightBadge(part: PartDef): HTMLSpanElement | null {
  const w = part.weight ?? 1;
  if (w <= 1) return null;
  const el = document.createElement('span');
  el.className = 'wt';
  el.textContent = `${w}`;
  el.title = `무게 ${w}: 와이어 부하를 파츠 ${w}개만큼 차지`;
  return el;
}

export interface UIRoots {
  board: HTMLElement;
  palette: HTMLElement;
  info: HTMLElement;
  presets: HTMLSelectElement;
  wire: HTMLButtonElement;
  clear: HTMLButtonElement;
}

// 게임 모드: run이 있으면 판에 놓을 수 있는 파츠는 보유한 파츠뿐이다. 놓으면 보유 수가 줄고, 판에서 빼면 돌아온다.
export interface UIOptions {
  run?: Run;
  onChange?: () => void;
  // 잠긴 판 칸 사기(게임 모드 상점). cellPrice가 null이면 지금은 살 수 없다.
  buyCell?: (r: number, c: number) => boolean;
  cellPrice?: () => number | null;
  // 판의 스킬 칸을 눌렀을 때 보여 줄 지금 스킬 수치.
  skillInfo?: () => string[];
}

export interface UIController {
  refresh(): void;
  // 판 크기가 바뀌었을 때 칸을 다시 만든다.
  rebuild(): void;
  // 웨이브 중에는 판을 바꿀 수 없다.
  setLocked(locked: boolean): void;
  // 상점 파츠의 수치를 정보 칸에 보여준다.
  preview(id: string): void;
}

interface Drag {
  pointerId: number;
  start: Cell;
  last: Cell;
  mode: 'wire' | 'move' | 'tap';
  dragged: boolean;
  path: Cell[];
}

export function mountUI(roots: UIRoots, board: Board, game: Game, opts: UIOptions = {}): UIController {
  const run = opts.run;
  let locked = false;
  let previewId: string | null = null;
  let selected: string | null = null;
  let wiring = false;
  let wireFrom: Cell | null = null;
  let picked: Cell | null = null;
  // 사려고 한 번 누른 잠긴 칸. 한 번 더 누르면 산다.
  let buyAt: Cell | null = null;
  let drag: Drag | null = null;
  // 범위 미리보기용: 마우스가 올라간 칸, 방금 파츠를 놓은 칸.
  let hover: Cell | null = null;
  let placedAt: Cell | null = null;
  let tab: PartGroup = 'input';
  let cellEls: HTMLDivElement[][] = [];
  const tiles = new Map<string, HTMLButtonElement>();
  const tabButtons = new Map<PartGroup, HTMLButtonElement>();

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.classList.add('wires');
  svg.innerHTML = `<defs><marker id="wire-head" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L10 5L0 10z" fill="#4fe3ff"/></marker></defs><g class="paths"></g>`;
  const paths = svg.querySelector('.paths')!;

  const grid = document.createElement('div');
  grid.className = 'board';
  roots.board.append(svg, grid);

  // 판 오른쪽 시너지 칸: 시너지마다 판 전체에서 가장 많이 모은 개수(0/3 등). 누르면 설명이 나온다.
  let boardRow = roots.board.parentElement!;
  if (!boardRow.classList.contains('board-row')) {
    boardRow = document.createElement('div');
    boardRow.className = 'board-row';
    roots.board.before(boardRow);
    boardRow.append(roots.board);
  }
  boardRow.querySelector('.syn-side')?.remove();
  const synSide = document.createElement('div');
  synSide.className = 'syn-side';
  boardRow.append(synSide);

  function buildGrid(): void {
    svg.setAttribute('viewBox', `0 0 ${board.cols * UNIT} ${board.rows * UNIT}`);
    roots.board.style.aspectRatio = `${board.cols} / ${board.rows}`;
    grid.style.gridTemplateColumns = `repeat(${board.cols}, minmax(0, 1fr))`;
    grid.style.gridTemplateRows = `repeat(${board.rows}, minmax(0, 1fr))`;
    grid.replaceChildren();
    cellEls = [];
    for (let r = 0; r < board.rows; r++) {
      cellEls.push([]);
      for (let c = 0; c < board.cols; c++) {
        const el = document.createElement('div');
        el.className = 'cell';
        grid.appendChild(el);
        cellEls[r].push(el);
      }
    }
  }
  buildGrid();

  const counts = new Map<string, HTMLSpanElement>();
  // 게임 모드에서는 시험 중 파츠가 낀 시너지를 보여주지 않는다(모을 수 없으므로).
  // 시험 중 시너지는 테스트 모드에서만 보인다.
  const synergyShown = (syn: Synergy) => board.synergies().includes(syn);
  const synText = (r: SynergyRun) => `${r.count}/${r.syn.parts.length}`;
  // 인챈트가 붙은 파츠처럼 목록에 없던 파츠를 보유하게 되면 그때 칸을 만든다(refresh).
  function addTile(part: PartDef): void {
    const tile = document.createElement('button');
    tile.className = `tile kind-${part.kind}${gradeClass(part)}`;
    tile.title = part.name;
    tile.append(span('icon', part.icon), span('name', part.name));
    const tileWeight = weightBadge(part);
    if (tileWeight) tile.append(tileWeight);
    if (run) {
      const cnt = span('cnt', '');
      tile.append(cnt);
      counts.set(part.id, cnt);
    }
    tile.addEventListener('click', () => {
      if (locked) return;
      previewId = null;
      selected = selected === part.id ? null : part.id;
      wiring = false;
      wireFrom = null;
      picked = null;
      placedAt = null;
      refresh();
    });
    roots.palette.appendChild(tile);
    tiles.set(part.id, tile);
  }
  for (const part of run ? ALL_PARTS : PARTS.filter((p) => !HIDDEN_PARTS.has(p.id))) addTile(part);

  const tabBar = document.createElement('div');
  tabBar.className = 'tabs';
  for (const t of TABS) {
    const btn = document.createElement('button');
    btn.addEventListener('click', () => {
      tab = t.group;
      refresh();
    });
    tabBar.appendChild(btn);
    tabButtons.set(t.group, btn);
  }
  roots.palette.before(tabBar);

  roots.presets.replaceChildren(new Option('준비된 배치 불러오기', ''));
  PRESETS.forEach((p, i) => roots.presets.append(new Option(p.name, String(i))));
  roots.presets.addEventListener('change', () => {
    const preset = PRESETS[Number(roots.presets.value)];
    roots.presets.value = '';
    if (preset) load(preset);
  });

  roots.wire.addEventListener('click', () => {
    if (locked) return;
    previewId = null;
    wiring = !wiring;
    wireFrom = null;
    selected = null;
    picked = null;
    placedAt = null;
    refresh();
  });

  roots.clear.addEventListener('click', () => {
    board.clear();
    picked = null;
    placedAt = null;
    refresh();
  });

  grid.addEventListener('pointerdown', (e) => {
    const cell = cellAt(e);
    if (!cell || drag) return;
    const part = board.get(cell.r, cell.c);
    let mode: Drag['mode'] = 'tap';
    if (locked) mode = 'tap';
    else if (wiring) mode = isSource(part) ? 'wire' : 'tap';
    else if (!selected && part) mode = 'move';
    drag = { pointerId: e.pointerId, start: cell, last: cell, mode, dragged: false, path: [] };
    grid.setPointerCapture(e.pointerId);
  });

  grid.addEventListener('pointermove', (e) => {
    if (!drag) {
      if (e.pointerType === 'mouse') {
        hover = cellAt(e);
        paintRange();
      }
      return;
    }
    if (drag.pointerId !== e.pointerId || drag.mode === 'tap') return;
    const cell = cellAt(e);
    if (!cell || same(cell, drag.last)) return;
    if (drag.mode === 'wire') extendWire(drag, cell);
    else hoverMove(drag, cell);
  });

  grid.addEventListener('pointerup', (e) => {
    if (drag?.pointerId !== e.pointerId) return;
    const d = drag;
    drag = null;
    clearDrop();
    if (!d.dragged) {
      onTap(d.start);
    } else if (d.mode === 'move' && board.inBounds(d.last.r, d.last.c) && !board.get(d.last.r, d.last.c)) {
      board.move(d.start, d.last);
      picked = d.last;
      placedAt = null;
      refresh();
    } else if (d.mode === 'wire') {
      refresh();
    }
  });

  grid.addEventListener('pointercancel', (e) => {
    if (drag?.pointerId !== e.pointerId) return;
    drag = null;
    clearDrop();
    paintRange();
  });

  grid.addEventListener('pointerleave', () => {
    hover = null;
    paintRange();
  });

  game.onActivate = (cells) => {
    cells.forEach((p, i) => {
      const el = cellEls[p.r][p.c];
      el.classList.remove('pulse');
      void el.offsetWidth;
      el.style.animationDelay = `${i * 45}ms`;
      el.classList.add('pulse');
    });
  };

  function extendWire(d: Drag, cell: Cell): void {
    const back = d.path.length >= 2 ? d.path[d.path.length - 2] : d.start;
    if (d.path.length > 0 && same(cell, back)) d.path.pop();
    else if (board.canWire(d.start, [...d.path, cell])) d.path.push(cell);
    else return;
    d.last = cell;
    d.dragged = true;
    wireFrom = d.start;
    board.setWire(d.start, d.path);
    drawWires();
    showText(`와이어 ${wireUse(d.start)}. 지나온 칸으로 되돌아가면 와이어가 줄어든다.`);
  }

  // 배선 중 탭: 입력 파츠를 고르고, 와이어 끝에 붙은 칸을 눌러 잇는다. 마지막 칸을 다시 누르면 한 칸 줄어든다.
  function wireTap(cell: Cell): void {
    const part = board.get(cell.r, cell.c);
    if (isSource(part)) {
      if (wireFrom && same(wireFrom, cell)) board.setWire(cell, []);
      else wireFrom = cell;
      return refresh();
    }
    if (!wireFrom) return showText('먼저 와이어를 그릴 입력 파츠를 누른다.');
    const path = board.wire(wireFrom);
    if (path.length > 0 && same(cell, path[path.length - 1])) {
      board.setWire(wireFrom, path.slice(0, -1));
    } else if (!board.setWire(wireFrom, [...path, cell])) {
      refresh();
      return showText('여기는 이을 수 없다. 빛나는 칸만 이을 수 있다.');
    }
    refresh();
  }

  function wireCandidates(): Cell[] {
    if (!wireFrom) return [];
    const path = board.wire(wireFrom);
    const end = path.length > 0 ? path[path.length - 1] : wireFrom;
    return [
      { r: end.r - 1, c: end.c },
      { r: end.r + 1, c: end.c },
      { r: end.r, c: end.c - 1 },
      { r: end.r, c: end.c + 1 },
    ].filter((p) => board.inBounds(p.r, p.c) && board.canWire(wireFrom!, [...path, p]));
  }

  function hoverMove(d: Drag, cell: Cell): void {
    d.last = cell;
    d.dragged = !same(cell, d.start);
    clearDrop();
    if (d.dragged) {
      cellEls[cell.r][cell.c].classList.add(board.get(cell.r, cell.c) || !board.inBounds(cell.r, cell.c) ? 'drop-bad' : 'drop');
    }
    paintRange();
  }

  // 독립 파츠의 범위를 반투명 하늘색으로 보여준다: 옮기는 중, 골라둔 판의 파츠, 놓으려는 파츠(마우스 위치나 방금 놓은 칸).
  function paintRange(): void {
    let part: PartDef | null = null;
    let at: Cell | null = null;
    if (drag?.mode === 'move' && drag.dragged) {
      part = board.get(drag.start.r, drag.start.c);
      at = drag.last;
    } else if (picked) {
      part = board.get(picked.r, picked.c);
      at = picked;
    } else if (selected) {
      part = PART_BY_ID.get(selected) ?? null;
      at = hover;
    } else if (placedAt) {
      part = board.get(placedAt.r, placedAt.c);
      at = placedAt;
    }
    const cells = part?.range && at ? board.rangeCells(at, part.range) : [];
    for (let r = 0; r < board.rows; r++) {
      for (let c = 0; c < board.cols; c++) {
        cellEls[r][c].classList.toggle(
          'in-range',
          cells.some((p) => p.r === r && p.c === c),
        );
      }
    }
  }

  function clearDrop(): void {
    for (const row of cellEls) for (const el of row) el.classList.remove('drop', 'drop-bad');
  }

  function onTap(cell: Cell): void {
    previewId = null;
    if (board.isClosed(cell.r, cell.c)) {
      if (locked || opts.cellPrice?.() == null) return;
      if (buyAt && same(buyAt, cell)) {
        if (!opts.buyCell?.(cell.r, cell.c)) return;
        buyAt = null;
        refresh();
        opts.onChange?.();
        return;
      }
      buyAt = cell;
      return refresh();
    }
    buyAt = null;
    const part = board.get(cell.r, cell.c);
    if (locked) {
      picked = part && !(picked && same(picked, cell)) ? cell : null;
      return refresh();
    }
    if (wiring) return wireTap(cell);
    placedAt = null;
    if (selected) {
      // 한 번 놓으면 빈손으로 돌아간다. 방금 놓은 파츠의 범위와 수치는 다음 조작 전까지 보여준다.
      // 게임 모드에서는 보유 파츠를 하나 쓰고, 그 칸에 있던 파츠는 보유로 돌아간다.
      if (part?.kind === 'skill') {
        showText('스킬 칸은 빼거나 바꿀 수 없다. 옮기는 것만 된다.');
        return;
      }
      if (run) {
        if (!run.take(selected)) {
          selected = null;
          return refresh();
        }
        if (part) run.put(part.id);
      }
      board.set(cell.r, cell.c, selected);
      placedAt = cell;
      selected = null;
    } else if (picked && same(picked, cell)) {
      picked = null;
    } else if (picked && !part) {
      board.move(picked, cell);
      picked = cell;
    } else {
      picked = part ? cell : null;
    }
    refresh();
  }

  function removePicked(): void {
    if (!picked || locked) return;
    const part = board.get(picked.r, picked.c);
    if (part?.kind === 'skill') return showText('스킬 칸은 뺄 수 없다. 옮기는 것만 된다.');
    if (run && part) run.put(part.id);
    board.set(picked.r, picked.c, null);
    picked = null;
    refresh();
  }

  function load(preset: Preset): void {
    board.clear();
    for (const [r, c, id] of preset.parts) board.set(r, c, id);
    for (const [[r, c], path] of preset.wires) {
      board.setWire({ r, c }, path.map(([pr, pc]) => ({ r: pr, c: pc })));
    }
    picked = null;
    selected = null;
    placedAt = null;
    wiring = false;
    wireFrom = null;
    refresh();
  }

  function refresh(): void {
    if (picked && !board.get(picked.r, picked.c)) picked = null;
    if (wireFrom && !isSource(board.get(wireFrom.r, wireFrom.c))) wireFrom = null;
    const candidates = wiring ? wireCandidates() : [];
    // 한 와이어에 공격력 배율 파츠가 둘 이상이면 가장 큰 것만 걸린다. 걸리지 않는 칸에 알림을 붙인다.
    const ignored = board.ignoredMuls();
    for (let r = 0; r < board.rows; r++) {
      for (let c = 0; c < board.cols; c++) {
        const el = cellEls[r][c];
        if (board.isClosed(r, c)) {
          const price = locked ? null : (opts.cellPrice?.() ?? null);
          const pick = !!buyAt && buyAt.r === r && buyAt.c === c;
          el.className = `cell closed${pick ? ' buy-pick' : ''}${price !== null && run && run.gold < price ? ' poor' : ''}`;
          el.replaceChildren();
          if (price !== null) el.append(...(pick ? [span('cell-price', `${price}골드`), span('cell-price', '구매?')] : [span('cell-price', `+${price}`)]));
          continue;
        }
        const part = board.get(r, c);
        const isPicked = !!picked && picked.r === r && picked.c === c;
        const isSource = wiring && !!wireFrom && wireFrom.r === r && wireFrom.c === c;
        const canWire = candidates.some((p) => p.r === r && p.c === c);
        const off = !!part && board.isOff({ r, c });
        el.className =
          `cell${part ? ` kind-${part.kind}${gradeClass(part)}` : ''}${isPicked ? ' picked' : ''}` +
          `${isSource ? ' wire-src' : ''}${canWire ? ' can-wire' : ''}${off ? ' off' : ''}`;
        el.replaceChildren();
        if (part) {
          el.append(span('icon', part.icon), span('name', part.name));
          const badge = weightBadge(part);
          if (badge) el.append(badge);
          if (off) el.append(span('off-tag', '효과 없음'));
          else if (ignored.has(`${r},${c}`)) {
            el.classList.add('mul-off');
            const tag = span('off-tag', '배율 중복');
            tag.title = '한 와이어에 공격력 배율 파츠가 둘 이상이면 가장 큰 배율 하나만 걸린다. 이 파츠는 배율을 뺀 나머지만 작동한다.';
            el.append(tag);
          }
          const syn = board.synergyAt({ r, c });
          if (syn && synergyShown(syn.syn) && syn.active) el.classList.add('syn-on');
          if (part.kind === 'input') {
            // 와이어 부하: 지금 이 입력에 걸린 버프·디버프를 칸 위에 크게 보여준다.
            const load = board.loadOf({ r, c });
            const pct = loadPct(load.mul);
            const tone = pct > 0 ? 'good' : pct < 0 ? 'bad' : 'even';
            const tag = span(`load-tag ${tone}`, loadText(load.mul, load.stat, 'short'));
            tag.title = `와이어 부하: 효과 파츠 ${load.count}/${load.fit}개(적정), ${loadText(load.mul, load.stat, 'long')}`;
            el.append(tag);
          }
        }
        if (isPicked && !locked) {
          const del = document.createElement('button');
          del.className = 'del';
          del.textContent = '✕';
          del.title = '지우기';
          // 파츠를 고른 탭의 뒤늦은 click이 새로 생긴 ✕에 닿아 바로 지워지지 않게, ✕에서 시작한 누름만 받는다.
          let armed = false;
          del.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            armed = true;
          });
          del.addEventListener('click', () => {
            if (armed) removePicked();
          });
          el.appendChild(del);
        }
      }
    }
    if (run && selected && run.count(selected) <= 0) selected = null;
    if (run) for (const id of run.inventory.keys()) if (!tiles.has(id) && PART_BY_ID.get(id)) addTile(PART_BY_ID.get(id)!);
    for (const [id, tile] of tiles) {
      tile.classList.toggle('selected', id === selected);
      tile.hidden = partGroup(PART_BY_ID.get(id)!) !== tab || (!!run && run.count(id) <= 0);
      const cnt = counts.get(id);
      if (cnt) cnt.textContent = run!.count(id) > 1 ? `×${run!.count(id)}` : '';
    }
    renderSynSide();
    for (const t of TABS) {
      const btn = tabButtons.get(t.group)!;
      const n = run
        ? [...run.inventory].filter(([id]) => partGroup(PART_BY_ID.get(id)!) === t.group).reduce((s, [, n]) => s + n, 0)
        : PARTS.filter((p) => !HIDDEN_PARTS.has(p.id) && partGroup(p) === t.group).length;
      btn.textContent = `${t.label} ${n}`;
      btn.classList.toggle('active', t.group === tab);
    }
    roots.wire.disabled = locked;
    roots.wire.textContent = wiring ? '배선 완료' : '배선';
    roots.wire.classList.toggle('active', wiring);
    roots.board.classList.toggle('wiring', wiring);
    drawWires();
    paintRange();
    showInfo();
  }

  function showInfo(): void {
    if (previewId) return showPart(PART_BY_ID.get(previewId)!, [], '');
    if (wiring) {
      if (!wireFrom) {
        return showText('배선 중: 와이어를 그릴 입력 파츠를 누른다. 입력 파츠에서 끌어서 그려도 된다. 끝나면 배선 완료를 누른다.');
      }
      const name = board.get(wireFrom.r, wireFrom.c)!.name;
      return showText(
        `배선 중: ${name} 와이어 ${wireUse(wireFrom)}${wireSynergy(wireFrom)}. 빛나는 칸을 눌러 잇고, 마지막 칸을 다시 누르면 한 칸 줄어든다. 입력 파츠를 다시 누르면 와이어를 지운다. 무거운 파츠는 2개로 센다.`,
      );
    }
    if (picked) {
      const part = board.effective(picked.r, picked.c)!;
      const scale = board.scaleAt(picked);
      const summary = part.kind === 'input' ? inputSummary(picked) : null;
      const extra: (string | StatLine)[] = summary ? summary.extra : [];
      if (scale !== 1 && part.kind !== 'input' && part.coefScale === undefined) {
        extra.unshift(`배율 ×${Number(scale.toFixed(2))} 적용 중 (위 수치에 이미 반영됨)`);
      }
      if (board.ignoredMuls().has(`${picked.r},${picked.c}`)) {
        extra.unshift({ text: '배율 중복: 이 와이어에 더 큰 공격력 배율 파츠가 있어 이 파츠의 배율은 걸리지 않는다', tone: 'bad' });
      }
      const hint = locked ? '웨이브 중에는 판을 바꿀 수 없다.' : '';
      if (part.kind === 'skill') return showPart(part, opts.skillInfo?.() ?? [], hint);
      const pickedSyn = part.kind === 'input' ? board.synergiesOn(picked) : [board.synergyAt(picked)];
      const owner = board.wireOwner(picked);
      const onSkill = !!owner && board.get(...(owner.split(',').map(Number) as [number, number]))?.kind === 'skill';
      showPart(part, extra, hint, board.isOff(picked) ? (onSkill && part.form ? 'skill' : true) : false, pickedSyn);
      if (part.kind === 'input') {
        const now = document.createElement('div');
        now.className = 'now-stats';
        for (const line of summary!.now) {
          const row = document.createElement('div');
          fillStat(row, line);
          now.appendChild(row);
        }
        roots.info.querySelector('.info-title')!.after(now, loadPanel(picked));
        roots.info.classList.add('with-load');
      }
      return;
    }
    if (selected) {
      const selPart = PART_BY_ID.get(selected)!;
      const selSyn = synergiesOf(selPart).map((syn) => board.bestSynergy(syn));
      showPart(selPart, [], '', false, selSyn);
      if (run) {
        const id = selected;
        const sell = document.createElement('button');
        sell.className = 'tool sell';
        sell.textContent = `판매 +${sellPrice(id)}골드`;
        sell.addEventListener('click', () => {
          run.sell(id);
          opts.onChange?.();
          refresh();
        });
        roots.info.appendChild(sell);
      }
      return;
    }
    if (placedAt && board.get(placedAt.r, placedAt.c)) {
      return showPart(
        board.effective(placedAt.r, placedAt.c)!,
        [],
        '',
        board.isOff(placedAt),
        [board.synergyAt(placedAt)],
      );
    }
    if (locked) return showText('웨이브 중에는 판을 바꿀 수 없다. 놓인 파츠를 누르면 수치를 볼 수 있다.');
    showText(
      run
        ? '아래 보유 파츠를 고르고 판의 칸을 눌러 놓는다. 판에서 ✕로 빼면 보유로 돌아온다. 보유 파츠를 고르면 팔 수도 있다.'
        : '아래에서 파츠를 고르고 판의 칸을 눌러 놓는다. 놓인 파츠를 누르면 수치를 보고 옮기거나 지울 수 있다.',
    );
  }

  function inputSummary(cell: Cell): { now: StatLine[]; extra: StatLine[] } {
    const part = board.get(cell.r, cell.c)!;
    const a = activate(board, cell)!.attack;
    const cd = intervalOf(board, cell);
    const n = `${Number((cd * (part.per ?? 1)).toFixed(1))}`;
    const sec = `${Number(cd.toFixed(2))}초`;
    const [mark, every]: [string, string] =
      part.trigger === 'move'
        ? [`${Math.round(cd * PLAYER_SPEED)}px`, `${Math.round(cd * PLAYER_SPEED)}px 움직일 때마다`]
        : part.trigger === 'still'
          ? [sec, `멈춰 있으면 ${sec}마다`]
          : part.trigger === 'hits'
            ? [`${n}번`, `적중 ${n}번마다`]
            : part.trigger === 'damage'
              ? [n, `피해 ${n}마다`]
              : part.trigger === 'kill'
                ? [`${n}번`, `처치 ${n}번마다`]
                : part.trigger === 'hurt'
                  ? [`${n}번`, `피격 ${n}번마다`]
                  : part.trigger === 'graze'
                    ? [`${n}번`, `스침 ${n}번마다`]
                    : [sec, `${sec}마다`];
    const unit: Partial<Record<typeof a.form, string>> = { shockwave: '겹', laser: '줄', swing: '번', aura: '번', strike: '번', flame: '줄기', mine: '개' };
    const dmg = `${Number(a.damage.toFixed(1))}`;
    return {
      // 부하 위에 보이는 지금 값. 기본보다 낮으면(느리면) 값이 빨강.
      now: [
        { text: `현재 공격력 ${dmg}`, tone: 'plain', marks: [{ text: '공격력', cls: 'power' }, { text: dmg, cls: a.damage < (part.damage ?? 10) - 1e-9 ? 'bad' : 'power' }] },
        { text: `현재 공격 속도: ${every}`, tone: 'plain', marks: [{ text: '공격 속도', cls: 'speed' }, { text: mark, cls: cd > (part.cooldown ?? 1) + 1e-9 ? 'bad' : 'speed' }] },
      ],
      extra: [
        { text: `${FORM_NAME[a.form]} ${a.count}${unit[a.form] ?? '발'}`, tone: 'plain' },
        { text: `사거리 ${Math.round(TARGET_RANGE * a.range)}px`, tone: 'plain', marks: [{ text: '사거리', cls: 'range' }] },
      ],
    };
  }

  // 입력 파츠를 눌렀을 때: 부하를 걸 능력치 고르기 + 효과 파츠 개수별 버프·디버프 막대.
  function loadPanel(cell: Cell): HTMLElement {
    const { count, fit, mul, stat } = board.loadOf(cell);
    const box = document.createElement('div');
    box.className = 'load-panel';
    const head = document.createElement('div');
    head.className = 'load-head';
    const title = span('load-title', '');
    const pct = loadPct(mul);
    fillStat(title, {
      text: `부하 ${count}/${fit}개 · ${loadText(mul, stat, 'long')}`,
      tone: 'plain',
      marks: [{ text: LOAD_STAT_NAME[stat], cls: LOAD_STAT_KEY[stat] }, ...(pct !== 0 ? [{ text: signedPct(pct), cls: pct > 0 ? ('good' as const) : ('bad' as const) }] : [])],
    });
    head.append(title);
    for (const s of ['damage', 'rate'] as LoadStat[]) {
      const b = document.createElement('button');
      b.className = `tool load-stat${s === stat ? ' active' : ''}`;
      b.append(span(`c-${LOAD_STAT_KEY[s]}`, LOAD_STAT_NAME[s]));
      b.disabled = locked;
      b.addEventListener('click', () => {
        board.setLoadStat(cell, s);
        opts.onChange?.();
        refresh();
      });
      head.append(b);
    }
    // 0개부터 적정+4개(또는 지금 개수+1)까지. 위로는 버프, 아래로는 디버프.
    const last = Math.max(fit + 4, count + 1);
    const chart = document.createElement('div');
    chart.className = 'load-chart';
    for (let n = 0; n <= last; n++) {
      const pct = loadPct(loadMul(n, fit));
      const col = document.createElement('div');
      col.className = `load-col${n === count ? ' now' : ''}${n === fit ? ' fit' : ''}`;
      const up = document.createElement('div');
      up.className = 'load-up';
      const down = document.createElement('div');
      down.className = 'load-down';
      const bar = document.createElement('div');
      bar.className = `load-bar ${pct >= 0 ? 'good' : 'bad'}`;
      bar.style.height = `${Math.round((Math.min(100, Math.abs(pct)) / 100) * 13)}px`;
      const val = span('load-val', loadText(loadMul(n, fit), stat, 'value'));
      if (pct >= 0) up.append(val, bar);
      else down.append(bar, val);
      col.append(up, down, span('load-n', n === count ? `▲${n}` : `${n}`));
      col.title = `효과 파츠 ${n}개: ${loadText(loadMul(n, fit), stat, 'long')}`;
      chart.append(col);
    }
    box.append(head, chart);
    return box;
  }

  function wireSynergy(input: Cell): string {
    return board
      .synergiesOn(input)
      .filter((r) => synergyShown(r.syn))
      .map((r) => `, 시너지 ${r.syn.name} ${synText(r)}${r.active ? ' 발동' : ''}`)
      .join('');
  }

  // 시너지 설명 묶음: "시너지: 불바다 2/3" 아래에 모을 파츠(모은 것은 ✓)·조건·효과를 들여 써서 다른 색으로.
  function synergyBlock(r: SynergyRun): HTMLLIElement {
    const have = new Set(r.ids);
    const members = r.syn.parts.map((id) => `${PART_BY_ID.get(id)?.name ?? id}${have.has(id) ? ' ✓' : ''}`).join(' · ');
    const li = document.createElement('li');
    li.className = `syn-block${r.active ? ' on' : ''}`;
    li.append(span('syn-title', `시너지: ${r.syn.name} ${synText(r)}`));
    const sub = document.createElement('ul');
    const add = (text: string, cls = '', to = sub) => {
      const item = document.createElement('li');
      item.textContent = text;
      if (cls) item.className = cls;
      to.append(item);
      return item;
    };
    add(`필요: ${members} (한 와이어에 연달아)`);
    if (r.syn.desc) add(r.syn.desc);
    r.syn.tiers.forEach((t, i) => {
      const item = add(`${t.count}개: ${t.text}`, i === r.tier ? 'tier-on' : '');
      if (t.more) {
        const more = document.createElement('ul');
        add(t.more, '', more);
        item.append(more);
      }
    });
    li.append(sub);
    return li;
  }

  function renderSynSide(): void {
    const shown = board.synergies();
    boardRow.classList.toggle('has-syn', shown.length > 0);
    synSide.replaceChildren(span('syn-head', '시너지'));
    for (const syn of shown) {
      const best = board.bestSynergy(syn);
      const btn = document.createElement('button');
      btn.className = `syn-item${best.active ? ' on' : best.count > 0 ? ' some' : ''}`;
      btn.title = `${syn.name}: ${synergyMembers(syn).join('·')}를 와이어에 연달아`;
      btn.append(span('syn-name', syn.name), span('syn-count', synText(best)));
      btn.addEventListener('click', () => showSynergy(best));
      synSide.append(btn);
    }
  }

  function showSynergy(r: SynergyRun): void {
    const title = document.createElement('div');
    title.className = 'info-title';
    title.append(span('info-name', r.syn.name), span('info-kind', '시너지'));
    const list = document.createElement('ul');
    list.append(synergyBlock(r));
    const desc = document.createElement('p');
    desc.textContent = '순서는 상관없고, 한 파츠는 시너지 하나에만 센다. 발동한 칸은 주황색으로 빛난다.';
    roots.info.classList.remove('with-load');
    roots.info.replaceChildren(title, list, desc);
  }

  function wireUse(input: Cell): string {
    const { count, fit } = board.loadOf(input);
    return `효과 파츠 ${count}/${fit}개(적정)`;
  }

  // off: 와이어에 이미 형태 파츠가 있어 효과가 없는 파츠. 맨 위에 알리고 수치 색을 뺀다.
  function showPart(part: PartDef, extra: (string | StatLine)[], hint: string, off: boolean | 'skill' = false, syns: (SynergyRun | null)[] = []): void {
    const title = document.createElement('div');
    title.className = 'info-title';
    title.append(span('info-name', part.name), span('info-kind', KIND_NAME[part.kind]));
    const list = document.createElement('ul');
    const notes: StatLine[] = extra.map((x) => (typeof x === 'string' ? { text: x, tone: 'plain' } : x));
    const stats = off ? statLines(part).map((l): StatLine => ({ ...l, tone: 'plain' })) : statLines(part);
    const lead: StatLine[] = off
      ? [{ text: off === 'skill' ? '효과 없음: 형태 파츠는 스킬에 적용되지 않는다' : '효과 없음: 와이어의 첫 번째 형태 파츠만 작동', tone: 'bad' }]
      : [];
    for (const line of [...lead, ...stats, ...notes]) {
      const li = document.createElement('li');
      fillStat(li, line);
      list.appendChild(li);
    }
    for (const r of syns) if (r && synergyShown(r.syn)) list.appendChild(synergyBlock(r));
    const desc = document.createElement('p');
    desc.textContent = `${part.desc} ${hint}`.trim();
    roots.info.classList.remove('with-load');
    roots.info.replaceChildren(title, list, ...(desc.textContent ? [desc] : []));
  }

  function showText(text: string): void {
    const p = document.createElement('p');
    p.textContent = text;
    roots.info.classList.remove('with-load');
    roots.info.replaceChildren(p);
  }

  function drawWires(): void {
    paths.replaceChildren();
    const skill = board.skillCell();
    for (const input of skill ? [...board.inputs(), skill] : board.inputs()) {
      const path = board.wire(input);
      if (path.length === 0) continue;
      const line = document.createElementNS(SVG_NS, 'polyline');
      line.setAttribute('points', [input, ...path].map(center).join(' '));
      line.setAttribute('marker-end', 'url(#wire-head)');
      paths.appendChild(line);
    }
  }

  function cellAt(e: PointerEvent): Cell | null {
    const rect = grid.getBoundingClientRect();
    const c = Math.floor(((e.clientX - rect.left) / rect.width) * board.cols);
    const r = Math.floor(((e.clientY - rect.top) / rect.height) * board.rows);
    return board.onGrid(r, c) ? { r, c } : null;
  }

  function center(p: Cell): string {
    return `${p.c * UNIT + UNIT / 2},${p.r * UNIT + UNIT / 2}`;
  }

  function same(a: Cell, b: Cell): boolean {
    return a.r === b.r && a.c === b.c;
  }

  if (!run) load(PRESETS[0]);
  else refresh();

  return {
    refresh,
    rebuild() {
      buildGrid();
      refresh();
    },
    setLocked(value: boolean) {
      locked = value;
      selected = null;
      wiring = false;
      wireFrom = null;
      placedAt = null;
      previewId = null;
      if (value) picked = null;
      refresh();
    },
    preview(id: string) {
      previewId = id;
      selected = null;
      picked = null;
      placedAt = null;
      wiring = false;
      refresh();
    },
  };
}

function gradeClass(p: PartDef): string {
  const g = p.grade === 2 ? ' grade-up grade-up2' : p.grade === 1 ? ' grade-up' : p.grade === -1 ? ' grade-down' : '';
  return p.enchant ? `${g} enchanted` : g;
}
