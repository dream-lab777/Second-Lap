// 6K 드롭·카드 그림 짝짓기: 게임 id → 그림 이름과 이펙트 등급. 고르는 규칙은 순수 함수라 테스트한다 (tests/core/stage6k.test.js)
import { CURRENCY_GRADES, MATERIALS, MATERIAL_GRADES } from '../data/materials.js';
import { RUNES } from '../data/runes.js';
import { RECIPES } from '../data/forge.js';
import { ABYSS_GEMS } from '../data/abyssSkills.js';
import { ABYSS_EQUIPMENT, ABYSS_EQUIP_TIERS } from '../data/abyssEquipment.js';
import { GEAR_RARITIES } from '../data/gearDrops.js';
import { RELICS } from '../data/relics.js';
import { DROP_FX, GRADE_VIEW, MATERIAL_VIEW, MYTHIC_CSS, RARITY_VIEW, cssColor } from './theme.js';
import { forgeWeaponElement } from '../core/elementEffects.js';
import { dropUrl, iconUrl } from './assetLoader.js';
import { MYTHIC_SPRITE, weaponSpriteKey } from './weaponSpriteMapper.js';
import { gemSpriteName, abyssGearSprite, CHARM_SPRITE } from './runeArt.js';

export const WEAPON_SPRITE = { pickaxe: 'drop_weapon_pickaxe', hammer: 'drop_weapon_hammer', sword: 'drop_weapon_sword', mage: 'drop_weapon_staff' };
const MATERIAL_SPRITE = {
  rockShard: 'drop_rock_ore', iceCrystal: 'drop_ice_crystal', ancientGear: 'drop_gear_part', obsidian: 'drop_lava_core',
  miteJaw: 'mat_mite_jaw', beetleShell: 'mat_beetle_shell', golemCore: 'mat_golem_core', guardianHeart: 'mat_guardian_heart',
  runeExtractor: 'mat_rune_extractor', mythicCore: 'mat_mythic_core',
};
const SKILL_ICON = {
  heavyStrike: 'skill_heavy_mine', fireball: 'skill_fireball', earthSlam: 'skill_earth_slam', spinSlash: 'skill_whirlwind',
  weaponClone: 'skill_weapon_clone', flickerStrike: 'skill_blink_strike', weaponThrow: 'skill_weapon_throw', orbitSaw: 'skill_sawblade',
  chainLightning: 'skill_chain_lightning', meteorDrop: 'skill_meteor',
};
const RELIC_ICON = {
  diamondEdge: 'relic_diamond_edge', quickGrip: 'relic_quick_grip', chainCrush: 'relic_chain_crush', pickaxeMuster: 'relic_pickaxe_muster',
  steelShield: 'relic_steel_shield', whetstone: 'relic_whetstone', battleOath: 'relic_battle_oath', shieldMuster: 'relic_shield_muster',
  arcaneAmplifier: 'relic_arcane_amplifier', farSight: 'relic_far_sight', blastOrb: 'relic_blast_orb', towerCall: 'relic_tower_call',
  quakeCore: 'relic_quake_core', overloadHammer: 'relic_overload_hammer', leadWeight: 'relic_lead_weight', hammerRally: 'relic_hammer_rally',
  shardHunter: 'relic_shard_hunter', goldenBlood: 'relic_golden_blood', windBoots: 'relic_wind_boots', lootCall: 'relic_loot_call',
  coreDrill: 'relic_core_drill', supplyLine: 'relic_supply_line', recruitBanner: 'relic_recruit_banner', giantSlayer: 'relic_giant_slayer',
};
/** 심연 젬 등급이 이 이상이면 에픽 연출 */
const EPIC_TIER = 4;

/** 액티브 젬 id → 스킬 아이콘 이름. 보조 룬이나 모르는 id면 null */
export const skillIconName = (gemId) => SKILL_ICON[gemId] ?? null;
export const relicIconName = (id) => RELIC_ICON[id] ?? (RELICS[id]?.weapon ? WEAPON_SPRITE[RELICS[id].weapon] : 'hud_relic');
export const perkIconName = (id) => `perk_${id}`;

/** kind가 없는 이벤트(원정 재료)는 id로 알아낸다 */
const kindOf = ({ kind, id }) => kind ?? (MATERIALS[id] ? 'material' : RUNES[id] ? 'rune' : RECIPES[id] ? 'gear' : ABYSS_GEMS[id] ? 'gem' : 'material');

/** 6Z-1 재료·재화의 등급 id. 룬·젬·장비처럼 자기 등급이 따로 있으면 null */
export const gradeOf = (e) => {
  const kind = kindOf(e);
  return kind === 'material' ? MATERIALS[e.id]?.grade ?? null : CURRENCY_GRADES[kind] ?? null;
};
const gradeCss = (grade) => cssColor(GRADE_VIEW[grade]);
/** 짧은 등급 배지. 아이콘 옆에 둔다 */
export const gradeTag = (grade) => (grade ? `<em class="g-tag" style="--grade:${gradeCss(grade)}">${MATERIAL_GRADES[grade].short}</em>` : '');

/**
 * 드롭 하나의 그림 이름.
 * kind: material | rune | gear(원정 장비) | gem(심연 젬) | equip(심연 장비, base) | essence | shard | ticket
 */
export function dropSpriteName(e) {
  switch (kindOf(e)) {
    case 'rune': return gemSpriteName(e.id) ?? 'drop_rune_stone'; // id가 없으면 룬 전체를 뜻하는 그림
    case 'gear': if (MYTHIC_SPRITE[e.id]) return MYTHIC_SPRITE[e.id];
      return RECIPES[e.id]?.kind === 'armor' ? e.id : RECIPES[e.id]?.kind === 'charm' ? CHARM_SPRITE[e.id] ?? 'drop_charm' : RECIPES[e.id] ? weaponSpriteKey(RECIPES[e.id].frame, forgeWeaponElement(RECIPES[e.id])) : 'drop_weapon_pickaxe';
    case 'gem': return gemSpriteName(e.id) ?? 'drop_skill_gem';
    case 'equip': return abyssGearSprite(e.base) ?? 'drop_charm';
    case 'essence': return 'drop_abyss_crystal';
    case 'rebirthEssence': return 'mat_rebirth_essence';
    case 'trialShard': return 'mat_trial_shard';
    case 'shard': return 'drop_gold_coin';
    case 'ticket': return 'drop_summon_ticket';
    default: return MATERIAL_SPRITE[e.id] ?? 'drop_rock_ore';
  }
}

/** 룬·젬 등급 1~5 → 이펙트 등급 */
const byTier = (tier = 1) => (tier >= EPIC_TIER ? 'epic' : tier === 3 ? 'rare' : tier === 2 ? 'uncommon' : 'common');

/** 드롭 하나의 이펙트 등급: common 일반 · uncommon 고급 · rare 희귀 · epic 에픽·전설·보스 장비·T4 이상·소환권·전설 재료 · mythic 신화 */
export function dropTier(e) {
  switch (kindOf(e)) {
    case 'rune': return byTier(e.tier);
    case 'gear': {
      if (RECIPES[e.id]?.mythic) return 'mythic';
      if (RECIPES[e.id]?.boss || e.rarity >= 3) return 'epic';
      if (RECIPES[e.id]?.kind === 'armor') return 'rare'; // 6L 방어구는 일반·고급도 희귀 빛기둥
      return e.rarity === 2 ? 'uncommon' : 'common';
    }
    case 'equip': return ABYSS_EQUIPMENT[e.base]?.mythic ? 'mythic' : e.tier >= 3 ? 'epic' : e.tier === 2 ? 'uncommon' : 'common';
    case 'gem': {
      const g = ABYSS_GEMS[e.id];
      const base = byTier(e.tier);
      if (base === 'epic') return base;
      return g?.kind === 'active' || g?.rare ? 'rare' : base === 'common' ? 'uncommon' : base;
    }
    case 'ticket': return 'epic';
    case 'material': return { epic: 'rare', legendary: 'epic' }[MATERIALS[e.id]?.grade] ?? MATERIALS[e.id]?.grade ?? 'common';
    default: return 'common';
  }
}

/** 6Z-1 보물 배너를 띄울 만한 것인지 (에픽 이펙트 이상) */
export const isTreasure = (e) => ['epic', 'mythic'].includes(dropTier(e));

/** 이펙트 색 (0xRRGGBB). 재료는 등급색. 에픽은 보라, 전설·T5·소환권·보스 장비는 금색 */
export function dropColor(e) {
  const tier = dropTier(e);
  if (kindOf(e) === 'material' && tier !== 'common') return GRADE_VIEW[gradeOf(e)];
  if (tier !== 'epic') return DROP_FX[tier].color;
  const kind = kindOf(e);
  const purple = (kind === 'gear' && e.rarity === 3) || (kind === 'equip' && e.tier === 3) || ((kind === 'rune' || kind === 'gem') && e.tier === EPIC_TIER);
  return purple ? RARITY_VIEW[2].color : DROP_FX.epic.color;
}

/** 칸 테두리 색 (HTML). 재료·재화는 등급색 */
export function slotColor(e) {
  const kind = kindOf(e);
  if (kind === 'gear') return e.rarity === 1 ? '#8d98b0' : cssColor(RARITY_VIEW[e.rarity - 1].color);
  if (kind === 'equip') return e.tier === 1 ? '#8d98b0' : cssColor(RARITY_VIEW[e.tier - 1].color);
  if (gradeOf(e)) return gradeCss(gradeOf(e));
  if (dropTier(e) !== 'common') return cssColor(dropColor(e));
  return cssColor(MATERIAL_VIEW.ids[e.id] ?? MATERIAL_VIEW.kinds.rune);
}

/** 드롭 한 개의 이름 (등급 포함) */
export function dropLabel(e) {
  const kind = kindOf(e);
  const base = (MATERIALS[e.id] ?? RUNES[e.id] ?? RECIPES[e.id] ?? ABYSS_GEMS[e.id])?.name ?? e.id;
  if (kind === 'gear') return `[${GEAR_RARITIES[e.rarity].name}] ${base}`;
  if (kind === 'equip') return `[${ABYSS_EQUIP_TIERS[e.tier].name}] ${ABYSS_EQUIPMENT[e.base]?.name ?? base}`;
  if (gradeOf(e) && kind === 'material') return `[${MATERIAL_GRADES[gradeOf(e)].name}] ${base}`;
  if (kind === 'essence') return '심연의 정수';
  if (kind === 'ticket') return '심연 영웅 소환권';
  if (kind === 'rune' || kind === 'gem') return `${base}${e.tier > 1 || kind === 'rune' ? ` T${e.tier ?? 1}` : ''}`;
  return base;
}

/** 아이콘 칸 (HTML). 그림이 없으면 글자 없이 색 칸만 보인다 */
export function pictureIcon(name, color, cls = '') {
  const url = dropUrl(name) ?? iconUrl(name);
  return `<i class="mat-icon ${url ? 'art' : ''} ${cls}" style="--mat:${color}${url ? `;background-image:url('${url}')` : ''}" aria-hidden="true"></i>`;
}
/** 칸에 그리는 그림. 원정 무기는 종류마다 다른 그림(6R)이 있으면 그것을 쓴다. 재료·재화는 등급색 테두리, 전설은 ✦, 신화는 붉은 테두리 */
export function dropIcon(e, cls = '') {
  const grade = gradeOf(e);
  const color = slotColor(e);
  const mark = grade ? ` graded${grade === 'legendary' ? ' legendary' : ''}` : color === MYTHIC_CSS ? ' mythic' : '';
  return pictureIcon(RECIPES[e.id]?.kind === 'weapon' && dropUrl(e.id) ? e.id : dropSpriteName(e), color, `${cls}${mark}`);
}

const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** 결과 창 인벤토리 칸 하나. tip은 올리거나 누르면 뜨는 이름 */
export function lootSlot(e, { count = 1, note = '', fresh = false } = {}) {
  const tip = `${dropLabel(e)}${count > 1 ? ` ×${count}` : ''}${note ? ` · ${note}` : ''}`;
  return `<button type="button" class="loot-slot ${dropTier(e)}" style="--rar:${slotColor(e)}" data-tip="${esc(tip)}" aria-label="${esc(tip)}">${dropIcon(e)}${['rune', 'gem'].includes(kindOf(e)) ? `<b>T${e.tier ?? 1}</b>` : ''}${gradeTag(gradeOf(e))}${count > 1 ? `<em>×${count}</em>` : ''}${fresh ? '<u>첫 획득</u>' : ''}</button>`;
}

/** 같은 종류·같은 등급을 한 칸으로 묶는다 (룬·젬) */
export function stackSlots(kind, list, note = '', isFresh = () => false) {
  const stacks = new Map();
  for (const { id, tier = 1 } of list) {
    const key = `${id}:${tier}`;
    const s = stacks.get(key) ?? { id, tier, n: 0 };
    s.n++;
    stacks.set(key, s);
  }
  return [...stacks.values()].sort((a, b) => b.tier - a.tier).map(({ id, tier, n }) => lootSlot({ kind, id, tier }, { count: n, note, fresh: isFresh(id) }));
}

/** 칸 묶음. 이름표 하나를 함께 쓴다 (bindLootGrid) */
export const lootGrid = (slots) => (slots.length ? `<div class="loot-grid">${slots.join('')}<span class="loot-tip" role="status" hidden></span></div>` : '');

/** 마우스를 올리거나 손가락으로 누르면 그 칸 위에 이름표를 띄운다. root는 한 번만 묶으면 된다 */
export function bindLootGrid(root) {
  const show = (e) => {
    const slot = e.target.closest?.('.loot-slot');
    for (const tip of root.querySelectorAll('.loot-tip')) if (!slot || !tip.parentElement.contains(slot)) tip.hidden = true;
    if (!slot) return;
    const grid = slot.parentElement;
    const tip = grid.querySelector('.loot-tip');
    tip.textContent = slot.dataset.tip;
    tip.hidden = false;
    const half = tip.offsetWidth / 2;
    const mid = slot.offsetLeft + slot.offsetWidth / 2;
    tip.style.left = `${Math.max(half, Math.min(grid.clientWidth - half, mid))}px`;
    tip.style.top = `${slot.offsetTop - 4}px`;
  };
  root.onpointerover = show;
  root.onfocusin = show;
  root.onclick = show;
}

/** 설명 속 수치를 굵게 */
export const emphasize = (text) => text.replace(/[+\-×]?\d+(?:\.\d+)?(?:%p|%|칸|초|배|명|번)?/g, (m) => `<strong>${m}</strong>`);
