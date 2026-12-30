import { MASTERY, MASTERY_PER_LEVEL } from '../data/mastery.js';
import { RELICS, RELIC_STARS } from '../data/relics.js';
import { RARITIES, STAT_LIMITS, VFX, SUMMON, PASSIVE_SHARDS_PER_SEC } from '../data/balance.js';
import { ARMOR_RULES } from '../data/armors.js';
import { DEFAULT_ELEMENT } from '../data/elements.js';
import { flatDamageMul, attackSpeedMul } from './elementEffects.js';

/**
 * 대장간 장비용 훅. 유물과 같은 모양({ weapon?, mods })의 객체를 슬롯에 넣으면 합산된다.
 * 4단계부터 core/forgeLogic.js의 buildEquipment()가 장착 장비(강화·룬 포함)를 이 모양으로 만들어 준다.
 * 예: { 'sword:weapon': { weapon: 'sword', mods: { monsterDamageAdd: 3, vfxTier: 3 } } }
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

/** 등급 배율 k를 적용한다. Add는 k배, Mul은 k제곱. 나머지는 그대로 */
export function scaleMods(mods, k) {
  const out = {};
  for (const [key, value] of Object.entries(mods)) {
    if (typeof value !== 'number') out[key] = value;
    else if (key.endsWith('Mul')) out[key] = value ** k;
    else if (key.endsWith('Add')) out[key] = value * k;
    else out[key] = value;
  }
  return out;
}

/** 유물 하나 { id, star }. 예전 모양(문자열 id)은 ★2(기준 수치)로 본다 */
export const toRelic = (relic) => (typeof relic === 'string' ? { id: relic, star: 2 } : relic);

/** 해당 등급에서 실제로 적용되는 유물 효과 (설명 문장에도 쓴다) */
export function relicMods(id, star) {
  const k = RELIC_STARS.scale[Math.min(RELIC_STARS.scale.length, Math.max(1, star)) - 1];
  return scaleMods(RELICS[id].mods, k);
}

/**
 * 유물(중복 포함)·장비·심연 아티팩트(5C)에서 해당 무기용(weaponId) 또는 판 전체용(undefined) 보정치만 고른다
 * @param artifacts [{ weapon?, mods }] core/abyss/abyssPets.js artifactBonus().sources
 */
function collectMods(relics, equipment, weaponId, artifacts = []) {
  const fromRelics = relics.map(toRelic)
    .filter(({ id }) => RELICS[id]?.weapon === weaponId)
    .map(({ id, star }) => relicMods(id, star));
  const fromEquipment = Object.values(equipment).filter((source) => source && source.weapon === weaponId).map((source) => source.mods);
  const fromArtifacts = artifacts.filter((source) => source && source.weapon === weaponId).map((source) => source.mods);
  return [...fromRelics, ...fromEquipment, ...fromArtifacts];
}

/** 스테이지 기믹·주력 병종 같은 판 전체 보정. appliesTo: 'melee'면 사거리 0인 무기만, 병종 id면 그 병종만 (6X) */
function fieldModsFor(fieldMods, weapon) {
  return fieldMods.filter(({ appliesTo }) => !appliesTo || appliesTo === weapon.id || (appliesTo === 'melee' && weapon.range === 0)).map((f) => f.mods);
}

/** 영구 숙련도: 레벨마다의 기본 보상과 도달한 마일스톤 */
function masteryMods(weaponId, level) {
  if (!MASTERY[weaponId]) return [];
  const unlocked = Object.entries(MASTERY[weaponId].milestones).filter(([need]) => level >= Number(need));
  return [
    { damageMul: 1 + MASTERY_PER_LEVEL.damagePct * level, attackIntervalMul: MASTERY_PER_LEVEL.attackIntervalMul ** level },
    ...unlocked.map(([, milestone]) => milestone.mods),
  ];
}

/** 희귀도 특수 능력 (weapons.js의 abilities). 전설은 에픽 능력도 함께 가진다 */
export function abilityMods(weapon, rarity) {
  return Object.entries(weapon.abilities ?? {})
    .filter(([need]) => rarity >= Number(need))
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([, ability]) => ability.mods);
}

/** 이 희귀도에서 가진 특수 능력 목록 (이름·설명 표시용) */
export function abilitiesOf(weapon, rarity) {
  return Object.entries(weapon.abilities ?? {}).filter(([need]) => rarity >= Number(need)).map(([, ability]) => ability);
}

/**
 * 유닛 한 명의 최종 스탯.
 * (무기 + 덧셈 보정) × (1 + 유물 % 합계) × 곱셈 보정 × 희귀도 배율(체력·피해·공격 속도 따로)
 * @param fieldMods [{ appliesTo?, mods }] 스테이지 기믹처럼 판 전체에 걸리는 보정
 * @param element 6B: 속성을 정해 줄 때 (심연 영웅). 없으면 장착 무기 속성, 그것도 없으면 물리
 */
export function calcUnitStats({
  weapon, rarity = 1, masteryLevel = 0, relics = [], equipment = EMPTY_EQUIPMENT, fieldMods = [], artifacts = [], element = null,
}) {
  const m = mergeMods([
    ...masteryMods(weapon.id, masteryLevel),
    ...collectMods(relics, equipment, weapon.id, artifacts),
    ...collectMods(relics, equipment, undefined, artifacts),
    ...fieldModsFor(fieldMods, weapon),
    ...abilityMods(weapon, rarity),
  ]);
  const rank = RARITIES[rarity - 1];
  // 6B 5속성: 상성 없음. 물리는 무조건 피해 +8%, 번개는 공격 속도 +8% (나머지 특징은 GameState가 적중 때 처리)
  const el = element ?? m.element ?? DEFAULT_ELEMENT;
  const damage = (1 + (m.damagePctAdd ?? 0)) * m.damageMul * rank.damageMul * flatDamageMul(el);
  const chainChance = Math.min(STAT_LIMITS.maxChainChance, m.chainChanceAdd ?? 0);

  const maxHp = (weapon.hp + (m.hpAdd ?? 0)) * (1 + (m.hpPctAdd ?? 0)) * (m.hpMul ?? 1) * rank.hpMul;
  return {
    maxHp,
    blockDamage: (weapon.blockDamage + (m.blockDamageAdd ?? 0)) * (m.blockDamageMul ?? 1) * damage,
    monsterDamage: (weapon.monsterDamage + (m.monsterDamageAdd ?? 0)) * (m.monsterDamageMul ?? 1) * damage,
    attackIntervalSec: Math.max(STAT_LIMITS.minAttackIntervalSec, (weapon.attackIntervalSec * m.attackIntervalMul) / rank.atkSpeedMul / attackSpeedMul(el)),
    range: weapon.range > 0 ? weapon.range + (m.rangeAdd ?? 0) : 0,
    speed: weapon.speed * (m.speedMul ?? 1),
    splash: weapon.splash,
    damageTakenMul: Math.max(STAT_LIMITS.minDamageTakenMul, (m.damageTakenMul ?? 1) * armorCapFix(equipment, weapon.id)),
    harmMul: harmMulOf(m), // 6L 방어구 저항: 화염·빙결·폭발 피해 배율
    healOnKill: m.healOnKillAdd ?? 0,
    // 장비·룬의 보스 추가 피해. 판 전체 유물(거인 사냥꾼)의 bossDamagePctAdd와 따로 센다
    bossDamageMul: 1 + (m.bossHitPctAdd ?? 0),
    bonusShardChance: m.bonusShardChanceAdd ?? 0,
    breakChainChance: m.breakChainChanceAdd ?? 0,
    slow: slowOf(m),
    blast: blastOf(m),
    chain: chainChance > 0 ? { chance: chainChance, damage: m.chainDamageAdd ?? 0 } : null,
    // ── 희귀도 특수 능력 (MVP 4.5A) ──
    shots: 1 + (m.extraShotsAdd ?? 0),
    shotDamageMul: m.shotDamageMul ?? 1,
    combo: m.combo ?? null,
    shatter: m.shatter ?? null,
    stun: m.stun ?? null,
    turretDamageMul: m.turretDamageMul ?? 1,
    cleave: m.cleave ?? null,
    shield: maxHp * (m.shieldPctAdd ?? 0),
    aura: m.aura ?? null,
    counter: m.counter ?? null,
    // ── 6Z-1 신화 고유 효과 (data/mythic.js MYTHIC_EFFECTS) ──
    crossBlast: m.crossBlast ?? null,
    thornShield: m.thornShield ?? null,
    bloodMeteor: m.bloodMeteor ?? null,
    quakeFan: m.quakeFan ?? null,
    // ── 심연 아티팩트 (MVP 5C) ──
    areaDamageMul: m.areaDamageMul ?? 1, // 광역(splash)·폭발(blast) 피해
    turretDamageTakenMul: m.turretDamageTakenMul ?? 1, // 레이저 포탑에게 받는 피해
    // ── 6H 룬: 속성 특징 배율, 관통, 코어, 드롭 ──
    firePower: 1 + (m.firePowerAdd ?? 0), // 화상·소폭발
    icePower: 1 + (m.icePowerAdd ?? 0), // 감속·빙결 보호막
    arcPower: 1 + (m.arcPowerAdd ?? 0), // 번개 전격
    shieldPierce: m.shieldPierceAdd ?? 0,
    coreHitMul: 1 + (m.coreHitPctAdd ?? 0),
    dropBonus: m.dropBonusAdd ?? 0,
    vfxTier: Math.min(VFX.maxTier, Math.max(rank.vfxTier, m.vfxTier ?? 0)),
    element: el,
    vfxElement: m.vfxElement ?? el ?? VFX.defaultElement,
  };
}

/**
 * 6L 방어구 한도: 장비 전체의 받는 피해 감소가 방어구 때문에 40%를 넘으면 넘친 만큼 되돌리는 배율.
 * 방어구 없이 이미 40%를 넘긴 조합(룬·부적)은 줄이지 않고 방어구 몫만 0으로 본다
 */
function armorCapFix(equipment, weaponId) {
  const sources = Object.values(equipment).filter((s) => s && (s.weapon === weaponId || s.weapon === undefined));
  const product = (list) => list.reduce((mul, s) => mul * (s.mods.damageTakenMul ?? 1), 1);
  const others = product(sources.filter((s) => !s.armor));
  const total = others * product(sources.filter((s) => s.armor));
  return Math.min(others, Math.max(1 - ARMOR_RULES.maxReduction, total)) / total;
}

/** 방어구 저항 { fire, ice, blast } (심연 영웅도 같은 규칙) */
export const harmMulOf = (m) => Object.fromEntries(['fire', 'ice', 'blast'].map((k) => [k, Math.max(ARMOR_RULES.minHarmMul, m[`${k}TakenMul`] ?? 1)]));

/** 숙련도 둔화에 유물 강화를 더한다. 유물만 있으면 유물 수치로 둔화가 생긴다 */
function slowOf(m) {
  const pctAdd = m.slowPctAdd ?? 0;
  const secAdd = m.slowSecAdd ?? 0;
  if (!m.slow && pctAdd <= 0) return null;
  return {
    mul: Math.max(STAT_LIMITS.minSlowMul, (m.slow?.mul ?? 1) - pctAdd),
    sec: (m.slow?.sec ?? 0) + secAdd,
  };
}

/** 숙련도 폭발에 유물 폭발 비율을 더한다 */
function blastOf(m) {
  const ratioAdd = m.blastRatioAdd ?? 0;
  if (!m.blast && ratioAdd <= 0) return null;
  return { radius: m.blast?.radius ?? 1, ratio: (m.blast?.ratio ?? 0) + ratioAdd };
}

/** 특정 유닛이 아니라 판 전체에 적용되는 스탯 (artifacts: 5C 심연 아티팩트) */
export function calcGlobalStats({ relics = [], equipment = EMPTY_EQUIPMENT, artifacts = [] }) {
  const m = mergeMods(collectMods(relics, equipment, undefined, artifacts));
  return {
    rarityChances: rarityChances(m.rareChanceAdd ?? 0, m.legendChanceAdd ?? 0),
    shardBonus: m.shardBonusAdd ?? 0,
    spawnOnKillChance: m.spawnOnKillChanceAdd ?? 0,
    coreDamageMul: 1 + (m.coreDamagePctAdd ?? 0),
    bossDamageMul: 1 + (m.bossDamagePctAdd ?? 0),
    passivePerSec: PASSIVE_SHARDS_PER_SEC * (1 + (m.passiveIncomePctAdd ?? 0)),
    summonDiscount: m.summonDiscountAdd ?? 0,
  };
}

/** 소인 1명 소환 비용 (7D). alive: 살아 있는 소인 수(심연 영웅 제외), discount: 할인 유물 합계 */
export function summonCostAt(alive, discount = 0) {
  const { cost, crowdFree, crowdStep, maxCost, minCost } = SUMMON;
  const crowd = Math.min(maxCost, cost + Math.max(0, alive - crowdFree) * crowdStep);
  return Math.max(minCost, Math.round(crowd * (1 - discount)));
}

/** 희귀·전설 확률을 올린 만큼 일반에서 뺀다. 일반은 하한 아래로 내려가지 않는다 */
function rarityChances(rareAdd, legendAdd) {
  const [common, fine, rare, legend] = RARITIES.map((r) => r.chance);
  const wanted = rareAdd + legendAdd;
  const scale = wanted > 0 ? Math.min(1, (common - STAT_LIMITS.minCommonChance) / wanted) : 0;
  return [common - wanted * scale, fine, rare + rareAdd * scale, legend + legendAdd * scale];
}

/**
 * 유물 등급 ★1~★5의 등장 확률. 스테이지와 이번 판에 얻은 유물 수가 늘수록 ★1에서 위로 옮겨 간다
 * @param stage 스테이지 번호(1부터), draws 이번 판에 이미 얻은 유물 수, buried 바위 속에서 캔 유물인지
 */
export function relicStarChances(stage, draws, buried = false) {
  const { chances, shiftPerStage, shiftPerDraw, maxShift, shiftTo, minCommon, buried: dug, caps } = RELIC_STARS;
  const wanted = Math.min(maxShift, shiftPerStage * Math.max(0, stage - 1) + shiftPerDraw * Math.max(0, draws));
  const shift = Math.min(wanted, chances[0] - minCommon);
  const out = chances.map((c, i) => (i === 0 ? c - shift : c + shift * shiftTo[i - 1]));
  if (buried) {
    const fromCommon = Math.min(dug.shift, out[0] - minCommon);
    out[0] -= fromCommon;
    out[1] -= dug.shift - fromCommon;
    dug.shiftTo.forEach((share, i) => { out[i + 2] += dug.shift * share; });
  }
  // 상한을 넘친 만큼은 ★3으로
  caps.forEach((cap, i) => {
    if (!cap || out[i] <= cap) return;
    out[2] += out[i] - cap;
    out[i] = cap;
  });
  return out;
}
