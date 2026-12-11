// 구역 지도 화면. 전투 화면 위에 겹쳐 보인다. 아래 줄에서 위(보스)로 올라간다.
import { BOSSES } from './bosses';
import { LANES, NODE_ICON, NODE_NAME, ZONES, ZONE_ROWS, choices, nodeLevel, type ZoneMap } from './map';

export interface MapView {
  map: ZoneMap;
  current: number | null;
  visited: Set<number>;
  hp: number;
  maxHp: number;
  gold: number;
  message: string;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const ROWS = ZONE_ROWS + 1;
// 칸 중심(%): 열은 가로로, 줄은 아래에서 위로.
const cx = (col: number) => ((col + 0.5) / LANES) * 100;
const cy = (row: number) => ((ROWS - row - 0.5) / ROWS) * 100;

export function renderMap(root: HTMLElement, v: MapView, onPick: (id: number) => void): void {
  const { map } = v;
  const open = new Set(choices(map, v.current).map((n) => n.id));

  const head = el('div', 'map-head');
  head.append(
    el('strong', '', `구역 ${map.zone + 1}/${ZONES}`),
    el('span', 'map-hp', `체력 ${Math.ceil(v.hp)}/${v.maxHp}`),
    el('span', 'gold', `골드 ${v.gold}`),
  );

  const field = el('div', 'map-field');
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.classList.add('map-lines');
  for (const n of map.nodes) {
    for (const id of n.next) {
      const m = map.nodes[id];
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', String(cx(n.col)));
      line.setAttribute('y1', String(cy(n.row)));
      line.setAttribute('x2', String(cx(m.col)));
      line.setAttribute('y2', String(cy(m.row)));
      const walked = v.visited.has(n.id) && v.visited.has(m.id);
      const next = n.id === v.current && open.has(m.id);
      line.setAttribute('class', walked ? 'walked' : next ? 'next' : '');
      svg.appendChild(line);
    }
  }
  field.appendChild(svg);

  for (const n of map.nodes) {
    const b = el('button', `map-node kind-${n.kind}`) as HTMLButtonElement;
    b.style.left = `${cx(n.col)}%`;
    b.style.top = `${cy(n.row)}%`;
    if (open.has(n.id)) b.classList.add('open');
    if (v.visited.has(n.id)) b.classList.add('visited');
    if (n.id === v.current) b.classList.add('current');
    b.disabled = !open.has(n.id);
    const label = n.kind === 'boss' ? BOSSES[map.boss].name : NODE_NAME[n.kind];
    b.append(el('span', 'map-icon', NODE_ICON[n.kind]), el('span', 'map-label', label));
    const fight = n.kind === 'fight' || n.kind === 'elite' || n.kind === 'boss';
    b.title = fight ? `${label} (난이도 ${nodeLevel(map.zone, n.row)})` : label;
    b.addEventListener('click', () => onPick(n.id));
    field.appendChild(b);
  }

  const legend = el('p', 'map-legend', '⚔ 전투 · ✦ 정예(어렵지만 골드 ×3) · ⚙ 정비(파츠 강화) · ♥ 휴식(체력 40% 회복) · ♛ 보스 · 전투가 끝나면 상점이 열린다');
  const msg = el('p', 'map-msg', v.message);
  root.replaceChildren(head, msg, field, legend);
  // 지도가 화면보다 길면(폰), 지금 고를 수 있는 칸이 보이게 스크롤한다.
  const first = field.querySelector<HTMLElement>('.map-node.open');
  if (first) root.scrollTop = field.offsetTop + first.offsetTop - root.clientHeight / 2;
}

function el(tag: string, cls: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
