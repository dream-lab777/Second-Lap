import { uiCss, uiUrl } from './assetLoader.js';
import { AmbientFx } from './AmbientFx.js';

const $ = (id) => document.getElementById(id);
const LEAVE_MS = 520; // 로비로 넘어가는 시간 (style.css의 .title.leaving과 같게)

/**
 * 타이틀 화면 (MVP 6C). 접속할 때 한 번 로비 위에 덮어 보여 준다.
 * 설정·저장 슬롯은 로비와 같은 창을 쓴다. 첫 누름에서 SoundManager가 오디오를 켠다
 */
export class TitleView {
  /** @param onStart 시작을 눌렀을 때 (false를 돌려주면 로비로 가지 않고 제목 화면을 둔다: 새 게임은 바로 전투로), onSettings(slots) 설정 창 열기 (slots면 저장 슬롯 쪽) */
  constructor({ onStart, onSettings }) {
    this.root = $('title');
    this.fx = new AmbientFx($('title-fx'));
    this.root.style.setProperty('--bg', uiCss('bg_title'));
    const logo = uiUrl('logo');
    const image = $('title-logo');
    image.hidden = !logo;
    $('title-text').classList.toggle('sr-only', !!logo);
    if (logo) {
      image.src = logo;
      image.onerror = () => { // 로고를 못 읽으면 글자 제목
        image.hidden = true;
        $('title-text').classList.remove('sr-only');
      };
    }
    $('title-start').onclick = async () => {
      if (this.starting || this.root.classList.contains('leaving')) return;
      this.starting = true;
      const toLobby = await onStart();
      this.starting = false;
      if (toLobby && this.isOpen) this._leave();
    };
    $('title-slots').onclick = () => onSettings(true);
    $('title-settings').onclick = () => onSettings(false);
  }

  get isOpen() {
    return !this.root.hidden;
  }

  open(summary) {
    this.root.hidden = false;
    this.root.classList.remove('leaving');
    this._inert(true);
    this.render(summary);
    this.fx.start();
    $('title-start').focus({ preventScroll: true });
  }

  /** @param summary { fresh, best, depth, heroLevel, items } 진행 요약 */
  render({ fresh, best, depth, heroLevel, items }) {
    $('title-start').querySelector('b').textContent = fresh ? '모험 시작' : '이어하기';
    $('title-start').querySelector('small').textContent = fresh
      ? '소인들을 이끌고 거대한 덩어리를 해체하세요'
      : `최고 스테이지 ${best} · 심연 ${depth}m · 영웅 Lv ${heroLevel} · 장비 ${items}개`;
  }

  /** 품질을 바꾼 뒤 배경 움직임을 다시 맞춘다 */
  refreshFx() {
    if (this.isOpen) this.fx.start();
  }

  _leave() {
    this._inert(false);
    this.root.classList.add('leaving');
    this.timer = setTimeout(() => this.close(), LEAVE_MS);
  }

  close() {
    clearTimeout(this.timer);
    this.fx.stop();
    this._inert(false);
    this.root.hidden = true;
  }

  /** 타이틀이 덮고 있는 동안 뒤의 로비는 키보드로도 닿지 않게 */
  _inert(on) {
    for (const el of document.querySelectorAll('#lobby > .lobby-bar, #lobby-tabs, #lobby-body')) el.inert = on;
  }
}
