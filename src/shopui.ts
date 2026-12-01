// 웨이브 사이 상점 화면. 전투 화면 위에 겹쳐 보인다.
import { PART_BY_ID, statLines } from './parts';
import { rerollPrice, type Run } from './shop';

export interface ShopHandlers {
  buy(i: number): void;
  reroll(): void;
  expand(): void;
  start(): void;
  preview(id: string): void;
}

const KIND: Record<string, string> = { input: '입력', effect: '효과', boost: '독립' };

export function renderShop(root: HTMLElement, run: Run, h: ShopHandlers): void {
  const next = run.wave + 1;
  const head = el('div', 'shop-head');
  head.append(el('strong', '', run.wave === 0 ? '출발 준비' : `웨이브 ${run.wave} 통과!`), el('span', 'gold', `골드 ${run.gold}`));

  const cards = el('div', 'cards');
  run.offers.forEach((o, i) => {
    const part = PART_BY_ID.get(o.id)!;
    const card = el('div', `card kind-${part.kind}${part.grade === 1 ? ' grade-up' : part.grade === -1 ? ' grade-down' : ''}${o.sold ? ' sold' : ''}`);
    const top = el('div', 'card-top');
    top.append(el('span', 'icon', part.icon), el('span', 'card-name', part.name), el('span', 'card-kind', KIND[part.kind]));
    const stats = el('ul', 'card-stats');
    for (const line of statLines(part).filter((l) => l.tone !== 'plain').slice(0, 2)) {
      stats.append(el('li', `stat-${line.tone}`, line.text));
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
  const start = el('button', 'tool go', `웨이브 ${next} 시작 ▶`);
  start.addEventListener('click', h.start);
  actions.append(reroll, expand, start);

  const tip = el('p', 'shop-tip', '카드를 누르면 오른쪽(아래) 정보 칸에 자세한 수치가 보인다. 산 파츠는 판 아래 보유 목록에 들어간다.');
  root.replaceChildren(head, actions, cards, tip);
}

function el(tag: string, cls: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
