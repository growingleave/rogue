// 구역 + 갈림길 지도(사용자 결정: A안). 구조는 사용자 결정, 수치·칸 비율은 모두 임시값.
// 한 판은 ZONES개 구역을 지나간다. 구역마다 ZONE_ROWS줄의 갈림길과 마지막 보스 칸이 있다.
import type { BossKind } from './bosses';
import { rollMutations, type MutationId } from './mutations';
import { rollReward, type Reward } from './rewards';

// 상점은 전투가 끝날 때마다 열리므로 지도 칸이 아니다. 예전 상점 칸은 정비 칸(파츠 강화)이 되었다(사용자 결정).
export type NodeKind = 'fight' | 'elite' | 'maint' | 'rest' | 'boss';

export interface MapNode {
  id: number;
  // 0부터. 보스 칸은 ZONE_ROWS.
  row: number;
  // 0 ~ LANES-1
  col: number;
  kind: NodeKind;
  // 다음 줄에서 갈 수 있는 칸 id.
  next: number[];
  // 전투 칸의 변이와 보상(변이가 없으면 보상도 없다). 다른 칸은 빈 목록과 null.
  mutations: MutationId[];
  reward: Reward | null;
}

export interface ZoneMap {
  zone: number;
  boss: BossKind;
  nodes: MapNode[];
}

// 구역마다 5줄 × 줄마다 2~3칸 + 보스(임시). 7줄 × 3~4칸으로 늘렸다가 재화가 충분해져 되돌렸다(사용자 결정).
// 사용자 요청으로 3 → 4구역(심해 포식자·창날 군주를 3구역 보스로, 분열 모체를 4구역 보스로).
export const ZONES = 4;
export const ZONE_ROWS = 5;
export const LANES = 3;

export const NODE_NAME: Record<NodeKind, string> = { fight: '전투', elite: '정예', maint: '정비', rest: '휴식', boss: '보스' };
export const NODE_ICON: Record<NodeKind, string> = { fight: '⚔', elite: '✦', maint: '⚙', rest: '♥', boss: '♛' };

// 구역마다 나올 수 있는 보스(임시). 2구역은 둘 중 하나.
export const ZONE_BOSSES: BossKind[][] = [['core'], ['crusher', 'fortress'], ['diver', 'lancer'], ['mother']];

// 칸의 난이도 = 예전 웨이브 번호(적 체력·피해·수 계산에 그대로 쓴다).
// 줄 수와 상관없이 구역의 난이도 폭은 그대로: 1구역 1~6(보스 6), 2구역 8~13, 3구역 15~20, 4구역 22~27(보스 27, 임시: 같은 폭으로 이어 붙임).
export const nodeLevel = (zone: number, row: number) => zone * 7 + 1 + Math.round((row * 5) / ZONE_ROWS);

// 정예(임시): 적 체력 ×1.3, 적 수 ×1.4, 통과 골드 ×3.
// 지금은 지도에 나오지 않는다(사용자 결정: 데이터만 남기고 나중에 추가). 전투 칸 변이가 그 역할을 대신한다.
// 정예 골드 배율: 수입 줄이기로 3 → 2(사용자 요청, 임시).
export const ELITE = { hp: 1.3, budget: 1.4, gold: 2 };
// 휴식(임시): 최대 체력의 40% 회복. 구역을 넘어가면 체력을 모두 회복한다.
export const REST_HEAL = 0.4;

// 가운데 줄의 칸 종류 비율(임시). 첫 줄과 둘째 줄은 모두 전투.
const MIDDLE: [NodeKind, number][] = [
  ['fight', 0.7],
  ['maint', 0.15],
  ['rest', 0.15],
];
// 정비 칸이 반드시 하나 있는 줄.
export const MAINT_ROW = 2;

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
// 3열 중 빠지는 열이 많아야 하나라, 어느 칸이든 다음 줄에 이어질 칸이 있고 들어오는 칸도 있다.
// MAINT_ROW 줄에는 정비가, 보스 바로 앞 줄에는 휴식이 적어도 하나 있다.
export function makeZone(zone: number, rng: () => number = Math.random): ZoneMap {
  const nodes: MapNode[] = [];
  const rows: MapNode[][] = [];
  for (let row = 0; row < ZONE_ROWS; row++) {
    const cols = Array.from({ length: LANES }, (_, i) => i);
    if (rng() < 0.5) cols.splice(Math.floor(rng() * LANES), 1);
    const line = cols.map((col): MapNode => {
      const kind: NodeKind = row <= 1 ? 'fight' : pickKind(rng, MIDDLE);
      return { id: nodes.length + cols.indexOf(col), row, col, kind, next: [], mutations: [], reward: null };
    });
    if (row === MAINT_ROW && !line.some((n) => n.kind === 'maint')) line[Math.floor(rng() * line.length)].kind = 'maint';
    if (row === ZONE_ROWS - 1 && !line.some((n) => n.kind === 'rest')) line[Math.floor(rng() * line.length)].kind = 'rest';
    // 전투 칸 변이와 보상. 맨 처음 전투(1구역 첫 줄)는 변이 없이 시작한다(임시).
    for (const n of line) {
      if (n.kind !== 'fight' || (zone === 0 && row === 0)) continue;
      n.mutations = rollMutations(rng);
      n.reward = rollReward(nodeLevel(zone, row), n.mutations.length, rng);
    }
    nodes.push(...line);
    rows.push(line);
  }
  const pool = ZONE_BOSSES[Math.min(zone, ZONE_BOSSES.length - 1)];
  const boss = pool[Math.floor(rng() * pool.length)];
  const bossNode: MapNode = { id: nodes.length, row: ZONE_ROWS, col: (LANES - 1) / 2, kind: 'boss', next: [], mutations: [], reward: { kind: 'enchant', amount: 0 } };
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
