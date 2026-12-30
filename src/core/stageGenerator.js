import { BlockGrid } from './BlockGrid.js';
import { BLOCK_TYPES, FIELD_MARGIN } from '../data/balance.js';
import { SILHOUETTES } from '../data/stages.js';

const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIR8 = [...DIR4, [1, 1], [1, -1], [-1, 1], [-1, -1]];
const MAX_TRIES = 30;

/**
 * 스테이지 정의 → 블록 격자 (MVP 4.5A).
 * 1) 실루엣 모양(SHAPES)으로 덩어리 칸을 정하고, 가장 큰 덩어리 하나만 남긴다
 * 2) 바깥에서의 직선 거리가 외피 두께 이하면 외피, 더 깊으면 중층
 * 3) 중층 깊은 곳에 1×1 코어 여러 개를 사방으로 흩어 숨기고(주변 8칸도 중층, 6O), 유물·둥지·포탑을 묻는다
 * 배치가 안 되면 같은 난수 흐름으로 모양을 다시 뽑는다
 * @param stage 맵 정의 (data/stages.js의 STAGES 또는 stageProgress.mapLayout의 결과)
 * @param hpMul 스테이지 번호에 따른 블록 체력 배율 (core/stageProgress.js)
 */
export function generateStage(stage, rng, hpMul = 1) {
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const grid = tryGenerate(stage, rng);
    if (!grid) continue;
    applyHpMul(grid, hpMul);
    if (stage.hpMul && stage.hpMul !== 1) soften(grid, stage.hpMul);
    grid.refreshOpen();
    if (!coresReachable(grid)) continue;
    return grid;
  }
  throw new Error(`맵을 만들지 못했습니다 (${stage.silhouette ?? 'round'}). stages.js의 특수 블록 수나 실루엣 수치를 줄이세요.`);
}

function tryGenerate(stage, rng) {
  const size = stage.gridSize + (stage.margin ?? FIELD_MARGIN) * 2; // 짝수 크기면 중심(mid)이 칸 사이(x.5)라 모양이 그대로 대칭이다
  const shape = SILHOUETTES[stage.silhouette ?? 'round'] ?? SILHOUETTES.round;
  const mid = (size - 1) / 2;
  const R = stage.radius;
  const maxR = (stage.gridSize - 1) / 2;
  const ctx = { stage, shape, R, maxR, rng };

  // 1) 모양
  const inShape = SHAPES[shape.id](ctx);
  const solid = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - mid;
      const dy = y - mid;
      if (Math.abs(dx) > maxR + 0.3 || Math.abs(dy) > maxR + 0.3) continue;
      if (inShape(dx, dy)) solid[y * size + x] = 1;
    }
  }
  keepLargest(solid, size);
  const cavity = shape.cavities ? carveCavities(solid, size, mid, ctx) : new Uint8Array(size * size);

  // 2) 층: 바깥(테두리와 이어진 빈칸)까지의 직선 거리
  const depth = depthFromOutside(solid, cavity, size);
  const shellDepth = R * (1 - stage.rockRatio) * (shape.shellMul ?? 1);
  const isMid = (x, y) => x >= 0 && y >= 0 && x < size && y < size && solid[y * size + x] === 1 && depth[y * size + x] > shellDepth;

  // 3) 코어: 주변 8칸까지 전부 중층인 자리 중 어느 정도 깊은 곳에 흩어 놓는다
  const spots = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (isMid(x, y) && DIR8.every(([ox, oy]) => isMid(x + ox, y + oy))) spots.push({ x, y });
    }
  }
  if (spots.length === 0) return null;
  const deepest = Math.max(...spots.map((p) => depth[p.y * size + p.x]));
  const deep = spots.filter((p) => depth[p.y * size + p.x] >= deepest * stage.cores.depth);
  const cores = pickCores(deep, stage.cores, stage.gridSize, mid, rng);
  if (!cores) return null;

  const grid = new BlockGrid(size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!solid[y * size + x]) continue;
      grid.setBlock(x, y, isMid(x, y) ? 'rock' : 'shell');
    }
  }
  for (const c of cores) grid.setBlock(c.x, c.y, 'core');
  grid.silhouette = shape.id;
  if (!buryBlocks(grid, stage, rng)) return null;
  return grid;
}

// ── 실루엣 6종. (dx, dy) = 맵 중심에서의 칸 차이 → 덩어리 칸이면 true ──

const SHAPES = {
  /** 1) 불규칙 암석: 사인파를 겹친 둥근 덩어리 */
  round: ({ stage, R, maxR, rng }) => {
    const waves = [2, 3, 5].map((freq) => ({ freq, phase: rng() * Math.PI * 2 }));
    return (dx, dy) => {
      const angle = Math.atan2(dy, dx);
      const wave = waves.reduce((s, w) => s + Math.sin(angle * w.freq + w.phase), 0) / waves.length;
      return Math.hypot(dx, dy) <= Math.min(maxR + 0.3, R + wave * stage.wobble);
    };
  },

  /** 2) 거대 보물상자: 직사각형 몸통 + 네 모서리 장식 + 아래 자물쇠 */
  chest: ({ shape, R }) => {
    const a = R * shape.halfW;
    const b = R * shape.halfH;
    const k = R * shape.knob;
    const lock = R * shape.lock;
    return (dx, dy) => {
      if (Math.abs(dx) <= a && Math.abs(dy) <= b) return true;
      if (Math.abs(Math.abs(dx) - a) <= k && Math.abs(Math.abs(dy) - b) <= k) return true;
      return Math.abs(dx) <= lock && dy > b && dy <= b + lock * 1.4;
    };
  },

  /** 3) 십자형 고대 유적: 가운데 광장과 네 팔. 팔 끝은 무너져 있다 */
  ruin: ({ shape, R, rng }) => {
    const arm = R * shape.arm;
    const plaza = R * shape.plaza;
    const broken = new Map();
    return (dx, dy) => {
      const inArm = (Math.abs(dx) <= arm && Math.abs(dy) <= R) || (Math.abs(dy) <= arm && Math.abs(dx) <= R);
      const inPlaza = Math.max(Math.abs(dx), Math.abs(dy)) <= plaza;
      if (!inArm && !inPlaza) return false;
      if (inPlaza || Math.max(Math.abs(dx), Math.abs(dy)) < R * 0.82) return true;
      const key = `${dx},${dy}`;
      if (!broken.has(key)) broken.set(key, rng() >= shape.erode);
      return broken.get(key);
    };
  },

  /** 4) 수정 군집: 육각형 몸통에서 뾰족한 수정 기둥이 뻗는다 */
  crystal: ({ shape, R, maxR, rng }) => {
    const base = R * shape.base;
    const [min, max] = shape.spikes;
    const count = min + Math.floor(rng() * (max - min + 1));
    const turn = rng() * Math.PI * 2;
    const spikes = Array.from({ length: count }, (_, i) => {
      const angle = turn + (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.4;
      return { cos: Math.cos(angle), sin: Math.sin(angle), length: Math.min(maxR, R * (0.9 + rng() * 0.12)), width: R * shape.spikeWidth };
    });
    const hex = Array.from({ length: 6 }, (_, i) => [Math.cos(turn + (i * Math.PI) / 3), Math.sin(turn + (i * Math.PI) / 3)]);
    return (dx, dy) => {
      if (hex.every(([cx, cy]) => dx * cx + dy * cy <= base)) return true;
      return spikes.some((s) => {
        const t = dx * s.cos + dy * s.sin;
        const side = Math.abs(-dx * s.sin + dy * s.cos);
        return t >= 0 && t <= s.length && side <= s.width * (1 - t / s.length) + 0.5;
      });
    };
  },

  /** 5) 동굴 암반: 둥근 덩어리 (안쪽 빈 굴은 carveCavities가 판다) */
  cave: (ctx) => SHAPES.round(ctx),

  /** 6) 고대 모루상: 뿔이 달린 윗면, 굵은 허리, 넓은 받침 */
  statue: ({ R }) => (dx, dy) => {
    const top = dy >= -0.86 * R && dy <= -0.24 * R;
    if (top && Math.abs(dx) <= 0.62 * R) return true;
    // 왼쪽 뿔: 끝으로 갈수록 얇아진다
    if (top && dx < -0.62 * R && dx >= -0.98 * R) {
      const t = (dx + 0.98 * R) / (0.36 * R);
      return dy <= -0.86 * R + 0.62 * R * t;
    }
    if (top && dx > 0.62 * R && dx <= 0.8 * R) return dy <= -0.5 * R; // 오른쪽 뒤꿈치
    if (dy > -0.24 * R && dy <= 0.42 * R) return Math.abs(dx) <= 0.56 * R; // 허리
    if (dy > 0.42 * R && dy <= 0.9 * R) return Math.abs(dx) <= 0.86 * R; // 받침
    return false;
  },
};

/** 4방향으로 이어진 가장 큰 덩어리만 남긴다 (떨어진 조각 없음) */
function keepLargest(solid, size) {
  const label = new Int32Array(size * size).fill(-1);
  let best = -1;
  let bestCount = 0;
  let next = 0;
  for (let i = 0; i < solid.length; i++) {
    if (!solid[i] || label[i] !== -1) continue;
    const id = next++;
    let count = 0;
    const stack = [i];
    label[i] = id;
    while (stack.length) {
      const cur = stack.pop();
      count++;
      const cx = cur % size;
      const cy = (cur - cx) / size;
      for (const [ox, oy] of DIR4) {
        const nx = cx + ox;
        const ny = cy + oy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const ni = ny * size + nx;
        if (solid[ni] && label[ni] === -1) {
          label[ni] = id;
          stack.push(ni);
        }
      }
    }
    if (count > bestCount) {
      bestCount = count;
      best = id;
    }
  }
  for (let i = 0; i < solid.length; i++) if (label[i] !== best) solid[i] = 0;
}

/** [동굴] 덩어리 안쪽에 막힌 빈 굴을 판다. 굴은 열린 칸이 아니라 뚫리기 전까지 들어갈 수 없다 */
function carveCavities(solid, size, mid, { shape, R, rng }) {
  const cavity = new Uint8Array(size * size);
  const [min, max] = shape.cavities;
  const count = min + Math.floor(rng() * (max - min + 1));
  const turn = rng() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    const angle = turn + (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.6;
    const dist = R * (0.42 + rng() * 0.16);
    const r = shape.cavityRadius[0] + rng() * (shape.cavityRadius[1] - shape.cavityRadius[0]);
    const cx = mid + Math.cos(angle) * dist;
    const cy = mid + Math.sin(angle) * dist;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (Math.hypot(x - cx, y - cy) > r) continue;
        const k = y * size + x;
        if (solid[k]) {
          solid[k] = 0;
          cavity[k] = 1;
        }
      }
    }
  }
  return cavity;
}

/** 덩어리 칸마다 바깥 빈칸(굴 제외)까지의 가장 가까운 직선 거리 */
function depthFromOutside(solid, cavity, size) {
  const edge = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (solid[i] || cavity[i]) continue;
      if (DIR4.some(([ox, oy]) => solid[(y + oy) * size + (x + ox)] === 1)) edge.push([x, y]);
    }
  }
  const depth = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!solid[y * size + x]) continue;
      let best = Infinity;
      for (const [ex, ey] of edge) best = Math.min(best, (ex - x) ** 2 + (ey - y) ** 2);
      depth[y * size + x] = Math.sqrt(best);
    }
  }
  return depth;
}

/**
 * 중층 블록 일부를 유물·둥지·레이저 포탑으로 바꾼다. 서로 buriedSpacing칸,
 * 포탑끼리는 turretSpacing칸 이상 떨어뜨린다. 코어와 맞닿은 칸(대각선 포함)은 쓰지 않는다. 실패하면 false
 */
function buryBlocks(grid, stage, rng) {
  const { buried = {}, buriedSpacing, turrets = [0, 0], turretSpacing = 0 } = stage;
  const [min, max] = turrets;
  const turretCount = min + Math.floor(rng() * (max - min + 1));
  const types = [
    ...Array(turretCount).fill('turret'),
    ...Object.entries(buried).flatMap(([type, count]) => Array(count).fill(type)),
  ];
  if (types.length === 0) return true;
  const cores = grid.blocks.filter((b) => b?.type === 'core');
  const rocks = grid.blocks.filter((b) => b?.type === 'rock' && cores.every((c) => Math.max(Math.abs(b.x - c.x), Math.abs(b.y - c.y)) > 1));
  const apart = (a, b, gap) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) >= gap;

  for (let attempt = 0; attempt < 120; attempt++) {
    const spots = [];
    const order = shuffle(rocks, rng);
    for (const type of types) {
      const spot = order.find((b) => !spots.some((s) => s.block === b
        || !apart(s.block, b, s.type === 'turret' && type === 'turret' ? Math.max(turretSpacing, buriedSpacing) : buriedSpacing)));
      if (!spot) break;
      spots.push({ block: spot, type });
    }
    if (spots.length === types.length) {
      for (const { block, type } of spots) grid.setBlock(block.x, block.y, type);
      return true;
    }
  }
  return false;
}

/** 넓은 맵의 외피·중층 블록을 무르게 한다. 코어와 포탑은 그대로 */
function soften(grid, mul) {
  for (const b of grid.blocks) if (b && b.type !== 'core' && !BLOCK_TYPES[b.type].turret) b.hp = b.maxHp = Math.max(1, Math.round(b.maxHp * mul));
}

function applyHpMul(grid, hpMul) {
  if (hpMul === 1) return;
  for (const b of grid.blocks) if (b) b.hp = b.maxHp = Math.round(b.maxHp * hpMul);
}

/**
 * 보스 토벌전 경기장 (MVP 4.5A). 가운데는 비어 있고(보스 자리), 바깥에 작은 암석 고리,
 * 보스 양옆에 호위 포탑. 고리에는 소인이 드나드는 틈이 있다
 * @param raid data/stages.js의 RAIDS 항목
 */
export function generateRaid(raid, rng, hpMul = 1) {
  const size = raid.arena + FIELD_MARGIN * 2;
  const grid = new BlockGrid(size);
  const mid = (size - 1) / 2;
  const { inner, outer, gaps, gapWidth } = raid.ring;
  const turn = rng() * Math.PI * 2;
  const gapAngles = Array.from({ length: gaps }, (_, i) => turn + (i / gaps) * Math.PI * 2);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.hypot(x - mid, y - mid);
      if (dist < inner || dist > outer) continue;
      const angle = Math.atan2(y - mid, x - mid);
      const inGap = gapAngles.some((g) => Math.abs(Math.atan2(Math.sin(angle - g), Math.cos(angle - g))) < gapWidth);
      if (!inGap) grid.setBlock(x, y, 'shell');
    }
  }
  const side = rng() * Math.PI * 2;
  for (let i = 0; i < raid.turrets; i++) {
    const angle = side + (i / raid.turrets) * Math.PI * 2;
    grid.setBlock(Math.round(mid + Math.cos(angle) * raid.turretDistance), Math.round(mid + Math.sin(angle) * raid.turretDistance), 'turret');
  }
  grid.arenaCenter = { x: Math.round(mid), y: Math.round(mid) };
  applyHpMul(grid, hpMul);
  grid.refreshOpen();
  return grid;
}

/**
 * 코어 자리 고르기 (6O). 첫 자리는 무작위, 다음부터는 무작위 후보 몇 곳 중 이미 놓은 코어에서 가장 먼 곳.
 * 간격을 지킬 자리가 없으면 간격을 1칸씩 줄이고, minSpacing으로도 안 되거나 한쪽에 쏠리면 null (모양부터 다시 뽑는다)
 */
function pickCores(spots, { count, spacing, minSpacing, sectors }, gridSize, mid, rng) {
  const CANDIDATES = 6;
  for (let gap = spacing[gridSize] ?? minSpacing; gap >= minSpacing; gap--) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const picked = [];
      while (picked.length < count) {
        const near = (p) => Math.min(...picked.map((c) => Math.hypot(c.x - p.x, c.y - p.y)));
        const free = picked.length ? spots.filter((p) => near(p) >= gap) : spots;
        if (free.length === 0) break;
        const tries = Array.from({ length: picked.length ? CANDIDATES : 1 }, () => free[Math.floor(rng() * free.length)]);
        picked.push(tries.reduce((a, b) => (picked.length && near(b) > near(a) ? b : a)));
      }
      if (picked.length === count && coreSectors(picked, mid) >= Math.min(sectors, count)) return picked;
    }
  }
  return null;
}

/** 코어가 덩어리 가운데에서 볼 때 몇 방향(네 모서리 쪽)에 있는지 */
export function coreSectors(cores, mid) {
  return new Set(cores.map((c) => (c.x >= mid ? 1 : 0) + (c.y >= mid ? 2 : 0))).size;
}

/** 모든 블록을 파 들어갈 때 코어 전부에 닿을 수 있는지: 노출된 블록에서 블록과 빈칸을 따라 번져 본다 */
function coresReachable(grid) {
  const seen = new Set(grid.exposed);
  const stack = [...seen];
  while (stack.length) {
    const i = stack.pop();
    const x = i % grid.size;
    const y = (i - x) / grid.size;
    for (const [dx, dy] of DIR4) {
      if (!grid.inside(x + dx, y + dy)) continue;
      const next = grid.index(x + dx, y + dy);
      if (seen.has(next)) continue;
      seen.add(next);
      stack.push(next);
    }
  }
  return grid.blocks.every((b) => b?.type !== 'core' || seen.has(b.index));
}

/** 막힌 빈칸 (동굴 굴처럼 열린 칸과 이어지지 않은 빈칸) 수. 테스트·디버그용 */
export function sealedCells(grid) {
  let n = 0;
  for (let i = 0; i < grid.blocks.length; i++) if (!grid.blocks[i] && !grid.open[i]) n++;
  return n;
}

export function shuffle(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
