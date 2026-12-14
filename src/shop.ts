// 상점과 한 판의 상태(골드, 보유 파츠, 판 확장). 모든 수치는 임시값.
import { Board } from './board';
import { BOARD_SIZE } from './tuning';
import { ENCHANT_IDS, PARTS, PART_BY_ID, baseId, gradable, inShop, keepEnchant, splitEnchant, withEnchant, type EnchantId, type Grade } from './parts';
import { PART_VALUE } from './values';

// 가격은 피해 측정값(src/values.ts)에서 나온다.
// 효과·독립 파츠: 4 + 8 × DPS 증가율. 예: +30% → 6골드, +140% → 15골드.
// 입력 파츠: 6 + 8 × (혼자 쓸 때 DPS / 타이머 DPS). 새 와이어를 하나 더 만드는 값이다.
// 계수 배율 파츠: 범위 안 여러 파츠에 걸리므로 가장 좋은 경우의 증가율을 2배로 본다.
// 아직 가치를 재지 않은 파츠의 임시 가격(측정은 사용자가 말할 때만). 강화형 ×1.2, 저하형 ×0.75.
export const PRICE_OVERRIDE: Record<string, number> = { flame: 14, arc: 10 };

export function partPrice(id: string): number {
  // 인챈트가 붙어도 가격은 그대로(임시).
  const { plain, enchant } = splitEnchant(id);
  if (enchant) return partPrice(plain);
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

// 판: 5x5 가운데 3x3이 열린 채 시작하고, 상점에서 닫힌 칸을 하나씩 골라 산다(사용자 결정).
// 칸 가격(임시): 6골드에서 시작해 살 때마다 1골드씩 오른다. 16칸을 모두 사면 216골드(전에는 4단계 140골드).
export const START_CELLS = { r: 1, c: 1, size: 3 };
export const CELL_PRICE = { base: 6, step: 1 };
export const cellPrice = (bought: number) => CELL_PRICE.base + CELL_PRICE.step * bought;

// 게임 모드 시작 판(가운데 3x3만 열림).
export function startBoard(): Board {
  const board = new Board(BOARD_SIZE, BOARD_SIZE);
  const open: { r: number; c: number }[] = [];
  for (let r = 0; r < START_CELLS.size; r++) for (let c = 0; c < START_CELLS.size; c++) open.push({ r: START_CELLS.r + r, c: START_CELLS.c + c });
  board.openOnly(open);
  return board;
}

// 상점 레벨: 골드로 올리면 상점에 나오는 파츠 수가 늘어난다(임시: 레벨마다 1장, 최대 8장).
// 가격은 사용자 요청으로 올렸다(12·22·35·50 → 15·28·45·65, 임시).
export const SHOP_LEVELS: { offers: number; price: number }[] = [
  { offers: 4, price: 0 },
  { offers: 5, price: 15 },
  { offers: 6, price: 28 },
  { offers: 7, price: 45 },
  { offers: 8, price: 65 },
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
  const { plain, enchant } = splitEnchant(id);
  if (enchant) {
    const up = upgradeOf(plain);
    return up ? keepEnchant(id, up) : null;
  }
  const p = PART_BY_ID.get(id);
  if (!p || !gradable(p) || p.grade === 2) return null;
  if (p.grade === -1) return baseId(p);
  return p.grade === 1 ? `${baseId(p)}++` : `${p.id}+`;
}

// 강화 가격(임시): 원래 파츠 가격 ×0.8, 최소 4골드. + → ++는 ×1.6.
// 모든 파츠를 ++로 만들기 쉬워 사용자 요청으로 올렸다(가격의 절반·최소 3, ++ ×1.5에서).
export const UPGRADE_COST = { rate: 0.8, min: 4, second: 1.6 };
export const upgradePrice = (id: string) => {
  const p = PART_BY_ID.get(id);
  if (!p) return 0;
  const base = Math.max(UPGRADE_COST.min, Math.round(partPrice(baseId(p)) * UPGRADE_COST.rate));
  return p.grade === 1 ? Math.round(base * UPGRADE_COST.second) : base;
};

// 상점 수리(임시): 최대 체력의 10% 회복. 6골드에서 시작해 같은 상점에서 살 때마다 3골드씩 오른다.
// 휴식 칸(40% 무료)보다 효율이 나쁘게 잡았다(사용자 요청).
export const REPAIR = { heal: 0.1, price: 6, step: 3 };
export const repairPrice = (bought: number) => REPAIR.price + REPAIR.step * bought;

// 파츠 변환(정비 칸, 사용자 결정): 골드를 내고 같은 종류(입력·효과·독립)의 다른 랜덤 파츠로 바꾼다. 등급은 그대로.
// 가격(임시): 처음 2번은 3골드, 그 뒤로 바꿀 때마다 2골드씩 오른다. 정비 칸을 나가면 처음 가격으로 돌아간다.
export const CONVERT = { price: 3, flat: 2, step: 2 };
export const convertPrice = (done: number) => CONVERT.price + CONVERT.step * Math.max(0, done - CONVERT.flat + 1);

// 변환 결과: 같은 종류, 다른 원래 파츠, 같은 등급(등급이 없는 파츠로 바뀌면 보통).
export function convertOf(id: string, rng: () => number = Math.random): string | null {
  const { plain, enchant } = splitEnchant(id);
  if (enchant) {
    const to = convertOf(plain, rng);
    return to ? keepEnchant(id, to) : null;
  }
  const p = PART_BY_ID.get(id);
  if (!p) return null;
  const pool = PARTS.filter((q) => inShop(q) && q.kind === p.kind && q.id !== baseId(p));
  if (pool.length === 0) return null;
  const q = pool[Math.floor(rng() * pool.length)];
  if (!p.grade || !gradable(q)) return q.id;
  return p.grade === 2 ? `${q.id}++` : `${q.id}${p.grade === 1 ? '+' : '-'}`;
}

export interface Offer {
  id: string;
  price: number;
  sold: boolean;
}

export const COEF_WEIGHT = 0.25;

export function rollOffer(wave: number, rng: () => number): Offer {
  const pool = PARTS.filter(inShop);
  // 계수 배율 파츠(증폭기·반전기)는 덜 나온다(사용자 요청으로 0.5 → 0.25, 임시).
  const weights = pool.map((p) => (p.coefScale !== undefined ? COEF_WEIGHT : 1));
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
// 정비 칸 인챈트: 들어갈 때마다 3개, 하나에 15골드(임시).
export const MAINT_ENCHANTS = 3;
export const ENCHANT_PRICE = 15;

export class Run {
  gold = START_GOLD;
  wave = 0;
  // 산 판 칸 수.
  cellsBought = 0;
  rerolls = 0;
  // 이번 상점에서 수리를 산 횟수.
  repairs = 0;
  // 이번 정비 칸에서 변환한 횟수.
  converts = 0;
  // 보상으로 받은 무료 새로고침(상점을 넘어 남는다).
  freeRerolls = 0;
  // 이번 정비 칸에서 파는 인챈트(들어올 때마다 새로 뽑는다).
  enchantOffers: { id: EnchantId; sold: boolean }[] = [];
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

  // 무료 새로고침이 남아 있으면 그것부터 쓰고, 새로고침 가격도 오르지 않는다.
  reroll(): boolean {
    if (this.freeRerolls > 0) {
      this.freeRerolls--;
      this.offers = this.roll(this.offerCount());
      return true;
    }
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

  // 상점 레벨을 올리고, 늘어난 자리만큼 바로 새 파츠를 채운다. free: 보상으로 올릴 때.
  levelUpShop(free = false): boolean {
    const next = this.nextShopLevel();
    if (!next || (!free && this.gold < next.price)) return false;
    if (!free) this.gold -= next.price;
    this.shopLevel++;
    this.offers.push(...this.roll(next.offers - this.offers.length));
    return true;
  }

  cellPrice(): number {
    return cellPrice(this.cellsBought);
  }

  // 닫힌 칸 하나를 산다.
  buyCell(board: Board, r: number, c: number): boolean {
    const price = this.cellPrice();
    if (!board.onGrid(r, c) || !board.isClosed(r, c) || this.gold < price) return false;
    this.gold -= price;
    this.cellsBought++;
    board.openCell(r, c);
    return true;
  }

  // 파츠 강화: 보유 파츠(where = 'inv') 또는 판의 칸(where = 칸)에 놓인 파츠를 한 등급 올린다.
  // 판의 파츠는 와이어를 그대로 둔 채 바꾼다.
  // free: 보상의 무료 강화.
  upgrade(id: string, board: Board, where: 'inv' | { r: number; c: number }, free = false): boolean {
    const up = upgradeOf(id);
    const price = free ? 0 : upgradePrice(id);
    if (!up || this.gold < price) return false;
    if (!this.swap(id, up, board, where)) return false;
    this.gold -= price;
    // 쌍둥이 인챈트: 같은 파츠(인챈트는 상관없음) 하나를 함께 강화한다. 판을 먼저, 다음 보유 목록에서 찾는다.
    if (splitEnchant(id).enchant === 'twin') {
      const plain = splitEnchant(id).plain;
      const twin = this.findSame(plain, board, where);
      if (twin) this.swap(twin.id, upgradeOf(twin.id)!, board, twin.where);
    }
    return true;
  }

  // 같은 파츠(인챈트를 뗀 id가 같은 것) 하나를 찾는다. skip 자리는 뺀다.
  private findSame(plain: string, board: Board, skip: 'inv' | { r: number; c: number }): { id: string; where: 'inv' | { r: number; c: number } } | null {
    for (let r = 0; r < board.rows; r++) {
      for (let c = 0; c < board.cols; c++) {
        if (skip !== 'inv' && skip.r === r && skip.c === c) continue;
        const id = board.get(r, c)?.id;
        if (id && splitEnchant(id).plain === plain && upgradeOf(id)) return { id, where: { r, c } };
      }
    }
    for (const id of this.inventory.keys()) {
      if (splitEnchant(id).plain !== plain || !upgradeOf(id)) continue;
      // 보유 목록에서 강화한 그 파츠 자신(같은 id가 하나뿐)은 뺀다. 방금 강화해서 id가 바뀌었으므로 그대로 세면 된다.
      return { id, where: 'inv' };
    }
    return null;
  }

  // 판의 칸이나 보유 목록에서 파츠 하나를 다른 id로 바꾼다.
  swap(from: string, to: string, board: Board, where: 'inv' | { r: number; c: number }): boolean {
    // 캐릭터 스킬 칸은 강화·변환·인챈트할 수 없다.
    if (PART_BY_ID.get(from)?.kind === 'skill') return false;
    if (where === 'inv') {
      if (!this.take(from)) return false;
      this.put(to);
      return true;
    }
    if (board.get(where.r, where.c)?.id !== from) return false;
    board.replace(where.r, where.c, to);
    return true;
  }

  // 인챈트 붙이기(보상). 한 파츠에 하나만 붙고, 이미 붙은 파츠에는 붙일 수 없다.
  enchant(id: string, enchant: EnchantId, board: Board, where: 'inv' | { r: number; c: number }): boolean {
    if (splitEnchant(id).enchant) return false;
    return this.swap(id, withEnchant(id, enchant), board, where);
  }

  // 정비 칸에 들어올 때: 변환 가격을 처음으로 돌리고, 팔 인챈트를 새로 뽑는다.
  enterMaint(): void {
    this.converts = 0;
    const pool = [...ENCHANT_IDS];
    this.enchantOffers = [];
    for (let i = 0; i < MAINT_ENCHANTS && pool.length; i++) {
      const [id] = pool.splice(Math.floor(this.rng() * pool.length), 1);
      this.enchantOffers.push({ id, sold: false });
    }
  }

  // 정비 칸 인챈트 구매: i번째 인챈트를 파츠에 바로 붙인다. 하나는 한 번만 살 수 있다.
  buyEnchant(i: number, id: string, board: Board, where: 'inv' | { r: number; c: number }): boolean {
    const offer = this.enchantOffers[i];
    if (!offer || offer.sold || this.gold < ENCHANT_PRICE) return false;
    if (!this.enchant(id, offer.id, board, where)) return false;
    this.gold -= ENCHANT_PRICE;
    offer.sold = true;
    return true;
  }

  // 파츠 변환. 판의 파츠는 와이어를 그대로 둔 채 바꾼다(같은 종류라 와이어 규칙이 그대로 맞는다). 바뀐 파츠 id를 돌려준다.
  convert(id: string, board: Board, where: 'inv' | { r: number; c: number }): string | null {
    const price = convertPrice(this.converts);
    if (this.gold < price) return null;
    const to = convertOf(id, this.rng);
    if (!to || !this.swap(id, to, board, where)) return null;
    this.gold -= price;
    this.converts++;
    return to;
  }

  // 판이나 보유 목록의 파츠를 판다(정비 칸). 판에서 팔면 그 칸의 와이어도 함께 사라진다.
  sellAt(id: string, board: Board, where: 'inv' | { r: number; c: number }): boolean {
    if (where === 'inv') return this.sell(id);
    if (board.get(where.r, where.c)?.id !== id || PART_BY_ID.get(id)?.kind === 'skill') return false;
    board.set(where.r, where.c, null);
    this.gold += sellPrice(id);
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
