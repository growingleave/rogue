// 구역 + 갈림길 지도(사용자 결정: A안). 구조는 사용자 결정, 수치·칸 비율은 모두 임시값.
// 한 판은 ZONES개 구역을 지나간다. 구역마다 ZONE_ROWS줄의 갈림길과 마지막 보스 칸이 있다.
import type { BossKind } from './bosses';

export type NodeKind = 'fight' | 'elite' | 'shop' | 'rest' | 'boss';

export interface MapNode {
  id: number;
  // 0부터. 보스 칸은 ZONE_ROWS.
  row: number;
  // 0 ~ LANES-1
  col: number;
  kind: NodeKind;
  // 다음 줄에서 갈 수 있는 칸 id.
  next: number[];
}

export interface ZoneMap {
  zone: number;
  boss: BossKind;
  nodes: MapNode[];
}

export const ZONES = 3;
export const ZONE_ROWS = 5;
export const LANES = 3;

export const NODE_NAME: Record<NodeKind, string> = { fight: '전투', elite: '정예', shop: '상점', rest: '휴식', boss: '보스' };
export const NODE_ICON: Record<NodeKind, string> = { fight: '⚔', elite: '✦', shop: '$', rest: '♥', boss: '♛' };

// 구역마다 나올 수 있는 보스(임시). 2구역은 둘 중 하나.
export const ZONE_BOSSES: BossKind[][] = [['core'], ['crusher', 'fortress'], ['mother']];

// 칸의 난이도 = 예전 웨이브 번호(적 체력·피해·수 계산에 그대로 쓴다).
// 1구역 1~6(보스 6), 2구역 8~13, 3구역 15~20(보스 20). 구역이 바뀌면 한 단계 건너뛴다.
export const nodeLevel = (zone: number, row: number) => zone * 7 + row + 1;

// 정예(임시): 적 체력 ×1.3, 적 수 ×1.4, 통과 골드 ×3.
export const ELITE = { hp: 1.3, budget: 1.4, gold: 3 };
// 휴식(임시): 최대 체력의 40% 회복. 구역을 넘어가면 체력을 모두 회복한다.
export const REST_HEAL = 0.4;

// 2~4줄(가운데)의 칸 종류 비율(임시). 첫 줄은 모두 전투.
const MIDDLE: [NodeKind, number][] = [
  ['fight', 0.5],
  ['elite', 0.2],
  ['shop', 0.15],
  ['rest', 0.15],
];

function pickKind(rng: () => number, table: [NodeKind, number][]): NodeKind {
  const total = table.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [k, w] of table) {
    r -= w;
    if (r <= 0) return k;
  }
  return table[0][0];
}

// 구역 지도 만들기. 줄마다 2~3칸, 칸은 다음 줄의 옆 칸(열 차이 1 이하)으로 이어진다.
// 한 줄에 2칸 이상이면 3열 안에서 다음 줄의 모든 칸에 닿을 수 있어, 막힌 칸이 생기지 않는다.
// 3번째 줄에는 상점이, 보스 바로 앞 줄에는 휴식이 적어도 하나 있다.
export function makeZone(zone: number, rng: () => number = Math.random): ZoneMap {
  const nodes: MapNode[] = [];
  const rows: MapNode[][] = [];
  for (let row = 0; row < ZONE_ROWS; row++) {
    const cols = [0, 1, 2];
    if (rng() < 0.5) cols.splice(Math.floor(rng() * LANES), 1);
    const line = cols.map((col): MapNode => {
      const kind: NodeKind = row === 0 ? 'fight' : pickKind(rng, row === 1 ? MIDDLE.filter(([k]) => k !== 'rest') : MIDDLE);
      return { id: nodes.length + cols.indexOf(col), row, col, kind, next: [] };
    });
    if (row === 2 && !line.some((n) => n.kind === 'shop')) line[Math.floor(rng() * line.length)].kind = 'shop';
    if (row === ZONE_ROWS - 1 && !line.some((n) => n.kind === 'rest')) line[Math.floor(rng() * line.length)].kind = 'rest';
    nodes.push(...line);
    rows.push(line);
  }
  const pool = ZONE_BOSSES[Math.min(zone, ZONE_BOSSES.length - 1)];
  const boss = pool[Math.floor(rng() * pool.length)];
  const bossNode: MapNode = { id: nodes.length, row: ZONE_ROWS, col: 1, kind: 'boss', next: [] };
  nodes.push(bossNode);
  for (let row = 0; row < ZONE_ROWS; row++) {
    for (const n of rows[row]) {
      n.next = row === ZONE_ROWS - 1 ? [bossNode.id] : rows[row + 1].filter((m) => Math.abs(m.col - n.col) <= 1).map((m) => m.id);
    }
  }
  return { zone, boss, nodes };
}

// 지금 고를 수 있는 칸: 아직 아무 칸도 안 골랐으면 첫 줄, 아니면 지금 칸에서 이어진 칸.
export function choices(map: ZoneMap, current: number | null): MapNode[] {
  if (current === null) return map.nodes.filter((n) => n.row === 0);
  return map.nodes[current].next.map((id) => map.nodes[id]);
}
