import { OWNERS } from '../data/balance.js';

export const Result = { WIN: 'win', LOSE: 'lose' };

/** 진영이 아직 싸울 수 있는지: 도시가 있거나, 이동 중인 부대가 있으면 생존 */
function isAlive(owner, cities, troops) {
  return cities.some((c) => c.owner === owner) || troops.some((t) => t.owner === owner);
}

/**
 * 승패 판정. 플레이어 시점 결과 반환, 진행 중이면 null
 * - 승리: 적 도시 0개 + 적 이동 부대 0
 * - 패배: 내 도시 0개 + 내 이동 부대 0
 */
export function checkResult(cities, troops) {
  if (!isAlive(OWNERS.PLAYER, cities, troops)) return Result.LOSE;
  if (!isAlive(OWNERS.ENEMY, cities, troops)) return Result.WIN;
  return null;
}
