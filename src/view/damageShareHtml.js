// 7E-1 결과 창의 딜 기여도: 많이 때린 순서로 가로 막대 한 줄씩. 원정은 병종, 심연은 평타·Q·E·펫
import { WEAPONS } from '../data/weapons.js';
import { HERO_KEY } from '../core/damageShare.js';
import { spriteIcon, iconHtml } from './assetLoader.js';
import { formatDamage } from './numberFormat.js';
import { SHARE_COLORS, WEAPON_COLORS, cssColor } from './theme.js';

const ABYSS_ROWS = { basic: ['평타 채굴', 'hud_attack'], q: ['Q 스킬', null], e: ['E 스킬', null], pet: ['펫', null], [HERO_KEY]: ['심연 영웅', null] };

function face(key) {
  if (WEAPONS[key]) return { name: WEAPONS[key].name, icon: spriteIcon('unit', key), color: cssColor(WEAPON_COLORS[key]) };
  const [name, icon] = ABYSS_ROWS[key];
  return { name, icon: icon ? iconHtml(icon) : '', color: SHARE_COLORS[key] };
}

/** @param share core/damageShare.js DamageTally.result() */
export function damageShareHtml({ rows, mvp }) {
  const items = rows.map(({ key, amount, pct }) => {
    const { name, icon, color } = face(key);
    return `<li style="--c:${color}"><span class="ds-name">${icon}<b>${name}</b>${key === mvp ? '<em>MVP</em>' : ''}</span><span class="bar" role="img" aria-label="${name} ${pct}%"><i style="width:${pct}%"></i></span><b class="ds-pct">${pct}%</b><small>${formatDamage(amount)}</small></li>`;
  }).join('');
  return `<section class="dmg-share" aria-label="딜 기여도"><h3>딜 기여도</h3><ul>${items}</ul></section>`;
}
