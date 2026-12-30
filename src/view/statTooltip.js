// 7A 스탯 말풍선: 스탯 칩을 누르면 이름과 한 줄 설명을 칩 위(자리가 없으면 아래)에 띄운다. 어느 화면이든 statAttrs()만 붙이면 된다
import { STAT_INFO } from '../data/statInfo.js';
import { swallowGesture } from './overlayDismiss.js';
import { STAT_TIP } from './theme.js';

/**
 * 칩에 붙이는 속성. 설명이 없는 이름이면 빈 글자
 * @param diff 장비 비교 중이면 { value 바꾼 뒤, from 지금, good 좋아지는지 }
 */
export const statAttrs = (name, diff = null) => (STAT_INFO[name]
  ? `data-stat="${name}"${diff ? ` data-stat-diff="${diff.from} → ${diff.value}" data-stat-good="${diff.good ? 1 : 0}"` : ''}` : '');

/** 말풍선 내용 */
export function statTipHtml({ stat, statDiff, statGood }) {
  return `<b>${stat}</b><p>${STAT_INFO[stat]}</p>${statDiff ? `<p class="${statGood === '1' ? 'up' : 'down'}">지금 장비와 비교: ${statDiff}</p>` : ''}`;
}

/**
 * 말풍선 자리. 칩 가운데 위에 두되 화면 밖으로 나가지 않게 밀고, 위가 좁으면 아래에 둔다
 * @param chip·view 화면 좌표 { left, top, width, height }, tip { width, height }
 * @returns { left, top, below, arrow 말풍선 왼쪽에서 꼬리까지 }
 */
export function placeTip(chip, tip, view, { gapPx, edgePx } = STAT_TIP) {
  const center = chip.left + chip.width / 2;
  const left = Math.max(edgePx, Math.min(center - tip.width / 2, view.width - edgePx - tip.width));
  const above = chip.top - gapPx - tip.height;
  const below = above < edgePx;
  const top = below ? Math.min(chip.top + chip.height + gapPx, view.height - edgePx - tip.height) : above;
  return { left, top, below, arrow: Math.max(edgePx, Math.min(center - left, tip.width - edgePx)) };
}

/** 한 번만 부른다. 창(window)의 capture 단계에서 먼저 받아, 칩을 눌러도 팝업이 닫히거나 뒤 단추가 눌리지 않는다 */
export function installStatTooltip() {
  const el = document.createElement('div');
  el.id = 'stat-tip';
  el.setAttribute('role', 'tooltip');
  el.hidden = true;
  document.body.append(el);
  let chip = null;
  let timer = 0;

  const hide = () => {
    clearTimeout(timer);
    el.hidden = true;
    chip = null;
  };
  const show = (target) => {
    chip = target;
    el.innerHTML = statTipHtml(target.dataset);
    el.hidden = false;
    el.style.left = '0px'; // 폭을 잴 때 오른쪽 끝에 눌리지 않게
    const at = placeTip(target.getBoundingClientRect(), el.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight });
    el.style.left = `${Math.round(at.left)}px`;
    el.style.top = `${Math.round(at.top)}px`;
    el.style.setProperty('--arrow', `${Math.round(at.arrow)}px`);
    el.classList.toggle('below', at.below);
    clearTimeout(timer);
    timer = setTimeout(hide, STAT_TIP.lifeMs);
  };

  window.addEventListener('click', (e) => {
    const target = e.target.closest?.('[data-stat]');
    if (!target) return;
    e.stopPropagation();
    const same = chip === target;
    hide();
    if (!same) show(target);
  }, true);
  // 바깥을 누르면 말풍선만 닫는다. 그 바깥이 팝업의 배경이어도 팝업은 남는다
  window.addEventListener('pointerdown', (e) => {
    if (!chip || e.target.closest?.('[data-stat]') === chip) return;
    if (e.target.matches?.('.im-back, .overlay, .sb-picker, .ab-backdrop')) swallowGesture(e);
    if (!e.target.closest?.('[data-stat]')) hide();
  }, true);
  window.addEventListener('scroll', () => chip && hide(), true);
  window.addEventListener('resize', hide);
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !chip) return;
    hide();
    e.stopImmediatePropagation();
  }, true);
}
