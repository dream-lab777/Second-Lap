import { MASTERY } from '../data/mastery.js';
import { RELICS } from '../data/relics.js';
import { ELITE, VFX } from '../data/balance.js';

/**
 * 3단계 대장간 장비용 훅. 유물과 같은 모양({ weapon?, mods })의 객체를 슬롯에 넣으면 합산된다.
 * 제작품 데이터만 늘리면 되고 이 파일은 고칠 필요가 없다. 슬롯 이름은 자유.
 * 예: { sword: { weapon: 'sword', mods: { monsterDamageAdd: 3, vfxTier: 3, vfxElement: 'fire' } } }
 */
export const EMPTY_EQUIPMENT = Object.freeze({});

/**
 * 보정치 목록을 하나로 합친다. 이름이 Mul로 끝나면 곱하고, 나머지 숫자는 더한다.
 * 이펙트 등급(vfxTier)은 가장 높은 것, 객체와 문자열은 나중 것이 우선한다.
 */
export function mergeMods(list) {
  const out = {};
  for (const mods of list) {
    for (const [key, value] of Object.entries(mods)) {
      if (key === 'vfxTier') out[key] = Math.max(out[key] ?? 0, value);
      else if (key.endsWith('Mul')) out[key] = (out[key] ?? 1) * value;
      else if (typeof value === 'number') out[key] = (out[key] ?? 0) + value;
      else out[key] = value;
    }
  }
  return out;
}

/** 유물과 장비에서 해당 무기용(weaponId) 또는 판 전체용(undefined) 보정치만 고른다 */
function collectMods(relics, equipment, weaponId) {
  return [...relics.map((id) => RELICS[id]), ...Object.values(equipment).filter(Boolean)]
    .filter((source) => source.weapon === weaponId)
    .map((source) => source.mods);
}

/** 유닛 한 명의 최종 스탯: (무기 + 숙련도·유물·장비의 덧셈) × 곱셈 보정 × 정예 배율 */
export function calcUnitStats({ weapon, masteryLevel = 0, relics = [], equipment = EMPTY_EQUIPMENT, isElite = false }) {
  const mastery = (MASTERY[weapon.id]?.tiers ?? []).slice(0, masteryLevel).map((t) => t.mods);
  const m = mergeMods([
    ...mastery,
    ...collectMods(relics, equipment, weapon.id),
    ...collectMods(relics, equipment, undefined),
  ]);
  const eliteDamage = isElite ? ELITE.damageMul : 1;
  const boosted = isElite || masteryLevel >= VFX.boostedMasteryLevel;

  return {
    maxHp: (weapon.hp + (m.hpAdd ?? 0)) * (m.hpMul ?? 1) * (isElite ? ELITE.hpMul : 1),
    blockDamage: (weapon.blockDamage + (m.blockDamageAdd ?? 0)) * (m.blockDamageMul ?? 1) * eliteDamage,
    monsterDamage: (weapon.monsterDamage + (m.monsterDamageAdd ?? 0)) * (m.monsterDamageMul ?? 1) * eliteDamage,
    attackIntervalSec: weapon.attackIntervalSec * (m.attackIntervalMul ?? 1),
    range: weapon.range > 0 ? weapon.range + (m.rangeAdd ?? 0) : 0,
    speed: weapon.speed * (m.speedMul ?? 1),
    splash: weapon.splash,
    damageTakenMul: m.damageTakenMul ?? 1,
    healOnKill: m.healOnKill ?? 0,
    bonusShardChance: m.bonusShardChance ?? 0,
    slow: m.slow ?? null,
    blast: m.blast ?? null,
    chain: m.chain ?? null,
    vfxTier: Math.min(VFX.maxTier, Math.max(boosted ? VFX.boostedTier : VFX.baseTier, m.vfxTier ?? 0)),
    vfxElement: m.vfxElement ?? VFX.defaultElement,
  };
}

/** 특정 유닛이 아니라 판 전체에 적용되는 스탯 */
export function calcGlobalStats({ relics = [], equipment = EMPTY_EQUIPMENT }) {
  const m = mergeMods(collectMods(relics, equipment, undefined));
  return {
    eliteChance: Math.min(1, ELITE.chance + (m.eliteChanceAdd ?? 0)),
    shardBonus: m.shardBonusAdd ?? 0,
    spawnOnKill: m.spawnOnKill ?? null,
  };
}
