import { MASTERY, MASTERY_V1_NEEDS } from '../data/mastery.js';

/** 무기별 숙련도. 누적 점수만 저장하고 레벨은 점수에서 계산한다 */
export class MasteryTracker {
  /** @param {Record<string, number>} saved 이전 판까지의 누적 점수 */
  constructor(saved = {}) {
    this.counts = Object.fromEntries(Object.keys(MASTERY).map((id) => [id, cleanCount(saved?.[id])]));
  }

  level(weaponId) {
    return levelOf(MASTERY[weaponId].needs, this.counts[weaponId]);
  }

  /**
   * 일어난 일(kind: blocks, kills, monsterDamage)을 그 무기의 점수로 바꿔 누적한다.
   * 레벨이 올랐으면 새 레벨을 돌려준다 (아니면 0). 한 번에 여러 레벨이 오를 수도 있다
   */
  add(weaponId, kind, amount = 1) {
    const gain = MASTERY[weaponId]?.gains[kind] ?? 0;
    if (gain <= 0 || !(amount > 0)) return 0;
    const before = this.level(weaponId);
    this.counts[weaponId] += gain * amount;
    const after = this.level(weaponId);
    return after > before ? after : 0;
  }

  reset() {
    for (const id of Object.keys(this.counts)) this.counts[id] = 0;
  }

  /** UI용: 누적 점수, 레벨, 다음 레벨까지의 목표(최고 레벨이면 null)와 이번 레벨 안에서의 진행률 0~1 */
  info(weaponId) {
    const { needs } = MASTERY[weaponId];
    const count = Math.floor(this.counts[weaponId]);
    const level = this.level(weaponId);
    const next = needs[level] ?? null;
    const from = needs[level - 1] ?? 0;
    return { count, level, maxLevel: needs.length, next, ratio: next ? (count - from) / (next - from) : 1 };
  }
}

const levelOf = (needs, count) => {
  const locked = needs.findIndex((need) => count < need);
  return locked === -1 ? needs.length : locked;
};

const cleanCount = (n) => (Number.isFinite(n) && n > 0 ? n : 0);

/**
 * 세이브 버전 1 → 2. 기준이 바뀐 무기는 레벨과 레벨 안 진행률을 그대로 유지하도록 점수를 옮긴다.
 * 최고 레벨을 넘긴 누적치는 최고 기준 대비 비율로 옮긴다
 */
export function migrateMasteryV1(old) {
  const out = {};
  for (const [id, { needs }] of Object.entries(MASTERY)) {
    const oldNeeds = MASTERY_V1_NEEDS[id];
    const count = cleanCount(old?.[id]);
    const level = levelOf(oldNeeds, count);
    if (level === oldNeeds.length) {
      out[id] = Math.round((count / oldNeeds.at(-1)) * needs.at(-1));
      continue;
    }
    const oldFrom = oldNeeds[level - 1] ?? 0;
    const ratio = (count - oldFrom) / (oldNeeds[level] - oldFrom);
    const from = needs[level - 1] ?? 0;
    out[id] = Math.round(from + ratio * (needs[level] - from));
  }
  return out;
}
