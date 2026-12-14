import { WEAPONS } from '../data/weapons.js';
import { RELICS } from '../data/relics.js';
import { MASTERY, MASTERY_PER_LEVEL } from '../data/mastery.js';
import { PASSIVE_SHARDS_PER_SEC, RARITIES, SUMMON } from '../data/balance.js';
import { RARITY_VIEW, WEAPON_COLORS, cssColor } from './theme.js';

const TOAST_MS = 3000;
const MAX_TOASTS = 3;
const CARD_GUARD_MS = 350; // 연타하던 손이 유물을 잘못 고르지 않게 잠깐 막는다
const RESET_CONFIRM_MS = 4000;

const $ = (id) => document.getElementById(id);
const weaponColor = (id) => cssColor(WEAPON_COLORS[id]);

/** 화면 위아래 UI와 모달 (HTML). 상태를 읽어 표시하고, 버튼은 콜백만 호출한다 */
export class HudView {
  constructor({ onSummon, onBuyRelic, onChooseRelic, onRestart, onResetMastery }) {
    this.onChooseRelic = onChooseRelic;
    this.onResetMastery = onResetMastery;
    this.shownOffer = null;
    this.shownRelics = 0;
    this.mastery = null;
    for (const id of ['result', 'relic-modal', 'mastery-modal']) $(id).hidden = true;
    $('relics').replaceChildren();
    $('toasts').replaceChildren();
    $('hint').classList.remove('gone');
    $('income').textContent = `+${PASSIVE_SHARDS_PER_SEC}/초`;

    this.summonButtons = [[$('summon-one'), 1], [$('summon-many'), SUMMON.batch]];
    for (const [button, count] of this.summonButtons) {
      button.querySelector('.cost').textContent = SUMMON.cost * count;
      button.onclick = () => onSummon(count);
    }
    $('summon-many').querySelector('b').textContent = `×${SUMMON.batch} 소환`;
    $('summon-one').title = oddsText();
    $('buy-relic').onclick = onBuyRelic;
    $('restart').onclick = onRestart;
    $('mastery-open').onclick = () => this._openMastery();
    $('mastery-close').onclick = () => this._closeMastery();
    $('mastery-modal').onkeydown = (e) => {
      if (e.key === 'Escape') this._closeMastery();
    };
    $('mastery-reset').onclick = () => this._askReset();

    this.chips = Object.values(WEAPONS).map(({ id, name }) => {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.style.setProperty('--weapon', weaponColor(id));
      chip.innerHTML = `<b>${name}</b><span class="count"></span><small></small><span class="bar"><i></i></span>`;
      const part = (selector) => chip.querySelector(selector);
      return { id, chip, count: part('.count'), level: part('small'), fill: part('i') };
    });
    $('mastery-open').replaceChildren(...this.chips.map((c) => c.chip));
  }

  /** 숙련도 창을 보는 동안에는 게임을 멈춘다 */
  get isMasteryOpen() {
    return !$('mastery-modal').hidden;
  }

  update(state) {
    this.mastery = state.mastery;
    setText($('shards'), state.shards);
    setText($('units'), state.units.length);
    for (const [button, count] of this.summonButtons) setDisabled(button, !state.canSummon(count));
    setText($('relic-cost'), state.relicCost);
    setDisabled($('buy-relic'), !state.canBuyRelic());

    const crowd = {};
    for (const u of state.units) crowd[u.weapon.id] = (crowd[u.weapon.id] ?? 0) + 1;
    for (const { id, count, level, fill } of this.chips) {
      const info = state.mastery.info(id);
      setText(count, `${crowd[id] ?? 0}명`);
      setText(level, `숙련 Lv.${info.level}`);
      const width = `${Math.floor(info.ratio * 100)}%`;
      if (fill.style.width !== width) fill.style.width = width;
    }
    if (state.relicOffer !== this.shownOffer) this._showOffer(state);
    if (state.relics.length !== this.shownRelics) this._showRelics(state.relics);
  }

  // ── 유물 ─────────────────────────────────────────────

  _showOffer({ relicOffer, offerIsFree, relics }) {
    this.shownOffer = relicOffer;
    $('relic-modal').hidden = !relicOffer;
    if (!relicOffer) return;
    $('relic-title').textContent = offerIsFree ? '묻힌 유물 발견! 하나를 고르세요' : '유물 뽑기! 하나를 고르세요';
    const openedAt = performance.now();
    $('relic-cards').replaceChildren(...relicOffer.map((id) => {
      const { name, desc, weapon } = RELICS[id];
      const owned = relics.filter((r) => r === id).length;
      const card = document.createElement('button');
      card.type = 'button';
      if (weapon) card.style.setProperty('--weapon', weaponColor(weapon));
      card.innerHTML = `<small>${weapon ? WEAPONS[weapon].name : '전체'}${owned ? ` · 보유 ×${owned}` : ''}</small>`
        + `<b>${name}</b><span>${desc}</span>`;
      card.onclick = () => {
        if (performance.now() - openedAt > CARD_GUARD_MS) this.onChooseRelic(id);
      };
      return card;
    }));
    $('relic-modal').focus();
  }

  _showRelics(relics) {
    this.shownRelics = relics.length;
    $('relics').replaceChildren(...[...new Set(relics)].map((id) => {
      const stacks = relics.filter((r) => r === id).length;
      const badge = document.createElement('li');
      badge.textContent = stacks > 1 ? `${RELICS[id].name} ×${stacks}` : RELICS[id].name;
      badge.title = `${RELICS[id].desc}${stacks > 1 ? ` (${stacks}번 중첩)` : ''}`;
      return badge;
    }));
  }

  // ── 숙련도 창 ────────────────────────────────────────

  _openMastery() {
    if (!this.mastery || !$('result').hidden || !$('relic-modal').hidden) return;
    this._cancelReset();
    this._renderMastery();
    $('mastery-modal').hidden = false;
    $('mastery-close').focus({ preventScroll: true });
    $('mastery-modal').scrollTop = 0;
  }

  _closeMastery() {
    this._cancelReset();
    $('mastery-modal').hidden = true;
    $('mastery-open').focus();
  }

  _renderMastery() {
    $('mastery-list').innerHTML = Object.values(WEAPONS).map(({ id, name }) => {
      const { count, level, maxLevel, next, ratio } = this.mastery.info(id);
      const { metric, milestones } = MASTERY[id];
      const unit = metric === 'blocks' ? '파괴 블록' : '몬스터 타격';
      const damage = Math.round(MASTERY_PER_LEVEL.damagePct * level * 100);
      const interval = ((1 - MASTERY_PER_LEVEL.attackIntervalMul ** level) * 100).toFixed(1);
      const rows = Object.entries(milestones)
        .map(([need, { text }]) => `<li class="${level >= need ? 'on' : ''}"><b>Lv.${need}</b> ${text}</li>`).join('');
      return `<article style="--weapon:${weaponColor(id)}">
        <h3>${name} <span>Lv.${level}/${maxLevel}</span></h3>
        <p>${unit} ${count.toLocaleString()}${next ? ` / ${next.toLocaleString()}` : ' (최고 레벨)'}</p>
        <span class="bar"><i style="width:${Math.floor(ratio * 100)}%"></i></span>
        <p>피해 +${damage}%, 공격 간격 -${interval}%</p>
        <ul>${rows}</ul>
      </article>`;
    }).join('');
  }

  /** 되돌릴 수 없으므로 한 번 더 눌러야 지운다 */
  _askReset() {
    const button = $('mastery-reset');
    if (!button.classList.contains('armed')) {
      button.classList.add('armed');
      button.textContent = '한 번 더 누르면 영구 삭제됩니다';
      this.resetTimer = setTimeout(() => this._cancelReset(), RESET_CONFIRM_MS);
      return;
    }
    this._cancelReset();
    this.onResetMastery();
    this._renderMastery();
  }

  _cancelReset() {
    clearTimeout(this.resetTimer);
    $('mastery-reset').classList.remove('armed');
    $('mastery-reset').textContent = '숙련도 기록 초기화 (테스트용)';
  }

  // ── 알림과 결과 ──────────────────────────────────────

  toastMastery({ weaponId, level, text }) {
    this._toast(weaponColor(weaponId), `${WEAPONS[weaponId].name} 숙련 Lv.${level}`, text ?? '피해와 공격 속도 증가');
  }

  toastUnit({ rarity, weapon }) {
    this._toast(cssColor(RARITY_VIEW[rarity - 1].color), `${RARITIES[rarity - 1].name} 등장!`, `${weapon.name} 소인`);
  }

  /** 잠깐 떴다 사라지는 알림 */
  _toast(color, title, text) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.style.setProperty('--weapon', color);
    toast.innerHTML = `<b>${title}</b> ${text}`;
    $('toasts').append(toast);
    while ($('toasts').children.length > MAX_TOASTS) $('toasts').firstChild.remove();
    setTimeout(() => toast.remove(), TOAST_MS);
  }

  hideHint() {
    $('hint').classList.add('gone');
  }

  showResult(state) {
    const won = state.result === 'clear';
    $('mastery-modal').hidden = true;
    $('result').classList.toggle('defeat', !won);
    $('result-title').textContent = won ? '해체 완료!' : '해체단 전멸';
    $('result-lead').textContent = won
      ? `소인 ${state.units.length}명이 살아남았습니다`
      : '소인도, 새로 부를 파편도 없습니다. 숙련도는 그대로 남아 있습니다';
    const stats = [
      [won ? '걸린 시간' : '생존 시간', formatTime(state.elapsedMs)],
      ['파괴 블록', state.blocksDestroyed],
      ['처치 몬스터', state.monstersKilled],
    ];
    $('result-stats').innerHTML = stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    $('restart').textContent = won ? '새 덩어리 부수기' : '다시 도전하기';
    $('result').hidden = false;
    $('restart').focus();
  }
}

/** 소환 버튼에 마우스를 올렸을 때의 기본 확률 안내 */
function oddsText() {
  const total = Object.values(WEAPONS).reduce((sum, w) => sum + w.summonWeight, 0);
  const weapons = Object.values(WEAPONS).map((w) => `${w.name} ${Math.round((w.summonWeight / total) * 100)}%`);
  const rarities = RARITIES.map((r) => `${r.name} ${Math.round(r.chance * 100)}%`);
  return `${weapons.join(', ')}\n기본 희귀도: ${rarities.join(', ')}`;
}

function formatTime(ms) {
  const sec = Math.round(ms / 1000);
  return sec >= 60 ? `${Math.floor(sec / 60)}분 ${sec % 60}초` : `${sec}초`;
}

function setText(el, value) {
  const text = String(value);
  if (el.textContent !== text) el.textContent = text;
}

function setDisabled(button, disabled) {
  if (button.disabled !== disabled) button.disabled = disabled;
}
