import { WEAPONS } from '../data/weapons.js';
import { WEAPON_COLORS, cssColor } from './theme.js';

const $ = (id) => document.getElementById(id);

/** 하단 UI와 결과 화면 (HTML). 상태를 읽어 표시하고, 버튼은 콜백만 호출한다 */
export class HudView {
  constructor({ onSummon, onRestart }) {
    this.shards = $('shards');
    this.units = $('units');
    this.hint = $('hint');
    this.result = $('result');
    this.result.hidden = true;
    this.hint.classList.remove('gone');
    $('restart').onclick = onRestart;

    this.buttons = Object.values(WEAPONS).map((weapon) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.style.setProperty('--weapon', cssColor(WEAPON_COLORS[weapon.id]));
      button.setAttribute('aria-label', `${weapon.name} 소환, 파편 ${weapon.cost}개, ${weapon.desc}`);
      button.innerHTML = `<b>${weapon.name} 소환</b><small>${weapon.desc}</small><span class="cost">${weapon.cost}</span>`;
      button.onclick = () => onSummon(weapon.id);
      return { id: weapon.id, button };
    });
    $('summon').replaceChildren(...this.buttons.map((b) => b.button));
  }

  update(state) {
    setText(this.shards, state.shards);
    setText(this.units, state.units.length);
    for (const { id, button } of this.buttons) {
      const disabled = !state.canSummon(id);
      if (button.disabled !== disabled) button.disabled = disabled;
    }
  }

  hideHint() {
    this.hint.classList.add('gone');
  }

  showResult(state) {
    const sec = Math.round(state.elapsedMs / 1000);
    const time = sec >= 60 ? `${Math.floor(sec / 60)}분 ${sec % 60}초` : `${sec}초`;
    $('result-stats').textContent = `${time} 만에 소인 ${state.units.length}명이 블록 ${state.blocksDestroyed}개를 부쉈습니다`;
    this.result.hidden = false;
    $('restart').focus();
  }
}

function setText(el, value) {
  const text = String(value);
  if (el.textContent !== text) el.textContent = text;
}
