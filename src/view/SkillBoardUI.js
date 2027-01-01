// 5B 핫픽스: 직접 끼우는 6소켓 스킬 보드. 로비 심연 탭과 탐사 중 Tab 창이 같이 쓴다.
// 상태는 바꾸지 않고, 사용자의 끌어 놓기·클릭을 명령 객체로 바꿔 host의 send()로 넘긴다.
// 드래그는 HTML5 drag 대신 Pointer Events로 만들어 마우스와 터치가 똑같이 동작한다
import { ABYSS_GEMS, SKILL_BOARD, SKILL_RUNEWORDS, SKILL_TAG_NAMES } from '../data/abyssSkills.js';
import { GROWTH, GEM_GROWTH } from '../data/growth.js';
import { useExpNeed } from '../core/growth.js';
import { navAt, navStep } from '../core/gearSort.js';
import {
  resolveLinks, canSocketGem, findRuneword, buildSkills, skillSummary, supportApplies, gemEffectParts, gemTierPreview,
} from '../core/abyss/abyssSkillEngine.js';
import { ABYSS_CLASSES } from '../data/abyssClasses.js';
import { heroStats, openSockets, presetIndexOf, presetsOf, socketOpenLevel, gemMergePlan } from '../core/abyss/abyssProfile.js';
import { ABYSS_VIEW } from './theme.js';
import { elementBadge } from './elementBadge.js';
import { useExpBar } from './forgeHtml.js';
import { gemPic, gemSlot, tierColorOf, RUNEWORD_SPRITE } from './runeArt.js';
import { dropUrl } from './assetLoader.js';
import { closeButton, wireOverlayDismiss } from './overlayDismiss.js';
import { ItemModal, itemModalHtml, mergeResultHtml, modalButton, helpButton } from './itemModal.js';
import { helpHtml } from './helpText.js';
import { skillElement, abyssWeaponElement } from '../core/elementEffects.js';

const kindOf = (id) => {
  const g = ABYSS_GEMS[id];
  return g.kind === 'active' ? 'active' : g.rare ? 'rare' : 'support';
};
const KIND_NAME = { active: '액티브 스킬석', support: '보조 룬', rare: '희귀 보조 룬' };
const ORDER = { active: 0, support: 1, rare: 2 };
/** 6N 젬 선택 팝업의 필터 탭 */
const PICK_FILTERS = [['all', '전체'], ['active', '액티브'], ['support', '보조'], ['fit', '이 스킬에 효과 있음']];
// 6A: 젬 태그 뱃지. 액티브는 자기 태그, 보조 룬은 듣는 태그(appliesTo)를 보여 준다
const tagsOf = (def) => (def.kind === 'active' ? def.tags ?? [] : def.appliesTo ?? []);
const tagText = (t) => (t === '*' ? '모든 스킬' : SKILL_TAG_NAMES[t] ?? t);
const tagBadges = (def, max = 3) => {
  const tags = tagsOf(def);
  if (!tags.length) return '';
  return `<span class="sb-tags">${tags.slice(0, max).map((t) => `<i class="sb-tag t-${t === '*' ? 'all' : t}">${tagText(t)}</i>`).join('')}</span>`;
};

/**
 * @param send (command) => { ok, reason? } — 성공하면 host가 다시 그리고 mount()를 다시 부른다
 * @param commands { socket(i, uid), unsocket(i), unsocketAll(), swap(a, b), merge(gemId, tier), mergeAll(), preset(번호) } → 명령 객체
 * @param notify (text, kind) 알림, sound (name) 효과음
 */
export class SkillBoardUI {
  constructor({ send, commands, notify, sound }) {
    this.send = send;
    this.commands = commands;
    this.notify = notify;
    this.sound = sound;
    this.selected = null; // 보관함에서 고른 젬 uid
    this.lastWords = null; // 링크별 발동 중인 룬워드 이름 (각성 순간을 알아내려고)
    this.drag = null;
    this._block = (e) => this.drag?.active && e.cancelable && e.preventDefault();
    this.picking = null; // 소켓을 눌러 연 젬 선택 팝업의 소켓 번호
    this.pickFilter = 'all';
    this.pickGuide = false; // 팝업의 [레벨업] 안내를 펼쳤는지
    this.pop = null; // 팝업 요소 (body에 붙인다: 정비 창의 스크롤·변형에 갇히지 않게)
    this.pane = 'store'; // 좁은 화면에서 보드 아래에 보일 것: store(보관함) | info(수치·룬워드)
    this.modal = new ItemModal(document.body, { onClose: () => this._closed(), onClick: (e) => this._modalClick(e), onNav: (dir) => this._navGem(dir) }); // 6P 젬 상세·일괄 합성 결과
    this.flash = null; // 방금 합성한 젬 { uid }
  }

  /** host가 그린 빈 칸(el)에 보드를 그리고 입력을 붙인다. host가 다시 그릴 때마다 부른다. stats는 탐사 중 소모품까지 든 최종 스탯 (없으면 프로필로 계산) */
  mount(el, profile, stats = null) {
    if (!el) return;
    this._endDrag();
    this.el = el;
    this.profile = profile;
    this.stats = stats ?? heroStats(profile);
    if (this.selected != null && !profile.gems.some((g) => g.uid === this.selected) && this.modal.kind !== 'gem') this.selected = null;
    const words = this._words();
    const fresh = this.lastWords
      ? Object.entries(words).filter(([slot, w]) => w && this.lastWords[slot] !== w.name).map(([slot]) => slot)
      : [];
    this.lastWords = Object.fromEntries(Object.entries(words).map(([slot, w]) => [slot, w?.name ?? null]));
    this._render(fresh);
    if (fresh.length) {
      this.sound('runeword');
      for (const slot of fresh) this.notify(`★ [${words[slot].name}] 각성`, 'gold');
    }
    el.onpointerdown = (e) => this._down(e);
    // 집어 든 뒤에는 브라우저가 화면을 밀지 못하게 한다 (누르기 전부터 붙어 있어야 막을 수 있다)
    el.removeEventListener('touchmove', this._block);
    el.addEventListener('touchmove', this._block, { passive: false });
    el.oncontextmenu = (e) => {
      if (this.drag?.touch) return void e.preventDefault(); // 길게 누르기 메뉴가 아니라 집기
      const s = e.target.closest('[data-sb-socket]');
      if (!s) return;
      e.preventDefault();
      if (this._gemAt(Number(s.dataset.sbSocket))) this._run(this.commands.unsocket(Number(s.dataset.sbSocket)), Number(s.dataset.sbSocket), 'gemUnsocket');
    };
    el.onclick = (e) => {
      const b = e.target.closest('[data-sb-merge]');
      if (b && !b.disabled) this._merge(b.dataset.sbMerge, Number(b.dataset.tier));
      if (e.target.closest('[data-sb-bulk]:not(:disabled)')) this._mergeAll();
      if (e.target.closest('[data-action="help"]')) {
        e.stopPropagation();
        this.modal.show(helpHtml('board'));
      }
      if (e.target.closest('[data-sb-clear]:not(:disabled)')) {
        this.closePicker();
        this._run(this.commands.unsocketAll(), null, 'gemUnsocket', '끼운 젬을 모두 보관함으로 옮겼습니다');
      }
      const preset = e.target.closest('[data-sb-preset]');
      if (preset) this._usePreset(Number(preset.dataset.sbPreset));
      const tab = e.target.closest('[data-sb-pane]');
      if (tab) {
        this.pane = tab.dataset.sbPane;
        this._render();
      }
    };
  }

  // ── 그리기 ───────────────────────────────────────────

  _words() {
    const { sockets } = this.profile.skillBoard;
    const links = resolveLinks(sockets, this.profile.gems);
    const word = (link) => (link ? findRuneword(link.active.id, link.supports.map((s) => s.id)) : null);
    this.links = links;
    return { q: word(links.q), e: word(links.e) };
  }

  _gemAt(i) {
    const uid = this.profile.skillBoard.sockets[i];
    return uid == null ? null : this.profile.gems.find((g) => g.uid === uid) ?? null;
  }

  /** 소켓 i와 i+1 사이 링크선의 상태: off | q | e (+ rw: 룬워드가 발동한 링크) */
  _linkState(i) {
    const { mode } = this.links;
    if (mode === 0) return 'off';
    if (mode === 1) return 'q';
    if (i === SKILL_BOARD.half - 1) return 'off'; // 액티브 2개면 1~3 / 4~6 사이가 끊긴다
    return i < SKILL_BOARD.half ? 'q' : 'e';
  }

  _render(fresh = []) {
    const p = this.profile;
    const words = this._words();
    const { mode } = this.links;
    const slotOfLink = (state) => (state === 'q' || state === 'e' ? state : null);

    const weaponEl = abyssWeaponElement(p.equipment);
    // 6B: 액티브 젬은 속성 배지 ([무기] 스킬은 지금 장착한 무기 속성)
    const elOf = (def) => (def.kind === 'active' ? elementBadge(skillElement(def.id, weaponEl)) : '');
    const gemFace = (g, { small = false, name = true } = {}) => {
      const def = ABYSS_GEMS[g.id];
      const k = kindOf(g.id);
      return `<span class="sb-gem ${k}${small ? ' small' : ''}">${gemSlot(g.id, { tier: g.tier, level: g.level, cls: this.flash?.uid === g.uid ? 'sb-flash' : '' })}${name ? `<b>${def.name}</b>` : ''}${elOf(def)}</span>`;
    };
    const open = openSockets(p);
    const socket = (i) => {
      if (i >= open && !this._gemAt(i)) return `<div class="sb-socket locked" data-sb-socket="${i}" aria-label="${i + 1}번 소켓 잠김"><em class="sb-num">${i + 1}</em><span class="sb-empty">Lv.${socketOpenLevel(i)}</span></div>`;
      const g = this._gemAt(i);
      const link = this.links.q?.indices.includes(i) ? 'q' : this.links.e?.indices.includes(i) ? 'e' : '';
      const inert = g && ABYSS_GEMS[g.id].kind !== 'active' && !(link && supportApplies(g.id, this.links[link].active.id));
      const cls = ['sb-socket', g ? 'filled' : 'empty', link && `link-${link}`, inert && 'inert', this.picking === i && 'picking'].filter(Boolean).join(' ');
      return `<div class="${cls}" data-sb-socket="${i}" role="button" tabindex="0" aria-label="${i + 1}번 소켓${g ? ` ${ABYSS_GEMS[g.id].name}` : ' 비어 있음'}" title="${g ? `${ABYSS_GEMS[g.id].name} T${g.tier} Lv.${g.level}${inert ? ' · 지금 스킬에는 효과 없음' : ''}` : '눌러서 젬 고르기'}">
        <em class="sb-num">${i + 1}</em>${g ? gemFace(g) : '<span class="sb-empty">+</span>'}</div>`;
    };
    const line = (i) => {
      const state = this._linkState(i);
      const slot = slotOfLink(state);
      const rw = slot && words[slot] ? ' rw' : '';
      const flash = slot && fresh.includes(slot) ? ' awaken' : '';
      return `<span class="sb-link ${state}${rw}${flash}${i === SKILL_BOARD.half - 1 ? ' bridge' : ''}" aria-hidden="true"></span>`;
    };
    const row = (from) => [0, 1, 2].map((k) => socket(from + k) + (k < 2 ? line(from + k) : '')).join('');

    const badges = [];
    if (mode === 0) badges.push('<span class="sb-badge off">액티브 젬을 끼우세요</span>');
    if (mode === 1) badges.push(`<span class="sb-badge q">Q 몰빵 (6링크) · ${ABYSS_GEMS[this.links.q.active.id].name}</span>`);
    if (mode === 2) {
      if (this.links.q) badges.push(`<span class="sb-badge q">Q 링크 (1~3) · ${ABYSS_GEMS[this.links.q.active.id].name}</span>`);
      if (this.links.e) badges.push(`<span class="sb-badge e">E 링크 (4~6) · ${ABYSS_GEMS[this.links.e.active.id].name}</span>`);
    }
    for (const slot of ['q', 'e']) {
      const w = words[slot];
      if (w) badges.push(`<span class="sb-badge rw${fresh.includes(slot) ? ' awaken' : ''}">★ [${w.name}] 각성 <small>${slot.toUpperCase()} · ${w.desc}</small></span>`);
    }

    const placed = new Map(p.skillBoard.sockets.map((uid, i) => [uid, i]));
    // 6H: 소켓에 끼우지 않은 같은 종류·등급은 한 칸에 겹친다 (대표는 가장 많이 키운 것)
    const stacks = new Map();
    // 7E-1 소켓에 꽂힌 젬은 보관함에 보이지 않는다. 소켓을 눌러 빼거나 바꾼다
    const spare = p.gems.filter((g) => !placed.has(g.uid));
    for (const g of spare) {
      const key = `${g.id}:${g.tier}`;
      const st = stacks.get(key);
      if (!st) stacks.set(key, { gem: g, count: 1 });
      else {
        st.count += 1;
        if (g.level > st.gem.level || (g.level === st.gem.level && g.exp > st.gem.exp)) st.gem = g;
      }
    }
    const list = [...stacks.values()].sort((a, b) => ORDER[kindOf(a.gem.id)] - ORDER[kindOf(b.gem.id)] || a.gem.id.localeCompare(b.gem.id) || b.gem.tier - a.gem.tier || a.gem.uid - b.gem.uid);
    this.bagKeys = list.map((st) => st.gem.uid);
    const bag = list.map(({ gem: g, count }) => {
      const ready = count >= GROWTH.mergeCount && g.tier < GROWTH.maxTier;
      return `<div class="sb-tile${g.uid === this.selected ? ' on' : ''}${ready ? ' mergeable' : ''}" data-sb-gem="${g.uid}" role="button" tabindex="0" title="${ABYSS_GEMS[g.id].name} T${g.tier} Lv.${g.level}">
        ${gemFace(g, { small: true, name: false })}${count > 1 ? `<em class="sb-at count">×${count}</em>` : ''}</div>`;
    }).join('');

    // 6D: 보드·상세·보관함 세 덩어리. 로비는 한 화면에 나눠 놓고(lobby.css) 탐사 중 창은 차례로 쌓는다
    const { merges } = gemMergePlan(p);
    const keep = ['.sb-side', '.sb-bag'].map((q) => [q, this.el.querySelector(q)?.scrollTop ?? 0, this.el.querySelector(q)?.scrollLeft ?? 0]);
    this.el.innerHTML = `<div class="sb mode-${mode} pane-${this.pane}">
      <div class="sb-main">${this._presets()}<div class="sb-badges">${badges.join('')}</div>
        <div class="sb-board"><div class="sb-row">${row(0)}</div>${line(SKILL_BOARD.half - 1)}<div class="sb-row">${row(SKILL_BOARD.half)}</div></div></div>
      <div class="sb-tabs" role="group">${[['store', `젬 보관함 ${spare.length}`], ['info', '수치 · 룬워드']].map(([id, name]) => `<button type="button" data-sb-pane="${id}" class="${this.pane === id ? 'on' : ''}" aria-pressed="${this.pane === id}">${name}</button>`).join('')}</div>
      <div class="sb-side">${this._summary(null) || '<p class="muted small">끼운 스킬이 없습니다</p>'}${this._codex(words)}</div>
      <div class="sb-store"><div class="sb-store-head"><h4 class="sb-bag-title">젬 보관함 ${spare.length}</h4><button type="button" class="pos" data-sb-bulk ${merges ? '' : 'disabled'} title="같은 젬·같은 등급 3개씩 모두 합칩니다">일괄 합성${merges ? ` (${merges})` : ''}</button>${helpButton('board')}</div>
        <div class="sb-bag">${bag || '<p class="muted small">보관 중인 젬이 없습니다</p>'}</div></div></div>`;
    this._renderPicker([...stacks.values()], elOf);
    for (const [q, top, left] of keep) this.el.querySelector(q).scrollTo(left, top);
    // 7E-3 팝업은 보관함 순서를 따라 넘긴다. 보던 젬이 끼워지거나 합쳐져 사라졌으면 같은 자리의 다음 젬
    if (this.modal.isOpen && this.modal.kind === 'gem') {
      const nav = navAt(this.bagKeys, this.selected, this.navIndex);
      if (nav) {
        this.selected = nav.key;
        this.navIndex = nav.index;
        this.modal.show(this._gemModal(p.gems.find((g) => g.uid === nav.key), placed), { nav });
        this.el.querySelector(`[data-sb-gem="${nav.key}"]`)?.classList.add('on');
      } else this.modal.close();
    }
    const codex = this.el.querySelector('.sb-codex');
    if (codex) codex.ontoggle = () => { this.codexOpen = codex.open; };
  }

  /** 7E-1 프리셋 1·2·3: 지금 번호에는 바꾸는 순간의 소켓과 동행 펫이 저절로 저장된다 */
  _presets() {
    const now = presetIndexOf(this.profile);
    const buttons = presetsOf(this.profile).map((p, i) => `<button type="button" data-sb-preset="${i}" class="${i === now ? 'on' : ''}${p || i === now ? '' : ' blank'}" aria-pressed="${i === now}" title="${i === now ? '쓰는 중 · 바뀐 배치는 저절로 저장됩니다' : p ? '이 배치로 바꾸기' : '비어 있음 · 지금 배치를 복사해 시작합니다'}">${i + 1}</button>`).join('');
    return `<div class="sb-presets" role="group" aria-label="스킬·펫 프리셋"><small>프리셋</small>${buttons}<button type="button" class="aux sb-clear" data-sb-clear ${this.profile.skillBoard.sockets.some((uid) => uid !== null) ? '' : 'disabled'} title="끼운 젬을 모두 보관함으로 되돌립니다">모두 빼기</button></div>`;
  }

  _usePreset(i) {
    if (i === presetIndexOf(this.profile)) return;
    this.closePicker();
    const r = this.send(this.commands.preset(i));
    if (!r.ok) return void this.notify(r.reason, 'error');
    this.sound('gemSocket');
    this.notify(`프리셋 ${i + 1}${r.missing ? ` · 없는 젬·펫 ${r.missing}칸은 비웠습니다` : ''}`, r.missing ? '' : 'gold');
  }

  // ── 젬 선택 팝업 (6N) ─────────────────────────────────

  openPicker(i) {
    this.picking = i;
    this.pickFilter = 'all';
    this.pickGuide = false;
    this.pop = document.createElement('div');
    this.pop.className = 'sb-picker';
    this.pop.onclick = (e) => this._pickClick(e);
    document.body.append(this.pop);
    wireOverlayDismiss(this.pop, () => this.closePicker());
    this._render();
    this.pop.querySelector('.x-close').focus({ preventScroll: true });
  }

  /** 젬 선택 팝업만 닫는다 */
  closePicker() {
    if (this.picking == null) return;
    this.picking = null;
    this.pop?.remove();
    this.pop = null;
    if (this.el?.isConnected) this._render();
  }

  /** 젬 g를 소켓 i에 끼우면 효과가 있는가: 액티브는 자리가 남았는지, 보조는 그 링크의 액티브에 듣는지 */
  _fits(g, i) {
    const sockets = [...this.profile.skillBoard.sockets];
    sockets[i] = g.uid;
    const { gems } = this.profile;
    if (ABYSS_GEMS[g.id].kind === 'active') return canSocketGem(this.profile.skillBoard.sockets, gems, i, g).ok;
    const links = resolveLinks(sockets, gems);
    const link = [links.q, links.e].find((l) => l?.indices.includes(i));
    return !!link && supportApplies(g.id, link.active.id);
  }

  /** 소켓 하나의 [젬 선택] 팝업. 끼우지 않은 젬을 격자로 보여 주고, 한 번 누르면 바로 끼우거나 바꾼다 */
  _renderPicker(stacks, elOf) {
    if (this.picking == null || !this.pop) return;
    const i = this.picking;
    const now = this._gemAt(i);
    const list = stacks.map((st) => ({ ...st, fit: this._fits(st.gem, i), kind: kindOf(st.gem.id) }));
    // 이 소켓에 이어진 (다른 칸의) 액티브가 있으면 보조 룬이, 없으면 액티브가 먼저다
    const linked = [this.links.q, this.links.e].some((l) => l?.indices.includes(i) && l.active.uid !== now?.uid);
    const first = (x) => (linked ? x.kind !== 'active' : x.kind === 'active');
    const show = { all: () => true, active: (x) => x.kind === 'active', support: (x) => x.kind !== 'active', fit: (x) => x.fit && first(x) };
    const tabs = PICK_FILTERS.map(([id, name]) => `<button type="button" data-sb-filter="${id}" class="${this.pickFilter === id ? 'on' : ''}" aria-pressed="${this.pickFilter === id}">${name} <small>${list.filter(show[id]).length}</small></button>`).join('');
    const tiles = list.filter(show[this.pickFilter])
      .sort((a, b) => (b.gem.uid === this.selected) - (a.gem.uid === this.selected) || b.fit - a.fit || first(b) - first(a) || ORDER[a.kind] - ORDER[b.kind] || b.gem.tier - a.gem.tier || b.gem.level - a.gem.level || a.gem.id.localeCompare(b.gem.id))
      .map(({ gem: g, count, fit, kind }) => `<button type="button" class="sb-pick-tile ${kind}${fit ? '' : ' inert'}${g.uid === this.selected ? ' on' : ''}" data-sb-pick="${g.uid}">
        ${gemSlot(g.id, { tier: g.tier, level: g.level })}<span><b>${ABYSS_GEMS[g.id].name}${elOf(ABYSS_GEMS[g.id])}${count > 1 ? `<em>×${count}</em>` : ''}</b><small>${gemEffectParts(g.id, g.level, g.tier).main}</small>${fit ? '' : `<small class="sb-nofit">${kind === 'active' ? '두 번째 액티브는 반대쪽 3칸에' : '이 자리 스킬에는 효과 없음'}</small>`}</span></button>`).join('');
    const top = this.pop.querySelector('.sb-pick-body')?.scrollTop ?? 0;
    this.pop.innerHTML = `<div class="sb-picker-box" role="dialog" aria-modal="true" aria-label="소켓 ${i + 1}번 젬 선택">
      <header><b>소켓 ${i + 1}번 — 젬 선택</b>${closeButton('data-sb-pick-close')}</header>
      <div class="sb-pick-body">
      ${now ? this._pickNow(now) : ''}
      <div class="sb-pick-tabs" role="group" aria-label="젬 거르기">${tabs}</div>
      <div class="sb-pick-list">${tiles || `<p class="muted small">${list.length ? '여기에 맞는 젬이 없습니다' : '끼울 수 있는 젬이 없습니다'}</p>`}</div></div></div>`;
    this.pop.querySelector('.sb-pick-body').scrollTop = top;
  }

  /** 팝업 위쪽: 지금 꽂힌 젬과 [빼기]·[레벨업]·[3합성]. 젬 레벨은 써야만 오르므로 [레벨업]은 남은 경험치와 다음 레벨 효과를 펼친다 */
  _pickNow(g) {
    const need = useExpNeed(g.level, GEM_GROWTH.expBase);
    const max = g.tier >= GROWTH.maxTier;
    const spare = this.profile.gems.filter((x) => x.id === g.id && x.tier === g.tier && !this.profile.skillBoard.sockets.includes(x.uid)).length;
    const G = GEM_GROWTH.gain;
    const guide = !this.pickGuide ? '' : `<div class="sb-pick-guide">${useExpBar(g, GEM_GROWTH.expBase)}${need ? `<p>Lv.${g.level + 1}이 되면 <b class="up">${gemEffectParts(g.id, g.level + 1, g.tier).main}</b></p>` : ''}
      <p class="muted small">젬은 끼우고 쓰면 저절로 자랍니다: 타일 +${G.block} · 시전 +${G.cast} · 명중 +${G.hit} · 처치 +${G.kill} · 보스 +${G.boss}</p></div>`;
    return `<div class="sb-pick-now" style="--tier:${tierColorOf(g.tier)}">${gemSlot(g.id, { tier: g.tier, level: g.level })}
      <span><b>${ABYSS_GEMS[g.id].name}</b><small>${gemEffectParts(g.id, g.level, g.tier).main}</small></span>
      <div class="sb-pick-btns"><button type="button" data-sb-out>빼기</button><button type="button" data-sb-guide aria-expanded="${this.pickGuide}">레벨업</button>
        <button type="button" data-sb-merge="${g.id}" data-tier="${g.tier}" ${max || spare < GROWTH.mergeCount ? 'disabled' : ''} title="보관함의 같은 젬·같은 등급 3개 → 다음 등급 1개">${max ? '최고 등급' : `3합성 ${spare}/${GROWTH.mergeCount}`}</button></div>${guide}</div>`;
  }

  _pickClick(e) {
    const hit = (key) => e.target.closest(`[data-sb-${key}]`);
    const pick = hit('pick');
    if (hit('pick-close')) this.closePicker();
    else if (pick) this._put(this.picking, Number(pick.dataset.sbPick));
    else if (hit('out')) this._run(this.commands.unsocket(this.picking), this.picking, 'gemUnsocket');
    else if (hit('merge') && !hit('merge').disabled) this._merge(hit('merge').dataset.sbMerge, Number(hit('merge').dataset.tier));
    else if (hit('filter') || hit('guide')) {
      if (hit('filter')) this.pickFilter = hit('filter').dataset.sbFilter;
      else this.pickGuide = !this.pickGuide;
      this._render();
    }
  }

  /** 접이식 히든 룬워드 도감. 6H: 발견 전에는 효과와 추리 문구만 보이고 조합은 ??? */
  _codex(words) {
    const known = this.profile.runewords;
    const awake = new Set(Object.values(words).filter(Boolean).map((w) => w.id));
    const list = Object.values(SKILL_RUNEWORDS);
    const rank = (rw) => (awake.has(rw.id) ? 0 : known[rw.id] ? 1 : 2);
    const rows = [...list].sort((a, b) => rank(a) - rank(b)).map((rw) => {
      if (!known[rw.id]) return `<li class="sb-rw hidden"><b>[${rw.effect}]</b><p class="small">“${rw.hint}”</p><div class="sb-rw-recipe"><i class="miss">조합 ???</i></div></li>`;
      const recipe = [rw.active, ...rw.supports].map((id) => `${gemPic(id, 'tiny')}${ABYSS_GEMS[id].name}`).join(' + ');
      return `<li class="sb-rw ${awake.has(rw.id) ? 'awake' : 'ready'}"><b>${awake.has(rw.id) ? '★ ' : ''}${rw.name}</b> <small>${awake.has(rw.id) ? '각성 중' : '발견함'}</small><div class="sb-rw-recipe">${recipe}</div><p class="small">${rw.desc}</p></li>`;
    }).join('');
    return `<details class="sb-codex"${this.codexOpen ? ' open' : ''}>
      <summary>${dropUrl(RUNEWORD_SPRITE) ? `<img class="gem-pic tiny" src="${dropUrl(RUNEWORD_SPRITE)}" alt="" />` : ''}히든 룬워드 도감 <small>발견 ${list.filter((r) => known[r.id]).length}/${list.length}${awake.size ? ` · 각성 ${awake.size}` : ''}</small></summary>
      <ul class="sb-rw-list">${rows}</ul></details>`;
  }

  /** 6P 젬 팝업: 효과·사용 경험치·합성 미리보기와 [끼우기/빼기]·[3개 합성] */
  _gemModal(g, placed) {
    const def = ABYSS_GEMS[g.id];
    const max = g.tier >= GROWTH.maxTier;
    const spare = this.profile.gems.filter((x) => x.id === g.id && x.tier === g.tier && !placed.has(x.uid)).length;
    const { main, bonus } = gemEffectParts(g.id, g.level, g.tier);
    const at = placed.get(g.uid);
    const rows = gemTierPreview(g.id, g.level, g.tier);
    const active = def.kind === 'active';
    const el = active ? elementBadge(skillElement(def.id, abyssWeaponElement(this.profile.equipment))) : '';
    return itemModalHtml({
      rank: `T${g.tier} Lv.${g.level}`, name: def.name, tier: tierColorOf(g.tier), art: gemPic(g.id), badge: at != null ? `${at + 1}번 소켓` : spare > 1 ? `×${spare}` : '',
      left: `<span class="im-tag">${KIND_NAME[kindOf(g.id)]}</span>`, right: el, main: ['효과', main],
      effects: [bonus && `<b class="gold">${bonus}</b>`, useExpBar(g, GEM_GROWTH.expBase),
        max ? '<b class="gold">최고 등급</b>' : `T${g.tier + 1} 합성: ${rows.map((r) => `${r.label} ${r.from} <b class="up">▶ ${r.to}</b>`).join(' · ')}`],
      more: `${active ? `<p>${def.desc}</p>` : ''}${tagsOf(def).length ? `<div class="sb-detail-tags">${active ? '' : '<small>듣는 스킬</small>'}${tagBadges(def, 9)}</div>` : ''}${at != null ? this._summary(g) : ''}`,
      buttons: (at != null ? modalButton('gem-out', '빼기', { data: { index: at } }) : modalButton('gem-put', '끼우기', { cls: 'pos', data: { uid: g.uid } }))
        + modalButton('gem-merge', max ? '최고 등급' : `${GROWTH.mergeCount}개 합성`, { cls: 'pos', data: { gem: g.id, tier: g.tier }, off: max || spare < GROWTH.mergeCount, sub: max ? '' : `${spare}/${GROWTH.mergeCount}` }),
    });
  }

  _modalClick(e) {
    const b = e.target.closest('[data-action]');
    if (!b || b.disabled) return;
    if (b.dataset.action === 'gem-out') this._run(this.commands.unsocket(Number(b.dataset.index)), Number(b.dataset.index), 'gemUnsocket');
    if (b.dataset.action === 'gem-merge') this._merge(b.dataset.gem, Number(b.dataset.tier));
    if (b.dataset.action === 'gem-put') this._autoPut(Number(b.dataset.uid));
  }

  /** 효과가 듣는 빈 소켓을 먼저, 없으면 끼울 수 있는 빈 소켓에 끼운다 */
  _autoPut(uid) {
    const g = this.profile.gems.find((x) => x.uid === uid);
    const { sockets } = this.profile.skillBoard;
    const free = sockets.map((u, i) => i).filter((i) => sockets[i] == null && i < openSockets(this.profile) && canSocketGem(sockets, this.profile.gems, i, g).ok);
    const i = free.find((k) => this._fits(g, k)) ?? free[0];
    if (i === undefined) this.notify('맞는 빈 소켓이 없습니다. 바꿀 소켓을 누르세요', 'error');
    else this._put(i, uid);
  }

  /** 6P 일괄 합성. 끝나면 만든 젬을 팝업으로 보여 준다 */
  _mergeAll() {
    const r = this._run(this.commands.mergeAll(), null, 'rareSummon');
    if (!r.ok) return;
    this.modal.kind = 'result';
    this.modal.show(mergeResultHtml('젬', r.merged, (g) => gemSlot(g.id, { tier: g.tier, level: g.level })));
  }

  _closed() {
    if (this.modal.kind !== 'gem') return;
    this.modal.kind = null;
    this.selected = null;
    if (this.el?.isConnected) this._render();
  }

  /** 정비 창·탭이 닫힐 때 host가 부른다 */
  closeAll() {
    this.closePicker();
    this.modal.close();
  }

  /** 등급 하나 올린 프로필로 만든 Q/E와 지금 Q/E. uid가 없으면 지금 것만 */
  _built(uid = null) {
    const p = this.profile;
    const gems = uid == null ? p.gems : p.gems.map((g) => (g.uid === uid ? { ...g, tier: g.tier + 1 } : g));
    return buildSkills(p.skillBoard.sockets, gems, ABYSS_CLASSES[p.currentClass], this.stats);
  }

  /** 스킬 요약을 { 이름: 글 }로 */
  _texts(skill) {
    return skill ? Object.fromEntries(skillSummary(skill, { cooldownMul: this.stats.skillCooldownMul ?? 1 }).map((r) => [r.label, r.text])) : {};
  }

  /** Q/E 최종 수치. 고른 젬이 꽂혀 있으면 다음 등급일 때 바뀔 값을 초록 화살표로 함께 보여 준다 */
  _summary(sel) {
    const now = this._built();
    if (!now.q && !now.e) return '';
    const next = sel && sel.tier < GROWTH.maxTier ? this._built(sel.uid) : null;
    const rows = ['q', 'e'].filter((slot) => now[slot]).map((slot) => {
      const cur = this._texts(now[slot]);
      const up = next ? this._texts(next[slot]) : cur;
      const cells = Object.keys({ ...cur, ...up }).map((label) => {
        const arrow = up[label] !== cur[label] ? ` <b class="up">▶ ${up[label]}</b>` : '';
        return `<li><small>${label}</small> <span data-live="${slot}-${label}">${cur[label] ?? '-'}</span>${arrow}</li>`;
      }).join('');
      const linked = sel && this.links[slot].supports.some((g) => g.uid === sel.uid);
      // 적용 태그가 안 맞거나, 이 모양의 스킬이 쓰지 않는 값만 오르면(예: 강타 채굴 + 광역 폭발) 합성하기 전에 알린다
      const idle = linked && next && !Object.keys(up).some((label) => up[label] !== cur[label]);
      const note = linked && (idle || !supportApplies(sel.id, now[slot].gemId))
        ? `<p class="small sb-inert">⚠ [${ABYSS_GEMS[sel.id].name}] 등급을 올려도 이 스킬의 수치는 오르지 않습니다 (룬워드 조합에는 셉니다)</p>` : '';
      return `<div class="sb-sum-row ${slot}"><b>${slot.toUpperCase()} ${now[slot].name}</b><ul>${cells}</ul>${note}</div>`;
    }).join('');
    return `<div class="sb-sum">${rows}</div>`;
  }

  /** 보관함의 젬을 고르면 팝업이 열린다 (소켓 팝업에서 합성했을 때는 열지 않는다) */
  _select(uid) {
    this.selected = uid;
    if (uid != null && this.picking == null) {
      this.navIndex = Math.max(0, this.bagKeys.indexOf(uid));
      this.modal.kind = 'gem';
      this.modal.show(this._gemModal(this.profile.gems.find((g) => g.uid === uid), new Map()));
    }
    this._render();
  }

  /** 7E-3 팝업의 ◀ ▶ */
  _navGem(dir) {
    const nav = this.modal.kind === 'gem' && navStep(this.bagKeys, this.navIndex, dir);
    if (nav) this._select(nav.key);
  }

  // ── 명령 ─────────────────────────────────────────────

  /** 명령을 보내고 실패하면 알림·버저·소켓 흔들기. 성공하면 host가 다시 그린다 */
  _run(command, socketIndex, okSound, okText = null) {
    const r = this.send(command);
    if (!r.ok) {
      this.notify(r.reason, 'error');
      this.sound('gemDeny');
      this._shake(socketIndex);
      return r;
    }
    for (const id of r.discovered ?? []) this.notify(`히든 룬워드 발견! [${SKILL_RUNEWORDS[id].name}] 도감에 기록했습니다`, 'gold');
    if (okSound) this.sound(okSound);
    if (okText) this.notify(okText, 'craft');
    return r;
  }

  /** 3합성. 결과 젬을 바로 골라 한 번 반짝이게 한다 */
  _merge(gemId, tier) {
    const r = this._run(this.commands.merge(gemId, tier), null, 'rareSummon');
    if (!r.ok || !r.gem) return;
    this.notify(`${ABYSS_GEMS[gemId].name} T${r.gem.tier} 합성 완료 (Lv.${r.gem.level})`, 'craft');
    this.flash = { uid: r.gem.uid };
    this._select(r.gem.uid);
    this.flash = null;
  }

  _shake(i) {
    if (i == null || !this.el) return;
    const s = this.el.querySelector(`[data-sb-socket="${i}"]`);
    if (!s) return;
    s.classList.remove('shake');
    void s.offsetWidth; // 애니메이션을 처음부터 다시
    s.classList.add('shake');
    setTimeout(() => s.classList.remove('shake'), ABYSS_VIEW.board.shakeMs);
  }

  /** 보관함 젬 uid를 소켓 i에 (교체 포함) */
  _put(i, uid) {
    if (this.profile.skillBoard.sockets[i] === uid) return false;
    const prev = this.selected;
    const at = this.picking;
    this.selected = null; // 성공하면 host가 바로 다시 그리므로 미리 비운다
    const r = this._run(this.commands.socket(i, uid), i, 'gemSocket');
    if (!r.ok) this.selected = prev;
    else if (at != null) this.closePicker(); // 1클릭 장착이 끝나면 팝업을 닫는다
    return r.ok;
  }

  _tapSocket(i) {
    if (!this._gemAt(i) && i >= openSockets(this.profile)) {
      this.notify(`Lv.${socketOpenLevel(i)}에 열리는 소켓입니다`, '');
      this._shake(i);
      return null;
    }
    this.openPicker(i);
    return null;
  }

  // ── 끌어 놓기 (Pointer Events) ───────────────────────

  _down(e) {
    if (e.button > 0) return;
    const tile = e.target.closest('[data-sb-gem]');
    const sock = e.target.closest('[data-sb-socket]');
    if (!tile && !sock) return;
    const from = tile ? { kind: 'bag', uid: Number(tile.dataset.sbGem) } : { kind: 'socket', index: Number(sock.dataset.sbSocket) };
    if (from.kind === 'socket') from.uid = this.profile.skillBoard.sockets[from.index];
    const d = { from, x0: e.clientX, y0: e.clientY, id: e.pointerId, src: tile ?? sock, active: false, ghost: null, over: null, touch: e.pointerType === 'touch', moved: false };
    this.drag = d;
    // 손가락: 바로 쓸면 화면이 밀리고, 잠깐 누르고 있으면 젬을 집는다
    if (d.touch && from.uid != null) d.hold = setTimeout(() => this.drag === d && !d.moved && this._lift(d, d.x0, d.y0), ABYSS_VIEW.board.holdMs);
    this._onMove = (ev) => this._move(ev);
    this._onUp = (ev) => this._up(ev);
    window.addEventListener('pointermove', this._onMove);
    window.addEventListener('pointerup', this._onUp);
    window.addEventListener('pointercancel', this._onUp);
  }

  _move(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    if (!d.active) {
      if (d.from.uid == null) return; // 빈 소켓은 끌 것이 없다
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < ABYSS_VIEW.board.dragPx) return;
      if (d.touch) { // 누르기 전에 움직였다: 화면을 미는 손짓이다
        d.moved = true;
        return;
      }
      this._lift(d, e.clientX, e.clientY);
    }
    e.preventDefault();
    this._carry(d, e.clientX, e.clientY);
  }

  /** 젬을 집어 든다 */
  _lift(d, x, y) {
    d.active = true;
    const face = d.src.querySelector('.sb-gem');
    d.ghost = document.createElement('div');
    d.ghost.className = 'sb-ghost';
    d.ghost.innerHTML = face ? face.outerHTML : '';
    document.body.appendChild(d.ghost);
    d.src.classList.add('lifted');
    this.el.querySelector('.sb')?.classList.add('dragging', d.from.kind === 'socket' ? 'from-socket' : 'from-bag');
    this._carry(d, x, y);
    this._edge(d);
  }

  /** 끌다가 스크롤 상자의 위아래 끝에 닿으면 그쪽으로 민다 (아래쪽 젬을 위의 소켓까지 옮길 수 있게) */
  _edge(d) {
    const box = this.el.closest('#lobby-body, .ab-scroll');
    if (!box) return;
    const { edgePx, edgeStep } = ABYSS_VIEW.board;
    const step = () => {
      if (this.drag !== d) return;
      const r = box.getBoundingClientRect();
      const way = d.y < r.top + edgePx ? -1 : d.y > r.bottom - edgePx ? 1 : 0;
      if (way) {
        box.scrollTop += way * edgeStep;
        this._carry(d, d.x, d.y);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  _carry(d, x, y) {
    Object.assign(d, { x, y });
    d.ghost.style.transform = `translate(${x}px, ${y}px)`;
    const hit = document.elementFromPoint(x, y);
    const over = hit && this.el.contains(hit) ? hit.closest('[data-sb-socket], .sb-bag') : null;
    if (over !== d.over) {
      d.over?.classList.remove('drop');
      d.over = over;
      over?.classList.add('drop');
    }
  }

  _up(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this._endDrag();
    if (e.type === 'pointercancel') return;
    if (!d.active && d.moved) return;
    const still = d.touch && d.active && Math.hypot(d.x - d.x0, d.y - d.y0) < ABYSS_VIEW.board.dragPx; // 천천히 누른 것도 누르기다
    if (!d.active || still) {
      // 끌지 않고 뗐으면 클릭
      if (d.from.kind === 'bag') this._select(this.selected === d.from.uid ? null : d.from.uid);
      else this._tapSocket(d.from.index);
      return;
    }
    const target = d.over;
    if (!target) return;
    if (target.classList.contains('sb-bag')) {
      if (d.from.kind === 'socket') this._run(this.commands.unsocket(d.from.index), d.from.index, 'gemUnsocket');
      return;
    }
    const i = Number(target.dataset.sbSocket);
    if (d.from.kind === 'bag') this._put(i, d.from.uid);
    else if (i !== d.from.index) this._run(this.commands.swap(d.from.index, i), i, 'gemSocket');
  }

  _endDrag() {
    const d = this.drag;
    if (!d) return;
    clearTimeout(d.hold);
    window.removeEventListener('pointermove', this._onMove);
    window.removeEventListener('pointerup', this._onUp);
    window.removeEventListener('pointercancel', this._onUp);
    d.ghost?.remove();
    d.over?.classList.remove('drop');
    d.src?.classList.remove('lifted');
    this.el?.querySelector('.sb')?.classList.remove('dragging', 'from-socket', 'from-bag');
    this.drag = null;
  }
}
