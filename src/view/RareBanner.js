import { DROP_VIEW, cssColor } from './theme.js';
import { quality } from './quality.js';
import { dropColor, dropIcon, dropLabel, dropTier } from './dropArt.js';

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 6K 희귀 획득: 보스 막대 아래 작은 도트 배너와 화면 가장자리 빛. 여러 개를 한꺼번에 얻으면 차례로 보여 준다 */
export class RareBanner {
  constructor(slot) {
    this.slot = slot;
    this.queue = [];
    this.busy = false;
    this.flashedAt = -Infinity;
    slot.replaceChildren();
    this.glow = document.getElementById('rare-flash');
    this.glow.classList.remove('on');
  }

  show(e) {
    this._flash(cssColor(dropColor(e)));
    this.queue.push(e);
    if (this.queue.length > DROP_VIEW.bannerMax) this.queue.shift();
    if (!this.busy) this._next();
  }

  _next() {
    const e = this.queue.shift();
    this.busy = !!e;
    if (!e) return;
    const note = document.createElement('p');
    note.className = `rare-banner${dropTier(e) === 'mythic' ? ' mythic' : ''}`;
    note.style.setProperty('--rar', cssColor(dropColor(e)));
    note.style.setProperty('--ms', `${DROP_VIEW.bannerMs}ms`);
    note.innerHTML = `${dropIcon(e)}${dropTier(e) === 'mythic' ? '<em>✦ 신화 획득 ✦</em>' : ''}<b></b>`;
    note.querySelector('b').textContent = `${dropLabel(e)}${e.count > 1 ? ` ×${e.count}` : ''}`;
    this.slot.replaceChildren(note);
    this.timer = setTimeout(() => {
      note.remove();
      this._next();
    }, DROP_VIEW.bannerMs);
  }

  /** 가장자리 빛은 짧게 한 번. 움직임 줄이기·낮은 품질이면 생략하고, 연달아 번쩍이지 않게 간격을 둔다 */
  _flash(color) {
    const now = performance.now();
    if (calm || !quality.glow || now - this.flashedAt < DROP_VIEW.flashGapMs) return;
    this.flashedAt = now;
    this.glow.style.setProperty('--rar', color);
    this.glow.style.setProperty('--ms', `${DROP_VIEW.flashMs}ms`);
    this.glow.classList.remove('on');
    void this.glow.offsetWidth;
    this.glow.classList.add('on');
  }

  destroy() {
    clearTimeout(this.timer);
    this.queue.length = 0;
    this.slot.replaceChildren();
    this.glow.classList.remove('on');
  }
}
