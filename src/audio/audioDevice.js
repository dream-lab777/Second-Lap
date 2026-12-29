// 6X 오디오 장치 하나. 효과음(SoundManager)과 배경음(bgmPlayer)이 같이 쓴다.
// 브라우저는 사용자가 한 번 누르거나 키를 쳐야 소리를 허락하므로 그때 만들고(iOS 포함) 깨운다. 화면이 가려지면 통째로 멈춘다
const GESTURES = ['pointerdown', 'touchend', 'keydown']; // iOS 옛 버전은 touchend에서만 허락한다

export class AudioDevice {
  /** @param win 시험용으로 바꿔 끼울 수 있는 window */
  constructor(win = globalThis.window) {
    this.win = win;
    this.ctx = null;
    this.waiting = []; // 장치가 켜지면 부를 함수
    this.hidden = false;
    if (!win) return;
    for (const type of GESTURES) win.addEventListener(type, () => this.unlock(), { passive: true, capture: true });
    const doc = win.document;
    doc?.addEventListener('visibilitychange', () => this.setHidden(doc.visibilityState === 'hidden'));
    win.addEventListener('pagehide', () => this.setHidden(true));
    win.addEventListener('pageshow', () => this.setHidden(doc?.visibilityState === 'hidden'));
  }

  /** 장치가 켜졌으면 바로, 아니면 켜지는 순간 부른다 */
  whenReady(fn) {
    if (this.ctx) fn(this.ctx);
    else this.waiting.push(fn);
  }

  unlock() {
    if (this.hidden) return;
    if (this.ctx) {
      if (this.ctx.state !== 'running') this._try('resume'); // suspended, iOS의 interrupted(전화)
      return;
    }
    const Ctx = this.win.AudioContext ?? this.win.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    if (this.ctx.state === 'suspended') this._try('resume');
    for (const fn of this.waiting.splice(0)) fn(this.ctx);
  }

  /** 백그라운드로 가면 멈추고, 돌아오면 이어서 튼다 */
  setHidden(hidden) {
    if (hidden === this.hidden) return;
    this.hidden = hidden;
    if (this.ctx) this._try(hidden ? 'suspend' : 'resume');
  }

  /** 브라우저가 거절해도 (손가락이 필요할 때 등) 콘솔 오류로 새지 않게 한다. 다음 누름에서 다시 깨운다 */
  _try(method) {
    this.ctx[method]()?.catch?.(() => {});
  }
}

export const audioDevice = new AudioDevice();
