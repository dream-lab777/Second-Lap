// 6소켓 스킬 보드 HTML. 로비 심연 탭과 탐사 중 [스탯/스킬] 창이 같이 쓴다 (MVP 5A)
import { ABYSS_GEMS } from '../data/abyssSkills.js';
import { ABYSS_STATS, ABYSS_STAT_IDS } from '../data/abyssBalance.js';
import { resolveLinks, findRuneword } from '../core/abyss/abyssSkillEngine.js';
import { heroStats } from '../core/abyss/abyssProfile.js';
import { ABYSS_EQUIP_SLOTS, ABYSS_EQUIP_SLOT_IDS, ABYSS_EQUIP_RULES, ABYSS_AFFIXES } from '../data/abyssEquipment.js';
import { equipmentName, dismantleValue, bagCount } from '../core/abyss/abyssEquipment.js';
import { RARITY_VIEW } from './theme.js';

export const gemLabel = (gem) => `${ABYSS_GEMS[gem.id].name}${gem.level > 1 ? ` Lv${gem.level}` : ''}`;
export const gemKindClass = (id) => {
  const g = ABYSS_GEMS[id];
  return g.kind === 'active' ? 'active' : g.rare ? 'rare' : 'support';
};

/**
 * 소켓 6칸과 Q/E 링크 표시
 * @param selected 고른 소켓 번호 (로비에서 젬을 넣을 자리), interactive면 소켓이 버튼
 */
export function boardHtml(profile, { selected = null, interactive = false } = {}) {
  const { sockets } = profile.skillBoard;
  const links = resolveLinks(sockets, profile.gems);
  const linkOf = (i) => (links.q?.indices.includes(i) ? 'q' : links.e?.indices.includes(i) ? 'e' : '');
  const cell = (i) => {
    const gem = profile.gems.find((g) => g.uid === sockets[i]);
    const link = linkOf(i);
    const cls = ['socket', link && `link-${link}`, gem && gemKindClass(gem.id), selected === i && 'on'].filter(Boolean).join(' ');
    const inner = gem ? `<b>${ABYSS_GEMS[gem.id].name}</b><small>${gem.level > 1 ? `Lv${gem.level}` : ''}${link ? ` · ${link.toUpperCase()}` : ''}</small>` : `<small>${i + 1}번 빈 소켓</small>`;
    return interactive
      ? `<button type="button" class="${cls}" data-action="abyss-socket-pick" data-index="${i}">${inner}</button>`
      : `<div class="${cls}">${inner}</div>`;
  };
  const rw = (link) => {
    if (!link) return '';
    const word = findRuneword(link.active.id, link.supports.map((s) => s.id));
    return word ? `<p class="runeword">✦ 숨은 룬워드 발동: <b>${word.name}</b> — ${word.desc}</p>` : '';
  };
  const mode = links.mode === 2
    ? '액티브 2개: 1~3번 소켓은 Q, 4~6번 소켓은 E에 연결'
    : links.mode === 1 ? '액티브 1개: 나머지 5칸이 모두 Q에 연결' : '액티브 젬을 넣으면 Q 스킬이 됩니다';
  return `<div class="board mode-${links.mode}">
    <div class="half">${[0, 1, 2].map(cell).join('')}</div><div class="half">${[3, 4, 5].map(cell).join('')}</div>
  </div><p class="muted small">${mode} · 액티브는 2개까지</p>${rw(links.q)}${rw(links.e)}`;
}

/** 6스탯 줄. canAdd면 +1·+5 버튼 */
export function statsHtml(profile, { canAdd = true, action = 'abyss-stat' } = {}) {
  const s = heroStats(profile);
  const value = {
    atk: s.atk.toFixed(1), mining: s.mining.toFixed(1), moveSpeed: `${s.moveSpeed.toFixed(2)}칸/초`,
    atkSpeed: `${(s.attackIntervalMs / 1000).toFixed(2)}초`, hp: s.maxHp, captureRate: `+${s.captureStat}%`,
  };
  const rows = ABYSS_STAT_IDS.map((id) => `<li><span>${ABYSS_STATS[id].name}</span><b>${profile.stats[id]}</b><em>${value[id]}</em>
    ${canAdd ? `<button type="button" data-action="${action}" data-stat="${id}" data-amount="1" ${profile.statPoints < 1 ? 'disabled' : ''}>+1</button>
    <button type="button" data-action="${action}" data-stat="${id}" data-amount="5" ${profile.statPoints < 5 ? 'disabled' : ''}>+5</button>` : ''}</li>`).join('');
  return `<p>남은 스탯 포인트 <b class="gold">${profile.statPoints}</b></p><ul class="stat-list">${rows}</ul>
    <p class="muted small">포획 확률 = min(95%, 기본 확률 × (1 + 포획 스탯/100)) · 펫은 5C에서 열립니다</p>`;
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

/**
 * 장비 3칸과 가방
 * @param action 'abyss'(로비) 또는 'run'(탐사 중): data-action 접두어
 */
export function equipmentHtml(profile, { action = 'abyss' } = {}) {
  const eq = profile.equipment;
  const byUid = new Map(eq.inventory.map((it) => [it.uid, it]));
  const card = (item) => `<b style="color:${tierColor(item.tier)}">${equipmentName(item)}</b><small>${item.depth}m · ${equipmentStatsText(item)}</small>`;
  const slots = ABYSS_EQUIP_SLOT_IDS.map((slot) => {
    const item = byUid.get(eq[slot]);
    return `<li class="equip-slot ${item ? `tier-${item.tier}` : 'empty'}"><span class="slot-name">${ABYSS_EQUIP_SLOTS[slot].name}</span>
      ${item ? `${card(item)}<button type="button" data-action="${action}-unequip" data-slot="${slot}">해제</button>` : '<small class="muted">비어 있음</small>'}</li>`;
  }).join('');
  const equipped = new Set(ABYSS_EQUIP_SLOT_IDS.map((slot) => eq[slot]));
  const order = (it) => ABYSS_EQUIP_SLOT_IDS.indexOf(it.slot) * 10 - it.tier;
  const bag = eq.inventory.filter((it) => !equipped.has(it.uid)).sort((a, b) => order(a) - order(b) || b.depth - a.depth);
  const rows = bag.map((it) => `<li class="equip-item tier-${it.tier}"><div><span class="slot-tag">${ABYSS_EQUIP_SLOTS[it.slot].name}</span>${card(it)}
      <small class="delta">${deltaText(profile, it)}</small></div>
      <div class="equip-actions"><button type="button" class="primary" data-action="${action}-equip" data-uid="${it.uid}">장착</button>
      <button type="button" data-action="${action}-dismantle" data-uid="${it.uid}">분해 ◆${dismantleValue(it)}</button></div></li>`).join('');
  return `<ul class="equip-slots">${slots}</ul>
    <p class="muted small">가방 ${bagCount(eq)} / ${ABYSS_EQUIP_RULES.bagMax} · 가득 차면 새 장비는 자동으로 정수로 분해됩니다 · 장비 스탯은 스탯 포인트와 같은 값어치</p>
    <ul class="equip-bag">${rows || '<li class="muted">가방이 비어 있습니다. 심연의 상자·상인·보스에게서 얻습니다</li>'}</ul>`;
}
