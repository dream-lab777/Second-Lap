import { MATERIALS } from '../data/materials.js';
import { FORGE_RITUAL } from '../data/forge.js';
import {
  startCraftRitual, startEnhanceRitual, stepRitual, ritualDone, ritualLeft, ritualProgress,
} from '../core/forgeRitual.js';
import { craftItem, enhanceItem } from '../core/commands.js';
import { recipeOf } from '../core/forgeLogic.js';
import { FORGE_VIEW } from './theme.js';
import { forgeArt } from './forgeArt.js';
import { materialIcon } from './LootView.js';

const $ = (id) => document.getElementById(id);
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * 체험형 대장간 (MVP 4.5B). 로비의 [제작]·[강화] 버튼이 이 창을 연다.
 * - 제작: 재료 칩을 누르거나 끌어서 화로에 넣고 → 화로를 눌러 불을 지피면 → 녹인 뒤 제작 명령
 * - 강화: 모루를 세 번 두드리면 (깡깡깡) → 강화 명령 → 띠링(성공) / 퍽(실패)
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
    this.drag = null;
    this.root.onclick = (e) => this._click(e);
    this.root.onkeydown = (e) => {
      if (e.key === 'Escape' && !this.sending) this.close();
    };
    this.root.addEventListener('pointerdown', (e) => this._dragStart(e));
    this.root.addEventListener('pointermove', (e) => this._dragMove(e));
    this.root.addEventListener('pointerup', (e) => this._dragEnd(e));
    this.root.addEventListener('pointercancel', () => this._dragCancel());
  }

  get isOpen() {
    return !this.root.hidden;
  }

  /** @param recipe 제작할 레시피 (id, name, cost) @param title 창 제목 */
  openCraft(recipe, title) {
    this._reset();
    this.ritual = startCraftRitual(recipe.cost);
    this.finish = () => this.send(craftItem(recipe.id));
    const art = forgeArt();
    $('ritual-title').textContent = title;
    $('ritual-stage').className = 'ritual-stage furnace-stage';
    $('ritual-stage').innerHTML = `<button type="button" id="ritual-furnace" class="furnace" data-r="ignite" aria-label="화로 (재료를 다 넣으면 눌러서 불 지피기)">
      <img src="${art.furnace}" alt="" draggable="false" />
      <img class="fire a" src="${art.fireA}" alt="" draggable="false" /><img class="fire b" src="${art.fireB}" alt="" draggable="false" />
    </button>`;
    $('ritual-tray').innerHTML = Object.entries(recipe.cost).map(([id, n]) => `<button type="button" class="feed-chip" data-r="feed" data-id="${id}">
      ${materialIcon(id)}<span>${MATERIALS[id].name}</span><b>×${n}</b></button>`).join('');
    this._show();
  }

  /** @param item 강화할 장비 @param title 창 제목 @param again 결과 뒤 [한 번 더]를 누르면 부를 함수 (없으면 버튼 없음) */
  openEnhance(item, title, again = null) {
    this._reset();
    this.ritual = startEnhanceRitual();
    this.finish = () => this.send(enhanceItem(item.id));
    this.again = again;
    const art = forgeArt();
    $('ritual-title').textContent = title;
    $('ritual-stage').className = 'ritual-stage anvil-stage';
    $('ritual-stage').innerHTML = `<button type="button" id="ritual-anvil" class="anvil" data-r="hit" aria-label="모루 두드리기">
      <img class="hammer" src="${art.hammer}" alt="" draggable="false" />
      <span class="blade" aria-hidden="true"></span>
      <img class="anvil-img" src="${art.anvil}" alt="" draggable="false" />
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
    clearInterval(this.smelter);
    this._dragCancel();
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
    this._update();
    (this.root.querySelector('.feed-chip, #ritual-anvil') ?? this.root.querySelector('button')).focus();
  }

  /** 안내 문구, 진행 막대, 버튼을 지금 상태에 맞춘다 */
  _update(result = null) {
    const r = this.ritual;
    $('ritual-fill').style.width = `${Math.round(ritualProgress(r) * 100)}%`;
    let guide;
    if (result) guide = '';
    else if (r.kind === 'enhance') guide = r.phase === 'done' ? '…' : `모루를 두드리세요 (${r.hits}/${r.config.anvilHits}) · 클릭, 터치, 스페이스`;
    else if (r.phase === 'feed') guide = `재료를 눌러서, 또는 끌어다가 화로에 넣으세요 (남은 ${ritualLeft(r).length}종)`;
    else if (r.phase === 'fire') guide = '화로를 눌러 불을 지피세요';
    else guide = '녹이는 중…';
    $('ritual-guide').textContent = guide;
    const furnace = $('ritual-furnace');
    furnace?.classList.toggle('ready', r.phase === 'fire');
    furnace?.classList.toggle('lit', r.phase === 'smelt' || (r.phase === 'done' && !result));
    const buttons = [];
    if (result) {
      if (this.again && result.ok) buttons.push('<button type="button" class="primary" data-r="again">한 번 더</button>');
      buttons.push(`<button type="button" class="${buttons.length ? '' : 'primary'}" data-r="close">확인</button>`);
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
    if (this.dragJustEnded) {
      this.dragJustEnded = false;
      if (el.dataset.r === 'feed') return;
    }
    switch (el.dataset.r) {
      case 'feed': return this._feed(el.dataset.id, el);
      case 'ignite': return this._ignite();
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
      clearInterval(this.smelter);
      if (event.skipped) this._complete();
      else this._later(this.ritual.kind === 'enhance' ? FORGE_VIEW.revealMs : 0, () => this._complete());
    }
    return event;
  }

  _feed(id, chip, from = null) {
    const event = this._step({ type: 'feed', id });
    if (!event) return;
    this.sfx('feed');
    chip.classList.add('fed');
    chip.disabled = true;
    this._flyToFurnace(chip, from);
    if (event.left === 0) $('ritual-furnace').focus();
    else this.root.querySelector('.feed-chip:not(.fed)')?.focus();
  }

  /** 재료 칩 복제본이 화로 입구로 날아 들어간다 */
  _flyToFurnace(chip, from) {
    const furnace = $('ritual-furnace');
    if (calm || !furnace) return;
    const start = from ?? chip.getBoundingClientRect();
    const end = furnace.getBoundingClientRect();
    const ghost = chip.cloneNode(true);
    ghost.classList.add('feed-ghost');
    Object.assign(ghost.style, { left: `${start.left}px`, top: `${start.top}px`, width: `${start.width}px` });
    document.body.append(ghost);
    const dx = end.left + end.width / 2 - (start.left + start.width / 2);
    const dy = end.top + end.height * 0.68 - (start.top + start.height / 2);
    ghost.animate([
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy - 60}px) scale(0.8)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0.2 },
    ], { duration: 380, easing: 'steps(8)' }).onfinish = () => {
      ghost.remove();
      furnace.classList.remove('gulp');
      void furnace.offsetWidth; // 애니메이션 다시 시작
      furnace.classList.add('gulp');
    };
  }

  _ignite() {
    if (!this._step({ type: 'ignite' })) {
      if (this.ritual.phase === 'feed') this._shake($('ritual-furnace'));
      return;
    }
    this.sfx('ignite');
    clearInterval(this.smelter);
    this.smelter = setInterval(() => this._step({ type: 'tick', ms: FORGE_VIEW.tickMs }), FORGE_VIEW.tickMs);
  }

  _hit() {
    const now = performance.now();
    if (now - this.lastHitMs < FORGE_VIEW.hitCooldownMs) return;
    this.lastHitMs = now;
    const event = this._step({ type: 'hit' });
    if (!event) return;
    this.sfx(`clang${Math.min(3, event.n)}`);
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

  _shake(el) {
    el.classList.remove('nope');
    void el.offsetWidth;
    el.classList.add('nope');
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
    if (e.type === 'crafted') {
      const sockets = e.item.sockets ? ` · 소켓 ${e.item.sockets.length}개` : '';
      box.innerHTML = `<b>${e.discovered ? '새 조합 발견! ' : ''}완성!</b><span>${recipeOf(e.item).name}${sockets}</span>`;
      box.className = `ritual-result ${e.item.sockets?.length === 3 ? 'great' : 'success'}`;
      $('ritual-furnace')?.classList.add('done');
    } else if (e.type === 'enhanced') {
      const anvil = $('ritual-anvil');
      const word = e.result === 'fail' ? '퍽!' : '띠링!';
      const text = { great: `대성공! +${e.from} → +${e.to}`, success: `강화 성공 +${e.from} → +${e.to}`, fail: '강화 실패 (장비는 무사합니다)' }[e.result];
      box.innerHTML = `<b>${word}</b><span>${text}</span>`;
      box.className = `ritual-result ${e.result}`;
      anvil?.classList.add(e.result === 'fail' ? 'failed' : 'shined');
      if (anvil) this._bubble(word, anvil, e.result === 'fail' ? 'fail' : 'gold');
      if (anvil && e.result !== 'fail') this._sparks(anvil.querySelector('.sparks'), 3);
    }
    this._update(result);
  }

  // ── 끌어 넣기 (마우스·터치 공통, 포인터 이벤트) ─────────

  _dragStart(e) {
    const chip = e.target.closest('.feed-chip');
    if (!chip || chip.disabled || this.ritual?.phase !== 'feed') return;
    this.drag = { chip, id: chip.dataset.id, x: e.clientX, y: e.clientY, ghost: null, pointer: e.pointerId };
    chip.setPointerCapture?.(e.pointerId);
  }

  _dragMove(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < FORGE_VIEW.dragPx) return;
      const rect = d.chip.getBoundingClientRect();
      d.ghost = d.chip.cloneNode(true);
      d.ghost.classList.add('feed-ghost', 'held');
      d.ghost.style.width = `${rect.width}px`;
      d.offset = { x: d.x - rect.left, y: d.y - rect.top };
      document.body.append(d.ghost);
      d.chip.classList.add('lifted');
    }
    d.ghost.style.left = `${e.clientX - d.offset.x}px`;
    d.ghost.style.top = `${e.clientY - d.offset.y}px`;
    $('ritual-furnace')?.classList.toggle('hover', this._overFurnace(e));
  }

  _dragEnd(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    if (d.ghost) {
      this.dragJustEnded = true; // 끌기가 끝난 직후 따라오는 click은 무시 (따라오지 않을 수도 있어 곧 푼다)
      setTimeout(() => { this.dragJustEnded = false; }, 0);
      const from = d.ghost.getBoundingClientRect();
      const over = this._overFurnace(e);
      this._dragCancel();
      if (over) this._feed(d.id, d.chip, from);
    } else {
      this._dragCancel();
    }
  }

  _dragCancel() {
    const d = this.drag;
    if (!d) return;
    d.ghost?.remove();
    d.chip.classList.remove('lifted');
    $('ritual-furnace')?.classList.remove('hover');
    this.drag = null;
  }

  _overFurnace(e) {
    const rect = $('ritual-furnace')?.getBoundingClientRect();
    return !!rect && e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
  }
}
