// 고르기 화면: 카드 3장 중 하나를 누르면 그 카드가 반짝이고 잠깐 뒤 다음으로 넘어간다(캐릭터 고르기, 시작 방향 고르기).
const SPRITE = 'images/characters/player/cyborg-walk-front-left-8.png';

export interface PickCard {
  name: string;
  desc: string;
  // 카드 위쪽 작은 글자(예: 스킬 이름).
  tag?: string;
  // 캐릭터 그림을 넣을지(지금은 모두 같은 그림, 사용자 결정).
  art?: boolean;
}

export function pickCards(root: HTMLElement, title: string, sub: string, cards: PickCard[]): Promise<number> {
  return new Promise((resolve) => {
    root.hidden = false;
    const box = document.createElement('div');
    box.className = 'pick-box';
    const h = document.createElement('h2');
    h.textContent = title;
    const p = document.createElement('p');
    p.className = 'pick-sub';
    p.textContent = sub;
    const row = document.createElement('div');
    row.className = 'pick-row';
    let done = false;
    cards.forEach((c, i) => {
      const card = document.createElement('button');
      card.className = 'pick-card';
      if (c.art) {
        const art = document.createElement('div');
        art.className = 'pick-art';
        art.style.backgroundImage = `url(${import.meta.env.BASE_URL}${SPRITE})`;
        card.append(art);
      }
      if (c.tag) card.append(el('span', 'pick-tag', c.tag));
      card.append(el('strong', 'pick-name', c.name), el('span', 'pick-desc', c.desc));
      card.addEventListener('click', () => {
        if (done) return;
        done = true;
        card.classList.add('chosen');
        row.classList.add('decided');
        setTimeout(() => {
          root.hidden = true;
          root.replaceChildren();
          resolve(i);
        }, 750);
      });
      row.append(card);
    });
    box.append(h, p, row);
    root.replaceChildren(box);
  });
}

function el(tag: string, cls: string, text: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
}
