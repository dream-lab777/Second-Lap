// 직선 먼저, 대각선 나중: 같은 거리면 곧은 길이 선택된다
const DIR8 = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

/**
 * (sx, sy)에서 열린 칸을 따라 걸어서 갈 수 있는 모든 칸까지의 걸음 수.
 * 대각선은 양옆 칸이 모두 열려 있을 때만 허용한다 (블록 모서리 통과 방지).
 * @returns {{ dist: Int16Array, prev: Int32Array }} 못 가는 칸은 dist = -1
 */
export function walkDistances(grid, sx, sy) {
  const { size } = grid;
  const dist = new Int16Array(size * size).fill(-1);
  const prev = new Int32Array(size * size).fill(-1);
  const queue = [grid.index(sx, sy)];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % size;
    const cy = (cur - cx) / size;
    for (const [dx, dy] of DIR8) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!grid.isOpen(nx, ny)) continue;
      if (dx && dy && !(grid.isOpen(cx + dx, cy) && grid.isOpen(cx, cy + dy))) continue;
      const ni = grid.index(nx, ny);
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  return { dist, prev };
}

/** walkDistances의 시작 칸 → 목적지 칸 경로. 직선으로 갈 수 있는 중간 칸은 생략한다 */
export function tracePath(grid, prev, goalIndex) {
  return straighten(grid, cellsToStart(grid, prev, goalIndex).reverse());
}

/** 반대 방향: 주어진 칸 → walkDistances의 시작 칸 경로 (여럿이 같은 상대를 쫓을 때 계산을 공유) */
export function tracePathToStart(grid, prev, fromIndex) {
  return straighten(grid, cellsToStart(grid, prev, fromIndex));
}

function cellsToStart({ size }, prev, index) {
  const cells = [];
  for (let i = index; i !== -1; i = prev[i]) cells.push({ x: i % size, y: Math.floor(i / size) });
  return cells;
}

function straighten(grid, cells) {
  const path = [];
  let from = 0;
  while (from < cells.length - 1) {
    let to = cells.length - 1;
    while (to > from + 1 && !hasClearLine(grid, cells[from], cells[to])) to--;
    path.push(cells[to]);
    from = to;
  }
  return path.length ? path : cells;
}

/** 두 칸 중심을 잇는 폭 있는 직선이 열린 칸만 지나는지 */
function hasClearLine(grid, a, b) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.ceil(len * 4);
  const ox = (-(b.y - a.y) / len) * 0.35;
  const oy = ((b.x - a.x) / len) * 0.35;
  for (let s = 0; s <= steps; s++) {
    const x = a.x + ((b.x - a.x) * s) / steps;
    const y = a.y + ((b.y - a.y) * s) / steps;
    if (!grid.isOpen(Math.round(x + ox), Math.round(y + oy))) return false;
    if (!grid.isOpen(Math.round(x - ox), Math.round(y - oy))) return false;
  }
  return true;
}
