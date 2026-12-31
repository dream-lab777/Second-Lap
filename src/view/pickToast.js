// 전투 중의 모든 알림 (7B 고른 것 알림에서 시작해 7E-1에서 하나로 합쳤다): 화면 왼쪽 위 상단 줄 바로 아래의 작은 칩.
// 원정·토벌전·딜 측정·심연이 모두 이것만 쓴다. 전투를 가리지 않도록 누를 수 없고, 한꺼번에 두 개까지만 보인다
import { ToastStack } from './toastStack.js';
import { PICK_TOAST } from './theme.js';

export class PickToast {
  /**
   * @param anchor () => 바로 위에 있는 상단 줄 요소(들). 그 아래에 붙는다. 보스 체력 바처럼 나타났다 사라지는 것도 넣으면 그때만 비켜 선다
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

  /**
   * @param icon 그림 HTML @param title 굵은 앞말 @param text 짧은 말. count를 주면 " +n"을 붙이고, 같은 id는 한 칩에 더한다
   * @param plain 하나뿐일 때는 " +1"을 붙이지 않는다 @param cls 등급 모양 (rare | mythic)
   */
  show({ id, icon = '', title = '', text = '', count = 0, plain = false, color = '', cls = '' }) {
    const { row, fresh, dropped } = this.stack.add(id, count, this.now());
    dropped.forEach((d) => this._remove(d));
    const li = fresh ? this.doc.createElement('li') : this.rows.get(id);
    li.style.setProperty('--pick', color || 'var(--sk-gold, #c8973f)');
    li.className = cls;
    li.innerHTML = `${icon}<span>${title ? `<b>${title}</b> ` : ''}${text}${row.count > (plain ? 1 : 0) ? ` +${row.count}` : ''}</span>`;
    if (fresh) this.rows.set(id, li);
    this.box.append(li);
    this.place();
    this._wait();
  }

  /** 상단 줄 아래로 자리를 맞춘다. 떠 있는 동안 보스 체력 바가 나타날 수 있어 화면을 고칠 때마다 부른다 */
  place() {
    if (!this.rows.size) return;
    const bottoms = [this.anchor()].flat().filter(Boolean).map((el) => el.getBoundingClientRect())
      .filter((r) => !(r.width === 0) && !(r.left > PICK_TOAST.widthPx)).map((r) => r.bottom);
    const top = `${Math.round(Math.max(0, ...bottoms) + PICK_TOAST.gapPx)}px`;
    if (this.box.style.top !== top) this.box.style.top = top;
  }

  /** 창이 열릴 때: 떠 있던 칩을 치운다 (창 글자를 가리지 않게. 그 뒤의 알림은 다시 뜬다) */
  clear() {
    this.stack.clear().forEach((id) => this._remove(id));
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
