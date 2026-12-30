// 6Z-1 신화 장비 화면 조각: [신화 제작] 탭과 신화 하나의 소개 팝업. 상태는 읽기만 한다
import { MYTHIC_ABYSS, MYTHIC_CRAFT, MYTHIC_DROPS, MYTHIC_IDS, MYTHIC_WEAPONS, mythicDef } from '../data/mythic.js';
import { MATERIALS } from '../data/materials.js';
import { WEAPONS } from '../data/weapons.js';
import { ABYSS_EQUIP_SLOTS } from '../data/abyssEquipment.js';
import { itemMods } from '../core/forgeLogic.js';
import { abyssEquipElement, forgeWeaponElement } from '../core/elementEffects.js';
import { craftShortage } from '../core/mythicForge.js';
import { ABYSS_STATS } from '../data/abyssBalance.js';
import { dropIcon } from './dropArt.js';
import { materialIcon } from './LootView.js';
import { gearPicture } from './gearArt.js';
import { MYTHIC_SPRITE } from './weaponSpriteMapper.js';
import { modLines } from './forgeHtml.js';
import { elementIcon } from './elementBadge.js';
import { gridCell, itemModalHtml, modalButton } from './itemModal.js';
import { MYTHIC_CSS } from './theme.js';

export const mythicPicture = (id) => gearPicture(MYTHIC_SPRITE[id]);
const whereOf = (id) => (MYTHIC_WEAPONS[id] ? WEAPONS[MYTHIC_WEAPONS[id].frame].name : `심연 ${ABYSS_EQUIP_SLOTS[MYTHIC_ABYSS[id].slot].name}`);
const elementOf = (id) => (MYTHIC_WEAPONS[id] ? forgeWeaponElement(MYTHIC_WEAPONS[id]) : abyssEquipElement(id));

/** 가진 적이 있는지: 원정 무기는 도감 기록, 심연 장비는 가방 */
export const hasMythic = ({ forge, abyss }, id) => !!forge.codex[id] || abyss.equipment.inventory.some((it) => it.base === id);

/** 고유 효과 한 줄 */
export const mythicEffectLine = (id) => {
  const fx = mythicDef(id)?.effect;
  return fx ? `<b class="myth-fx">✦ ${fx.name}</b> ${fx.text}` : '';
};

/** 제작 비용 칩. 가진 수/필요한 수 */
function costChips({ materials, abyss }, id) {
  const cost = MYTHIC_CRAFT.cost[id];
  const chip = (icon, name, have, need) => `<span class="${have >= need ? 'have' : 'lack'}" title="${name}">${icon}${have.toLocaleString()}/${need.toLocaleString()}</span>`;
  return Object.entries(cost.materials).map(([m, n]) => chip(materialIcon(m), MATERIALS[m].name, materials[m] ?? 0, n)).join('')
    + chip(dropIcon({ kind: 'essence' }), '심연의 정수', abyss.essence, cost.essence);
}

const canCraft = (model, id) => {
  const short = craftShortage({ materials: model.materials, essence: model.abyss.essence }, id);
  return !short.essence && !Object.keys(short.materials).length;
};

/** [신화 제작] 탭 */
export function mythicPane(model) {
  const cards = MYTHIC_IDS.map((id) => {
    const def = mythicDef(id);
    const ok = canCraft(model, id);
    return `<li class="myth-card">${gridCell({ data: { action: 'mythic-info', id }, picture: mythicPicture(id), label: `${def.name} 자세히`, tier: MYTHIC_CSS, element: elementIcon(elementOf(id)) })}
      <div class="myth-text"><b>${def.name}</b><small>${whereOf(id)}</small><p>${mythicEffectLine(id)}</p></div>
      <div class="im-cost">${costChips(model, id)}</div>
      <button type="button" class="primary" data-action="mythic-craft" data-id="${id}" ${ok ? '' : 'disabled title="재료가 부족합니다"'}>제작</button></li>`;
  }).join('');
  const { materials } = model;
  return `<section class="card pane list full myth-pane"><div class="tool-bar"><b class="tool-now myth-title">✦ 신화 제작</b><button type="button" class="myth-core" data-action="res-use" data-id="mythicCore" title="심연의 적핵: 얻는 곳 보기">${materialIcon('mythicCore')}<b>${materials.mythicCore ?? 0}</b></button></div>
    <div class="scroll" data-scroll="mythic"><ul class="myth-list">${cards}</ul></div></section>`;
}

/** 신화 하나의 소개. born이면 방금 만든 것 (글이면 그 글을 보인다) */
export function mythicInfoHtml(model, id, { born = false } = {}) {
  const def = mythicDef(id);
  const weapon = MYTHIC_WEAPONS[id];
  const lines = weapon ? modLines(itemMods({ recipe: id, rarity: 1, level: 0, sockets: [], spent: {} })) : Object.entries(def.stats).map(([k, v]) => [ABYSS_STATS[k].name, `+${v}~`]);
  const [main, ...rest] = lines;
  return itemModalHtml({
    rank: '신화', name: def.name, tier: MYTHIC_CSS, art: mythicPicture(id), left: `<span class="im-tag">${whereOf(id)}</span>`, right: `<span class="im-tag">${elementIcon(elementOf(id))}</span>`, main,
    effects: [mythicEffectLine(id), rest.map(([n, v]) => `${n} <b>${v}</b>`).join(' · '), `“${def.hint}”`,
      born ? `<b class="myth-fx">${born === true ? '✦ 신화 제작 완료 ✦' : born}</b>` : `<span class="muted">심연 ${MYTHIC_DROPS.fromDepth}m부터의 황금·심연 상자와 보스, 골렘·가디언 토벌전, 신화 제작</span>`],
    cost: born ? '' : costChips(model, id),
    buttons: born ? modalButton('mythic-goto', '장착하러 가기', { cls: 'primary', data: { id } }) : modalButton('mythic-craft', '제작', { cls: 'primary', data: { id }, off: !canCraft(model, id), title: '재료가 부족합니다' }),
  });
}
