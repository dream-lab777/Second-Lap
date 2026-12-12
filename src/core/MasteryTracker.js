import { MASTERY } from '../data/mastery.js';

/** 무기별 숙련도 누적과 해금 단계 */
export class MasteryTracker {
  constructor() {
    this.progress = Object.fromEntries(Object.keys(MASTERY).map((id) => [id, { count: 0, level: 0 }]));
  }

  level(weaponId) {
    return this.progress[weaponId].level;
  }

  /** 누적하고, 새로 해금된 단계 목록을 돌려준다 */
  add(weaponId, metric) {
    const { metric: wanted, tiers } = MASTERY[weaponId];
    if (metric !== wanted) return [];
    const p = this.progress[weaponId];
    p.count++;
    const unlocked = [];
    while (p.level < tiers.length && p.count >= tiers[p.level].need) unlocked.push(tiers[p.level++]);
    return unlocked;
  }

  /** UI용: 현재 누적, 해금 단계, 다음 단계(없으면 null) */
  info(weaponId) {
    const { count, level } = this.progress[weaponId];
    return { count, level, next: MASTERY[weaponId].tiers[level] ?? null };
  }
}
