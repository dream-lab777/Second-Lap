// 6소켓 스킬 보드 HTML. 로비 심연 탭과 탐사 중 [정비] 창이 같이 쓴다 (MVP 5A)
import { perkIconName, pictureIcon } from './dropArt.js';
import { ABYSS_GEMS } from '../data/abyssSkills.js';
import { elementIcon } from './elementBadge.js';
import { statIcon } from './statArt.js';
import { statAttrs } from './statTooltip.js';
import { iconHtml } from './assetLoader.js';
import { abyssEquipElement } from '../core/elementEffects.js';
import { ELEMENTS, ELEMENT_IDS } from '../data/elements.js';
import { flatDamageMul } from '../core/elementEffects.js';
import { abyssGearPicture } from './gearArt.js';
import {
  ABYSS_STATS, ABYSS_STAT_IDS, ABYSS_PERKS, ABYSS_PERK_LEVELS, ABYSS_MILESTONES,
} from '../data/abyssBalance.js';
import { HERO, heroStats, pendingPerks, chosenPerks, rebirthPassive, rerollCost, milestoneLevel } from '../core/abyss/abyssProfile.js';
import { ABYSS_EQUIP_SLOTS, ABYSS_EQUIP_SLOT_IDS, ABYSS_EQUIP_RULES, ABYSS_EQUIP_TIERS, ABYSS_AFFIXES, ABYSS_EQUIPMENT } from '../data/abyssEquipment.js';
import { betterAbyss } from '../core/gearScore.js';
import { sortedBag } from '../core/gearSort.js';
import { armorMods, equipmentName, dismantleValue, bagCount } from '../core/abyss/abyssEquipment.js';
import { autoButton, gridCell, gridEmpty, itemGrid, itemModalHtml, modalButton, sortButton, statChips, helpButton } from './itemModal.js';
import { modLines } from './forgeHtml.js';
import { RARITY_VIEW } from './theme.js';
import { mythicEffectLine } from './mythicHtml.js';
import { ABYSS_ARTIFACTS, ABYSS_BOSS_CAPTURE, ABYSS_BOSS_SEALS, ABYSS_PET_RULES } from '../data/abyssPets.js';
import { BOSS_POOL, poolEntry } from '../data/monsterPool.js';
import { artifactIcon, petIcon } from './monsterArt.js';
import { ABYSS_MONSTERS } from '../data/abyssMonsters.js';
import {
  BOSS_PET_IDS, PET_IDS, artifactScale, bossCaptureChance, bossPity, captureRules, isBossPet, petDef, petPower, petSlotCount,
} from '../core/abyss/abyssPets.js';

export const gemKindClass = (id) => {
  const g = ABYSS_GEMS[id];
  return g.kind === 'active' ? 'active' : g.rare ? 'rare' : 'support';
};

const pctUp = (v) => `+${Math.round(v * 100)}%`;
/** 7E-1 환생 누적 패시브 글: '환생 3회 패시브: 공·채·체 +18% · 경험치 +15%' */
export const rebirthText = (count) => {
  const { stat, exp } = rebirthPassive({ rebirthCount: count });
  return `환생 ${count}회 패시브: 공·채·체 ${pctUp(stat)} · 경험치 ${pctUp(exp)}`;
};
/** 그 칩. 아직 환생하지 않았으면 preview일 때만 첫 환생의 값을 미리 보인다 */
export function rebirthChip({ rebirthCount: n }, { preview = false } = {}) {
  if (!n && !preview) return '';
  return `<p class="rebirth-chip">${preview ? `<small>${n ? '지금' : '첫 환생부터'}</small>` : ''}<b>${rebirthText(n || 1)}</b></p>`;
}

/** 특성 카드 테두리 색: 늦게 여는 특성일수록 귀한 색 */
const PERK_COLORS = ['#5fd16b', '#6fb8ff', '#8f8bff', '#c58bff', '#ffd23f'];

/** 6스탯 2열 격자: 아이콘 + 숫자, 장비로 오른 만큼은 초록 (6V). 이름은 title·alt에 있다 */
export function statsHtml(profile) {
  const s = heroStats(profile);
  const value = {
    atk: s.atk.toFixed(1), mining: s.mining.toFixed(1), moveSpeed: s.moveSpeed.toFixed(2),
    atkSpeed: `${(s.attackIntervalMs / 1000).toFixed(2)}초`, hp: s.maxHp, captureRate: `+${s.captureStat}%`,
  };
  const rows = ABYSS_STAT_IDS.map((id) => `<li title="${ABYSS_STATS[id].name}${s.gearPoints[id] ? ` (장비 포인트 +${s.gearPoints[id]})` : ''}" ${statAttrs(ABYSS_STATS[id].name)}>${statIcon(ABYSS_STATS[id].name)}<b data-live="stat-${id}">${value[id]}</b>${s.gearPoints[id] ? `<small class="up">+${s.gearPoints[id]}</small>` : ''}</li>`).join('');
  return `<ul class="stat-grid">${rows}</ul>`;
}

/** 6H 회차 특성: 고를 것이 있으면 세 장의 카드, 그 아래 이미 고른 것과 다음 레벨·해금 안내 */
export function perksHtml(profile, { action = 'abyss-perk' } = {}) {
  const pending = pendingPerks(profile);
  const chosen = chosenPerks(profile);
  const lv = pending[0];
  const next = ABYSS_PERK_LEVELS.find((l) => l > profile.level);
  const unlock = ABYSS_MILESTONES.find((m) => m.level > profile.bestLevel);
  const cards = lv ? `<div class="perk-pick"><p class="gold">Lv.${lv} 회차 특성을 고르세요${pending.length > 1 ? ` (${pending.length}개 남음)` : ''}</p>
    <div class="perk-cards" data-pick="${lv}">${ABYSS_PERKS[lv].map((p) => `<button type="button" class="perk-card" data-action="${action}" data-level="${lv}" data-id="${p.id}" title="${p.desc}" aria-label="${p.name}: ${p.desc}" style="--rar:${PERK_COLORS[Math.min(PERK_COLORS.length - 1, ABYSS_PERK_LEVELS.indexOf(lv))]}">${pictureIcon(perkIconName(p.id), 'transparent')}<b>${p.name}</b><span class="rc-fx">${p.shortText.split('\n').map((line) => `<i>${line}</i>`).join('')}</span></button>`).join('')}</div></div>` : '';
  const line = [
    next ? `다음 특성 Lv.${next}` : lv ? '' : '이번 회차 특성을 모두 골랐습니다',
    unlock ? `Lv.${unlock.level} 해금: ${unlock.text}` : '',
  ].filter(Boolean).join(' · ');
  return `<div class="perks">${cards}<h3>회차 특성 ${chosen.length}/${ABYSS_PERK_LEVELS.length} ${helpButton('perks')}</h3>
    ${chosen.length ? `<ul class="perk-list">${chosen.map((p) => `<li title="${p.desc}"><small>Lv.${p.level}</small>${pictureIcon(perkIconName(p.id), 'transparent')}<b>${p.name}</b><span>${p.desc}</span></li>`).join('')}</ul>` : ''}
    ${line ? `<p class="muted small">${line}</p>` : ''}</div>`;
}

// ── 심연 장비 4칸과 가방 (MVP 5B). 로비 심연 탭과 탐사 중 창이 같이 쓴다 ──

const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const tierColor = (tier) => hex(RARITY_VIEW[tier - 1].color);
const STAT_SHORT = { atk: '공격', mining: '채굴', moveSpeed: '이동', atkSpeed: '공속', hp: '체력', captureRate: '포획' };
export const affixText = (key, v) => {
  const a = ABYSS_AFFIXES[key];
  const n = key.endsWith('Mul') ? v - 1 : v;
  return a.fmt === 'cells' ? `${a.name} +${n.toFixed(1)}칸` : `${a.name} +${Math.round(n * 100)}%`;
};

/** 스탯 포인트 줄. 방어구는 체력·받는 피해·저항 줄 */
const statLines = (item) => (item.slot === 'armor' ? modLines(armorMods(item)) : Object.entries(item.stats).map(([id, v]) => [ABYSS_STATS[id]?.name ?? id, `+${v}`]));

/** 장비 한 줄 설명: 스탯 포인트와 접사 */
export function equipmentStatsText(item) {
  const stats = item.slot === 'armor' ? statLines(item).map((l) => l.join(' ')) : Object.entries(item.stats).map(([id, v]) => `${STAT_SHORT[id] ?? id} +${v}`);
  const affixes = Object.entries(item.affixes).map(([k, v]) => affixText(k, v));
  return [...stats, ...affixes].join(' · ');
}

export const harmRows = (harm = {}) => [['화염 저항', 'fire'], ['빙결 저항', 'ice'], ['폭발 저항', 'blast']].map(([name, key]) => [name, (1 - (harm[key] ?? 1)) * 100, 0, '%']);

/** 영웅 비교 줄 [이름, 값, 소수 자리, 단위, 낮을수록 좋은지]. 앞의 4줄이 요약에 나온다 */
export function heroRows(profile) {
  const s = heroStats(profile);
  return {
    stats: { element: s.weaponElement },
    rows: [
      ['체력', s.maxHp, 0, ''], ['채굴력', s.mining, 1, ''], ['공격력', s.atk, 1, ''], ['피해 감소', s.damageReduction * 100, 0, '%'],
      ['공격 간격', s.attackIntervalMs / 1000, 2, '초', true], ['이동 속도', s.moveSpeed, 2, ''], ['스킬 피해', s.skillDamageMul * 100, 0, '%'], ['보스 피해', s.bossDamageMul * 100, 0, '%'],
      ['시야', s.vision, 1, '칸'], ['경험치', s.expGainMul * 100, 0, '%'], ['정수', s.essenceGainMul * 100, 0, '%'], ...harmRows(s.harmMul),
    ],
  };
}

/** 이 장비를 낀 영웅 수치. 아직 사지 않은 상점 장비도 미리 껴 본다 (item이 null이면 벗었을 때) */
export function heroRowsWith(profile, slot, item) {
  const eq = profile.equipment;
  const inventory = item && !eq.inventory.includes(item) ? [...eq.inventory, { ...item, uid: -1 }] : eq.inventory;
  const uid = item ? (inventory === eq.inventory ? item.uid : -1) : null;
  return heroRows({ ...profile, equipment: { ...eq, inventory, [slot]: uid } });
}

// ── 6P 공통 아이콘 격자와 팝업 ──

/** 심연 장비 한 칸 */
export const abyssCell = (item, data, { worn = false, on = false, tag = '', up = false } = {}) => gridCell({
  data, worn, on, tag, up, picture: abyssGearPicture(item.base), label: equipmentName(item), tier: tierColor(item.tier), locked: item.locked,
  element: item.slot === 'weapon' ? elementIcon(abyssEquipElement(item.base)) : '',
});

/** 심연 장비의 그림·주 스탯·비교·효과 (팝업의 단추를 뺀 부분). 상점과 보유 장비가 같이 쓴다 */
export function abyssItemFace(profile, item, { worn = false } = {}) {
  const el = abyssEquipElement(item.base);
  const [main, ...rest] = statLines(item);
  const affixes = Object.entries(item.affixes).map(([k, v]) => `<b class="gold">${affixText(k, v)}</b>`);
  return {
    rank: ABYSS_EQUIP_TIERS[item.tier].name, name: ABYSS_EQUIPMENT[item.base].name, tier: tierColor(item.tier), art: abyssGearPicture(item.base),
    left: `<span class="im-tag" title="${ELEMENTS[el].name}">${elementIcon(el)}</span><span class="im-tag">${ABYSS_EQUIP_SLOTS[item.slot].name}</span>`,
    right: `<span class="im-tag">${item.depth}m</span>`,
    main, chips: worn ? statChips(heroRows(profile)) : statChips(heroRows(profile), heroRowsWith(profile, item.slot, item)),
    effects: [mythicEffectLine(item.base), rest.map(([n, v]) => `${n} <b>${v}</b>`).join(' · '), affixes.join(' · ')],
    more: item.slot === 'weapon' ? `${ELEMENTS[el].name}: ${ELEMENTS[el].desc}` : '',
  };
}

/**
 * 심연 장비 팝업
 * @param action 'abyss'(로비) 또는 'run'(탐사 중): data-action 접두어. 재굴림과 보드 이동은 로비에만 있다
 */
export function abyssItemModal(profile, item, { action = 'abyss' } = {}) {
  const worn = profile.equipment[item.slot] === item.uid;
  const uid = { uid: item.uid };
  const f = abyssItemFace(profile, item, { worn });
  const cost = rerollCost(item);
  const affixes = Object.keys(item.affixes).length > 0;
  const hub = action === 'abyss';
  f.right += `<button type="button" class="im-tag lock-btn${item.locked ? ' on' : ''}" data-action="${action}-lock" data-uid="${item.uid}" title="잠근 장비는 분해되지 않습니다" aria-label="${item.locked ? '잠금 풀기' : '잠금'}" aria-pressed="${!!item.locked}">${iconHtml('ui_lock', item.locked ? '🔒' : '🔓')}</button>`;
  return itemModalHtml({
    ...f, cost: hub && affixes ? `<span class="${profile.essence >= cost ? 'have' : 'lack'}">재굴림 ◆${cost}</span><span class="have">보유 ◆${profile.essence}</span>` : '',
    buttons: (worn ? modalButton(`${action}-unequip`, '해제', { cls: 'danger-btn', data: { slot: item.slot } }) : modalButton(`${action}-equip`, '장착', { cls: 'pos', data: uid }))
      + (hub ? modalButton('abyss-reroll', '재굴림', { data: uid, off: !affixes || profile.essence < cost, title: affixes ? '' : '특수 접사가 있는 장비만 됩니다' }) + modalButton('party-board', '스킬 보드', { cls: 'aux' }) : '')
      + modalButton(`${action}-dismantle`, '분해', { cls: 'danger-btn', data: uid, sub: `◆${dismantleValue(item)}`, off: item.locked || worn, title: item.locked ? '잠금을 풀어야 합니다' : worn ? '해제한 뒤 분해합니다' : '' }),
  });
}

/**
 * 장착 4칸과 가방 격자 (탐사 중 [정비] 창). 누르면 abyssItemModal이 열린다. 낀 장비는 가방에 보이지 않는다
 * @returns { slots, bag, count, tools, keys } keys: 가방에 놓인 순서의 uid (팝업 ◀ ▶가 따른다)
 */
export function equipmentHtml(profile, { action = 'run', selected = null, sort } = {}) {
  const eq = profile.equipment;
  const byUid = new Map(eq.inventory.map((it) => [it.uid, it]));
  const slots = ABYSS_EQUIP_SLOT_IDS.map((slot) => {
    const it = byUid.get(eq[slot]);
    const { name } = ABYSS_EQUIP_SLOTS[slot];
    return `<li>${it ? abyssCell(it, { action: `${action}-item`, uid: it.uid }, { on: it.uid === selected }) : gridEmpty({ action: `${action}-none` }, `${name}: 비어 있음`)}<small>${name}</small></li>`;
  }).join('');
  const keys = [];
  // 6S 종류마다 소제목을 달아 나눈다. 순서는 고른 정렬 (7E-3)
  const bag = ABYSS_EQUIP_SLOT_IDS.flatMap((slot) => {
    const items = sortedBag({ abyss: profile }, HERO, slot, sort);
    keys.push(...items.map((it) => it.uid));
    if (!items.length) return [];
    const better = betterAbyss(profile, slot);
    return [`<h4 class="bag-head">${ABYSS_EQUIP_SLOTS[slot].name} <small>${items.length}</small></h4>`,
      ...items.map((it) => abyssCell(it, { action: `${action}-item`, uid: it.uid }, { on: it.uid === selected, up: better.has(it) }))];
  });
  return { slots: `<ul class="worn-row">${slots}</ul>`, bag: itemGrid(bag, '보관 중인 장비가 없습니다'), count: `${bagCount(eq)}/${ABYSS_EQUIP_RULES.bagMax}`, tools: `<div class="tool-bar">${sortButton(sort, `${action}-sort`)}${autoButton(`${action}-auto`)}</div>`, keys };
}

// ── 6F PC 한 화면(3단)과 휴대폰 요약 바 ──────────────────

/** 휴대폰 심연 탭 맨 위에 늘 보이는 핵심 스탯 한 줄 */
export function miniStatsHtml(profile) {
  const s = heroStats(profile);
  const cell = (key, name, v) => `<li ${statAttrs({ atk: '공격력', mining: '채굴력', hp: '최대 체력' }[key])}><small>${name}</small><b data-live="mini-${key}">${v}</b></li>`;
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
export function petMiniHtml(profile) {
  const { captured, activeSlots } = profile.pets;
  const open = petSlotCount(profile);
  return `<div class="pet-mini" role="group" aria-label="동행 펫">${activeSlots.map((id, i) => {
    const locked = i >= open;
    const face = locked ? '<i>잠김</i>' : id ? petIcon(id) : '<i>+</i>';
    return `<button type="button" data-action="abyss-modal" data-id="grow" class="${locked ? 'locked' : id ? 'filled' : 'empty'}" title="${locked ? lockText(profile) : id ? `${poolEntry(id).name} Lv.${captured[id].level}: ${petDef(id).utilDesc}` : '비어 있음'}">${face}${!locked && id ? `<small>Lv.${captured[id].level}</small>` : ''}</button>`;
  }).join('')}</div>`;
}

// ── 5C 펫 & 아티팩트. 로비 심연 탭과 탐사 중 창이 같이 쓴다 ──

const pct = (v) => `${Math.round(v * 100)}%`;

const PET_TIER = '#5fffd0';
const BOSS_TIER = '#ffc93f';

/** 7F 보스 포획 줄: [이름, 값]. 도감과 펫 창이 함께 쓴다 */
export function bossCaptureRows(profile, id) {
  const pity = bossPity(profile.pets, id);
  return [['포획 확률', `${(bossCaptureChance(id, heroStats(profile).captureStat, pity) * 100).toFixed(1)}%`], ['천장', `${pity}/${ABYSS_BOSS_CAPTURE.pity}`]];
}
/** 보스를 만나는 곳 */
export const bossHome = (id) => ({ raid: '원정 보스 · 토벌전', act: '심연 Act 보스', hidden: '심연 히든 보스' })[BOSS_POOL[id].home];
const oddsList = (rows) => `<ul class="odds-list">${rows.map(([k, v]) => `<li><span>${k}</span><b>${v}</b></li>`).join('')}</ul>`;

/**
 * 동행 칸 3개와 포획 도감 (7F 보스 8종 + 일반·정예 24종)의 그림 격자 (6X). 설명과 동행·해제는 칸을 누르면 petModal에서
 * @param action 'abyss'(로비) 또는 'run'(탐사 중): data-action 접두어
 */
export function petsHtml(profile, { action = 'abyss' } = {}) {
  const { captured, activeSlots } = profile.pets;
  const open = petSlotCount(profile);
  const slots = activeSlots.map((id, i) => {
    if (i >= open || !id) return `<li class="${i >= open ? 'locked' : 'empty'}"><i>${i >= open ? '잠김' : '+'}</i><small>${i >= open ? (open ? '윤회 트리에서 해금' : lockText(profile)) : '빈 동행 칸'}</small></li>`;
    return `<li class="on${isBossPet(id) ? ' boss' : ''}"><button type="button" data-action="${action}-pet" data-id="${id}">${petIcon(id)}<span><b>${poolEntry(id).name}</b><small>×${petPower(captured[id].level).toFixed(2)}</small></span></button></li>`;
  }).join('');
  const cell = (id) => {
    const c = captured[id];
    const boss = isBossPet(id);
    const data = { action: `${action}-pet`, id };
    if (!c) {
      return boss
        ? gridCell({ data, picture: petIcon(id), label: `미포획 ${poolEntry(id).name}`, lv: `${bossPity(profile.pets, id)}/${ABYSS_BOSS_CAPTURE.pity}`, cls: 'unknown' })
        : gridCell({ data, picture: '<i class="slot-plus">?</i>', label: '미포획 펫', cls: 'empty' });
    }
    const at = activeSlots.indexOf(id);
    const going = at >= 0 && at < open;
    return gridCell({ data, picture: petIcon(id), label: `${poolEntry(id).name} Lv.${c.level}`, lv: `Lv${c.level}`, tier: boss ? BOSS_TIER : going ? PET_TIER : '', tag: going ? '동행' : '' });
  };
  const group = (title, ids) => [`<h4 class="bag-head">${title} <small>${ids.filter((id) => captured[id]).length}/${ids.length}</small></h4>`, ...ids.map(cell)];
  return `<p class="pet-top"><b class="gold">소환권 ${profile.expeditionSummonCharges ?? 0}</b>
      <span class="muted small">동행 ${open}/${ABYSS_PET_RULES.maxSlots} · 도감 ${Object.keys(captured).length}/${PET_IDS.length + BOSS_PET_IDS.length}</span>${helpButton('pets')}</p>
    <ul class="pet-slots">${slots}</ul>${itemGrid([...group('보스', BOSS_PET_IDS), ...group('일반 · 정예', PET_IDS)])}`;
}

/** 펫 하나의 팝업: 레벨과 포획 수, 동행 효과, 원정 아티팩트 또는 보스 인장 효과 */
export function petModal(profile, id, { action = 'abyss' } = {}) {
  const { captured, activeSlots } = profile.pets;
  const c = captured[id];
  const boss = isBossPet(id);
  const def = petDef(id);
  const { name } = poolEntry(id);
  if (!c && !boss) {
    return itemModalHtml({
      rank: '미포획', name: '???', art: '<i class="slot-plus">?</i>',
      effects: ['심연에서 쓰러뜨리면 가끔 포획합니다', `기본 확률 ${pct(ABYSS_MONSTERS[id].baseCaptureRate)}`],
    });
  }
  const seal = ABYSS_BOSS_SEALS[id];
  const scale = c?.level > 1 ? ` (효과 ×${artifactScale(c.level).toFixed(1)})` : '';
  const effects = [`<b>동행</b> ${def.utilDesc}`];
  if (boss) effects.push(`<span class="seal-line">${artifactIcon(id)}<span><b>${seal.name}</b> ${seal.desc}${scale}</span></span>`, oddsList(bossCaptureRows(profile, id)), `<span class="muted">${bossHome(id)}</span>`);
  else if (ABYSS_ARTIFACTS[id]) effects.push(`<b>원정 ${ABYSS_ARTIFACTS[id].name}</b> ${ABYSS_ARTIFACTS[id].desc}${scale}`);
  if (!c) return itemModalHtml({ rank: '미포획', name, tier: '#4a5670', art: `<span class="im-shadow">${petIcon(id)}</span>`, effects });
  const open = petSlotCount(profile);
  const next = captureRules(id).levels[c.level];
  const going = activeSlots.findIndex((x, i) => x === id && i < open);
  const free = activeSlots.findIndex((x, i) => i < open && !x);
  return itemModalHtml({
    rank: `Lv.${c.level}`, name, tier: boss ? BOSS_TIER : PET_TIER, art: petIcon(id),
    left: `<span class="im-tag">포획 ${c.count}</span>`, right: `<span class="im-tag">${next ? `다음 ${next}` : '최대'}</span>`,
    main: ['공격 · 채굴', `×${petPower(c.level).toFixed(2)}`],
    effects,
    buttons: going >= 0
      ? modalButton(`${action}-pet-unequip`, '동행 해제', { cls: 'danger-btn', data: { slot: going } })
      : modalButton(`${action}-pet-equip`, free < 0 ? '빈 동행 칸 없음' : '동행', { cls: 'pos', data: { id, slot: free }, off: free < 0 }),
  });
}
