import { ENCHANT, MIN_MUL, PART_BY_ID, SYNERGIES, baseId, cooldownMulOf, scalePart, synergiesOf, tweakPart, type EffectMod, type EnchantId, type Form, type PartDef, type RangeShape, type Synergy } from './parts';
import { INFERNO_BURN_UP, LOAD_BONUS, LOAD_MIN, LOAD_PENALTY, ROT_PER, STORM_VOLT } from './tuning';

export interface Cell {
  r: number;
  c: number;
}

export interface AttackSpec {
  form: Form;
  damage: number;
  speed: number;
  // 사거리 배수. 투사체가 날아가는 거리, 레이저 길이, 충격파·휘두르기·오라·궤도 반경, 조준 거리에 곱한다.
  range: number;
  count: number;
  size: number;
  lifetime: number;
  explodeRadius: number;
  explodeCoef: number;
  splitCount: number;
  splitCoef: number;
  burnCoef: number;
  pierce: number;
  homing: number;
  repeatCoef: number;
  backCoef: number;
  omni: number;
  scatter: number;
  accelShot: number;
  poisonCoef: number;
  shockCoef: number;
  shockCount: number;
  bounce: number;
  markCoef: number;
  critChance: number;
  emberCoef: number;
  slow: number;
  knockback: number;
  executeAt: number;
  lifesteal: number;
  echoChance: number;
  rhythm: number;
  closeShot: number;
  crisis: number;
  weaken: number;
  // 시너지 불바다가 켜졌으면 1.
  inferno: number;
  // 시너지 불바다 2개 이상: 화상 초당 피해 증가.
  infernoBurn: number;
  // 시너지 붕괴: 맞은 적이 상태이상 1종마다 받는 피해 증가(단계별). 없으면 0.
  rot: number;
  // 전류: 같은 공격의 탄끼리 잇는 전기 피해 계수.
  arcCoef: number;
  // 시너지 뇌전 2개 이상: 전기 피해 증가. 3개면 storm = 1(감전 연쇄).
  volt: number;
  storm: number;
}

// 더하는 계수: 와이어의 효과 파츠 값을 모두 더한다.
export const ADD_SPEC = [
  'explodeRadius',
  'explodeCoef',
  'splitCount',
  'splitCoef',
  'burnCoef',
  'pierce',
  'homing',
  'repeatCoef',
  'backCoef',
  'omni',
  'scatter',
  'accelShot',
  'poisonCoef',
  'shockCoef',
  'shockCount',
  'bounce',
  'markCoef',
  'critChance',
  'emberCoef',
  'slow',
  'knockback',
  'executeAt',
  'lifesteal',
  'echoChance',
  'rhythm',
  'closeShot',
  'crisis',
  'weaken',
  'arcCoef',
] as const;

export interface Activation {
  cells: Cell[];
  attack: AttackSpec;
}

// 공격 형태 파츠가 없으면 기본 투사체를 쏜다. 피해는 입력 파츠의 기본 피해로 덮어쓴다. 수치는 임시값.
export const BASE_ATTACK: AttackSpec = {
  form: 'projectile',
  damage: 10,
  speed: 420,
  range: 1,
  count: 1,
  size: 5,
  lifetime: 1.6,
  explodeRadius: 0,
  explodeCoef: 0,
  splitCount: 0,
  splitCoef: 0,
  burnCoef: 0,
  pierce: 0,
  homing: 0,
  repeatCoef: 0,
  backCoef: 0,
  omni: 0,
  scatter: 0,
  accelShot: 0,
  poisonCoef: 0,
  shockCoef: 0,
  shockCount: 0,
  bounce: 0,
  markCoef: 0,
  critChance: 0,
  emberCoef: 0,
  slow: 0,
  knockback: 0,
  executeAt: 0,
  lifesteal: 0,
  echoChance: 0,
  rhythm: 0,
  closeShot: 0,
  crisis: 0,
  weaken: 0,
  inferno: 0,
  infernoBurn: 0,
  rot: 0,
  arcCoef: 0,
  volt: 0,
  storm: 0,
};

const RANGE_OFFSETS: Record<Exclude<RangeShape, 'row' | 'col'>, Cell[]> = {
  right: [{ r: 0, c: 1 }],
  plus: [
    { r: -1, c: 0 },
    { r: 1, c: 0 },
    { r: 0, c: -1 },
    { r: 0, c: 1 },
  ],
  x: [
    { r: -1, c: -1 },
    { r: -1, c: 1 },
    { r: 1, c: -1 },
    { r: 1, c: 1 },
  ],
  ring: [
    { r: -1, c: -1 },
    { r: -1, c: 0 },
    { r: -1, c: 1 },
    { r: 0, c: -1 },
    { r: 0, c: 1 },
    { r: 1, c: -1 },
    { r: 1, c: 0 },
    { r: 1, c: 1 },
  ],
};

export const cellKey = (p: Cell) => `${p.r},${p.c}`;
// 와이어의 출발점이 되는 파츠: 입력 파츠와 캐릭터 스킬 파츠.
export const isSource = (p: PartDef | null | undefined) => p?.kind === 'input' || p?.kind === 'skill';
// 스킬 칸의 와이어 길이 한도(사용자 결정: 고정 3칸, 부하 없음).
export const SKILL_WIRE = 3;
const sameCell = (a: Cell, b: Cell) => a.r === b.r && a.c === b.c;
const adjacent = (a: Cell, b: Cell) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;

export class Board {
  private cells: (string | null)[];
  private wires = new Map<string, Cell[]>();
  // 입력마다 와이어 부하를 공격력과 공격 속도 중 어디에 걸지. 없으면 공격력.
  private loadStats = new Map<string, LoadStat>();
  // 테스트 모드 판: 시험 중 시너지도 발동한다.
  testMode = false;
  // 시너지를 끈다(시너지 없는 기준값을 잴 때).
  noSynergy = false;
  // 전투 칸 변이(과부하 지대): 모든 와이어 부하에 더하는 개수.
  loadExtra = 0;
  // 도박 인챈트: 이번 전투에서 칸마다 뽑은 장점 배율(전투 밖에서는 비어 있다).
  gamble = new Map<string, number>();
  // 스킬 칸 와이어 길이 한도(칼날 배선·광선 배선 강화로 늘어난다).
  skillWireMax = SKILL_WIRE;
  // 효율 변환 강화: 공격 속도에 건 와이어 부하 디버프가 절반.
  rateLoadRelief = false;
  // 아직 사지 않은 칸(게임 모드). 닫힌 칸에는 파츠·와이어를 둘 수 없고 범위에도 들지 않는다.
  private closed = new Set<string>();

  constructor(
    public rows = 4,
    public cols = 4,
  ) {
    this.cells = new Array<string | null>(rows * cols).fill(null);
  }

  // 판을 넓힌다. 기존 파츠와 와이어는 같은 칸(왼쪽 위 기준)에 그대로 남는다. 줄이는 것은 지원하지 않는다.
  resize(rows: number, cols: number): void {
    if (rows < this.rows || cols < this.cols) return;
    const next = new Array<string | null>(rows * cols).fill(null);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) next[r * cols + c] = this.cells[r * this.cols + c];
    }
    this.cells = next;
    this.rows = rows;
    this.cols = cols;
  }

  // 쓸 수 있는 칸인지(판 안이고 열린 칸).
  inBounds(r: number, c: number): boolean {
    return this.onGrid(r, c) && !this.closed.has(cellKey({ r, c }));
  }

  // 닫힌 칸까지 포함해 판 안인지.
  onGrid(r: number, c: number): boolean {
    return r >= 0 && r < this.rows && c >= 0 && c < this.cols;
  }

  isClosed(r: number, c: number): boolean {
    return this.closed.has(cellKey({ r, c }));
  }

  closedCount(): number {
    return this.closed.size;
  }

  // open에 든 칸만 열고 나머지는 닫는다. 닫히는 칸의 파츠는 지운다.
  openOnly(open: Cell[]): void {
    const keep = new Set(open.map(cellKey));
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (keep.has(cellKey({ r, c }))) continue;
        this.set(r, c, null);
        this.cutWiresAt({ r, c });
        this.closed.add(cellKey({ r, c }));
      }
    }
  }

  openCell(r: number, c: number): boolean {
    return this.closed.delete(cellKey({ r, c }));
  }

  get(r: number, c: number): PartDef | null {
    if (!this.inBounds(r, c)) return null;
    const id = this.cells[r * this.cols + c];
    return id ? (PART_BY_ID.get(id) ?? null) : null;
  }

  set(r: number, c: number, id: string | null): void {
    if (!this.inBounds(r, c)) return;
    const here = { r, c };
    if (isSource(this.get(r, c))) {
      this.wires.delete(cellKey(here));
      this.loadStats.delete(cellKey(here));
    }
    this.cells[r * this.cols + c] = id;
    if (id && isSource(PART_BY_ID.get(id))) {
      this.cutWiresAt(here);
      this.wires.set(cellKey(here), []);
    }
  }

  // 같은 종류의 파츠로 바꾼다(파츠 강화). 와이어와 부하 설정은 그대로 둔다.
  replace(r: number, c: number, id: string): void {
    if (!this.inBounds(r, c) || PART_BY_ID.get(id)?.kind !== this.get(r, c)?.kind) return;
    this.cells[r * this.cols + c] = id;
  }

  clear(): void {
    this.cells.fill(null);
    this.wires.clear();
    this.loadStats.clear();
  }

  // 빈 칸으로만 옮길 수 있다. 입력 파츠를 옮기면 와이어는 처음부터 다시 그려야 한다.
  move(from: Cell, to: Cell): boolean {
    const part = this.get(from.r, from.c);
    if (!part || !this.inBounds(to.r, to.c) || this.get(to.r, to.c)) return false;
    const stat = this.loadStatOf(from);
    this.set(from.r, from.c, null);
    this.set(to.r, to.c, part.id);
    if (part.kind === 'input') this.setLoadStat(to, stat);
    return true;
  }

  entries(): { r: number; c: number; part: PartDef }[] {
    const out: { r: number; c: number; part: PartDef }[] = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const part = this.get(r, c);
        if (part) out.push({ r, c, part });
      }
    }
    return out;
  }

  inputs(): Cell[] {
    return this.entries()
      .filter((e) => e.part.kind === 'input')
      .map(({ r, c }) => ({ r, c }));
  }

  // 캐릭터 스킬 칸(판에 하나). 없으면 null.
  skillCell(): Cell | null {
    const e = this.entries().find((x) => x.part.kind === 'skill');
    return e ? { r: e.r, c: e.c } : null;
  }

  // 스킬 칸 와이어인지(형태 파츠는 효과 없음, 부하 없음).
  private skillWire(path: Cell[]): boolean {
    for (const [k, p] of this.wires) {
      if (p !== path) continue;
      const [r, c] = k.split(',').map(Number);
      return this.get(r, c)?.kind === 'skill';
    }
    return false;
  }

  wire(input: Cell): Cell[] {
    return this.wires.get(cellKey(input)) ?? [];
  }

  // 이 칸을 쓰는 와이어의 입력 파츠 키. 입력 파츠 칸 자체도 그 와이어의 것으로 본다.
  wireOwner(cell: Cell): string | null {
    if (isSource(this.get(cell.r, cell.c))) return cellKey(cell);
    for (const [k, path] of this.wires) if (path.some((p) => sameCell(p, cell))) return k;
    return null;
  }

  // 적정 파츠 개수: 입력 파츠의 기본 적정 개수 + 범위 안 확장 파츠.
  fitOf(input: Cell): number {
    const part = this.get(input.r, input.c);
    if (part?.kind !== 'input') return 0;
    const bonus = this.boostsFor([input]).reduce((s, p) => s + (p.wireBonus ?? 0), 0);
    return Math.max(0, (part.fit ?? 0) + Math.round(bonus));
  }

  canWire(input: Cell, path: Cell[]): boolean {
    const src = this.get(input.r, input.c);
    if (!isSource(src)) return false;
    if (src!.kind === 'skill' && path.length > this.skillWireMax) return false;
    const me = cellKey(input);
    const seen = new Set<string>([me]);
    let prev = input;
    for (const p of path) {
      if (!this.inBounds(p.r, p.c) || !adjacent(prev, p) || seen.has(cellKey(p))) return false;
      const owner = this.wireOwner(p);
      if (owner !== null && owner !== me) return false;
      seen.add(cellKey(p));
      prev = p;
    }
    return true;
  }

  setWire(input: Cell, path: Cell[]): boolean {
    if (!this.canWire(input, path)) return false;
    this.wires.set(cellKey(input), path.map((p) => ({ ...p })));
    return true;
  }

  private cutWiresAt(cell: Cell): void {
    for (const [k, path] of this.wires) {
      const i = path.findIndex((p) => sameCell(p, cell));
      if (i >= 0) this.wires.set(k, path.slice(0, i));
    }
  }

  rangeCells(cell: Cell, shape: RangeShape): Cell[] {
    if (shape === 'row') {
      return Array.from({ length: this.cols }, (_, c) => ({ r: cell.r, c })).filter((p) => p.c !== cell.c && this.inBounds(p.r, p.c));
    }
    if (shape === 'col') {
      return Array.from({ length: this.rows }, (_, r) => ({ r, c: cell.c })).filter((p) => p.r !== cell.r && this.inBounds(p.r, p.c));
    }
    return RANGE_OFFSETS[shape]
      .map((d) => ({ r: cell.r + d.r, c: cell.c + d.c }))
      .filter((p) => this.inBounds(p.r, p.c));
  }

  // 범위 안에 이 칸을 둔 계수 배율 파츠들의 곱.
  scaleAt(cell: Cell): number {
    let k = 1;
    for (const { r, c, part } of this.entries()) {
      if (part.coefScale === undefined || !part.range) continue;
      if (this.rangeCells({ r, c }, part.range).some((p) => sameCell(p, cell))) k *= part.coefScale;
    }
    return k;
  }

  // 와이어의 효과 파츠를 순서대로. 형태 파츠는 와이어에서 첫 번째만 작동하고, 뒤의 형태 파츠는 효과 없음(off)이다.
  private wireEffects(path: Cell[]): { cell: Cell; off: boolean }[] {
    let hasForm = false;
    // 스킬 칸 와이어: 형태 파츠는 스킬에 적용되지 않는다(사용자 결정).
    const skill = this.skillWire(path);
    return path
      .filter((p) => this.get(p.r, p.c)?.kind === 'effect')
      .map((cell) => {
        const isForm = !!this.get(cell.r, cell.c)!.form;
        const off = isForm && (hasForm || skill);
        if (isForm) hasForm = true;
        return { cell, off };
      });
  }

  private findOnWire(cell: Cell): { index: number; off: boolean } | null {
    for (const path of this.wires.values()) {
      const active = this.wireEffects(path);
      const i = active.findIndex((e) => sameCell(e.cell, cell));
      if (i < 0) continue;
      if (active[i].off) return { index: -1, off: true };
      return { index: active.slice(0, i).filter((e) => !e.off).length, off: false };
    }
    return null;
  }

  // 와이어에 이미 형태 파츠가 있어서 효과가 없는 형태 파츠인지.
  // 같은 와이어에 공격력 배율 파츠가 둘 이상이라 배율이 걸리지 않는 칸들(키).
  ignoredMuls(): Set<string> {
    const out = new Set<string>();
    for (const input of this.inputs()) {
      const effects = this.effectsOn(input);
      const parts = effects.map((e) => e.part);
      const top = topMulIndex(parts);
      parts.forEach((p, i) => {
        if (i !== top && raisesMul(p)) out.add(cellKey(effects[i].cell));
      });
    }
    return out;
  }

  isOff(cell: Cell): boolean {
    return this.findOnWire(cell)?.off ?? false;
  }

  // 와이어 위에서 작동하는 효과 파츠 중 몇 번째인지(0부터). 빈 칸·독립 파츠·효과 없는 파츠는 세지 않는다. 와이어 밖이면 -1.
  effectIndex(cell: Cell): number {
    return this.findOnWire(cell)?.index ?? -1;
  }

  // 와이어 칸 순서대로, 작동하는 효과 파츠의 원래 id(빈 칸·독립 파츠·효과 없는 형태는 null). 시너지가 쓴다.
  private wireIds(path: Cell[]): (string | null)[] {
    const effects = this.wireEffects(path);
    return path.map((cell) => {
      const e = effects.find((x) => sameCell(x.cell, cell));
      return e && !e.off ? baseId(this.get(cell.r, cell.c)!) : null;
    });
  }

  // 이 판에서 쓸 수 있는 시너지(게임 모드에서는 시험 중 시너지를 뺀다). noSynergy면 하나도 없다(시험·측정용).
  synergies(): Synergy[] {
    if (this.noSynergy) return [];
    return SYNERGIES.filter((syn) => this.testMode || !syn.testOnly);
  }


  // 시너지 줄: 같은 시너지의 서로 다른 파츠가 와이어에 사이 칸 없이 연달아 붙은 구간들 [from, to).
  // 다른 시너지가 이미 가져간 칸(claimed)은 끊긴 칸으로 본다.
  private synergyWindows(ids: (string | null)[], syn: Synergy, claimed: Set<number>): [number, number][] {
    const out: [number, number][] = [];
    for (let i = 0; i < ids.length; i++) {
      const seen = new Set<string>();
      let j = i;
      while (j < ids.length && !claimed.has(j) && ids[j] && syn.parts.includes(ids[j]!) && !seen.has(ids[j]!)) seen.add(ids[j++]!);
      if (j > i) out.push([i, j]);
    }
    return out;
  }

  // 와이어 하나의 시너지 배정. 한 파츠는 시너지 하나에만 센다(화상은 불바다나 붕괴 중 하나).
  // 더 많이 완성한(모은 개수 ÷ 전체 개수) 시너지가 먼저 칸을 가져가고, 같으면 더 많이 모은 쪽, 그다음 목록 순서.
  private assignSynergies(path: Cell[]): SynergyRun[] {
    const ids = this.wireIds(path);
    const claimed = new Set<number>();
    const out: SynergyRun[] = [];
    let left = this.synergies();
    while (left.length > 0) {
      let pick: { syn: Synergy; w: [number, number] } | null = null;
      for (const syn of left) {
        let w: [number, number] = [0, 0];
        for (const x of this.synergyWindows(ids, syn, claimed)) if (x[1] - x[0] > w[1] - w[0]) w = x;
        if (!pick) {
          pick = { syn, w };
          continue;
        }
        const n = w[1] - w[0];
        const m = pick.w[1] - pick.w[0];
        const r = n / syn.parts.length;
        const q = m / pick.syn.parts.length;
        if (r > q || (r === q && n > m)) pick = { syn, w };
      }
      left = left.filter((syn) => syn !== pick!.syn);
      const [from, to] = pick!.w;
      if (to === from) continue;
      for (let k = from; k < to; k++) claimed.add(k);
      out.push(makeRun(pick!.syn, ids.slice(from, to) as string[], path.slice(from, to)));
    }
    return out;
  }

  // 이 입력 와이어의 시너지 진행(시너지마다 모은 줄 하나).
  synergiesOn(input: Cell): SynergyRun[] {
    return this.assignSynergies(this.wire(input));
  }

  // 이 칸의 파츠가 세어진 시너지와 그 줄. 와이어 밖이거나 어느 줄에도 안 들어가면 이 파츠의 첫 시너지 0개.
  synergyAt(cell: Cell): SynergyRun | null {
    const part = this.get(cell.r, cell.c);
    const mine = part ? synergiesOf(part).filter((syn) => this.synergies().includes(syn)) : [];
    if (mine.length === 0) return null;
    let best: SynergyRun | null = null;
    for (const input of this.inputs()) {
      for (const run of this.synergiesOn(input)) {
        if (!run.cells.some((p) => sameCell(p, cell))) continue;
        if (!best || run.count > best.count) best = run;
      }
    }
    return best ?? makeRun(mine[0], [], []);
  }

  // 판 전체에서 이 시너지를 가장 많이 모은 줄(시너지 칸·파츠 목록에서 보여 준다).
  bestSynergy(syn: Synergy): SynergyRun {
    let best = makeRun(syn, [], []);
    for (const input of this.inputs()) {
      const run = this.synergiesOn(input).find((x) => x.syn === syn);
      if (run && run.count > best.count) best = run;
    }
    return best;
  }

  loadStatOf(input: Cell): LoadStat {
    return this.loadStats.get(cellKey(input)) ?? 'damage';
  }

  setLoadStat(input: Cell, stat: LoadStat): void {
    if (this.get(input.r, input.c)?.kind !== 'input') return;
    if (stat === 'damage') this.loadStats.delete(cellKey(input));
    else this.loadStats.set(cellKey(input), stat);
  }

  // 와이어 부하: 작동하는 효과 파츠 개수와 입력의 적정 개수로 정해지는 배수(공격력 또는 공격 속도에 건다).
  // 무거운 파츠(무게 2)는 2개로 센다. 효과 없는 형태 파츠·빈 칸·독립 파츠는 세지 않는다.
  loadOf(input: Cell): { count: number; fit: number; mul: number; stat: LoadStat } {
    if (this.get(input.r, input.c)?.kind === 'skill') return { count: 0, fit: 0, mul: 1, stat: 'damage' };
    const fit = this.fitOf(input);
    const count = this.wireEffects(this.wire(input))
      .filter((e) => !e.off)
      .reduce((s, e) => {
        const p = this.get(e.cell.r, e.cell.c)!;
        return s + (p.enchant === 'light' ? 0 : p.weight ?? 1);
      }, this.loadExtra);
    return { count, fit, mul: loadMul(count, fit), stat: this.loadStatOf(input) };
  }

  // 계수 배율과 촉매까지 적용된 파츠.
  effective(r: number, c: number): PartDef | null {
    const part = this.get(r, c);
    if (!part) return null;
    const scaled = scalePart(part, this.scaleAt({ r, c }));
    const out = part.kind === 'effect' ? this.catalyze(scaled, { r, c }) : scaled;
    const k = this.enchantScale({ r, c });
    return k === 1 ? out : tweakPart(out, k, 1, k);
  }

  // 인챈트로 이 칸 파츠의 장점에 곱하는 배율: 붙어 있는 이웃 인챈트마다 +10%, 도박이면 이번 전투에 뽑은 배율.
  enchantScale(cell: Cell): number {
    let k = 1;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (this.get(cell.r + dr, cell.c + dc)?.enchant === 'neighbor') k += ENCHANT.neighbor;
    }
    return k * (this.gamble.get(cellKey(cell)) ?? 1);
  }

  // 판 전체에 붙은 인챈트 수.
  countEnchant(e: EnchantId): number {
    return this.entries().filter(({ part }) => part.enchant === e).length;
  }

  // 와이어(입력 + 작동하는 효과 파츠)에 붙은 인챈트들.
  enchantsOn(input: Cell): EnchantId[] {
    const parts = [this.get(input.r, input.c), ...this.effectsOn(input).map((e) => e.part)];
    return parts.flatMap((p) => (p?.enchant ? [p.enchant] : []));
  }

  // 도박 인챈트: 전투를 시작할 때 칸마다 배율을 뽑고, 끝나면 지운다.
  rollGamble(rng: () => number = Math.random): void {
    this.gamble.clear();
    for (const { r, c, part } of this.entries()) {
      if (part.enchant === 'gamble') this.gamble.set(cellKey({ r, c }), ENCHANT.gambleMin + rng() * (ENCHANT.gambleMax - ENCHANT.gambleMin));
    }
  }

  // 범위 안 촉매 파츠(폭발 증폭기·화염 촉매)가 이 효과 파츠의 계수를 늘린다.
  private catalyze(p: PartDef, cell: Cell): PartDef {
    if (!p.mod) return p;
    let mod = p.mod;
    for (const { r, c, part } of this.entries()) {
      if (!part.catalyst || !part.range) continue;
      if (!this.rangeCells({ r, c }, part.range).some((x) => sameCell(x, cell))) continue;
      const cat = scalePart(part, this.scaleAt({ r, c })).catalyst!;
      for (const key of cat.keys) {
        if (mod[key] === undefined) continue;
        mod = { ...mod, [key]: mod[key]! * (1 + cat.bonus) };
      }
    }
    return mod === p.mod ? p : { ...p, mod };
  }

  // 와이어에서 실제로 작동하는 효과 파츠들(효과 없는 형태 파츠는 뺀다).
  effectsOn(input: Cell): { cell: Cell; part: PartDef }[] {
    return this.wireEffects(this.wire(input))
      .filter((e) => !e.off)
      .map(({ cell }) => ({ cell, part: this.effective(cell.r, cell.c)! }));
  }

  // 독립 파츠 중 범위 안에 입력 파츠나 그 와이어의 효과 파츠가 있는 것들.
  private boostsFor(cells: Cell[]): PartDef[] {
    const out: PartDef[] = [];
    for (const { r, c, part } of this.entries()) {
      if (part.kind !== 'boost' || !part.range) continue;
      const range = this.rangeCells({ r, c }, part.range);
      if (cells.some((cell) => range.some((p) => sameCell(p, cell)))) out.push(this.effective(r, c)!);
    }
    return out;
  }

  // 강화류(범위 안 입력·효과 파츠) + 과충전·냉각기(범위 안 입력 파츠만)의 피해 증감 합.
  boostBonus(input: Cell): number {
    const cells = [input, ...this.effectsOn(input).map((e) => e.cell)];
    const shared = this.boostsFor(cells).reduce((s, p) => s + (p.boostDamage ?? 0), 0);
    return shared + this.boostsFor([input]).reduce((s, p) => s + (p.inputBoost ?? 0), 0);
  }

  accelFor(input: Cell): number {
    return this.boostsFor([input]).reduce((m, p) => m * cooldownMulOf(p.accelRate ?? 0), 1);
  }
}

// 적정보다 적으면 1개마다 +LOAD_BONUS, k개 넘으면 −LOAD_PENALTY×2^(k−1) (임시값, tuning.ts).
export interface SynergyRun {
  syn: Synergy;
  count: number;
  // 도달한 단계(syn.tiers의 번호). 없으면 -1.
  tier: number;
  active: boolean;
  ids: string[];
  cells: Cell[];
}

function makeRun(syn: Synergy, ids: string[], cells: Cell[]): SynergyRun {
  let tier = -1;
  syn.tiers.forEach((t, i) => {
    if (ids.length >= t.count) tier = i;
  });
  return { syn, count: ids.length, tier, active: tier >= 0, ids, cells };
}

export type LoadStat = 'damage' | 'rate';

export function loadMul(count: number, fit: number): number {
  if (count <= fit) return 1 + (fit - count) * LOAD_BONUS;
  const k = count - fit;
  return Math.max(LOAD_MIN, 1 - LOAD_PENALTY * 2 ** (k - 1));
}

// 공격력 배율을 올리는 효과 파츠(형태 파츠의 고유 배율은 뺀다).
export const raisesMul = (p: PartDef) => !p.form && (p.mod?.damageMul ?? 1) > 1;

// 와이어 효과 파츠 중 걸리는 배율 파츠의 번호(가장 큰 것, 같으면 앞의 것). 없으면 -1.
export function topMulIndex(effects: PartDef[]): number {
  let top = -1;
  effects.forEach((e, i) => {
    if (raisesMul(e) && (top < 0 || e.mod!.damageMul! > effects[top].mod!.damageMul!)) top = i;
  });
  return top;
}

export function combine(
  effects: PartDef[],
  boostBonus = 0,
  baseDamage = BASE_ATTACK.damage,
  form: Form = 'projectile',
  // 인챈트처럼 파츠가 아닌 곳에서 더하는 수치.
  extra: EffectMod = {},
): AttackSpec {
  const a = { ...BASE_ATTACK, damage: baseDamage, form };
  // 아이작식 피해(사용자 결정): (기본 공격력 10 + 고정 증가 합) × 입력 계수(입력 피해 / 10) × 배율(형태·배율 아이템·감소, 모두 곱).
  // 예: 공격력 +3이면 타이머 13, 이동 9.1, 처치 52.
  let add = 0;
  let mul = 1;
  // 공격력 배율을 올리는 파츠(형태 제외)는 겹치지 않는다: 한 와이어에서 가장 큰 배율 하나만 걸린다(사용자 결정).
  // 배율을 깎는 쪽(×1 미만)은 그대로 모두 곱한다.
  const top = topMulIndex(effects);
  effects.forEach((e, i) => {
    if (i !== top && raisesMul(e)) return;
    mul *= e.mod?.damageMul ?? 1;
  });
  for (const m of [...effects.map((e) => e.mod ?? {}), extra]) {
    add += m.damageAdd ?? 0;
    if (m === extra) mul *= m.damageMul ?? 1;
    a.speed *= m.speedMul ?? 1;
    a.range *= m.rangeMul ?? 1;
    a.size *= m.sizeMul ?? 1;
    a.count += m.extraCount ?? 0;
    for (const key of ADD_SPEC) a[key] += m[key] ?? 0;
  }
  const base = BASE_ATTACK.damage;
  a.damage = Math.max(base * MIN_MUL, base + add) * (baseDamage / base) * mul;
  a.damage *= Math.max(MIN_MUL, 1 + boostBonus);
  // 미니멀: 와이어의 효과 파츠가 이것 하나뿐일 때만.
  if (effects.length === 1) a.damage *= Math.max(MIN_MUL, 1 + (effects[0].mod?.minimal ?? 0));
  // 반전기 같은 음수 배율로 생길 수 있는 값을 정리한다.
  a.count = Math.max(1, Math.round(a.count));
  a.splitCount = Math.max(0, Math.round(a.splitCount));
  a.pierce = Math.max(0, Math.round(a.pierce));
  a.omni = Math.max(0, Math.round(a.omni));
  a.bounce = Math.max(0, Math.round(a.bounce));
  a.shockCount = Math.max(0, Math.round(a.shockCount));
  for (const key of ADD_SPEC) a[key] = Math.max(0, a[key]);
  a.critChance = Math.min(1, a.critChance);
  a.slow = Math.min(0.8, a.slow);
  a.executeAt = Math.min(0.5, a.executeAt);
  a.echoChance = Math.min(1, a.echoChance);
  a.weaken = Math.min(0.9, a.weaken);
  return a;
}

// 입력 파츠 하나가 발동했을 때 와이어를 따라 만들어지는 공격.
// 형태는 와이어의 첫 번째 형태 파츠가 정하고, 없으면 기본 투사체다. 위치와 상관없이 형태는 하나뿐이다.
export function activate(board: Board, input: Cell): Activation | null {
  const part = board.get(input.r, input.c);
  if (part?.kind !== 'input') return null;
  const effects = board.effectsOn(input).map((e) => e.part);
  const form = effects.find((e) => e.form)?.form ?? 'projectile';
  // 인챈트: 날카로움·공명은 공격력 고정 증가, 화상은 화상 계수. 이웃·도박은 입력 공격력에도 곱한다.
  const ench = board.enchantsOn(input);
  const resonance = board.countEnchant('resonance');
  const extra: EffectMod = {
    damageAdd: ench.reduce((s, e) => s + (e === 'sharp' ? ENCHANT.sharp : e === 'resonance' ? resonance : 0), 0),
    burnCoef: ench.filter((e) => e === 'burn').length * ENCHANT.burn,
  };
  const baseDamage = (part.damage ?? BASE_ATTACK.damage) * board.enchantScale(input);
  const attack = combine(effects, board.boostBonus(input), baseDamage, form, extra);
  const load = board.loadOf(input);
  if (load.stat === 'damage') attack.damage *= load.mul;
  for (const run of board.synergiesOn(input)) {
    if (run.active && run.syn.id === 'inferno') {
      attack.infernoBurn = INFERNO_BURN_UP;
      if (run.tier >= 1) attack.inferno = 1;
    }
    if (run.active && run.syn.id === 'rot') attack.rot = ROT_PER[run.tier];
    if (run.active && run.syn.id === 'storm') {
      attack.volt = STORM_VOLT;
      if (run.tier >= 1) attack.storm = 1;
    }
  }
  return { cells: [input, ...board.wire(input)], attack };
}

// 최종 쿨타임(초). 이동할 때 입력은 이 값 × 이동속도만큼 움직일 때마다 발동한다.
export function intervalOf(board: Board, input: Cell): number {
  const part = board.get(input.r, input.c);
  if (!isSource(part)) return Infinity;
  // 아이작식 공격 속도(사용자 결정): 초당 발동 = (1 + 고정 증가 합) × 입력 계수(1 / 쿨타임) × 배율(가속·냉각기, 감소) × 부하.
  // 고정 증가(속사 +0.8)끼리는 더하고, 배율 아이템과 감소는 곱한다. 아래는 쿨타임으로 계산한다.
  // 가속 인챈트: 고정 증가에 더한다.
  let up = board.enchantsOn(input).filter((e) => e === 'haste').length * ENCHANT.haste;
  let mul = board.accelFor(input);
  for (const { part: e } of board.effectsOn(input)) {
    const rate = e.mod?.rate ?? 0;
    if (rate >= 0) up += rate;
    else mul *= cooldownMulOf(rate);
  }
  mul /= 1 + up;
  // 와이어 부하를 공격 속도에 걸면 공격 횟수에 그대로 곱한다: +20%면 1.2배 자주, −20%면 0.8배(쿨타임 ×1.25),
  // −80%면 0.2배(쿨타임 ×5). 공격력에 걸 때와 초당 피해가 같게 변한다.
  const load = board.loadOf(input);
  if (load.stat === 'rate') mul /= load.mul < 1 && board.rateLoadRelief ? 1 - (1 - load.mul) / 2 : load.mul;
  return (part!.cooldown ?? 1) * mul;
}
