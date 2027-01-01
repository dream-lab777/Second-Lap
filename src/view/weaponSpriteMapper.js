// 무기 그림을 정하는 곳은 여기 하나다. 손 무기·분신·톱날·투척·점멸 잔상·드롭이 모두 이 함수들을 쓴다 (연락장 21번)
// 6L 방식 A: 장착 장비 → 손에 드는 무기 그림(eq_* 20종)과 방어구 오라. 로비 페이퍼돌·원정·심연이 같이 쓴다. 상태는 읽기만 한다
import { WEAPONS } from '../data/weapons.js';
import { ABYSS_CLASSES } from '../data/abyssClasses.js';
import { ABYSS_EQUIPMENT } from '../data/abyssEquipment.js';
import { itemElement, findItem } from '../core/forgeLogic.js';
import { HERO } from '../core/abyss/abyssProfile.js';
import { abyssEquipElement } from '../core/elementEffects.js';
import { ABYSS_VIEW, GEAR_GLOW, MYTHIC_VIEW, RARITY_VIEW } from './theme.js';

const KIND = { pickaxe: 'pickaxe', sword: 'sword', mage: 'staff', hammer: 'hammer' };
const THEME = { physical: 'phys', fire: 'fire', ice: 'ice', lightning: 'volt', abyss: 'abyss' };

/** 무기 종류(병종 id)와 5속성 → 그림 이름. 모르는 값은 곡괭이·물리 */
export const weaponSpriteKey = (kind, element) => `eq_${KIND[kind] ?? KIND.pickaxe}_${THEME[element] ?? THEME.physical}`;

/** 6Z-1 신화 6종 → 그림 이름 */
export const MYTHIC_SPRITE = {
  mythicPickaxe: 'myth_pickaxe', mythicSword: 'myth_sword', mythicStaff: 'myth_staff', mythicHammer: 'myth_hammer', crimsonStaff: 'myth_moonstaff', titanHeart: 'myth_titan_heart',
};
const mythicLook = (id) => (MYTHIC_SPRITE[id] ? { key: MYTHIC_SPRITE[id], mythic: true } : {});

/** 강화 단계 → 무기 끝 광채: 0 없음, 1 은은한 반짝임(+5~+7), 2 황금·속성 오라(+8~+10) */
export const weaponGlow = (level) => GEAR_GLOW.steps.filter((min) => level >= min).length;

/** 원정 장비 하나의 손 무기 모습. art: 6R 무기마다 다른 그림 (부산물 장식까지 있는 그림. 페이퍼돌과 전투가 같이 쓴다) */
export const forgeWeaponLook = (kind, item) => {
  const element = item ? itemElement(item) ?? 'physical' : 'physical';
  return { key: weaponSpriteKey(kind, element), kind, element, glow: weaponGlow(item?.level ?? 0), ...(item ? { art: item.recipe } : {}), ...mythicLook(item?.recipe) };
};

/** 심연 장비 베이스 → 무기 종류 */
export const abyssWeaponKind = (base) => ABYSS_VIEW.skills6a.weaponTool[base] ?? 'pickaxe';

/** 심연 장비 하나(없으면 직업 기본 물리 무기)의 손 무기 모습. 강화가 없으므로 에픽은 반짝임, 전설은 오라 */
export function abyssWeaponLook(classId, item) {
  if (!item || ABYSS_EQUIPMENT[item.base]?.slot !== 'weapon') {
    const kind = ABYSS_CLASSES[classId]?.body ?? 'pickaxe';
    return { key: weaponSpriteKey(kind, 'physical'), kind, element: 'physical', glow: 0 };
  }
  const kind = abyssWeaponKind(item.base);
  const element = abyssEquipElement(item.base);
  return { key: weaponSpriteKey(kind, element), kind, element, glow: Math.max(0, item.tier - 2), ...mythicLook(item.base) };
}

/** 무기 모습에서 실제로 쓸 그림 이름: 무기마다 다른 그림(art)을 읽었으면 그것, 아니면 종류·속성 그림(key). has(name): 그림이 있는지 */
export const weaponPicture = (look, has) => (look.art && has(look.art) ? look.art : look.key);

/**
 * [무기] 스킬(분신·톱날·투척)이 빌려 쓰는 무기 그림. 손에 든 무기와 늘 같다
 * @param art core의 weaponArt() { base, tier }. 맨손이면 base가 null이고 직업 기본 무기를 쓴다
 * @returns {{ key, drawn, color }} drawn: 정식 그림인지 (false면 예전 코드 도트), color: 희귀도 빛 색 (일반·맨손은 흰색)
 */
export function weaponSkin(classId, art, has) {
  const look = abyssWeaponLook(classId, art?.base ? art : null);
  const key = weaponPicture(look, has);
  const color = look.mythic ? MYTHIC_VIEW.color : art?.tier > 1 ? RARITY_VIEW[Math.min(RARITY_VIEW.length, art.tier) - 1].color : 0xffffff;
  return has(key) ? { key, drawn: true, color } : { key: `tool-${look.kind}`, drawn: false, color };
}

/** 방어구 오라 { id, color, glow }. 안 입었으면 null */
export const armorLook = (item) => (item ? { id: item.recipe ?? item.id, color: GEAR_GLOW.armor[item.recipe ?? item.id] ?? 0xffffff, glow: weaponGlow(item.level ?? 0) } : null);

/** 7E-1 심연 방어구의 오라. 광채는 원정의 강화 단계 대신 희귀도로 정한다 */
export function abyssArmorLook(equipment) {
  const item = equipment.inventory.find((it) => it.uid === equipment.armor);
  return item ? { ...armorLook({ id: ABYSS_EQUIPMENT[item.base].look }), glow: Math.max(0, item.tier - 2) } : null;
}

/** 원정 판에서 쓸 모습: { [병종 id]: { weapon, armor }, hero: { weapon, armor } } */
export function forgeLoadout(forge, abyss) {
  const worn = (id, slot) => findItem(forge, forge.equipped[id]?.[slot]);
  const out = Object.fromEntries(Object.keys(WEAPONS).map((id) => [id, { weapon: forgeWeaponLook(id, worn(id, 'weapon')), armor: armorLook(worn(id, 'armor')) }]));
  out[HERO] = heroLoadout(abyss);
  return out;
}

/** 심연 영웅의 모습 */
export const heroLoadout = (abyss) => ({
  weapon: abyssWeaponLook(abyss.currentClass, abyss.equipment.inventory.find((it) => it.uid === abyss.equipment.weapon)),
  armor: abyssArmorLook(abyss.equipment),
});
