// 7D 병종 소환 확률 한 줄과 병종 그림. 전투 HUD(배지·유물 3택 1·전투 가방)가 같이 쓴다. 상태는 읽기만 한다
import { WEAPONS } from '../data/weapons.js';
import { WEAPON_SPRITE, pictureIcon } from './dropArt.js';
import { weaponColor } from './forgeHtml.js';

export const weaponIcon = (weaponId) => pictureIcon(WEAPON_SPRITE[weaponId], weaponColor(weaponId));

/** 합이 100이 되도록 반올림한 퍼센트 { weaponId: 정수 } */
export function sharePercents(shares) {
  const rows = Object.entries(shares).map(([id, v]) => ({ id, whole: Math.floor(v * 100), rest: (v * 100) % 1 }));
  const left = 100 - rows.reduce((n, r) => n + r.whole, 0);
  [...rows].sort((a, b) => b.rest - a.rest).slice(0, left).forEach((r) => { r.whole += 1; });
  return Object.fromEntries(rows.map((r) => [r.id, r.whole]));
}

/** 지금 네 병종의 소환 확률 한 줄 (아이콘 + %). 가장 높은 병종(main)은 밝게 */
export function oddsRow(shares, main = null) {
  const pct = sharePercents(shares);
  return Object.values(WEAPONS).map(({ id, name }) => `<span class="${id === main ? 'on' : ''}" style="--weapon:${weaponColor(id)}" title="${name} 소환 확률 ${pct[id]}%">${weaponIcon(id)}<b>${pct[id]}%</b></span>`).join('');
}
