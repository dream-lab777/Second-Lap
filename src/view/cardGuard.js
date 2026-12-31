import { PickGuard } from '../core/inputGate.js';

/**
 * 7E-3 세 장 중 하나를 고르는 카드(원정 유물, 심연 회차 특성)의 오입력 방지. 판단은 core/inputGate.js의 PickGuard.
 * 새 후보가 뜨면 카드 줄에 guard(흐림)를 달았다가 고를 수 있게 되는 순간 ready(테두리 빛)로 바꾼다.
 * 카드를 다시 그릴 때마다 sync()를 부르면 된다. 같은 후보(data-pick)를 다시 그린 것이면 시간을 새로 재지 않는다
 */
export class CardGuard {
  constructor() {
    this.guard = new PickGuard();
    this.key = null;
    this.el = null;
    this.onPress = () => this.guard.press(performance.now());
    window.addEventListener('pointerdown', this.onPress, { capture: true, passive: true });
  }

  /** @param el 카드 줄 요소 (data-pick: 후보 묶음을 가리키는 글). 카드가 없거나 가려졌으면 null */
  sync(el) {
    this.el = el;
    if (!el) {
      this.key = null;
      this.guard.close();
      clearTimeout(this.timer);
      return;
    }
    if (el.dataset.pick !== this.key) {
      this.key = el.dataset.pick;
      this.guard.open(performance.now());
    }
    this._paint();
  }

  _paint() {
    if (!this.el) return;
    const ready = this.guard.ready(performance.now());
    this.el.classList.toggle('guard', !ready);
    this.el.classList.toggle('ready', ready);
    if (!ready) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this._paint(), Math.max(10, this.guard.openAt + this.guard.ms - performance.now()));
    }
  }

  /** 이 click으로 골라도 되는지 */
  allows(e) {
    return this.guard.accepts(performance.now(), e.detail);
  }

  destroy() {
    clearTimeout(this.timer);
    window.removeEventListener('pointerdown', this.onPress, { capture: true });
  }
}
