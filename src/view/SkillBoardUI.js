// 5B 핫픽스: 직접 끼우는 6소켓 스킬 보드. 로비 심연 탭과 탐사 중 Tab 창이 같이 쓴다.
// 상태는 바꾸지 않고, 사용자의 끌어 놓기·클릭을 명령 객체로 바꿔 host의 send()로 넘긴다.
// 드래그는 HTML5 drag 대신 Pointer Events로 만들어 마우스와 터치가 똑같이 동작한다
import { ABYSS_GEMS, SKILL_BOARD, SKILL_RUNEWORDS, SKILL_TAG_NAMES } from '../data/abyssSkills.js';
import { ABYSS_GEM_LEVEL } from '../data/abyssBalance.js';
import {
  resolveLinks, findRuneword, buildSkills, skillSummary, supportApplies, gemEffectParts, gemLevelPreview,
} from '../core/abyss/abyssSkillEngine.js';
import { ABYSS_CLASSES } from '../data/abyssClasses.js';
import { gemLevelCost, heroStats } from '../core/abyss/abyssProfile.js';
import { ABYSS_VIEW } from './theme.js';
import { elementBadge } from './elementBadge.js';
import { skillElement, abyssWeaponElement } from '../core/elementEffects.js';

const kindOf = (id) => {
  const g = ABYSS_GEMS[id];
  return g.kind === 'active' ? 'active' : g.rare ? 'rare' : 'support';
};
const KIND_NAME = { active: '액티브 스킬석', support: '보조 룬', rare: '희귀 보조 룬' };
const ORDER = { active: 0, support: 1, rare: 2 };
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
 * @param commands { socket(i, uid), unsocket(i), swap(a, b), level(uid) } → 명령 객체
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
    this.flash = null; // 방금 레벨업한 젬 { uid, before: 레벨업 전 요약 글 }
  }

  /** host가 그린 빈 칸(el)에 보드를 그리고 입력을 붙인다. host가 다시 그릴 때마다 부른다. stats는 탐사 중 소모품까지 든 최종 스탯 (없으면 프로필로 계산) */
  mount(el, profile, stats = null) {
    if (!el) return;
    this._endDrag();
    this.el = el;
    this.profile = profile;
    this.stats = stats ?? heroStats(profile);
    if (this.selected != null && !profile.gems.some((g) => g.uid === this.selected)) this.selected = null;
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
    el.oncontextmenu = (e) => {
      const s = e.target.closest('[data-sb-socket]');
      if (!s) return;
      e.preventDefault();
      if (this._gemAt(Number(s.dataset.sbSocket))) this._run(this.commands.unsocket(Number(s.dataset.sbSocket)), Number(s.dataset.sbSocket), 'gemUnsocket');
    };
    el.onclick = (e) => {
      const b = e.target.closest('[data-sb-level]');
      if (b && !b.disabled) this._level(Number(b.dataset.sbLevel));
      if (e.target.closest('[data-sb-clear]')) this._select(null);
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
    const sel = this.selected != null ? p.gems.find((g) => g.uid === this.selected) : null;
    const slotOfLink = (state) => (state === 'q' || state === 'e' ? state : null);

    const weaponEl = abyssWeaponElement(p.equipment);
    // 6B: 액티브 젬은 속성 배지 ([무기] 스킬은 지금 장착한 무기 속성)
    const elOf = (def) => (def.kind === 'active' ? elementBadge(skillElement(def.id, weaponEl)) : '');
    const gemFace = (g, { small = false } = {}) => {
      const def = ABYSS_GEMS[g.id];
      const k = kindOf(g.id);
      return `<span class="sb-gem ${k}${small ? ' small' : ''}"><i class="sb-gem-icon"></i><b>${def.name}</b><small${this.flash?.uid === g.uid ? ' class="sb-flash"' : ''}>Lv.${g.level}</small>${elOf(def)}${small ? tagBadges(def, 2) : ''}</span>`;
    };
    const socket = (i) => {
      const g = this._gemAt(i);
      const link = this.links.q?.indices.includes(i) ? 'q' : this.links.e?.indices.includes(i) ? 'e' : '';
      const cls = ['sb-socket', g ? 'filled' : 'empty', link && `link-${link}`, sel && 'ready'].filter(Boolean).join(' ');
      return `<div class="${cls}" data-sb-socket="${i}" role="button" tabindex="0" aria-label="${i + 1}번 소켓${g ? ` ${ABYSS_GEMS[g.id].name}` : ' 비어 있음'}">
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
    if (mode === 0) badges.push('<span class="sb-badge off">액티브 스킬석을 소켓에 끼워주세요</span>');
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
    const bag = [...p.gems].sort((a, b) => ORDER[kindOf(a.id)] - ORDER[kindOf(b.id)] || a.id.localeCompare(b.id) || a.uid - b.uid).map((g) => {
      const at = placed.get(g.uid);
      return `<div class="sb-tile${g.uid === this.selected ? ' on' : ''}${at != null ? ' placed' : ''}" data-sb-gem="${g.uid}" role="button" tabindex="0">
        ${gemFace(g, { small: true })}${at != null ? `<em class="sb-at">${at + 1}번</em>` : ''}</div>`;
    }).join('');

    // 6D: 보드·상세·보관함 세 덩어리. 로비는 한 화면에 나눠 놓고(lobby.css) 탐사 중 창은 차례로 쌓는다
    const keep = ['.sb-side', '.sb-bag'].map((q) => [q, this.el.querySelector(q)?.scrollTop ?? 0, this.el.querySelector(q)?.scrollLeft ?? 0]);
    const sameGem = this.shownGem === this.selected;
    this.shownGem = this.selected;
    this.el.innerHTML = `<div class="sb mode-${mode}">
      <div class="sb-main"><div class="sb-badges">${badges.join('')}</div>
        <div class="sb-board"><div class="sb-row">${row(0)}</div>${line(SKILL_BOARD.half - 1)}<div class="sb-row">${row(SKILL_BOARD.half)}</div></div></div>
      <div class="sb-side">${this._detail(sel, placed)}${this._summary(sel)}${this._codex(words)}</div>
      <div class="sb-store"><h4 class="sb-bag-title">젬 보관함 ${p.gems.length}개</h4>
        <div class="sb-bag">${bag || '<p class="muted small">젬이 없습니다</p>'}</div></div>
    </div>`;
    for (const [q, top, left] of keep) if (q === '.sb-bag' || sameGem) this.el.querySelector(q).scrollTo(left, top);
    const codex = this.el.querySelector('.sb-codex');
    if (codex) codex.ontoggle = () => { this.codexOpen = codex.open; };
  }

  /** 6A: 접이식 룬워드 도감 12종. 발동 중이면 강조, 아니면 가진 젬으로 조합 힌트를 준다 */
  _codex(words) {
    const owned = new Set(this.profile.gems.map((g) => g.id));
    const awake = new Set(Object.values(words).filter(Boolean).map((w) => w.id));
    const list = Object.values(SKILL_RUNEWORDS);
    const rows = list.map((rw) => {
      const parts = [rw.active, ...rw.supports];
      const have = parts.filter((id) => owned.has(id));
      const recipe = parts.map((id) => `<i class="${owned.has(id) ? 'have' : 'miss'}">${owned.has(id) ? ABYSS_GEMS[id].name : '???'}</i>`).join(' + ');
      if (awake.has(rw.id)) {
        return `<li class="sb-rw awake"><b>★ ${rw.name}</b> <small>각성 중</small><div class="sb-rw-recipe">${parts.map((id) => ABYSS_GEMS[id].name).join(' + ')}</div><p class="small">${rw.desc}</p></li>`;
      }
      if (have.length === parts.length) {
        return `<li class="sb-rw ready"><b>${rw.name}</b> <small>재료를 모두 가졌습니다 · 한 링크에 모아 보세요</small><div class="sb-rw-recipe">${recipe}</div></li>`;
      }
      const hint = have.length
        ? `<small>가진 젬 ${have.length}개가 들어가는 조합 · ${parts.length - have.length}개가 더 필요</small>`
        : '<small>아직 단서가 없습니다</small>';
      return `<li class="sb-rw hidden"><b>??? </b>${hint}<div class="sb-rw-recipe">${recipe}</div></li>`;
    }).join('');
    return `<details class="sb-codex"${this.codexOpen ? ' open' : ''}>
      <summary>룬워드 도감 <small>${awake.size ? `각성 ${awake.size}` : ''} · 12종 (액티브 1 + 보조 2를 한 링크에)</small></summary>
      <ul class="sb-rw-list">${rows}</ul></details>`;
  }

  /** 고른 젬의 상세와 정수 레벨업 */
  _detail(g, placed) {
    if (!g) return `<div class="sb-detail empty"><p class="small"><b>보관함의 젬을 누르면</b> 설명과 레벨업(정수 ◆${this.profile.essence})이 여기에 나옵니다</p>
      <p class="muted small">젬을 소켓으로 끌어 놓거나, 눌러 고른 뒤 소켓을 누르세요 · 소켓끼리 끌면 자리 바꾸기 · 꽂힌 젬을 보관함으로 끌거나 소켓을 누르면(PC 우클릭) 해제 · 액티브는 2개까지 (2개면 1~3번 Q, 4~6번 E)</p></div>`;
    const def = ABYSS_GEMS[g.id];
    const max = g.level >= ABYSS_GEM_LEVEL.max;
    const cost = gemLevelCost(g.level);
    const { main, bonus } = gemEffectParts(g.id, g.level);
    const lit = this.flash?.uid === g.uid ? ' sb-flash' : '';
    const rows = gemLevelPreview(g.id, g.level);
    const preview = max ? '<p class="small gold">최대 레벨입니다</p>' : `<div class="sb-next"><small>현재 (Lv.${g.level}) → 다음 (Lv.${g.level + 1})</small>
      <ul>${rows.map((r) => `<li>${r.label} ${r.from} <b class="up">▶ ${r.to}</b></li>`).join('')}</ul></div>`;
    const at = placed.get(g.uid);
    return `<div class="sb-detail ${kindOf(g.id)}">
      <div class="sb-detail-head"><div><b>${def.name}</b> <small>${KIND_NAME[kindOf(g.id)]} · Lv.${g.level}${at != null ? ` · ${at + 1}번 소켓` : ''}</small></div>
        <div class="sb-detail-btns">
          <button type="button" class="primary" data-sb-level="${g.uid}" ${max || this.profile.essence < cost ? 'disabled' : ''}>${max ? '최대 레벨' : `레벨업 ◆${cost}`}</button>
          <button type="button" data-sb-clear aria-label="선택 해제">✕</button>
        </div></div>
      <p class="sb-effect${lit}"><b>Lv.${g.level}:</b> ${main}</p>${bonus ? `<p class="sb-bonus${lit}">${bonus}</p>` : ''}
      ${preview}
      ${def.kind === 'active' ? elementBadge(skillElement(def.id, abyssWeaponElement(this.profile.equipment)), { withDesc: true }) : ''}${def.weapon ? '<small class="muted"> [무기] 스킬은 장착 무기 속성을 따른다</small>' : ''}
      ${tagsOf(def).length ? `<div class="sb-detail-tags">${def.kind === 'active' ? '' : '<small>효과가 듣는 스킬</small>'}${tagBadges(def, 9)}</div>` : ''}
      ${def.kind === 'active' ? `<p class="small">${def.desc}</p>` : ''}
      <p class="muted small">${at != null ? '다른 소켓을 누르면 자리를 옮깁니다' : '이제 끼울 소켓을 누르세요'}</p></div>`;
  }

  /** 레벨 하나 올린 프로필로 만든 Q/E와 지금 Q/E. uid가 없으면 지금 것만 */
  _built(uid = null) {
    const p = this.profile;
    const gems = uid == null ? p.gems : p.gems.map((g) => (g.uid === uid ? { ...g, level: g.level + 1 } : g));
    return buildSkills(p.skillBoard.sockets, gems, ABYSS_CLASSES[p.currentClass], this.stats);
  }

  /** 스킬 요약을 { 이름: 글 }로 */
  _texts(skill) {
    return skill ? Object.fromEntries(skillSummary(skill, { cooldownMul: this.stats.skillCooldownMul ?? 1 }).map((r) => [r.label, r.text])) : {};
  }

  /** Q/E 최종 수치. 고른 젬이 꽂혀 있으면 레벨업했을 때 바뀔 값을 초록 화살표로 함께 보여 준다 */
  _summary(sel) {
    const now = this._built();
    if (!now.q && !now.e) return '';
    const next = sel && sel.level < ABYSS_GEM_LEVEL.max ? this._built(sel.uid) : null;
    const rows = ['q', 'e'].filter((slot) => now[slot]).map((slot) => {
      const cur = this._texts(now[slot]);
      const up = next ? this._texts(next[slot]) : cur;
      const before = this.flash?.before[slot];
      const cells = Object.keys({ ...cur, ...up }).map((label) => {
        const lit = before && before[label] !== cur[label] ? ' class="sb-flash"' : '';
        const arrow = up[label] !== cur[label] ? ` <b class="up">▶ ${up[label]}</b>` : '';
        return `<li><small>${label}</small> <span${lit} data-live="${slot}-${label}">${cur[label] ?? '-'}</span>${arrow}</li>`;
      }).join('');
      const linked = sel && this.links[slot].supports.some((g) => g.uid === sel.uid);
      // 적용 태그가 안 맞거나, 이 모양의 스킬이 쓰지 않는 값만 오르면(예: 강타 채굴 + 광역 폭발) 정수를 쓰기 전에 알린다
      const idle = linked && next && !Object.keys(up).some((label) => up[label] !== cur[label]);
      const note = linked && (idle || !supportApplies(sel.id, now[slot].gemId))
        ? `<p class="small sb-inert">⚠ [${ABYSS_GEMS[sel.id].name}] 레벨을 올려도 이 스킬의 수치는 오르지 않습니다 (룬워드 조합에는 셉니다)</p>` : '';
      return `<div class="sb-sum-row ${slot}"><b>${slot.toUpperCase()} ${now[slot].name}</b><ul>${cells}</ul>${note}</div>`;
    }).join('');
    return `<div class="sb-sum">${rows}</div>`;
  }

  _select(uid) {
    this.selected = uid;
    this._render();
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
    if (okSound) this.sound(okSound);
    if (okText) this.notify(okText, 'craft');
    return r;
  }

  /** 정수 레벨업. 바뀐 숫자를 다음 그리기에서 한 번 반짝이게 한다 */
  _level(uid) {
    const g = this.profile.gems.find((x) => x.uid === uid);
    if (!g) return;
    const built = this._built();
    const rows = gemLevelPreview(g.id, g.level);
    this.flash = { uid, before: { q: this._texts(built.q), e: this._texts(built.e) } };
    const text = `${ABYSS_GEMS[g.id].name} Lv.${g.level + 1} · ${rows.map((r) => `${r.label} ${r.from} → ${r.to}`).join(' · ')}`;
    this._run(this.commands.level(uid), null, 'anvil', text); // host가 이 안에서 다시 그린다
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
    if (this.profile.skillBoard.sockets[i] === uid) return;
    const prev = this.selected;
    this.selected = null; // 성공하면 host가 바로 다시 그리므로 미리 비운다
    const r = this._run(this.commands.socket(i, uid), i, 'gemSocket');
    if (!r.ok) this.selected = prev;
  }

  _tapSocket(i) {
    if (this.selected != null) return this._put(i, this.selected);
    if (this._gemAt(i)) return this._run(this.commands.unsocket(i), i, 'gemUnsocket');
    this.notify('보관함에서 젬을 먼저 고르거나 끌어 오세요', '');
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
    this.drag = { from, x0: e.clientX, y0: e.clientY, id: e.pointerId, src: tile ?? sock, active: false, ghost: null, over: null };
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
      d.active = true;
      const face = d.src.querySelector('.sb-gem');
      d.ghost = document.createElement('div');
      d.ghost.className = 'sb-ghost';
      d.ghost.innerHTML = face ? face.outerHTML : '';
      document.body.appendChild(d.ghost);
      d.src.classList.add('lifted');
      this.el.querySelector('.sb')?.classList.add('dragging', d.from.kind === 'socket' ? 'from-socket' : 'from-bag');
    }
    e.preventDefault();
    d.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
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
    if (!d.active) {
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
