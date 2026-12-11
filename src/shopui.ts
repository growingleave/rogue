// 전투가 끝날 때마다 열리는 상점 화면과 정비 칸 화면. 전투 화면 위에 겹쳐 보인다.
import { PART_BY_ID, partGroup, statLines } from './parts';
import { TABS, fillStat } from './ui';
import { REPAIR, repairPrice, rerollPrice, upgradeOf, upgradePrice, type Run } from './shop';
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
  upgrade(id: string, where: 'inv' | { r: number; c: number }): void;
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
    const part = PART_BY_ID.get(o.id)!;
    const card = el('div', `card kind-${part.kind}${part.grade === 1 ? ' grade-up' : part.grade === -1 ? ' grade-down' : ''}${o.sold ? ' sold' : ''}`);
    const top = el('div', 'card-top');
    top.append(el('span', 'icon', part.icon), el('span', 'card-name', part.name), el('span', 'card-kind', TABS.find((t) => t.group === partGroup(part))!.label));
    const stats = el('ul', 'card-stats');
    for (const line of statLines(part).filter((l) => l.tone !== 'plain').slice(0, 2)) {
      const li = el('li', '');
      fillStat(li, line);
      stats.append(li);
    }
    const buy = el('button', 'buy', o.sold ? '구매함' : `${o.price}골드`) as HTMLButtonElement;
    buy.disabled = o.sold || run.gold < o.price;
    buy.addEventListener('click', (e) => {
      e.stopPropagation();
      h.buy(i);
    });
    card.addEventListener('click', () => h.preview(o.id));
    card.append(top, stats, buy);
    cards.append(card);
  });

  const actions = el('div', 'shop-actions');
  const reroll = el('button', 'tool', `새로고침 ${rerollPrice(run.rerolls)}골드`) as HTMLButtonElement;
  reroll.disabled = run.gold < rerollPrice(run.rerolls);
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

  // 파츠 강화: 판과 보유 목록의 파츠를 한 등급 올린다(저하형 → 보통 → + → ++).
  const ups = el('div', 'upgrades');
  const items: { id: string; where: 'inv' | { r: number; c: number }; place: string }[] = [];
  for (let r = 0; r < board.rows; r++) {
    for (let c = 0; c < board.cols; c++) {
      const id = board.get(r, c)?.id;
      if (id && upgradeOf(id)) items.push({ id, where: { r, c }, place: '판' });
    }
  }
  for (const id of run.inventory.keys()) if (upgradeOf(id)) items.push({ id, where: 'inv', place: '보유' });
  ups.append(el('strong', 'upgrades-title', items.length ? '파츠 강화' : '파츠 강화: 강화할 파츠 없음'));
  for (const it of items) {
    const price = upgradePrice(it.id);
    const from = PART_BY_ID.get(it.id)!;
    const to = PART_BY_ID.get(upgradeOf(it.id)!)!;
    const b = el('button', 'tool upgrade', `${it.place} ${from.name} → ${to.name} ${price}골드`) as HTMLButtonElement;
    b.disabled = run.gold < price;
    b.addEventListener('click', () => h.upgrade(it.id, it.where));
    b.addEventListener('mouseenter', () => h.preview(to.id));
    ups.append(b);
  }

  root.replaceChildren(head, ups, actions);
}

function el(tag: string, cls: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
