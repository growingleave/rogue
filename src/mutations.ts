// 전투 칸 변이(사용자 결정: 전투 칸마다 변이가 0개 이상 붙고, 누르면 효과를 본다). 종류와 수치는 모두 임시값.
export type MutationId = 'fog' | 'overload' | 'tough' | 'fierce' | 'horde' | 'swift' | 'regen' | 'shield' | 'narrow';

export interface MutationDef {
  id: MutationId;
  name: string;
  // 지도 칸에 붙는 표식.
  icon: string;
  desc: string;
}

export const MUTATIONS: Record<MutationId, MutationDef> = {
  fog: { id: 'fog', name: '안개', icon: '☁', desc: '내 공격 사거리 ×0.7' },
  overload: { id: 'overload', name: '과부하 지대', icon: 'ϟ', desc: '모든 와이어 부하 +1' },
  tough: { id: 'tough', name: '단단한 적', icon: '⛨', desc: '적 체력 ×1.3' },
  fierce: { id: 'fierce', name: '사나운 적', icon: '▲', desc: '받는 피해 ×1.3' },
  horde: { id: 'horde', name: '대군', icon: '≡', desc: '적 수 ×1.4' },
  swift: { id: 'swift', name: '빠른 적', icon: '»', desc: '적 이동 속도 ×1.2' },
  regen: { id: 'regen', name: '재생', icon: '✚', desc: '적이 초당 최대 체력의 3%를 회복' },
  shield: { id: 'shield', name: '보호막', icon: '◈', desc: '적마다 처음 맞는 공격 하나를 막음' },
  narrow: { id: 'narrow', name: '좁은 전장', icon: '▭', desc: '맵 크기 ×0.6' },
};

export const MUTATION_IDS = Object.keys(MUTATIONS) as MutationId[];

// 변이가 전투에 주는 배수. 같은 변이는 한 칸에 하나만 붙는다.
export interface FieldMods {
  // 내 공격 사거리 배수.
  range: number;
  // 모든 와이어 부하에 더하는 개수.
  load: number;
  // 적 체력 배수.
  hp: number;
  // 플레이어가 받는 피해 배수.
  hurt: number;
  // 적 수(웨이브 예산) 배수.
  budget: number;
  // 적 이동 속도 배수.
  speed: number;
  // 적이 초당 회복하는 최대 체력 비율.
  regen: number;
  // 적마다 막는 공격 수.
  shield: number;
  // 맵 크기 배수.
  world: number;
}

export const NO_MODS: FieldMods = { range: 1, load: 0, hp: 1, hurt: 1, budget: 1, speed: 1, regen: 0, shield: 0, world: 1 };

export function fieldMods(ids: MutationId[]): FieldMods {
  const m = { ...NO_MODS };
  for (const id of ids) {
    if (id === 'fog') m.range *= 0.7;
    if (id === 'overload') m.load += 1;
    if (id === 'tough') m.hp *= 1.3;
    if (id === 'fierce') m.hurt *= 1.3;
    if (id === 'horde') m.budget *= 1.4;
    if (id === 'swift') m.speed *= 1.2;
    if (id === 'regen') m.regen += 0.03;
    if (id === 'shield') m.shield += 1;
    if (id === 'narrow') m.world *= 0.6;
  }
  return m;
}

// 한 칸에 붙는 변이 수의 확률(임시): 0개 35%, 1개 35%, 2개 20%, 3개 10%.
const COUNT_ODDS = [0.35, 0.35, 0.2, 0.1];

export function rollMutations(rng: () => number): MutationId[] {
  let r = rng();
  let n = 0;
  while (n < COUNT_ODDS.length - 1 && r >= COUNT_ODDS[n]) {
    r -= COUNT_ODDS[n];
    n++;
  }
  const pool = [...MUTATION_IDS];
  const out: MutationId[] = [];
  for (let i = 0; i < n; i++) out.push(...pool.splice(Math.floor(rng() * pool.length), 1));
  return out;
}
