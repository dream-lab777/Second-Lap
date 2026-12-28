// 5B 핫픽스: 직접 끼우는 6소켓 스킬 보드. 로비 심연 탭과 탐사 중 Tab 창이 같이 쓴다.
// 상태는 바꾸지 않고, 사용자의 끌어 놓기·클릭을 명령 객체로 바꿔 host의 send()로 넘긴다.
// 드래그는 HTML5 drag 대신 Pointer Events로 만들어 마우스와 터치가 똑같이 동작한다
import { ABYSS_GEMS, SKILL_BOARD, SKILL_RUNEWORDS, SKILL_TAG_NAMES } from '../data/abyssSkills.js';
import { GROWTH, GEM_GROWTH, TIER_COLORS } from '../data/growth.js';
import { pickMergeSet } from '../core/growth.js';
import {
  resolveLinks, findRuneword, buildSkills, skillSummary, supportApplies, gemEffectParts, gemTierPreview,
} from '../core/abyss/abyssSkillEngine.js';
import { ABYSS_CLASSES } from '../data/abyssClasses.js';
import { heroStats, openSockets, socketOpenLevel } from '../core/abyss/abyssProfile.js';
import { ABYSS_VIEW } from './theme.js';
import { elementBadge } from './elementBadge.js';
import { tierTag, useExpBar } from './forgeHtml.js';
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
 * @param commands { socket(i, uid), unsocket(i), swap(a, b), merge(gemId, tier) } → 명령 객체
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
    this.picking = null; // 6L 빈 소켓을 눌러 연 젬 고르기 창의 소켓 번호
    this.flash = null; // 방금 합성한 젬 { uid }
  }

  /** host가 그린 빈 칸(el)에 보드를 그리고 입력을 붙인다. host가 다시 그릴 때마다 부른다. stats는 탐사 중 소모품까지 든 최종 스탯 (없으면 프로필로 계산) */
  mount(el, profile, stats = null) {
    if (!el) return;
    this._endDrag();
    this.el = el;
    this.profile = profile;
    this.stats = stats ?? heroStats(profile);
    if (this.selected != null && !profile.gems.some((g) => g.uid === this.selected)) this.selected = null;
    if (this.picking != null && profile.skillBoard.sockets[this.picking] != null) this.picking = null;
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
      const b = e.target.closest('[data-sb-merge]');
      if (b && !b.disabled) this._merge(b.dataset.sbMerge, Number(b.dataset.tier));
      if (e.target.closest('[data-sb-clear]')) this._select(null);
      const pick = e.target.closest('[data-sb-pick]');
      if (pick) {
        const i = this.picking;
        this.picking = null;
        if (!this._put(i, Number(pick.dataset.sbPick))) this._render();
      } else if (this.picking != null && (e.target.closest('[data-sb-pick-close]') || e.target.classList.contains('sb-picker'))) {
        this.picking = null;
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
    const sel = this.selected != null ? p.gems.find((g) => g.uid === this.selected) : null;
    const slotOfLink = (state) => (state === 'q' || state === 'e' ? state : null);

    const weaponEl = abyssWeaponElement(p.equipment);
    // 6B: 액티브 젬은 속성 배지 ([무기] 스킬은 지금 장착한 무기 속성)
    const elOf = (def) => (def.kind === 'active' ? elementBadge(skillElement(def.id, weaponEl)) : '');
    const gemFace = (g, { small = false } = {}) => {
      const def = ABYSS_GEMS[g.id];
      const k = kindOf(g.id);
      return `<span class="sb-gem ${k}${small ? ' small' : ''}"><i class="sb-gem-icon"></i><b>${def.name}</b><small${this.flash?.uid === g.uid ? ' class="sb-flash"' : ''}><i class="tier-mark" style="--tier:${TIER_COLORS[g.tier - 1]}">T${g.tier}</i> Lv.${g.level}</small>${elOf(def)}${small ? tagBadges(def, 2) : ''}</span>`;
    };
    const open = openSockets(p);
    const socket = (i) => {
      if (i >= open && !this._gemAt(i)) return `<div class="sb-socket locked" data-sb-socket="${i}" aria-label="${i + 1}번 소켓 잠김"><em class="sb-num">${i + 1}</em><span class="sb-empty">Lv.${socketOpenLevel(i)}</span></div>`;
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
    // 6H: 소켓에 끼우지 않은 같은 종류·등급은 한 칸에 겹친다 (대표는 가장 많이 키운 것)
    const stacks = new Map();
    for (const g of p.gems) {
      const key = placed.has(g.uid) ? g.uid : `${g.id}:${g.tier}`;
      const st = stacks.get(key);
      if (!st) stacks.set(key, { gem: g, count: 1 });
      else {
        st.count += 1;
        if (g.level > st.gem.level || (g.level === st.gem.level && g.exp > st.gem.exp)) st.gem = g;
      }
    }
    const bag = [...stacks.values()].sort((a, b) => ORDER[kindOf(a.gem.id)] - ORDER[kindOf(b.gem.id)] || a.gem.id.localeCompare(b.gem.id) || b.gem.tier - a.gem.tier || a.gem.uid - b.gem.uid).map(({ gem: g, count }) => {
      const at = placed.get(g.uid);
      const ready = at == null && count >= GROWTH.mergeCount && g.tier < GROWTH.maxTier;
      return `<div class="sb-tile${g.uid === this.selected ? ' on' : ''}${at != null ? ' placed' : ''}${ready ? ' mergeable' : ''}" data-sb-gem="${g.uid}" role="button" tabindex="0">
        ${gemFace(g, { small: true })}${at != null ? `<em class="sb-at">${at + 1}번</em>` : count > 1 ? `<em class="sb-at count">×${count}</em>` : ''}</div>`;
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
    ${this.picking != null ? this._picker([...stacks.values()].filter((st) => !placed.has(st.gem.uid)), gemFace) : ''}</div>`;
    for (const [q, top, left] of keep) if (q === '.sb-bag' || sameGem) this.el.querySelector(q).scrollTo(left, top);
    const codex = this.el.querySelector('.sb-codex');
    if (codex) codex.ontoggle = () => { this.codexOpen = codex.open; };
  }

  /** 6L 빈 소켓 1클릭 장착: 끼우지 않은 젬만 모아 보여 주고, 누르면 그 소켓에 바로 끼운다 */
  _picker(stacks, gemFace) {
    const list = stacks.sort((a, b) => ORDER[kindOf(a.gem.id)] - ORDER[kindOf(b.gem.id)] || b.gem.tier - a.gem.tier || b.gem.level - a.gem.level);
    const tiles = list.map(({ gem: g, count }) => `<button type="button" class="sb-pick-tile" data-sb-pick="${g.uid}"><span class="sb-pick-face">${gemFace(g)}</span><small>${gemEffectParts(g.id, g.level, g.tier).main}</small>${count > 1 ? `<em>×${count}</em>` : ''}</button>`).join('');
    return `<div class="sb-picker" role="dialog" aria-label="젬 고르기"><div class="sb-picker-box"><header><b>${this.picking + 1}번 소켓에 끼울 젬</b><button type="button" data-sb-pick-close aria-label="닫기">✕</button></header>
      <div class="sb-pick-list">${tiles || '<p class="muted small">끼울 수 있는 젬이 없습니다. 심연 몬스터와 상자에서 얻습니다</p>'}</div></div></div>`;
  }

  /** 접이식 히든 룬워드 도감. 6H: 발견 전에는 효과와 추리 문구만 보이고 조합은 ??? */
  _codex(words) {
    const known = this.profile.runewords;
    const awake = new Set(Object.values(words).filter(Boolean).map((w) => w.id));
    const list = Object.values(SKILL_RUNEWORDS);
    const rank = (rw) => (awake.has(rw.id) ? 0 : known[rw.id] ? 1 : 2);
    const rows = [...list].sort((a, b) => rank(a) - rank(b)).map((rw) => {
      if (!known[rw.id]) return `<li class="sb-rw hidden"><b>[${rw.effect}]</b><p class="small">“${rw.hint}”</p><div class="sb-rw-recipe"><i class="miss">조합 ???</i></div></li>`;
      const recipe = [rw.active, ...rw.supports].map((id) => ABYSS_GEMS[id].name).join(' + ');
      return `<li class="sb-rw ${awake.has(rw.id) ? 'awake' : 'ready'}"><b>${awake.has(rw.id) ? '★ ' : ''}${rw.name}</b> <small>${awake.has(rw.id) ? '각성 중' : '발견함'}</small><div class="sb-rw-recipe">${recipe}</div><p class="small">${rw.desc}</p></li>`;
    }).join('');
    return `<details class="sb-codex"${this.codexOpen ? ' open' : ''}>
      <summary>히든 룬워드 도감 <small>발견 ${list.filter((r) => known[r.id]).length}/${list.length}${awake.size ? ` · 각성 ${awake.size}` : ''}</small></summary>
      <ul class="sb-rw-list">${rows}</ul></details>`;
  }

  /** 고른 젬의 상세: 사용 경험치와 3합성 */
  _detail(g, placed) {
    if (!g) return `<div class="sb-detail empty"><p class="small"><b>보관함의 젬을 누르면</b> 설명과 3합성이 여기에 나옵니다</p>
      <p class="muted small">빈 소켓을 누르면 젬을 골라 바로 끼웁니다 · 끌어 놓거나, 눌러 고른 뒤 소켓을 눌러도 됩니다 · 소켓끼리 끌면 자리 바꾸기 · 꽂힌 젬을 보관함으로 끌거나 소켓을 누르면(PC 우클릭) 해제 · 액티브는 2개까지 (2개면 1~3번 Q, 4~6번 E)</p></div>`;
    const def = ABYSS_GEMS[g.id];
    const max = g.tier >= GROWTH.maxTier;
    const spare = this.profile.gems.filter((x) => x.id === g.id && x.tier === g.tier && !placed.has(x.uid)).length;
    const heir = pickMergeSet(this.profile.gems, g.id, g.tier, (uid) => placed.has(uid))[0] ?? g;
    const { main, bonus } = gemEffectParts(g.id, g.level, g.tier);
    const lit = this.flash?.uid === g.uid ? ' sb-flash' : '';
    const rows = gemTierPreview(g.id, g.level, g.tier);
    const preview = max ? '<p class="small gold">최고 등급입니다</p>' : `<div class="sb-next"><small>T${g.tier} → T${g.tier + 1} 합성하면</small>
      <ul>${rows.map((r) => `<li>${r.label} ${r.from} <b class="up">▶ ${r.to}</b></li>`).join('')}</ul></div>`;
    const at = placed.get(g.uid);
    return `<div class="sb-detail ${kindOf(g.id)}">
      <div class="sb-detail-head"><div><b>${def.name}</b> ${tierTag(g.tier)} <small>${KIND_NAME[kindOf(g.id)]} · Lv.${g.level}${at != null ? ` · ${at + 1}번 소켓` : ''}</small></div>
        <div class="sb-detail-btns">
          <button type="button" class="primary" data-sb-merge="${g.id}" data-tier="${g.tier}" ${max || spare < GROWTH.mergeCount ? 'disabled' : ''} title="같은 젬·같은 등급 3개 → 다음 등급 1개">${max ? '최고 등급' : `3개 합성 (${spare}/${GROWTH.mergeCount})`}</button>
          <button type="button" data-sb-clear aria-label="선택 해제">✕</button>
        </div></div>
      <p class="sb-effect${lit}"><b>Lv.${g.level}:</b> ${main}</p>${bonus ? `<p class="sb-bonus${lit}">${bonus}</p>` : ''}
      ${useExpBar(g, GEM_GROWTH.expBase)}
      ${preview}${!max && spare >= GROWTH.mergeCount ? `<p class="muted small">가장 많이 키운 젬의 레벨(Lv.${heir.level})을 물려받습니다</p>` : !max && at != null ? '<p class="muted small">소켓에 낀 젬은 재료로 쓰지 않습니다. 합성으로 레벨을 물려주려면 먼저 빼세요</p>' : ''}
      ${def.kind === 'active' ? elementBadge(skillElement(def.id, abyssWeaponElement(this.profile.equipment)), { withDesc: true }) : ''}${def.weapon ? '<small class="muted"> [무기] 스킬은 장착 무기 속성을 따른다</small>' : ''}
      ${tagsOf(def).length ? `<div class="sb-detail-tags">${def.kind === 'active' ? '' : '<small>효과가 듣는 스킬</small>'}${tagBadges(def, 9)}</div>` : ''}
      ${def.kind === 'active' ? `<p class="small">${def.desc}</p>` : ''}
      <p class="muted small">${at != null ? '다른 소켓을 누르면 자리를 옮깁니다' : '이제 끼울 소켓을 누르세요'}</p></div>`;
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
    this.selected = null; // 성공하면 host가 바로 다시 그리므로 미리 비운다
    const r = this._run(this.commands.socket(i, uid), i, 'gemSocket');
    if (!r.ok) this.selected = prev;
    return r.ok;
  }

  _tapSocket(i) {
    if (this.selected != null) return this._put(i, this.selected);
    if (this._gemAt(i)) return this._run(this.commands.unsocket(i), i, 'gemUnsocket');
    if (i >= openSockets(this.profile)) {
      this.notify(`Lv.${socketOpenLevel(i)}에 열리는 소켓입니다`, '');
      this._shake(i);
      return null;
    }
    this.picking = i;
    this._render();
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
