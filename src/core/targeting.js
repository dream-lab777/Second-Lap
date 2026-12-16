import { walkDistances, tracePath } from './pathfinding.js';
import { TARGETING } from '../data/balance.js';

const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * 소인이 다음에 칠 블록을 고른다.
 * - 평소: 걸어서 가장 가까운 노출 블록
 * - 집결 핑이 있으면: 핑에 가장 가까운 노출 블록
 * @param {(blockIndex: number) => number} crowdOf 그 블록을 이미 노리는 소인 수
 * @param {(blockIndex: number) => boolean} [only] 이 조건을 만족하는 블록만 고른다 (예: 깨어난 포탑)
 * @param {Set<number>} [threats] 먼저 부술 블록 (깨어난 포탑). 점수를 TARGETING.turretBonus만큼 깎는다
 * @returns {{ block: object, stand: {x, y}, path: {x, y}[] } | null}
 */
export function chooseTarget(grid, cell, rally, crowdOf, only = null, threats = null) {
  const { dist, prev } = walkDistances(grid, cell.x, cell.y);
  let best = null;
  let bestScore = Infinity;

  for (const i of grid.exposed) {
    if (only && !only(i)) continue;
    const block = grid.blocks[i];
    let standIndex = -1;
    for (const [dx, dy] of DIR4) {
      if (!grid.isOpen(block.x + dx, block.y + dy)) continue;
      const ni = grid.index(block.x + dx, block.y + dy);
      if (dist[ni] !== -1 && (standIndex === -1 || dist[ni] < dist[standIndex])) standIndex = ni;
    }
    if (standIndex === -1) continue;

    let score = crowdOf(i) * TARGETING.crowdWeight - (threats?.has(i) ? TARGETING.turretBonus : 0);
    if (rally) {
      score += Math.hypot(block.x - rally.x, block.y - rally.y) * TARGETING.rallyWeight;
      score += dist[standIndex] * TARGETING.rallyPathWeight;
    } else {
      score += dist[standIndex] * TARGETING.pathWeight;
    }
    if (score < bestScore) {
      bestScore = score;
      best = { block, standIndex };
    }
  }
  if (!best) return null;

  const path = tracePath(grid, prev, best.standIndex);
  return { block: best.block, stand: path[path.length - 1], path };
}
