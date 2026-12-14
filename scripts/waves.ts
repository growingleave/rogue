// 적 체력 곡선 점검: 웨이브마다 필요한 DPS와, 그때까지 모은 골드로 살 수 있는 기준 빌드의 DPS를 비교한다.
// 실행: npm run waves
import type { Board } from '../src/board';
import { partPrice, cellPrice, START_GOLD } from '../src/shop';
import { BOSSES, isBossKind } from '../src/bosses';
import { ENEMIES, LAST_WAVE, clearBonus, hpScale, isBossWave, planWave, waveDuration } from '../src/waves';
import { at, dps } from './bench';

// 기준 빌드: 골드를 차례로 써서 만들 수 있는 배치. cost는 시작 파츠(타이머+속사)를 뺀 누적 가격.
type Build = { name: string; parts: [number, number, string][]; wires: [number, number, [number, number][]][]; board: number };
const BUILDS: Build[] = [
  { name: '시작: 타이머+속사', board: 0, parts: [[1, 0, 'in-timer'], [1, 1, 'rapid']], wires: [[1, 0, [[1, 1]]]] },
  {
    name: '+폭발',
    board: 0,
    parts: [[1, 0, 'in-timer'], [1, 1, 'rapid'], [1, 2, 'explode']],
    wires: [[1, 0, [[1, 1], [1, 2]]]],
  },
  {
    name: '+3x4, 관통, 공격력',
    board: 1,
    parts: [[1, 0, 'in-timer'], [1, 1, 'rapid'], [1, 2, 'explode'], [1, 3, 'pierce'], [2, 3, 'power']],
    wires: [[1, 0, [[1, 1], [1, 2], [1, 3], [2, 3]]]],
  },
  {
    name: '+4x4, 정지 레이저 화상, 강화',
    board: 2,
    parts: [
      [1, 0, 'in-timer'], [1, 1, 'rapid'], [1, 2, 'explode'], [1, 3, 'pierce'], [2, 3, 'power'],
      [3, 0, 'in-still'], [3, 1, 'laser'], [3, 2, 'burn'], [2, 1, 'boost'],
    ],
    wires: [[1, 0, [[1, 1], [1, 2], [1, 3], [2, 3]]], [3, 0, [[3, 1], [3, 2]]]],
  },
  {
    name: '+4x5, 이동 산탄 폭발, 가속, 강화',
    board: 3,
    parts: [
      [1, 0, 'in-timer'], [1, 1, 'rapid'], [1, 2, 'explode'], [1, 3, 'pierce'], [2, 3, 'power'],
      [3, 0, 'in-still'], [3, 1, 'laser'], [3, 2, 'burn'], [2, 1, 'boost'],
      [0, 0, 'in-move'], [0, 1, 'shotgun'], [0, 2, 'explode'], [2, 0, 'accel'], [0, 3, 'boost'],
    ],
    wires: [[1, 0, [[1, 1], [1, 2], [1, 3], [2, 3]]], [3, 0, [[3, 1], [3, 2]]], [0, 0, [[0, 1], [0, 2]]]],
  },
  {
    name: '+5x5, 강화형으로 교체, 증폭기',
    board: 4,
    parts: [
      [1, 0, 'in-timer+'], [1, 1, 'rapid+'], [1, 2, 'explode+'], [1, 3, 'pierce+'], [2, 3, 'power+'],
      [3, 0, 'in-still+'], [3, 1, 'laser+'], [3, 2, 'burn+'], [2, 1, 'boost+'],
      [0, 0, 'in-move'], [0, 1, 'shotgun+'], [0, 2, 'explode+'], [2, 0, 'accel+'], [0, 3, 'boost'],
      [2, 2, 'scale-up'], [2, 4, 'boost-wide'],
    ],
    wires: [[1, 0, [[1, 1], [1, 2], [1, 3], [2, 3]]], [3, 0, [[3, 1], [3, 2]]], [0, 0, [[0, 1], [0, 2]]]],
  },
  {
    name: '+모두 강화형, 증폭기·강화 추가',
    board: 4,
    parts: [
      [1, 0, 'in-timer+'], [1, 1, 'rapid+'], [1, 2, 'explode+'], [1, 3, 'pierce+'], [2, 3, 'power+'],
      [3, 0, 'in-still+'], [3, 1, 'laser+'], [3, 2, 'burn+'], [2, 1, 'boost+'],
      [0, 0, 'in-move+'], [0, 1, 'shotgun+'], [0, 2, 'explode+'], [2, 0, 'accel+'], [0, 3, 'boost+'],
      // 증폭기는 오른쪽 1칸만 맡는다: (2,2) 증폭기 → (2,3) 공격력+.
      [2, 2, 'scale-up'], [2, 4, 'boost-wide+'], [4, 2, 'boost+'], [3, 3, 'power+'],
    ],
    wires: [[1, 0, [[1, 1], [1, 2], [1, 3], [2, 3]]], [3, 0, [[3, 1], [3, 2], [3, 3]]], [0, 0, [[0, 1], [0, 2]]]],
  },
];

function costOf(b: Build): number {
  const parts = b.parts.reduce((s, [, , id]) => s + partPrice(id), 0) - partPrice('in-timer') - partPrice('rapid');
  // 예전 판 확장 단계(3x4·4x4·4x5·5x5)만큼 칸을 산 값: 3·7·11·16칸.
  const cells = [0, 3, 7, 11, 16][b.board];
  const board = Array.from({ length: cells }, (_, i) => cellPrice(i)).reduce((s, x) => s + x, 0);
  return parts + board;
}

function setup(b: Build) {
  return (board: Board) => {
    for (const [r, c, id] of b.parts) board.set(r, c, id);
    for (const [r, c, path] of b.wires) board.setWire(at(r, c), path.map(([pr, pc]) => at(pr, pc)));
  };
}

const builds = BUILDS.map((b) => ({ name: b.name, cost: costOf(b), dps: dps(setup(b)) }));
console.log('기준 빌드 (측정 DPS / 누적 가격)');
for (const b of builds) console.log(`  ${b.name.padEnd(28)} DPS ${b.dps.toFixed(0).padStart(4)}  가격 ${b.cost}`);

// 골드로 살 수 있는 가장 좋은 기준 빌드의 DPS. 빌드 사이는 가격 비율로 이어 붙인다.
function dpsAt(gold: number): number {
  let prev = builds[0];
  for (const b of builds.slice(1)) {
    if (gold < b.cost) return prev.dps + ((b.dps - prev.dps) * (gold - prev.cost)) / (b.cost - prev.cost);
    prev = b;
  }
  return prev.dps;
}

let seed = 11;
const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

console.log('\n웨이브  적 체력 합  필요 DPS  모은 골드  기준 빌드 DPS  비율');
let gold = START_GOLD;
for (let n = 1; n <= LAST_WAVE; n++) {
  let hp = 0;
  let income = 0;
  const runs = 20;
  for (let k = 0; k < runs; k++) {
    for (const s of planWave(n, rng)) {
      // 보스는 따로 본다(보스 체력 × 배율). 보스가 부르는 적과 분신은 뺐다.
      if (isBossKind(s.kind)) {
        hp += (BOSSES[s.kind].hp * hpScale(n)) / runs;
        income += BOSSES[s.kind].gold / runs;
        continue;
      }
      const def = ENEMIES[s.kind];
      const group = def.group ?? 1;
      hp += (def.hp * hpScale(n) * group) / runs;
      income += (def.gold * group) / runs;
      if (s.kind === 'splitter') hp += (3 * ENEMIES.mini.hp * hpScale(n)) / runs;
    }
  }
  // 보스 웨이브는 보스가 쓰러질 때까지라 시간을 40초로 본다. 보스가 부르는 졸개는 뺐다.
  const time = isBossWave(n) ? 40 : waveDuration(n);
  const need = hp / time;
  const have = dpsAt(gold);
  console.log(
    `${String(n).padStart(4)}  ${hp.toFixed(0).padStart(9)}  ${need.toFixed(0).padStart(8)}  ${gold.toFixed(0).padStart(8)}  ${have.toFixed(0).padStart(12)}  ${(need / have).toFixed(2)}`,
  );
  gold += income + clearBonus(n);
}
