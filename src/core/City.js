import {
  TIERS, BASE_PRODUCTION_PER_SEC, MAX_TROOPS, NEUTRAL_PRODUCES, OWNERS,
} from '../data/balance.js';

/** 병력 수로 등급 정보 조회 */
export function tierInfoFor(troops) {
  for (let i = TIERS.length - 1; i >= 0; i--) {
    if (troops >= TIERS[i].min) return TIERS[i];
  }
  return TIERS[0];
}

export class City {
  constructor({ id, x, y, owner, troops = 0 }) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.owner = owner;
    this.troops = troops; // 내부적으로 실수, 표시는 내림
  }

  get tierInfo() { return tierInfoFor(this.troops); }
  get tier() { return this.tierInfo.tier; }
  get displayTroops() { return Math.floor(this.troops); }

  get producesTroops() {
    return this.owner !== OWNERS.NEUTRAL || NEUTRAL_PRODUCES;
  }

  /** dt초 동안 병력 생산 */
  produce(dtSec) {
    if (!this.producesTroops || this.troops >= MAX_TROOPS) return;
    const rate = BASE_PRODUCTION_PER_SEC * this.tierInfo.productionMul;
    this.troops = Math.min(MAX_TROOPS, this.troops + rate * dtSec);
  }
}
