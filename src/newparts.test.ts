import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Board, combine } from './board';
import { Game, type Director, type Foe } from './game';
// 와이어 부하는 load.test.ts에서 따로 확인한다. 여기서는 끈다.
vi.mock('./tuning', async (orig) => ({ ...(await orig<typeof import('./tuning')>()), LOAD_BONUS: 0, LOAD_PENALTY: 0 }));
import { ALL_PARTS, PART_BY_ID, TEST_ONLY_PARTS } from './parts';
import { rollOffer } from './shop';
import { ARC_STRIKE, BOUNCE_FALLOFF, FLAME_TICKS, FLAME_TICK_DAMAGE, INFERNO_BLAST, INFERNO_BURN_UP, INFERNO_TIME, ROT_PER, MINE_THROW, NET_COEF, NET_TICK, STORM_VOLT } from './tuning';

beforeAll(() => {
  (globalThis as unknown as { window: object }).window = { devicePixelRatio: 1 };
});
afterEach(() => {
  vi.restoreAllMocks();
});

const at = (r: number, c: number) => ({ r, c });

// 적을 고정된 자리에 세운다. 플레이어는 (200, 300)에서 움직이지 않는다.
class Field implements Director {
  placed = false;
  constructor(private spots: { x: number; y: number; hp: number; boss?: boolean }[]) {}
  update(_dt: number, game: Game): void {
    if (this.placed) return;
    this.placed = true;
    for (const s of this.spots) {
      const f = game.addFoe('t', s.x, s.y, 13, s.hp);
      f.boss = s.boss ?? false;
    }
  }
  drawFoe(): void {}
}

// 입력 (1,0)에서 오른쪽으로 효과 파츠를 차례로 잇는다. 4개를 넘으면 아래 줄로 꺾어 왼쪽으로.
const wireCell = (i: number) => (i < 4 ? at(1, i + 1) : at(2, 4 - (i - 4)));
function setup(effects: string[], spots: { x: number; y: number; hp: number; boss?: boolean }[], input = 'in-timer') {
  const board = new Board(5, 5);
  board.testMode = true;
  board.set(1, 0, input);
  effects.forEach((id, i) => board.set(wireCell(i).r, wireCell(i).c, id));
  board.setWire(at(1, 0), effects.map((_, i) => wireCell(i)));
  const canvas = {
    width: 0,
    height: 0,
    getBoundingClientRect: () => ({ width: 1000, height: 600 }),
    getContext: () => ({ setTransform() {} }),
  } as unknown as HTMLCanvasElement;
  const game = new Game(canvas, { move: () => ({ x: 0, y: 0 }), joy: null, joyRadius: 50 } as never, board, new Field(spots));
  game.showDamage = false;
  return { game, board };
}

const run = (game: Game, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) game.update(1 / 60);
};
const lost = (f: Foe) => f.maxHp - f.hp;
const BIG = 1e9;
// 타이머 한 번의 피해(효과 없이).
function timerHit(): number {
  const { game } = setup([], [{ x: 300, y: 300, hp: BIG }]);
  run(game, 1.5);
  return lost(game.foes[0]);
}

describe('test-only parts', () => {
  it('appear only in the test palette, never in the game-mode shop', () => {
    for (const id of TEST_ONLY_PARTS) {
      expect(PART_BY_ID.has(id), id).toBe(true);
      expect(ALL_PARTS.some((p) => p.id === id || p.base === id), id).toBe(false);
    }
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2000; i++) {
      const base = rollOffer(5, rng).id.replace(/[+-]$/, '');
      expect(TEST_ONLY_PARTS.has(base) || base === 'swing', base).toBe(false);
    }
  });
});

describe('bounce falloff', () => {
  it('hits the next enemy for less after each bounce', () => {
    const { game } = setup(['bounce'], [
      { x: 300, y: 300, hp: BIG },
      { x: 300, y: 420, hp: BIG },
    ]);
    run(game, 1.6);
    const [first, second] = game.foes;
    expect(lost(first)).toBeGreaterThan(0);
    expect(lost(second)).toBeCloseTo(lost(first) * BOUNCE_FALLOFF, 5);
  });
});

describe('minimal', () => {
  it('boosts damage only when it is the only effect part on the wire', () => {
    const minimal = PART_BY_ID.get('minimal')!;
    const pierce = PART_BY_ID.get('pierce')!;
    expect(combine([minimal], 0, 10).damage).toBeCloseTo(18);
    expect(combine([minimal, pierce], 0, 10).damage).toBeCloseTo(10);
  });
});

describe('rhythm', () => {
  it('cycles x0.5, x1.25, x2 over this input’s fires', () => {
    const base = timerHit();
    const { game } = setup(['rhythm'], [{ x: 300, y: 300, hp: BIG }]);
    const seen: number[] = [];
    let prev = 0;
    // 탄이 날아가는 시간만큼 어긋나게 잰다.
    run(game, 0.5);
    for (let i = 0; i < 4; i++) {
      run(game, 1);
      seen.push(lost(game.foes[0]) - prev);
      prev = lost(game.foes[0]);
    }
    expect(seen.map((d) => d / base)).toEqual([0.5, 1.25, 2, 0.5].map((v) => expect.closeTo(v, 5)));
  });
});

describe('echo', () => {
  it('runs the signal once more without the echo part, and never echoes an echo', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const base = timerHit();
    const { game } = setup(['echo'], [{ x: 300, y: 300, hp: BIG }]);
    const flashes: number[] = [];
    game.onActivate = (cells) => flashes.push(cells.length);
    run(game, 1.5);
    expect(lost(game.foes[0])).toBeCloseTo(base * 2, 5);
    // 첫 발동은 입력+메아리 2칸, 메아리 신호는 메아리를 뺀 입력 1칸만 빛난다.
    expect(flashes).toEqual([2, 1]);
  });
});

describe('close shot', () => {
  it('hurts near enemies more than far ones', () => {
    const base = timerHit();
    const near = setup(['closeshot'], [{ x: 250, y: 300, hp: BIG }]);
    run(near.game, 1.5);
    const far = setup(['closeshot'], [{ x: 800, y: 300, hp: BIG }]);
    run(far.game, 2.5);
    expect(lost(near.game.foes[0]) / base).toBeGreaterThan(1.4);
    expect(lost(far.game.foes[0]) / base).toBeLessThan(0.75);
  });
});

describe('crisis', () => {
  it('only boosts damage at low health', () => {
    const base = timerHit();
    const healthy = setup(['crisis'], [{ x: 300, y: 300, hp: BIG }]);
    run(healthy.game, 1.5);
    const low = setup(['crisis'], [{ x: 300, y: 300, hp: BIG }]);
    low.game.hp = 25;
    run(low.game, 1.5);
    expect(lost(healthy.game.foes[0])).toBeCloseTo(base, 5);
    expect(lost(low.game.foes[0])).toBeCloseTo(base * 2.5, 5);
  });
});

describe('weaken', () => {
  it('cuts the damage hit enemies deal, half as much for bosses', () => {
    const { game } = setup(['weaken'], [
      { x: 300, y: 300, hp: BIG },
      { x: 300, y: 300, hp: BIG, boss: true },
    ]);
    run(game, 1.5);
    const hit = game.foes.filter((f) => lost(f) > 0);
    expect(hit.length).toBeGreaterThan(0);
    for (const f of hit) expect(game.weakFactor(f)).toBeCloseTo(f.boss ? 0.85 : 0.7);
    run(game, 3);
    // 약화는 2초 뒤 풀리지만 타이머가 계속 맞히므로, 맞히지 않은 적만 1이다.
    for (const f of game.foes.filter((x) => lost(x) === 0)) expect(game.weakFactor(f)).toBe(1);
  });
});

describe('flamethrower', () => {
  it('burns enemies in a short cone in front, not behind or far away', () => {
    const base = timerHit();
    const { game } = setup(['flame'], [
      { x: 300, y: 300, hp: BIG },
      { x: 80, y: 300, hp: BIG },
      { x: 600, y: 300, hp: BIG },
    ]);
    run(game, 1.95);
    const [front, behind, far] = game.foes;
    expect(lost(front)).toBeCloseTo(base * FLAME_TICKS * FLAME_TICK_DAMAGE, 5);
    expect(lost(behind)).toBe(0);
    expect(lost(far)).toBe(0);
  });
});

describe('thrown mine', () => {
  it('lands at the enemy when close, and explodes when it arrives', () => {
    const base = timerHit();
    const { game } = setup(['mine'], [{ x: 300, y: 300, hp: BIG }]);
    run(game, 1.6);
    expect(lost(game.foes[0])).toBeCloseTo(base * 1.6, 5);
  });

  it('only flies a short distance, so far enemies are out of reach', () => {
    const { game } = setup(['mine'], [{ x: 200 + MINE_THROW + 200, y: 300, hp: BIG }]);
    run(game, 5);
    expect(lost(game.foes[0])).toBe(0);
  });
});

describe('synergy: inferno (flame + burn + ember)', () => {
  const runOf = (effects: string[]) => {
    const { board } = setup(effects, []);
    return board.synergiesOn(at(1, 0)).find((r) => r.syn.id === 'inferno');
  };

  it('counts how many different members sit next to each other on the wire', () => {
    expect(runOf(['flame', 'burn', 'ember'])?.active).toBe(true);
    expect(runOf(['ember', 'flame', 'burn'])?.active).toBe(true);
    expect(runOf(['burn+', 'ember-', 'flame'])?.active).toBe(true);
    expect(runOf(['flame', 'pierce', 'burn', 'ember'])?.count).toBe(2);
    expect(runOf(['flame', 'burn', 'burn', 'ember'])?.count).toBe(2);
    expect(runOf(['pierce', 'burn'])?.count).toBe(1);
    expect(runOf(['pierce'])).toBeUndefined();
  });

  it('shows 0 for a member that is not on any wire', () => {
    const { board } = setup(['flame'], []);
    board.set(3, 3, 'ember');
    expect(board.synergyAt(at(3, 3))?.count).toBe(0);
    expect(board.synergyAt(at(1, 1))?.count).toBe(1);
  });

  it('fills a fire gauge, then ignites: one blast, more fire damage taken and fixed damage per fire hit', () => {
    const on = setup(['flame', 'burn', 'ember'], [{ x: 300, y: 300, hp: BIG }]);
    const off = setup(['flame', 'ember', 'pierce', 'burn'], [{ x: 300, y: 300, hp: BIG }]);
    let ignitedAt = -1;
    let before = 0;
    on.game.update(1 / 60);
    for (let i = 0; i < 60 * 8 && ignitedAt < 0; i++) {
      before = lost(on.game.foes[0]);
      on.game.update(1 / 60);
      if ((on.game.foes[0].ignitedUntil ?? 0) > 0) ignitedAt = on.game.time;
    }
    expect(ignitedAt).toBeGreaterThan(0);
    // 점화하는 순간 화염 폭발(공격 피해 × INFERNO_BLAST)이 한 번 들어간다.
    expect(lost(on.game.foes[0]) - before).toBeGreaterThanOrEqual(10 * INFERNO_BLAST);
    expect(on.game.foes[0].heat).toBe(0);
    // 같은 시간 동안 시너지 없는 배치보다 더 아프다(불바다를 낮춘 뒤 약 1.4배). 시너지 없으면 게이지가 오르지 않는다.
    run(on.game, INFERNO_TIME - 0.5);
    run(off.game, on.game.time);
    expect(off.game.foes[0].heat ?? 0).toBe(0);
    expect(lost(on.game.foes[0])).toBeGreaterThan(lost(off.game.foes[0]) * 1.25);
    expect(on.game.weakFactor(on.game.foes[0])).toBe(1);
  });
});

describe('synergy tiers and sharing', () => {
  const runs = (effects: string[]) => {
    const { board } = setup(effects, []);
    return Object.fromEntries(board.synergiesOn(at(1, 0)).map((r) => [r.syn.id, r]));
  };

  it('steps up at 2, 3 and 4 status parts', () => {
    expect(runs(['poison']).rot.active).toBe(false);
    expect(runs(['shock', 'poison']).rot.tier).toBe(0);
    expect(runs(['shock', 'freeze', 'poison']).rot.tier).toBe(1);
    expect(runs(['poison', 'burn', 'freeze', 'shock']).rot.tier).toBe(2);
  });

  it('counts a shared part (burn) for only one synergy, the more complete one first', () => {
    const r = runs(['flame', 'ember', 'burn', 'shock', 'freeze', 'poison']);
    expect(r.rot.count).toBe(4);
    expect(r.inferno.count).toBe(2);
    const q = runs(['flame', 'ember', 'burn', 'shock', 'freeze']);
    expect(q.inferno.count).toBe(3);
    expect(q.rot.count).toBe(2);
  });

  it('works in game mode too', () => {
    const { board } = setup(['shock', 'freeze', 'poison'], []);
    board.testMode = false;
    expect(board.synergiesOn(at(1, 0)).some((r) => r.active)).toBe(true);
  });
});

describe('synergy: rot (status parts)', () => {
  it('makes hit enemies take more damage for each status they carry', () => {
    const two = setup(['burn', 'poison'], [{ x: 300, y: 300, hp: BIG }]);
    run(two.game, 1.5);
    expect(two.game.rotMul(two.game.foes[0])).toBeCloseTo(1 + ROT_PER[0] * 2, 5);
    const four = setup(['shock', 'burn', 'freeze', 'poison'], [{ x: 300, y: 300, hp: BIG }]);
    run(four.game, 1.5);
    expect(four.game.rotMul(four.game.foes[0])).toBeCloseTo(1 + ROT_PER[2] * 4, 5);
    // 붕괴가 풀리면 원래대로.
    const off = setup(['shock', 'burn', 'freeze', 'poison'], [{ x: 300, y: 300, hp: BIG }]);
    run(off.game, 1.5);
    off.game.foes[0].rotUntil = 0;
    expect(off.game.rotMul(off.game.foes[0])).toBe(1);
  });
});

describe('synergy: inferno tiers', () => {
  it('2 parts: burn hurts more but no fire gauge; 3 parts: both', () => {
    const two = setup(['burn', 'ember'], [{ x: 300, y: 300, hp: BIG }]);
    const none = setup(['burn', 'pierce'], [{ x: 300, y: 300, hp: BIG }]);
    run(two.game, 1.5);
    run(none.game, 1.5);
    expect(two.board.synergiesOn(at(1, 0))[0].tier).toBe(0);
    expect(two.game.foes[0].burnDps / none.game.foes[0].burnDps).toBeCloseTo(1 + INFERNO_BURN_UP, 5);
    run(two.game, 3);
    expect(two.game.foes[0].heat ?? 0).toBe(0);
    const three = setup(['flame', 'burn', 'ember'], [{ x: 300, y: 300, hp: BIG }]);
    expect(three.board.synergiesOn(at(1, 0))[0].tier).toBe(1);
  });
});

describe('arc and synergy: storm (arc + strike + shock)', () => {
  // 낙뢰 한 번 뒤의 피해. synergy = false면 시너지를 끈다.
  const strikeRun = (effects: string[], spots: { x: number; y: number; hp: number }[], synergy = true) => {
    const s = setup(effects, spots);
    s.board.noSynergy = !synergy;
    run(s.game, 1.6);
    return s;
  };
  const one = [{ x: 300, y: 300, hp: BIG }];

  it('arc links the newest shot to the player until the next shot, then chains the shots in order', () => {
    type Arcs = { arcs: [number, number][][] };
    const atPlayer = (game: Game) => (game as unknown as Arcs).arcs.filter((l) => l.some(([x, y]) => x === game.player.x && y === game.player.y)).length;
    // 타이머: 1초마다 한 발. 날아가는 동안 그 탄과 플레이어가 이어져 있다.
    const one = setup(['arc'], [{ x: 790, y: 300, hp: BIG }]);
    run(one.game, 1.3);
    expect((one.game as unknown as Arcs).arcs.length).toBe(1);
    expect(atPlayer(one.game)).toBe(1);
    // 속사: 두 발이 날아가면 앞 탄 ― 뒤 탄 ― 플레이어로 이어진다.
    const { game } = setup(['rapid', 'arc'], [{ x: 790, y: 300, hp: BIG }]);
    run(game, 1.3);
    expect((game as unknown as Arcs).arcs.length).toBe(2);
    expect(atPlayer(game)).toBe(1);
    // 낙뢰 줄: 가까운 낙뢰 2개까지만, 240px 넘으면 끊긴다.
    const links = (game as unknown as { arcLinks: (g: { x: number; y: number }[]) => unknown[] }).arcLinks.call(game, [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 200, y: 0 },
      { x: 600, y: 0 },
    ]);
    expect(links.length).toBe(3);
  });

  it('a shot that hits also deals one arc hit to that enemy', () => {
    const coef = PART_BY_ID.get('arc')!.mod!.arcCoef!;
    const ratio = (() => {
      const plain = setup([], [{ x: 300, y: 300, hp: BIG }]);
      const arc = setup(['arc'], [{ x: 300, y: 300, hp: BIG }]);
      run(plain.game, 1.5);
      run(arc.game, 1.5);
      return lost(arc.game.foes[0]) / lost(plain.game.foes[0]);
    })();
    // 맞힐 때 한 번 + 날아오는 동안 줄 끝이 닿으면 한 번 더 있을 수 있다.
    expect(ratio).toBeGreaterThanOrEqual(1 + coef - 1e-9);
    expect(ratio).toBeLessThanOrEqual(1 + coef * 2 + 1e-9);
  });

  it('a lone strike links to the spot of the strike just before it', () => {
    const plain = lost(strikeRun(['strike'], one).game.foes[0]);
    const first = lost(strikeRun(['strike', 'arc'], one, false).game.foes[0]);
    expect(plain).toBeGreaterThan(0);
    expect(first).toBeCloseTo(plain, 5);
    // 두 번째 낙뢰(1초 뒤)는 첫 낙뢰 자리와 이어져, 그 자리의 적이 줄 피해를 한 번 받는다.
    const twice = strikeRun(['strike', 'arc'], one, false);
    run(twice.game, 1);
    expect(lost(twice.game.foes[0]) / plain).toBeCloseTo(2 + PART_BY_ID.get('arc')!.mod!.arcCoef! * ARC_STRIKE, 5);
  });

  it('2 parts: electric damage up', () => {
    const off = lost(strikeRun(['strike', 'arc'], one, false).game.foes[0]);
    const on = strikeRun(['strike', 'arc'], one);
    expect(on.board.synergiesOn(at(1, 0))[0].tier).toBe(0);
    expect(lost(on.game.foes[0]) / off).toBeCloseTo(1 + STORM_VOLT, 5);
  });

  it('3 parts: no extra shock jumps, so a lone enemy takes the same as with 2 parts', () => {
    const two = lost(strikeRun(['strike', 'arc'], one).game.foes[0]);
    const three = strikeRun(['strike', 'arc', 'shock'], one);
    expect(three.board.synergiesOn(at(1, 0))[0].tier).toBe(1);
    expect(lost(three.game.foes[0])).toBeCloseTo(two, 5);
  });

  it('3 parts: shocked enemies are netted together, and the line hurts them over time; a lone enemy gets no net', () => {
    // 100px 간격: 감전이 튀는 거리(130)와 감전망 거리(170) 안.
    const pair = [
      { x: 300, y: 300, hp: BIG },
      { x: 400, y: 300, hp: BIG },
    ];
    const on = strikeRun(['strike', 'arc', 'shock'], pair);
    const before = lost(on.game.foes[0]);
    run(on.game, 0.5);
    const ticks = (lost(on.game.foes[0]) - before) / (10 * NET_COEF * (1 + STORM_VOLT));
    // 0.5초 동안 줄 피해가 2~3번(주기가 언제 시작했는지에 따라).
    expect(Math.abs(ticks - Math.round(ticks))).toBeLessThan(1e-4);
    expect(ticks).toBeGreaterThanOrEqual(Math.floor(0.5 / NET_TICK));
    expect(ticks).toBeLessThanOrEqual(Math.floor(0.5 / NET_TICK) + 1);
    const off = strikeRun(['strike', 'arc', 'shock'], pair, false);
    const offBefore = lost(off.game.foes[0]);
    run(off.game, 0.5);
    expect(lost(off.game.foes[0])).toBe(offBefore);
    const lone = strikeRun(['strike', 'arc', 'shock'], one);
    const loneBefore = lost(lone.game.foes[0]);
    run(lone.game, 0.5);
    expect(lost(lone.game.foes[0])).toBe(loneBefore);
  });
});

describe('damage record (test mode)', () => {
  it('splits damage by input first, then by the part that dealt it, adding up to the total', () => {
    const { game, board } = setup(['burn', 'shock'], [
      { x: 300, y: 300, hp: BIG },
      { x: 360, y: 300, hp: BIG },
    ]);
    // 두 번째 입력: (3,0) 타이머 → (3,1) 독.
    board.set(3, 0, 'in-timer');
    board.set(3, 1, 'poison');
    board.setWire(at(3, 0), [at(3, 1)]);
    run(game, 2.5);
    const groups = game.damageByInput();
    expect(groups.map((g) => g.name)).toEqual(expect.arrayContaining(['타이머 (2행 1열)', '타이머 (4행 1열)']));
    const first = groups.find((g) => g.name === '타이머 (2행 1열)')!;
    const second = groups.find((g) => g.name === '타이머 (4행 1열)')!;
    expect(first.parts.map((p) => p.name)).toEqual(expect.arrayContaining(['투사체', '화상', '감전']));
    expect(first.parts.map((p) => p.name)).not.toContain('독');
    expect(second.parts.map((p) => p.name).sort()).toEqual(['독', '투사체']);
    for (const g of groups) {
      expect(g.parts.reduce((s, p) => s + p.total, 0)).toBeCloseTo(g.total, 5);
      expect(g.parts.reduce((s, p) => s + p.share, 0)).toBeCloseTo(1, 5);
    }
    const total = game.foes.reduce((s, f) => s + lost(f), 0);
    expect(groups.reduce((s, g) => s + g.total, 0)).toBeCloseTo(total, 5);
    expect(groups.reduce((s, g) => s + g.share, 0)).toBeCloseTo(1, 5);
    game.resetTally();
    expect(game.damageByInput()).toEqual([]);
  });
});
