// 7E-3 가방 정렬 4종 · 팝업 좌우 넘김의 위치 · 자동 장착 계획. 순수 로직 (이름은 data/gearScore.js GEAR_SORTS)
import { GEAR_COMPARE, GEAR_SORTS } from '../data/gearScore.js';
import { ABYSS_EQUIP_SLOT_IDS } from '../data/abyssEquipment.js';
import { canEquip, equippedAt, findItem } from './forgeLogic.js';
import { HERO } from './abyss/abyssProfile.js';
import { UNIT_SLOTS, betterGear, gearScore } from './gearScore.js';

const SORT_IDS = Object.keys(GEAR_SORTS);
/** 저장된 정렬 기준 (없거나 모르는 값이면 추천순) */
export const gearSortOf = (settings) => (SORT_IDS.includes(settings?.gearSort) ? settings.gearSort : SORT_IDS[0]);
export const nextGearSort = (sort) => SORT_IDS[(SORT_IDS.indexOf(sort) + 1) % SORT_IDS.length];

const idOf = (it) => it.uid ?? it.id;
const rankOf = (it) => it.tier ?? it.rarity;
/** 강화순의 기준: 원정은 +N, 심연은 얻은 깊이 */
const levelOf = (it) => it.depth ?? it.level;

/**
 * 장비 목록을 정렬한다 (새 배열)
 * @param score 장비 → gearScore, up 지금 장비보다 좋은 것(▲)의 Set
 */
export function sortGear(items, sort, { score, up = new Set() }) {
  const s = new Map(items.map((it) => [it, sort === 'recent' ? 0 : score(it)]));
  const byScore = (a, b) => s.get(b) - s.get(a);
  const byRank = (a, b) => rankOf(b) - rankOf(a);
  const recent = (a, b) => idOf(b) - idOf(a);
  const orders = {
    score: [(a, b) => up.has(b) - up.has(a), byScore, byRank, recent],
    rank: [byRank, byScore, recent],
    level: [(a, b) => levelOf(b) - levelOf(a), byRank, byScore, recent],
    recent: [recent],
  }[sort];
  return [...items].sort((a, b) => {
    for (const f of orders) {
      const d = f(a, b);
      if (d) return d;
    }
    return 0;
  });
}

/** 그 칸에 낄 수 있는 미장착 장비. 누군가 끼고 있는 것은 가방에 없다 (7E-1) */
export function bagItems(model, who, slot) {
  if (who === HERO) return model.abyss.equipment.inventory.filter((it) => it.slot === slot && model.abyss.equipment[slot] !== it.uid);
  return model.forge.items.filter((it) => canEquip(it, who, slot) && !equippedAt(model.forge, it.id));
}

/** 가방 한 칸의 화면 순서. 팝업의 ◀ ▶도 이 순서를 따른다 */
export const sortedBag = (model, who, slot, sort = gearSortOf()) => sortGear(bagItems(model, who, slot), sort, {
  score: (it) => gearScore(model, who, slot, it), up: betterGear(model, who, slot),
});

/**
 * 팝업에서 볼 항목의 위치. key가 사라졌으면(장착·분해·합성) 보던 자리(index)를 목록 안으로 맞춘다
 * @param keys 화면 순서의 키 목록
 * @returns {{ key, index, count } | null} 목록이 비었으면 null
 */
export function navAt(keys, key, index = 0) {
  if (!keys.length) return null;
  const at = keys.indexOf(key);
  const i = at >= 0 ? at : Math.min(keys.length - 1, Math.max(0, index));
  return { key: keys[i], index: i, count: keys.length };
}

/**
 * 방금 껴서 목록에서 빠진 것(key)을 계속 보면서 넘길 자리. 목록에 아직 있으면(끼지 못했으면) null.
 * worn: 다음 ▶는 빠진 자리에 온 것, ◀는 그 앞의 것 (navStep에 넘긴다)
 */
export const navWorn = (keys, key, index) => (keys.includes(key) ? null : { key, index, count: keys.length + 1, worn: true });

/** dir만큼 옆 항목. 끝에서는 반대쪽으로 돈다 */
export const navStep = (keys, index, dir, worn = false) => {
  const n = Math.max(1, keys.length);
  return navAt(keys, null, (index + (worn && dir > 0 ? 0 : dir) + n) % n);
};

/**
 * [자동 장착] 계획: 칸마다 미장착 가방에서 가장 좋은 것. 지금 것보다 minGain 넘게 좋을 때만 바꾸고, 빈 칸이면 가장 좋은 것을 낀다.
 * 다른 병종이 낀 장비는 건드리지 않는다. 한 칸이 바뀌면 다른 칸의 점수도 달라지므로 바뀌는 것이 없을 때까지 다시 본다
 * @returns {{ slot, item }[]} 바꿀 칸만
 */
export function autoEquipPlan(model, who) {
  const hero = who === HERO;
  const slots = hero ? ABYSS_EQUIP_SLOT_IDS : UNIT_SLOTS;
  const worn = hero ? model.abyss.equipment : model.forge.equipped[who];
  const start = Object.fromEntries(slots.map((s) => [s, worn[s] ?? null]));
  const now = { ...start };
  const view = () => (hero
    ? { ...model, abyss: { ...model.abyss, equipment: { ...worn, ...now } } }
    : { ...model, forge: { ...model.forge, equipped: { ...model.forge.equipped, [who]: { ...now } } } });
  for (let pass = 0, moved = true; moved && pass < 4; pass++) {
    moved = false;
    for (const slot of slots) {
      const m = view();
      const list = bagItems(m, who, slot).map((it) => [it, gearScore(m, who, slot, it)]).sort((a, b) => b[1] - a[1]);
      if (!list.length) continue;
      const cur = hero ? m.abyss.equipment.inventory.find((it) => it.uid === now[slot]) : findItem(m.forge, now[slot]);
      if (cur && list[0][1] - gearScore(m, who, slot, cur) <= GEAR_COMPARE.minGain) continue;
      now[slot] = idOf(list[0][0]);
      moved = true;
    }
  }
  const all = hero ? model.abyss.equipment.inventory : model.forge.items;
  return slots.filter((s) => now[s] !== start[s]).map((slot) => ({ slot, item: all.find((it) => idOf(it) === now[slot]) }));
}

