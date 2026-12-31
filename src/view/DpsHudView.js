// 6Z 딜 측정 HUD(시계·누적 피해·등급)와 결과 창. 원정과 심연 화면 위에 똑같이 얹는다
import { DPS_GRADES, DPS_RULES } from '../data/dpsChallenge.js';
import { closeButton, wireOverlayDismiss } from './overlayDismiss.js';
import { shardIcon } from './trialShopHtml.js';
import { gradeBadge, number, rankLine, registerRow, rewardRow } from './dpsBoardHtml.js';
import { damageShareHtml } from './damageShareHtml.js';
import { DPS_VIEW } from './theme.js';

const TEMPLATE = `<div class="dps-panel" role="status" aria-live="off">
    <div class="dps-clock"><b>30.0</b><small>s</small></div>
    <div class="dps-count"><strong>0</strong><span class="dps-now"></span></div>
    <span class="dps-bar"><i></i></span>
  </div>
  <section class="overlay dps-result" role="dialog" aria-modal="true" aria-label="측정 결과" hidden></section>`;

export class DpsHudView {
  constructor({ onRetry, onBoard, onShop, onLobby, onName }) {
    this.cb = { onRetry, onBoard, onShop, onLobby, onName };
    document.getElementById('dps-hud')?.remove();
    this.root = document.createElement('div');
    this.root.id = 'dps-hud';
    this.root.innerHTML = TEMPLATE;
    document.getElementById('game').parentElement.append(this.root);
    document.body.classList.add('dps-mode');
    this.q = (sel) => this.root.querySelector(sel);
    this.shown = {};
    this.root.onclick = (e) => {
      const { dps } = e.target.closest('[data-dps]')?.dataset ?? {};
      if (dps) this.cb[dps]();
    };
    this.root.onsubmit = (e) => {
      e.preventDefault();
      const r = this.cb.onName(this.q('#dps-name').value);
      const form = this.q('.dps-register');
      if (r.ok) form.remove();
      else form.querySelector('span').textContent = r.reason;
    };
    this.root.onkeydown = (e) => { if (e.target.id === 'dps-name' && e.key !== 'Escape') e.stopPropagation(); }; // 이름을 적는 동안 게임 단축키 막기
  }

  _set(sel, key, value, apply) {
    if (this.shown[key] === value) return;
    this.shown[key] = value;
    apply(this.q(sel), value);
  }

  update(meter) {
    this._set('.dps-clock b', 'clock', (meter.leftMs / 1000).toFixed(1), (el, v) => { el.textContent = v; });
    this._set('.dps-panel', 'urgent', !meter.done && meter.leftMs <= DPS_RULES.urgentMs, (el, v) => el.classList.toggle('urgent', v));
    this._set('.dps-count strong', 'total', number(meter.totalDamage), (el, v) => { el.textContent = v; });
    this._set('.dps-now', 'grade', meter.grade.id, (el, v) => { el.innerHTML = gradeBadge(v); });
    const { index } = meter.grade;
    const from = DPS_GRADES[index].min[meter.mode];
    const to = DPS_GRADES[index + 1]?.min[meter.mode];
    this._set('.dps-bar i', 'bar', to ? Math.floor(((meter.totalDamage - from) / (to - from)) * 50) * 2 : 100, (el, v) => { el.style.width = `${v}%`; });
    this._set('.dps-bar', 'color', DPS_VIEW.grades[meter.grade.id], (el, v) => el.style.setProperty('--g', v));
  }

  gradeUp() {
    const el = this.q('.dps-now');
    el.classList.remove('up');
    void el.offsetWidth; // 같은 애니메이션을 처음부터 다시
    el.classList.add('up');
  }

  timeUp() {
    this.q('.dps-panel').classList.add('over');
  }

  showResult({ result, share, done, saved }) {
    const box = this.q('.dps-result');
    const pct = done.gain === null ? '' : `<small class="${done.gain >= 0 ? 'up' : 'down'}">${done.gain >= 0 ? '▲' : '▼'} ${done.gain >= 0 ? '+' : ''}${(done.gain * 100).toFixed(1)}%</small>`;
    const stat = (label, value, extra = '') => `<li><small>${label}</small><b>${value}</b>${extra}</li>`;
    box.innerHTML = `<div class="overlay-box">
      <header class="box-head"><h2>측정 결과</h2>${closeButton('data-dps="onLobby"')}</header>
      <div class="dps-final">${gradeBadge(result.grade, 'huge')}<div>${done.isNew ? '<span class="dps-new">NEW RECORD!</span>' : ''}<strong>${number(result.totalDamage)}</strong>${pct}</div></div>
      <ul class="dps-stats">${stat('초당 피해', number(result.dps))}${stat('최고 한 방', number(result.maxHit))}${stat('이전 최고', done.previous ? number(done.previous) : '—')}</ul>
      ${damageShareHtml(share)}
      ${done.shards ? `<p class="dps-shards">${shardIcon()}<span>시련의 조각</span><b>+${done.shards}</b>${done.reward ? '' : '<small>등급 상승 차액</small>'}</p>` : ''}
      ${done.reward ? `<p class="dps-daily ready"><span>오늘의 보상 ${gradeBadge(done.rewardGrade)}</span>${rewardRow(done.reward)}</p>` : '<p class="dps-daily"><span>오늘의 보상</span><b>받음</b></p>'}
      <button type="button" class="dps-rank" data-dps="onBoard" title="순위표 보기"></button>
      ${registerRow(saved)}
      <div class="foot"><button type="button" class="primary" data-dps="onRetry">다시 측정</button><button type="button" class="aux" data-dps="onShop">시련 교환소</button><button type="button" data-dps="onLobby">로비로</button></div>
    </div>`;
    box.hidden = false;
    wireOverlayDismiss(box, () => this.cb.onLobby());
    box.querySelector('[data-dps="onRetry"]').focus({ preventScroll: true });
  }

  showRank(board) {
    const el = this.q('.dps-rank');
    if (el) el.innerHTML = rankLine(board);
  }

  destroy() {
    document.body.classList.remove('dps-mode');
    this.root.remove();
  }
}
