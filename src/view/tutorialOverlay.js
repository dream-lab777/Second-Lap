// 7E-1 맥락형 안내: 가리킬 곳에 맥동 테두리와 한 줄 칩을 띄운다. 다른 조작을 막지 않도록 [건너뛰기]만 눌린다
import { tutorialText } from '../core/tutorial.js';
import { overlayStack } from './overlayDismiss.js';
import { GUIDE_VIEW } from './theme.js';

export class TutorialOverlay {
  constructor({ onSkip }) {
    this.root = document.createElement('div');
    this.root.id = 'guide';
    this.root.hidden = true;
    this.root.innerHTML = '<i class="guide-ring" aria-hidden="true"></i><div class="guide-chip" role="status"><span></span><button type="button">건너뛰기</button></div>';
    this.ring = this.root.querySelector('.guide-ring');
    this.chip = this.root.querySelector('.guide-chip');
    this.step = null;
    this.placed = '';
    this.root.querySelector('button').onclick = () => onSkip(this.step);
    document.body.append(this.root);
  }

  /**
   * 매 프레임 불러도 된다. 자리가 바뀔 때만 DOM을 고친다
   * @param target 가리킬 요소, 또는 화면 좌표 { left, top, width, height }. 없거나 다른 창에 가렸으면 숨긴다
   * @param ring 맥동 테두리를 보일지
   * @param below 칩을 가리킬 곳 아래에 둘지
   */
  show(step, target, { ring = true, below = false } = {}) {
    if (!step || !target || this._covered(target)) return this.hide();
    const r = target instanceof Element ? target.getBoundingClientRect() : target;
    if (!r.width) return this.hide();
    const { innerWidth: vw, innerHeight: vh } = window;
    const key = [step, r.left, r.top, r.width, r.height, vw, vh].map((v) => (typeof v === 'number' ? Math.round(v) : v)).join();
    if (key === this.placed) return undefined;
    this.placed = key;
    if (step !== this.step) {
      this.step = step;
      this.root.dataset.step = step;
      this.chip.querySelector('span').textContent = tutorialText(step);
    }
    this.root.hidden = false;
    const { gapPx, edgePx, ringPx } = GUIDE_VIEW;
    this.ring.hidden = !ring;
    Object.assign(this.ring.style, { left: `${r.left - ringPx}px`, top: `${r.top - ringPx}px`, width: `${r.width + ringPx * 2}px`, height: `${r.height + ringPx * 2}px` });
    const { offsetWidth: w, offsetHeight: h } = this.chip;
    const above = r.top - gapPx - h;
    const top = above >= 0 && !below ? above : r.top + r.height + gapPx;
    this.chip.style.left = `${Math.max(edgePx, Math.min(vw - w - edgePx, r.left + (r.width - w) / 2))}px`;
    this.chip.style.top = `${Math.max(edgePx, Math.min(vh - h - edgePx, top))}px`;
    return undefined;
  }

  /** 가리킬 것이 열린 창 뒤에 있거나 타이틀에 덮여 있는지 */
  _covered(target) {
    const top = overlayStack.top()?.key;
    if (!(target instanceof Element)) return !!top;
    return (top && !top.contains(target)) || !!target.closest('[inert]');
  }

  hide() {
    this.root.hidden = true;
    this.placed = '';
  }

  destroy() {
    this.root.remove();
  }
}
