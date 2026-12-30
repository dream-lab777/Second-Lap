import { ABYSS_HERO } from '../data/abyssBalance.js';
import { WEAPONS } from '../data/weapons.js';
import { GEAR_SLOTS } from '../data/armors.js';
import { ABYSS_EQUIP_SLOT_IDS } from '../data/abyssEquipment.js';
import { MYTHIC_RARITY } from '../data/mythic.js';
import { GEAR_COMPARE, HERO_SCORE, UNIT_SCORE } from '../data/gearScore.js';
import { calcUnitStats } from './statCalculator.js';
import { HERO, buildEquipment, bulkTargets, canEquip, equippedAt, findItem, heroArmor } from './forgeLogic.js';
import { heroStats, withArmor } from './abyss/abyssProfile.js';

/**
 * 6S 장비 종합 비교. 입는 사람의 실제 스탯(숙련도·다른 장비 포함)을 계산해 점수 하나로 모은다. 상태는 읽기만 한다
 * model = { forge, mastery: MasteryTracker, abyss: 심연 기록(방어구 요약 포함) } (로비 화면의 모델과 같다)
 */

const UNITS = Object.keys(WEAPONS);
const UNIT_SLOTS = Object.keys(GEAR_SLOTS).filter((s) => GEAR_SLOTS[s].open);
const ln = (v) => Math.log(Math.max(1e-6, v));
const ratios = (stats, weights) => Object.entries(weights).reduce((sum, [k, w]) => sum + w * ln(stats[k]), 0);
const harmScore = (harm, w) => Object.values(harm).reduce((sum, v) => sum + w * ln(v), 0);

/** @param who 병종 id. 병종마다 블록·몬스터·생존의 무게가 다르다 (6V UNIT_SCORE.byUnit) */
export function unitScore(s, who) {
  const W = UNIT_SCORE;
  return ratios(s, { ...W.ratio, ...W.byUnit[who] }) + harmScore(s.harmMul, W.harm)
    + Object.entries(W.add).reduce((sum, [k, w]) => sum + w * s[k], 0)
    + (W.heal * s.healOnKill + W.shield * s.shield) / s.maxHp
    + W.blast * (s.blast?.ratio ?? 0) + W.slow * (s.slow ? 1 - s.slow.mul : 0)
    + Object.entries(W.unique).reduce((sum, [k, w]) => sum + (s[k] ? w : 0), 0)
    + (s.chain ? (W.chain * s.chain.chance * s.chain.damage) / s.monsterDamage : 0);
}

export function heroScore(s) {
  const H = HERO_SCORE;
  return ratios({ ...s, damageTaken: (1 - s.damageReduction) * s.damageTakenMul }, H.ratio) + harmScore(s.harmMul, H.harm)
    + H.skillEcho * (s.skillEcho?.ratio ?? 0) + (H.invuln * (s.hitInvulnMs - ABYSS_HERO.hitInvulnMs)) / 1000;
}

/** who의 slot을 item으로 바꿨을 때의 점수 (null이면 비웠을 때) */
export function gearScore(model, who, slot, item) {
  if (who === HERO) {
    if (slot === 'armor') return heroScore(heroStats(withArmor(model.abyss, item && heroArmor({ items: [item], equipped: { [HERO]: { armor: item.id } } }))));
    return abyssScore(model.abyss, slot, item);
  }
  const worn = UNIT_SLOTS.map((s) => [s, s === slot ? item : findItem(model.forge, model.forge.equipped[who][s])]).filter(([, it]) => it);
  const equipped = { [who]: Object.fromEntries(worn.map(([s, it]) => [s, it.id])) };
  return unitScore(calcUnitStats({
    weapon: WEAPONS[who], masteryLevel: model.mastery.info(who).level, equipment: buildEquipment({ items: worn.map(([, it]) => it), equipped }),
  }), who);
}

const abyssScore = (profile, slot, item) => heroScore(heroStats({ ...profile, equipment: { ...profile.equipment, [slot]: item?.uid ?? null } }));

/** 점수가 가장 높은 n개 */
const best = (items, score, n) => items.map((it) => [it, score(it)]).sort((a, b) => b[1] - a[1]).slice(0, n).map(([it]) => it);

/**
 * 지금 낀 것보다 종합 효과가 좋은 장비 (▲). 다른 사람이 낀 장비는 빼고, 빈 칸이면 그중 가장 좋은 하나만 고른다
 * @returns {Set} 장비 객체
 */
export function betterGear(model, who, slot) {
  if (who === HERO && slot !== 'armor') return betterAbyss(model.abyss, slot);
  const { forge } = model;
  const worn = findItem(forge, forge.equipped[who][slot]);
  const free = forge.items.filter((it) => canEquip(it, who, slot) && !equippedAt(forge, it.id));
  return pickBetter(free, worn, (it) => gearScore(model, who, slot, it));
}

/** 심연 장비 한 칸의 ▲ */
export function betterAbyss(profile, slot) {
  const { inventory, [slot]: uid } = profile.equipment;
  const worn = inventory.find((it) => it.uid === uid) ?? null;
  return pickBetter(inventory.filter((it) => it.slot === slot && it !== worn), worn, (it) => abyssScore(profile, slot, it));
}

function pickBetter(free, worn, score) {
  if (!worn) return new Set(best(free, score, 1));
  const base = score(worn) + GEAR_COMPARE.minGain;
  return new Set(free.filter((it) => score(it) > base));
}

/** 강화 단계를 맞추고 룬을 뺀 모습. 아직 키우지 않은 장비의 바탕을 견줄 때 쓴다 */
const bare = (item, level) => ({ ...item, level, ...(item.sockets ? { sockets: item.sockets.map(() => null) } : {}) });

/**
 * 분해해도 되는 약한 원정 장비. 장착·강화·룬 장착을 한 것은 빼고, 아래 중 하나라도 맞으면 남긴다
 * - 누구에게든 지금 낀 것보다 좋다 (▲)
 * - 같은 강화 단계로 키우면 누군가의 지금 장비보다 좋다
 * - 빈 칸에 낄 후보다 (칸마다 빈 사람 수만큼 좋은 순서로)
 */
export function weakGear(model) {
  const { forge } = model;
  const pool = bulkTargets(forge, Infinity);
  const keep = new Set();
  for (const slot of UNIT_SLOTS) {
    const wearers = [...UNITS, ...(slot === 'armor' ? [HERO] : [])];
    const empty = wearers.filter((who) => !findItem(forge, forge.equipped[who][slot])).length;
    for (const who of wearers) {
      const fits = pool.filter((it) => canEquip(it, who, slot));
      const worn = findItem(forge, forge.equipped[who][slot]);
      if (!worn) {
        for (const it of best(fits, (x) => gearScore(model, who, slot, x), empty)) keep.add(it);
        continue;
      }
      const grown = (it) => gearScore(model, who, slot, bare(it, worn.level)) + GEAR_COMPARE.socket * (it.sockets?.length ?? 0);
      const now = gearScore(model, who, slot, worn) + GEAR_COMPARE.minGain;
      const base = grown(worn) + GEAR_COMPARE.minGain;
      for (const it of fits) if (!keep.has(it) && (gearScore(model, who, slot, it) > now || grown(it) > base)) keep.add(it);
    }
  }
  return pool.filter((it) => !keep.has(it));
}

/** 분해해도 되는 약한 심연 장비. 장착·잠금·▲와, 지금 낀 것보다 등급이 높은 것은 남긴다 */
export function weakAbyssGear(profile) {
  const { inventory } = profile.equipment;
  return ABYSS_EQUIP_SLOT_IDS.flatMap((slot) => {
    const worn = inventory.find((it) => it.uid === profile.equipment[slot]);
    const better = betterAbyss(profile, slot);
    return inventory.filter((it) => it.slot === slot && it !== worn && !it.locked && it.tier < MYTHIC_RARITY && !better.has(it) && it.tier <= (worn?.tier ?? Infinity));
  });
}
