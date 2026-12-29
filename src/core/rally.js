import { walkDistances, tracePathToStart } from './pathfinding.js';
import { RALLY } from '../data/balance.js';

/**
 * 6W 일회성 집결 핑. 찍는 순간 살아 있던 소인만 unit.rallyTarget·rallyTimer를 받고,
 * 도착하거나 그 자리에서 싸움·채굴을 시작하거나 시간이 지나면 스스로 풀린다. 나중에 나온 소인은 영향을 받지 않는다
 */

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const fields = new WeakMap(); // 핑 → { version, dist, prev }. 같은 핑을 받은 소인들이 걸음 지도를 같이 쓴다

export function orderRally(unit, target) {
  unit.rallyTarget = target;
  unit.rallyTimer = RALLY.holdSec;
  unit.evading = null;
  unit.foe = null;
  unit.path = [];
  unit.attacking = false;
}

export function endRally(unit) {
  unit.rallyTarget = null;
  unit.rallyTimer = 0;
}

/** 아직 드러나지 않은 깊은 블록을 찍었는지 */
const isDeep = (grid, target) => !grid.isExposed(Math.round(target.x), Math.round(target.y));

/** 핑 칸(막혀 있으면 가장 가까운 열린 칸)까지의 길. 갈 수 없으면 빈 배열 */
export function pathToRally(grid, unit) {
  const target = unit.rallyTarget;
  let field = fields.get(target);
  if (!field || field.version !== grid.version) {
    const goal = nearestOpen(grid, target);
    field = { version: grid.version, ...(goal && walkDistances(grid, goal.x, goal.y)) };
    fields.set(target, field);
  }
  const from = grid.index(unit.cell.x, unit.cell.y);
  if (!field.dist || field.dist[from] === -1) return [];
  return tracePathToStart(grid, field.prev, from);
}

/**
 * 핑을 받은 소인의 한 틱. 핑을 따르느라 이번 틱을 썼으면 true, 평소 행동으로 넘어가면 false
 * - 핑이 빈칸이면 하던 일을 놓고 걸어간다
 * - 핑이 드러난 블록 위면 그 블록으로 가서 판다. 파기 시작하면 핑은 풀리고 그 블록은 마저 부순다
 * - 핑이 아직 묻힌 블록 위면 RALLY.holdSec 동안 핑에 가까운 블록을 이어 파며 들어간다 (6X). 시간이 다 되면 저절로 풀린다
 */
export function stepRally(state, unit, dtSec) {
  const target = unit.rallyTarget;
  const { grid } = state;
  const foeThere = state.monsters.some((m) => m.alive && gap(m, target) <= RALLY.arriveRadius + (m.def.bodyRadius ?? 0) && state.canReach(unit, m));
  if (foeThere) {
    endRally(unit);
    return false;
  }
  if (!grid.isOpen(Math.round(target.x), Math.round(target.y))) {
    state._dig(unit, dtSec);
    // 6X: 찍은 블록이 아직 안쪽에 묻혀 있으면 겉블록 하나로 풀지 않고, 시간이 다 될 때까지 그쪽으로 파고든다
    if (!unit.target || (unit.attacking && !isDeep(grid, target))) endRally(unit);
    return true;
  }
  if (gap(unit, target) > RALLY.arriveRadius) {
    if (unit.target) state._release(unit);
    if (!unit.path.length) unit.path = pathToRally(grid, unit);
    if (unit.path.length) {
      unit.attacking = false;
      unit.walk(unit.moveSpeed * dtSec, grid);
      return true;
    }
  }
  unit.path = [];
  endRally(unit);
  return false;
}

function nearestOpen(grid, { x, y }) {
  const cx = Math.round(x);
  const cy = Math.round(y);
  let best = null;
  let bestD = Infinity;
  for (let ty = cy - 3; ty <= cy + 3; ty++) {
    for (let tx = cx - 3; tx <= cx + 3; tx++) {
      const d = Math.hypot(tx - x, ty - y);
      if (d < bestD && grid.isOpen(tx, ty)) {
        best = { x: tx, y: ty };
        bestD = d;
      }
    }
  }
  return best;
}
