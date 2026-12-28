import { dropUrl, sheetInfo, tileUrl } from './assetLoader.js';
import { PROLOGUE_VIEW } from './theme.js';
import { closeButton } from './overlayDismiss.js';
import { SPRING_BLESSINGS } from '../data/abyssVillages.js';

/** 말하는 이 → 그림 이름 */
export const TALK_ART = {
  elder: 'npc_village_elder', scholar: 'npc_lore_scholar', keeper: 'npc_camp_keeper',
  signpost: 'obj_village_signpost', tablet: 'obj_lore_tablet', spring: 'obj_healing_spring',
};

/**
 * 6M 도트 대화창. 장마다 넘기고, 마지막 장에서 고를 것이 있으면 단추를 보인다
 * talk: { kind, name, title, pages: [[줄, …], …] 또는 [{ scene, title, lines }], choices: [축복 id], note, skip, onDone }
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

  /** 창이 닫힐 때 (건너뛰기 포함) */
  finish() {
    const done = this.talk?.onDone;
    this.talk = null;
    done?.();
  }

  _render() {
    const { kind, name, title, pages, choices, note, skip } = this.talk;
    const raw = pages[this.page];
    const page = Array.isArray(raw) ? { lines: raw } : raw;
    const last = this.isLast;
    const art = dropUrl(TALK_ART[kind]);
    this.root.classList.toggle('story', !!page.scene);
    this.root.innerHTML = `
      ${page.scene ? sceneHtml(page.scene) : `<div class="talk-face">${art ? `<img src="${art}" alt="" />` : ''}</div>`}
      ${closeButton('data-ab="close"')}
      <div class="talk-body">
        <h2>${page.title ?? name}${title ? ` <small>${title}</small>` : ''}</h2>
        ${page.lines.map((line, i) => `<p style="--i:${i}">${line}</p>`).join('')}
        ${last && note ? `<p class="talk-note">${note}</p>` : ''}
        ${last && choices ? `<div class="talk-choices">${choices.map((id) => `<button type="button" data-ab="bless" data-id="${id}"><b>${SPRING_BLESSINGS[id].name}</b><small>${SPRING_BLESSINGS[id].desc}</small></button>`).join('')}</div>` : ''}
        <div class="foot"><span class="talk-count">${pages.length > 1 ? `${this.page + 1} / ${pages.length}` : ''}</span>
          ${skip && !last ? '<button type="button" data-ab="close">건너뛰기</button>' : ''}
          ${last && choices ? '<button type="button" data-ab="close">닫기</button>' : `<button type="button" class="primary" data-ab="talk-next">${last ? (skip ? '내려간다' : '닫기') : '다음'}</button>`}</div>
      </div>`;
  }
}

/** 프롤로그 한 컷: 타일 바닥 위에 도트 그림을 늘어놓는다 (배치는 theme.js PROLOGUE_VIEW) */
function sceneHtml(id) {
  const S = PROLOGUE_VIEW[id];
  const tile = (name) => (tileUrl(name) ? `background-image:url('${tileUrl(name)}')` : '');
  const item = (o) => {
    const w = `min(${o.w}px, ${(o.w * 0.23).toFixed(1)}cqw)`; // 좁은 화면에서는 함께 줄어든다
    const pos = `left:${o.x}%;bottom:${o.y}%;width:${w};height:${w}`;
    if (o.tile) return `<i class="${o.cls ?? ''}" style="${pos};${tile(o.tile)}"></i>`;
    if (o.art) return `<i class="${o.cls ?? ''}" style="${pos};background-image:url('${dropUrl(o.art) ?? ''}')"></i>`;
    if (o.sheet) {
      const s = sheetInfo(...o.sheet);
      return s ? `<i class="sheet ${o.cls ?? ''}" style="${pos};background-image:url('${s.url}')"></i>` : '';
    }
    return `<i class="${o.cls}" style="${pos}"></i>`;
  };
  return `<div class="talk-scene ${id}" aria-hidden="true"><div class="ground" style="${tile(S.ground)}"></div>${S.items.map(item).join('')}</div>`;
}
