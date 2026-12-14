import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Board } from './board';
import { Game, type Director } from './game';
import { ALL_PARTS } from './parts';
import { Run } from './shop';
import { SKILL, SkillRunner, skillStats, type CharId, type StartId } from './skills';
vi.mock('./tuning', async (orig) => ({ ...(await orig<typeof import('./tuning')>()), LOAD_BONUS: 0, LOAD_PENALTY: 0 }));

beforeAll(() => {
  (globalThis as unknown as { window: object }).window = { devicePixelRatio: 1 };
});

const at = (r: number, c: number) => ({ r, c });

class Field implements Director {
  placed = false;
  constructor(private spots: { x: number; y: number; hp: number }[]) {}
  update(_dt: number, game: Game): void {
    if (this.placed) return;
    this.placed = true;
    for (const s of this.spots) game.addFoe('t', s.x, s.y, 13, s.hp);
  }
  drawFoe(): void {}
}

const SKILL_ID: Record<CharId, string> = { turret: 'sk-turret', parry: 'sk-parry', charge: 'sk-charge' };

// 플레이어는 (200, 300)에 서 있다. 타이머(1,0) → 와이어 없음, 스킬 칸 (0,0).
function setup(char: CharId, start: StartId, spots: { x: number; y: number; hp: number }[], skillWire: [number, number, string][] = []) {
  const board = new Board(5, 5);
  board.set(1, 0, 'in-timer');
  board.set(0, 0, SKILL_ID[char]);
  for (const [r, c, id] of skillWire) board.set(r, c, id);
  board.setWire(at(0, 0), skillWire.map(([r, c]) => at(r, c)));
  const canvas = {
    width: 0,
    height: 0,
    getBoundingClientRect: () => ({ width: 1000, height: 600 }),
    getContext: () => ({ setTransform() {} }),
  } as unknown as HTMLCanvasElement;
  const game = new Game(canvas, { move: () => ({ x: 0, y: 0 }), joy: null, joyRadius: 50 } as never, board, new Field(spots));
  game.showDamage = false;
  game.player.x = 200;
  game.player.y = 300;
  game.skill = new SkillRunner(char, start, board);
  return { game, board, skill: game.skill };
}

const run = (game: Game, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) game.update(1 / 60);
};

describe('skill cell on the board', () => {
  it('wires at most 3 cells, has no load and ignores form parts', () => {
    const board = new Board(5, 5);
    board.set(0, 0, 'sk-parry');
    board.set(0, 1, 'laser');
    board.set(0, 2, 'power');
    board.set(0, 3, 'power');
    board.set(0, 4, 'power');
    expect(board.setWire(at(0, 0), [at(0, 1), at(0, 2), at(0, 3)])).toBe(true);
    expect(board.setWire(at(0, 0), [at(0, 1), at(0, 2), at(0, 3), at(0, 4)])).toBe(false);
    expect(board.isOff(at(0, 1))).toBe(true);
    expect(board.loadOf(at(0, 0)).mul).toBe(1);
    expect(board.inputs()).toEqual([]);
    // 공격력 +3 두 개: 피해 10 → 16.
    expect(skillStats(board)!.power).toBeCloseTo(1.6);
  });

  it('cannot be sold, upgraded, converted or bought', () => {
    const board = new Board(5, 5);
    board.set(0, 0, 'sk-turret');
    const r = new Run();
    r.gold = 999;
    expect(r.sellAt('sk-turret', board, at(0, 0))).toBe(false);
    expect(r.upgrade('sk-turret', board, at(0, 0))).toBe(false);
    expect(r.convert('sk-turret', board, at(0, 0))).toBe(null);
    expect(board.get(0, 0)?.id).toBe('sk-turret');
    expect(ALL_PARTS.some((p) => p.kind === 'skill')).toBe(false);
  });
});

describe('parry', () => {
  it('blocks bullets during the window and takes no damage', () => {
    const { game, skill } = setup('parry', 'long', []);
    run(game, 0.1);
    skill.use(game, null);
    game.shootAtPlayer(240, 300, Math.PI, 600, 10);
    run(game, 0.2);
    expect(game.hp).toBe(game.maxHp);
    expect(game.enemyBullets.length).toBe(0);
    expect(skill.parried).toBe(true);
  });

  it('gets hit after the window ends', () => {
    const { game, skill } = setup('parry', 'long', []);
    run(game, 0.1);
    skill.use(game, null);
    run(game, 1);
    game.shootAtPlayer(240, 300, Math.PI, 600, 10);
    run(game, 0.2);
    expect(game.hp).toBeLessThan(game.maxHp);
  });

  it('swings around the player for damage, counter signal does not but fires every input on success', () => {
    const a = setup('parry', 'blade', [{ x: 240, y: 300, hp: 1e6 }]);
    run(a.game, 0.05);
    const before = a.game.foes[0].hp;
    a.skill.use(a.game, null);
    expect(before - a.game.foes[0].hp).toBeCloseTo(10 * SKILL.blade.damage);

    const b = setup('parry', 'counter', [{ x: 240, y: 300, hp: 1e6 }]);
    run(b.game, 0.05);
    const hp0 = b.game.foes[0].hp;
    b.skill.use(b.game, null);
    expect(b.game.foes[0].hp).toBe(hp0);
    b.game.shootAtPlayer(230, 300, Math.PI, 600, 10);
    run(b.game, 0.3);
    // 반격 신호: 타이머가 바로 한 번 발동해 적을 맞힌다.
    expect(b.game.foes[0].hp).toBeLessThan(hp0);
  });

  it('range on the skill wire lengthens the block window up to a cap', () => {
    const plain = setup('parry', 'long', []);
    const longer = setup('parry', 'long', [], [[0, 1, 'long']]);
    plain.skill.use(plain.game, null);
    longer.skill.use(longer.game, null);
    expect(longer.skill.parryLeft).toBeGreaterThan(plain.skill.parryLeft);
    expect(longer.skill.parryLeft).toBeLessThanOrEqual(SKILL.long.windowMax);
  });
});

describe('turret', () => {
  it('the body does not shoot; the board fires from a placed turret', () => {
    const { game, skill } = setup('turret', 'armored', [{ x: 520, y: 300, hp: 1e6 }]);
    run(game, 2);
    expect(game.foes[0].hp).toBe(1e6);
    skill.use(game, { x: 420, y: 300 });
    expect(skill.turrets.length).toBe(1);
    run(game, 2);
    expect(game.foes[0].hp).toBeLessThan(1e6);
  });

  it('keeps at most two turrets and enemy bullets damage them', () => {
    const { game, skill } = setup('turret', 'evasive', []);
    run(game, 0.05);
    for (let i = 0; i < 3; i++) {
      skill.charges = 1;
      skill.use(game, { x: 300 + i * 40, y: 200 });
    }
    expect(skill.turrets.length).toBe(SKILL.turret.max);
    const t = skill.turrets[0];
    const hp = t.hp;
    game.shootAtPlayer(t.x - 30, t.y, 0, 600, 10);
    run(game, 0.1);
    expect(t.hp).toBeLessThan(hp);
    expect(game.hp).toBe(game.maxHp);
  });

  it('self-destruct drone rolls into an enemy and explodes', () => {
    const { game, skill } = setup('turret', 'drone', [{ x: 500, y: 300, hp: 1e6 }]);
    run(game, 0.05);
    skill.use(game, { x: 300, y: 300 });
    run(game, SKILL.drone.fuse + 2);
    expect(skill.turrets.length).toBe(0);
    expect(1e6 - game.foes[0].hp).toBeGreaterThanOrEqual(10 * SKILL.drone.coef);
  });
});

describe('charge', () => {
  it('stores activations instead of firing and releases them at once', () => {
    const { game, skill } = setup('charge', 'volley', [{ x: 400, y: 300, hp: 1e6 }]);
    run(game, 3.05);
    expect(game.foes[0].hp).toBe(1e6);
    expect(skill.stored.length).toBe(3);
    skill.use(game, { x: 400, y: 300 });
    expect(skill.stored.length).toBe(0);
    run(game, 0.8);
    // 3발 × 10 × (1 + 2 × 6%).
    expect(1e6 - game.foes[0].hp).toBeCloseTo(30 * (1 + 2 * SKILL.volley.per), 0);
  });

  it('fires normally once the store is full', () => {
    const { game, skill } = setup('charge', 'volley', [{ x: 400, y: 300, hp: 1e6 }]);
    run(game, SKILL.charge.limit + 2.5);
    expect(skill.stored.length).toBe(SKILL.charge.limit);
    expect(game.foes[0].hp).toBeLessThan(1e6);
  });

  it('beam: activations fill the gauge, the beam hits along the aimed line', () => {
    const { game, skill } = setup('charge', 'beam', [{ x: 400, y: 300, hp: 1e6 }]);
    run(game, 2.05);
    expect(game.foes[0].hp).toBe(1e6);
    expect(Math.floor(skill.gauge)).toBe(2);
    skill.use(game, { x: 400, y: 300 });
    run(game, 1);
    expect(1e6 - game.foes[0].hp).toBeCloseTo(SKILL.beam.dps * 2 * SKILL.beam.time, -1);
  });

  it('boost: fires as usual and the release speeds up the board', () => {
    const { game, skill } = setup('charge', 'boost', [{ x: 400, y: 300, hp: 1e6 }]);
    run(game, 4.05);
    expect(game.foes[0].hp).toBeLessThan(1e6);
    expect(skill.gauge).toBeCloseTo(4 * SKILL.boost.gain);
    expect(skill.use(game, null)).toBe(true);
    expect(skill.rateMul()).toBeCloseTo(1 / (1 + 2 * SKILL.boost.per));
  });
});
