// 심연 장비 4칸 (MVP 5B, 7E-1 방어구): 생성, 검증, 장착 효과 합계, 분해. 순수 함수만 둔다
import {
  ABYSS_ARMORS, ABYSS_EQUIPMENT, ABYSS_EQUIPMENT_IDS, ABYSS_EQUIP_SLOT_IDS, ABYSS_EQUIP_TIERS, ABYSS_EQUIP_RULES, ABYSS_AFFIXES,
} from '../../data/abyssEquipment.js';
import { MYTHIC_RARITY } from '../../data/mythic.js';
import { ABYSS_STAT_IDS } from '../../data/abyssBalance.js';
import { GEAR_RARITIES } from '../../data/gearDrops.js';
import { ARMOR_RULES } from '../../data/armors.js';
import { scaleMods } from '../statCalculator.js';

const pick = (list, rng) => list[Math.floor(rng() * list.length)];
const round3 = (v) => Math.round(v * 1000) / 1000;
const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * 장비 하나를 굴린다 (uid는 가방에 넣을 때 붙는다)
 * @param rng core/rng.js 난수
 * @param opts depth: 깊이(m), tier: 1~4(신화 베이스는 늘 5), slot: 칸(없으면 네 칸 가운데 같은 확률로, 7F), base: 템플릿 id(없으면 그 칸에서 무작위)
 * @returns {{ base, slot, tier, depth, stats: {}, affixes: {} }}
 */
export function rollAbyssEquipment(rng, { depth = 0, tier = 1, slot = null, base = null } = {}) {
  const mythic = !!ABYSS_EQUIPMENT[base]?.mythic;
  const t = mythic ? MYTHIC_RARITY : Math.min(MYTHIC_RARITY - 1, Math.max(1, Math.floor(tier)));
  const T = ABYSS_EQUIP_TIERS[t];
  const d = Math.max(0, Math.floor(depth));
  const inSlot = (s) => ABYSS_EQUIPMENT_IDS.filter((id) => ABYSS_EQUIPMENT[id].slot === s);
  // 7F 칸마다 종류 수가 달라도(방어구가 더 많다) 네 칸이 25%씩 나온다
  const id = base && ABYSS_EQUIPMENT[base] ? base : pick(inSlot(slot ?? pick(ABYSS_EQUIP_SLOT_IDS, rng)), rng);
  const def = ABYSS_EQUIPMENT[id];
  const depthMul = 1 + d * ABYSS_EQUIP_RULES.statPerMeter;
  const stats = {};
  for (const [stat, v] of Object.entries(def.stats)) stats[stat] = Math.max(1, Math.round(v * T.statMul * depthMul));
  return { base: id, slot: def.slot, tier: t, depth: d, stats, affixes: rerollAffixes(rng, { base: id, tier: t }), locked: mythic };
}

/** 그 장비의 특수 접사를 (다시) 굴린다: 종류와 값 모두 */
export function rerollAffixes(rng, { base, tier }) {
  const T = ABYSS_EQUIP_TIERS[tier];
  const affixes = {};
  const choices = [...ABYSS_EQUIPMENT[base].affixPool];
  for (let i = 0; i < T.affixes && choices.length; i++) {
    const key = choices.splice(Math.floor(rng() * choices.length), 1)[0];
    const [lo, hi] = ABYSS_AFFIXES[key].range;
    const v = (lo + rng() * (hi - lo)) * T.affixMul;
    affixes[key] = round3(key.endsWith('Mul') ? 1 + v : v);
  }
  return affixes;
}

/** 7E-1 방어구가 주는 보정치 (체력·받는 피해·저항). 방어구가 아니면 null */
export function armorMods(item) {
  const { mods } = ABYSS_EQUIPMENT[item.base];
  if (!mods) return null;
  const R = ABYSS_EQUIP_RULES;
  return scaleMods(mods, GEAR_RARITIES[item.tier].statMul * (1 + Math.min(R.armorDepthCap, item.depth) * R.armorPerMeter));
}

/**
 * 7E-1 예전에 심연 영웅이 입던 원정 방어구 { recipe, rarity, level, locked }를 같은 세기의 심연 방어구로 바꾼다 (uid 없음).
 * 강화 +1(+8%)은 그만큼의 깊이로 옮기므로 체력·감소·저항이 그대로다. 심연 방어구가 없는 종류면 null
 */
export function armorFromForge(item) {
  const base = Object.keys(ABYSS_ARMORS).find((id) => ABYSS_ARMORS[id].look === item.recipe);
  if (!base) return null;
  const depth = Math.round(((item.level || 0) * ARMOR_RULES.statPerLevel) / ABYSS_EQUIP_RULES.armorPerMeter);
  return { base, slot: 'armor', tier: Math.min(MYTHIC_RARITY - 1, Math.max(1, item.rarity || 1)), depth, stats: {}, affixes: {}, locked: !!item.locked };
}

/** 장비 이름 (희귀도 포함) */
export const equipmentName = (item) => `${ABYSS_EQUIP_TIERS[item.tier].name} ${ABYSS_EQUIPMENT[item.base].name}`;

/** 분해하면 받는 정수 */
export const dismantleValue = (item) => Math.floor(ABYSS_EQUIP_TIERS[item.tier].dismantle * (1 + item.depth * ABYSS_EQUIP_RULES.dismantlePerMeter));

/** 저장된 장비 하나를 고친다. 읽을 수 없으면 null */
export function cleanEquipmentItem(raw) {
  if (!isRecord(raw) || !Number.isInteger(raw.uid) || raw.uid < 1) return null;
  const def = ABYSS_EQUIPMENT[raw.base];
  const tier = Number(raw.tier);
  if (!def || !ABYSS_EQUIP_TIERS[tier] || !!def.mythic !== (tier === MYTHIC_RARITY)) return null;
  const stats = {};
  for (const id of ABYSS_STAT_IDS) {
    const v = raw.stats?.[id];
    if (Number.isFinite(v) && v > 0) stats[id] = Math.floor(v);
  }
  const affixes = {};
  for (const key of Object.keys(ABYSS_AFFIXES)) {
    const v = raw.affixes?.[key];
    if (Number.isFinite(v) && v > 0) affixes[key] = round3(v);
  }
  return {
    uid: raw.uid, base: raw.base, slot: def.slot, tier, depth: Math.max(0, Math.floor(Number(raw.depth) || 0)), stats, affixes,
    locked: raw.locked === true, // 5C [잠금]. 5B 세이브에는 없으므로 false
  };
}

/**
 * 세이브의 equipment를 검증한다: 모르는 장비·같은 uid 두 번·없는 uid 장착·칸이 맞지 않는 장착을 정리
 * @returns {{ weapon, charm, enchant, armor, inventory }}
 */
export function cleanAbyssEquipment(saved) {
  const out = { ...Object.fromEntries(ABYSS_EQUIP_SLOT_IDS.map((s) => [s, null])), inventory: [] };
  if (!isRecord(saved)) return out;
  const seen = new Set();
  for (const raw of Array.isArray(saved.inventory) ? saved.inventory : []) {
    const item = cleanEquipmentItem(raw);
    if (!item || seen.has(item.uid)) continue;
    seen.add(item.uid);
    out.inventory.push(item);
  }
  const used = new Set();
  for (const slot of ABYSS_EQUIP_SLOT_IDS) {
    const uid = saved[slot];
    const item = out.inventory.find((it) => it.uid === uid);
    if (!item || item.slot !== slot || used.has(uid)) continue;
    used.add(uid);
    out[slot] = uid;
  }
  return out;
}

/** 장착 중인 장비 목록 */
export function equippedItems(equipment) {
  return ABYSS_EQUIP_SLOT_IDS.map((slot) => equipment.inventory.find((it) => it.uid === equipment[slot])).filter(Boolean);
}

/** 장착 중이 아닌 장비 수 (가방 칸) */
export const bagCount = (equipment) => {
  const on = new Set(ABYSS_EQUIP_SLOT_IDS.map((s) => equipment[s]));
  return equipment.inventory.filter((it) => !on.has(it.uid)).length;
};

/**
 * 장착 장비의 합계. 스탯 포인트는 더하고, Mul 접사는 곱하고, Add·damageReduction은 더한다
 * 6Z-1 신화의 고유 효과(unique)는 그대로 모아 넘긴다
 * @returns {{ points: {stat: n}, skillDamageMul, bossDamageMul, visionAdd, expGainMul, essenceGainMul, damageReduction, unique, armor: 방어구 mods }}
 */
export function equipmentBonus(equipment) {
  const points = Object.fromEntries(ABYSS_STAT_IDS.map((id) => [id, 0]));
  const acc = { skillDamageMul: 1, bossDamageMul: 1, visionAdd: 0, expGainMul: 1, essenceGainMul: 1, damageReduction: 0 };
  const unique = {};
  let armor = {};
  for (const item of equipment ? equippedItems(equipment) : []) {
    Object.assign(unique, ABYSS_EQUIPMENT[item.base].unique);
    if (item.slot === 'armor') armor = armorMods(item);
    for (const [stat, v] of Object.entries(item.stats)) points[stat] += v;
    for (const [key, v] of Object.entries(item.affixes)) {
      if (key.endsWith('Mul')) acc[key] *= v;
      else acc[key] += v;
    }
  }
  acc.damageReduction = Math.min(ABYSS_EQUIP_RULES.damageReductionCap, acc.damageReduction);
  return { points, unique, armor, ...acc };
}

/** 자동 분해 순서: 희귀도가 낮은 것, 같으면 깊이가 얕은 것, 같으면 먼저 얻은 것(uid 작은 것)부터 */
const autoDismantleOrder = (a, b) => a.tier - b.tier || a.depth - b.depth || (a.uid ?? Infinity) - (b.uid ?? Infinity);

/**
 * 장비를 가방에 넣는다 (profile을 바꾼다).
 * 가방이 가득 차면(5C) 잠기지 않은 가방 장비와 새 장비 중 가장 낮은 등급·깊이 하나를 정수로 분해한다.
 * 장착 중인 장비와 잠긴 장비는 분해하지 않는다. 새 장비가 가장 낮으면 새 장비를 분해한다
 * @returns {{ uid: number|null, dismantled: number, dismantledItem: object|null }}
 *   uid: 새 장비가 가방에 들어간 uid (분해됐으면 null), dismantled: 받은 정수, dismantledItem: 분해된 장비
 */
export function addEquipment(profile, item) {
  const eq = profile.equipment;
  if (bagCount(eq) >= ABYSS_EQUIP_RULES.bagMax) {
    const on = new Set(ABYSS_EQUIP_SLOT_IDS.map((s) => eq[s]));
    const victims = eq.inventory.filter((it) => !on.has(it.uid) && !it.locked && it.tier < MYTHIC_RARITY);
    // 6Z-1 신화는 절대 자동 분해하지 않는다: 비켜 줄 것이 없으면 가방을 넘겨서라도 넣는다
    if (item.tier === MYTHIC_RARITY && !victims.length) return keep(profile, item);
    const victim = [...victims, item].sort(autoDismantleOrder)[0];
    const gain = dismantleValue(victim);
    profile.essence += gain;
    if (victim === item) return { uid: null, dismantled: gain, dismantledItem: item };
    eq.inventory = eq.inventory.filter((it) => it !== victim);
    return { ...keep(profile, item), dismantled: gain, dismantledItem: victim };
  }
  return keep(profile, item);
}

/** 가방에 넣기만 한다. 신화는 잠긴 채로 들어간다 */
function keep(profile, item) {
  const uid = profile.nextEquipId++;
  profile.equipment.inventory.push({ ...item, uid, locked: !!item.locked || item.tier === MYTHIC_RARITY });
  return { uid, dismantled: 0, dismantledItem: null };
}

/** 희귀도 범위 [lo, hi]에서 낮은 쪽이 잘 나오게 고른다 (weights는 앞이 낮은 등급) */
export function rollTier(rng, [lo, hi], weights = [3, 1]) {
  if (hi <= lo) return lo;
  const span = hi - lo + 1;
  const w = Array.from({ length: span }, (_, i) => weights[Math.min(i, weights.length - 1)]);
  let r = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < span; i++) {
    r -= w[i];
    if (r < 0) return lo + i;
  }
  return hi;
}
