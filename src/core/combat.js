/**
 * 부대가 도시에 도착했을 때 결과 반영.
 * - 같은 소유자: 합류
 * - 다른 소유자: 수비력(병력 × 방어 배율)과 차감, 공격 병력이 더 많으면 점령
 * @returns {{ captured: boolean }}
 */
export function resolveArrival(city, troop) {
  if (city.owner === troop.owner) {
    city.troops += troop.count;
    return { captured: false };
  }

  const defenseMul = city.defenseMul; // 3단계 +15%
  const defenseStrength = city.troops * defenseMul;

  if (troop.count > defenseStrength) {
    city.owner = troop.owner;
    city.troops = troop.count - defenseStrength;
    return { captured: true };
  }

  city.troops = (defenseStrength - troop.count) / defenseMul;
  return { captured: false };
}
