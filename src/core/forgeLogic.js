import { WEAPONS } from '../data/weapons.js';
import { MATERIALS } from '../data/materials.js';
import { RUNES, FORGE_RUNEWORDS } from '../data/runes.js';
import {
  RECIPES, MAX_SOCKETS, ENHANCE, DISMANTLE, RUNE_EXTRACT_COST, WEAPON_VFX_TIERS, FORGE_BYPRODUCTS,
} from '../data/forge.js';
import { GEAR_RARITIES, LEGACY_GEAR_RARITY } from '../data/gearDrops.js';
import { ARMOR_RULES, GEAR_SLOTS } from '../data/armors.js';
import { RUNE_GROWTH, GROWTH } from '../data/growth.js';
import { MYTHIC_RARITY } from '../data/mythic.js';
import { mergeMods, scaleMods } from './statCalculator.js';
import { cleanMaterials } from './metaProgress.js';
import { clampTier, clampUseLevel, addUseExp, pickMergeSet, planBulkMerge, groupMade, mergeResult, runewordPower, scalePower } from './growth.js';
import { ForgeCommandType } from './commands.js';
import { forgeWeaponElement } from './elementEffects.js';

/**
 * 대장간 순수 로직: 보유 장비 강화·룬 장착/추출/3합성·분해·장착. 화면·저장소를 모른다 (6H: 제작은 없앴다)
 *
 * 세이브 'forge' 항목 모양 (버전 7):
 * - items: [{ id, recipe, rarity, level, failBonus, sockets?, spent, locked? }]
 *   rarity: 1~5 희귀도 (5 신화), locked: 잠금 (6Z-1. 없으면 안 잠긴 것, 신화는 얻을 때 잠긴다), sockets: 무기만. [룬 | null, ...] 1~3칸
 *   spent: 강화에 들인 재료 누계 { 재료 id: 개수 } (분해 환원 계산용)
 * - runes: 소켓에 박히지 않은 룬 가방. 룬 = { uid, id, tier 1~5, level 1~10, exp }
 * - equipped: { [병종 id]: { weapon, charm, armor: itemId | null } }. 원정 네 병종만 쓴다
 *   (7E-1 심연 영웅의 방어구는 심연 장비로 옮겼다: saveStorage.splitHeroArmor)
 * - codex: { [장비 종류 id | 룬 id]: true } 한 번이라도 얻은 것 (획득 도감)
 * - runewords: { [히든 룬워드 id]: true } 조합을 직접 맞춰 발견한 것
 * - nextItemId, nextRuneId: 다음 장비·룬 번호
 *
 * 명령은 모두 meta = { forge, materials }를 받아 새 meta를 돌려주고, 원본은 바꾸지 않는다.
 * 결과: { ok: true, forge, materials, event } | { ok: false, reason }
 */

const CLASSES = Object.keys(WEAPONS);
/** 입는 사람과 그 사람의 칸 */
const WEARERS = Object.fromEntries(CLASSES.map((id) => [id, Object.keys(GEAR_SLOTS).filter((s) => GEAR_SLOTS[s].open)]));
const emptyEquipped = () => Object.fromEntries(Object.entries(WEARERS).map(([id, slots]) => [id, Object.fromEntries(slots.map((s) => [s, null]))]));

export function defaultForge() {
  return {
    items: [],
    equipped: emptyEquipped(),
    codex: {},
    runes: [],
    runewords: {},
    nextItemId: 1,
    nextRuneId: 1,
  };
}

/** 저장된(또는 불러온) 대장간 데이터를 검사한다. 모르는 레시피·이상한 값은 버리거나 고친다 */
export function cleanForge(saved) {
  const forge = defaultForge();
  if (!isRecord(saved)) return forge;
  const seen = new Set();
  const runeSeen = new Set();
  // 예전 세이브의 소켓(룬 id 글자)은 1등급 Lv.1로 읽고, 번호가 없거나 겹치는 룬은 아래에서 새 번호를 준다
  const cleanRune = (rawRune) => {
    const r = typeof rawRune === 'string' ? { id: rawRune } : rawRune;
    if (!isRecord(r) || !RUNES[r.id]) return null;
    const rune = {
      uid: Number.isInteger(r.uid) && r.uid > 0 && !runeSeen.has(r.uid) ? r.uid : null,
      id: r.id, tier: clampTier(r.tier), level: clampUseLevel(r.level), exp: Number.isFinite(r.exp) && r.exp > 0 ? r.exp : 0,
    };
    if (rune.uid) runeSeen.add(rune.uid);
    return rune;
  };
  for (const raw of Array.isArray(saved.items) ? saved.items : []) {
    const item = cleanItem(raw, cleanRune);
    if (item && !seen.has(item.id)) {
      seen.add(item.id);
      forge.items.push(item);
    }
  }
  for (const [id, slots] of Object.entries(WEARERS)) {
    for (const slot of slots) {
      const itemId = saved.equipped?.[id]?.[slot];
      const item = forge.items.find((it) => it.id === itemId);
      if (item && canEquip(item, id, slot) && !isEquipped(forge, item.id)) forge.equipped[id][slot] = item.id;
    }
  }
  for (const id of Object.keys(isRecord(saved.codex) ? saved.codex : {})) if (RECIPES[id] || RUNES[id]) forge.codex[id] = true;
  for (const id of Object.keys(isRecord(saved.runewords) ? saved.runewords : {})) if (FORGE_RUNEWORDS[id]) forge.runewords[id] = true;
  forge.runes = (Array.isArray(saved.runes) ? saved.runes : []).map(cleanRune).filter(Boolean);
  const all = allRunes(forge);
  forge.nextRuneId = Math.max(all.reduce((m, r) => Math.max(m, r.uid ?? 0), 0) + 1, Number.isInteger(saved.nextRuneId) ? saved.nextRuneId : 1);
  for (const r of all) r.uid ??= forge.nextRuneId++;
  for (const item of forge.items) {
    forge.codex[item.recipe] = true;
    const rw = item.sockets && findForgeRuneword(item.sockets);
    if (rw) forge.runewords[rw.id] = true;
  }
  for (const r of all) forge.codex[r.id] = true;
  const maxId = forge.items.reduce((m, it) => Math.max(m, it.id), 0);
  forge.nextItemId = Math.max(maxId + 1, Number.isInteger(saved.nextItemId) ? saved.nextItemId : 1);
  return forge;
}

function cleanItem(raw, cleanRune) {
  if (!isRecord(raw) || !Number.isInteger(raw.id) || raw.id < 1) return null;
  const recipe = RECIPES[raw.recipe];
  if (!recipe) return null;
  const item = {
    id: raw.id,
    recipe: recipe.id,
    rarity: recipe.mythic ? MYTHIC_RARITY : GEAR_RARITIES[raw.rarity] && raw.rarity < MYTHIC_RARITY ? Number(raw.rarity) : recipe.boss ? LEGACY_GEAR_RARITY.boss : LEGACY_GEAR_RARITY.normal,
    level: clampInt(raw.level, 0, ENHANCE.maxLevel),
    failBonus: Number.isFinite(raw.failBonus) && raw.failBonus > 0 ? Math.min(1, raw.failBonus) : 0,
    spent: cleanMaterials(raw.spent),
  };
  if (recipe.kind === 'weapon') {
    const sockets = Array.isArray(raw.sockets) ? raw.sockets.slice(0, MAX_SOCKETS) : [null];
    item.sockets = (sockets.length ? sockets : [null]).map(cleanRune);
  }
  if (raw.locked === true || (recipe.mythic && raw.locked !== false)) item.locked = true;
  else if (recipe.mythic) item.locked = false;
  return item;
}

// ── 조회 ─────────────────────────────────────────────

export const recipeOf = (item) => RECIPES[item.recipe];
export const findItem = (forge, itemId) => forge.items.find((it) => it.id === itemId) ?? null;

/** 소켓에 박힌 것과 가방의 룬 전부 */
export const allRunes = (forge) => [...forge.items.flatMap((it) => (it.sockets ?? []).filter(Boolean)), ...forge.runes];

/** 장착된 병종과 칸. 장착 안 됐으면 null */
export function equippedAt(forge, itemId) {
  for (const [id, slots] of Object.entries(WEARERS)) {
    for (const slot of slots) if (forge.equipped[id]?.[slot] === itemId) return { classId: id, slot };
  }
  return null;
}

const isEquipped = (forge, itemId) => equippedAt(forge, itemId) !== null;

/** 무기는 같은 병종에만, 부적은 어느 병종이든 부적 칸에만, 방어구는 네 병종 모두 방어구 칸에만 */
export function canEquip(item, classId, slot) {
  const recipe = recipeOf(item);
  if (!recipe || recipe.slot !== slot || !WEARERS[classId]?.includes(slot)) return false;
  return recipe.kind !== 'weapon' || recipe.frame === classId;
}

/** 보유량이 cost를 모두 채우는지 */
export function canAfford(materials, cost) {
  return Object.entries(cost).every(([id, n]) => (materials[id] ?? 0) >= n);
}

/** 강화 성공률 (실패 보정 포함, 최대 100%). 최대 단계면 0 */
export function enhanceChance(item) {
  if (item.level >= ENHANCE.maxLevel) return 0;
  return Math.min(1, ENHANCE.steps[item.level].chance + item.failBonus);
}

/** 대성공(+2) 확률 */
export const greatChance = (item) => (item.level >= ENHANCE.maxLevel ? 0 : ENHANCE.steps[item.level].great);

/** 다음 강화 비용. 보스 장비는 +7까지 대체 부산물, 그 뒤로는 보스 부산물 1개를 쓴다 */
export function enhanceCost(item) {
  const recipe = recipeOf(item);
  const { regionBase, regionPerLevel, byproductBase, byproductEvery, bossSubstitute, bossFrom } = ENHANCE.cost;
  const { boss } = FORGE_BYPRODUCTS[recipe.byproduct];
  if (boss && item.level >= bossFrom) return { [recipe.region]: regionBase + regionPerLevel * item.level, [recipe.byproduct]: 1 };
  const byproduct = boss ? bossSubstitute : recipe.byproduct;
  return {
    [recipe.region]: regionBase + regionPerLevel * item.level,
    [byproduct]: byproductBase + Math.floor(item.level / byproductEvery),
  };
}

/** 분해하면 돌려받는 재료 (박힌 룬은 포함하지 않는다) */
export function dismantleRefund(item) {
  const out = {};
  const add = (id, n) => {
    if (n > 0) out[id] = (out[id] ?? 0) + n;
  };
  for (const [id, n] of Object.entries(recipeOf(item).cost)) {
    if (!MATERIALS[id].boss) add(id, Math.floor(n * DISMANTLE.baseRatio * GEAR_RARITIES[item.rarity ?? 1].refundMul));
  }
  for (const [id, n] of Object.entries(item.spent)) add(id, Math.floor(n * DISMANTLE.enhanceRatio));
  return out;
}

/** 보스 장비를 분해하면 보스 부산물 대신 돌려받는 룬 id 목록 (1등급) */
export const dismantleRunes = (item) => Object.entries(recipeOf(item).cost)
  .flatMap(([id, n]) => (MATERIALS[id].boss ? Array(n).fill(DISMANTLE.bossRefund) : []));

/** 장비 이펙트 등급. 부적은 이펙트를 바꾸지 않는다 */
export function itemVfxTier(item) {
  const recipe = recipeOf(item);
  if (recipe.kind !== 'weapon') return 0;
  const rules = recipe.mythic ? WEAPON_VFX_TIERS.mythic : recipe.boss ? WEAPON_VFX_TIERS.boss : WEAPON_VFX_TIERS.normal;
  return rules.filter((r) => item.level >= r.minLevel).at(-1).tier;
}

// ── 룬 ───────────────────────────────────────────────

/** 룬 효과 배율: 등급 배율 × (1 + 레벨마다 5%) */
export const runePower = ({ tier = 1, level = 1 }) => RUNE_GROWTH.tierPower[tier - 1] * (1 + RUNE_GROWTH.levelPower * (level - 1));

/** 등급·사용 레벨을 반영한 룬 효과. Add는 값에, Mul은 1에서 벌어진 만큼에 배율을 곱한다 (6H: 무기 강화와는 무관) */
export const runeMods = (rune) => scalePower(RUNES[rune.id].mods, runePower(rune));

/** 등급·레벨을 반영한 룬 설명 문장 */
export const formatRuneEffect = (rune) => RUNES[rune.id].text(runeMods(rune));

/** 소켓의 룬이 이루는 히든 룬워드 (없으면 null). 여러 개면 룬을 많이 쓰는 것 하나 */
export function findForgeRuneword(sockets) {
  const have = new Set(sockets.filter(Boolean).map((r) => r.id));
  return Object.values(FORGE_RUNEWORDS).filter((rw) => rw.runes.every((id) => have.has(id)))
    .sort((a, b) => b.runes.length - a.runes.length)[0] ?? null;
}

/** 룬워드 효과: 조합에 쓴 룬 종류마다 가장 높은 등급을 고르고, 그중 가장 낮은 등급을 따른다 */
export function forgeRunewordMods(runeword, sockets) {
  const tiers = runeword.runes.map((id) => Math.max(...sockets.filter((r) => r?.id === id).map((r) => r.tier)));
  return scalePower(runeword.mods, runewordPower(tiers));
}

const statPerLevel = (item) => (recipeOf(item).kind === 'armor' ? ARMOR_RULES.statPerLevel : ENHANCE.statPerLevel);
/** 강화·희귀도만 반영한 장비 기본 스탯. 방어구는 강화 상승폭이 작다 */
export const itemBaseMods = (item) => scaleMods(mergeMods(recipeOf(item).mods), GEAR_RARITIES[item.rarity ?? 1].statMul * (1 + statPerLevel(item) * item.level));

/** 장비 하나가 주는 보정치: 기본 스탯(희귀도 × 강화) + 룬 + 히든 룬워드 + 이펙트 등급 */
export function itemMods(item) {
  const sockets = item.sockets ?? [];
  const rw = findForgeRuneword(sockets);
  const tier = itemVfxTier(item);
  return mergeMods([
    itemBaseMods(item), ...sockets.filter(Boolean).map(runeMods),
    ...(rw ? [forgeRunewordMods(rw, sockets)] : []), ...(tier ? [{ vfxTier: tier }] : []),
  ]);
}

/** 6B: 대장간 장비의 5속성 (무기만. 부적·인챈트는 null) */
export const itemElement = (item) => forgeWeaponElement(recipeOf(item));

/** 장착 상태를 statCalculator의 equipment 훅 모양으로. GameState({ equipment })에 넘긴다 */
export function buildEquipment(forge) {
  const out = {};
  for (const id of CLASSES) {
    for (const slot of WEARERS[id]) {
      const item = findItem(forge, forge.equipped?.[id]?.[slot]);
      if (!item) continue;
      // 6B: 무기는 레시피에서 도출한 5속성을 함께 넘긴다 (세이브에는 저장하지 않는다)
      const element = slot === 'weapon' ? itemElement(item) : null;
      out[`${id}:${slot}`] = { weapon: id, mods: element ? { ...itemMods(item), element } : itemMods(item), ...(slot === 'armor' ? { armor: true } : {}) };
    }
  }
  return out;
}

// ── 획득과 사용 경험치 (6H) ────────────────────────────

/** 드롭 장비(core/gearDrops.js rollGear 결과)를 넣는다. forge를 바꾼다. @returns {{ item, discovered }} */
export function addGear(forge, { recipe, rarity, sockets }) {
  const item = { id: forge.nextItemId++, recipe, rarity, level: 0, failBonus: 0, spent: {} };
  if (RECIPES[recipe].kind === 'weapon') item.sockets = Array(Math.min(MAX_SOCKETS, Math.max(1, sockets || 1))).fill(null);
  if (rarity === MYTHIC_RARITY) item.locked = true; // 6Z-1 신화는 얻자마자 잠근다
  const discovered = !forge.codex[recipe];
  forge.codex[recipe] = true;
  forge.items.push(item);
  return { item, discovered };
}

/** 룬 하나를 가방에 넣는다. forge를 바꾼다. @returns {{ rune, discovered }} */
export function addRune(forge, id, tier = 1, level = 1, exp = 0) {
  const rune = { uid: forge.nextRuneId++, id, tier, level, exp };
  const discovered = !forge.codex[id];
  forge.codex[id] = true;
  forge.runes.push(rune);
  return { rune, discovered };
}

/** 한 판의 장비·룬 전리품을 넣은 새 forge. @param loot { gear: [rollGear 결과], runes: [{ id, tier }] } */
export function addForgeLoot(saved, { gear = [], runes = [] }) {
  const forge = structuredClone(saved);
  const discovered = [];
  for (const g of gear) if (addGear(forge, g).discovered) discovered.push(g.recipe);
  for (const r of runes) if (addRune(forge, r.id, r.tier).discovered) discovered.push(r.id);
  return { forge, discovered };
}

/**
 * 출격 중 쌓인 룬 사용 경험치를 장착 무기의 룬에 준다
 * @param use { [병종 id]: 경험치 } GameState.runeUse
 * @returns {{ forge, levelUps: [{ id, tier, from, to }] }}
 */
export function applyRuneUse(saved, use, expMul = 1) {
  const forge = structuredClone(saved);
  const levelUps = [];
  for (const [classId, exp] of Object.entries(use)) {
    for (const rune of findItem(forge, forge.equipped[classId]?.weapon)?.sockets ?? []) {
      if (!rune) continue;
      const from = rune.level;
      if (addUseExp(rune, exp * expMul, RUNE_GROWTH.expBase)) levelUps.push({ id: rune.id, tier: rune.tier, from, to: rune.level });
    }
  }
  return { forge, levelUps };
}

/** 가방에서 합성할 수 있는 묶음 [{ id, tier, count }] (낮은 등급부터) */
export function mergeableRunes(forge) {
  const counts = new Map();
  for (const r of forge.runes) if (r.tier < GROWTH.maxTier) counts.set(`${r.id}:${r.tier}`, (counts.get(`${r.id}:${r.tier}`) ?? 0) + 1);
  return [...counts].filter(([, n]) => n >= GROWTH.mergeCount)
    .map(([key, count]) => ({ id: key.split(':')[0], tier: Number(key.split(':')[1]), count })).sort((a, b) => a.tier - b.tier);
}

/** 일괄 분해 대상: 희귀도 maxRarity 이하이고 장착·강화·룬 장착·잠금을 하지 않은 장비. 신화는 잠금을 풀어도 절대 들어가지 않는다 */
export const bulkTargets = (forge, maxRarity) => forge.items.filter((it) => it.rarity <= maxRarity && it.rarity < MYTHIC_RARITY && !it.locked && it.level === 0
  && !isEquipped(forge, it.id) && !(it.sockets ?? []).some(Boolean));

// ── 명령 ─────────────────────────────────────────────

/**
 * 대장간 명령 처리. rng는 core/rng.js의 난수 함수 (강화 판정에 쓴다)
 * @param meta { forge, materials }
 */
export function applyForgeCommand(meta, command, rng) {
  const forge = structuredClone(meta.forge);
  const materials = { ...meta.materials };
  const ctx = { forge, materials, rng };
  const handler = HANDLERS[command?.type];
  if (!handler) return fail('알 수 없는 명령입니다');
  const result = handler(ctx, command);
  return result.ok === false ? result : { ok: true, forge, materials, event: result };
}

const HANDLERS = {
  [ForgeCommandType.ENHANCE]: enhance,
  [ForgeCommandType.SOCKET_RUNE]: socketRune,
  [ForgeCommandType.EXTRACT_RUNE]: extractRune,
  [ForgeCommandType.EXTRACT_ALL_RUNES]: extractAllRunes,
  [ForgeCommandType.MERGE_RUNE]: mergeRune,
  [ForgeCommandType.BULK_MERGE_RUNES]: bulkMergeRunes,
  [ForgeCommandType.DISMANTLE]: dismantle,
  [ForgeCommandType.BULK_DISMANTLE]: bulkDismantle,
  [ForgeCommandType.EQUIP]: equip,
  [ForgeCommandType.AUTO_EQUIP]: autoEquip,
  [ForgeCommandType.UNEQUIP]: unequip,
  [ForgeCommandType.LOCK]: lockItem,
};

function enhance({ forge, materials, rng }, { itemId }) {
  const item = findItem(forge, itemId);
  if (!item) return fail('장비가 없습니다');
  if (item.level >= ENHANCE.maxLevel) return fail('이미 최대 강화입니다');
  const cost = enhanceCost(item);
  if (!canAfford(materials, cost)) return fail('재료가 부족합니다');
  spend(materials, cost);
  for (const [id, n] of Object.entries(cost)) item.spent[id] = (item.spent[id] ?? 0) + n;

  const from = item.level;
  const chance = enhanceChance(item);
  if (rng() >= chance) {
    item.failBonus = Math.min(1, item.failBonus + ENHANCE.failBonusStep);
    return { type: 'enhanced', item, result: 'fail', from, to: from, chance };
  }
  const great = rng() < ENHANCE.steps[from].great;
  item.level = Math.min(ENHANCE.maxLevel, from + (great ? ENHANCE.greatJump : 1));
  item.failBonus = 0;
  return { type: 'enhanced', item, result: great ? 'great' : 'success', from, to: item.level, chance };
}

/** 가방의 룬 하나를 빈 소켓에 박는다. replace면 꽂힌 룬을 추출석 1개로 빼고 바로 바꿔 끼운다 (6L). 히든 룬워드가 처음 완성되면 discovered에 그 id를 담는다 */
function socketRune({ forge, materials }, { itemId, index, runeUid, replace = false }) {
  const item = findItem(forge, itemId);
  if (!item?.sockets) return fail('소켓이 있는 무기가 아닙니다');
  if (!Number.isInteger(index) || index < 0 || index >= item.sockets.length) return fail('없는 소켓입니다');
  const old = item.sockets[index];
  if (old && !replace) return fail('이미 룬이 박혀 있습니다');
  const at = forge.runes.findIndex((r) => r.uid === runeUid);
  if (at < 0) return fail('룬이 없습니다');
  if (old && !canAfford(materials, RUNE_EXTRACT_COST)) return fail('룬 추출석이 없습니다');
  const before = findForgeRuneword(item.sockets);
  const [rune] = forge.runes.splice(at, 1);
  if (old) {
    spend(materials, RUNE_EXTRACT_COST);
    forge.runes.push(old);
  }
  item.sockets[index] = rune;
  const rw = findForgeRuneword(item.sockets);
  const discovered = rw && !forge.runewords[rw.id] ? rw.id : null;
  if (rw) forge.runewords[rw.id] = true;
  return { type: 'runeSocketed', item, index, rune, replaced: old, runeword: rw && rw !== before ? rw.id : null, discovered };
}

function extractRune({ forge, materials }, { itemId, index }) {
  const item = findItem(forge, itemId);
  const rune = item?.sockets?.[index];
  if (!rune) return fail('꺼낼 룬이 없습니다');
  if (!canAfford(materials, RUNE_EXTRACT_COST)) return fail('룬 추출석이 없습니다');
  spend(materials, RUNE_EXTRACT_COST);
  item.sockets[index] = null;
  forge.runes.push(rune);
  return { type: 'runeExtracted', item, index, rune };
}

/** 모두 빼기: 앞 소켓부터 추출석이 되는 만큼 꺼낸다. 못 꺼낸 룬은 소켓에 그대로 남는다 (left) */
function extractAllRunes(ctx, { itemId }) {
  const item = findItem(ctx.forge, itemId);
  const filled = (item?.sockets ?? []).flatMap((r, i) => (r ? [i] : []));
  if (!filled.length) return fail('꺼낼 룬이 없습니다');
  const runes = [];
  for (const index of filled) {
    const r = extractRune(ctx, { itemId, index });
    if (r.ok === false) {
      if (!runes.length) return r;
      break;
    }
    runes.push(r.rune);
  }
  return { type: 'runesExtracted', item, runes, left: filled.length - runes.length };
}

/** 가방의 같은 룬·같은 등급 3개 → 다음 등급 1개. 가장 많이 키운 것의 레벨·경험치를 물려받는다 */
function mergeRune({ forge }, { runeId, tier }) {
  const parts = pickMergeSet(forge.runes, runeId, tier);
  const r = mergeResult(parts);
  if (!r.ok) return fail(r.reason);
  forge.runes = forge.runes.filter((x) => !parts.includes(x));
  const { rune } = addRune(forge, r.id, r.tier, r.level, r.exp);
  return { type: 'runeMerged', rune };
}

/** 6P 가방의 룬 일괄 합성 (박힌 룬은 가방에 없으므로 쓰이지 않는다) */
function bulkMergeRunes({ forge }) {
  const { merges, used, made } = planBulkMerge(forge.runes);
  if (!merges) return fail(`같은 룬·같은 등급 ${GROWTH.mergeCount}개가 없습니다`);
  const gone = new Set(used);
  forge.runes = forge.runes.filter((r) => !gone.has(r.uid));
  for (const r of made) addRune(forge, r.id, r.tier, r.level, r.exp);
  return { type: 'runesBulkMerged', merges, used: used.length, made: groupMade(made) };
}

const addAll = (materials, refund) => {
  for (const [id, n] of Object.entries(refund)) materials[id] = (materials[id] ?? 0) + n;
};

/** 장착 중이면 거절한다 (화면에서 먼저 해제를 확인받는다). 룬이 박혀 있으면 destroyRunes가 있어야 한다 */
function dismantle({ forge, materials }, { itemId, destroyRunes = false }) {
  const item = findItem(forge, itemId);
  if (!item) return fail('장비가 없습니다');
  if (isEquipped(forge, itemId)) return fail('장착 중인 장비입니다', 'equipped');
  if (item.locked) return fail('잠긴 장비입니다', 'locked');
  const lostRunes = (item.sockets ?? []).filter(Boolean);
  if (lostRunes.length && !destroyRunes) return fail('룬이 박혀 있습니다', 'hasRunes');
  const refund = dismantleRefund(item);
  const runes = dismantleRunes(item);
  addAll(materials, refund);
  for (const id of runes) addRune(forge, id);
  forge.items = forge.items.filter((it) => it.id !== itemId);
  return { type: 'dismantled', item, refund, runes, lostRunes };
}

/** 일괄 분해: 희귀도 maxRarity 이하 전부, 또는 고른 장비(itemIds, 6S)만 */
function bulkDismantle({ forge, materials }, { maxRarity, itemIds = null }) {
  if (!itemIds && !GEAR_RARITIES[maxRarity]) return fail('없는 희귀도입니다');
  const targets = itemIds ? bulkTargets(forge, Infinity).filter((it) => itemIds.includes(it.id)) : bulkTargets(forge, maxRarity);
  if (!targets.length) return fail('분해할 장비가 없습니다');
  const refund = {};
  const runes = [];
  for (const item of targets) {
    for (const [id, n] of Object.entries(dismantleRefund(item))) refund[id] = (refund[id] ?? 0) + n;
    runes.push(...dismantleRunes(item));
  }
  addAll(materials, refund);
  for (const id of runes) addRune(forge, id);
  forge.items = forge.items.filter((it) => !targets.includes(it));
  return { type: 'bulkDismantled', count: targets.length, refund, runes };
}

/** 이미 다른 칸에 있던 장비면 그 칸을 비우고 옮긴다 */
function equip({ forge }, { classId, itemId }) {
  const item = findItem(forge, itemId);
  if (!item) return fail('장비가 없습니다');
  const slot = recipeOf(item).slot;
  if (!canEquip(item, classId, slot)) return fail('이 병종에 낄 수 없는 장비입니다');
  const before = equippedAt(forge, itemId);
  if (before) forge.equipped[before.classId][before.slot] = null;
  forge.equipped[classId][slot] = itemId;
  return { type: 'equipped', classId, slot, item };
}

/** 7E-3 자동 장착. 다른 병종이 낀 장비가 섞여 있으면 하나도 바꾸지 않는다. 벗은 장비는 가방에 그대로 남는다 */
function autoEquip({ forge }, { classId, itemIds }) {
  if (!forge.equipped[classId]) return fail('없는 병종입니다');
  const items = itemIds.map((id) => findItem(forge, id));
  if (items.some((it) => !it || isEquipped(forge, it.id) || !canEquip(it, classId, recipeOf(it).slot))) return fail('낄 수 없는 장비가 있습니다');
  if (!items.length) return fail('이미 가장 좋은 장비를 착용 중입니다', 'best');
  for (const it of items) forge.equipped[classId][recipeOf(it).slot] = it.id;
  return { type: 'autoEquipped', classId, slots: items.map((it) => recipeOf(it).slot) };
}

function unequip({ forge }, { classId, slot }) {
  if (!forge.equipped[classId] || !(slot in forge.equipped[classId])) return fail('없는 칸입니다');
  forge.equipped[classId][slot] = null;
  return { type: 'unequipped', classId, slot };
}

/** 6Z-1 잠금 켜고 끄기 */
function lockItem({ forge }, { itemId, locked }) {
  const item = findItem(forge, itemId);
  if (!item) return fail('장비가 없습니다');
  item.locked = !!locked;
  return { type: 'locked', item };
}

// ── 도우미 ───────────────────────────────────────────

function spend(materials, cost) {
  for (const [id, n] of Object.entries(cost)) {
    materials[id] -= n;
    if (materials[id] <= 0) delete materials[id];
  }
}

const fail = (reason, code = null) => ({ ok: false, reason, code });
const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const clampInt = (v, min, max) => (Number.isInteger(v) ? Math.min(max, Math.max(min, v)) : min);
