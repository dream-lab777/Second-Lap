// 6H 원정 룬과 심연 젬이 같이 쓰는 성장 계산: 사용 경험치·레벨업과 같은 등급 3합성. 순수 함수
import { GROWTH, RUNEWORD_TIER_POWER } from '../data/growth.js';

export const clampTier = (v) => (Number.isInteger(v) ? Math.min(GROWTH.maxTier, Math.max(1, v)) : 1);
export const clampUseLevel = (v) => (Number.isInteger(v) ? Math.min(GROWTH.maxLevel, Math.max(1, v)) : 1);

/** 이 사용 레벨에서 다음 레벨까지 필요한 경험치 (최대 레벨이면 0) */
export const useExpNeed = (level, expBase) => (level >= GROWTH.maxLevel ? 0 : Math.floor(expBase * level ** GROWTH.expPower));

/** 이 레벨과 경험치까지 쌓은 총 사용 경험치 */
export function totalUseExp({ level, exp }, expBase) {
  let sum = exp;
  for (let lv = 1; lv < level; lv++) sum += useExpNeed(lv, expBase);
  return sum;
}

/** 사용 경험치를 더하고 넘치면 레벨업한다 (thing을 바꾼다). @returns 오른 레벨 수 */
export function addUseExp(thing, amount, expBase) {
  if (!(amount > 0) || thing.level >= GROWTH.maxLevel) return 0;
  const before = thing.level;
  thing.exp += amount;
  while (thing.level < GROWTH.maxLevel && thing.exp >= useExpNeed(thing.level, expBase)) {
    thing.exp -= useExpNeed(thing.level, expBase);
    thing.level += 1;
  }
  if (thing.level >= GROWTH.maxLevel) thing.exp = 0;
  thing.exp = Math.round(thing.exp * 100) / 100;
  return thing.level - before;
}

/**
 * 합성할 3개를 고른다: 같은 종류·등급 중 가장 많이 키운 것 하나(레벨을 물려준다) + 가장 덜 키운 둘.
 * isBusy(uid)가 참인 것(소켓에 박힌 것)은 재료로 쓰지 않는다
 */
export function pickMergeSet(list, id, tier, isBusy = () => false) {
  const pool = list.filter((g) => g.id === id && g.tier === tier && !isBusy(g.uid));
  pool.sort((a, b) => a.level - b.level || a.exp - b.exp || a.uid - b.uid);
  const best = pool.pop();
  return best ? [best, ...pool.slice(0, GROWTH.mergeCount - 1)] : [];
}

/**
 * 합성 규칙을 검사하고 결과를 만든다: 다음 등급, 셋 중 가장 많이 키운 것의 레벨과 사용 경험치를 물려받는다
 * @returns {{ ok: true, level, exp, tier } | { ok: false, reason }}
 */
export function mergeResult(parts) {
  if (parts.length !== GROWTH.mergeCount || new Set(parts.map((p) => p?.uid)).size !== parts.length || parts.some((p) => !p)) {
    return { ok: false, reason: `같은 종류·같은 등급 ${GROWTH.mergeCount}개가 필요합니다` };
  }
  const [a] = parts;
  if (parts.some((p) => p.id !== a.id || p.tier !== a.tier)) return { ok: false, reason: '종류와 등급이 같아야 합성할 수 있습니다' };
  if (a.tier >= GROWTH.maxTier) return { ok: false, reason: '이미 최고 등급입니다' };
  const best = [...parts].sort((x, y) => y.level - x.level || y.exp - x.exp)[0];
  return { ok: true, id: a.id, tier: a.tier + 1, level: best.level, exp: best.exp };
}

/** 히든 룬워드 효과 배율: 조합에 쓴 것 중 가장 낮은 등급 */
export const runewordPower = (tiers) => RUNEWORD_TIER_POWER[Math.min(...tiers) - 1];

/** 효과의 크기만 k배: Mul은 1에서 벌어진 만큼, 나머지 숫자는 값 자체 */
export const scalePower = (mods, k) => Object.fromEntries(Object.entries(mods)
  .map(([key, v]) => [key, typeof v !== 'number' ? v : key.endsWith('Mul') ? 1 + (v - 1) * k : v * k]));
