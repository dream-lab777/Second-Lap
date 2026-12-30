// 6Z-2 [시련 교환소] 팝업: 상품 카드, 신화 고르기, 받은 것. 상태는 읽기만 한다 (규칙은 core/trialShopLogic.js)
import { LIMIT_NAMES, TITLES, TRIAL_SHOP } from '../data/trialShop.js';
import { MYTHIC_IDS, mythicDef } from '../data/mythic.js';
import { MATERIALS } from '../data/materials.js';
import { ABYSS_GEMS } from '../data/abyssSkills.js';
import { RUNES } from '../data/runes.js';
import { shopList } from '../core/trialShopLogic.js';
import { pictureHtml } from './assetLoader.js';
import { dropIcon } from './dropArt.js';
import { gridCell, modalButton } from './itemModal.js';
import { mythicEffectLine, mythicPicture } from './mythicHtml.js';
import { gemSlot } from './runeArt.js';
import { GRADE_VIEW, MYTHIC_CSS, cssColor } from './theme.js';

export const shardIcon = () => dropIcon({ kind: 'trialShard' });
const gradeColor = (grade) => (grade === 'mythic' ? MYTHIC_CSS : cssColor(GRADE_VIEW[grade]));
/** 칭호 배지 그림. 없으면 빈 글 */
export const titleBadge = (id) => (TITLES[id] ? `<i class="dps-title" title="${TITLES[id].name}">${pictureHtml(TITLES[id].sprite, '★')}</i>` : '');
/** 칭호 상품의 등급 색 (순위표 이름 색) */
export const titleColor = (id) => gradeColor(Object.values(TRIAL_SHOP).find((t) => t.give.id === id && t.give.type === 'title')?.grade ?? 'epic');

function card({ item, left, soldOut, affordable }, saved) {
  const { give, limit } = item;
  const owned = give.type === 'title' && soldOut;
  const worn = owned && saved.titleId === give.id;
  const button = owned ? `<button type="button" class="${worn ? 'pos' : 'aux'}" data-action="trial-title" data-id="${worn ? '' : give.id}" aria-pressed="${worn}">${worn ? '착용 중' : '착용'}</button>`
    : `<button type="button" class="${affordable ? 'primary' : ''}" data-action="trial-buy" data-id="${item.id}" ${affordable ? '' : 'disabled'} aria-label="${item.name} 조각 ${item.price}개로 받기">${shardIcon()}<b>${item.price}</b></button>`;
  return `<li class="trial-card${item.grade === 'mythic' ? ' mythic' : ''}${soldOut ? ' sold' : ''}" style="--tier:${gradeColor(item.grade)}">
    <span class="trial-pic">${pictureHtml(item.sprite, '◆')}</span><b>${item.name}</b><p>${item.text}</p>
    <small>${soldOut ? '<em>매진</em>' : `${LIMIT_NAMES[limit.per]} ${left}/${limit.n}`}</small>${button}</li>`;
}

export function trialShopHtml({ dps, today }) {
  return `<div class="trial-shop"><div class="im-ribbon"><b>시련 교환소</b></div>
    <div class="trial-scroll"><p class="trial-purse">${shardIcon()}<span>시련의 조각</span><b>${dps.trialShards.toLocaleString()}</b></p>
    <ul class="trial-list">${shopList(dps, today).map((s) => card(s, dps)).join('')}</ul></div></div>`;
}

/** 신화 6종 중 고르기 */
export function mythicPickHtml(picked = null) {
  const cells = MYTHIC_IDS.map((id) => gridCell({ data: { action: 'trial-pick', id }, picture: mythicPicture(id), label: mythicDef(id).name, tier: MYTHIC_CSS, on: id === picked })).join('');
  return `<div class="im-in mythic" style="--tier:${MYTHIC_CSS}"><div class="im-ribbon"><em>신화</em><b>1종을 고르세요</b></div>
    <div class="im-body"><div class="bag-grid trial-picks">${cells}</div>${picked ? `<p class="im-main"><span>${mythicDef(picked).name}</span></p><p class="im-fx">${mythicEffectLine(picked)}</p>` : '<p class="im-fx">눌러서 고유 효과를 확인하세요</p>'}</div>
    <div class="im-btns">${modalButton('trial-shop', '뒤로')}${modalButton('trial-take', '받기', { cls: 'primary', off: !picked, data: { id: picked ?? '' } })}</div></div>`;
}

const GOT = {
  material: (g) => [dropIcon({ id: g.id }), MATERIALS[g.id].name],
  essence: () => [dropIcon({ kind: 'essence' }), '심연의 정수'],
  rune: (g) => [gemSlot(g.id, { tier: g.tier, level: 1 }), RUNES[g.id].name],
  gem: (g) => [gemSlot(g.id, { tier: g.tier, level: 1 }), ABYSS_GEMS[g.id].name],
  title: (g) => [pictureHtml(TITLES[g.id].sprite, '★'), `칭호 [${TITLES[g.id].name}]`],
};
/** 교환 결과 */
export function trialGotHtml(id, got) {
  const rows = got.map((g) => {
    const [icon, name] = GOT[g.kind](g);
    return `<span title="${name}">${icon}<b>${g.count ? `×${g.count}` : g.tier ? `T${g.tier}` : ''}</b><small>${name}</small></span>`;
  }).join('');
  const title = got[0].kind === 'title' ? `<p class="im-fx">모든 피해 <b>+${Math.round(TITLES[got[0].id].damagePct * 100)}%</b> (원정 · 심연) · 순위표 이름 옆에 배지가 붙습니다</p>` : '';
  return `<div class="im-in" style="--tier:${gradeColor(TRIAL_SHOP[id].grade)}"><div class="im-ribbon"><em>획득</em><b>${TRIAL_SHOP[id].name}</b></div>
    <div class="im-body"><div class="im-made trial-got">${rows}</div>${title}</div><div class="im-btns">${modalButton('trial-shop', '교환소로', { cls: 'primary' })}</div></div>`;
}
