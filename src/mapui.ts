// 구역 지도 화면. 전투 화면 위에 겹쳐 보인다. 아래 줄에서 위(보스)로 올라간다.
import { BOSSES } from './bosses';
import { LANES, NODE_ICON, NODE_NAME, REST_HEAL, ZONES, ZONE_ROWS, choices, nodeLevel, type MapNode, type ZoneMap } from './map';
import { MUTATIONS } from './mutations';
import { REWARD_ICON, rewardText } from './rewards';

export interface MapView {
  map: ZoneMap;
  current: number | null;
  visited: Set<number>;
  hp: number;
  maxHp: number;
  gold: number;
  message: string;
  // 눌러서 자세히 보는 칸.
  selected: number | null;
}

export interface MapHandlers {
  // 칸을 눌러 자세히 본다(갈 수 없는 칸도 볼 수 있다).
  select(id: number): void;
  // 고른 칸으로 간다.
  go(id: number): void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const ROWS = ZONE_ROWS + 1;
// 칸 중심(%): 열은 가로로, 줄은 아래에서 위로.
const cx = (col: number) => ((col + 0.5) / LANES) * 100;
const cy = (row: number) => ((ROWS - row - 0.5) / ROWS) * 100;

export function renderMap(root: HTMLElement, v: MapView, h: MapHandlers): void {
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
    if (n.id === v.selected) b.classList.add('selected');
    const label = labelOf(map, n);
    b.append(el('span', 'map-icon', NODE_ICON[n.kind]), el('span', 'map-label', label));
    // 변이 표식: 칸 위쪽에 작게.
    if (n.mutations.length) b.append(el('span', 'map-muts', n.mutations.map((m) => MUTATIONS[m].icon).join('')));
    if (n.reward) b.append(el('span', 'map-reward', REWARD_ICON[n.reward.kind]));
    b.addEventListener('click', () => h.select(n.id));
    field.appendChild(b);
  }

  const legend = el('p', 'map-legend', '⚔ 전투 · ⚙ 정비(파츠 강화) · ♥ 휴식 · ♛ 보스 · 칸을 누르면 변이와 보상이 보인다 · 전투가 끝나면 상점이 열린다');
  const msg = el('p', 'map-msg', v.message);
  const detail = v.selected === null ? el('div', 'map-detail empty', '갈 칸을 누르세요.') : detailOf(map, map.nodes[v.selected], open.has(v.selected), h);
  root.replaceChildren(head, msg, detail, field, legend);
  // 지도가 화면보다 길면(폰), 지금 고를 수 있는 칸이 보이게 스크롤한다(칸을 눌러 보는 중에는 그대로 둔다).
  const first = field.querySelector<HTMLElement>('.map-node.open');
  if (first && v.selected === null) root.scrollTop = field.offsetTop + first.offsetTop - root.clientHeight / 2;
}

function labelOf(map: ZoneMap, n: MapNode): string {
  return n.kind === 'boss' ? BOSSES[map.boss].name : NODE_NAME[n.kind];
}

// 고른 칸의 자세한 내용: 변이 효과, 그 아래에 보상, 갈 수 있으면 "가기" 버튼.
function detailOf(map: ZoneMap, n: MapNode, open: boolean, h: MapHandlers): HTMLElement {
  const box = el('div', 'map-detail');
  const fight = n.kind === 'fight' || n.kind === 'elite' || n.kind === 'boss';
  const title = el('div', 'map-detail-head');
  title.append(el('strong', '', `${NODE_ICON[n.kind]} ${labelOf(map, n)}`));
  if (fight) title.append(el('span', 'map-level', `난이도 ${nodeLevel(map.zone, n.row)}`));
  box.append(title);
  const list = el('ul', 'map-detail-list');
  if (fight && n.mutations.length === 0) list.append(el('li', 'muted', n.kind === 'boss' ? '구역 보스' : '변이 없음 · 보상 없음'));
  for (const m of n.mutations) {
    const li = el('li', 'mut');
    li.append(el('span', 'mut-icon', MUTATIONS[m].icon), el('b', '', MUTATIONS[m].name), document.createTextNode(` ${MUTATIONS[m].desc}`));
    list.append(li);
  }
  if (n.reward) {
    const li = el('li', 'reward');
    li.append(el('span', 'mut-icon', REWARD_ICON[n.reward.kind]), el('b', '', '보상'), document.createTextNode(` ${rewardText(n.reward)}`));
    list.append(li);
  }
  if (n.kind === 'maint') list.append(el('li', 'muted', '골드로 파츠를 강화·변환하거나 판다.'));
  if (n.kind === 'rest') list.append(el('li', 'muted', `체력을 최대 체력의 ${Math.round(REST_HEAL * 100)}%만큼 회복한다.`));
  box.append(list);
  if (open) {
    const go = el('button', 'tool go', fight ? '전투 시작' : '가기');
    go.addEventListener('click', () => h.go(n.id));
    box.append(go);
  } else {
    box.append(el('p', 'muted', '지금은 갈 수 없는 칸'));
  }
  return box;
}

function el(tag: string, cls: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
