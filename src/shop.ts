// 상점과 한 판의 상태(골드, 보유 파츠, 판 확장). 모든 수치는 임시값.
import type { Board } from './board';
import { PARTS, PART_BY_ID, baseId, gradable, inShop, type Grade } from './parts';
import { PART_VALUE } from './values';

// 가격은 피해 측정값(src/values.ts)에서 나온다.
// 효과·독립 파츠: 4 + 8 × DPS 증가율. 예: +30% → 6골드, +140% → 15골드.
// 입력 파츠: 6 + 8 × (혼자 쓸 때 DPS / 타이머 DPS). 새 와이어를 하나 더 만드는 값이다.
// 계수 배율 파츠: 범위 안 여러 파츠에 걸리므로 가장 좋은 경우의 증가율을 2배로 본다.
// 아직 가치를 재지 않은 파츠의 임시 가격(측정은 사용자가 말할 때만). 강화형 ×1.2, 저하형 ×0.75.
export const PRICE_OVERRIDE: Record<string, number> = { flame: 14, arc: 10 };

export function partPrice(id: string): number {
  const p = PART_BY_ID.get(id);
  if (!p) return 0;
  // 2단 강화형(++)은 상점에 나오지 않고 강화로만 얻는다. 되팔 때 쓰는 가격(임시): 강화형 가격 ×1.2.
  if (p.grade === 2 && PART_VALUE[id] === undefined) return Math.round(partPrice(`${baseId(p)}+`) * 1.2);
  const fixed = PRICE_OVERRIDE[baseId(p)];
  if (fixed !== undefined && PART_VALUE[id] === undefined) return Math.round(fixed * (p.grade === 1 ? 1.2 : p.grade === -1 ? 0.75 : 1));
  const v = PART_VALUE[id] ?? 0;
  let price: number;
  if (p.kind === 'input') price = 6 + 8 * v;
  else if (p.coefScale !== undefined) price = 4 + 8 * v * 2;
  else price = 4 + 8 * v;
  return Math.max(2, Math.round(price));
}

// 상점에서 판 파츠를 되팔면 받는 골드: 가격의 절반.
export const sellPrice = (id: string) => Math.floor(partPrice(id) / 2);

// 판 확장 순서와 가격. 3x3에서 시작해 5x5까지.
export const BOARD_STEPS: { rows: number; cols: number; price: number }[] = [
  { rows: 3, cols: 3, price: 0 },
  { rows: 3, cols: 4, price: 15 },
  { rows: 4, cols: 4, price: 25 },
  { rows: 4, cols: 5, price: 40 },
  { rows: 5, cols: 5, price: 60 },
];

// 상점 레벨: 골드로 올리면 상점에 나오는 파츠 수가 늘어난다(임시: 레벨마다 1장, 최대 8장).
export const SHOP_LEVELS: { offers: number; price: number }[] = [
  { offers: 4, price: 0 },
  { offers: 5, price: 12 },
  { offers: 6, price: 22 },
  { offers: 7, price: 35 },
  { offers: 8, price: 50 },
];

export const rerollPrice = (rerolls: number) => 2 + rerolls;

// 등급 확률: 웨이브가 지날수록 강화형이 늘고 저하형이 준다.
// 상점에서 파츠를 강화할 수 있게 되어 강화형 확률을 줄였다(사용자 요청, 임시: 2% → 최대 15%).
export function gradeOdds(wave: number): { up: number; down: number } {
  return { up: Math.min(0.15, 0.02 + 0.006 * wave), down: Math.max(0.1, 0.3 - 0.01 * wave) };
}

// 파츠 강화(정비 칸): 한 등급 위로(저하형 → 보통 → + → ++). 최대 2번 강화해 ++까지(사용자 결정).
// ++이거나 등급이 없는 파츠는 null.
export function upgradeOf(id: string): string | null {
  const p = PART_BY_ID.get(id);
  if (!p || !gradable(p) || p.grade === 2) return null;
  if (p.grade === -1) return baseId(p);
  return p.grade === 1 ? `${baseId(p)}++` : `${p.id}+`;
}

// 강화 가격(임시): 원래 파츠 가격의 절반, 최소 3골드. + → ++는 ×1.5.
export const upgradePrice = (id: string) => {
  const p = PART_BY_ID.get(id);
  if (!p) return 0;
  const base = Math.max(3, Math.round(partPrice(baseId(p)) / 2));
  return p.grade === 1 ? Math.round(base * 1.5) : base;
};

// 상점 수리(임시): 최대 체력의 10% 회복. 6골드에서 시작해 같은 상점에서 살 때마다 3골드씩 오른다.
// 휴식 칸(40% 무료)보다 효율이 나쁘게 잡았다(사용자 요청).
export const REPAIR = { heal: 0.1, price: 6, step: 3 };
export const repairPrice = (bought: number) => REPAIR.price + REPAIR.step * bought;

export interface Offer {
  id: string;
  price: number;
  sold: boolean;
}

export function rollOffer(wave: number, rng: () => number): Offer {
  const pool = PARTS.filter(inShop);
  const weights = pool.map((p) => (p.coefScale !== undefined ? 0.5 : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  let pick = rng() * total;
  let part = pool[0];
  for (let i = 0; i < pool.length; i++) {
    pick -= weights[i];
    if (pick <= 0) {
      part = pool[i];
      break;
    }
  }
  let id = part.id;
  if (gradable(part)) {
    const { up, down } = gradeOdds(wave);
    const g = rng();
    const grade: Grade | 0 = g < up ? 1 : g < up + down ? -1 : 0;
    if (grade !== 0) id = `${part.id}${grade === 1 ? '+' : '-'}`;
  }
  return { id, price: partPrice(id), sold: false };
}

export const START_GOLD = 10;

// 한 판의 상태. 판(Board)에 놓인 파츠는 판이 들고, 놓지 않은 파츠는 inventory가 든다.
export class Run {
  gold = START_GOLD;
  wave = 0;
  step = 0;
  rerolls = 0;
  // 이번 상점에서 수리를 산 횟수.
  repairs = 0;
  // 상점 레벨(0부터). SHOP_LEVELS의 몇 번째 줄인지.
  shopLevel = 0;
  // 상점 고정: 켜 두면 다음 상점에서 팔리지 않은 파츠를 그대로 둔다(산 자리만 새로 채운다).
  locked = false;
  offers: Offer[] = [];
  inventory = new Map<string, number>();

  constructor(private rng: () => number = Math.random) {}

  offerCount(): number {
    return SHOP_LEVELS[this.shopLevel].offers;
  }

  // 웨이브 사이 상점 물건을 새로 채운다. 새로고침 가격은 상점마다 처음으로 돌아간다.
  // 고정 중이면 팔리지 않은 파츠는 그대로 두고 빈 자리만 채운다.
  openShop(): void {
    this.rerolls = 0;
    this.repairs = 0;
    const keep = this.locked ? this.offers.filter((o) => !o.sold) : [];
    this.offers = [...keep, ...this.roll(this.offerCount() - keep.length)];
  }

  private roll(n: number): Offer[] {
    return Array.from({ length: Math.max(0, n) }, () => rollOffer(this.wave + 1, this.rng));
  }

  buy(i: number): boolean {
    const o = this.offers[i];
    if (!o || o.sold || this.gold < o.price) return false;
    this.gold -= o.price;
    o.sold = true;
    this.put(o.id);
    return true;
  }

  reroll(): boolean {
    const price = rerollPrice(this.rerolls);
    if (this.gold < price) return false;
    this.gold -= price;
    this.rerolls++;
    this.offers = this.roll(this.offerCount());
    return true;
  }

  // 수리 값을 치른다. 체력 회복은 부르는 쪽이 한다.
  repair(): boolean {
    const price = repairPrice(this.repairs);
    if (this.gold < price) return false;
    this.gold -= price;
    this.repairs++;
    return true;
  }

  toggleLock(): void {
    this.locked = !this.locked;
  }

  nextShopLevel(): (typeof SHOP_LEVELS)[number] | null {
    return SHOP_LEVELS[this.shopLevel + 1] ?? null;
  }

  // 상점 레벨을 올리고, 늘어난 자리만큼 바로 새 파츠를 채운다.
  levelUpShop(): boolean {
    const next = this.nextShopLevel();
    if (!next || this.gold < next.price) return false;
    this.gold -= next.price;
    this.shopLevel++;
    this.offers.push(...this.roll(next.offers - this.offers.length));
    return true;
  }

  nextStep(): (typeof BOARD_STEPS)[number] | null {
    return BOARD_STEPS[this.step + 1] ?? null;
  }

  expand(board: Board): boolean {
    const next = this.nextStep();
    if (!next || this.gold < next.price) return false;
    this.gold -= next.price;
    this.step++;
    board.resize(next.rows, next.cols);
    return true;
  }

  // 파츠 강화: 보유 파츠(where = 'inv') 또는 판의 칸(where = 칸)에 놓인 파츠를 한 등급 올린다.
  // 판의 파츠는 와이어를 그대로 둔 채 바꾼다.
  upgrade(id: string, board: Board, where: 'inv' | { r: number; c: number }): boolean {
    const up = upgradeOf(id);
    const price = upgradePrice(id);
    if (!up || this.gold < price) return false;
    if (where === 'inv') {
      if (!this.take(id)) return false;
      this.put(up);
    } else {
      if (board.get(where.r, where.c)?.id !== id) return false;
      board.replace(where.r, where.c, up);
    }
    this.gold -= price;
    return true;
  }

  // 보유 파츠 하나를 판매한다.
  sell(id: string): boolean {
    if (!this.take(id)) return false;
    this.gold += sellPrice(id);
    return true;
  }

  count(id: string): number {
    return this.inventory.get(id) ?? 0;
  }

  put(id: string): void {
    this.inventory.set(id, this.count(id) + 1);
  }

  take(id: string): boolean {
    const n = this.count(id);
    if (n <= 0) return false;
    if (n === 1) this.inventory.delete(id);
    else this.inventory.set(id, n - 1);
    return true;
  }
}
