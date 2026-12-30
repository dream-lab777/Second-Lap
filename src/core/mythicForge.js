// 6Z-1 신화 장비: 드롭 굴리기와 확정 제작. 순수 함수. 수치는 data/mythic.js
import { MYTHIC_ABYSS, MYTHIC_CRAFT, MYTHIC_DROPS, MYTHIC_RARITY, MYTHIC_WEAPONS, MYTHIC_IDS } from '../data/mythic.js';
import { addGear, canAfford } from './forgeLogic.js';
import { addEquipment, rollAbyssEquipment } from './abyss/abyssEquipment.js';

/**
 * 드롭 자리 하나
 * @param table MYTHIC_DROPS.abyss·raid의 한 칸, pool 나올 수 있는 신화 id
 * @returns {{ id: string|null, cores: number }}
 */
export function rollMythic(rng, table, pool = MYTHIC_IDS) {
  if (!table) return { id: null, cores: 0 };
  const id = rng() < table.gear ? pool[Math.floor(rng() * pool.length)] : null;
  return { id, cores: rng() < table.core ? table.count : 0 };
}

/** 심연 자리의 드롭 표. 얕은 곳이면 null */
export const abyssMythicTable = (place, depth) => (depth >= MYTHIC_DROPS.fromDepth ? MYTHIC_DROPS.abyss[place] ?? null : null);

/** 원정 신화 무기 한 자루 (rollGear 결과와 같은 모양) */
export const mythicGear = (recipe) => ({ recipe, rarity: MYTHIC_RARITY, sockets: MYTHIC_CRAFT.sockets });

/** 제작에 모자란 것: { materials: { id: 부족한 수 }, essence } */
export function craftShortage({ materials, essence }, id) {
  const cost = MYTHIC_CRAFT.cost[id];
  const short = Object.entries(cost.materials).map(([m, n]) => [m, n - (materials[m] ?? 0)]).filter(([, n]) => n > 0);
  return { materials: Object.fromEntries(short), essence: Math.max(0, cost.essence - essence) };
}

/**
 * 신화 하나를 확정 제작한다. 원본은 바꾸지 않는다
 * @param meta { forge, materials, abyss: 심연 기록 }
 * @returns {{ ok: true, forge, materials, abyss, event: { type: 'mythicCrafted', id, item } } | { ok: false, reason }}
 */
export function craftMythic(meta, id, rng) {
  const cost = MYTHIC_CRAFT.cost[id];
  if (!cost) return { ok: false, reason: '없는 신화 장비입니다' };
  if (!canAfford(meta.materials, cost.materials)) return { ok: false, reason: '재료가 부족합니다' };
  if (meta.abyss.essence < cost.essence) return { ok: false, reason: '심연의 정수가 부족합니다' };
  const materials = { ...meta.materials };
  for (const [m, n] of Object.entries(cost.materials)) {
    materials[m] -= n;
    if (materials[m] <= 0) delete materials[m];
  }
  const out = grantMythic({ forge: meta.forge, abyss: { ...meta.abyss, essence: meta.abyss.essence - cost.essence } }, id, rng);
  return { ok: true, forge: out.forge, abyss: out.abyss, materials, event: { type: 'mythicCrafted', id, item: out.item } };
}

/** 신화 하나를 알맞은 가방에 넣는다 (제작·교환소). 원본은 바꾸지 않는다 */
export function grantMythic(meta, id, rng) {
  if (MYTHIC_WEAPONS[id]) {
    const forge = structuredClone(meta.forge);
    return { forge, abyss: meta.abyss, item: addGear(forge, mythicGear(id)).item };
  }
  const abyss = structuredClone(meta.abyss);
  const depth = Math.max(MYTHIC_CRAFT.craftDepth, abyss.bestDepth ?? 0);
  const { uid } = addEquipment(abyss, rollAbyssEquipment(rng, { base: id, depth }));
  return { forge: meta.forge, abyss, item: abyss.equipment.inventory.find((it) => it.uid === uid) };
}

export const isMythicBase = (base) => !!MYTHIC_ABYSS[base];
