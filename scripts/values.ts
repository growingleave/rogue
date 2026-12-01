// 파츠 가치 측정: 실제 전투 코드를 화면 없이 돌려, 파츠 하나가 DPS를 얼마나 올리는지 잰다.
// 실행: npm run values  →  src/values.ts를 다시 만든다. 상점 가격은 이 값에서 나온다(src/shop.ts).
import { writeFileSync } from 'node:fs';
import { ALL_PARTS, type PartDef } from '../src/parts';
import { FOE_COUNT, SECONDS, dps, supplier, timerWith } from './bench';

const base = dps(timerWith());
const rows: { id: string; value: number; note: string }[] = [];

function valueOf(p: PartDef): { value: number; note: string } {
  if (p.kind === 'input') {
    if (p.trigger === 'hits' || p.trigger === 'damage') {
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
    return { value: dps((b) => b.set(1, 0, p.id)) / base, note: '' };
  }
  if (p.coefScale !== undefined) {
    // 계수 배율 파츠: 효과 파츠 하나에 걸었을 때 가장 좋은 경우.
    let best = -Infinity;
    let bestName = '';
    for (const id of ['sniper', 'shotgun', 'rapid', 'overdrive', 'explode', 'burn', 'power']) {
      const ref = dps(timerWith(id));
      const withIt = dps((b) => {
        timerWith(id)(b);
        b.set(p.range === 'x' ? 0 : 2, p.range === 'x' ? 2 : 1, p.id);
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
// 기준: 타이머 하나 DPS ${base.toFixed(1)}. 체력 25~120짜리 적 ${FOE_COUNT}마리가 계속 걸어오는 곳에서 ${SECONDS}초.
export const BASE_DPS = ${base.toFixed(2)};

export const PART_VALUE: Record<string, number> = {
${body}
};
`,
);
console.log(`\n기준 DPS ${base.toFixed(1)} → src/values.ts`);
