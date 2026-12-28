// 원정 대장간 장비의 HTML 조각 (MVP 6F). [부대 · 장비]와 도감이 같이 쓴다. 상태는 읽기만 한다
import { RUNES } from '../data/runes.js';
import { GEAR_RARITIES } from '../data/gearDrops.js';
import { TIER_NAMES, TIER_COLORS } from '../data/growth.js';
import { useExpNeed } from '../core/growth.js';
import { ELEMENTS } from '../data/elements.js';
import { forgeWeaponElement } from '../core/elementEffects.js';
import { recipeOf } from '../core/forgeLogic.js';
import { WEAPON_COLORS, RARITY_VIEW, cssColor } from './theme.js';
import { gearIcon, gearPicture } from './gearArt.js';
import { weaponSpriteKey } from './weaponSpriteMapper.js';
import { CHARM_SPRITE } from './runeArt.js';
import { dropUrl } from './assetLoader.js';

export const pct = (x) => `${Math.round(x * 100)}%`;
export const weaponColor = (id) => cssColor(WEAPON_COLORS[id]);
const CHARM_COLOR = '#5fe8ff';

/**
 * 장비·룬 효과 이름과 읽는 법. 키는 statCalculator의 mods 이름.
 * num(v)은 화면에 적는 숫자(클수록 좋음), sign과 unit은 앞뒤에 붙인다
 */
const MODS = {
  damagePctAdd: { name: '모든 피해', num: (v) => v * 100 },
  blockDamageMul: { name: '블록 피해', num: (v) => (v - 1) * 100 },
  monsterDamageMul: { name: '몬스터 피해', num: (v) => (v - 1) * 100 },
  attackIntervalMul: { name: '공격 간격', num: (v) => (1 - v) * 100, sign: '-' },
  speedMul: { name: '이동 속도', num: (v) => (v - 1) * 100 },
  hpPctAdd: { name: '최대 체력', num: (v) => v * 100 },
  damageTakenMul: { name: '받는 피해', num: (v) => (1 - v) * 100, sign: '-' },
  fireTakenMul: { name: '화염 피해', num: (v) => (1 - v) * 100, sign: '-' },
  iceTakenMul: { name: '빙결 피해', num: (v) => (1 - v) * 100, sign: '-' },
  blastTakenMul: { name: '폭발 피해', num: (v) => (1 - v) * 100, sign: '-' },
  breakChainChanceAdd: { name: '연쇄 파쇄', num: (v) => v * 100 },
  blastRatioAdd: { name: '마법 폭발', num: (v) => v * 100 },
  bossHitPctAdd: { name: '보스 피해', num: (v) => v * 100 },
  healOnKillAdd: { name: '처치 시 체력', num: (v) => v, unit: '', digits: 1 },
  firePowerAdd: { name: '화상·소폭발', num: (v) => v * 100 },
  icePowerAdd: { name: '빙결 특징', num: (v) => v * 100 },
  arcPowerAdd: { name: '전격', num: (v) => v * 100 },
  shieldPierceAdd: { name: '보호막 관통', num: (v) => v * 100 },
  coreHitPctAdd: { name: '코어 피해', num: (v) => v * 100 },
  shieldPctAdd: { name: '시작 보호막', num: (v) => v * 100 },
  bonusShardChanceAdd: { name: '추가 파편', num: (v) => v * 100 },
  dropBonusAdd: { name: '드롭 확률', num: (v) => v * 100 },
  vfxTier: { name: '이펙트 Tier', num: (v) => v, sign: '', unit: '' },
};
const modValue = (m, v, digits = m.digits ?? 0) => `${m.sign ?? '+'}${+m.num(v).toFixed(digits)}${m.unit ?? '%'}`;
/** 효과를 [이름, 글] 줄로 */
export const modLines = (mods) => Object.entries(mods).filter(([k]) => MODS[k]).map(([k, v]) => [MODS[k].name, modValue(MODS[k], v)]);
export const modsText = (mods) => modLines(mods).map(([name, v]) => `${name} ${v}`).join(', ');

export const itemName = (item) => `${recipeOf(item).name}${item.level ? ` +${item.level}` : ''}`;

/** 룬 이름표: '돌 룬 T2 Lv.3' */
export const runeTitle = (r) => `<b>${RUNES[r.id].name}</b> ${tierTag(r.tier)} <small>Lv.${r.level}</small>`;
/** 등급 딱지 T1~T5 (룬과 젬이 같이 쓴다) */
export const tierTag = (tier) => `<em class="tier-tag" style="--tier:${TIER_COLORS[tier - 1]}" title="${TIER_NAMES[tier - 1]} 등급">T${tier}</em>`;
/** 사용 경험치 막대 */
export function useExpBar(thing, expBase) {
  const need = useExpNeed(thing.level, expBase);
  return `<div class="use-exp"><span class="bar"><i style="width:${need ? Math.min(100, (thing.exp / need) * 100) : 100}%"></i></span><small>${need ? `사용 경험치 ${Math.floor(thing.exp)} / ${need}` : '최대 레벨'}</small></div>`;
}
export const rarityName = (rarity) => `<em class="rarity" style="--tier:${rarityColor(rarity)}">${GEAR_RARITIES[rarity].name}</em>`;
export const rarityColor = (rarity) => cssColor(RARITY_VIEW[rarity - 1].color);

/** 장비 그림: 무기는 손에 드는 그림(eq_*), 방어구는 armor_*, 부적은 charm_*. 못 읽었으면 코드 도트 */
export function itemPicture(recipe) {
  if (recipe.kind === 'armor') return gearPicture(recipe.id, () => gearIcon('enchant', '#a9bfb3'));
  if (recipe.kind === 'charm') return gearPicture(CHARM_SPRITE[recipe.id] ?? 'drop_charm', () => gearIcon('charm', CHARM_COLOR));
  const element = forgeWeaponElement(recipe);
  return gearPicture(dropUrl(recipe.id) ? recipe.id : weaponSpriteKey(recipe.frame, element), () => gearIcon(recipe.frame, ELEMENTS[element].color));
}
