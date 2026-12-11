// 웨이브 사이 상점 화면. 전투 화면 위에 겹쳐 보인다.
import { PART_BY_ID, partGroup, statLines } from './parts';
import { TABS, fillStat } from './ui';
import { rerollPrice, type Run } from './shop';

export interface ShopHandlers {
  buy(i: number): void;
  reroll(): void;
  expand(): void;
  lock(): void;
  levelUp(): void;
  close(): void;
  preview(id: string): void;
}


export function renderShop(root: HTMLElement, run: Run, h: ShopHandlers): void {
  const head = el('div', 'shop-head');
  head.append(
    el('strong', '', run.wave === 0 ? '출발 준비' : `웨이브 ${run.wave} 통과!`),
    el('span', 'shop-level', `상점 레벨 ${run.shopLevel + 1}`),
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
  const close = el('button', 'tool go', '상점 나가기');
  close.addEventListener('click', h.close);
  actions.append(reroll, lock, level, expand, close);

  const tip = el('p', 'shop-tip', '카드를 누르면 오른쪽(아래) 정보 칸에 자세한 수치가 보인다. 산 파츠는 판 아래 보유 목록에 들어간다. 상점을 나간 뒤 "다음 웨이브 시작"을 누르면 웨이브가 시작된다.');
  root.replaceChildren(head, actions, cards, tip);
}

function el(tag: string, cls: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
