// 심연 지도: 폭 고정, 아래로 청크 단위 무한 생성. 같은 시드면 같은 지형이 나온다.
// 좌표는 칸 단위이며 y는 깊이(행 = 1m). 지형과 안개는 저장하지 않는다
import { createRng, pickWeighted } from '../rng.js';
import { ABYSS_MAP, ABYSS_TILES, ABYSS_SCALING, ABYSS_CHESTS, ABYSS_MERCHANT, ABYSS_PORTAL } from '../../data/abyssBalance.js';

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

const nameOf = (code) => BY_CODE[code].name;

/** 깊이에 따른 상자 등급 (깊을수록 황금·심연이 잘 나온다) */
export function rollChestTier(rng, y) {
  const entries = Object.entries(ABYSS_CHESTS.tiers);
  const weights = entries.map(([, t]) => t.weight.base + t.weight.perMeter * y);
  return entries[pickWeighted(weights, rng)][0];
}

export class AbyssMap {
  /**
   * @param seed 판 시드. 청크마다 seed와 청크 번호로 따로 난수를 만든다
   * @param opts 5B 배치 배율: chestRateMul(상자·상인), portalRateMul, portals(환생 1회 이상이면 true)
   */
  constructor(seed, opts = {}) {
    this.opts = { chestRateMul: 1, portalRateMul: 1, portals: false, ...opts };
    this.merchantChunks = new Set(); // 상인이 나온 청크 (한 판에 maxPerRun명, 이웃 청크 연속 금지)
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

    // 5) 5B 보물 상자·떠돌이 상인·차원 포탈. 지형과 다른 난수를 써서 5A 지형은 그대로다
    const objects = this._placeObjects(index, tiles, top, idx, inChunk);

    const hp = new Float32Array(W * R);
    for (let i = 0; i < tiles.length; i++) hp[i] = this.maxHpOf(tiles[i], top + Math.floor(i / W));
    const fog = new Uint8Array(W * R);
    this.version++;
    return { tiles, hp, fog, objects, rng: createRng((this.seed ^ Math.imul(index + 7, 0x85ebca6b)) >>> 0) };
  }

  /** 상자·상인·포탈을 놓을 수 있는 행인지 (출발 지점·보스방·관문 제외) */
  _objectRow(y) {
    return y >= ABYSS_MAP.surfaceRows + 2 && arenaOf(y) === null && !isGateRow(y) && arenaOf(y + 1) === null && arenaOf(y - 1) === null;
  }

  _placeObjects(index, tiles, top, idx, inChunk) {
    const W = this.width;
    const R = this.chunkRows;
    const rng = createRng((this.seed ^ Math.imul(index + 13, 0xc2b2ae35)) >>> 0);
    const objects = [];
    const taken = (x, y) => objects.some((o) => Math.abs(o.x - x) <= 1 && Math.abs(o.y - y) <= 1);
    const solidAt = (x, y) => !inChunk(x, y) || ABYSS_TILES[nameOf(tiles[idx(x, y)])].solid;
    const carve = (cx, cy) => {
      for (let y = cy - 1; y <= cy + 1; y++) {
        for (let x = cx - 1; x <= cx + 1; x++) {
          if (inChunk(x, y) && !BY_CODE[tiles[idx(x, y)]].unbreakable) tiles[idx(x, y)] = T.empty;
        }
      }
    };
    const free = [];
    for (let y = top; y < top + R; y++) {
      if (!this._objectRow(y)) continue;
      for (let x = 1; x < W - 1; x++) if (tiles[idx(x, y)] === T.empty) free.push({ x, y });
    }
    // 보물 상자: 굴 끝(벽 3면 이상)이나 광맥 옆을 먼저 고른다
    const C = ABYSS_CHESTS;
    const nook = free.filter(({ x, y }) => {
      const around = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const walls = around.filter(([dx, dy]) => solidAt(x + dx, y + dy)).length;
      const vein = around.some(([dx, dy]) => inChunk(x + dx, y + dy) && BY_CODE[tiles[idx(x + dx, y + dy)]].vein);
      return walls >= 3 || vein;
    });
    for (let k = 0; k < C.perChunk; k++) {
      if (rng() >= C.chance * this.opts.chestRateMul) continue;
      const list = nook.length ? nook : free;
      if (!list.length) break;
      const cell = list.splice(Math.floor(rng() * list.length), 1)[0];
      if (taken(cell.x, cell.y)) continue;
      objects.push({ id: `chest-${index}-${k}`, kind: 'chest', tier: rollChestTier(rng, cell.y), x: cell.x, y: cell.y });
    }
    // 떠돌이 상인: 3×3 작은 동굴을 파고 가운데에 선다
    const M = ABYSS_MERCHANT;
    if (top + R > M.fromDepth && this.merchantChunks.size < M.maxPerRun && !this.merchantChunks.has(index - 1)
      && rng() < M.chance * this.opts.chestRateMul) {
      const spot = this._roomSpot(rng, top, Math.max(top, M.fromDepth), taken);
      if (spot) {
        carve(spot.x, spot.y);
        this.merchantChunks.add(index);
        objects.push({ id: `merchant-${index}`, kind: 'merchant', x: spot.x, y: spot.y });
      }
    }
    // 차원 포탈: 환생 1회 이상, 청크당 최대 1기. 둘레 3×3을 비워 돌아올 자리를 만든다
    const P = ABYSS_PORTAL;
    if (this.opts.portals && top + R > P.fromDepth && rng() < P.chance * this.opts.portalRateMul) {
      const spot = this._roomSpot(rng, top, Math.max(top, P.fromDepth), taken);
      if (spot) {
        carve(spot.x, spot.y);
        objects.push({ id: `portal-${index}`, kind: 'portal', x: spot.x, y: spot.y, depth: spot.y });
      }
    }
    return objects;
  }

  /** 3×3 방을 팔 가운데 칸 (보스방·관문과 겹치지 않게) */
  _roomSpot(rng, top, from, taken) {
    for (let tries = 0; tries < 12; tries++) {
      const x = 2 + Math.floor(rng() * (this.width - 4));
      const y = from + 1 + Math.floor(rng() * Math.max(1, top + this.chunkRows - 2 - from - 1));
      if (y < top + 1 || y > top + this.chunkRows - 2) continue;
      if (![y - 1, y, y + 1].every((r) => this._objectRow(r)) || taken(x, y)) continue;
      return { x, y };
    }
    return null;
  }

  /** 청크의 상자·상인·포탈 (처음 만들 때 정해진 목록) */
  objectsIn(index) {
    return this.chunk(index).objects;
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
