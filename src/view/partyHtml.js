// 6L [부대 · 장비] 화면: 캐릭터 5명 전환 줄 · 페이퍼돌 · 칸마다 낄 수 있는 장비 격자 · 액션 카드 · 룬 장착 팝업의 HTML 조각.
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
import { ABYSS_EQUIP_SLOTS, ABYSS_EQUIP_RULES } from '../data/abyssEquipment.js';
import { calcUnitStats } from '../core/statCalculator.js';
import { heroStats, withArmor, rerollCost } from '../core/abyss/abyssProfile.js';
import { equipmentName, dismantleValue, bagCount } from '../core/abyss/abyssEquipment.js';
import { abyssEquipElement } from '../core/elementEffects.js';
import {
  HERO, recipeOf, findItem, equippedAt, canEquip, buildEquipment, heroArmor, itemMods, itemElement, canAfford, enhanceCost, enhanceChance, greatChance,
  bulkTargets, mergeableRunes, formatRuneEffect, findForgeRuneword, forgeRunewordMods,
} from '../core/forgeLogic.js';
import { elementBadge, elementIcon } from './elementBadge.js';
import { abyssGearPicture } from './gearArt.js';
import { gemPic, gemSlot, tierColorOf } from './runeArt.js';
import { equipmentStatsText } from './abyssBoardHtml.js';
import { forgeLoadout } from './weaponSpriteMapper.js';
import { dollHtml } from './paperDoll.js';
import {
  pct, modsText, itemName, itemPicture, rarityName, rarityColor, weaponColor, runeTitle, useExpBar,
} from './forgeHtml.js';

export const UNITS = Object.keys(WEAPONS);
export const PARTY = [...UNITS, HERO];
const UNIT_SLOTS = Object.keys(GEAR_SLOTS).filter((s) => GEAR_SLOTS[s].open);
const HERO_SLOTS = ['weapon', 'charm', 'enchant', 'armor'];
const slotName = (slot) => GEAR_SLOTS[slot]?.name ?? ABYSS_EQUIP_SLOTS[slot].name;

/** 입는 사람 이름 */
export const wearerName = (id, model) => (id === HERO ? ABYSS_CLASSES[model.abyss.currentClass].name : WEAPONS[id].name);
export const slotsOf = (who) => (who === HERO ? HERO_SLOTS : UNIT_SLOTS);
/** 심연 영웅의 무기·부적·인챈트는 심연 가방, 나머지는 모두 대장간 가방에 있다 */
export const isAbyssSlot = (who, slot) => who === HERO && slot !== 'armor';

const num = (v, d = 1) => (Number.isInteger(v) ? v.toLocaleString() : v.toFixed(d));

// ── 스탯 ─────────────────────────────────────────────

/** 비교 줄 [이름, 값, 소수 자리, 단위, 낮을수록 좋은지]. 앞의 4줄이 페이퍼돌 요약에 나온다 */
function unitRows(model, who, equipped) {
  const { forge, mastery } = model;
  const s = calcUnitStats({
    weapon: WEAPONS[who], masteryLevel: mastery.info(who).level, equipment: buildEquipment({ ...forge, equipped: { ...forge.equipped, [who]: equipped } }),
  });
  return {
    stats: s,
    rows: [
      ['체력', s.maxHp, 1, ''], ['블록 피해', s.blockDamage, 1, ''], ['몬스터 피해', s.monsterDamage, 1, ''], ['피해 감소', (1 - s.damageTakenMul) * 100, 0, '%'],
      ['공격 간격', s.attackIntervalSec, 2, '초', true], ['이동 속도', s.speed, 2, ''], ['보스 피해', s.bossDamageMul * 100, 0, '%'], ...harmRows(s.harmMul),
    ],
  };
}

const harmRows = (harm = {}) => [['화염 저항', 'fire'], ['빙결 저항', 'ice'], ['폭발 저항', 'blast']].map(([name, key]) => [name, (1 - (harm[key] ?? 1)) * 100, 0, '%']);

function heroRows(profile) {
  const s = heroStats(profile);
  return {
    stats: { element: s.weaponElement },
    rows: [
      ['공격력', s.atk, 1, ''], ['채굴력', s.mining, 1, ''], ['체력', s.maxHp, 0, ''], ['피해 감소', s.damageReduction * 100, 0, '%'],
      ['공격 간격', s.attackIntervalMs / 1000, 2, '초', true], ['이동 속도', s.moveSpeed, 2, ''], ['스킬 피해', s.skillDamageMul * 100, 0, '%'], ['보스 피해', s.bossDamageMul * 100, 0, '%'],
      ['시야', s.vision, 1, '칸'], ['경험치', s.expGainMul * 100, 0, '%'], ['정수', s.essenceGainMul * 100, 0, '%'], ...harmRows(s.harmMul),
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
  if (slot === 'armor') {
    const forge = { ...model.forge, equipped: { ...model.forge.equipped, [HERO]: { armor: item?.id ?? null } } };
    return heroRows(withArmor(model.abyss, heroArmor(forge)));
  }
  return heroRows({ ...model.abyss, equipment: { ...model.abyss.equipment, [slot]: item?.uid ?? null } });
}

/** 달라지는 수치만 ▲▼로 */
export function compareHtml(from, to) {
  const out = from.rows.map(([name, a, d, unit, low], i) => {
    const b = to.rows[i][1];
    if (Math.abs(a - b) < 0.5 * 10 ** -d) return '';
    const good = (b > a) !== !!low;
    return `<li class="${good ? 'up' : 'down'}"><small>${name}</small><b>${good ? '▲' : '▼'} ${num(b, d)}${unit}</b><small>${b > a ? '+' : '-'}${num(Math.abs(b - a), d)}</small></li>`;
  }).join('');
  return `<ul class="cmp-list">${out || '<li class="muted">달라지는 수치가 없습니다</li>'}</ul>`;
}

// ── 장비 하나를 한 모양으로 ─────────────────────────────

/** 원정 장비와 심연 장비를 같은 카드로 그리기 위한 요약 */
function face(model, who, slot, item) {
  if (isAbyssSlot(who, slot)) {
    return {
      key: item.uid, name: equipmentName(item), rarity: item.tier, level: 0, sockets: null, locked: item.locked,
      element: slot === 'weapon' ? abyssEquipElement(item.base) : null, picture: abyssGearPicture(item.base), text: `${item.depth}m · ${equipmentStatsText(item)}`, note: '',
    };
  }
  const at = equippedAt(model.forge, item.id);
  return {
    key: item.id, name: recipeOf(item).name, rarity: item.rarity, level: item.level, sockets: item.sockets ?? null, locked: false,
    element: itemElement(item), picture: itemPicture(recipeOf(item)), text: modsText(itemMods(item)), note: at && at.classId !== who ? wearerName(at.classId, model) : '',
  };
}

/** 지금 그 칸에 낀 장비 */
export function wornItem(model, who, slot) {
  if (isAbyssSlot(who, slot)) return model.abyss.equipment.inventory.find((it) => it.uid === model.abyss.equipment[slot]) ?? null;
  return findItem(model.forge, model.forge.equipped[who][slot]);
}

/** 그 칸에 낄 수 있는 보유 장비 (낀 것 먼저, 희귀도·강화 순) */
export function slotItems(model, who, slot) {
  const worn = wornItem(model, who, slot);
  if (isAbyssSlot(who, slot)) {
    return model.abyss.equipment.inventory.filter((it) => it.slot === slot).sort((a, b) => (b === worn) - (a === worn) || b.tier - a.tier || b.depth - a.depth || b.uid - a.uid);
  }
  return model.forge.items.filter((it) => canEquip(it, who, slot))
    .sort((a, b) => (b === worn) - (a === worn) || b.rarity - a.rarity || b.level - a.level || b.id - a.id);
}
export const keyOf = (who, slot, item) => (isAbyssSlot(who, slot) ? item.uid : item.id);

const plus = (level) => (level ? `<em class="plus">+${level}</em>` : '');

/** 룬 소켓 칸들. 누르면 바로 그 칸의 룬 선택 팝업이 열린다 */
export const socketButtons = (item, current = -1) => `<span class="rune-sockets">${item.sockets.map((r, i) => `<button type="button" class="rune-socket${r ? ' filled' : ''}${i === current ? ' on' : ''}" data-action="rune-open" data-item="${item.id}" data-index="${i}" ${r ? `style="--gem:${tierColorOf(r.tier)}"` : ''} title="${r ? `${RUNES[r.id].name} T${r.tier} Lv.${r.level}: ${formatRuneEffect(r)}` : '빈 소켓: 눌러서 룬 장착'}" aria-label="${i + 1}번 소켓 ${r ? RUNES[r.id].name : '비어 있음'}">${r ? `${gemPic(r.id)}<small>T${r.tier}</small>` : '+'}</button>`).join('')}</span>`;

// ── 화면 조각 ─────────────────────────────────────────

/** 위쪽 캐릭터 전환 줄 (원정 4종 + 심연 영웅) */
export function stripHtml(model, who) {
  const looks = forgeLoadout(model.forge, model.abyss);
  return `<div class="party-strip" role="group" aria-label="캐릭터 고르기">${PARTY.map((id) => {
    const hero = id === HERO;
    const lv = hero ? model.abyss.level : model.mastery.info(id).level;
    return `<button type="button" data-action="party-who" data-id="${id}" class="${id === who ? 'on' : ''}${hero ? ' hero' : ''}" aria-pressed="${id === who}" style="--weapon:${hero ? '#c79bff' : weaponColor(id)}">
      ${dollHtml(hero ? model.abyss.currentClass : id, looks[id], { hero, cls: 'mini', moving: false })}<span><b>${wearerName(id, model)}</b><small>${hero ? '심연 ' : ''}Lv.${lv}</small></span></button>`;
  }).join('')}</div>`;
}

/** 왼쪽: 큰 프리뷰 + 장비 칸 + 핵심 스탯 4줄 */
export function dollPane(model, who, slot) {
  const hero = who === HERO;
  const look = forgeLoadout(model.forge, model.abyss)[who];
  const { rows, stats } = statRows(model, who);
  const cell = (s) => {
    const item = wornItem(model, who, s);
    const f = item && face(model, who, s, item);
    return `<div class="doll-slot${s === slot ? ' on' : ''}${f ? '' : ' empty'}" style="${f ? `--tier:${rarityColor(f.rarity)}` : ''}">
      <button type="button" data-action="party-slot" data-id="${s}" aria-pressed="${s === slot}" aria-label="${slotName(s)} ${f ? f.name : '비어 있음'}" title="${f ? f.name : `${slotName(s)}: 비어 있음`}">${f ? `${f.picture}${plus(f.level)}` : '<i class="slot-plus">+</i>'}</button>
      <small>${slotName(s)}</small>${f?.sockets ? socketButtons(item) : ''}</div>`;
  };
  const slots = slotsOf(who);
  const left = slots.filter((s) => s === 'weapon' || s === 'enchant');
  const right = slots.filter((s) => !left.includes(s));
  const info = hero ? null : model.mastery.info(who);
  const sub = hero ? `심연 영웅 · Lv.${model.abyss.level}` : `숙련 Lv.${info.level}/${info.maxLevel}`;
  const bar = hero ? '' : `<span class="bar" title="${MASTERY[who].unit} ${Math.floor(info.count).toLocaleString()}${info.next ? ` / ${info.next.toLocaleString()}` : ''}"><i style="width:${Math.floor(info.ratio * 100)}%"></i></span>`;
  return `<section class="card pane detail doll-pane" style="--weapon:${hero ? '#c79bff' : weaponColor(who)}">
    <h2><b>${wearerName(who, model)}</b>${elementBadge(stats.element)}<span>${sub}</span></h2>${bar}
    <div class="doll-stage"><div class="doll-slots">${left.map(cell).join('')}</div>${dollHtml(hero ? model.abyss.currentClass : who, look, { hero, cls: 'big' })}<div class="doll-slots">${right.map(cell).join('')}</div></div>
    <ul class="doll-stats">${rows.slice(0, 4).map(([name, v, d, unit], i) => `<li><small>${name}</small><b data-live="${who}-${i}">${num(v, d)}${unit}</b></li>`).join('')}</ul></section>`;
}

/** 오른쪽 위: 고른 칸에 낄 수 있는 장비 격자 + 일괄 분해·룬 3합성 */
export function bagPane(model, who, slot, items, pick) {
  const abyss = isAbyssSlot(who, slot);
  const worn = wornItem(model, who, slot);
  const cells = items.map((it) => {
    const f = face(model, who, slot, it);
    return `<button type="button" class="bag-cell${it === pick ? ' on' : ''}${it === worn ? ' worn' : ''}" data-action="party-pick" data-key="${f.key}" aria-pressed="${it === pick}" style="--tier:${rarityColor(f.rarity)}" title="${f.name}${f.level ? ` +${f.level}` : ''}" aria-label="${abyss ? '' : `${GEAR_RARITIES[f.rarity].name} `}${f.name}${f.level ? ` +${f.level}` : ''}${it === worn ? ' 장착 중' : ''}">
      ${f.picture}${f.element ? elementIcon(f.element) : ''}${plus(f.level)}${f.sockets ? `<span class="dots">${f.sockets.map((r) => (r ? gemPic(r.id) : '<i></i>')).join('')}</span>` : ''}${it === worn ? '<em class="worn-tag">장착</em>' : f.note ? `<em class="worn-tag other">${f.note}</em>` : ''}${f.locked ? '<em class="lock-tag">🔒</em>' : ''}</button>`;
  }).join('');
  const { forge } = model;
  const ready = mergeableRunes(forge).length;
  const bulk = [1, 2].map((r) => `<button type="button" data-action="bulk" data-rarity="${r}" ${bulkTargets(forge, r).length ? '' : 'disabled'}>${GEAR_RARITIES[r].name}${r > 1 ? '↓' : ''} 분해 ${bulkTargets(forge, r).length}</button>`).join('');
  const empty = abyss ? '심연의 상자·상인·보스에게서 얻습니다' : slot === 'armor' ? '원정 준보스·보스·토벌전과 심연 상자에서 낮은 확률로 나옵니다' : '원정에서 유물 블록·정예·보스를 부수거나 클리어하면 나옵니다';
  return `<section class="card pane list bag-pane"><h2><b>${slotName(slot)} ${items.length}</b><span>${abyss ? `심연 가방 ${bagCount(model.abyss.equipment)}/${ABYSS_EQUIP_RULES.bagMax}` : wearerName(who, model)}</span></h2>
    <div class="scroll" data-scroll="party-${who}-${slot}"><div class="bag-grid">${cells || `<p class="muted">낄 수 있는 장비가 없습니다. ${empty}</p>`}</div></div>
    <div class="pane-foot quick-row">${abyss ? '<button type="button" data-action="party-board">6소켓 스킬 보드</button>' : bulk}<button type="button" class="aux" data-action="party-view" data-view="runes">룬 3합성${ready ? ` <em class="ready-dot">${ready}</em>` : ''}</button></div></section>`;
}

/** 오른쪽 아래 고정: 고른 장비 비교와 버튼 4개 */
export function actionCard(model, who, slot, item) {
  if (!item) return `<section class="card pane detail act-card empty"><p class="muted">장비를 누르면 지금 장비와 비교합니다</p></section>`;
  const f = face(model, who, slot, item);
  const abyss = isAbyssSlot(who, slot);
  const worn = wornItem(model, who, slot) === item;
  const from = statRows(model, who);
  const body = worn
    ? `<p class="cmp-note muted">지금 장착 중 · 빼면</p>${compareHtml(from, statRows(model, who, slot, null))}`
    : compareHtml(from, statRows(model, who, slot, item));
  const buttons = abyss ? abyssButtons(model, item, slot, worn) : forgeButtons(model, item, slot, worn);
  const cost = abyss ? '' : enhanceLine(model, item);
  const rw = item.sockets && findForgeRuneword(item.sockets);
  return `<section class="card pane detail act-card" style="--tier:${rarityColor(f.rarity)}">
    <h2><span class="act-pic">${f.picture}</span><b>${abyss ? '' : rarityName(f.rarity)} ${f.element ? elementIcon(f.element) : ''}<span class="nm" style="color:${rarityColor(f.rarity)}">${f.name}</span>${plus(f.level)}</b>
      ${f.sockets ? socketButtons(item) : abyss ? `<button type="button" class="lock-btn${f.locked ? ' on' : ''}" data-action="abyss-lock" data-uid="${item.uid}" title="잠근 장비는 분해되지 않습니다" aria-pressed="${!!f.locked}">${f.locked ? '🔒' : '🔓'}</button>` : ''}</h2>
    <div class="scroll" data-scroll="act-${f.key}">${body}<p class="act-text">${f.element ? `<b style="color:${ELEMENTS[f.element].color}">${ELEMENTS[f.element].name}</b> · ` : ''}${f.text}</p>
      ${rw ? `<p class="rw-on">★ <b>${rw.name}</b> <small>${modsText(forgeRunewordMods(rw, item.sockets))}</small></p>` : ''}</div>
    ${cost}<div class="act-row">${buttons}</div></section>`;
}

const actBtn = (action, label, { cls = '', off = false, title = '', data = '', sub = '' } = {}) => `<button type="button" class="${cls}" data-action="${action}" ${data} ${off ? 'disabled' : ''} ${title ? `title="${title}"` : ''}>${label}${sub ? `<small>${sub}</small>` : ''}</button>`;

function enhanceLine({ materials }, item) {
  if (item.level >= ENHANCE.maxLevel) return '<p class="act-cost gold">최대 강화</p>';
  const cost = Object.entries(enhanceCost(item)).map(([id, n]) => `<span class="${(materials[id] ?? 0) >= n ? 'have' : 'lack'}">${MATERIALS[id].name} ${materials[id] ?? 0}/${n}</span>`).join(' ');
  return `<p class="act-cost cost">+${item.level + 1} 성공 <b>${pct(enhanceChance(item))}</b><span class="great"> · 대성공 ${pct(greatChance(item))}</span> · ${cost}</p>`;
}

function forgeButtons({ materials }, item, slot, worn) {
  const data = `data-item="${item.id}"`;
  const maxed = item.level >= ENHANCE.maxLevel;
  const poor = !maxed && !canAfford(materials, enhanceCost(item));
  const free = item.sockets?.findIndex((r) => !r) ?? -1;
  return (worn ? actBtn('party-off', '해제', { data: `data-slot="${slot}"` }) : actBtn('party-on', '장착', { cls: 'primary', data }))
    + actBtn('enhance', '강화', { cls: worn ? 'primary' : '', data, off: maxed || poor, title: poor ? '강화 재료가 모자랍니다' : '' })
    + actBtn('rune-open', '소켓 룬', { cls: 'aux', data: `${data} data-index="${Math.max(0, free)}"`, off: !item.sockets, title: item.sockets ? '' : '룬 소켓은 무기에만 있습니다' })
    + actBtn('dismantle', '분해', { cls: 'danger-btn', data });
}

/** 심연 장비는 강화 대신 접사 재굴림, 룬 대신 6소켓 스킬 보드 */
function abyssButtons({ abyss }, item, slot, worn) {
  const data = `data-uid="${item.uid}"`;
  const cost = rerollCost(item);
  const affixes = Object.keys(item.affixes).length > 0;
  return (worn ? actBtn('abyss-unequip', '해제', { data: `data-slot="${slot}"` }) : actBtn('abyss-equip', '장착', { cls: 'primary', data }))
    + actBtn('abyss-reroll', '재굴림', { data, sub: affixes ? `◆${cost}` : '', off: !affixes || abyss.essence < cost, title: affixes ? '특수 접사의 종류와 값을 다시 굴립니다' : '특수 접사가 있는 장비만 할 수 있습니다' })
    + actBtn('party-board', '스킬 소켓', { cls: 'aux' })
    + actBtn('abyss-dismantle', '분해', { cls: 'danger-btn', data, sub: `◆${dismantleValue(item)}`, off: item.locked || worn, title: item.locked ? '잠금을 풀어야 분해할 수 있습니다' : worn ? '해제한 뒤 분해할 수 있습니다' : '' });
}

/** 룬 선택 팝업: 소켓 줄 · 꽂힌 룬과 추출 · 보유 룬(하나하나) · 3합성 */
export function runePopup(model, item, index) {
  const { forge, materials } = model;
  const now = item.sockets[index];
  const extract = canAfford(materials, RUNE_EXTRACT_COST);
  const ready = mergeableRunes(forge);
  const order = Object.keys(RUNES);
  const runes = [...forge.runes].sort((a, b) => b.tier - a.tier || b.level - a.level || order.indexOf(a.id) - order.indexOf(b.id) || b.exp - a.exp);
  const tiles = runes.map((r) => {
    // 이 룬을 박으면 완성되는 룬워드는 이미 발견한 것만 알려 준다
    const rw = findForgeRuneword(item.sockets.map((x, i) => (i === index ? r : x)));
    const known = rw && forge.runewords[rw.id] && rw !== findForgeRuneword(item.sockets);
    return `<button type="button" class="rune-tile" data-action="rune-put" data-item="${item.id}" data-index="${index}" data-rune="${r.uid}" style="--gem:${tierColorOf(r.tier)}" ${now && !extract ? 'disabled title="교체에는 룬 추출석 1개가 필요합니다"' : ''}>${gemSlot(r.id, { tier: r.tier, level: r.level })}<span><b>${RUNES[r.id].name}</b><small>${formatRuneEffect(r)}</small>${known ? `<small class="gold">★ ${rw.name}</small>` : ''}</span></button>`;
  }).join('');
  const merge = ready.map((s) => `<button type="button" class="aux" data-action="rune-merge" data-rune="${s.id}:${s.tier}" style="--gem:${tierColorOf(s.tier)}">${gemPic(s.id)}${RUNES[s.id].name} T${s.tier} ×${GROWTH.mergeCount} ▶ T${s.tier + 1}</button>`).join('');
  return `<section class="card pane detail rune-pop"><div class="rune-pop-head"><span class="act-pic">${itemPicture(recipeOf(item))}</span><b>${itemName(item)}</b>${socketButtons(item, index)}</div>
    ${now ? `<div class="rune-now" style="--gem:${tierColorOf(now.tier)}">${gemSlot(now.id, { tier: now.tier, level: now.level })}<div>${runeTitle(now)}<small>${formatRuneEffect(now)}</small>${useExpBar(now, RUNE_GROWTH.expBase)}</div>
      <button type="button" class="primary" data-action="extract" data-item="${item.id}" data-index="${index}" ${extract ? '' : 'disabled title="룬 추출석이 없습니다"'}>추출</button></div>
      <p class="muted small">아래 룬을 누르면 <b>다른 룬으로 교체</b>합니다. 추출과 교체에는 룬 추출석 1개를 씁니다 (보유 ${materials.runeExtractor ?? 0}개)</p>`
    : `<p class="muted small">${index + 1}번 소켓이 비어 있습니다. 룬을 누르면 바로 장착됩니다</p>`}
    ${merge ? `<div class="rune-merges"><small>3합성</small>${merge}</div>` : ''}
    <div class="scroll" data-scroll="rune-pop"><div class="rune-tiles">${tiles || '<p class="muted">가방에 룬이 없습니다. 원정의 유물 블록·몬스터·보스·클리어에서 나옵니다</p>'}</div></div></section>`;
}

/** 원정 출격 화면의 장착 요약 한 줄 */
export function gearSummary(model) {
  const looks = forgeLoadout(model.forge, model.abyss);
  return UNITS.map((id) => {
    const text = UNIT_SLOTS.map((s) => [s, wornItem(model, id, s)]).map(([s, it]) => (it ? itemName(it) : `<i>${slotName(s)} 없음</i>`)).join(' · ');
    return `<li style="--weapon:${weaponColor(id)}">${dollHtml(id, looks[id], { cls: 'mini', moving: false })}<span><b>${WEAPONS[id].name}</b> ${text}</span></li>`;
  }).join('');
}
