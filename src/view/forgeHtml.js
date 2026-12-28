// 원정 대장간 장비의 HTML 조각 (MVP 6F). 대장간 탭과 장비 탭이 같이 쓴다. 상태는 읽기만 한다
import { WEAPONS } from '../data/weapons.js';
import { RUNES } from '../data/runes.js';
import { GEAR_RARITIES } from '../data/gearDrops.js';
import { TIER_NAMES, TIER_COLORS } from '../data/growth.js';
import { useExpNeed } from '../core/growth.js';
import { ENHANCE } from '../data/forge.js';
import { ELEMENTS } from '../data/elements.js';
import { forgeWeaponElement } from '../core/elementEffects.js';
import { recipeOf, itemMods, itemVfxTier, formatRuneEffect } from '../core/forgeLogic.js';
import { WEAPON_COLORS, RARITY_VIEW, cssColor } from './theme.js';
import { elementIcon } from './elementBadge.js';
import { spriteIcon } from './assetLoader.js';
import { gearIcon, runeColor } from './gearArt.js';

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
export const modsText = (mods) => Object.entries(mods).filter(([k]) => MODS[k]).map(([k, v]) => `${MODS[k].name} ${modValue(MODS[k], v)}`).join(', ');

export const itemName = (item) => `${recipeOf(item).name}${item.level ? ` +${item.level}` : ''}`;
/** 속성 아이콘 + 이름 + 녹색 +N */
export const itemTitle = (item) => `${elementIcon(forgeWeaponElement(recipeOf(item)))}<span class="nm" style="color:${rarityColor(item.rarity)}">${recipeOf(item).name}</span>${item.level ? `<em class="plus">+${item.level}</em>` : ''}`;

/** 강화 단계 막대: 한눈에 +몇인지 */
export const levelPips = (item) => `<span class="lv-pips" title="강화 ${item.level}/${ENHANCE.maxLevel}">${Array.from({ length: ENHANCE.maxLevel }, (_, i) => `<i class="${i < item.level ? 'on' : ''}"></i>`).join('')}</span>`;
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
/** 소켓 그림: 박힌 룬은 채운 보석, 빈 소켓은 빈 테두리 */
export const socketGems = (item) => (item.sockets ? `<span class="socket-gems">${item.sockets.map((r) => (r ? `<i class="on" style="--gem:${runeColor(r.id)}" title="${RUNES[r.id].name} T${r.tier} Lv.${r.level}: ${formatRuneEffect(r)}"></i>` : '<i title="빈 소켓"></i>')).join('')}</span>` : '');

const elementColor = (recipe) => ELEMENTS[forgeWeaponElement(recipe)]?.color ?? CHARM_COLOR;
/** 그 장비를 쓰는 병종의 도트 썸네일 (부적은 부적 도트) */
export const itemThumb = (recipe) => `<span class="thumb">${recipe.kind === 'weapon' ? spriteIcon('unit', recipe.frame) || gearIcon(recipe.frame, elementColor(recipe)) : gearIcon('charm', CHARM_COLOR)}</span>`;

/** 목록 카드 한 장: 썸네일 | 속성·이름·+N | 핵심 스탯 한 줄 */
export function itemCard(item, { action, on = false, note = '' }) {
  const recipe = recipeOf(item);
  return `<button type="button" data-action="${action}" data-item="${item.id}" class="item-card${on ? ' on' : ''}${recipe.boss ? ' boss' : ''}" aria-pressed="${on}" style="--weapon:${recipe.kind === 'weapon' ? weaponColor(recipe.frame) : '#a9bfb3'}">
    ${itemThumb(recipe)}<span class="item-main"><b>${itemTitle(item)}${socketGems(item)}</b><small>${rarityName(item.rarity)} · ${modsText(itemMods(item))}</small></span>${note}</button>`;
}

/**
 * 시각 프리뷰 상자: 병종 스프라이트 + 속성 색 무기 도트 + 등급 오라, 오른쪽 위 Lv / +N 배지
 * @param unknown 아직 발견하지 않은 조합이면 그림자로
 */
export function gearPreview(recipe, { level = 0, masteryLevel = null, tier = 0, unknown = false } = {}) {
  const weapon = recipe.kind === 'weapon';
  const el = ELEMENTS[forgeWeaponElement(recipe)];
  return `<div class="gear-preview tier-${tier}${recipe.boss ? ' boss' : ''}${unknown ? ' unknown' : ''}" style="--el:${el?.color ?? CHARM_COLOR}">
    <i class="aura" aria-hidden="true"></i>
    ${weapon ? spriteIcon('unit', recipe.frame, 'huge') : ''}${gearIcon(weapon ? recipe.frame : 'charm', el?.color ?? CHARM_COLOR, weapon ? 'held' : 'solo')}
    <div class="pv-tags"><span>${weapon ? `${WEAPONS[recipe.frame].name}${masteryLevel ? ` Lv.${masteryLevel}` : ''}` : '모든 병종'}</span><b>+${level}</b></div>
    <div class="pv-info">${el ? `${elementIcon(el.id)}<b>${el.name}</b><small title="${el.desc}">${el.desc}</small>` : '<b>부적</b><small>어느 병종이든 부적 칸에 장착</small>'}${tier ? `<small class="gold">이펙트 Tier ${tier}${recipe.boss ? ' · 보스 무기' : ''}</small>` : ''}</div></div>`;
}
export const itemPreview = (item, masteryLevel) => gearPreview(recipeOf(item), { level: item.level, masteryLevel, tier: itemVfxTier(item) });

/** 지금 수치와 강화 +1의 증가분 (초록 ▲). 최대 강화면 지금 수치만 */
export function growthTable(item) {
  const now = itemMods(item);
  const next = item.level < ENHANCE.maxLevel ? itemMods({ ...item, level: item.level + 1 }) : now;
  const rows = Object.keys({ ...now, ...next }).filter((k) => MODS[k]).map((k) => {
    const m = MODS[k];
    const base = k.endsWith('Mul') ? 1 : 0;
    const gain = m.num(next[k] ?? base) - m.num(now[k] ?? base);
    const text = +gain.toFixed(1);
    return `<li><span>${m.name}</span><b>${modValue(m, now[k] ?? base, 1)}</b>${text > 0 ? `<em class="up">▲ ${m.sign ?? '+'}${text}${m.unit ?? '%'}</em>` : '<em class="muted">—</em>'}</li>`;
  }).join('');
  return `<ul class="growth">${rows}</ul>`;
}
