// 6소켓 스킬 보드 HTML. 로비 심연 탭과 탐사 중 [정비] 창이 같이 쓴다 (MVP 5A)
import { emphasize, perkIconName, pictureIcon } from './dropArt.js';
import { ABYSS_GEMS } from '../data/abyssSkills.js';
import { elementBadge, elementIcon } from './elementBadge.js';
import { spriteIcon } from './assetLoader.js';
import { abyssEquipElement } from '../core/elementEffects.js';
import { ELEMENTS, ELEMENT_IDS } from '../data/elements.js';
import { flatDamageMul } from '../core/elementEffects.js';
import { abyssGearPicture } from './gearArt.js';
import {
  ABYSS_STATS, ABYSS_STAT_IDS, ABYSS_LEVEL, ABYSS_PERKS, ABYSS_PERK_LEVELS, ABYSS_MILESTONES,
} from '../data/abyssBalance.js';
import { heroStats, pendingPerks, chosenPerks, rerollCost, milestoneLevel } from '../core/abyss/abyssProfile.js';
import { ABYSS_EQUIP_SLOTS, ABYSS_EQUIP_SLOT_IDS, ABYSS_EQUIP_RULES, ABYSS_AFFIXES } from '../data/abyssEquipment.js';
import { equipmentName, dismantleValue, bagCount } from '../core/abyss/abyssEquipment.js';
import { RARITY_VIEW } from './theme.js';
import { ABYSS_PETS, ABYSS_ARTIFACTS, ABYSS_PET_RULES, ABYSS_SUMMON_CHARGES } from '../data/abyssPets.js';
import { ABYSS_MONSTERS } from '../data/abyssMonsters.js';
import { PET_IDS, petSlotCount, petPower, artifactScale } from '../core/abyss/abyssPets.js';

export const gemKindClass = (id) => {
  const g = ABYSS_GEMS[id];
  return g.kind === 'active' ? 'active' : g.rare ? 'rare' : 'support';
};

/** 특성 카드 테두리 색: 늦게 여는 특성일수록 귀한 색 */
const PERK_COLORS = ['#5fd16b', '#6fb8ff', '#8f8bff', '#c58bff', '#ffd23f'];

/** 6스탯 줄 (6H: 찍는 포인트 없이 레벨·장비·윤회 트리로 자란다) */
export function statsHtml(profile, { note = true } = {}) {
  const s = heroStats(profile);
  const value = {
    atk: s.atk.toFixed(1), mining: s.mining.toFixed(1), moveSpeed: `${s.moveSpeed.toFixed(2)}칸/초`,
    atkSpeed: `${(s.attackIntervalMs / 1000).toFixed(2)}초`, hp: s.maxHp, captureRate: `+${s.captureStat}%`,
  };
  const rows = ABYSS_STAT_IDS.map((id) => `<li><span>${ABYSS_STATS[id].name}</span><small>${s.gearPoints[id] ? `장비 +${s.gearPoints[id]}` : ''}</small><em data-live="stat-${id}">${value[id]}</em></li>`).join('');
  const G = ABYSS_LEVEL.growth;
  return `<ul class="stat-list">${rows}</ul>
    ${note ? `<p class="muted small">레벨마다 공격 +${G.atk} · 채굴 +${G.mining} · 체력 +${G.hp} 자동 성장. 포획 확률 = min(95%, 기본 확률 × (1 + 포획 스탯/100))</p>` : ''}`;
}

/** 6H 회차 특성: 고를 것이 있으면 세 장의 카드, 그 아래 이미 고른 것과 다음 레벨·해금 안내 */
export function perksHtml(profile, { action = 'abyss-perk' } = {}) {
  const pending = pendingPerks(profile);
  const chosen = chosenPerks(profile);
  const lv = pending[0];
  const next = ABYSS_PERK_LEVELS.find((l) => l > profile.level);
  const unlock = ABYSS_MILESTONES.find((m) => m.level > profile.bestLevel);
  const cards = lv ? `<div class="perk-pick"><p class="gold">Lv.${lv} 회차 특성을 고르세요${pending.length > 1 ? ` (${pending.length}개 남음)` : ''}</p>
    <div class="perk-cards">${ABYSS_PERKS[lv].map((p) => `<button type="button" class="perk-card" data-action="${action}" data-level="${lv}" data-id="${p.id}" style="--rar:${PERK_COLORS[Math.min(PERK_COLORS.length - 1, ABYSS_PERK_LEVELS.indexOf(lv))]}">${pictureIcon(perkIconName(p.id), 'transparent')}<b>${p.name}</b><small>${emphasize(p.desc)}</small></button>`).join('')}</div></div>` : '';
  const line = [
    next ? `다음 특성 Lv.${next}` : lv ? '' : '이번 회차 특성을 모두 골랐습니다',
    unlock ? `Lv.${unlock.level} 해금: ${unlock.text}` : '',
  ].filter(Boolean).join(' · ');
  return `<div class="perks">${cards}<h3>회차 특성 ${chosen.length}/${ABYSS_PERK_LEVELS.length} <small>Lv.10마다 하나 · 환생하면 초기화</small></h3>
    ${chosen.length ? `<ul class="perk-list">${chosen.map((p) => `<li title="${p.desc}"><small>Lv.${p.level}</small>${pictureIcon(perkIconName(p.id), 'transparent')}<b>${p.name}</b><span>${p.desc}</span></li>`).join('')}</ul>` : ''}
    ${line ? `<p class="muted small">${line}</p>` : ''}</div>`;
}

// ── 심연 장비 3칸과 가방 (MVP 5B). 로비 심연 탭과 탐사 중 창이 같이 쓴다 ──

const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const tierColor = (tier) => hex(RARITY_VIEW[tier - 1].color);
const STAT_SHORT = { atk: '공격', mining: '채굴', moveSpeed: '이동', atkSpeed: '공속', hp: '체력', captureRate: '포획' };
const affixText = (key, v) => {
  const a = ABYSS_AFFIXES[key];
  const n = key.endsWith('Mul') ? v - 1 : v;
  return a.fmt === 'cells' ? `${a.name} +${n.toFixed(1)}칸` : `${a.name} +${Math.round(n * 100)}%`;
};

/** 장비 한 줄 설명: 스탯 포인트와 접사 */
export function equipmentStatsText(item) {
  const stats = Object.entries(item.stats).map(([id, v]) => `${STAT_SHORT[id] ?? id} +${v}`);
  const affixes = Object.entries(item.affixes).map(([k, v]) => affixText(k, v));
  return [...stats, ...affixes].join(' · ');
}

/** 이 장비를 끼면 바뀌는 최종 수치 (지금 장착 → 바꾼 뒤) */
function deltaText(profile, item) {
  const now = heroStats(profile);
  const next = heroStats({ ...profile, equipment: { ...profile.equipment, [item.slot]: item.uid } });
  const rows = [
    ['공격', now.atk, next.atk, 1], ['채굴', now.mining, next.mining, 1], ['체력', now.maxHp, next.maxHp, 0],
    ['이동', now.moveSpeed, next.moveSpeed, 2], ['공속(초)', now.attackIntervalMs / 1000, next.attackIntervalMs / 1000, 2, '', true],
    ['시야', now.vision, next.vision, 1],
    ['스킬 피해', now.skillDamageMul * 100, next.skillDamageMul * 100, 0, '%'], ['보스 피해', now.bossDamageMul * 100, next.bossDamageMul * 100, 0, '%'],
    ['경험치', now.expGainMul * 100, next.expGainMul * 100, 0, '%'], ['정수', now.essenceGainMul * 100, next.essenceGainMul * 100, 0, '%'],
    ['피해 감소', now.damageReduction * 100, next.damageReduction * 100, 0, '%'],
  ];
  return rows.filter(([, a, b, d]) => Math.abs(a - b) >= (d ? 10 ** -d : 0.5))
    .map(([name, a, b, d, unit = '', lowerBetter = false]) => `<span class="${(b > a) !== lowerBetter ? 'up' : 'down'}">${name} ${a.toFixed(d)}${unit}→${b.toFixed(d)}${unit}</span>`)
    .join(' ') || '<span class="muted">변화 없음</span>';
}

/** [재굴림] 버튼: 거점에서만, 특수 접사가 있는 장비만 */
const rerollBtn = (profile, it, action) => (action === 'abyss' && Object.keys(it.affixes).length
  ? `<button type="button" class="aux" data-action="abyss-reroll" data-uid="${it.uid}" ${profile.essence < rerollCost(it) ? 'disabled' : ''} title="특수 접사의 종류와 값을 다시 굴립니다">재굴림 ◆${rerollCost(it)}</button>` : '');

/**
 * 장비 3칸과 가방
 * @param action 'abyss'(로비) 또는 'run'(탐사 중): data-action 접두어
 */
export function equipmentHtml(profile, { action = 'abyss' } = {}) {
  const eq = profile.equipment;
  const byUid = new Map(eq.inventory.map((it) => [it.uid, it]));
  // 6B: 속성 배지 (무기 칸만 효과가 있고, 부적·인챈트는 표시용)
  const pic = (item) => `<span class="item-pic" style="--tier:${tierColor(item.tier)}">${abyssGearPicture(item.base)}</span>`;
  const card = (item) => `<b style="color:${tierColor(item.tier)}">${equipmentName(item)}</b> ${elementBadge(abyssEquipElement(item.base))}<small>${item.depth}m · ${equipmentStatsText(item)}${item.slot === 'weapon' ? ` · ${ELEMENTS[abyssEquipElement(item.base)].desc}` : ''}</small>`;
  const slots = ABYSS_EQUIP_SLOT_IDS.map((slot) => {
    const item = byUid.get(eq[slot]);
    return `<li class="equip-slot ${item ? `tier-${item.tier}` : 'empty'}"><span class="slot-name">${ABYSS_EQUIP_SLOTS[slot].name}</span>
      ${item ? `<div class="with-pic">${pic(item)}<span>${card(item)}</span></div>${rerollBtn(profile, item, action)}<button type="button" data-action="${action}-unequip" data-slot="${slot}">해제</button>` : '<small class="muted">비어 있음</small>'}</li>`;
  }).join('');
  const equipped = new Set(ABYSS_EQUIP_SLOT_IDS.map((slot) => eq[slot]));
  const order = (it) => ABYSS_EQUIP_SLOT_IDS.indexOf(it.slot) * 10 - it.tier;
  const bag = eq.inventory.filter((it) => !equipped.has(it.uid)).sort((a, b) => order(a) - order(b) || b.depth - a.depth);
  const rows = bag.map((it) => `<li class="equip-item tier-${it.tier}">${pic(it)}<div><span class="slot-tag">${ABYSS_EQUIP_SLOTS[it.slot].name}</span>${card(it)}
      <small class="delta">${deltaText(profile, it)}</small></div>
      <div class="equip-actions"><button type="button" class="primary" data-action="${action}-equip" data-uid="${it.uid}">장착</button>
      <button type="button" class="lock${it.locked ? ' on' : ''}" data-action="${action}-lock" data-uid="${it.uid}" title="잠근 장비는 분해·자동 분해되지 않습니다">${it.locked ? '🔒 잠김' : '🔓 잠금'}</button>
      ${rerollBtn(profile, it, action)}<button type="button" data-action="${action}-dismantle" data-uid="${it.uid}" ${it.locked ? 'disabled title="[잠김]을 풀어야 분해할 수 있습니다"' : ''}>분해 ◆${dismantleValue(it)}</button></div></li>`).join('');
  return `<ul class="equip-slots">${slots}</ul>
    <p class="muted small">가방 ${bagCount(eq)} / ${ABYSS_EQUIP_RULES.bagMax} · 가득 차면 잠그지 않은 가장 낮은 등급·깊이의 장비가 자동으로 정수로 분해됩니다 · 고급 이상 장비의 특수 접사는 거점에서 정수로 다시 굴릴 수 있습니다</p>
    <ul class="equip-bag">${rows || '<li class="muted">가방이 비어 있습니다. 심연의 상자·상인·보스에게서 얻습니다</li>'}</ul>`;
}

// ── 6F PC 한 화면(3단)과 휴대폰 요약 바 ──────────────────

/** 휴대폰 심연 탭 맨 위에 늘 보이는 핵심 스탯 한 줄 */
export function miniStatsHtml(profile) {
  const s = heroStats(profile);
  const cell = (key, name, v) => `<li><small>${name}</small><b data-live="mini-${key}">${v}</b></li>`;
  return `<ul class="mini-stats" aria-label="핵심 스탯">${cell('atk', '공격', s.atk.toFixed(1))}${cell('mining', '채굴', s.mining.toFixed(1))}${cell('hp', '체력', s.maxHp)}${pendingPerks(profile).length ? `<li class="pts"><small>특성 선택</small><b>${pendingPerks(profile).length}</b></li>` : ''}</ul>`;
}

/** 속성별 스킬 피해 배율 (장비 접사 × 속성 기본 배율). 장착 무기 속성을 밝힌다. 나머지 특징은 title로 */
export function elementMulHtml(profile) {
  const s = heroStats(profile);
  return `<ul class="el-mul" aria-label="속성별 스킬 피해 배율">${ELEMENT_IDS.map((id) => `<li class="${id === s.weaponElement ? 'on' : ''}" style="--el:${ELEMENTS[id].color}" title="${ELEMENTS[id].name}·${ELEMENTS[id].theme}: ${ELEMENTS[id].desc}">${elementIcon(id)}<b data-live="el-${id}">×${(s.skillDamageMul * flatDamageMul(id)).toFixed(2)}</b></li>`).join('')}</ul>`;
}

/** 잠긴 펫 칸 안내 */
const lockText = (profile) => (petSlotCount(profile) ? '[윤회 트리] 동행 펫 슬롯에서 열립니다' : `Lv.${milestoneLevel('pet')}에 열립니다`);

/** 동행 펫 미니 칸 3개. 누르면 펫 창이 열린다 */
export function petMiniHtml(profile, { icons = {} } = {}) {
  const { captured, activeSlots } = profile.pets;
  const open = petSlotCount(profile);
  return `<div class="pet-mini" role="group" aria-label="동행 펫">${activeSlots.map((id, i) => {
    const locked = i >= open;
    const face = locked ? '<i>잠김</i>' : id ? spriteIcon('abyssMonster', id, 'pet') || `<img class="pet-icon" src="${icons[id] ?? ''}" alt="" />` : '<i>+</i>';
    return `<button type="button" data-action="abyss-modal" data-id="grow" class="${locked ? 'locked' : id ? 'filled' : 'empty'}" title="${locked ? lockText(profile) : id ? `${ABYSS_MONSTERS[id].name} Lv.${captured[id].level}: ${ABYSS_PETS[id].utilDesc}` : '비어 있음'}">${face}${!locked && id ? `<small>Lv.${captured[id].level}</small>` : ''}</button>`;
  }).join('')}</div>`;
}

/**
 * 장착 3칸과 가방의 좁은 판. 가방의 장비를 누르면 그 자리에서 비교와 장착·잠금·분해가 펼쳐진다
 * @param selected 펼친 장비 uid
 * @returns { slots, bag, count }
 */
export function equipmentCompact(profile, { selected = null } = {}) {
  const eq = profile.equipment;
  const byUid = new Map(eq.inventory.map((it) => [it.uid, it]));
  const face = (it) => `<span class="thumb">${abyssGearPicture(it.base)}</span><span class="item-main"><b>${elementIcon(abyssEquipElement(it.base))}<span class="nm" style="color:${tierColor(it.tier)}">${equipmentName(it)}</span>${it.locked ? '<i class="lock-mark">🔒</i>' : ''}</b><small>${equipmentStatsText(it)}</small></span>`;
  const slots = ABYSS_EQUIP_SLOT_IDS.map((slot) => {
    const it = byUid.get(eq[slot]);
    return it
      ? `<li class="wear tier-${it.tier}">${face(it)}${rerollBtn(profile, it, 'abyss')}<button type="button" data-action="abyss-unequip" data-slot="${slot}" aria-label="${ABYSS_EQUIP_SLOTS[slot].name} 해제">해제</button></li>`
      : `<li class="wear empty"><span class="thumb"></span><span class="item-main"><b>${ABYSS_EQUIP_SLOTS[slot].name}</b><small>비어 있음</small></span></li>`;
  }).join('');
  const equipped = new Set(ABYSS_EQUIP_SLOT_IDS.map((slot) => eq[slot]));
  const order = (it) => ABYSS_EQUIP_SLOT_IDS.indexOf(it.slot) * 10 - it.tier;
  const bag = eq.inventory.filter((it) => !equipped.has(it.uid)).sort((a, b) => order(a) - order(b) || b.depth - a.depth).map((it) => {
    const on = it.uid === selected;
    return `<li class="bag-item tier-${it.tier}${on ? ' on' : ''}"><button type="button" class="item-card${on ? ' on' : ''}" data-action="abyss-pick" data-uid="${it.uid}" aria-expanded="${on}">${face(it)}</button>
      ${on ? `<div class="bag-more"><p class="delta">${deltaText(profile, it)}</p><div class="btn-row"><button type="button" class="primary" data-action="abyss-equip" data-uid="${it.uid}">장착</button>
        <button type="button" class="aux" data-action="abyss-lock" data-uid="${it.uid}">${it.locked ? '잠금 풀기' : '잠금'}</button>
        ${rerollBtn(profile, it, 'abyss')}<button type="button" class="danger-btn" data-action="abyss-dismantle" data-uid="${it.uid}" ${it.locked ? 'disabled title="잠금을 풀어야 분해할 수 있습니다"' : ''}>분해 ◆${dismantleValue(it)}</button></div></div>` : ''}</li>`;
  }).join('');
  return { slots: `<ul class="wears">${slots}</ul>`, bag: `<ul class="bag-list">${bag || '<li class="muted">가방이 비어 있습니다. 심연의 상자·상인·보스에게서 얻습니다</li>'}</ul>`, count: `${bagCount(eq)} / ${ABYSS_EQUIP_RULES.bagMax}` };
}

// ── 5C 펫 & 아티팩트. 로비 심연 탭과 탐사 중 창이 같이 쓴다 ──

const pct = (v) => `${Math.round(v * 100)}%`;

/**
 * 동행 칸 3개, 포획 도감 8종(미포획은 [ ? ]), 동행 유틸과 원정 아티팩트 효과
 * @param action 'abyss'(로비) 또는 'run'(탐사 중): data-action 접두어
 * @param icons view/petArt.js petIcons()
 */
export function petsHtml(profile, { action = 'abyss', icons = {} } = {}) {
  const { captured, activeSlots } = profile.pets;
  const open = petSlotCount(profile);
  const R = ABYSS_PET_RULES;
  const icon = (id) => spriteIcon('abyssMonster', id, 'pet') || `<img class="pet-icon" src="${icons[id] ?? ''}" alt="" draggable="false" />`;
  const slots = activeSlots.map((id, i) => {
    if (i >= open) return `<li class="pet-slot locked"><span class="slot-name">${i + 1}번 칸</span><small class="muted">잠김 · ${lockText(profile)}</small></li>`;
    if (!id) return `<li class="pet-slot empty"><span class="slot-name">${i + 1}번 칸</span><small class="muted">비어 있음 · 아래 도감에서 [동행]</small></li>`;
    const c = captured[id];
    return `<li class="pet-slot on">${icon(id)}<div><b>${ABYSS_MONSTERS[id].name}</b> <small>Lv.${c.level} · 공격·채굴 ×${petPower(c.level).toFixed(2)}</small>
      <small class="muted">${ABYSS_PETS[id].utilDesc}</small></div>
      <button type="button" data-action="${action}-pet-unequip" data-slot="${i}">해제</button></li>`;
  }).join('');
  const free = activeSlots.findIndex((id, i) => i < open && !id);
  const cards = PET_IDS.map((id) => {
    const c = captured[id];
    if (!c) {
      return `<li class="pet-card unknown"><span class="pet-icon unknown">?</span><div><b>[ ? ]</b>
        <small class="muted">아직 포획하지 않은 심연 몬스터 · 쓰러뜨리면 일정 확률로 포획 (기본 ${pct(ABYSS_MONSTERS[id].baseCaptureRate)})</small></div></li>`;
    }
    const next = R.levels[c.level];
    const art = ABYSS_ARTIFACTS[id];
    const going = activeSlots.indexOf(id);
    const btn = going >= 0 && going < open
      ? `<button type="button" data-action="${action}-pet-unequip" data-slot="${going}">동행 중 · 해제</button>`
      : `<button type="button" class="primary" data-action="${action}-pet-equip" data-id="${id}" data-slot="${free}" ${free < 0 ? 'disabled title="빈 동행 칸이 없습니다"' : ''}>동행</button>`;
    return `<li class="pet-card${going >= 0 && going < open ? ' on' : ''}">${icon(id)}<div>
      <b>${ABYSS_MONSTERS[id].name}</b> <small>Lv.${c.level} · 포획 ${c.count}${next ? ` (다음 Lv ${next})` : ' · 최대 (추가 포획 시 정수)'}</small>
      <small><span class="tag">동행</span> ${ABYSS_PETS[id].utilDesc}</small>
      <small><span class="tag gold">원정</span> <b>${art.name}</b> ${art.desc}${c.level > 1 ? ` <i>(효과 ×${artifactScale(c.level).toFixed(1)})</i>` : ''}</small>
      </div>${btn}</li>`;
  }).join('');
  const got = Object.keys(captured).length;
  return `<p class="pet-top"><b class="gold">원정 [심연 영웅 소환]권 ${profile.expeditionSummonCharges ?? 0}개</b>
      <span class="muted small">· 동행 칸 ${open}/${R.maxSlots} · 도감 ${got}/${PET_IDS.length} · 포획한 펫의 원정 아티팩트는 장착하지 않아도 모두 적용</span></p>
    <ul class="pet-slots">${slots}</ul>
    <ul class="pet-codex">${cards}</ul>
    <p class="muted small">포획 Lv: 누적 ${R.levels.join('/')}마리 · Lv마다 동행 공격·채굴 +${pct(R.powerPerLevel)}, 원정 아티팩트 +${pct(R.artifactPerLevel)} · 소환권: ${ABYSS_SUMMON_CHARGES.crystalFromDepth}m 아래 수정 광맥 ${(ABYSS_SUMMON_CHARGES.crystalVeinChance * 100).toFixed(2)}% · Act ${ABYSS_SUMMON_CHARGES.bossFromAct}+ 보스 ${pct(ABYSS_SUMMON_CHARGES.actBossChance)} · 히든 보스 ${pct(ABYSS_SUMMON_CHARGES.hiddenBossChance)} (죽어도 잃지 않음, 최대 ${ABYSS_SUMMON_CHARGES.max})</p>`;
}
