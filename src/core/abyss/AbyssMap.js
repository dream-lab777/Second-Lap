// 심연 지도: 폭 고정, 아래로 청크 단위 무한 생성. 같은 시드면 같은 지형이 나온다.
// 좌표는 칸 단위이며 y는 깊이(행 = 1m). 지형과 안개는 저장하지 않는다
import { createRng, pickWeighted } from '../rng.js';
import { ABYSS_MAP, ABYSS_TILES, ABYSS_SCALING } from '../../data/abyssBalance.js';

const T = Object.fromEntries(Object.entries(ABYSS_TILES).map(([name, def]) => [name, def.code]));
const BY_CODE = Object.fromEntries(Object.entries(ABYSS_TILES).map(([name, def]) => [def.code, { ...def, name }]));

/** 안개 값: 0 미탐사(검정) / 1 탐사함(반투명) / 2 지금 시야 */
export const FOG = { UNSEEN: 0, EXPLORED: 1, VISIBLE: 2 };
export const TILE_CODES = T;
export const tileDef = (code) => BY_CODE[code];

/** y행이 보스방 관문 행인지 (50, 100, 150, …m) */
export const isGateRow = (y) => y > 0 && y % ABYSS_MAP.bossEvery === 0;
/** y행이 보스방 안인지 (관문 바로 위 arenaRows행) */
export const arenaOf = (y) => {
  const gate = Math.ceil((y + 1) / ABYSS_MAP.bossEvery) * ABYSS_MAP.bossEvery;
  return y >= gate - ABYSS_MAP.arenaRows && y < gate ? gate : null;
};

export class AbyssMap {
  /** @param seed 판 시드. 청크마다 seed와 청크 번호로 따로 난수를 만든다 */
  constructor(seed) {
    this.seed = seed >>> 0;
    this.width = ABYSS_MAP.width;
    this.chunkRows = ABYSS_MAP.chunkRows;
    this.chunks = new Map(); // 번호 → { tiles, hp, fog, spawns }
    this.version = 0; // 타일이 바뀔 때마다 오른다 (view가 다시 그릴지 판단)
    this.fogVersion = 0;
    this.openGates = new Set(); // 열린 관문 깊이
  }

  // ── 조회 ──────────────────────────────────────────────

  inside(x, y) {
    return x >= 0 && x < this.width && y >= 0;
  }

  chunk(index) {
    let c = this.chunks.get(index);
    if (!c) {
      c = this._generate(index);
      this.chunks.set(index, c);
    }
    return c;
  }

  _cell(x, y) {
    const c = this.chunk(Math.floor(y / this.chunkRows));
    return { c, i: (y % this.chunkRows) * this.width + x };
  }

  /** 타일 코드. 바깥은 벽 */
  get(x, y) {
    x = Math.round(x);
    y = Math.round(y);
    if (!this.inside(x, y)) return T.wall;
    const { c, i } = this._cell(x, y);
    return c.tiles[i];
  }

  isSolid(x, y) {
    return BY_CODE[this.get(x, y)].solid;
  }

  isBreakable(x, y) {
    const def = BY_CODE[this.get(x, y)];
    return def.solid && !def.unbreakable;
  }

  /** 남은 타일 hp */
  hpAt(x, y) {
    if (!this.inside(x, y)) return 0;
    const { c, i } = this._cell(x, y);
    return c.hp[i];
  }

  /** 깊이에 따라 커진 타일 최대 hp */
  maxHpOf(code, y) {
    const def = BY_CODE[code];
    return def.hp ? def.hp * (1 + y * ABYSS_SCALING.tileHpPerMeter) : 0;
  }

  fogAt(x, y) {
    if (!this.inside(x, y)) return FOG.UNSEEN;
    const { c, i } = this._cell(x, y);
    return c.fog[i];
  }

  // ── 변경 ──────────────────────────────────────────────

  /**
   * 타일에 채굴 피해를 준다
   * @returns {null | { broken: boolean, code, x, y }} 부술 수 없는 타일이면 null
   */
  damage(x, y, amount) {
    if (!this.isBreakable(x, y)) return null;
    const { c, i } = this._cell(x, y);
    const code = c.tiles[i];
    c.hp[i] -= amount;
    if (c.hp[i] > 0) return { broken: false, code, x, y };
    c.tiles[i] = T.empty;
    c.hp[i] = 0;
    this.version++;
    return { broken: true, code, x, y };
  }

  set(x, y, code) {
    if (!this.inside(x, y)) return;
    const { c, i } = this._cell(x, y);
    c.tiles[i] = code;
    c.hp[i] = this.maxHpOf(code, y);
    this.version++;
  }

  /** 보스를 잡으면 그 관문 행을 연다 */
  openGate(gateY) {
    this.openGates.add(gateY);
    for (let x = 0; x < this.width; x++) if (this.get(x, gateY) === T.gate) this.set(x, gateY, T.empty);
  }

  /** 출격 지점 주변을 비운다 (체크포인트 출발) */
  clearArea(cx, cy, rx, ry) {
    for (let y = cy - ry; y <= cy + ry; y++) {
      for (let x = cx - rx; x <= cx + rx; x++) {
        if (this.inside(x, y) && this.isBreakable(x, y)) this.set(x, y, T.empty);
      }
    }
  }

  /**
   * 시야 갱신: 이전 시야(2)는 탐사함(1)으로 내리고, 반경 안을 2로 올린다
   * @returns 바뀐 칸이 있으면 true
   */
  updateVision(cx, cy, radius) {
    let changed = false;
    const r2 = radius * radius;
    for (const key of this._visible ?? []) {
      const [x, y] = key;
      const { c, i } = this._cell(x, y);
      if (c.fog[i] === FOG.VISIBLE && (x - cx) ** 2 + (y - cy) ** 2 > r2) {
        c.fog[i] = FOG.EXPLORED;
        changed = true;
      }
    }
    const visible = [];
    const r = Math.ceil(radius);
    for (let y = Math.max(0, Math.floor(cy) - r); y <= Math.ceil(cy) + r; y++) {
      for (let x = Math.max(0, Math.floor(cx) - r); x <= Math.min(this.width - 1, Math.ceil(cx) + r); x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > r2) continue;
        const { c, i } = this._cell(x, y);
        if (c.fog[i] !== FOG.VISIBLE) {
          c.fog[i] = FOG.VISIBLE;
          changed = true;
        }
        visible.push([x, y]);
      }
    }
    this._visible = visible;
    if (changed) this.fogVersion++;
    return changed;
  }

  /** 지금까지 만든 깊이 (지도 창 크기) */
  get generatedRows() {
    return this.chunks.size ? (Math.max(...this.chunks.keys()) + 1) * this.chunkRows : 0;
  }

  // ── 생성 ──────────────────────────────────────────────

  /** 청크 하나 생성. 다른 청크에 의존하지 않아 어느 순서로 만들어도 같다 */
  _generate(index) {
    const W = this.width;
    const R = this.chunkRows;
    const rng = createRng((this.seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0);
    const tiles = new Uint8Array(W * R);
    const top = index * R;
    const idx = (x, y) => (y - top) * W + x;
    const inChunk = (x, y) => x >= 0 && x < W && y >= top && y < top + R;

    // 1) 깊이에 따라 암석과 단단한 암석
    const hr = ABYSS_MAP.hardRatio;
    for (let y = top; y < top + R; y++) {
      const hard = Math.min(hr.max, hr.base + hr.perMeter * y);
      for (let x = 0; x < W; x++) tiles[idx(x, y)] = rng() < hard ? T.hard : T.rock;
    }

    // 2) 지렁이 굴: 몬스터가 다니고 시야가 트이는 빈 길
    const wm = ABYSS_MAP.worms;
    const worms = wm.min + Math.floor(rng() * (wm.max - wm.min + 1));
    for (let w = 0; w < worms; w++) {
      let x = 2 + rng() * (W - 4);
      let y = top + rng() * R;
      let angle = rng() * Math.PI * 2;
      const len = wm.length[0] + Math.floor(rng() * (wm.length[1] - wm.length[0]));
      const wide = rng() < wm.wideChance;
      for (let s = 0; s < len; s++) {
        const cx = Math.round(x);
        const cy = Math.round(y);
        for (const [dx, dy] of wide ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0], [1, 0]]) {
          if (inChunk(cx + dx, cy + dy)) tiles[idx(cx + dx, cy + dy)] = T.empty;
        }
        angle += (rng() - 0.5) * 0.9;
        x = Math.min(W - 2, Math.max(1, x + Math.cos(angle)));
        y += Math.sin(angle) * 0.7;
        if (y < top || y >= top + R) angle = -angle;
        y = Math.min(top + R - 1, Math.max(top, y));
      }
    }

    // 3) 특수 광맥 덩어리 (금맥, 깊으면 수정맥)
    const vm = ABYSS_MAP.veins;
    const veins = vm.perChunk[0] + Math.floor(rng() * (vm.perChunk[1] - vm.perChunk[0] + 1));
    for (let v = 0; v < veins; v++) {
      let x = Math.floor(rng() * W);
      let y = top + Math.floor(rng() * R);
      const code = y >= vm.crystalFromDepth && rng() < 0.5 ? T.crystalVein : T.goldVein;
      const size = vm.size[0] + Math.floor(rng() * (vm.size[1] - vm.size[0] + 1));
      for (let s = 0; s < size; s++) {
        if (inChunk(x, y)) tiles[idx(x, y)] = code;
        const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][pickWeighted([1, 1, 1, 1], rng)];
        x = Math.min(W - 1, Math.max(0, x + dx));
        y += dy;
      }
    }

    // 4) 출발 지점과 보스방
    for (let y = top; y < top + R; y++) {
      if (y < ABYSS_MAP.surfaceRows) for (let x = 0; x < W; x++) tiles[idx(x, y)] = T.empty;
      const gate = arenaOf(y);
      if (gate !== null) {
        const m = ABYSS_MAP.arenaMargin;
        const topRow = gate - ABYSS_MAP.arenaRows;
        for (let x = 0; x < W; x++) {
          const edge = x < m || x >= W - m;
          // 방 윗줄 가운데 3칸은 입구로 비워 둔다
          const door = y === topRow && Math.abs(x - Math.floor(W / 2)) <= 1;
          if (edge) tiles[idx(x, y)] = T.wall;
          else if (y === topRow && !door) tiles[idx(x, y)] = T.wall;
          else tiles[idx(x, y)] = T.arena;
        }
      }
      if (isGateRow(y)) for (let x = 0; x < W; x++) tiles[idx(x, y)] = this.openGates.has(y) ? T.empty : T.gate;
    }

    const hp = new Float32Array(W * R);
    for (let i = 0; i < tiles.length; i++) hp[i] = this.maxHpOf(tiles[i], top + Math.floor(i / W));
    const fog = new Uint8Array(W * R);
    this.version++;
    return { tiles, hp, fog, rng: createRng((this.seed ^ Math.imul(index + 7, 0x85ebca6b)) >>> 0) };
  }

  /** 청크의 빈 칸 목록 (몬스터 배치용) */
  emptyCells(index) {
    const c = this.chunk(index);
    const out = [];
    for (let i = 0; i < c.tiles.length; i++) {
      if (c.tiles[i] === T.empty) out.push({ x: i % this.width, y: index * this.chunkRows + Math.floor(i / this.width) });
    }
    return out;
  }
}
