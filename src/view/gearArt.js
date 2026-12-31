import { PixelArt, artToDataUrl } from './pixelArt.js';
import { MATERIAL_VIEW, cssColor } from './theme.js';
import { ABYSS_EQUIPMENT } from '../data/abyssEquipment.js';
import { abyssEquipElement } from '../core/elementEffects.js';
import { ELEMENTS } from '../data/elements.js';
import { dropUrl } from './assetLoader.js';
import { abyssWeaponKind } from './weaponSpriteMapper.js';
import { abyssGearSprite } from './runeArt.js';

/**
 * 로비용 장비 도트 아이콘 (MVP 6F). 무기 4종·부적·인챈트를 속성 색으로 그려 이미지 주소로 쓴다 (같은 그림은 한 번만 그린다)
 */
const O = 0x10141f;
const WOOD = 0x9a6a3a;
const WOOD_D = 0x6b4526;
const STEEL = 0xd5dde2;
const DRAW = {
  pickaxe: (a, c) => a.line(3, 13, 10, 6, WOOD, 1, 2).line(4, 14, 11, 7, WOOD_D)
    .poly([[4, 2], [10, 2], [14, 6], [14, 12], [12, 12], [11, 7], [9, 5], [4, 4]], STEEL).line(5, 2, 10, 2, 0xffffff).rect(10, 4, 3, 3, c),
  hammer: (a, c) => a.line(2, 13, 8, 7, WOOD, 1, 2).line(3, 14, 9, 8, WOOD_D)
    .poly([[6, 4], [10, 0], [16, 6], [12, 10]], STEEL).line(7, 3, 9, 1, 0xffffff).rect(10, 4, 3, 3, c),
  sword: (a, c) => a.line(6, 9, 13, 2, STEEL, 1, 2).line(6, 8, 12, 2, 0xffffff).line(3, 8, 7, 12, 0xc9a66b, 1, 2)
    .line(2, 13, 4, 11, WOOD, 1, 2).rect(1, 13, 2, 2, c).set(8, 8, c).set(10, 6, c).set(12, 4, c),
  mage: (a, c) => a.line(2, 14, 9, 7, WOOD, 1, 2).line(3, 14, 10, 7, WOOD_D).ring(11, 5, 4.6, 1.4, 0xc9a66b).disc(11, 5, 3, c).rect(10, 3, 1, 1, 0xffffff),
  charm: (a, c) => a.ring(8, 5, 4.6, 1.2, 0xc9a66b).poly([[8, 5], [13, 9], [8, 15.5], [3, 9]], c).line(6, 9, 8, 7, 0xffffff).rect(7, 4, 2, 2, 0xffe2a0),
  armor: (a, c) => a.poly([[3, 2], [6, 3], [10, 3], [13, 2], [15, 6], [12, 7], [12, 14], [4, 14], [4, 7], [1, 6]], c).poly([[6, 3], [10, 3], [8, 6]], 0xffffff, 0.5).line(8, 7, 8, 13, 0x10141f),
  enchant: (a, c) => a.poly([[8, 1], [14, 6], [11, 15], [5, 15], [2, 6]], c).poly([[8, 1], [8, 15], [5, 15], [2, 6]], 0xffffff, 0.28).line(5, 6, 7, 3, 0xffffff).rect(8, 7, 1, 5, 0xffffff, 0.5),
};
const cache = new Map();

/** @param kind pickaxe|sword|mage|hammer|charm|enchant  @param color '#rrggbb' */
export function gearIcon(kind, color, cls = '') {
  const key = `${kind}${color}`;
  if (!cache.has(key)) {
    const art = new PixelArt(16, 16);
    DRAW[kind](art, parseInt(color.slice(1), 16));
    art.outline(O);
    cache.set(key, artToDataUrl(art, 3));
  }
  return `<img class="gear-icon ${cls}" src="${cache.get(key)}" alt="" draggable="false" />`;
}

/** 정식 그림(손 무기 eq_*, 방어구 armor_*, 드롭 부적). 못 읽었으면 fallback 코드 도트 */
export function gearPicture(name, fallback) {
  const url = dropUrl(name);
  return url ? `<img class="gear-icon pic" src="${url}" alt="" draggable="false" />` : fallback();
}

/** 심연 장비 베이스 id → 그림. 무기는 손에 드는 그림 그대로, 부적·인챈트는 6N 그림 */
export function abyssGearPicture(base) {
  const { slot } = ABYSS_EQUIPMENT[base];
  const { color } = ELEMENTS[abyssEquipElement(base)];
  return gearPicture(abyssGearSprite(base), () => gearIcon(slot === 'weapon' ? abyssWeaponKind(base) : slot, color));
}

/** 룬 보석 색 */
export const runeColor = (id) => cssColor(MATERIAL_VIEW.ids[id] ?? MATERIAL_VIEW.kinds.rune);
