// 전투가 끝날 때마다 열리는 상점 화면과 정비 칸 화면. 전투 화면 위에 겹쳐 보인다.
import { ENCHANTS, PART_BY_ID, partGroup, statLines } from './parts';
import { TABS, fillStat } from './ui';
import { ENCHANT_PRICE, REPAIR, convertPrice, repairPrice, rerollPrice, sellPrice, upgradeOf, upgradePrice, type Run } from './shop';
import type { Board } from './board';

export interface ShopHandlers {
  buy(i: number): void;
  reroll(): void;
  expand(): void;
  lock(): void;
  levelUp(): void;
  repair(): void;
  close(): void;
  preview(id: string): void;
}

export interface MaintHandlers {
  // 강화 버튼: 비교 화면을 연다. confirm을 눌러야 강화한다.
  ask(id: string, where: Where): void;
  confirm(): void;
  cancel(): void;
  convert(id: string, where: Where): void;
  sell(id: string, where: Where): void;
  // 인챈트 고르기(다시 누르면 취소)와 고른 인챈트 붙이기.
  chooseEnchant(i: number): void;
  enchant(id: string, where: Where): void;
  close(): void;
  preview(id: string): void;
}

export interface Hp {
  now: number;
  max: number;
}


export function renderShop(root: HTMLElement, run: Run, hp: Hp, h: ShopHandlers): void {
  const head = el('div', 'shop-head');
  head.append(
    el('strong', '', run.wave === 0 ? '출발 준비' : '상점'),
    el('span', 'shop-level', `상점 레벨 ${run.shopLevel + 1}`),
    el('span', 'map-hp', `체력 ${Math.ceil(hp.now)}/${hp.max}`),
    el('span', 'gold', `골드 ${run.gold}`),
  );

  const cards = el('div', 'cards');
  run.offers.forEach((o, i) => {
    const card = partCard(o.id);
    if (o.sold) card.classList.add('sold');
    const buy = el('button', 'buy', o.sold ? '구매함' : `${o.price}골드`) as HTMLButtonElement;
    buy.disabled = o.sold || run.gold < o.price;
    buy.addEventListener('click', (e) => {
      e.stopPropagation();
      h.buy(i);
    });
    card.addEventListener('click', () => h.preview(o.id));
    card.append(buy);
    cards.append(card);
  });

  const actions = el('div', 'shop-actions');
  const free = run.freeRerolls > 0;
  const reroll = el('button', 'tool', free ? `새로고침 무료(${run.freeRerolls}번)` : `새로고침 ${rerollPrice(run.rerolls)}골드`) as HTMLButtonElement;
  reroll.disabled = !free && run.gold < rerollPrice(run.rerolls);
  reroll.addEventListener('click', h.reroll);
  const step = run.nextStep();
  const expand = el('button', 'tool', step ? `판 확장 ${step.rows}x${step.cols} ${step.price}골드` : '판 최대 크기') as HTMLButtonElement;
  expand.disabled = !step || run.gold < step.price;
  expand.addEventListener('click', h.expand);
  const lock = el('button', `tool${run.locked ? ' on' : ''}`, run.locked ? '🔒 상점 고정 중' : '🔓 상점 고정') as HTMLButtonElement;
  lock.title = '켜 두면 다음 상점에서도 안 산 파츠가 그대로 남는다';
  lock.addEventListener('click', h.lock);
  const lv = run.nextShopLevel();
  const level = el('button', 'tool', lv ? `상점 레벨업(${lv.offers}장) ${lv.price}골드` : '상점 최대 레벨') as HTMLButtonElement;
  level.disabled = !lv || run.gold < lv.price;
  level.addEventListener('click', h.levelUp);
  // 수리: 효율이 나쁜 체력 회복(사용자 요청). 같은 상점에서 살수록 비싸진다.
  const price = repairPrice(run.repairs);
  const full = hp.now >= hp.max;
  const repair = el('button', 'tool repair', full ? '수리: 체력 가득' : `수리 체력 +${Math.round(hp.max * REPAIR.heal)} ${price}골드`) as HTMLButtonElement;
  repair.disabled = full || run.gold < price;
  repair.addEventListener('click', h.repair);
  const close = el('button', 'tool go', '상점 나가기');
  close.addEventListener('click', h.close);
  actions.append(reroll, lock, level, expand, repair, close);

  const tip = el('p', 'shop-tip', '카드를 누르면 오른쪽(아래) 정보 칸에 자세한 수치가 보인다. 산 파츠는 판 아래 보유 목록에 들어간다. 상점을 나가면 지도로 돌아간다.');
  root.replaceChildren(head, actions, cards, tip);
}

// 정비 칸: 판과 보유 목록의 파츠를 골드로 강화한다.
export function renderMaint(root: HTMLElement, run: Run, board: Board, ask: Owned | null, chosen: number | null, h: MaintHandlers): void {
  const head = el('div', 'shop-head');
  head.append(el('strong', '', '정비'), el('span', 'gold', `골드 ${run.gold}`));
  const close = el('button', 'tool go', '정비 마치기');
  close.addEventListener('click', h.close);
  const actions = el('div', 'shop-actions');
  actions.append(close);

  // 강화 확인: 강화 전·후를 나란히 보여 주고 확인을 눌러야 강화한다(사용자 요청).
  const top: HTMLElement[] = [];
  if (ask && upgradeOf(ask.id)) {
    const price = upgradePrice(ask.id);
    top.push(compareBox(ask.id, upgradeOf(ask.id)!, `확인 (${price}골드)`, run.gold >= price, h.confirm, h.cancel));
  }

  // 인챈트 판매: 고른 뒤 파츠 카드의 붙이기 버튼으로 붙인다.
  const offer = chosen === null ? null : run.enchantOffers[chosen] ?? null;
  const enchRow = el('div', 'pick-grid');
  run.enchantOffers.forEach((o, i) => {
    const d = ENCHANTS[o.id];
    const b = el('button', `tool enchant-pick${chosen === i ? ' on' : ''}${o.sold ? ' sold' : ''}`) as HTMLButtonElement;
    b.append(el('b', '', `${d.icon} ${d.name}`), el('span', '', d.desc), el('span', 'enchant-price', o.sold ? '판매됨' : `${ENCHANT_PRICE}골드`));
    b.disabled = o.sold || run.gold < ENCHANT_PRICE;
    b.addEventListener('click', () => h.chooseEnchant(i));
    enchRow.append(b);
  });
  const enchBox = el('div', 'maint-enchants');
  enchBox.append(el('strong', 'upgrades-title', offer ? `${ENCHANTS[offer.id].icon} ${ENCHANTS[offer.id].name}: 붙일 파츠를 고른다` : '인챈트'), enchRow);

  // 파츠마다 카드 하나: 강화(저하형 → 보통 → + → ++), 변환(같은 종류 랜덤 파츠), 판매.
  const cprice = convertPrice(run.converts);
  const tip = el('p', 'maint-tip', `변환: 같은 종류의 다른 랜덤 파츠로 바꾼다(등급·인챈트 유지). 지금 ${cprice}골드, 바꿀수록 비싸지고 정비 칸을 나가면 처음 가격으로 돌아간다.`);
  const cards = el('div', 'cards');
  const items = ownedParts(run, board);
  if (items.length === 0) cards.append(el('p', 'maint-tip', '정비할 파츠 없음'));
  for (const it of items) {
    const card = ownedCard(run, it);
    if (ask && sameOwned(ask, it)) card.classList.add('asking');
    card.addEventListener('click', () => h.preview(it.id));
    const btns = el('div', 'card-actions');
    const upId = upgradeOf(it.id);
    const up = el('button', 'buy', upId ? `강화 ${upgradePrice(it.id)}골드` : part2(it.id).grade === 2 ? '최대 강화' : '강화 없음') as HTMLButtonElement;
    up.disabled = !upId;
    up.addEventListener('click', (e) => {
      e.stopPropagation();
      h.ask(it.id, it.where);
    });
    const conv = el('button', 'buy alt', `변환 ${cprice}골드`) as HTMLButtonElement;
    conv.disabled = run.gold < cprice;
    conv.addEventListener('click', (e) => {
      e.stopPropagation();
      h.convert(it.id, it.where);
    });
    const sell = el('button', 'buy sell', `판매 +${sellPrice(it.id)}골드`);
    sell.addEventListener('click', (e) => {
      e.stopPropagation();
      h.sell(it.id, it.where);
    });
    btns.append(up, conv, sell);
    if (offer) {
      const has = !!part2(it.id).enchant;
      const put = el('button', 'buy enchant-put', has ? '인챈트 있음' : `✧ 붙이기 ${ENCHANT_PRICE}골드`) as HTMLButtonElement;
      put.disabled = has || run.gold < ENCHANT_PRICE;
      put.addEventListener('click', (e) => {
        e.stopPropagation();
        h.enchant(it.id, it.where);
      });
      btns.prepend(put);
    }
    card.append(btns);
    cards.append(card);
  }

  root.replaceChildren(head, ...top, enchBox, tip, cards, actions);
  if (top.length) root.scrollTop = 0;
}

const part2 = (id: string) => PART_BY_ID.get(id)!;

export interface Owned {
  id: string;
  where: Where;
}

export const sameOwned = (a: Owned, b: Owned) =>
  a.id === b.id && (a.where === 'inv' ? b.where === 'inv' : b.where !== 'inv' && a.where.r === b.where.r && a.where.c === b.where.c);

// 판·보유 파츠 카드: 왼쪽 위에 "판"·"보유 ×n" 표시.
export function ownedCard(run: Run, it: { id: string; where: Where; place: string }): HTMLElement {
  const card = partCard(it.id);
  const n = it.where === 'inv' ? run.count(it.id) : 1;
  card.prepend(el('span', `card-place${it.where === 'inv' ? '' : ' on-board'}`, n > 1 ? `${it.place} ×${n}` : it.place));
  return card;
}

// 강화 전·후 비교. 강화 후 카드에서 바뀐 줄은 강조한다.
export function compareBox(fromId: string, toId: string, okLabel: string, ok: boolean, onOk: () => void, onCancel: () => void): HTMLElement {
  const box = el('div', 'compare');
  box.append(el('strong', 'compare-title', '강화 미리보기'));
  const row = el('div', 'compare-row');
  const before = new Set(statLines(part2(fromId)).map((l) => l.text));
  const side = (label: string, id: string, mark: boolean) => {
    const col = el('div', 'compare-side');
    col.append(el('span', 'compare-label', label));
    const card = partCard(id, true);
    if (mark) card.querySelectorAll<HTMLElement>('li').forEach((li) => li.classList.toggle('changed', !before.has(li.dataset.t ?? '')));
    col.append(card);
    return col;
  };
  row.append(side('강화 전', fromId, false), el('span', 'compare-arrow', '→'), side('강화 후', toId, true));
  const btns = el('div', 'shop-actions');
  const yes = el('button', 'tool go', okLabel) as HTMLButtonElement;
  yes.disabled = !ok;
  yes.addEventListener('click', onOk);
  const no = el('button', 'tool', '취소');
  no.addEventListener('click', onCancel);
  btns.append(yes, no);
  box.append(row, btns);
  return box;
}

export type Where = 'inv' | { r: number; c: number };

// 판(칸마다)과 보유 목록(종류마다)의 파츠.
export function ownedParts(run: Run, board: Board): { id: string; where: Where; place: string }[] {
  const items: { id: string; where: Where; place: string }[] = [];
  for (let r = 0; r < board.rows; r++) {
    for (let c = 0; c < board.cols; c++) {
      const id = board.get(r, c)?.id;
      if (id) items.push({ id, where: { r, c }, place: '판' });
    }
  }
  for (const id of run.inventory.keys()) items.push({ id, where: 'inv', place: '보유' });
  return items;
}

// 파츠 카드(아이콘·이름·종류·수치 두 줄). 상점과 보상 화면이 쓴다.
// full: 수치를 모두 보여 준다(강화 비교). 아니면 두 줄만.
export function partCard(id: string, full = false): HTMLElement {
  const part = PART_BY_ID.get(id)!;
  const card = el('div', `card kind-${part.kind}${part.grade && part.grade > 0 ? ' grade-up' : part.grade === -1 ? ' grade-down' : ''}`);
  const top = el('div', 'card-top');
  top.append(el('span', 'icon', part.icon), el('span', 'card-name', part.name), el('span', 'card-kind', TABS.find((t) => t.group === partGroup(part))!.label));
  const stats = el('ul', 'card-stats');
  const lines = statLines(part);
  // 두 줄만 볼 때는 장단점 줄을 먼저, 없으면(입력 파츠) 처음 두 줄.
  const marked = lines.filter((l) => l.tone !== 'plain');
  for (const line of full ? lines : (marked.length ? marked : lines).slice(0, 2)) {
    const li = el('li', '');
    li.dataset.t = line.text;
    fillStat(li, line);
    stats.append(li);
  }
  card.append(top, stats);
  return card;
}

export function el(tag: string, cls: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
