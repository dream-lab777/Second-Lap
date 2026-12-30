// 7B 고른 것 알림: 유물·회차 특성·숙련 각성을 고르거나 얻으면 화면 왼쪽 위 상단 줄 바로 아래에 작은 칩으로 잠깐 뜬다.
// 전투를 가리지 않도록 누를 수 없고, 한꺼번에 두 개까지만 보인다
import { ToastStack } from './toastStack.js';
import { PICK_TOAST } from './theme.js';

export class PickToast {
  /**
   * @param anchor () => 바로 위에 있는 상단 줄 요소. 그 아래에 붙는다
   * @param now 시각(ms), later(fn, ms) → 취소 함수. 테스트에서 바꿔 끼운다
   */
  constructor(anchor, { doc = document, now = () => performance.now(), later = laterMs } = {}) {
    Object.assign(this, { anchor, doc, now, later });
    this.stack = new ToastStack(PICK_TOAST);
    this.rows = new Map(); // id → 요소
    this.box = doc.createElement('ul');
    this.box.className = 'pick-toasts';
    this.box.setAttribute('role', 'status');
    doc.body.append(this.box);
  }

  /** @param icon 그림 HTML @param text 짧은 말. count를 주면 " +n"을 붙이고, 같은 id는 한 칩에 더한다 */
  show({ id, icon = '', text, count = 0, color = '' }) {
    const { row, fresh, dropped } = this.stack.add(id, count, this.now());
    dropped.forEach((d) => this._remove(d));
    const li = fresh ? this.doc.createElement('li') : this.rows.get(id);
    li.style.setProperty('--pick', color || 'var(--sk-gold, #c8973f)');
    li.innerHTML = `${icon}<span>${text}${row.count ? ` +${row.count}` : ''}</span>`;
    if (fresh) this.rows.set(id, li);
    this.box.append(li);
    const bottom = this.anchor()?.getBoundingClientRect().bottom ?? 0;
    this.box.style.top = `${Math.round(bottom + PICK_TOAST.gapPx)}px`;
    this._wait();
  }

  _wait() {
    this.cancel?.();
    const ms = this.stack.nextIn(this.now());
    this.cancel = ms === null ? null : this.later(() => {
      this.stack.expire(this.now()).forEach((id) => this._remove(id));
      this._wait();
    }, ms);
  }

  _remove(id) {
    this.rows.get(id)?.remove();
    this.rows.delete(id);
  }

  destroy() {
    this.cancel?.();
    this.box.remove();
  }
}

function laterMs(fn, ms) {
  const t = setTimeout(fn, ms);
  return () => clearTimeout(t);
}
