import { MASTERY, MASTERY_PER_LEVEL } from '../data/mastery.js';
import { RELICS } from '../data/relics.js';
import { RARITIES, STAT_LIMITS, VFX } from '../data/balance.js';

/**
 * 3단계 대장간 장비용 훅. 유물과 같은 모양({ weapon?, mods })의 객체를 슬롯에 넣으면 합산된다.
 * 제작품 데이터만 늘리면 되고 이 파일은 고칠 필요가 없다. 슬롯 이름은 자유.
 * 예: { sword: { weapon: 'sword', mods: { monsterDamageAdd: 3, vfxTier: 3, vfxElement: 'fire' } } }
 */
export const EMPTY_EQUIPMENT = Object.freeze({});

/**
 * 보정치 목록을 하나로 합친다. 이름이 Mul로 끝나면 곱하고, Add로 끝나면 더한다.
 * 이펙트 등급(vfxTier)은 가장 높은 것, 나머지(객체, 문자열)는 나중 것이 우선한다.
 */
export function mergeMods(list) {
  const out = {};
  for (const mods of list) {
    for (const [key, value] of Object.entries(mods)) {
      if (key === 'vfxTier') out[key] = Math.max(out[key] ?? 0, value);
      else if (key.endsWith('Mul')) out[key] = (out[key] ?? 1) * value;
      else if (key.endsWith('Add')) out[key] = (out[key] ?? 0) + value;
      else out[key] = value;
    }
  }
  return out;
}

/** 유물(중복 포함)과 장비에서 해당 무기용(weaponId) 또는 판 전체용(undefined) 보정치만 고른다 */
function collectMods(relics, equipment, weaponId) {
  return [...relics.map((id) => RELICS[id]), ...Object.values(equipment).filter(Boolean)]
    .filter((source) => source.weapon === weaponId)
    .map((source) => source.mods);
}

/** 영구 숙련도: 레벨마다의 기본 보상과 도달한 마일스톤 */
function masteryMods(weaponId, level) {
  const unlocked = Object.entries(MASTERY[weaponId].milestones).filter(([need]) => level >= Number(need));
  return [
    { damageMul: 1 + MASTERY_PER_LEVEL.damagePct * level, attackIntervalMul: MASTERY_PER_LEVEL.attackIntervalMul ** level },
    ...unlocked.map(([, milestone]) => milestone.mods),
  ];
}

/**
 * 유닛 한 명의 최종 스탯.
 * (무기 + 덧셈 보정) × (1 + 유물 % 합계) × 곱셈 보정 × 희귀도 배율
 */
export function calcUnitStats({ weapon, rarity = 1, masteryLevel = 0, relics = [], equipment = EMPTY_EQUIPMENT }) {
  const m = mergeMods([
    ...masteryMods(weapon.id, masteryLevel),
    ...collectMods(relics, equipment, weapon.id),
    ...collectMods(relics, equipment, undefined),
  ]);
  const rank = RARITIES[rarity - 1];
  const damage = (1 + (m.damagePctAdd ?? 0)) * m.damageMul * rank.statMul;
  const chainChance = Math.min(STAT_LIMITS.maxChainChance, m.chainChanceAdd ?? 0);

  return {
    maxHp: (weapon.hp + (m.hpAdd ?? 0)) * (1 + (m.hpPctAdd ?? 0)) * (m.hpMul ?? 1) * rank.statMul,
    blockDamage: (weapon.blockDamage + (m.blockDamageAdd ?? 0)) * (m.blockDamageMul ?? 1) * damage,
    monsterDamage: (weapon.monsterDamage + (m.monsterDamageAdd ?? 0)) * (m.monsterDamageMul ?? 1) * damage,
    attackIntervalSec: Math.max(STAT_LIMITS.minAttackIntervalSec, weapon.attackIntervalSec * m.attackIntervalMul),
    range: weapon.range > 0 ? weapon.range + (m.rangeAdd ?? 0) : 0,
    speed: weapon.speed * (m.speedMul ?? 1),
    splash: weapon.splash,
    damageTakenMul: m.damageTakenMul ?? 1,
    healOnKill: m.healOnKillAdd ?? 0,
    bonusShardChance: m.bonusShardChanceAdd ?? 0,
    breakChainChance: m.breakChainChanceAdd ?? 0,
    slow: m.slow ?? null,
    blast: m.blast ?? null,
    chain: chainChance > 0 ? { chance: chainChance, damage: m.chainDamageAdd ?? 0 } : null,
    vfxTier: Math.min(VFX.maxTier, Math.max(rank.vfxTier, m.vfxTier ?? 0)),
    vfxElement: m.vfxElement ?? VFX.defaultElement,
  };
}

/** 특정 유닛이 아니라 판 전체에 적용되는 스탯 */
export function calcGlobalStats({ relics = [], equipment = EMPTY_EQUIPMENT }) {
  const m = mergeMods(collectMods(relics, equipment, undefined));
  return {
    rarityChances: rarityChances(m.rareChanceAdd ?? 0, m.legendChanceAdd ?? 0),
    shardBonus: m.shardBonusAdd ?? 0,
    spawnOnKill: m.spawnOnKill ? { weaponId: m.spawnOnKill, count: m.spawnOnKillCountAdd ?? 1 } : null,
  };
}

/** 희귀·전설 확률을 올린 만큼 일반에서 뺀다. 일반은 하한 아래로 내려가지 않는다 */
function rarityChances(rareAdd, legendAdd) {
  const [common, fine, rare, legend] = RARITIES.map((r) => r.chance);
  const wanted = rareAdd + legendAdd;
  const scale = wanted > 0 ? Math.min(1, (common - STAT_LIMITS.minCommonChance) / wanted) : 0;
  return [common - wanted * scale, fine, rare + rareAdd * scale, legend + legendAdd * scale];
}
