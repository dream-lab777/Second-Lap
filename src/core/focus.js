import { WEAPONS } from '../data/weapons.js';
import { RELICS, RELIC_CHOICES } from '../data/relics.js';
import { DEFAULT_FOCUS, EXPEDITION_FOCUS, FOCUS_RULES } from '../data/focus.js';
import { pickWeighted } from './rng.js';
import { shuffle } from './stageGenerator.js';

/** 6W 원정 주력 병종: 소환 비율과 유물 후보 고르기 */

const hasFocus = (id) => typeof id === 'string' && Object.hasOwn(EXPEDITION_FOCUS, id);

/** 저장된 주력 병종 (없거나 모르는 값이면 균형) */
export const expeditionFocusOf = (settings) => (hasFocus(settings?.expeditionFocus) ? settings.expeditionFocus : DEFAULT_FOCUS);

export const focusInfo = (id) => EXPEDITION_FOCUS[hasFocus(id) ? id : DEFAULT_FOCUS];

/** 병종별 소환 비율 { weaponId: % } */
export function summonOdds(focusId) {
  const { weapon } = focusInfo(focusId);
  return Object.fromEntries(Object.values(WEAPONS).map((w) => [
    w.id, !weapon ? w.summonWeight : w.id === weapon ? FOCUS_RULES.summonMain : FOCUS_RULES.summonOther,
  ]));
}

/**
 * 서로 다른 유물 RELIC_CHOICES개. 주력 병종이 있으면 전용 유물의 무게를 올리고, 하나도 안 나왔으면 한 칸을 전용 유물로 바꾼다
 * @param isMaxed (relicId) => 더 얻어도 효과가 없는지. 전용 유물이 모두 그러면 공통(전체 시너지) 유물이 한 칸을 맡는다
 * @param skip 후보에서 뺄 유물 (6Z-2 딜 측정)
 */
export function rollRelics(focusId, rng, isMaxed = () => false, skip = []) {
  const ids = Object.keys(RELICS).filter((id) => !skip.includes(id));
  const { weapon } = focusInfo(focusId);
  if (!weapon) return shuffle(ids, rng).slice(0, RELIC_CHOICES);

  const useful = (id) => RELICS[id].weapon === weapon && !isMaxed(id);
  const pool = [...ids];
  const picked = [];
  while (picked.length < RELIC_CHOICES) {
    const i = pickWeighted(pool.map((id) => (useful(id) ? FOCUS_RULES.relicMul : 1)), rng);
    picked.push(...pool.splice(i, 1));
  }
  const own = ids.filter(useful);
  const wanted = own.length ? own : ids.filter((id) => !RELICS[id].weapon);
  if (!picked.some((id) => wanted.includes(id))) {
    picked[Math.floor(rng() * picked.length)] = wanted[Math.floor(rng() * wanted.length)];
  }
  return picked;
}
