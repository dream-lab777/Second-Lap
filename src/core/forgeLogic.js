import { WEAPONS } from '../data/weapons.js';
import { MATERIALS } from '../data/materials.js';
import { RUNES } from '../data/runes.js';
import {
  RECIPES, SOCKET_CHANCES, ENHANCE, DISMANTLE, RUNE_EXTRACT_COST, WEAPON_VFX_TIERS, FORGE_BYPRODUCTS,
} from '../data/forge.js';
import { mergeMods, scaleMods } from './statCalculator.js';
import { cleanMaterials } from './metaProgress.js';
import { pickWeighted } from './rng.js';
import { ForgeCommandType } from './commands.js';
import { forgeWeaponElement } from './elementEffects.js';

/**
 * 대장간 (MVP 4단계) 순수 로직. 화면·저장소를 모른다.
 *
 * 세이브 'forge' 항목 모양:
 * - items: [{ id, recipe, level, failBonus, sockets?, spent }]
 *   sockets: 무기만. [runeId | null, ...] 박은 순서를 지키는 배열 (6단계 룬워드가 그대로 읽는다)
 *   spent: 강화에 들인 재료 누계 { 재료 id: 개수 } (분해 환원 계산용)
 * - equipped: { [병종 id]: { weapon: itemId | null, charm: itemId | null } }
 * - codex: { [레시피 id]: true } 한 번이라도 만든 조합
 * - nextItemId: 다음 장비 번호
 *
 * 명령은 모두 meta = { forge, materials }를 받아 새 meta를 돌려주고, 원본은 바꾸지 않는다.
 * 결과: { ok: true, forge, materials, event } | { ok: false, reason }
 */

const SLOTS = ['weapon', 'charm'];
const CLASSES = Object.keys(WEAPONS);

export function defaultForge() {
  return {
    items: [],
    equipped: Object.fromEntries(CLASSES.map((id) => [id, { weapon: null, charm: null }])),
    codex: {},
    nextItemId: 1,
  };
}

/** 저장된(또는 불러온) 대장간 데이터를 검사한다. 모르는 레시피·이상한 값은 버리거나 고친다 */
export function cleanForge(saved) {
  const forge = defaultForge();
  if (!isRecord(saved)) return forge;
  const seen = new Set();
  for (const raw of Array.isArray(saved.items) ? saved.items : []) {
    const item = cleanItem(raw);
    if (item && !seen.has(item.id)) {
      seen.add(item.id);
      forge.items.push(item);
    }
  }
  for (const id of CLASSES) {
    for (const slot of SLOTS) {
      const itemId = saved.equipped?.[id]?.[slot];
      const item = forge.items.find((it) => it.id === itemId);
      if (item && canEquip(item, id, slot) && !isEquipped(forge, item.id)) forge.equipped[id][slot] = item.id;
    }
  }
  for (const id of Object.keys(isRecord(saved.codex) ? saved.codex : {})) if (RECIPES[id]) forge.codex[id] = true;
  for (const item of forge.items) forge.codex[item.recipe] = true;
  const maxId = forge.items.reduce((m, it) => Math.max(m, it.id), 0);
  forge.nextItemId = Math.max(maxId + 1, Number.isInteger(saved.nextItemId) ? saved.nextItemId : 1);
  return forge;
}

function cleanItem(raw) {
  if (!isRecord(raw) || !Number.isInteger(raw.id) || raw.id < 1) return null;
  const recipe = RECIPES[raw.recipe];
  if (!recipe) return null;
  const item = {
    id: raw.id,
    recipe: recipe.id,
    level: clampInt(raw.level, 0, ENHANCE.maxLevel),
    failBonus: Number.isFinite(raw.failBonus) && raw.failBonus > 0 ? Math.min(1, raw.failBonus) : 0,
    spent: cleanMaterials(raw.spent),
  };
  if (recipe.kind === 'weapon') {
    const sockets = Array.isArray(raw.sockets) ? raw.sockets.slice(0, SOCKET_CHANCES.normal.length) : [null];
    item.sockets = (sockets.length ? sockets : [null]).map((r) => (RUNES[r] ? r : null));
  }
  return item;
}

// ── 조회 ─────────────────────────────────────────────

export const recipeOf = (item) => RECIPES[item.recipe];
export const findItem = (forge, itemId) => forge.items.find((it) => it.id === itemId) ?? null;

/** 장착된 병종과 칸. 장착 안 됐으면 null */
export function equippedAt(forge, itemId) {
  for (const id of CLASSES) {
    for (const slot of SLOTS) if (forge.equipped[id]?.[slot] === itemId) return { classId: id, slot };
  }
  return null;
}

const isEquipped = (forge, itemId) => equippedAt(forge, itemId) !== null;

/** 무기는 같은 병종에만, 부적은 어느 병종이든 부적 칸에만 */
export function canEquip(item, classId, slot) {
  const recipe = recipeOf(item);
  if (!recipe || !CLASSES.includes(classId) || recipe.slot !== slot) return false;
  return recipe.kind === 'charm' || recipe.frame === classId;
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

/** 다음 강화 비용. 보스 장비는 보스 부산물 대신 대체 부산물을 쓴다 */
export function enhanceCost(item) {
  const recipe = recipeOf(item);
  const { regionBase, regionPerLevel, byproductBase, byproductEvery, bossSubstitute } = ENHANCE.cost;
  const byproduct = FORGE_BYPRODUCTS[recipe.byproduct].boss ? bossSubstitute : recipe.byproduct;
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
    if (MATERIALS[id].boss) add(DISMANTLE.bossRefund, n);
    else add(id, Math.floor(n * DISMANTLE.baseRatio));
  }
  for (const [id, n] of Object.entries(item.spent)) add(id, Math.floor(n * DISMANTLE.enhanceRatio));
  return out;
}

/** 장비 이펙트 등급. 부적은 이펙트를 바꾸지 않는다 */
export function itemVfxTier(item) {
  const recipe = recipeOf(item);
  if (recipe.kind !== 'weapon') return 0;
  const rules = recipe.boss ? WEAPON_VFX_TIERS.boss : WEAPON_VFX_TIERS.normal;
  return rules.filter((r) => item.level >= r.minLevel).at(-1).tier;
}

/** 무기 강화 단계의 룬 효과 배율: 단계마다 +5% (+10이면 1.5배) */
export const runeScale = (level) => 1 + ENHANCE.runePerLevel * level;

/** 강화를 반영한 룬 효과. Add는 값에, Mul은 1에서 벌어진 만큼에 배율을 곱한다 (+12% → +10에서 +18%) */
export function runeMods(runeId, level = 0) {
  const k = runeScale(level);
  return Object.fromEntries(Object.entries(RUNES[runeId].mods).map(([key, v]) => [key, key.endsWith('Mul') ? 1 + (v - 1) * k : v * k]));
}

/** 강화를 반영한 룬 설명 문장 */
export const formatRuneEffect = (runeId, level = 0) => RUNES[runeId].text(runeMods(runeId, level));

/** 장비 하나가 주는 보정치: 기본 스탯 × (1 + 강화 15%/단계) + 룬 효과 × (1 + 강화 5%/단계) + 이펙트 등급 */
export function itemMods(item) {
  const recipe = recipeOf(item);
  const base = scaleMods(mergeMods(recipe.mods), 1 + ENHANCE.statPerLevel * item.level);
  const runes = (item.sockets ?? []).filter(Boolean).map((r) => runeMods(r, item.level));
  const tier = itemVfxTier(item);
  return mergeMods([base, ...runes, ...(tier ? [{ vfxTier: tier }] : [])]);
}

/** 6B: 대장간 장비의 5속성 (무기만. 부적·인챈트는 null) */
export const itemElement = (item) => forgeWeaponElement(recipeOf(item));

/** 장착 상태를 statCalculator의 equipment 훅 모양으로. GameState({ equipment })에 넘긴다 */
export function buildEquipment(forge) {
  const out = {};
  for (const id of CLASSES) {
    for (const slot of SLOTS) {
      const item = findItem(forge, forge.equipped?.[id]?.[slot]);
      if (!item) continue;
      // 6B: 무기는 레시피에서 도출한 5속성을 함께 넘긴다 (세이브에는 저장하지 않는다)
      const element = slot === 'weapon' ? itemElement(item) : null;
      out[`${id}:${slot}`] = { weapon: id, mods: element ? { ...itemMods(item), element } : itemMods(item) };
    }
  }
  return out;
}

/** 도감 힌트: 레시피 재료 중 하나라도 가지고 있으면 열린다 */
export function hintUnlocked(recipe, materials) {
  return Object.keys(recipe.cost).some((id) => (materials[id] ?? 0) > 0);
}

// ── 명령 ─────────────────────────────────────────────

/**
 * 대장간 명령 처리. rng는 core/rng.js의 난수 함수 (제작 소켓 수, 강화 판정에 쓴다)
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
  [ForgeCommandType.CRAFT]: craft,
  [ForgeCommandType.ENHANCE]: enhance,
  [ForgeCommandType.SOCKET_RUNE]: socketRune,
  [ForgeCommandType.EXTRACT_RUNE]: extractRune,
  [ForgeCommandType.DISMANTLE]: dismantle,
  [ForgeCommandType.EQUIP]: equip,
  [ForgeCommandType.UNEQUIP]: unequip,
};

function craft({ forge, materials, rng }, { recipeId }) {
  const recipe = RECIPES[recipeId];
  if (!recipe) return fail('없는 제작법입니다');
  if (!canAfford(materials, recipe.cost)) return fail('재료가 부족합니다');
  spend(materials, recipe.cost);
  const item = { id: forge.nextItemId++, recipe: recipe.id, level: 0, failBonus: 0, spent: {} };
  if (recipe.kind === 'weapon') {
    const count = pickWeighted(recipe.boss ? SOCKET_CHANCES.boss : SOCKET_CHANCES.normal, rng) + 1;
    item.sockets = Array(count).fill(null);
  }
  const discovered = !forge.codex[recipe.id];
  forge.codex[recipe.id] = true;
  forge.items.push(item);
  return { type: 'crafted', item, discovered };
}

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

function socketRune({ forge, materials }, { itemId, index, runeId }) {
  const item = findItem(forge, itemId);
  if (!item?.sockets) return fail('소켓이 있는 무기가 아닙니다');
  if (!RUNES[runeId]) return fail('룬이 아닙니다');
  if (!Number.isInteger(index) || index < 0 || index >= item.sockets.length) return fail('없는 소켓입니다');
  if (item.sockets[index]) return fail('이미 룬이 박혀 있습니다');
  if ((materials[runeId] ?? 0) < 1) return fail('룬이 없습니다');
  spend(materials, { [runeId]: 1 });
  item.sockets[index] = runeId;
  return { type: 'runeSocketed', item, index, runeId };
}

function extractRune({ forge, materials }, { itemId, index }) {
  const item = findItem(forge, itemId);
  const runeId = item?.sockets?.[index];
  if (!runeId) return fail('꺼낼 룬이 없습니다');
  if (!canAfford(materials, RUNE_EXTRACT_COST)) return fail('룬 추출석이 없습니다');
  spend(materials, RUNE_EXTRACT_COST);
  item.sockets[index] = null;
  materials[runeId] = (materials[runeId] ?? 0) + 1;
  return { type: 'runeExtracted', item, index, runeId };
}

/** 장착 중이면 거절한다 (화면에서 먼저 해제를 확인받는다). 룬이 박혀 있으면 destroyRunes가 있어야 한다 */
function dismantle({ forge, materials }, { itemId, destroyRunes = false }) {
  const item = findItem(forge, itemId);
  if (!item) return fail('장비가 없습니다');
  if (isEquipped(forge, itemId)) return fail('장착 중인 장비입니다', 'equipped');
  const runes = (item.sockets ?? []).filter(Boolean);
  if (runes.length && !destroyRunes) return fail('룬이 박혀 있습니다', 'hasRunes');
  const refund = dismantleRefund(item);
  for (const [id, n] of Object.entries(refund)) materials[id] = (materials[id] ?? 0) + n;
  forge.items = forge.items.filter((it) => it.id !== itemId);
  return { type: 'dismantled', item, refund, lostRunes: runes };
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

function unequip({ forge }, { classId, slot }) {
  if (!forge.equipped[classId] || !SLOTS.includes(slot)) return fail('없는 칸입니다');
  forge.equipped[classId][slot] = null;
  return { type: 'unequipped', classId, slot };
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
