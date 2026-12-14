// 파츠 가치 측정: 실제 전투 코드를 화면 없이 돌려, 파츠 하나가 DPS를 얼마나 올리는지 잰다.
// 실행: npm run values  →  src/values.ts를 다시 만든다. 상점 가격은 이 값에서 나온다(src/shop.ts).
import { writeFileSync } from 'node:fs';
import { ALL_PARTS, type PartDef } from '../src/parts';
import type { Board } from '../src/board';
import { FOE_COUNT, SECONDS, at, dps as dpsIn, setBenchMode, supplier, timerWith, type Setup } from './bench';

// 군중(적 14마리)과 단일 대상(죽지 않는 큰 적 하나)의 평균. 군중만 재면 여러 마리를 때리는 파츠(형태·폭발 등)가
// 크게 부풀어 나와서 단일 대상도 함께 잰다(사용자 지적).
function dps(setup: Setup, moving?: boolean): number {
  let sum = 0;
  for (const m of ['crowd', 'single'] as const) {
    setBenchMode(m);
    sum += dpsIn(setup, moving);
  }
  setBenchMode('crowd');
  return sum / 2;
}

const base = dps(timerWith());
const rows: { id: string; value: number; note: string }[] = [];

// DPS로 잴 수 없는 파츠(방어·편의)는 가정한 값을 쓴다. 강화형 ×1.5, 저하형 ×0.7.
const ASSUMED: Record<string, { value: number; note: string }> = {
  freeze: { value: 0.35, note: '가정: 적을 늦추는 방어 가치' },
  knock: { value: 0.25, note: '가정: 적을 밀어내는 방어 가치' },
  leech: { value: 0.35, note: '가정: 회복 가치' },
  extend: { value: 0.4, note: '가정: 와이어 2칸 ≈ 효과 파츠 하나 더' },
};
// 피격·스침 입력: 초당 일어나는 횟수를 가정해 기본 피해로 계산한다.
const ASSUMED_RATE: Record<string, number> = { hurt: 0.3, graze: 0.3 };

function valueOf(p: PartDef): { value: number; note: string } {
  const assumed = ASSUMED[p.base ?? p.id];
  if (assumed) {
    const k = p.grade === 2 ? 1.4 : p.grade === 1 ? 1.2 : p.grade === -1 ? 0.7 : 1;
    return { value: assumed.value * k, note: assumed.note };
  }
  if (p.kind === 'input' && p.trigger && ASSUMED_RATE[p.trigger] !== undefined) {
    const rate = ASSUMED_RATE[p.trigger];
    return { value: ((p.damage ?? 0) * rate) / 10, note: `가정: 초당 ${rate}번 일어남` };
  }
  if (p.catalyst) {
    const target = p.catalyst.keys.includes('explodeRadius') ? 'explode' : 'burn';
    const ref = dps(timerWith(target));
    const withIt = dps((b) => {
      timerWith(target)(b);
      b.set(0, 1, p.id);
    });
    return { value: withIt / ref - 1, note: `${target === 'explode' ? '폭발' : '화상'} 옆에 두었을 때` };
  }
  if (p.kind === 'input') {
    if (p.trigger === 'hits' || p.trigger === 'damage' || p.trigger === 'kill') {
      const supply = dps(supplier);
      const both = dps((b) => {
        supplier(b);
        b.set(1, 0, p.id);
      });
      return { value: (both - supply) / base, note: '다른 와이어(타이머+속사)와 함께' };
    }
    if (p.trigger === 'still') {
      return { value: dps((b) => b.set(1, 0, p.id), false) / dps(timerWith(), false), note: '멈춰 서서' };
    }
    if (p.trigger === 'move') {
      return { value: dps((b) => b.set(1, 0, p.id), true) / dps(timerWith(), true), note: '계속 움직이며' };
    }
    return { value: dps((b) => b.set(1, 0, p.id)) / base, note: '' };
  }
  if (p.coefScale !== undefined) {
    // 계수 배율 파츠: 효과 파츠 하나에 걸었을 때 가장 좋은 경우.
    let best = -Infinity;
    let bestName = '';
    for (const id of ['sniper', 'shotgun', 'rapid', 'overdrive', 'explode', 'burn', 'power']) {
      // 증폭기·반전기는 오른쪽 1칸만 맡는다: 타이머(0,1) → 효과(1,1), 배율 파츠는 효과의 왼쪽(1,0).
      const wired = (b: Board) => {
        b.set(0, 1, 'in-timer');
        b.set(1, 1, id);
        b.setWire(at(0, 1), [at(1, 1)]);
      };
      const ref = dps(wired);
      const withIt = dps((b) => {
        wired(b);
        b.set(1, 0, p.id);
      });
      if (withIt / ref - 1 > best) {
        best = withIt / ref - 1;
        bestName = id;
      }
    }
    return { value: best, note: `가장 좋은 경우: ${bestName}에 걸었을 때` };
  }
  if (p.kind === 'boost') {
    return { value: dps((b) => {
      timerWith()(b);
      b.set(0, 0, p.id);
    }) / base - 1, note: '타이머 옆' };
  }
  return { value: dps(timerWith(p.id)) / base - 1, note: '' };
}

for (const p of ALL_PARTS) {
  const { value, note } = valueOf(p);
  rows.push({ id: p.id, value: Math.round(value * 1000) / 1000, note });
  console.log(`${p.name.padEnd(8)} ${(value >= 0 ? '+' : '') + (value * 100).toFixed(0)}%${note ? `  (${note})` : ''}`);
}

const body = rows.map((r) => `  '${r.id}': ${r.value},${r.note ? ` // ${r.note}` : ''}`).join('\n');
writeFileSync(
  new URL('../src/values.ts', import.meta.url),
  `// scripts/values.ts가 만든 파일. 직접 고치지 말고 npm run values로 다시 만든다.
// 효과·독립 파츠: 타이머 와이어에 붙였을 때 DPS 증가율(0.5 = +50%).
// 입력 파츠: 혼자 쓸 때의 DPS를 타이머 하나의 DPS로 나눈 값.
// 기준: 타이머 하나 DPS ${base.toFixed(1)}. 체력 25~120짜리 적 ${FOE_COUNT}마리가 계속 걸어오는 곳과 죽지 않는 큰 적 하나가 쫓아오는 곳의 평균, 각 ${SECONDS}초,\n// 계속 움직일 때와 멈춰 설 때의 평균(이동·정지 입력은 그 상황에서만).
export const BASE_DPS = ${base.toFixed(2)};

export const PART_VALUE: Record<string, number> = {
${body}
};
`,
);
console.log(`\n기준 DPS ${base.toFixed(1)} → src/values.ts`);
