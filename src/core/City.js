import {
  TIERS, BASE_PRODUCTION_PER_SEC, MAX_TROOPS, NEUTRAL_PRODUCES, OWNERS, NODE_TYPES,
} from '../data/balance.js';

/** 병력 수로 등급 정보 조회 */
export function tierInfoFor(troops) {
  for (let i = TIERS.length - 1; i >= 0; i--) {
    if (troops >= TIERS[i].min) return TIERS[i];
  }
  return TIERS[0];
}

export class City {
  constructor({ id, type = NODE_TYPES.CITY, x, y, owner, troops = 0 }) {
    this.id = id;
    this.type = type; // 특수 거점 확장용 (MVP는 'city'만)
    this.x = x;
    this.y = y;
    this.owner = owner;
    this.troops = troops; // 내부적으로 실수, 표시는 내림
  }

  /** 현재 병력 기준 등급 정보 (생산 배율·방어 배율 포함) */
  get tierInfo() { return tierInfoFor(this.troops); }
  get productionMul() { return this.tierInfo.productionMul; }
  get defenseMul() { return this.tierInfo.defenseMul; }
  get tier() { return this.tierInfo.tier; }
  get displayTroops() { return Math.floor(this.troops); }

  get producesTroops() {
    return this.owner !== OWNERS.NEUTRAL || NEUTRAL_PRODUCES;
  }

  /** dt초 동안 병력 생산 */
  produce(dtSec) {
    if (!this.producesTroops || this.troops >= MAX_TROOPS) return;
    const rate = BASE_PRODUCTION_PER_SEC * this.productionMul;
    this.troops = Math.min(MAX_TROOPS, this.troops + rate * dtSec);
  }
}
