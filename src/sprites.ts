// 주인공 사이보그 스프라이트(public/images/characters/player/cyborg-walk-attack.png, 설명은 같은 폴더의 json·README).
// 브라우저에서만 불러온다. 화면 없이 도는 테스트·측정에서는 그림 없이 원으로 그린다.

export const PLAYER_SHEET = {
  src: 'images/characters/player/cyborg-walk-attack.png',
  frame: 362,
  columns: 6,
  walk: { start: 0, count: 6, fps: 8 },
  attack: { start: 6, count: 6, fps: 10 },
  // 프레임 안에서 몸의 가운데와 몸 높이(px). 이 점을 플레이어 위치에 맞추고, 몸 높이를 아래 표시 높이로 줄여 그린다.
  centerX: 188,
  centerY: 172,
  bodyHeight: 283,
  footY: 314,
};

// 화면에 그리는 몸 높이(px, 임시값). 판정 원(반지름 12px)과는 따로다.
export const PLAYER_DRAW_HEIGHT = 60;

let sheet: HTMLCanvasElement | null = null;

// 생성된 시안이라 가장자리에 옅은 반투명 픽셀이 남아 있어, 불러올 때 아주 옅은 픽셀은 지운다.
export function loadPlayerSheet(): void {
  if (sheet || typeof Image === 'undefined' || typeof document === 'undefined') return;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d');
    if (!g) return;
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, c.width, c.height);
    for (let i = 3; i < data.data.length; i += 4) if (data.data[i] < 40) data.data[i] = 0;
    g.putImageData(data, 0, 0);
    sheet = c;
  };
  img.src = `${import.meta.env.BASE_URL}${PLAYER_SHEET.src}`;
}

export function playerSheet(): HTMLCanvasElement | null {
  return sheet;
}
