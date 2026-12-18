// 6소켓 스킬 보드 HTML. 로비 심연 탭과 탐사 중 [스탯/스킬] 창이 같이 쓴다 (MVP 5A)
import { ABYSS_GEMS } from '../data/abyssSkills.js';
import { ABYSS_STATS, ABYSS_STAT_IDS } from '../data/abyssBalance.js';
import { resolveLinks, findRuneword } from '../core/abyss/abyssSkillEngine.js';
import { heroStats } from '../core/abyss/abyssProfile.js';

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
