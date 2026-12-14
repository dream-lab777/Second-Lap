import { MASTERY } from '../data/mastery.js';

/** 무기별 숙련도. 누적치만 저장하고 레벨은 누적치에서 계산한다 */
export class MasteryTracker {
  /** @param {Record<string, number>} saved 이전 판까지의 누적치 */
  constructor(saved = {}) {
    this.counts = Object.fromEntries(Object.keys(MASTERY).map((id) => [id, cleanCount(saved?.[id])]));
  }

  level(weaponId) {
    const { needs } = MASTERY[weaponId];
    const locked = needs.findIndex((need) => this.counts[weaponId] < need);
    return locked === -1 ? needs.length : locked;
  }

  /** 누적하고, 이번에 레벨이 올랐으면 새 레벨을 돌려준다 (아니면 0) */
  add(weaponId, metric) {
    const { metric: wanted, needs } = MASTERY[weaponId];
    if (metric !== wanted) return 0;
    this.counts[weaponId]++;
    return needs.indexOf(this.counts[weaponId]) + 1;
  }

  reset() {
    for (const id of Object.keys(this.counts)) this.counts[id] = 0;
  }

  /** UI용: 누적치, 레벨, 다음 레벨까지의 목표(최고 레벨이면 null)와 이번 레벨 안에서의 진행률 0~1 */
  info(weaponId) {
    const { needs } = MASTERY[weaponId];
    const count = this.counts[weaponId];
    const level = this.level(weaponId);
    const next = needs[level] ?? null;
    const from = needs[level - 1] ?? 0;
    return { count, level, maxLevel: needs.length, next, ratio: next ? (count - from) / (next - from) : 1 };
  }
}

const cleanCount = (n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
