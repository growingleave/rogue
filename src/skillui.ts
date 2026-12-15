// 스킬 버튼: 폰은 오른쪽 아래 버튼(짧게 누르면 자동 조준, 끌면 조준선, 버튼으로 되돌려 떼면 취소).
// 크롬북·PC는 스페이스나 E를 누르고 있는 동안 마우스로 겨누고, 떼면 쓴다(Esc는 취소).
// 광선(hold)은 누르는 순간 쏘기 시작해 누르고 있는 동안 방향을 돌리고(PC는 마우스, 폰은 버튼을 끈 쪽), 떼면 멈춘다.
import type { Game, Pos } from './game';
import { UP } from './skills';

const RECALL_HOLD = UP.recall.hold;

const DEAD = 26;
// 버튼에서 끈 거리(px)를 월드 거리로 늘리는 배수(지점 조준).
const DRAG_REACH = 3;

export function mountSkillButton(btn: HTMLButtonElement, canvas: HTMLCanvasElement, game: Game, active: () => boolean): () => void {
  const icon = btn.querySelector('.skill-icon') as HTMLElement;
  const text = btn.querySelector('.skill-text') as HTMLElement;
  let mouse: { x: number; y: number } | null = null;
  let keyAim = false;
  let keyHold = false;

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const rect = canvas.getBoundingClientRect();
    mouse = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  });
  canvas.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') mouse = null;
  });
  const mouseWorld = (): Pos | null => (mouse ? game.toWorld(mouse.x, mouse.y) : null);

  const isKey = (e: KeyboardEvent) => e.code === 'Space' || e.code === 'KeyE';
  window.addEventListener('keydown', (e) => {
    if (!game.skill || !active()) return;
    if (e.code === 'Escape' && keyAim) {
      keyAim = false;
      game.skill.preview = null;
      return;
    }
    // 회수 강화: R로 가장 가까운 포탑을 거둬들인다.
    if (e.code === 'KeyR' && !e.repeat) {
      game.skill.recall(game);
      return;
    }
    if (!isKey(e) || e.repeat) return;
    e.preventDefault();
    if (game.skill.aim === 'hold') {
      keyHold = game.skill.use(game, mouseWorld());
      return;
    }
    keyAim = true;
  });
  window.addEventListener('keyup', (e) => {
    if (isKey(e) && keyHold) {
      e.preventDefault();
      keyHold = false;
      game.skill?.stopBeam();
      return;
    }
    if (!isKey(e) || !keyAim) return;
    e.preventDefault();
    keyAim = false;
    if (!game.skill || !active()) return;
    game.skill.use(game, mouseWorld());
  });

  let drag: { id: number; ox: number; oy: number; aiming: boolean; dx: number; dy: number; t: number; hold: boolean } | null = null;
  const dragAim = (): Pos | null => {
    if (!drag || !game.skill) return null;
    const len = Math.hypot(drag.dx, drag.dy);
    if (len < DEAD) return null;
    const p = game.player;
    const k = game.skill.aim === 'point' ? DRAG_REACH / game.zoom : 100 / len;
    return { x: p.x + drag.dx * k, y: p.y + drag.dy * k };
  };
  btn.addEventListener('pointerdown', (e) => {
    if (drag || !game.skill || !active()) return;
    e.preventDefault();
    e.stopPropagation();
    const r = btn.getBoundingClientRect();
    drag = { id: e.pointerId, ox: r.left + r.width / 2, oy: r.top + r.height / 2, aiming: false, dx: 0, dy: 0, t: performance.now(), hold: false };
    btn.setPointerCapture(e.pointerId);
    // 광선: 누르는 순간 쏘기 시작한다(처음 방향은 가장 가까운 적, 끌면 그쪽으로 돈다).
    if (game.skill.aim === 'hold') drag.hold = game.skill.use(game, null);
  });
  btn.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId || !game.skill) return;
    drag.dx = e.clientX - drag.ox;
    drag.dy = e.clientY - drag.oy;
    if (drag.hold || game.skill.aim === 'hold') return;
    if (Math.hypot(drag.dx, drag.dy) >= DEAD && game.skill.aim !== 'none') drag.aiming = true;
    btn.classList.toggle('cancel', drag.aiming && Math.hypot(drag.dx, drag.dy) < DEAD);
  });
  const end = (e: PointerEvent, cancel: boolean) => {
    if (drag?.id !== e.pointerId) return;
    const d = drag;
    const at = dragAim();
    drag = null;
    btn.classList.remove('cancel');
    if (!game.skill) return;
    game.skill.preview = null;
    game.skill.aimPoint = null;
    if (game.skill.aim === 'hold') {
      game.skill.stopBeam();
      return;
    }
    if (cancel || !active()) return;
    // 끌었다가 버튼으로 되돌려 떼면 취소.
    if (d.aiming && !at) return;
    // 회수 강화: 끌지 않고 길게 누르면 가장 가까운 포탑을 거둬들인다.
    if (!d.aiming && performance.now() - d.t >= RECALL_HOLD * 1000 && game.skill.recall(game)) return;
    game.skill.use(game, d.aiming ? at : null);
  };
  btn.addEventListener('pointerup', (e) => end(e, false));
  btn.addEventListener('pointercancel', (e) => end(e, true));

  // 매 프레임: 조준 미리보기와 버튼 표시(쿨타임·저장 수).
  return () => {
    const s = game.skill;
    if (!s) return;
    if (drag?.aiming) s.preview = dragAim();
    else if (keyAim) s.preview = mouseWorld() ?? game.player;
    // 광선은 쏘는 동안 마우스(또는 버튼을 끈 쪽)로 돈다. 겨누지 않으면 방향을 그대로 둔다.
    s.aimPoint = drag ? (drag.hold ? dragAim() : null) : keyHold ? mouseWorld() : null;
    if (keyHold && s.beamLeft <= 0) keyHold = false;
    const h = s.hud();
    btn.style.setProperty('--wait', `${Math.max(0, Math.min(1, h.wait))}`);
    btn.classList.toggle('ready', h.ready);
    if (text.textContent !== h.text) text.textContent = h.text;
    if (!icon.textContent) icon.textContent = s.char === 'turret' ? '▣' : s.char === 'parry' ? '⛉' : '⚡';
  };
}
