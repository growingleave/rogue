// 주인공 사이보그 스프라이트(public/images/characters/player/, 설명은 같은 폴더의 json·README·CHARACTER_SPEC).
// 브라우저에서만 불러온다. 화면 없이 도는 테스트·측정에서는 그림 없이 원으로 그린다.

export interface Sheet {
  src: string;
  frame: number;
  columns: number;
  // 프레임 안에서 몸의 가운데와 몸 높이·발끝(px). 이 점을 플레이어 위치에 맞추고, 몸 높이를 아래 표시 높이로 맞춰 그린다.
  centerX: number;
  centerY: number;
  bodyHeight: number;
  footY: number;
}

// 걷기: 12프레임 보행 시안(cyborg-walk-12-v2.png). 행 우선 0~11, 12fps 반복.
export const WALK_SHEET: Sheet & { walk: { start: number; count: number; fps: number } } = {
  src: 'images/characters/player/cyborg-walk-12-v2.png',
  frame: 362,
  columns: 6,
  centerX: 197,
  centerY: 170,
  bodyHeight: 326,
  footY: 333,
  walk: { start: 0, count: 12, fps: 12 },
};

// 공격·서 있기: 기존 시트(cyborg-walk-attack.png)의 둘째 행. 첫 행(옛 걷기)은 더 쓰지 않는다.
export const ACTION_SHEET: Sheet & { attack: { start: number; count: number; fps: number } } = {
  src: 'images/characters/player/cyborg-walk-attack.png',
  frame: 362,
  columns: 6,
  centerX: 188,
  centerY: 172,
  bodyHeight: 283,
  footY: 314,
  attack: { start: 6, count: 6, fps: 10 },
};

// 화면에 그리는 몸 높이(px, 임시값). 판정 원(반지름 12px)과는 따로다.
export const PLAYER_DRAW_HEIGHT = 60;

const loaded = new Map<string, HTMLCanvasElement>();
const loading = new Set<string>();

// 생성된 시안이라 가장자리에 옅은 반투명 픽셀이 남아 있어, 불러올 때 아주 옅은 픽셀은 지운다.
function load(sheet: Sheet): void {
  if (loaded.has(sheet.src) || loading.has(sheet.src)) return;
  if (typeof Image === 'undefined' || typeof document === 'undefined') return;
  loading.add(sheet.src);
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
    loaded.set(sheet.src, c);
  };
  img.src = `${import.meta.env.BASE_URL}${sheet.src}`;
}

export function loadPlayerSheets(): void {
  load(WALK_SHEET);
  load(ACTION_SHEET);
}

export function sheetImage(sheet: Sheet): HTMLCanvasElement | null {
  return loaded.get(sheet.src) ?? null;
}
