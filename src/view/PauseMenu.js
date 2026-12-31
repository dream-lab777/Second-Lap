// 7E-1 일시정지 창: 원정·토벌전·딜 측정·심연이 같이 쓴다. 설정은 같은 상자 안에서 넘어갔다가 ESC·✕로 돌아온다
import { audioPatch, audioSettingsHtml, creditsHtml, replayGuide, switchesHtml } from './settingsHtml.js';
import { closeButton, wireOverlayDismiss } from './overlayDismiss.js';

export class PauseMenu {
  /**
   * @param buttons [{ id, label, sub?, cls? }] 위에서부터. id 'resume'은 닫기, 'settings'는 설정 화면
   * @param settings { audio(), onAudio(patch), switches(), onSwitch(key), onGuide() }
   * @param onPick (id) 나머지 단추, onClose 창이 닫힐 때
   */
  constructor({ buttons, settings, onPick, onClose }) {
    Object.assign(this, { buttons, settings, onPick, onClose });
    this.root = document.createElement('section');
    this.root.id = 'pause-menu';
    this.root.className = 'overlay';
    this.root.hidden = true;
    for (const [k, v] of Object.entries({ role: 'dialog', 'aria-modal': 'true', 'aria-label': '일시정지' })) this.root.setAttribute(k, v);
    this.root.onclick = (e) => this._click(e);
    document.body.append(this.root);
  }

  get isOpen() {
    return !this.root.hidden;
  }

  open() {
    this.root.hidden = false;
    this._main();
    wireOverlayDismiss(this.root, () => this.back());
  }

  /** ✕·바깥·ESC: 설정 화면이면 앞 화면으로, 아니면 이어서 하기 */
  back() {
    if (this.view === 'settings') this._main('settings');
    else this.close();
  }

  close() {
    if (!this.isOpen) return;
    this.root.hidden = true;
    this.onClose();
  }

  destroy() {
    this.root.dismiss?.abort();
    this.root.remove();
  }

  _show(view, title, body) {
    this.view = view;
    this.root.innerHTML = `<div class="overlay-box confirm pause-box"><header class="box-head"><h2>${title}</h2>${closeButton('data-pause="back"')}</header>${body}</div>`;
  }

  _main(focus = 'resume') {
    this._show('main', '일시정지', `<div class="pause-list">${this.buttons.map(({ id, label, sub = '', cls = '' }) => `<button type="button" class="${cls}" data-pause="${id}">${label}${sub ? `<small>${sub}</small>` : ''}</button>`).join('')}</div>`);
    this.root.querySelector(`[data-pause="${focus}"]`)?.focus({ preventScroll: true });
  }

  _settings() {
    const { audio, switches } = this.settings;
    this._show('settings', '설정', `<div class="set-scroll"><div class="pause-audio">${audioSettingsHtml(audio())}</div><div class="switches">${switchesHtml(switches())}</div>${creditsHtml()}</div>`);
  }

  _click(e) {
    const { pause } = e.target.closest('[data-pause]')?.dataset ?? {};
    if (pause === 'back') return this.back();
    if (pause === 'resume') return this.close();
    if (pause === 'settings') return this._settings();
    if (pause) {
      this.close();
      return this.onPick(pause);
    }
    const patch = audioPatch(e.target, this.settings.audio());
    if (patch) {
      this.settings.onAudio(patch);
      this.root.querySelector('.pause-audio').innerHTML = audioSettingsHtml(this.settings.audio());
      return undefined;
    }
    const sw = e.target.closest('[data-switch]');
    if (sw) {
      sw.setAttribute('aria-checked', String(this.settings.onSwitch(sw.dataset.switch)[sw.dataset.switch]));
      return undefined;
    }
    const guide = e.target.closest('[data-guide-replay]');
    if (guide) replayGuide(guide, this.settings.onGuide);
    return undefined;
  }
}
