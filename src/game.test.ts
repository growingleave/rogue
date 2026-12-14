import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Board } from './board';
import { Game, type Director, type Foe } from './game';
import { PART_BY_ID } from './parts';
// 와이어 부하(적정 개수 버프·과부하)는 load.test.ts에서 따로 확인한다. 여기서는 다른 계산만 보도록 끈다.
vi.mock('./tuning', async (orig) => ({ ...(await orig<typeof import('./tuning')>()), LOAD_BONUS: 0, LOAD_PENALTY: 0 }));
import { MAX_TURRETS, MINI_STRIKE_DIST, ORBIT_RADIUS, SPLIT_ORBIT_RADIUS, STRIKE_RADIUS } from './tuning';

beforeAll(() => {
  (globalThis as unknown as { window: object }).window = { devicePixelRatio: 1 };
});

const at = (r: number, c: number) => ({ r, c });

// 적을 고정된 자리에 세우는 측정용 배치. 플레이어는 (200, 300)에서 움직이지 않는다.
class Field implements Director {
  kills = 0;
  constructor(private spots: { x: number; y: number; hp: number }[]) {}
  placed = false;
  update(_dt: number, game: Game): void {
    if (this.placed) return;
    this.placed = true;
    for (const s of this.spots) game.addFoe('t', s.x, s.y, 13, s.hp);
  }
  onKill(): void {
    this.kills++;
  }
  drawFoe(): void {}
}

function setup(parts: [number, number, string][], wire: [number, number][], spots: { x: number; y: number; hp: number }[]) {
  const board = new Board(5, 5);
  for (const [r, c, id] of parts) board.set(r, c, id);
  board.setWire(at(1, 0), wire.map(([r, c]) => at(r, c)));
  const canvas = {
    width: 0,
    height: 0,
    getBoundingClientRect: () => ({ width: 1000, height: 600 }),
    getContext: () => ({ setTransform() {} }),
  } as unknown as HTMLCanvasElement;
  const field = new Field(spots);
  const game = new Game(canvas, { move: () => ({ x: 0, y: 0 }), joy: null, joyRadius: 50 } as never, board, field);
  game.showDamage = false;
  return { game, field, board };
}

const run = (game: Game, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) game.update(1 / 60);
};
const lost = (f: Foe) => f.maxHp - f.hp;

describe('combat forms', () => {
  it('swings hit every enemy in the arc but not ones behind or far away', () => {
    const { game } = setup(
      [[1, 0, 'in-timer'], [1, 1, 'swing']],
      [[1, 1]],
      [
        { x: 290, y: 300, hp: 1e6 },
        { x: 280, y: 330, hp: 1e6 },
        { x: 110, y: 300, hp: 1e6 },
        { x: 600, y: 300, hp: 1e6 },
      ],
    );
    run(game, 1.1);
    const [front, side, behind, far] = game.foes;
    expect(lost(front)).toBeGreaterThan(0);
    expect(lost(side)).toBeGreaterThan(0);
    expect(lost(behind)).toBe(0);
    expect(lost(far)).toBe(0);
  });

  it('only shoots at enemies within targeting range', () => {
    const { game } = setup([[1, 0, 'in-timer']], [], [{ x: 950, y: 300, hp: 1e6 }]);
    game.player.x = 100;
    run(game, 3);
    expect(lost(game.foes[0])).toBe(0);
  });
});

describe('hit effects', () => {
  it('stacks poison up to the cap', () => {
    const { game } = setup([[1, 0, 'in-timer'], [1, 1, 'rapid'], [1, 2, 'poison']], [[1, 1], [1, 2]], [{ x: 320, y: 300, hp: 1e6 }]);
    run(game, 5);
    expect(game.foes[0].poison.length).toBe(5);
  });

  it('executes weakened enemies and the kill input fires on kills', () => {
    const { game, field } = setup(
      [[1, 0, 'in-timer'], [1, 1, 'execute'], [3, 0, 'in-kill']],
      [[1, 1]],
      [{ x: 320, y: 300, hp: 24 }, { x: 330, y: 340, hp: 24 }, { x: 330, y: 260, hp: 24 }],
    );
    // 피해 10짜리 두 발이면 체력 4(17%)만 남아 처형된다. 두 번째 처치에 처치 입력(피해 12)이 발동해
    // 셋째 적을 맞히고, 타이머 한 발이 더 맞으면 셋째도 처형된다.
    run(game, 2.5);
    expect(field.kills).toBe(1);
    run(game, 4);
    expect(field.kills).toBe(3);
  });

  it('shock zaps up to three nearby enemies and stuns them, but never a boss', () => {
    const { game } = setup(
      [[1, 0, 'in-timer'], [1, 1, 'shock']],
      [[1, 1]],
      [
        { x: 320, y: 300, hp: 1e6 },
        { x: 340, y: 340, hp: 1e6 },
        { x: 340, y: 260, hp: 1e6 },
        { x: 360, y: 300, hp: 1e6 },
        { x: 380, y: 360, hp: 1e6 },
      ],
    );
    run(game, 0.02);
    game.foes[2].boss = true;
    run(game, 1.6);
    const zapped = game.foes.slice(1).filter((f) => lost(f) > 0);
    expect(zapped.length).toBe(3);
    expect(game.foes[2].stunUntil).toBe(0);
    expect(zapped.some((f) => f !== game.foes[2] && f.stunUntil > 0)).toBe(true);
  });

  it('shockwave hurts nearby enemies more than ones at its edge', () => {
    const { game } = setup(
      [[1, 0, 'in-timer'], [1, 1, 'shockwave']],
      [[1, 1]],
      [{ x: 240, y: 300, hp: 1e6 }, { x: 345, y: 300, hp: 1e6 }],
    );
    run(game, 1.4);
    const [near, far] = game.foes;
    expect(lost(far)).toBeGreaterThan(0);
    expect(lost(near)).toBeGreaterThan(lost(far) * 1.5);
  });

  it('marks make enemies take more damage', () => {
    const plain = setup([[1, 0, 'in-timer']], [], [{ x: 320, y: 300, hp: 1e6 }]);
    const marked = setup([[1, 0, 'in-timer'], [1, 1, 'mark']], [[1, 1]], [{ x: 320, y: 300, hp: 1e6 }]);
    run(plain.game, 3.05);
    run(marked.game, 3.05);
    expect(lost(marked.game.foes[0])).toBeGreaterThan(lost(plain.game.foes[0]));
  });
});

describe('boomerang', () => {
  const spots = [
    { x: 300, y: 300, hp: 1e6 },
    { x: 320, y: 420, hp: 1e6 },
  ];

  it('flies straight past enemies off its line and comes back', () => {
    const { game, board } = setup([[1, 0, 'in-timer'], [1, 1, 'boomerang']], [[1, 1]], spots);
    run(game, 1.2);
    expect(game.projectileCount()).toBe(1);
    // 타이머를 빼서 새 부메랑이 나가지 않게 하고, 떠 있던 부메랑이 돌아와 사라지는지 본다.
    board.set(1, 0, null);
    run(game, 2);
    const [front, off] = game.foes;
    expect(lost(front)).toBeGreaterThan(0);
    expect(lost(off)).toBe(0);
    expect(game.projectileCount()).toBe(0);
  });

  it('bounces to the next enemy after a hit, then comes back', () => {
    const { game, board } = setup([[1, 0, 'in-timer'], [1, 1, 'boomerang'], [1, 2, 'bounce']], [[1, 1], [1, 2]], spots);
    run(game, 1.2);
    board.set(1, 0, null);
    run(game, 2);
    const [, off] = game.foes;
    expect(lost(off)).toBeGreaterThan(0);
    expect(game.projectileCount()).toBe(0);
  });

  it('curves toward the next enemy on the way out when homing', () => {
    // 옆 적을 조금 더 아래(430)에 두어 유도 세기가 조금 바뀌어도 아슬아슬하게 빗나가지 않게 한다.
    const { game, board } = setup([[1, 0, 'in-timer'], [1, 1, 'boomerang'], [1, 2, 'homing']], [[1, 1], [1, 2]], [spots[0], { x: 320, y: 430, hp: 1e6 }]);
    run(game, 1.2);
    board.set(1, 0, null);
    run(game, 2);
    const [, off] = game.foes;
    expect(lost(off)).toBeGreaterThan(0);
    expect(game.projectileCount()).toBe(0);
  });
});

describe('orbit', () => {
  // 플레이어는 (200, 300). 궤도 구체는 반경 ORBIT_RADIUS에서 각도 0, 즉 (200 + 반경, 300)에서 출발한다.
  const ring = (angle: number) => ({ x: 200 + Math.cos(angle) * ORBIT_RADIUS, y: 300 + Math.sin(angle) * ORBIT_RADIUS, hp: 1e6 });

  it('without pierce, vanishes on its first hit but hits twice as hard', () => {
    const { game, board } = setup(
      [[1, 0, 'in-timer'], [1, 1, 'power'], [1, 2, 'orbit']],
      [[1, 1], [1, 2]],
      [ring(0), { x: 900, y: 300, hp: 1e6 }],
    );
    run(game, 1.05);
    board.set(1, 0, null);
    run(game, 2.3); // 플레이어 자리에서 나와 궤도로 퍼진 뒤 한 바퀴(약 2초) 안에 맞힌다
    const [near, far] = game.foes;
    // 10(기본 피해) × 1.3(공격력) × 2(관통 없는 궤도) = 26.
    expect(lost(near)).toBeCloseTo(26);
    expect(lost(far)).toBe(0);
    expect(game.projectileCount()).toBe(0);
  });

  it('with pierce, keeps circling through enemies at normal damage, hitting each only once', () => {
    const { game, board } = setup(
      [[1, 0, 'in-timer'], [1, 1, 'orbit'], [1, 2, 'pierce+']],
      [[1, 1], [1, 2]],
      [ring(0), ring(Math.PI / 2)],
    );
    run(game, 1.05);
    board.set(1, 0, null);
    run(game, 4.5); // 여러 바퀴(한 바퀴 약 2초)
    const [a, b] = game.foes;
    expect(lost(a)).toBeCloseTo(10);
    expect(lost(b)).toBeCloseTo(10);
    expect(game.projectileCount()).toBe(1);
    run(game, 2); // 6초가 지나면 사라진다
    expect(game.projectileCount()).toBe(0);
  });

  it('turns range into how long it circles', () => {
    const target = [{ x: 700, y: 300, hp: 1e6 }]; // 조준할 대상(반경 밖이라 맞지 않음)
    const plain = setup([[1, 0, 'in-timer'], [1, 1, 'orbit']], [[1, 1]], target);
    const long = setup([[1, 0, 'in-timer'], [1, 1, 'orbit'], [1, 2, 'long']], [[1, 1], [1, 2]], target);
    for (const { game, board } of [plain, long]) {
      run(game, 1.05);
      board.set(1, 0, null);
      run(game, 7);
    }
    expect(plain.game.projectileCount()).toBe(0);
    expect(long.game.projectileCount()).toBe(1);
  });

  it('spawns one orbiting shot per count, evenly spaced around the player', () => {
    const spots = [{ x: 700, y: 300, hp: 1e6 }];
    const single = setup([[1, 0, 'in-timer'], [1, 1, 'orbit']], [[1, 1]], spots);
    const triple = setup([[1, 0, 'in-timer'], [1, 1, 'orbit'], [1, 2, 'shotgun']], [[1, 1], [1, 2]], spots);
    run(single.game, 1.05);
    run(triple.game, 1.05);
    expect(single.game.projectileCount()).toBe(1);
    expect(triple.game.projectileCount()).toBe(3);
  });
});

describe('turret', () => {
  it('stays put and keeps firing from where it was placed, even after the player moves away', () => {
    const { game, board } = setup([[1, 0, 'in-timer'], [1, 1, 'turret']], [[1, 1]], [{ x: 250, y: 300, hp: 1e6 }]);
    run(game, 1.05); // places a turret at the player's spot (200, 300)
    board.set(1, 0, null); // stop placing new ones
    game.player.x = 900;
    game.player.y = 300;
    run(game, 4.5); // let it fire out its lifetime (4s)
    expect(lost(game.foes[0])).toBeGreaterThan(0);
  });

  it('caps the number of turrets at once, dropping the oldest', () => {
    const board = new Board(5, 5);
    for (const r of [0, 1, 2, 3]) {
      board.set(r, 0, 'in-timer');
      board.set(r, 1, 'turret');
      board.setWire(at(r, 0), [at(r, 1)]);
    }
    const canvas = {
      width: 0,
      height: 0,
      getBoundingClientRect: () => ({ width: 1000, height: 600 }),
      getContext: () => ({ setTransform() {} }),
    } as unknown as HTMLCanvasElement;
    const field = new Field([{ x: 250, y: 300, hp: 1e6 }]);
    const game = new Game(canvas, { move: () => ({ x: 0, y: 0 }), joy: null, joyRadius: 50 } as never, board, field);
    game.showDamage = false;
    run(game, 1.05); // all four timers fire within the same frame
    expect(game.turretCount()).toBe(MAX_TURRETS);
  });
});

describe('range', () => {
  // 적이 기본 조준 거리(650px) 바깥 800px에 있다. 장거리(사거리 +60%)면 닿고, 기본이면 쏘지도 않는다.
  const far = [{ x: 1000 - 1, y: 300, hp: 1e6 }];
  it('lets long range aim at and reach enemies beyond the base range', () => {
    const plain = setup([[1, 0, 'in-timer']], [], far);
    const long = setup([[1, 0, 'in-timer'], [1, 1, 'long']], [[1, 1]], far);
    plain.game.player.x = 200;
    long.game.player.x = 200;
    run(plain.game, 4);
    run(long.game, 4);
    expect(lost(plain.game.foes[0])).toBe(0);
    expect(lost(long.game.foes[0])).toBeGreaterThan(0);
  });

  it('keeps the same reach when only bullet speed changes', () => {
    const { game } = setup([[1, 0, 'in-timer'], [1, 1, 'giant']], [[1, 1]], far);
    run(game, 4);
    // 거대화는 탄속만 줄이고 사거리는 그대로라, 기본 조준 거리 밖의 적은 여전히 못 맞힌다.
    expect(lost(game.foes[0])).toBe(0);
  });
});

describe('split by form', () => {
  it('drops small strikes around a strike when split', () => {
    // 낙뢰는 (400, 300)에 떨어진다. 작은 낙뢰 하나는 오른쪽 (400 + 반경 × 1.8, 300)에 떨어진다.
    const side = { x: 400 + STRIKE_RADIUS * MINI_STRIKE_DIST, y: 300, hp: 1e6 };
    const plain = setup([[1, 0, 'in-timer'], [1, 1, 'strike']], [[1, 1]], [{ x: 400, y: 300, hp: 1e6 }, side]);
    const split = setup([[1, 0, 'in-timer'], [1, 1, 'strike'], [1, 2, 'split']], [[1, 1], [1, 2]], [{ x: 400, y: 300, hp: 1e6 }, side]);
    run(plain.game, 1.6);
    run(split.game, 1.6);
    expect(lost(plain.game.foes[1])).toBe(0);
    expect(lost(split.game.foes[1])).toBeGreaterThan(0);
  });

  it('makes split shots from an orbit circle the player as satellites', () => {
    const { game, board } = setup(
      [[1, 0, 'in-timer'], [1, 1, 'orbit'], [1, 2, 'split']],
      [[1, 1], [1, 2]],
      [{ x: 200 + ORBIT_RADIUS, y: 300, hp: 1e6 }],
    );
    run(game, 1.05);
    board.set(1, 0, null);
    run(game, 2.3); // 궤도 탄이 한 바퀴 안에 적을 맞히고 사라지며 작은 탄 3개로 갈라진다
    expect(game.projectileCount()).toBe(3);
    run(game, 3.5); // 작은 탄은 3초 동안 돈다
    expect(game.projectileCount()).toBe(0);
  });
});

describe('orbit entry', () => {
  it('starts at the player and eases out to its ring instead of appearing on it', () => {
    const { game } = setup([[1, 0, 'in-timer'], [1, 1, 'orbit']], [[1, 1]], [{ x: 700, y: 300, hp: 1e6 }]);
    // 조준할 적이 반경 밖에 있어 궤도 탄은 아무도 맞히지 않는다. 발동 직후에는 플레이어 가까이, 조금 뒤에는 궤도 위에 있다.
    run(game, 1.02);
    expect(game.orbitDistances()[0]).toBeLessThan(ORBIT_RADIUS * 0.5);
    run(game, 0.5);
    expect(game.orbitDistances()[0]).toBeCloseTo(ORBIT_RADIUS);
  });

  it('puts split orbit shots on an outer ring', () => {
    const { game, board } = setup(
      [[1, 0, 'in-timer'], [1, 1, 'orbit'], [1, 2, 'split']],
      [[1, 1], [1, 2]],
      [{ x: 200 + ORBIT_RADIUS, y: 300, hp: 1e6 }],
    );
    run(game, 1.05);
    board.set(1, 0, null);
    run(game, 2.3);
    const d = game.orbitDistances();
    expect(d).toHaveLength(3);
    for (const r of d) expect(r).toBeCloseTo(SPLIT_ORBIT_RADIUS, 0);
  });
});

describe('damage stack input', () => {
  it('does not fill from another damage stack input, only from other wires', () => {
    const { game } = setup(
      [
        [0, 0, 'in-timer'],
        [1, 0, 'in-damage'],
        [3, 0, 'in-damage'],
      ],
      [],
      [],
    );
    const g = game as unknown as { events: { source: string; hits: number; damage: number }[]; runInputs(dt: number, moved: number): void };
    const fire = vi.spyOn(game as never, 'fire' as never).mockReturnValue(true as never);
    const fired = () => fire.mock.calls.map((c) => `${(c[0] as { r: number }).r}`);
    g.events = [{ source: '1,0', hits: 0, damage: 1000 }];
    g.runInputs(0, 0);
    expect(fired()).not.toContain('3');
    fire.mockClear();
    g.events = [{ source: '0,0', hits: 0, damage: 1000 }];
    g.runInputs(0, 0);
    expect(fired()).toContain('1');
    expect(fired()).toContain('3');
  });
});

describe('fire damage over time', () => {
  const foeOnly = () => {
    const { game } = setup([], [], [{ x: 300, y: 300, hp: 1e6 }]);
    run(game, 0.1);
    return { game, d: game.foes[0], g: game as unknown as { burn(d: Foe, dps: number, source: string): void; embers: object[] } };
  };

  it('a weaker burn does not keep a stronger burn alive or take its credit', () => {
    const { game, d, g } = foeOnly();
    g.burn(d, 50, '0,0');
    run(game, 1.5);
    g.burn(d, 10, '2,0');
    expect(d.burnDps).toBe(50);
    expect(d.burnSource).toBe('0,0');
    // 센 화상은 처음 걸린 뒤 2초에 꺼지고, 약한 화상만 남는다.
    run(game, 0.6);
    expect(d.burnDps).toBe(10);
    expect(d.burnSource).toBe('2,0');
    run(game, 2);
    expect(d.burnDps).toBe(0);
    expect(game.statuses(d).burn).toBe(false);
  });

  it('overlapping embers burn only as hard as the strongest one', () => {
    const { game, d, g } = foeOnly();
    const ember = (dps: number) => ({ source: '0,0', x: d.x, y: d.y, radius: 40, dps, life: 2, inferno: false, heatDamage: 0 });
    g.embers.push(ember(10), ember(10), ember(10), ember(6));
    const before = lost(d);
    run(game, 1);
    expect(lost(d) - before).toBeCloseTo(10, 0);
  });
  it('hitting the same enemy with several pellets at once leaves one ember floor and one explosion', () => {
    // 산탄 3발이 같은 적(A)을 동시에 맞힌다. B는 A 옆(폭발 반경 안)에 있어 폭발로만 맞는다.
    const volley = (effect: string) => {
      const { game } = setup([[1, 0, 'in-timer'], [1, 1, 'shotgun'], [1, 2, effect]], [[1, 1], [1, 2]], [{ x: 260, y: 300, hp: 1e6 }, { x: 260, y: 345, hp: 1e6 }]);
      const [a, b] = game.foes.length ? game.foes : (run(game, 1 / 60), game.foes);
      for (let i = 0; i < 600 && lost(a) === 0; i++) game.update(1 / 60);
      run(game, 0.05);
      return { game, a, b };
    };
    const ex = volley('explode');
    // 공격 피해 10 × 0.55(산탄) × 폭발 계수. 세 발이 모두 터졌다면 그 3배.
    expect(lost(ex.b)).toBeGreaterThan(0);
    expect(lost(ex.b)).toBeLessThan(10 * 0.55 * PART_BY_ID.get('explode')!.mod!.explodeCoef! * 1.5);
    const em = volley('ember');
    const floors = (em.game as unknown as { embers: { foe?: number }[] }).embers.filter((e) => e.foe === em.a.id);
    expect(floors).toHaveLength(1);
  });
});
