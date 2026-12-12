import { WEAPONS } from '../data/weapons.js';
import { RELICS } from '../data/relics.js';
import { PASSIVE_SHARDS_PER_SEC } from '../data/balance.js';
import { WEAPON_COLORS, cssColor } from './theme.js';

const TOAST_MS = 3000;
const CARD_GUARD_MS = 350; // 연타하던 손이 유물을 잘못 고르지 않게 잠깐 막는다

const $ = (id) => document.getElementById(id);
const weaponColor = (id) => cssColor(WEAPON_COLORS[id]);

/** 화면 위아래 UI와 모달 (HTML). 상태를 읽어 표시하고, 버튼은 콜백만 호출한다 */
export class HudView {
  constructor({ onSummon, onRestart, onChooseRelic }) {
    this.onChooseRelic = onChooseRelic;
    this.shownOffer = null;
    this.shownRelics = 0;
    $('result').hidden = true;
    $('relic-modal').hidden = true;
    $('relics').replaceChildren();
    $('toasts').replaceChildren();
    $('hint').classList.remove('gone');
    $('income').textContent = `+${PASSIVE_SHARDS_PER_SEC}/초`;
    $('restart').onclick = onRestart;

    this.buttons = Object.values(WEAPONS).map((weapon) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.style.setProperty('--weapon', weaponColor(weapon.id));
      button.innerHTML = `<span class="row"><b>${weapon.name}</b><span class="cost">${weapon.cost}</span></span>`
        + '<small></small><span class="bar"><i></i></span>';
      button.onclick = () => onSummon(weapon.id);
      return { weapon, button, label: button.querySelector('small'), fill: button.querySelector('i'), shown: '' };
    });
    $('summon').replaceChildren(...this.buttons.map((b) => b.button));
  }

  update(state) {
    setText($('shards'), state.shards);
    setText($('units'), state.units.length);
    for (const entry of this.buttons) {
      const disabled = !state.canSummon(entry.weapon.id);
      if (entry.button.disabled !== disabled) entry.button.disabled = disabled;
      this._updateMastery(entry, state.mastery.info(entry.weapon.id));
    }
    if (state.relicOffer !== this.shownOffer) this._showOffer(state.relicOffer);
    if (state.relics.length !== this.shownRelics) this._showRelics(state.relics);
  }

  _updateMastery(entry, { count, next }) {
    const text = next ? `숙련 ${count}/${next.need}` : '숙련 최고';
    if (entry.shown === text) return;
    entry.shown = text;
    entry.label.textContent = text;
    entry.fill.style.width = next ? `${(count / next.need) * 100}%` : '100%';
    const { name, desc, cost } = entry.weapon;
    entry.button.title = next ? `${desc}\n다음 숙련: ${next.text}` : desc;
    entry.button.setAttribute('aria-label', `${name} 소환, 파편 ${cost}개, ${desc}, ${text}`);
  }

  _showOffer(offer) {
    this.shownOffer = offer;
    $('relic-modal').hidden = !offer;
    if (!offer) return;
    const openedAt = performance.now();
    $('relic-cards').replaceChildren(...offer.map((id) => {
      const { name, desc, weapon } = RELICS[id];
      const card = document.createElement('button');
      card.type = 'button';
      if (weapon) card.style.setProperty('--weapon', weaponColor(weapon));
      card.innerHTML = `<small>${weapon ? WEAPONS[weapon].name : '전체'}</small><b>${name}</b><span>${desc}</span>`;
      card.onclick = () => {
        if (performance.now() - openedAt > CARD_GUARD_MS) this.onChooseRelic(id);
      };
      return card;
    }));
    $('relic-modal').focus();
  }

  _showRelics(relics) {
    this.shownRelics = relics.length;
    $('relics').replaceChildren(...relics.map((id) => {
      const badge = document.createElement('li');
      badge.textContent = RELICS[id].name;
      badge.title = RELICS[id].desc;
      return badge;
    }));
  }

  /** 잠깐 떴다 사라지는 알림 */
  toastMastery({ weaponId, level, text }) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.style.setProperty('--weapon', weaponColor(weaponId));
    toast.innerHTML = `<b>${WEAPONS[weaponId].name} 숙련 ${level}단계</b> ${text}`;
    $('toasts').append(toast);
    setTimeout(() => toast.remove(), TOAST_MS);
  }

  hideHint() {
    $('hint').classList.add('gone');
  }

  showResult(state) {
    const won = state.result === 'clear';
    $('result').classList.toggle('defeat', !won);
    $('result-title').textContent = won ? '해체 완료!' : '해체단 전멸';
    $('result-lead').textContent = won
      ? `소인 ${state.units.length}명이 살아남았습니다`
      : '소인도, 새로 부를 파편도 없습니다. 몬스터가 나오면 검/방패를 불러 보세요';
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

function formatTime(ms) {
  const sec = Math.round(ms / 1000);
  return sec >= 60 ? `${Math.floor(sec / 60)}분 ${sec % 60}초` : `${sec}초`;
}

function setText(el, value) {
  const text = String(value);
  if (el.textContent !== text) el.textContent = text;
}
