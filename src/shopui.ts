// 전투가 끝날 때마다 열리는 상점 화면과 정비 칸 화면. 전투 화면 위에 겹쳐 보인다.
import { PART_BY_ID, partGroup, statLines } from './parts';
import { TABS, fillStat } from './ui';
import { REPAIR, convertPrice, repairPrice, rerollPrice, sellPrice, upgradeOf, upgradePrice, type Run } from './shop';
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
  upgrade(id: string, where: Where): void;
  convert(id: string, where: Where): void;
  sell(id: string, where: Where): void;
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
export function renderMaint(root: HTMLElement, run: Run, board: Board, h: MaintHandlers): void {
  const head = el('div', 'shop-head');
  head.append(el('strong', '', '정비'), el('span', 'gold', `골드 ${run.gold}`));
  const close = el('button', 'tool go', '정비 마치기');
  close.addEventListener('click', h.close);
  const actions = el('div', 'shop-actions');
  actions.append(close);

  // 파츠마다 한 줄: 강화(저하형 → 보통 → + → ++), 변환(같은 종류 랜덤 파츠), 판매.
  const list = el('div', 'maint-list');
  const cprice = convertPrice(run.converts);
  list.append(el('p', 'maint-tip', `변환: 같은 종류의 다른 랜덤 파츠로 바꾼다(등급 유지). 지금 ${cprice}골드, 바꿀수록 비싸지고 정비 칸을 나가면 처음 가격으로 돌아간다.`));
  const items = ownedParts(run, board);
  if (items.length === 0) list.append(el('p', 'maint-tip', '정비할 파츠 없음'));
  for (const it of items) {
    const part = PART_BY_ID.get(it.id)!;
    const row = el('div', 'maint-row');
    const name = el('button', 'maint-name', `${it.place} ${part.icon} ${part.name}${it.where === 'inv' && run.count(it.id) > 1 ? ` ×${run.count(it.id)}` : ''}`);
    name.addEventListener('click', () => h.preview(it.id));
    row.append(name);
    const upId = upgradeOf(it.id);
    if (upId) {
      const price = upgradePrice(it.id);
      const b = el('button', 'tool upgrade', `강화 → ${PART_BY_ID.get(upId)!.name} ${price}골드`) as HTMLButtonElement;
      b.disabled = run.gold < price;
      b.addEventListener('click', () => h.upgrade(it.id, it.where));
      b.addEventListener('mouseenter', () => h.preview(upId));
      row.append(b);
    } else {
      row.append(el('span', 'maint-max', part.grade === 2 ? '최대 강화' : '강화 없음'));
    }
    const conv = el('button', 'tool upgrade', `변환 ${cprice}골드`) as HTMLButtonElement;
    conv.disabled = run.gold < cprice;
    conv.addEventListener('click', () => h.convert(it.id, it.where));
    const sell = el('button', 'tool upgrade sell', `판매 +${sellPrice(it.id)}골드`);
    sell.addEventListener('click', () => h.sell(it.id, it.where));
    row.append(conv, sell);
    list.append(row);
  }

  root.replaceChildren(head, list, actions);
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
export function partCard(id: string): HTMLElement {
  const part = PART_BY_ID.get(id)!;
  const card = el('div', `card kind-${part.kind}${part.grade && part.grade > 0 ? ' grade-up' : part.grade === -1 ? ' grade-down' : ''}`);
  const top = el('div', 'card-top');
  top.append(el('span', 'icon', part.icon), el('span', 'card-name', part.name), el('span', 'card-kind', TABS.find((t) => t.group === partGroup(part))!.label));
  const stats = el('ul', 'card-stats');
  for (const line of statLines(part).filter((l) => l.tone !== 'plain').slice(0, 2)) {
    const li = el('li', '');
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
