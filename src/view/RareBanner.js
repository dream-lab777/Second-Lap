import { DROP_VIEW, cssColor } from './theme.js';
import { quality } from './quality.js';
import { dropColor, dropIcon, dropLabel, dropTier } from './dropArt.js';

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const SECRET_GOLD = '#ffd23f';

/** 6K 희귀 획득: 왼쪽 위 작은 알림(view/pickToast.js) 한 칩과 화면 가장자리 빛. 7E-1에서 가운데 배너를 없앴다 */
export class RareBanner {
  /** @param picks 그 전투 화면의 PickToast */
  constructor(picks) {
    this.picks = picks;
    this.flashedAt = -Infinity;
    this.glow = document.getElementById('rare-flash');
    this.glow.classList.remove('on');
  }

  show(e) {
    const color = cssColor(dropColor(e));
    this._flash(color);
    this.picks.show({ id: `rare-${dropLabel(e)}`, icon: dropIcon(e), text: dropLabel(e), count: e.count ?? 1, plain: (e.count ?? 1) <= 1, color, cls: dropTier(e) === 'mythic' ? 'mythic' : 'rare' });
  }

  /** 7G 비밀 마을 발견: 알림 없이 황금빛만 (칩은 scene이 띄운다) */
  goldEdge() {
    this._flash(SECRET_GOLD);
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
    this.glow.classList.remove('on');
  }
}
