import { vibrate } from './feel.js';
import { wireOverlayDismiss } from './overlayDismiss.js';
import { FORGE_RITUAL } from '../data/forge.js';
import { startEnhanceRitual, stepRitual, ritualDone, ritualProgress } from '../core/forgeRitual.js';
import { enhanceItem } from '../core/commands.js';
import { FORGE_VIEW } from './theme.js';
import { forgeArt } from './forgeArt.js';
import { iconUrl } from './assetLoader.js';

const $ = (id) => document.getElementById(id);
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * 체험형 대장간 (MVP 4.5B). 로비의 [강화] 버튼이 이 창을 연다 (6H: 화로 제작은 없앴다).
 * 모루를 세 번 두드리면 (깡깡깡) → 강화 명령 → 띠링(성공) / 퍽(실패)
 * 진행 규칙은 core/forgeRitual.js, 판정은 기존 대장간 명령 그대로다. 결과가 나오기 전에 닫으면 재료를 쓰지 않는다
 */
export class ForgeRitualView {
  /**
   * @param send (command) → 대장간 명령 결과 { ok, event, reason }
   * @param sfx (name) → 효과음
   */
  constructor({ send, sfx }) {
    this.send = send;
    this.sfx = sfx;
    this.root = $('forge-ritual');
    this.ritual = null;
    this.timers = new Set();
    this.root.onclick = (e) => this._click(e);
  }

  get isOpen() {
    return !this.root.hidden;
  }

  /** @param item 강화할 장비 { id, level, picture 도트 HTML, color 등급 색 } (무기·부적·방어구 공용) @param title 창 제목 @param again 결과 뒤 [한 번 더]를 누르면 부를 함수 (없으면 버튼 없음) */
  openEnhance(item, title, again = null) {
    this._reset();
    this.ritual = startEnhanceRitual();
    this.finish = () => this.send(enhanceItem(item.id));
    this.again = again;
    const [idle, hit] = [iconUrl('forge_anvil'), iconUrl('forge_anvil_hit')]; // 7H 그림. 없으면 코드 도트
    const art = idle && hit ? null : forgeArt();
    $('ritual-title').textContent = title;
    $('ritual-stage').className = 'ritual-stage anvil-stage';
    $('ritual-stage').innerHTML = `<button type="button" id="ritual-anvil" class="anvil${art ? '' : ' drawn'}" data-r="hit" aria-label="모루 두드리기">
      ${art ? `<img class="hammer" src="${art.hammer}" alt="" draggable="false" />` : ''}
      <img class="anvil-img" src="${art?.anvil ?? idle}" alt="" draggable="false" />
      ${art ? '' : `<img class="anvil-img hit" src="${hit}" alt="" draggable="false" />`}
      <span class="work" style="--tier:${item.color}" aria-hidden="true">${item.picture}<em>+${item.level}</em></span>
      <span class="sparks" aria-hidden="true"></span>
    </button>`;
    $('ritual-tray').innerHTML = '';
    this._show();
  }

  close() {
    this._reset();
    this.root.hidden = true;
    this.onClose?.();
  }

  // ── 내부 ─────────────────────────────────────────────

  _reset() {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.sending = false;
    this.lastHitMs = -Infinity;
    this.again = null;
    $('ritual-result').textContent = '';
    $('ritual-result').className = 'ritual-result';
  }

  _later(ms, fn) {
    const t = setTimeout(() => {
      this.timers.delete(t);
      fn();
    }, ms);
    this.timers.add(t);
  }

  _show() {
    this.root.hidden = false;
    wireOverlayDismiss(this.root, () => {
      if (!this.sending) this.close(); // 결과를 보내는 짧은 순간에는 닫지 않는다
    });
    this._update();
    $('ritual-anvil').focus();
  }

  /** 안내 문구, 진행 막대, 버튼을 지금 상태에 맞춘다 */
  _update(result = null) {
    const r = this.ritual;
    $('ritual-fill').style.width = `${Math.round(ritualProgress(r) * 100)}%`;
    $('ritual-guide').textContent = result ? '' : ritualDone(r) ? '…' : `모루를 두드리세요 (${r.hits}/${r.config.anvilHits}) · 클릭, 터치, 스페이스`;
    const buttons = [];
    if (result) {
      if (this.again && result.ok) buttons.push('<button type="button" class="primary" data-r="again">한 번 더</button>');
      buttons.push(`<button type="button" class="${buttons.length ? '' : 'pos'}" data-r="close">확인</button>`);
    } else {
      if (FORGE_RITUAL.skip && !ritualDone(r)) buttons.push('<button type="button" data-r="skip" title="연출을 건너뛰고 바로 결과">바로 결과</button>');
      buttons.push('<button type="button" data-r="close">취소</button>');
    }
    $('ritual-buttons').innerHTML = buttons.join('');
    if (result) $('ritual-buttons').querySelector('button').focus();
  }

  _click(e) {
    const el = e.target.closest('[data-r]');
    if (!el || this.sending) return;
    switch (el.dataset.r) {
      case 'hit': return this._hit();
      case 'skip': return this._step({ type: 'skip' });
      case 'again': return this.again?.();
      case 'close': return this.close();
      default: return undefined;
    }
  }

  /** core에 행동을 넘기고 결과 이벤트를 연출로 바꾼다 */
  _step(action) {
    const { ritual, event } = stepRitual(this.ritual, action);
    this.ritual = ritual;
    if (!event) return null;
    this._update();
    if (ritualDone(ritual)) {
      if (event.skipped) this._complete();
      else this._later(FORGE_VIEW.revealMs, () => this._complete());
    }
    return event;
  }

  _hit() {
    const now = performance.now();
    if (now - this.lastHitMs < FORGE_VIEW.hitCooldownMs) return;
    this.lastHitMs = now;
    const event = this._step({ type: 'hit' });
    if (!event) return;
    this.sfx(`clang${Math.min(3, event.n)}`);
    vibrate('anvil');
    const anvil = $('ritual-anvil');
    anvil.classList.remove('strike');
    void anvil.offsetWidth;
    anvil.classList.add('strike');
    anvil.dataset.hits = String(event.n);
    this._sparks(anvil.querySelector('.sparks'), event.ready ? 2 : 1);
    this._bubble(event.ready ? '깡!!' : '깡!', anvil);
  }

  /** 모루 위로 튀는 불똥 (도트 네모) */
  _sparks(box, power) {
    if (calm) return;
    const n = FORGE_VIEW.sparks * power;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i');
      const ang = -Math.PI * (0.1 + Math.random() * 0.8);
      const dist = 30 + Math.random() * 50 * power;
      s.style.setProperty('--dx', `${Math.round(Math.cos(ang) * dist)}px`);
      s.style.setProperty('--dy', `${Math.round(Math.sin(ang) * dist)}px`);
      box.append(s);
      s.addEventListener('animationend', () => s.remove());
    }
  }

  /** 의성어 말풍선 (깡!, 띠링!, 퍽!) */
  _bubble(text, near, kind = '') {
    const b = document.createElement('span');
    b.className = `ritual-bubble ${kind}`;
    b.textContent = text;
    b.style.setProperty('--x', `${Math.round((Math.random() - 0.5) * 60)}px`);
    near.append(b);
    b.addEventListener('animationend', () => b.remove());
  }

  /** 의식이 끝났다: 실제 명령을 보내고 결과를 보여 준다 */
  _complete() {
    this.sending = true;
    const result = this.finish();
    this.sending = false;
    const box = $('ritual-result');
    if (!result.ok) {
      box.textContent = result.reason;
      box.className = 'ritual-result error';
      this._update(result);
      return;
    }
    const e = result.event;
    const anvil = $('ritual-anvil');
    const word = e.result === 'fail' ? '퍽!' : '띠링!';
    const text = { great: `대성공! +${e.from} → +${e.to}`, success: `강화 성공 +${e.from} → +${e.to}`, fail: '강화 실패 (장비는 무사합니다)' }[e.result];
    box.innerHTML = `<b>${word}</b><span>${text}</span>`;
    box.className = `ritual-result ${e.result}`;
    if (anvil) {
      anvil.classList.remove('strike');
      anvil.classList.add(e.result === 'fail' ? 'failed' : 'shined');
      anvil.querySelector('.work em').textContent = `+${e.to}`;
      this._bubble(word, anvil, e.result === 'fail' ? 'fail' : 'gold');
      if (e.result !== 'fail') this._sparks(anvil.querySelector('.sparks'), 3);
    }
    this._update(result);
  }
}
