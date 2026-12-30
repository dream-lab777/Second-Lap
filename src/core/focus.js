import { WEAPONS } from '../data/weapons.js';
import { RELICS, RELIC_CHOICES } from '../data/relics.js';
import { BUILD_RULES, BUILD_TAGS } from '../data/focus.js';
import { relicMods, toRelic } from './statCalculator.js';
import { pickWeighted } from './rng.js';
import { shuffle } from './stageGenerator.js';

/** 7D 인게임 빌드: 가진 유물로 소환 가중치와 다음 유물 후보를 정한다 (순수 함수) */

const WEAPON_IDS = Object.keys(WEAPONS);
const isRally = (id) => RELICS[id].mods.summonWeightAdd > 0;

/** 병종별 소환 가중치 { weaponId: 무게 }. 한 병종이 maxShare를 넘지 않게 누른다 */
export function summonWeights(relics = []) {
  const { baseWeight, relicWeight, maxShare } = BUILD_RULES;
  const out = Object.fromEntries(WEAPON_IDS.map((id) => [id, baseWeight]));
  for (const { id, star } of relics.map(toRelic)) {
    const { weapon } = RELICS[id];
    if (weapon) out[weapon] += relicMods(id, star).summonWeightAdd ?? relicWeight;
  }
  for (const id of WEAPON_IDS) {
    const others = WEAPON_IDS.reduce((n, w) => (w === id ? n : n + out[w]), 0);
    out[id] = Math.min(out[id], (others * maxShare) / (1 - maxShare));
  }
  return out;
}

/** 병종별 소환 확률 { weaponId: 0~1 } */
export function summonShares(relics) {
  const weights = summonWeights(relics);
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  return Object.fromEntries(WEAPON_IDS.map((id) => [id, weights[id] / sum]));
}

/** 소환 확률이 showShare 이상인 가장 높은 병종. 없으면 null */
export function mainWeapon(relics) {
  const [id, share] = Object.entries(summonShares(relics)).sort((a, b) => b[1] - a[1])[0];
  return share >= BUILD_RULES.showShare ? id : null;
}

/** 순위표에 남기는 빌드 id (data/focus.js BUILD_TAGS) */
export const buildTag = (relics) => Object.values(BUILD_TAGS).find((t) => t.weapon === mainWeapon(relics)).id;

/** 유물 하나의 등장 무게. 가진 병종 유물이 많을수록 같은 병종 유물이 잘 나온다 */
export function relicWeight(id, relics) {
  const { weapon } = RELICS[id];
  if (!weapon) return 1;
  const own = relics.map(toRelic).filter((r) => RELICS[r.id].weapon === weapon).length;
  return Math.min(BUILD_RULES.maxRelicMul, 1 + own * BUILD_RULES.stackBonus);
}

/**
 * 서로 다른 유물 RELIC_CHOICES개
 * @param relics 이번 판에 가진 유물. 이 개수로 몇 번째 뽑기인지 안다
 * @param isMaxed (relicId) => 더 얻어도 효과가 없는지. 그런 유물은 쏠림 무게를 받지 않는다
 * @param skip 후보에서 뺄 유물 (6Z-2 딜 측정)
 */
export function rollRelics(relics, rng, isMaxed = () => false, skip = []) {
  const pool = Object.keys(RELICS).filter((id) => !skip.includes(id));
  if (relics.length < BUILD_RULES.earlyDraws) return earlyRelics(pool, rng);
  const picked = [];
  while (picked.length < RELIC_CHOICES) {
    const i = pickWeighted(pool.map((id) => (isMaxed(id) ? 1 : relicWeight(id, relics))), rng);
    picked.push(...pool.splice(i, 1));
  }
  return picked;
}

/** 첫 뽑기들: 서로 다른 병종 셋에서 한 장씩, 그중 한 칸은 높은 확률로 소집 유물 */
function earlyRelics(pool, rng) {
  const weapons = shuffle([...WEAPON_IDS], rng).slice(0, RELIC_CHOICES);
  const rallySlot = rng() < BUILD_RULES.rallyChance ? Math.floor(rng() * weapons.length) : -1;
  return weapons.map((weapon, i) => {
    const own = pool.filter((id) => RELICS[id].weapon === weapon && (i !== rallySlot || isRally(id)));
    return own[Math.floor(rng() * own.length)];
  });
}
