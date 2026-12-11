// 전투 칸 보상 화면. 전투가 끝나면 상점보다 먼저 열린다(보상이 있는 칸만).
import { ALL_PARTS, ENCHANTS, PART_BY_ID, gradable, type EnchantId } from './parts';
import { upgradeOf } from './shop';
import type { Run } from './shop';
import type { Board } from './board';
import { FREE_REROLLS, MAXHP_UP, REWARD_ICON, SHOP_LEVEL_GOLD, rewardText, type Reward } from './rewards';
import { compareBox, el, ownedCard, ownedParts, partCard, sameOwned, type Hp, type Owned, type Where } from './shopui';

export interface RewardView {
  reward: Reward;
  // 랜덤 파츠 보상에서 미리 뽑아 둔 파츠.
  parts: string[];
  // 선택권에서 고른 파츠(아직 받기 전).
  picked: string | null;
  // 인챈트 보상: 고를 수 있는 셋과 고른 것.
  enchants: EnchantId[];
  chosen: EnchantId | null;
  // 무료 강화: 비교 화면을 띄운 파츠.
  ask: Owned | null;
  run: Run;
  board: Board;
  hp: Hp;
}

export interface RewardHandlers {
  // 골드·회복·랜덤 파츠·선택권 받기.
  take(): void;
  // 무료 강화: 고르면 비교 화면, 확인을 눌러야 강화한다.
  ask(id: string, where: Where): void;
  confirm(): void;
  cancel(): void;
  // 선택권에서 파츠 고르기.
  pick(id: string): void;
  skip(): void;
  preview(id: string): void;
  // 인챈트 고르기, 고른 인챈트를 파츠에 붙이기.
  choose(e: EnchantId): void;
  enchant(id: string, where: Where): void;
}

// 선택권으로 고를 수 있는 파츠: 등급이 있는 게임 모드 파츠(보통 등급)만. 받으면 저하형이 된다.
export const PICKABLE = ALL_PARTS.filter((p) => p.grade === undefined && gradable(p)).map((p) => p.id);

export function renderReward(root: HTMLElement, v: RewardView, h: RewardHandlers): void {
  const head = el('div', 'shop-head');
  head.append(el('strong', '', `보상 ${REWARD_ICON[v.reward.kind]} ${rewardText(v.reward)}`), el('span', 'gold', `골드 ${v.run.gold}`));
  const body = el('div', 'reward-body');
  const actions = el('div', 'shop-actions');
  const take = (label: string, enabled = true) => {
    const b = el('button', 'tool go', label) as HTMLButtonElement;
    b.disabled = !enabled;
    b.addEventListener('click', h.take);
    actions.append(b);
  };
  const skip = (label = '건너뛰기') => {
    const b = el('button', 'tool', label);
    b.addEventListener('click', h.skip);
    actions.append(b);
  };

  switch (v.reward.kind) {
    case 'gold':
      body.append(el('p', '', `골드 ${v.reward.amount}을 받는다.`));
      take('받기');
      break;
    case 'heal': {
      const heal = Math.min(v.hp.max - v.hp.now, Math.round(v.hp.max * v.reward.amount));
      body.append(el('p', '', `체력 ${Math.ceil(v.hp.now)}/${v.hp.max} → ${Math.ceil(v.hp.now + heal)}/${v.hp.max}`));
      take('받기');
      break;
    }
    case 'maxhp':
      body.append(el('p', '', `최대 체력 ${v.hp.max} → ${v.hp.max + MAXHP_UP}`));
      take('받기');
      break;
    case 'reroll':
      body.append(el('p', '', `상점 새로고침을 ${FREE_REROLLS}번 무료로 쓴다. 남은 횟수는 다음 상점으로 넘어간다.`));
      take('받기');
      break;
    case 'shoplevel': {
      const next = v.run.nextShopLevel();
      body.append(el('p', '', next ? `상점 레벨 ${v.run.shopLevel + 1} → ${v.run.shopLevel + 2} (파츠 ${next.offers}장)` : `상점이 이미 최대 레벨이라 대신 골드 ${SHOP_LEVEL_GOLD}을 받는다.`));
      take('받기');
      break;
    }
    case 'parts': {
      const cards = el('div', 'cards');
      for (const id of v.parts) {
        const card = partCard(id);
        card.addEventListener('click', () => h.preview(id));
        cards.append(card);
      }
      body.append(el('p', '', '세 파츠를 모두 보유 목록에 넣는다.'), cards);
      take('모두 받기');
      break;
    }
    case 'upgrade': {
      if (v.ask && upgradeOf(v.ask.id)) body.append(compareBox(v.ask.id, upgradeOf(v.ask.id)!, '확인 (무료)', true, h.confirm, h.cancel));
      const items = ownedParts(v.run, v.board).filter((it) => upgradeOf(it.id));
      body.append(el('p', '', items.length ? '강화할 파츠를 하나 고른다(무료).' : '강화할 파츠 없음'));
      const cards = el('div', 'cards');
      for (const it of items) {
        const card = ownedCard(v.run, it);
        if (v.ask && sameOwned(v.ask, it)) card.classList.add('asking');
        card.addEventListener('click', () => h.preview(it.id));
        const b = el('button', 'buy', `강화 → ${PART_BY_ID.get(upgradeOf(it.id)!)!.name}`);
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          h.ask(it.id, it.where);
        });
        card.append(b);
        cards.append(card);
      }
      body.append(cards);
      skip(items.length ? '건너뛰기' : '확인');
      break;
    }
    case 'pick': {
      const grid = el('div', 'cards');
      for (const id of PICKABLE) {
        const card = partCard(`${id}-`);
        card.classList.toggle('asking', v.picked === id);
        card.addEventListener('click', () => h.pick(id));
        grid.append(card);
      }
      const chosen = v.picked ? PART_BY_ID.get(`${v.picked}-`)! : null;
      body.append(el('p', '', chosen ? `받을 파츠: ${chosen.name} (저하형)` : '원하는 파츠를 하나 고른다. 저하형으로 받는다.'), grid);
      take('받기', !!chosen);
      skip();
      break;
    }
    case 'enchant': {
      const pickRow = el('div', 'pick-grid');
      for (const e of v.enchants) {
        const d = ENCHANTS[e];
        const b = el('button', `tool enchant-pick${v.chosen === e ? ' on' : ''}`);
        b.append(el('b', '', `${d.icon} ${d.name}`), el('span', '', d.desc));
        b.addEventListener('click', () => h.choose(e));
        pickRow.append(b);
      }
      body.append(el('p', '', '인챈트를 하나 고르고, 붙일 파츠를 고른다. 한 파츠에 하나만 붙는다.'), pickRow);
      if (v.chosen) {
        const items = ownedParts(v.run, v.board).filter((it) => !PART_BY_ID.get(it.id)!.enchant);
        body.append(el('strong', 'upgrades-title', items.length ? `${ENCHANTS[v.chosen].icon} ${ENCHANTS[v.chosen].name}을(를) 붙일 파츠` : '붙일 파츠 없음'));
        const cards = el('div', 'cards');
        for (const it of items) {
          const card = ownedCard(v.run, it);
          card.addEventListener('click', () => h.preview(it.id));
          const b = el('button', 'buy', '여기에 붙이기');
          b.addEventListener('click', (e) => {
            e.stopPropagation();
            h.enchant(it.id, it.where);
          });
          card.append(b);
          cards.append(card);
        }
        body.append(cards);
      }
      skip();
      break;
    }
  }
  root.replaceChildren(head, body, actions);
  if (v.ask) root.scrollTop = 0;
}
