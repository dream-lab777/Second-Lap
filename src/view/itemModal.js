// 6P 공통 아이콘 격자와 컴팩트 도트 팝업. 장비·룬·젬·유물·상점 상품은 격자에 그림만 보이고, 누르면 이 팝업 하나로 자세히 본다.
// 부대·심연 거점·탐사 정비 창·상점·원정 전투 가방이 모두 같은 모양을 쓴다. 상태는 읽지 않는다 (넘겨받은 글과 수치만 그린다)
import { iconHtml } from './assetLoader.js';
import { closeButton, wireOverlayDismiss } from './overlayDismiss.js';
import { statIcon } from './statArt.js';
import { statAttrs } from './statTooltip.js';
import { GEAR_SORTS } from '../data/gearScore.js';
import { swipeDir } from '../core/inputGate.js';
import { MYTHIC_CSS } from './theme.js';

const attrs = (data) => Object.entries(data).map(([k, v]) => `data-${k}="${v}"`).join(' ');

/**
 * 격자 한 칸: 도트 + 등급 테두리 + 작은 배지. 글자 설명은 없다 (이름은 title·aria-label)
 * @param plus 강화 수치, lv 'T3' 같은 짧은 표시, sockets 소켓 배열(꽂힌 것은 색, 빈 것은 null), tag 오른쪽 아래 짧은 말, up 지금 장착보다 좋음(오른쪽 위 초록 ▲, 6S)
 */
export function gridCell({
  data, picture, label, tier = '', element = '', plus = 0, lv = '', sockets = null, locked = false, worn = false, on = false, tag = '', count = 0, cls = '', off = false, up = false,
}) {
  return `<button type="button" class="bag-cell ${cls}${tier === MYTHIC_CSS ? ' mythic' : ''}${on ? ' on' : ''}${worn ? ' worn' : ''}" ${attrs(data)} ${tier ? `style="--tier:${tier}"` : ''} ${off ? 'disabled' : ''} title="${label}" aria-label="${label}${worn ? ' 장착 중' : ''}${up ? ' 지금 장비보다 좋음' : ''}">${picture}${element}${up ? '<em class="up-tag">▲</em>' : ''}${plus ? `<em class="plus">+${plus}</em>` : lv ? `<em class="plus lv">${lv}</em>` : ''}${sockets ? `<span class="dots">${sockets.map((c) => (c ? `<i class="on" style="--gem:${c}"></i>` : '<i></i>')).join('')}</span>` : ''}${worn ? '<em class="worn-tag">장착</em>' : tag ? `<em class="worn-tag other">${tag}</em>` : count > 1 ? `<em class="worn-tag count">×${count}</em>` : ''}${locked ? `<em class="lock-tag">${iconHtml('ui_lock', '🔒')}</em>` : ''}</button>`;
}

/** 빈 칸 (장착 칸이 비었을 때) */
export const gridEmpty = (data, label, icon = '+') => `<button type="button" class="bag-cell empty" ${attrs(data)} title="${label}" aria-label="${label}"><i class="slot-plus">${icon}</i></button>`;

export const itemGrid = (cells, empty = '') => `<div class="bag-grid">${cells.join('') || `<p class="muted">${empty}</p>`}</div>`;

const num = (v, d) => (Number.isInteger(v) ? v.toLocaleString() : v.toFixed(d));

/**
 * 핵심 수치 칩: 아이콘 + 바뀐 뒤 값 + ▲/▼. 앞의 main개는 늘 보이고, 나머지는 달라질 때만 보인다
 * @param from { rows: [[이름, 값, 소수 자리, 단위, 낮을수록 좋은지]] } 지금 장착, to: 바꾼 뒤 (없으면 지금 값만)
 */
export function statChips(from, to = null, main = 4) {
  const chips = from.rows.map(([name, a, d, unit, low], i) => {
    const b = to ? to.rows[i][1] : a;
    const same = Math.abs(a - b) < 0.5 * 10 ** -d;
    if (same && i >= main) return '';
    const good = (b > a) !== !!low;
    return `<li class="${same ? '' : good ? 'up' : 'down'}" title="${name}" ${statAttrs(name, same ? null : { value: num(b, d) + unit, from: num(a, d) + unit, good })}>${statIcon(name)}<b>${num(b, d)}${unit}</b>${same ? '' : `<small>${good ? '▲' : '▼'}${num(Math.abs(b - a), d)}</small>`}</li>`;
  }).join('');
  return `<ul class="im-chips">${chips}</ul>`;
}

/** 하단 단추 */
export const modalButton = (action, label, { cls = '', off = false, title = '', data = {}, sub = '' } = {}) => `<button type="button" class="${cls}" ${attrs({ action, ...data })} ${off ? 'disabled' : ''} ${title ? `title="${title}"` : ''}>${label}${sub ? `<small>${sub}</small>` : ''}</button>`;

/** 긴 이름은 글자를 줄여 한 줄에 넣는다 (그래도 넘치면 CSS가 두 줄로 접는다) */
const ribbonFit = (rank, name) => {
  const n = rank.length * 0.8 + name.length;
  return n > 17 ? ' xlong' : n > 13 ? ' long' : '';
};

/**
 * 팝업 내용
 * @param rank 리본 앞 등급·강화 글, name 이름, tier 등급 색
 * @param left·right 진열 줄 양옆 (미니 소켓 / Lv·속성·잠금), art 가운데 큰 그림, badge 그림 모서리 배지
 * @param main 주 스탯 [이름, 수치], chips statChips(), effects 짧은 줄 1~2개, more 접어 두는 긴 설명, cost 비용 칩, buttons 단추 줄
 */
export function itemModalHtml({
  rank = '', name, tier = '#c8973f', left = '', art, badge = '', right = '', main = null, chips = '', effects = [], more = '', cost = '', buttons = '',
}) {
  return `<div class="im-in${tier === MYTHIC_CSS ? ' mythic' : ''}" style="--tier:${tier}"><div class="im-ribbon${ribbonFit(rank, name)}">${rank ? `<em>${rank}</em>` : ''}<b>${name}</b></div>
    <div class="im-body"><div class="im-show"><div class="im-side">${left}</div><div class="im-art">${art}${badge ? `<em class="plus">${badge}</em>` : ''}</div><div class="im-side">${right}</div></div>
    ${main ? `<p class="im-main"><span>${main[0]}</span><b>${main[1]}</b></p>` : ''}${chips}
    ${effects.filter(Boolean).map((t) => `<p class="im-fx">${t}</p>`).join('')}${more ? `<details class="im-more"><summary>자세히</summary><div>${more}</div></details>` : ''}</div>
    ${cost ? `<div class="im-cost">${cost}</div>` : ''}${buttons ? `<div class="im-btns">${buttons}</div>` : ''}</div>`;
}

/** 도움말 [?] 단추. 누르면 host가 helpHtml(key)를 팝업으로 연다 */
export const helpButton = (key) => `<button type="button" class="q-btn" data-action="help" data-key="${key}" aria-label="도움말" title="도움말">?</button>`;

/** 일괄 합성 결과 팝업: 만든 것의 도트 격자 (groupMade 결과) */
export const mergeResultHtml = (what, { used, merges, made }, slot) => `<div class="im-ribbon"><em>${merges}번 합성</em><b>${what} 일괄 합성</b></div>
  <div class="im-body"><div class="im-made">${made.map((g) => `<span>${slot(g)}<b>×${g.count}</b></span>`).join('')}</div><p class="im-fx">재료 ${what} ${used}개 → 새 ${what} ${made.reduce((n, g) => n + g.count, 0)}개</p></div>`;

/** 7E-3 정렬 단추: 한 번 누를 때마다 추천 → 등급 → 강화 → 최신 */
export const sortButton = (sort, action = 'gear-sort') => `<button type="button" class="sort-btn" data-action="${action}" title="누를 때마다 정렬이 바뀝니다" aria-label="정렬: ${GEAR_SORTS[sort]}">⇅ ${GEAR_SORTS[sort]}</button>`;
/** 7E-3 [자동 장착]: 미장착 가방에서 칸마다 가장 좋은 것으로 */
export const autoButton = (action) => `<button type="button" class="auto-btn" data-action="${action}" title="가방에서 칸마다 가장 좋은 장비로 바꿉니다">자동 장착</button>`;

/** 7E-3 팝업 좌우의 ◀ ▶와 '3 / 14' */
const navHtml = ({ index, count, worn }) => `${worn ? '' : `<em class="im-pos">${index + 1} / ${count}</em>`}<button type="button" class="im-nav prev" data-im-nav="-1" aria-label="이전 (←)" title="이전 (←)">◀</button><button type="button" class="im-nav next" data-im-nav="1" aria-label="다음 (→)" title="다음 (→)">▶</button>`;

/**
 * 팝업 창 하나. 배경·바깥 클릭·ESC·아래 가운데 ✕를 갖는다. 단추(data-action)는 host의 위임 클릭이 그대로 받는다
 */
export class ItemModal {
  /** @param host 붙일 곳, before: 이 요소 앞에 끼운다 (확인 창이 위에 오게. 함수면 열 때마다 묻는다), onClose 닫힌 뒤, onNav(dir) ◀ ▶·좌우로 밀기·화살표 키 (7E-3) */
  constructor(host, { before = null, onClose = null, onClick = null, onNav = null } = {}) {
    this.host = host;
    this.before = before;
    this.onClose = onClose;
    this.onClick = onClick;
    this.onNav = onNav;
    this.many = false; // 넘길 것이 둘 이상인지
    this.el = null;
  }

  get isOpen() {
    return !!this.el?.isConnected;
  }

  /** 넘기는 팝업의 입력: 좌우로 밀기와 화살표 키. 확인 창·강화 창이 위에 덮여 있으면 받지 않는다 */
  _wireNav() {
    let from = null;
    let eat = false;
    this.el.addEventListener('pointerdown', (e) => {
      from = this.many && e.isPrimary ? [e.clientX, e.clientY] : null;
      eat = false;
    });
    this.el.addEventListener('pointerup', (e) => {
      const dir = from ? swipeDir(e.clientX - from[0], e.clientY - from[1]) : 0;
      from = null;
      if (!dir) return;
      eat = true; // 밀다가 뗀 자리의 단추는 눌리지 않게
      setTimeout(() => { eat = false; }, 60);
      this.onNav(dir);
    });
    this.el.addEventListener('click', (e) => {
      if (!eat) return;
      eat = false;
      e.stopImmediatePropagation();
      e.preventDefault();
    }, true);
    this.keys?.abort();
    this.keys = new AbortController();
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return void this.keys.abort();
      const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!dir || !this.many) return;
      const box = this.el.firstChild.getBoundingClientRect();
      if (!this.el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.onNav(dir);
    }, { capture: true, signal: this.keys.signal });
  }

  /** 열거나, 열려 있으면 내용만 바꾼다 (스크롤·펼친 설명은 그대로). nav: 넘길 목록에서의 자리 { index, count } */
  show(html, { cls = '', nav = null } = {}) {
    const fresh = !this.isOpen;
    if (fresh) {
      this.el = document.createElement('div');
      this.el.className = 'im-back';
      this.host.insertBefore(this.el, typeof this.before === 'function' ? this.before() : this.before);
      this.el.addEventListener('click', (e) => {
        const step = e.target.closest('[data-im-nav]');
        if (e.target.closest('[data-im-close]')) {
          e.stopPropagation();
          this.close();
        } else if (step) {
          e.stopPropagation();
          this.onNav(Number(step.dataset.imNav));
        } else this.onClick?.(e);
      });
    }
    this.many = !!(this.onNav && nav?.count > 1);
    const SCROLL = '.im-body, .trial-scroll';
    const moved = this.navIndex !== nav?.index; // 다른 물건으로 넘겼으면 맨 위부터
    this.navIndex = nav?.index;
    const top = this.el.querySelector(SCROLL)?.scrollTop ?? 0;
    const more = this.el.querySelector('.im-more')?.open;
    this.el.innerHTML = `<div class="im ${cls}${this.many ? ' has-nav' : ''}" role="dialog" aria-modal="true">${html}${this.many ? navHtml(nav) : ''}${closeButton('data-im-close')}</div>`;
    const box = this.el.firstChild;
    box.setAttribute('aria-label', box.querySelector('.im-ribbon b')?.textContent ?? '');
    if (!fresh) {
      const scroll = box.querySelector(SCROLL);
      if (scroll) scroll.scrollTop = moved ? 0 : top;
      if (more && box.querySelector('.im-more')) box.querySelector('.im-more').open = true;
      return;
    }
    if (this.onNav) this._wireNav();
    wireOverlayDismiss(this.el, () => this.close());
    box.querySelector('.x-close').focus({ preventScroll: true });
  }

  close() {
    if (!this.el) return;
    this.keys?.abort();
    this.el.remove();
    this.el = null;
    this.onClose?.();
  }
}
