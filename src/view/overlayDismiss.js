// 6N 창 닫기 통일: 모든 팝업은 ✕ · 바깥(백드롭) 클릭·탭 · ESC로 닫힌다. 겹친 창은 ESC 한 번에 맨 위 하나씩 닫힌다.
// 창을 열 때마다 wireOverlayDismiss()를 부르면 된다. 숨거나 사라진 창은 스스로 목록에서 빠진다

/** 열린 창 목록 (맨 뒤가 맨 위). DOM 없이도 시험할 수 있게 isOpen만 묻는다 */
export class DismissStack {
  constructor() {
    this.items = [];
  }

  /** 맨 위에 올린다. 같은 key가 이미 있으면 새 것으로 바꿔 맨 위로 옮긴다 */
  push(item) {
    this.remove(item.key);
    this.items.push(item);
    return item;
  }

  remove(key) {
    this.items = this.items.filter((it) => it.key !== key);
  }

  /** 지금 맨 위에 열려 있는 창 */
  top() {
    this.items = this.items.filter((it) => it.isOpen());
    return this.items.at(-1) ?? null;
  }

  /** ESC 한 번: 맨 위 하나만 닫는다. 열린 창이 있었으면 true (ESC로 못 닫는 창이면 닫지 않고 삼키기만 한다) */
  escape() {
    const it = this.top();
    if (!it) return false;
    if (it.closeOnEsc) it.close();
    return true;
  }
}

/** 백드롭 자신을 눌렀고, 누르기 시작한 곳도 백드롭일 때만 바깥 클릭이다 (안에서 끌고 나온 것·창이 열리기 전에 시작한 누름은 아님) */
export const isBackdropClick = (target, backdrop, pressedOn) => target === backdrop && pressedOn === backdrop;

export const overlayStack = new DismissStack();

const visible = (el) => !el.hidden && el.getClientRects().length > 0; // 화면이 바뀌어 부모째 가려진 창도 닫힌 것으로 본다
let listening = false;

/** ESC는 창(window)의 capture 단계에서 먼저 받아, 닫았으면 게임 단축키까지 내려가지 않게 한다 */
function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.isComposing || !overlayStack.escape()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
}

/**
 * 창 하나에 닫기를 붙인다. 열 때마다 부른다.
 * @param backdropEl 화면을 덮는 바깥 요소 (창 내용은 이 안의 자식)
 * @param closeFn 닫는 함수
 * @returns 목록에서 빼는 함수 (숨기기만 해도 자동으로 빠진다)
 */
export function wireOverlayDismiss(backdropEl, closeFn, { closeOnBackdrop = true, closeOnEsc = true } = {}) {
  listen();
  overlayStack.push({ key: backdropEl, close: closeFn, closeOnEsc, isOpen: () => visible(backdropEl) });
  backdropEl.dismiss?.abort();
  backdropEl.dismiss = new AbortController();
  const { signal } = backdropEl.dismiss;
  let pressedOn = null;
  const stop = (e) => {
    if (e.target === backdropEl) e.stopPropagation(); // 뒤쪽 화면·캔버스로 새지 않게
  };
  backdropEl.addEventListener('pointerdown', (e) => {
    pressedOn = e.target;
  }, { signal, capture: true });
  backdropEl.addEventListener('pointerdown', stop, { signal });
  // 창을 연 바로 그 손가락의 뒤늦은 click이 방금 뜬 창의 단추까지 누르지 않게 한다 (키보드 click은 detail 0)
  backdropEl.addEventListener('click', (e) => {
    if (pressedOn || e.detail === 0) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, { signal, capture: true });
  for (const type of ['mousedown', 'mouseup', 'touchstart', 'touchend']) backdropEl.addEventListener(type, stop, { signal, passive: true });
  backdropEl.addEventListener('click', (e) => {
    const hit = isBackdropClick(e.target, backdropEl, pressedOn);
    pressedOn = null;
    stop(e);
    if (hit && closeOnBackdrop) closeFn();
  }, { signal });
  return () => {
    overlayStack.remove(backdropEl);
    backdropEl.dismiss?.abort();
  };
}

const GESTURE = ['mousedown', 'mouseup', 'touchstart', 'touchend', 'pointerup', 'click'];

/**
 * 백드롭 없이 단추 옆에 뜨는 작은 창(설정·자원 상세)용. 바깥을 누르면 닫고, 그 누름은 뒤쪽(캔버스·출격 단추)으로 넘기지 않는다. ESC·✕도 같은 순서를 따른다.
 * @param ignore 이 창을 여닫는 단추들 (자기 click이 여닫는다)
 */
export function wirePopoverDismiss(panelEl, closeFn, { ignore = [] } = {}) {
  listen();
  panelEl.dismiss?.abort();
  panelEl.dismiss = new AbortController();
  const { signal } = panelEl.dismiss;
  const close = () => {
    overlayStack.remove(panelEl);
    panelEl.dismiss?.abort();
    closeFn();
  };
  overlayStack.push({ key: panelEl, close, closeOnEsc: true, isOpen: () => visible(panelEl) });
  window.addEventListener('pointerdown', (e) => {
    if (!visible(panelEl)) {
      panelEl.dismiss.abort();
      return;
    }
    if (overlayStack.top()?.key !== panelEl) return; // 이 창 위에 다른 팝업이 떠 있으면 그 팝업의 누름이다
    if (panelEl.contains(e.target) || ignore.some((el) => el?.contains(e.target))) return;
    swallowGesture(e);
    close();
  }, { capture: true, signal });
}

/** 이 누름에 뒤따르는 이벤트를 뗄 때까지 모두 삼킨다 */
export function swallowGesture(e) {
  e.stopImmediatePropagation();
  const done = new AbortController();
  const eat = (ev) => {
    if (ev.type === 'pointerup' && ev.pointerId !== e.pointerId) return; // 조이스틱을 쥔 다른 손가락은 그대로 둔다
    ev.stopImmediatePropagation();
    if (ev.type !== 'click') return;
    ev.preventDefault();
    done.abort();
  };
  for (const type of GESTURE) window.addEventListener(type, eat, { capture: true, signal: done.signal, passive: false });
  // 끌거나 길게 눌러 click이 오지 않으면 다음 누름부터는 삼키지 않는다
  window.addEventListener('pointerdown', () => done.abort(), { capture: true, signal: done.signal });
}

/** 모든 창이 같이 쓰는 ✕ 단추 (36×36, 손가락 40×40. 모양은 style.css .x-close) */
export const closeButton = (attrs) => `<button type="button" class="x-close" ${attrs} aria-label="닫기" title="닫기 (Esc)">✕</button>`;
