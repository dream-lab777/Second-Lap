// 7D 병종 소환 확률 한 줄과 병종 그림. 전투 HUD(배지·유물 3택 1·전투 가방)가 같이 쓴다. 상태는 읽기만 한다
import { WEAPONS } from '../data/weapons.js';
import { WEAPON_SPRITE, pictureIcon } from './dropArt.js';
import { weaponColor } from './forgeHtml.js';
import { sharePercents } from '../core/damageShare.js';

export const weaponIcon = (weaponId) => pictureIcon(WEAPON_SPRITE[weaponId], weaponColor(weaponId));

/** 지금 네 병종의 소환 확률 한 줄 (아이콘 + %). 가장 높은 병종(main)은 밝게 */
export function oddsRow(shares, main = null) {
  const pct = sharePercents(shares);
  return Object.values(WEAPONS).map(({ id, name }) => `<span class="${id === main ? 'on' : ''}" style="--weapon:${weaponColor(id)}" title="${name} 소환 확률 ${pct[id]}%">${weaponIcon(id)}<b>${pct[id]}%</b></span>`).join('');
}
