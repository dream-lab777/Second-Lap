import { dropUrl } from './assetLoader.js';
import { closeButton } from './overlayDismiss.js';
import { SPRING_BLESSINGS } from '../data/abyssVillages.js';

/** 말하는 이 → 그림 이름 */
export const TALK_ART = {
  elder: 'npc_village_elder', scholar: 'npc_lore_scholar', keeper: 'npc_camp_keeper',
  signpost: 'obj_village_signpost', tablet: 'obj_lore_tablet', spring: 'obj_healing_spring',
};

/**
 * 6M 도트 대화창. 장마다 넘기고, 마지막 장에서 고를 것이 있으면 단추를 보인다
 * talk: { kind, name, title, pages: [[줄, …], …], choices: [축복 id], note }
 */
export class DialogueBox {
  constructor(root, { onChoose, onClose, onPage }) {
    this.root = root;
    this.cb = { onChoose, onClose, onPage };
    this.talk = null;
  }

  open(talk) {
    this.talk = talk;
    this.page = 0;
    this._render();
  }

  get isLast() {
    return !this.talk || this.page >= this.talk.pages.length - 1;
  }

  /** 다음 장. 마지막 장이면 닫는다 (고를 것이 남아 있으면 그대로) */
  next() {
    if (!this.talk) return;
    if (!this.isLast) {
      this.page += 1;
      this.cb.onPage?.();
      this._render();
    } else if (!this.talk.choices) this.cb.onClose();
  }

  choose(id) {
    if (this.talk?.choices?.includes(id)) this.cb.onChoose(id);
  }

  /** 창이 닫힐 때 */
  finish() {
    this.talk = null;
  }

  _render() {
    const { kind, name, title, pages, choices, note } = this.talk;
    const last = this.isLast;
    const art = dropUrl(TALK_ART[kind]);
    this.root.innerHTML = `
      <div class="talk-face">${art ? `<img src="${art}" alt="" />` : ''}</div>
      ${closeButton('data-ab="close"')}
      <div class="talk-body">
        <h2>${name}${title ? ` <small>${title}</small>` : ''}</h2>
        ${pages[this.page].map((line, i) => `<p style="--i:${i}">${line}</p>`).join('')}
        ${last && note ? `<p class="talk-note">${note}</p>` : ''}
        ${last && choices ? `<div class="talk-choices">${choices.map((id) => `<button type="button" data-ab="bless" data-id="${id}"><b>${SPRING_BLESSINGS[id].name}</b><small>${SPRING_BLESSINGS[id].desc}</small></button>`).join('')}</div>` : ''}
        <div class="foot"><span class="talk-count">${pages.length > 1 ? `${this.page + 1} / ${pages.length}` : ''}</span>
          ${last && choices ? '<button type="button" data-ab="close">닫기</button>' : `<button type="button" class="primary" data-ab="talk-next">${last ? '닫기' : '다음'}</button>`}</div>
      </div>`;
  }
}
