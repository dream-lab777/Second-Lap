// 6W 주력 병종(깃발) 선택 바와 아이콘. 출격 화면과 전투 HUD가 같이 쓴다. 상태는 읽기만 한다
import { EXPEDITION_FOCUS, FOCUS_RULES } from '../data/focus.js';
import { WEAPON_SPRITE, pictureIcon } from './dropArt.js';
import { weaponColor } from './forgeHtml.js';
import { iconHtml } from './assetLoader.js';

/** 병종은 무기 그림, 균형은 깃발 그림. 그림이 없으면 이름 첫 글자 */
export function focusIcon(id) {
  const { name, weapon } = EXPEDITION_FOCUS[id];
  return weapon ? pictureIcon(WEAPON_SPRITE[weapon], weaponColor(weapon)) : iconHtml('hud_rally', `<b>${name[0]}</b>`);
}

export function focusSummary(id) {
  const { name, weapon, tag } = EXPEDITION_FOCUS[id];
  return weapon ? `${name} 집중 · 소환 ${FOCUS_RULES.summonMain}% · 유물 ×${FOCUS_RULES.relicMul}${tag ? ` · ${tag}` : ''}` : '균형 편성 · 모든 병종 균등';
}

/** 출격 버튼 바로 위 한 줄 선택 바와 한 줄 요약 */
export function focusBar(current) {
  const cells = Object.values(EXPEDITION_FOCUS).map(({ id, name, weapon, perk }) => `<button type="button" data-action="focus" data-id="${id}" class="${id === current ? 'on' : ''}" ${weapon ? `style="--weapon:${weaponColor(weapon)}"` : ''} aria-pressed="${id === current}" aria-label="주력 병종 ${name}" title="${focusSummary(id)}${perk ? ` (${perk})` : ''}">${focusIcon(id)}</button>`).join('');
  return `<div class="focus-bar" role="group" aria-label="주력 병종">${cells}</div><p class="focus-line">${focusSummary(current)}</p>`;
}
