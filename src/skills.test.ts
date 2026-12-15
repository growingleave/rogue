import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Board, intervalOf } from './board';
import { Game, type Director } from './game';
import { ALL_PARTS } from './parts';
import { Run } from './shop';
import { CANDIDATE_UPS, POOL, SKILL, SkillRunner, UP, UPGRADES, skillLines, skillStats, type CharId, type StartId, type UpId } from './skills';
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
function setup(char: CharId, start: StartId | null, spots: { x: number; y: number; hp: number }[], skillWire: [number, number, string][] = []) {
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

  it('using it alone does no damage; a parry swings back (counter) and reflects the bullet', () => {
    const a = setup('parry', 'blade', [{ x: 240, y: 300, hp: 1e6 }]);
    run(a.game, 0.05);
    const before = a.game.foes[0].hp;
    a.skill.use(a.game, null);
    expect(a.game.foes[0].hp).toBe(before);
    // 날 세우기: 몸통 박치기를 막아도 성공 → 반격 휘두르기.
    a.game.hurtPlayer(5);
    expect(before - a.game.foes[0].hp).toBeCloseTo(10 * SKILL.blade.damage);

    // 막은 탄은 왔던 쪽으로 튕겨 나가 맞힌다(적은 휘두르기 범위 밖).
    const r = setup('parry', 'counter', [{ x: 500, y: 300, hp: 1e6 }]);
    run(r.game, 0.05);
    r.skill.use(r.game, null);
    r.game.shootAtPlayer(260, 300, Math.PI, 300, 10);
    run(r.game, 0.05);
    expect(r.skill.reflected.length).toBe(1);
    expect(r.skill.reflected[0].vx).toBeGreaterThan(0);
    const hpR = r.game.foes[0].hp;
    run(r.game, 1);
    expect(r.skill.reflected.length).toBe(0);
    expect(r.game.foes[0].hp).toBeLessThan(hpR);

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

  it('every turret fires on each activation', () => {
    const { game, skill } = setup('turret', 'armored', [{ x: 400, y: 300, hp: 1e6 }]);
    run(game, 0.05);
    expect(game.fire(at(1, 0))).toBe(false);
    for (const x of [250, 300]) {
      skill.charges = 1;
      skill.use(game, { x, y: 250 });
    }
    const shots = () => (game as unknown as { volley: number }).volley;
    const n0 = shots();
    expect(game.fire(at(1, 0))).toBe(true);
    expect(shots() - n0).toBe(2);
  });

  it('evasive turret walks back toward a far enemy instead of drifting out of range', () => {
    const { game, skill } = setup('turret', 'evasive', [{ x: 900, y: 300, hp: 1e6 }]);
    run(game, 0.05);
    skill.use(game, { x: 300, y: 300 });
    const x0 = skill.turrets[0].x;
    run(game, 1);
    expect(skill.turrets[0].x).toBeGreaterThan(x0 + SKILL.evasive.speed * 0.8);
  });

  it('overload turret: faster board, drains its own hp and explodes when empty', () => {
    const { game, skill } = setup('turret', 'overload', [{ x: 330, y: 300, hp: 1e6 }]);
    run(game, 0.05);
    skill.use(game, { x: 300, y: 300 });
    // 체력이 가득하면 빨라지지 않고, 닳을수록 빨라진다.
    expect(skill.rateMul(game)).toBeCloseTo(1);
    const t = skill.turrets[0];
    const hurts = game.hurts;
    run(game, 1);
    const used = 1 - t.hp / t.maxHp;
    expect(skill.rateMul(game)).toBeCloseTo(1 / (1 + SKILL.overload.rate * used));
    t.hp = t.maxHp * 0.1;
    expect(skill.rateMul(game)).toBeCloseTo(1 / (1 + SKILL.overload.rate * 0.9));
    t.hp = t.maxHp * (1 - used);
    expect(t.hp).toBeLessThan(t.maxHp * (1 - SKILL.overload.drain * 0.9));
    // 닳는 체력은 피격으로 치지 않는다.
    expect(game.hurts).toBe(hurts);
    const before = game.foes[0].hp;
    run(game, 1 / SKILL.overload.drain);
    expect(skill.turrets.length).toBe(0);
    expect(skill.rateMul(game)).toBe(1);
    expect(before - game.foes[0].hp).toBeGreaterThanOrEqual(10 * SKILL.overload.coef);
  });

  it('stores up to two placements, full at the start of a fight', () => {
    const { game, skill } = setup('turret', 'evasive', []);
    run(game, 0.05);
    expect(skill.charges).toBe(SKILL.turret.charges);
    expect(skill.use(game, { x: 300, y: 300 })).toBe(true);
    expect(skill.use(game, { x: 300, y: 250 })).toBe(true);
    expect(skill.use(game, { x: 300, y: 200 })).toBe(false);
    expect(skill.cooldown).toBeCloseTo(SKILL.turret.cooldown);
    run(game, SKILL.turret.cooldown * 2 + 0.1);
    expect(skill.charges).toBe(2);
  });

  it('electric field hurts enemies around a turret', () => {
    const { game, skill } = setup('turret', 'armored', [
      { x: 360, y: 300, hp: 1e6 },
      { x: 600, y: 300, hp: 1e6 },
    ]);
    skill.addUpgrade('field');
    run(game, 0.05);
    skill.use(game, { x: 300, y: 300 });
    const near = game.foes[0].hp;
    const far = game.foes[1].hp;
    run(game, 1);
    expect(near - game.foes[0].hp).toBeGreaterThan(0);
    expect(game.foes[1].hp).toBe(far);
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

  it('volley splits the stored shots among the nearest enemies (useful when surrounded)', () => {
    const { game, skill } = setup('charge', 'volley', [
      { x: 350, y: 300, hp: 1e6 },
      { x: 50, y: 300, hp: 1e6 },
      { x: 200, y: 150, hp: 1e6 },
    ]);
    run(game, 4.05);
    expect(skill.stored.length).toBe(4);
    skill.use(game, null);
    game.update(1 / 60);
    const shots = (game as unknown as { projectiles: { vx: number; vy: number }[] }).projectiles;
    const dirs = shots.map((p) => Math.round(Math.atan2(p.vy, p.vx) * 100) / 100);
    // 오른쪽·왼쪽·위 셋 모두로 나가고, 넷째 발은 다시 가장 가까운 적에게.
    expect(new Set(dirs).size).toBe(3);
    run(game, 1);
    expect(game.foes.every((f) => f.hp < 1e6)).toBe(true);
  });

  it('before the start direction is picked, charge stores and splits shots like volley but without the per-shot bonus', () => {
    const hit = (start: StartId | null) => {
      const { game, skill } = setup('charge', start, [{ x: 350, y: 300, hp: 1e6 }]);
      run(game, 4.05);
      expect(skill.stored.length).toBe(4);
      expect(skill.use(game, null)).toBe(true);
      run(game, 1);
      return 1e6 - game.foes[0].hp;
    };
    const base = hit(null);
    expect(base).toBeGreaterThan(0);
    expect(hit('volley') / base).toBeCloseTo(1 + SKILL.volley.per * 3, 1);
  });

  it('with no start yet each character uses its base aim, and picking a start later changes it', () => {
    expect(setup('turret', null, []).skill.aim).toBe('point');
    expect(setup('parry', null, []).skill.aim).toBe('none');
    const { skill, board } = setup('charge', null, []);
    expect(skill.aim).toBe('none');
    expect(skillLines(board, skill)[0]).toContain('아직 없음');
    skill.setStart('beam');
    expect(skill.aim).toBe('hold');
    expect(skillLines(board, skill)[0]).toContain('광선 변환');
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

  it('beam: fires while held, roots the player, keeps the rest of the gauge when let go, and steers only by aim', () => {
    const { game, skill } = setup('charge', 'beam', [{ x: 600, y: 300, hp: 1e6 }]);
    run(game, 4.05);
    // 오른쪽으로 걸으려 해도 쏘는 동안은 제자리.
    (game as unknown as { input: { move: () => { x: number; y: number } } }).input.move = () => ({ x: 1, y: 0 });
    const x0 = game.player.x;
    const g0 = skill.gauge;
    expect(skill.use(game, { x: game.player.x, y: game.player.y - 100 })).toBe(true);
    expect(skill.rooted).toBe(true);
    // 겨누지 않으면 방향 그대로(자동 조준 아님).
    skill.aimPoint = null;
    run(game, 0.3);
    expect(game.player.x).toBe(x0);
    expect(skill.beamAngle).toBeCloseTo(-Math.PI / 2);
    // 겨누면 그쪽으로 돈다.
    skill.aimPoint = { x: game.player.x + 100, y: game.player.y };
    run(game, 0.3);
    expect(skill.beamAngle).toBeCloseTo(0, 1);
    skill.stopBeam();
    expect(skill.rooted).toBe(false);
    expect(skill.gauge).toBeCloseTo(g0 - 0.6 / SKILL.beam.time, 0);
    expect(skill.gauge).toBeGreaterThan(0);
  });

  it('using the charge skill gives a short board damage buff', () => {
    const { game, skill } = setup('charge', 'volley', [{ x: 400, y: 300, hp: 1e6 }]);
    run(game, 1.05);
    skill.use(game, null);
    const a = { damage: 10 } as never as import('./board').AttackSpec;
    skill.modify(a);
    expect(a.damage).toBeCloseTo(10 * (1 + SKILL.chargeBuff.damage));
    run(game, SKILL.chargeBuff.time + 0.1);
    const b = { damage: 10 } as never as import('./board').AttackSpec;
    skill.modify(b);
    expect(b.damage).toBe(10);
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

describe('skill upgrades', () => {
  const up = (char: CharId, start: StartId, ids: UpId[], spots: { x: number; y: number; hp: number }[] = [], wire: [number, number, string][] = []) => {
    const t = setup(char, start, spots, wire);
    for (const id of ids) t.skill.addUpgrade(id);
    return t;
  };

  it('offers 3 unowned upgrades of the character and every pool entry works on its own', () => {
    const { skill } = up('parry', 'long', ['double']);
    const offers = skill.offer(3, () => 0);
    expect(offers.length).toBe(3);
    expect(offers.some((u) => u.id === 'double')).toBe(false);
    expect(offers.every((u) => UPGRADES.parry.includes(u))).toBe(true);
    // 확정한 강화만: 포탑 6(어그로는 기본 패시브로, 전기장 추가) + 패링 6 + 충전 6. 후보는 나오지 않는다.
    expect(POOL('turret').length + POOL('parry').length + POOL('charge').length).toBe(18);
    for (const c of ['turret', 'charge'] as CharId[]) {
      const sk = setup(c, c === 'turret' ? 'armored' : 'volley', []).skill;
      expect(sk.offer(99).some((u) => CANDIDATE_UPS.has(u.id))).toBe(false);
    }
  });

  // ---- 포탑 ----
  it('entrench, close call and escort speed up the board while turrets stand', () => {
    const plain = up('turret', 'armored', []);
    const ups = up('turret', 'armored', ['entrench', 'escort', 'closecall']);
    for (const t of [plain, ups]) {
      run(t.game, 0.05);
      t.skill.use(t.game, { x: 220, y: 300 });
      run(t.game, 5);
    }
    expect(plain.skill.rateMul(plain.game)).toBe(1);
    // 진지 구축 최대 + 호위 거리 거의 최대(포탑이 바로 옆).
    expect(ups.skill.rateMul(ups.game)).toBeCloseTo(1 / (1 + UP.entrench.max + UP.escort.rate), 2);
  });

  it('repair heals nearby turrets; graze repair heals on grazes', () => {
    const { game, skill } = up('turret', 'armored', ['repair', 'grazefix']);
    run(game, 0.05);
    skill.use(game, { x: 260, y: 300 });
    const t = skill.turrets[0];
    t.hp = 10;
    run(game, 1);
    expect(t.hp).toBeCloseTo(10 + UP.repair.heal, 0);
    const hp = t.hp;
    game.player.x = 900;
    game.shootAtPlayer(t.x - 60, t.y + 30, 0, 400, 5);
    run(game, 0.3);
    expect(t.hp).toBeCloseTo(hp + UP.grazefix.heal, 0);
  });

  it('rebuild cuts the cooldown when a turret breaks', () => {
    const { game, skill } = up('turret', 'armored', ['rebuild']);
    run(game, 0.05);
    skill.use(game, { x: 300, y: 300 });
    const before = skill.cooldown;
    skill.turrets[0].hp = 1;
    game.shootAtPlayer(skill.turrets[0].x - 30, 300, 0, 600, 10);
    run(game, 0.1);
    expect(skill.turrets.length).toBe(0);
    expect(skill.cooldown).toBeLessThan(before - UP.rebuild.cut + 0.2);
  });

  it('aggro is a basic turret passive: enemies near a turret chase it instead of the player', () => {
    const { game, skill } = up('turret', 'armored', [], [{ x: 500, y: 300, hp: 1e6 }]);
    run(game, 0.05);
    skill.use(game, { x: 420, y: 300 });
    expect(game.chaseTarget(game.foes[0])).toBe(skill.turrets[0]);
    game.foes[0].x = 900;
    expect(game.chaseTarget(game.foes[0])).toBe(game.player);
  });

  it('turret expansion: one more turret, less hp', () => {
    const a = up('turret', 'armored', []);
    const { game, skill } = up('turret', 'armored', ['expand']);
    const s = skill.stats()!;
    expect(skill.turretHp(s)).toBeCloseTo(a.skill.turretHp(s) * UP.expand.hp);
    run(game, 0.05);
    for (let i = 0; i < 4; i++) {
      skill.charges = 1;
      skill.use(game, { x: 300 + i * 30, y: 300 });
    }
    expect(skill.turrets.length).toBe(SKILL.turret.max + UP.expand.max);
  });

  it('light turret: shorter cooldown, less hp', () => {
    const a = up('turret', 'armored', []);
    const b = up('turret', 'armored', ['light']);
    const s = a.skill.stats()!;
    expect(b.skill.fullCooldown(s)).toBeCloseTo(a.skill.fullCooldown(s) * UP.light.cooldown);
    expect(b.skill.turretHp(s)).toBeCloseTo(a.skill.turretHp(s) * UP.light.hp);
  });

  it('link line between two turrets hurts enemies on it', () => {
    // 판에서 타이머를 빼서 연결선 피해만 잰다.
    const { game, skill, board } = up('turret', 'armored', ['link'], [{ x: 330, y: 300, hp: 1e6 }]);
    board.set(1, 0, null);
    run(game, 0.05);
    skill.use(game, { x: 330, y: 200 });
    skill.charges = 1;
    skill.use(game, { x: 330, y: 400 });
    const hp0 = game.foes[0].hp;
    run(game, 1);
    expect(hp0 - game.foes[0].hp).toBeCloseTo(UP.link.dps, -1);
  });

  it('install shock pushes and stuns enemies', () => {
    const { game, skill } = up('turret', 'armored', ['shockwave'], [{ x: 420, y: 300, hp: 1e6 }]);
    run(game, 0.05);
    skill.use(game, { x: 400, y: 300 });
    expect(game.foes[0].x).toBeGreaterThan(470);
    expect(game.foes[0].stunUntil).toBeGreaterThan(game.time);
  });

  it('recall removes the nearest turret and refunds cooldown', () => {
    const { game, skill } = up('turret', 'armored', ['recall']);
    run(game, 0.05);
    skill.use(game, { x: 300, y: 300 });
    const cd = skill.cooldown;
    expect(skill.recall(game)).toBe(true);
    expect(skill.turrets.length).toBe(0);
    expect(skill.cooldown).toBeCloseTo(Math.max(0, cd - skill.fullCooldown(skill.stats()!) * UP.recall.refund));
  });

  // ---- 패링 ----
  it('double impact counts a parry as 2 hurts; momentum raises board damage', () => {
    const { game, skill } = up('parry', 'long', ['double', 'momentum'], [{ x: 420, y: 300, hp: 1e6 }]);
    run(game, 0.05);
    skill.use(game, null);
    game.shootAtPlayer(230, 300, Math.PI, 600, 10);
    run(game, 0.05);
    expect(skill.momentumLeft).toBeGreaterThan(0);
    const a = { damage: 10 } as never as import('./board').AttackSpec;
    skill.modify(a);
    expect(a.damage).toBeCloseTo(10 * (1 + UP.momentum.damage));
  });

  it('absorb turns blocked damage into a shield that soaks later hits', () => {
    const { game, skill } = up('parry', 'long', ['absorb']);
    run(game, 0.05);
    skill.use(game, null);
    game.shootAtPlayer(230, 300, Math.PI, 600, 20);
    run(game, 0.05);
    expect(skill.shield).toBeCloseTo(10);
    run(game, 1);
    game.hurtPlayer(6);
    expect(game.hp).toBe(game.maxHp);
    expect(skill.shield).toBeCloseTo(4);
  });

  it('auto parry blocks one hit every few seconds', () => {
    const { game, skill } = up('parry', 'long', ['autoparry']);
    run(game, 0.05);
    game.hurtPlayer(10);
    expect(game.hp).toBe(game.maxHp);
    expect(skill.autoCd).toBeGreaterThan(0);
    game.hurtPlayer(10);
    expect(game.hp).toBe(game.maxHp - 10);
  });

  it('blade / beam wiring lets the skill wire reach 6 cells', () => {
    const { board, skill } = up('parry', 'long', []);
    const path = [at(0, 1), at(0, 2), at(0, 3), at(0, 4)];
    expect(board.setWire(at(0, 0), path)).toBe(false);
    skill.addUpgrade('bladewire');
    expect(board.setWire(at(0, 0), path)).toBe(true);
  });

  it('combo: using it again soon hits harder', () => {
    const { game, skill } = up('parry', 'blade', ['combo'], [{ x: 240, y: 300, hp: 1e6 }]);
    run(game, 0.05);
    skill.use(game, null);
    game.hurtPlayer(1);
    const first = 1e6 - game.foes[0].hp;
    run(game, 2);
    const hp = game.foes[0].hp;
    skill.use(game, null);
    game.hurtPlayer(1);
    expect(hp - game.foes[0].hp).toBeCloseTo(first * (1 + UP.combo.per));
  });

  // ---- 충전 ----
  it('capacity raises the limit and release damage; fixed output adds damage per shot', () => {
    const { game, skill } = up('charge', 'volley', ['capacity', 'fixed'], [{ x: 400, y: 300, hp: 1e6 }]);
    expect(skill.limit(skill.stats()!)).toBe(SKILL.charge.limit + UP.capacity.limit);
    run(game, 1.05);
    skill.use(game, { x: 400, y: 300 });
    run(game, 0.8);
    expect(1e6 - game.foes[0].hp).toBeCloseTo(10 * (1 + UP.capacity.damage) + UP.fixed.shot, 0);
  });

  it('recoil pushes enemies and gives short invulnerability; cool shield gives a shield', () => {
    const { game, skill } = up('charge', 'boost', ['recoil', 'coolshield'], [{ x: 250, y: 300, hp: 1e6 }]);
    run(game, 2.05);
    const n = skill.amount();
    skill.use(game, null);
    expect(game.invuln).toBeGreaterThan(0);
    expect(game.foes[0].x).toBeGreaterThan(300);
    expect(skill.shield).toBeCloseTo(n * UP.coolshield.per);
  });

  it('stacking boost raises board rate for the rest of the fight', () => {
    const { game, skill } = up('charge', 'volley', ['stackboost']);
    run(game, 1.05);
    skill.use(game, null);
    expect(skill.rateMul()).toBeCloseTo(1 / (1 + UP.stackboost.per));
    skill.reset();
    expect(skill.rateMul()).toBe(1);
  });

  it('recharge: kills add to the charge', () => {
    const { game, skill } = up('charge', 'beam', ['recharge'], [{ x: 900, y: 300, hp: 1 }]);
    run(game, 0.05);
    const g0 = skill.gauge;
    game.damage(game.foes[0], 5, '#fff', 'test', 'test');
    expect(skill.gauge).toBeCloseTo(g0 + UP.recharge.gain);
  });

  it('efficient: rate load debuff is halved', () => {
    const { board, skill } = up('charge', 'volley', []);
    board.set(2, 0, 'power');
    board.set(3, 0, 'power');
    board.loadExtra = 10;
    board.setWire(at(1, 0), [at(2, 0), at(3, 0)]);
    board.setLoadStat(at(1, 0), 'rate');
    const load = board.loadOf(at(1, 0)).mul;
    const before = intervalOf(board, at(1, 0));
    skill.addUpgrade('efficient');
    expect(intervalOf(board, at(1, 0))).toBeCloseTo(before * (load / (1 - (1 - load) / 2)));
  });

  it('surplus: board damage up while the store is full', () => {
    const { game, skill } = up('charge', 'volley', ['surplus']);
    const a = { damage: 10 } as never as import('./board').AttackSpec;
    skill.modify(a);
    expect(a.damage).toBe(10);
    run(game, SKILL.charge.limit + 0.5);
    const b = { damage: 10 } as never as import('./board').AttackSpec;
    skill.modify(b);
    expect(b.damage).toBeCloseTo(10 * (1 + UP.surplus.damage));
  });
});
