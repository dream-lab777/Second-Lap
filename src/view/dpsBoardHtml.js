// 6Z [딜 측정] 화면의 HTML: 준비(거암·내 최고 기록·일일 보상)와 순위표, 결과 창이 같이 쓰는 조각. 상태는 읽기만 한다
import { DPS_GRADES, DPS_MODES, DPS_REWARDS, DPS_SHARDS, NICKNAME } from '../data/dpsChallenge.js';
import { EXPEDITION_FOCUS } from '../data/focus.js';
import { ABYSS_CLASSES } from '../data/abyssClasses.js';
import { dailyReady, gradeOf, myScore, weeklyReward } from '../core/dpsChallenge.js';
import { iconHtml, pictureHtml, spriteIcon } from './assetLoader.js';
import { dropIcon } from './dropArt.js';
import { focusBar } from './focusHtml.js';
import { canBuyAny } from '../core/trialShopLogic.js';
import { shardIcon, titleBadge, titleColor } from './trialShopHtml.js';
import { DPS_VIEW } from './theme.js';

const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const number = (n) => Math.round(n).toLocaleString('en-US');

export const gradeBadge = (grade, cls = '') => `<em class="dps-grade ${cls}" style="--g:${DPS_VIEW.grades[grade]}">${grade}</em>`;

/** 주력 병종 또는 심연 직업 그림 */
export function whoIcon(mode, who) {
  if (mode === 'abyss') return ABYSS_CLASSES[who] ? spriteIcon('abyssClass', who) : '';
  const f = EXPEDITION_FOCUS[who];
  if (!f) return '';
  const weapon = f.weapon === 'mage' ? 'staff' : f.weapon;
  return weapon ? pictureHtml(`drop_weapon_${weapon}`) : iconHtml('icon_nav_gear', '');
}

/** 보상 칸 줄 */
export const rewardRow = ({ essence, materials }, shards = 0) => `<span class="dps-reward">${[...(shards ? [[shardIcon(), shards]] : []), [dropIcon({ kind: 'essence' }), essence], ...Object.entries(materials).map(([id, n]) => [dropIcon({ id }), n])].map(([icon, n]) => `<i>${icon}<b>${n}</b></i>`).join('')}</span>`;

const nameInput = (value) => `<input id="dps-name" class="dps-name" type="text" value="${escape(value)}" maxlength="${NICKNAME.max}" autocomplete="off" spellcheck="false" aria-label="순위표 이름" />`;

/** 결과 창에서 처음 등록할 때의 이름 칸 */
export const registerRow = (saved) => (saved.registered ? '' : `<form class="dps-register"><span>순위표 이름</span>${nameInput(saved.nickname)}<button type="submit">등록</button></form>`);

export function rankLine(board) {
  if (!board?.myRank) return '';
  const next = board.toNext ? `다음 순위까지 <b>${number(board.toNext)}</b>` : board.myRank === 1 ? '<b>1위!</b>' : '';
  return `<span>${board.online ? '순위' : '예상 순위'} <b>${number(board.myRank)}위</b> <small>상위 ${board.topPercent}%</small></span><span>${next}</span>`;
}

function boardRows(mode, board) {
  if (!board) return '<li class="wait">순위표를 읽는 중…</li>';
  const rows = board.entries.map((e, i) => `<li class="${e.mine ? 'me' : ''}${i < 3 ? ` top${i + 1}` : ''}"><em>${i + 1}</em><span class="who">${whoIcon(mode, e.who)}</span><b${e.titleId ? ` class="titled" style="--t:${titleColor(e.titleId)}"` : ''}>${titleBadge(e.titleId)}${escape(e.nickname)}</b><strong>${number(e.totalDamage)}</strong></li>`);
  return rows.join('') || '<li class="wait">아직 기록이 없습니다. 첫 줄의 주인이 되어 보세요</li>';
}

/** @param ui { mode, scope, boards, naming } */
export function dpsScreen(model, { mode, scope, boards, naming }) {
  const saved = model.dps;
  const best = saved.records[mode];
  const grade = best ? gradeOf(mode, best.totalDamage) : null;
  const board = boards[`${mode}:${scope}`];
  const ready = dailyReady(saved, mode, model.today);
  const toggle = (action, list, now, label) => `<div class="subtabs" role="group" aria-label="${label}">${list.map(([id, name]) => `<button type="button" data-action="${action}" data-view="${id}" class="${id === now ? 'on' : ''}" aria-pressed="${id === now}">${name}</button>`).join('')}</div>`;
  const stat = (label, value) => `<li><small>${label}</small><b>${value}</b></li>`;
  const mine = myScore(saved, mode, scope, model.today);
  const place = mine && board?.myRank ? `${number(board.myRank)}위` : '—';
  const name = naming ? `<form class="dps-register">${nameInput(saved.nickname)}<button type="submit">저장</button></form>`
    : `<button type="button" class="dps-me" data-action="dps-name" title="순위표 이름 바꾸기"><b>${escape(saved.nickname)}</b><small>이름 변경</small></button>`;
  const top = grade?.id ?? DPS_GRADES[0].id;
  const more = DPS_SHARDS.daily.SSS - saved.dailyShards[mode];
  const week = weeklyReward(saved, model.today);
  const weekly = { none: '<small>이번 주 기록 없음</small>', claimed: '<b>받음</b>', ready: `<span class="dps-reward"><i>${shardIcon()}<b>${week.shards}</b></i></span><button type="button" class="pos" data-action="dps-weekly">받기</button>` }[week.state];
  return `<section class="card pane list dps-prep">
      <div class="dps-top">${toggle('dps-mode', Object.values(DPS_MODES).map((m) => [m.id, m.name]), mode, '부문')}<button type="button" class="trial-open" data-action="trial-shop" aria-label="시련 교환소, 조각 ${saved.trialShards}개">${shardIcon()}<span>시련 교환소</span><b>${number(saved.trialShards)}</b>${canBuyAny(saved, model.today) ? '<i class="dot" aria-hidden="true"></i>' : ''}</button></div>
      <div class="scroll" data-scroll="dps-prep">
        <div class="dps-rock">${iconHtml(`dps_boulder_${grade?.index ?? 0}`, '')}${grade ? gradeBadge(grade.id, 'big') : ''}</div>
        <ul class="dps-stats">${stat('최고 피해', best ? number(best.totalDamage) : '기록 없음')}${stat('DPS', best ? number(best.dps) : '—')}${stat(board?.online ? '순위' : '예상 순위', place)}</ul>
        <p class="dps-daily ${ready ? 'ready' : ''}"><span>오늘${ready ? ` ${gradeBadge(top)}` : ''}</span>${ready ? rewardRow(DPS_REWARDS[top], DPS_SHARDS.daily[top]) : `${more > 0 ? `<small>등급을 올리면 조각 최대 +${more}</small>` : ''}<b>받음</b>`}</p>
        <p class="dps-daily ${week.state === 'ready' ? 'ready' : ''}"><span>이번 주${week.grade ? ` ${gradeBadge(week.grade)}` : ''}</span>${weekly}</p>
      </div>
      <div class="pane-foot">${mode === 'expedition' ? focusBar(model.focus) : ''}<button type="button" class="primary big" data-action="dps-start">30초 측정 시작</button></div>
    </section>
    <section class="card pane detail dps-board">
      <h2><b>순위표</b><span class="dps-badge${board?.online ? ' on' : ''}">${board?.badge ?? ''}</span></h2>
      ${board?.online ? toggle('dps-scope', [['all', '전체'], ['weekly', '이번 주']], scope, '기간') : ''}
      <ol class="scroll dps-ranks" data-scroll="dps-ranks-${mode}">${boardRows(mode, board)}</ol>
      <div class="pane-foot dps-foot">${name}<p class="dps-rank">${rankLine(board)}</p></div>
    </section>`;
}
