// 6L [부대 · 장비] 화면. 6P: 캐릭터 줄 · 페이퍼돌 · 도구 줄 · 장비 격자만 늘 보이고, 자세한 비교와 단추는 팝업(itemModal)에 있다.
// 상태는 읽기만 하고, 누른 뒤의 일은 LobbyView가 명령으로 보낸다
import { WEAPONS } from '../data/weapons.js';
import { RUNES } from '../data/runes.js';
import { ENHANCE, RUNE_EXTRACT_COST } from '../data/forge.js';
import { GEAR_RARITIES } from '../data/gearDrops.js';
import { GEAR_SLOTS } from '../data/armors.js';
import { GROWTH, RUNE_GROWTH } from '../data/growth.js';
import { MASTERY } from '../data/mastery.js';
import { MATERIALS } from '../data/materials.js';
import { ELEMENTS } from '../data/elements.js';
import { ABYSS_CLASSES } from '../data/abyssClasses.js';
import { ABYSS_EQUIP_RULES, ABYSS_EQUIP_SLOTS } from '../data/abyssEquipment.js';
import { bagCount } from '../core/abyss/abyssEquipment.js';
import { titleMods } from '../core/trialShopLogic.js';
import { codexMods } from '../core/codexProgress.js';
import { calcUnitStats } from '../core/statCalculator.js';
import { HERO, gemMergePlan } from '../core/abyss/abyssProfile.js';
import { betterGear, weakAbyssGear, weakGear } from '../core/gearScore.js';
import { gearSortOf, sortedBag } from '../core/gearSort.js';
import { pickMergeSet, planBulkMerge } from '../core/growth.js';
import {
  recipeOf, findItem, equippedAt, buildEquipment, itemBaseMods, itemElement, canAfford, enhanceCost, enhanceChance, greatChance,
  mergeableRunes, formatRuneEffect, findForgeRuneword, forgeRunewordMods,
} from '../core/forgeLogic.js';
import { elementIcon } from './elementBadge.js';
import { gemPic, gemSlot, tierColorOf } from './runeArt.js';
import { abyssCell, abyssItemModal, harmRows, heroRows, heroRowsWith } from './abyssBoardHtml.js';
import { autoButton, gridCell, gridEmpty, helpButton, itemGrid, itemModalHtml, modalButton, sortButton, statChips } from './itemModal.js';
import { statIcon } from './statArt.js';
import { statAttrs } from './statTooltip.js';
import { materialIcon } from './LootView.js';
import { forgeLoadout } from './weaponSpriteMapper.js';
import { dollHtml } from './paperDoll.js';
import { iconHtml } from './assetLoader.js';
import { mythicEffectLine } from './mythicHtml.js';
import {
  pct, modLines, modsText, itemName, itemPicture, rarityColor, weaponColor, runeTitle, useExpBar,
} from './forgeHtml.js';

export const UNITS = Object.keys(WEAPONS);
export const PARTY = [...UNITS, HERO];
const UNIT_SLOTS = Object.keys(GEAR_SLOTS).filter((s) => GEAR_SLOTS[s].open);
const HERO_SLOTS = ['weapon', 'charm', 'enchant', 'armor'];
/** 빈 칸에 흐리게 놓는 그림 (6R) */
const slotIcon = (slot) => iconHtml(`slot_${slot}`, '+');
const slotName = (slot) => GEAR_SLOTS[slot]?.name ?? ABYSS_EQUIP_SLOTS[slot].name;

/** 입는 사람 이름 */
export const wearerName = (id, model) => (id === HERO ? ABYSS_CLASSES[model.abyss.currentClass].name : WEAPONS[id].name);
export const slotsOf = (who) => (who === HERO ? HERO_SLOTS : UNIT_SLOTS);
/** 심연 영웅의 장비는 모두 심연 가방, 원정 네 병종의 장비는 모두 대장간 가방에 있다 (7E-1 방어구까지 나눴다) */
export const isAbyss = (who) => who === HERO;

/** 화면 숫자 */
const num = (v, d = 1) => (Number.isInteger(v) ? v.toLocaleString() : v.toFixed(d));

// ── 스탯 ─────────────────────────────────────────────

/** 비교 줄 [이름, 값, 소수 자리, 단위, 낮을수록 좋은지]. 앞의 4줄이 페이퍼돌 요약에 나온다 */
function unitRows(model, who, equipped) {
  const { forge, mastery } = model;
  const s = calcUnitStats({
    weapon: WEAPONS[who], masteryLevel: mastery.info(who).level, equipment: buildEquipment({ ...forge, equipped: { ...forge.equipped, [who]: equipped } }),
    artifacts: [{ mods: titleMods(model.dps) ?? {} }, { mods: codexMods(model.codex) ?? {} }], // 6Z-2 칭호, 7E-2 도감
  });
  return {
    stats: s,
    rows: [
      ['체력', s.maxHp, 1, ''], ['블록 피해', s.blockDamage, 1, ''], ['몬스터 피해', s.monsterDamage, 1, ''], ['피해 감소', (1 - s.damageTakenMul) * 100, 0, '%'],
      ['공격 간격', s.attackIntervalSec, 2, '초', true], ['이동 속도', s.speed, 2, ''], ['보스 피해', s.bossDamageMul * 100, 0, '%'], ...harmRows(s.harmMul),
    ],
  };
}

/** 지금 착용한 스탯, 또는 slot을 item으로 바꿨을 때의 스탯 (item이 null이면 벗었을 때) */
export function statRows(model, who, slot = null, item = undefined) {
  if (who !== HERO) {
    const worn = model.forge.equipped[who];
    return unitRows(model, who, item === undefined ? worn : { ...worn, [slot]: item?.id ?? null });
  }
  if (item === undefined) return heroRows(model.abyss);
  return heroRowsWith(model.abyss, slot, item);
}

/** 지금 그 칸에 낀 장비 */
export function wornItem(model, who, slot) {
  if (isAbyss(who)) return model.abyss.equipment.inventory.find((it) => it.uid === model.abyss.equipment[slot]) ?? null;
  return findItem(model.forge, model.forge.equipped[who][slot]);
}

/** 가방에 보일 장비: 그 칸에 낄 수 있고 아무도 끼지 않은 것 (7E-1). 고른 정렬 순서 (7E-3) */
export const slotItems = (model, who, slot) => sortedBag(model, who, slot, gearSortOf(model));
export const keyOf = (who, slot, item) => (isAbyss(who) ? item.uid : item.id);

/** 룬 소켓 칸들. 누르면 바로 그 칸의 룬 선택 팝업이 열린다 */
export const socketButtons = (item, current = -1) => `<span class="rune-sockets">${item.sockets.map((r, i) => `<button type="button" class="rune-socket${r ? ' filled' : ''}${i === current ? ' on' : ''}" data-action="rune-open" data-item="${item.id}" data-index="${i}" ${r ? `style="--gem:${tierColorOf(r.tier)}"` : ''} title="${r ? `${RUNES[r.id].name} T${r.tier} Lv.${r.level}: ${formatRuneEffect(r)}` : '빈 소켓: 눌러서 룬 장착'}" aria-label="${i + 1}번 소켓 ${r ? RUNES[r.id].name : '비어 있음'}">${r ? `${gemPic(r.id)}<small>T${r.tier}</small>` : '+'}</button>`).join('')}</span>`;

// ── 화면 조각 ─────────────────────────────────────────

/** 위쪽 캐릭터 전환 줄. 6X: 원정 네 병종만 (심연 영웅은 [심연] 탭의 장비 화면에 있다) */
export function stripHtml(model, who) {
  const looks = forgeLoadout(model.forge, model.abyss);
  return `<div class="party-strip" role="group" aria-label="캐릭터 고르기">${UNITS.map((id) => `<button type="button" data-action="party-who" data-id="${id}" class="${id === who ? 'on' : ''}" aria-pressed="${id === who}" style="--weapon:${weaponColor(id)}">
      ${dollHtml(id, looks[id], { cls: 'mini', portrait: true })}<span><b>${WEAPONS[id].name}</b><small>Lv.${model.mastery.info(id).level}</small></span></button>`).join('')}</div>`;
}

/** 심연 장비와 원정 장비를 같은 격자 칸으로 */
function cellOf(model, who, slot, item, data, extra = {}) {
  if (isAbyss(who)) return abyssCell(item, data, extra);
  const el = itemElement(item);
  return gridCell({
    data, picture: itemPicture(recipeOf(item)), label: `${GEAR_RARITIES[item.rarity].name} ${itemName(item)}`, tier: rarityColor(item.rarity), element: el ? elementIcon(el) : '',
    plus: item.level, sockets: item.sockets?.map((r) => (r ? tierColorOf(r.tier) : null)), locked: item.locked, ...extra,
  });
}

/** 위: 페이퍼돌 + 양옆 장비 칸 + 핵심 스탯 한 줄. 원정 병종은 칸이 셋이라 남는 자리에 숙련도를 놓아 좌우를 맞춘다 */
export function dollPane(model, who, slot) {
  const hero = who === HERO;
  const look = forgeLoadout(model.forge, model.abyss)[who];
  const { rows, stats } = statRows(model, who);
  const cell = (s) => {
    if (!s) return masteryCell(model, who);
    const item = wornItem(model, who, s);
    const data = { action: 'party-slot', id: s };
    const on = s === slot;
    return `<div class="doll-slot${on ? ' on' : ''}">${item ? cellOf(model, who, s, item, data, { on }) : gridEmpty(data, `${slotName(s)}: 비어 있음`, slotIcon(s))}<small>${slotName(s)}</small></div>`;
  };
  const [weapon, charm, armor, enchant] = ['weapon', 'charm', 'armor', 'enchant'].map((s) => (slotsOf(who).includes(s) ? s : null));
  const lv = hero ? model.abyss.level : model.mastery.info(who).level;
  return `<section class="card pane detail doll-pane" style="--weapon:${hero ? '#c79bff' : weaponColor(who)}">
    <div class="doll-stage"><p class="doll-name"><b>${wearerName(who, model)}</b><small>Lv.${lv}</small>${elementIcon(stats.element)}</p>
      <div class="doll-slots">${cell(weapon)}${cell(armor)}</div>${dollHtml(hero ? model.abyss.currentClass : who, look, { hero, cls: 'big' })}<div class="doll-slots">${cell(charm)}${cell(enchant)}</div>${hero ? '' : whoButton(who, -1) + whoButton(who, 1)}</div>
    <ul class="doll-stats">${rows.slice(0, 4).map(([name, v, d, unit], i) => `<li title="${name}" ${statAttrs(name)}>${statIcon(name)}<b data-live="${who}-${i}">${num(v, d)}${unit}</b></li>`).join('')}</ul></section>`;
}

/** 7E-3 페이퍼돌 양옆의 ◀ ▶: 원정 네 병종을 차례로 넘긴다 */
const whoStep = (who, dir) => UNITS[(UNITS.indexOf(who) + dir + UNITS.length) % UNITS.length];
const whoButton = (who, dir) => {
  const to = whoStep(who, dir);
  return `<button type="button" class="doll-nav ${dir < 0 ? 'prev' : 'next'}" data-action="party-who" data-id="${to}" aria-label="${dir < 0 ? '이전' : '다음'} 병종: ${WEAPONS[to].name}" title="${WEAPONS[to].name}">${dir < 0 ? '◀' : '▶'}</button>`;
};

function masteryCell(model, who) {
  const info = model.mastery.info(who);
  const text = `숙련 Lv.${info.level}/${info.maxLevel} · ${MASTERY[who].unit} ${Math.floor(info.count).toLocaleString()}${info.next ? ` / ${info.next.toLocaleString()}` : ''}`;
  return `<div class="doll-slot mastery"><button type="button" class="bag-cell" data-action="res-info" data-text="${text}" title="${text}" aria-label="${text}"><small>Lv</small><b>${info.level}</b><span class="bar"><i style="width:${Math.floor(info.ratio * 100)}%"></i></span></button><small>숙련</small></div>`;
}

/** 6S 가방의 종류 탭: 그림 · 이름 · 개수. 지금 장비보다 좋은 것이 있으면 초록 ▲와 개수 */
function bagTabs(model, who, slot) {
  return `<div class="bag-tabs" role="group" aria-label="장비 종류">${slotsOf(who).map((s) => {
    const up = betterGear(model, who, s).size;
    return `<button type="button" data-action="party-tab" data-id="${s}" class="${s === slot ? 'on' : ''}" aria-pressed="${s === slot}">${slotIcon(s)}<b>${slotName(s)}</b><small>${slotItems(model, who, s).length}</small>${up ? `<em title="지금 장비보다 좋은 것 ${up}개">▲${up}</em>` : ''}</button>`;
  }).join('')}</div>`;
}

/** 아래: 종류 탭 + 얇은 도구 줄 + 고른 칸의 장비 격자. 격자만 스크롤된다 */
export function bagPane(model, who, slot, items) {
  const abyss = isAbyss(who);
  const merges = abyss ? gemMergePlan(model.abyss).merges : planBulkMerge(model.forge.runes).merges;
  const weak = (abyss ? weakAbyssGear(model.abyss) : weakGear(model)).length;
  const better = betterGear(model, who, slot);
  const cells = items.map((it) => cellOf(model, who, slot, it, { action: 'party-pick', key: keyOf(who, slot, it) }, { up: better.has(it) }));
  return `<section class="card pane list bag-pane">${bagTabs(model, who, slot)}<div class="tool-bar">${abyss ? `<b class="tool-now" title="심연 전용 장비 가방">${bagCount(model.abyss.equipment)}/${ABYSS_EQUIP_RULES.bagMax}</b>` : ''}
      ${sortButton(gearSortOf(model))}${autoButton('auto-equip')}
      <button type="button" class="bulk-btn" data-action="${abyss ? 'bulk-abyss' : 'bulk-open'}" ${weak ? '' : 'disabled'} title="약한 장비 분해: 지금 장비보다 약한 것만 분해합니다" aria-label="약한 장비 분해 ${weak}개"><span class="long">약한 장비 </span>분해${weak ? ` <b>${weak}</b>` : ''}</button>
      ${mergeButton(abyss ? 'gems' : 'runes', merges)}${helpButton(who === HERO ? 'equip' : 'party')}</div>
    <div class="scroll bag-scroll" data-scroll="party-${who}-${slot}">${itemGrid(cells, abyss ? '보관 중인 장비가 없습니다. 심연 상자·상인·보스에게서 얻습니다' : slot === 'armor' ? '보관 중인 방어구가 없습니다. 준보스·보스·토벌전에서 나옵니다' : '보관 중인 장비가 없습니다. 유물 블록·정예·보스에게서 나옵니다')}</div></section>`;
}

/** [일괄 합성 (N)]: 룬 또는 젬 */
export const mergeButton = (what, n, label = '일괄 합성') => `<button type="button" class="pos" data-action="bulk-merge" data-what="${what}" ${n ? '' : 'disabled'} title="일괄 합성: 같은 종류·같은 등급 ${GROWTH.mergeCount}개씩 모두 합칩니다" aria-label="일괄 합성">${label === '일괄 합성' ? '<span class="long">일괄 </span>합성' : label}${n ? ` (${n})` : ''}</button>`;

// ── 팝업 ─────────────────────────────────────────────

const MAIN_MODS = ['모든 피해', '블록 피해', '몬스터 피해', '최대 체력'];

/** 장비 하나의 팝업: 지금 장비와 비교한 수치와 단추 4개 */
export function gearModal(model, who, slot, item) {
  if (isAbyss(who)) return abyssItemModal(model.abyss, item);
  const worn = wornItem(model, who, slot) === item;
  const at = equippedAt(model.forge, item.id);
  const el = itemElement(item);
  const lines = modLines(itemBaseMods(item));
  const main = lines.find(([n]) => MAIN_MODS.includes(n)) ?? lines[0]; // 주 스탯: 피해나 체력이 있으면 그것
  const rest = lines.filter((l) => l !== main);
  const rw = item.sockets && findForgeRuneword(item.sockets);
  const from = statRows(model, who);
  return itemModalHtml({
    rank: `${GEAR_RARITIES[item.rarity].name}${item.level ? ` +${item.level}` : ''}`, name: recipeOf(item).name, tier: rarityColor(item.rarity),
    left: item.sockets ? socketButtons(item) : `<span class="im-tag">${slotName(slot)}</span>`, art: itemPicture(recipeOf(item)), badge: item.level ? `+${item.level}` : '',
    right: `${el ? `<span class="im-tag" title="${ELEMENTS[el].name}">${elementIcon(el)}</span>` : ''}${at ? `<span class="im-tag">${wearerName(at.classId, model)}</span>` : ''}<button type="button" class="im-tag lock-btn${item.locked ? ' on' : ''}" data-action="forge-lock" data-item="${item.id}" title="잠근 장비는 분해되지 않습니다" aria-label="${item.locked ? '잠금 풀기' : '잠금'}" aria-pressed="${!!item.locked}">${iconHtml('ui_lock', item.locked ? '🔒' : '🔓')}</button>`,
    main, chips: worn ? statChips(from) : statChips(from, statRows(model, who, slot, item)),
    effects: [mythicEffectLine(item.recipe), rest.map(([n, v]) => `${n} <b>${v}</b>`).join(' · '), rw ? `<b class="gold">★ ${rw.name}</b> ${modsText(forgeRunewordMods(rw, item.sockets))}` : ''],
    more: el ? `${ELEMENTS[el].name}: ${ELEMENTS[el].desc}` : '', cost: enhanceCostHtml(model, item), buttons: forgeButtons(model, item, slot, worn),
  });
}

/** 강화 비용: 성공률과 재료를 작은 칩으로 */
function enhanceCostHtml({ materials }, item) {
  if (item.level >= ENHANCE.maxLevel) return '<span class="have">최대 강화</span>';
  return `<span class="odds" title="대성공 ${pct(greatChance(item))}">+${item.level + 1} · ${pct(enhanceChance(item))}</span>${Object.entries(enhanceCost(item)).map(([id, n]) => `<span class="${(materials[id] ?? 0) >= n ? 'have' : 'lack'}" title="${MATERIALS[id].name}">${materialIcon(id)}${materials[id] ?? 0}/${n}</span>`).join('')}`;
}

function forgeButtons({ materials }, item, slot, worn) {
  const data = { item: item.id };
  const maxed = item.level >= ENHANCE.maxLevel;
  const poor = !maxed && !canAfford(materials, enhanceCost(item));
  const free = item.sockets?.findIndex((r) => !r) ?? -1;
  return (worn ? modalButton('party-off', '해제', { cls: 'danger-btn', data: { slot } }) : modalButton('party-on', '장착', { cls: 'pos', data }))
    + modalButton('enhance', '강화', { cls: 'primary', data, off: maxed || poor, title: poor ? '강화 재료가 모자랍니다' : '' })
    + (item.sockets ? modalButton('rune-open', '소켓 룬', { cls: 'aux', data: { ...data, index: Math.max(0, free) } }) : '')
    + modalButton('dismantle', '분해', { cls: 'danger-btn', data, off: item.locked, title: item.locked ? '잠금을 풀어야 합니다' : '' });
}

/** 룬 한 묶음의 팝업: 효과, 사용 경험치, 3합성 미리보기 */
export function runeModal(stack, runes) {
  const r = stack.best;
  const max = stack.tier >= GROWTH.maxTier;
  const heir = pickMergeSet(runes, stack.id, stack.tier)[0] ?? r;
  return itemModalHtml({
    rank: `T${stack.tier} Lv.${r.level}`, name: RUNES[stack.id].name, tier: tierColorOf(stack.tier), art: gemPic(stack.id), badge: `×${stack.count}`,
    left: `<span class="im-tag">${RUNES[stack.id].tag}</span>`, main: ['효과', formatRuneEffect(r)], effects: [useExpBar(r, RUNE_GROWTH.expBase),
      max ? '<b class="gold">최고 등급</b>' : `<span class="im-next">${gemSlot(stack.id, { tier: stack.tier })}×${GROWTH.mergeCount} <b>▶</b> ${gemSlot(stack.id, { tier: stack.tier + 1, level: heir.level })}<span class="up">${formatRuneEffect({ ...heir, tier: stack.tier + 1 })}</span></span>`],
    buttons: max ? '' : modalButton('rune-merge', `${GROWTH.mergeCount}개 합성`, { cls: 'pos', data: { rune: stack.key }, off: !stack.canMerge, sub: `${stack.count}/${GROWTH.mergeCount}` }),
  });
}

/** 룬 선택 팝업: 소켓 줄 · 꽂힌 룬과 추출 · 보유 룬(하나하나) · 3합성 */
export function runePopup(model, item, index) {
  const { forge, materials } = model;
  const now = item.sockets[index];
  const extract = canAfford(materials, RUNE_EXTRACT_COST);
  const stones = materials.runeExtractor ?? 0;
  const filled = item.sockets.filter(Boolean).length;
  const ready = mergeableRunes(forge);
  const order = Object.keys(RUNES);
  const runes = [...forge.runes].sort((a, b) => b.tier - a.tier || b.level - a.level || order.indexOf(a.id) - order.indexOf(b.id) || b.exp - a.exp);
  const tiles = runes.map((r) => {
    // 이 룬을 박으면 완성되는 룬워드는 이미 발견한 것만 알려 준다
    const rw = findForgeRuneword(item.sockets.map((x, i) => (i === index ? r : x)));
    const known = rw && forge.runewords[rw.id] && rw !== findForgeRuneword(item.sockets);
    return `<button type="button" class="rune-tile" data-action="rune-put" data-item="${item.id}" data-index="${index}" data-rune="${r.uid}" style="--gem:${tierColorOf(r.tier)}" ${now && !extract ? 'disabled title="교체에는 룬 추출석 1개가 필요합니다"' : ''}>${gemSlot(r.id, { tier: r.tier, level: r.level })}<span><b>${RUNES[r.id].name}</b><small>${formatRuneEffect(r)}</small>${known ? `<small class="gold">★ ${rw.name}</small>` : ''}</span></button>`;
  }).join('');
  const merge = ready.map((s) => `<button type="button" class="pos" data-action="rune-merge" data-rune="${s.id}:${s.tier}" style="--gem:${tierColorOf(s.tier)}">${gemPic(s.id)}<span>${RUNES[s.id].name}</span><b>T${s.tier} ▶ T${s.tier + 1}</b></button>`).join('');
  return `<section class="card pane detail rune-pop"><div class="rune-pop-head"><span class="act-pic">${itemPicture(recipeOf(item))}</span><b>${itemName(item)}</b>${socketButtons(item, index)}</div>
    ${now ? `<div class="rune-now" style="--gem:${tierColorOf(now.tier)}">${gemSlot(now.id, { tier: now.tier, level: now.level })}<div>${runeTitle(now)}<small>${formatRuneEffect(now)}</small>${useExpBar(now, RUNE_GROWTH.expBase)}</div>
      <button type="button" class="primary" data-action="extract" data-item="${item.id}" data-index="${index}" ${extract ? '' : 'disabled title="룬 추출석이 없습니다"'}>추출</button></div>
      <p class="muted small">추출·교체: 룬 추출석 1개 (보유 ${materials.runeExtractor ?? 0})</p>` : ''}
    ${filled ? `<button type="button" class="aux rune-clear" data-action="extract-all" data-item="${item.id}" ${extract ? '' : 'disabled'} title="${extract ? '박힌 룬을 가방으로 돌려받습니다' : '룬 추출석이 없습니다'}">모두 빼기 · 추출석 ${Math.min(filled, stones) || filled}개${stones && stones < filled ? ` (${filled}개 중 ${stones}개만)` : ''}</button>` : ''}
    ${merge ? `<div class="rune-merges">${mergeButton('runes', planBulkMerge(forge.runes).merges)}${merge}</div>` : ''}
    <div class="scroll" data-scroll="rune-pop"><div class="rune-tiles">${tiles || '<p class="muted">가방에 룬이 없습니다</p>'}</div></div></section>`;
}
