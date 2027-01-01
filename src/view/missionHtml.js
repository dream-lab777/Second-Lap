// 7E-2 [미션/업적] 창과 도감의 수집 보너스 줄. 상태는 읽기만 한다 (판정은 core/missionTracker.js, core/codexProgress.js)
import { ARCHIVIST, CODEX_STEPS } from '../data/codexBonus.js';
import { DPS_GRADES } from '../data/dpsChallenge.js';
import { MATERIALS } from '../data/materials.js';
import { achievementState, dailyState, realReward } from '../core/missionTracker.js';
import { dropIcon } from './dropArt.js';
import { materialIcon } from './LootView.js';
import { REWARD_NOTICE_MAX } from './theme.js';
import { shardIcon } from './trialShopHtml.js';

const count = (n) => n.toLocaleString();

/** 보상을 [그림, 이름, 수량] 목록으로 */
const rewardList = (r) => [
  r.essence && [dropIcon({ kind: 'essence' }), '심연의 정수', r.essence],
  r.rebirthEssence && [dropIcon({ kind: 'rebirthEssence' }), '윤회의 정수', r.rebirthEssence],
  r.trialShards && [shardIcon(), '시련의 조각', r.trialShards],
  ...Object.entries(r.materials ?? {}).map(([id, n]) => [materialIcon(id), MATERIALS[id].name, n]),
].filter(Boolean);

const rewardChips = (r) => `<span class="ms-reward">${rewardList(r).map(([icon, name, n]) => `<i title="${name}" aria-label="${name} ${n}">${icon}<b>${count(n)}</b></i>`).join('')}</span>`;

/** 알림에 쓰는 글: '심연의 정수 +30 · 시련의 조각 +10' */
export const rewardText = (r) => rewardList(r).map(([, name, n]) => `${name} +${count(n)}`).join(' · ');

/** 알림 한 칸에 적는 보상. 한꺼번에 많이 받으면 앞의 max가지만 적고 나머지는 종류 수로 줄인다 */
export function rewardNotice(r, max = REWARD_NOTICE_MAX) {
  const list = rewardText(r).split(' · ');
  return list.length > max ? `${list.slice(0, max).join(' · ')} 외 ${list.length - max}종` : list.join(' · ');
}

/** 진행 글: 딜 등급은 등급 이름으로 */
function progressText({ mission, have }) {
  if (mission.stat === 'dpsGrade') return `${DPS_GRADES[have].id} / ${DPS_GRADES[mission.goal].id}`;
  const unit = mission.unit ?? '';
  return `${count(have)}${unit} / ${count(mission.goal)}${unit}`;
}

function row(state, kind, bonus) {
  const { mission, have, done, claimed } = state;
  const ready = done && !claimed;
  const side = claimed ? '<em class="ms-done">✓ 받음</em>'
    : `<button type="button" class="${ready ? 'pos' : ''}" data-action="mission-claim" data-kind="${kind}" data-id="${mission.id}" ${ready ? '' : 'disabled'} aria-label="${mission.name} 보상 받기">받기</button>`;
  return `<li class="ms-row${ready ? ' ready' : ''}${claimed ? ' claimed' : ''}"><div><b>${mission.name}</b><small>${mission.text}</small>
      <span class="ms-bar"><span class="bar"><i style="width:${(have / mission.goal) * 100}%"></i></span><small>${progressText(state)}</small></span>${rewardChips(realReward(mission.reward, bonus))}</div>${side}</li>`;
}

/** 받을 것 → 진행 중 → 받은 것 */
const order = (x) => (x.claimed ? 2 : x.done ? 0 : 1);

/**
 * @param tab 'daily' | 'achievement'
 * 머리줄(제목·탭·모두 받기)은 고정하고 목록만 민다
 */
export function missionHtml(model, tab) {
  const { today, codex, ready } = model;
  const { list, all } = dailyState(model.missions, today);
  const tabs = [['daily', '일일 미션'], ['achievement', '업적']].map(([id, name]) => `<button type="button" role="tab" class="${tab === id ? 'on' : ''}" aria-selected="${tab === id}" data-action="missions" data-view="${id}">${name}${ready[id].length ? `<em class="ms-n">${ready[id].length}</em>` : ''}</button>`).join('');
  const achievements = achievementState(model);
  const rows = tab === 'daily'
    ? [row(all, 'daily', codex), ...list.map((x) => row(x, 'daily', codex))]
    : [...achievements].sort((a, b) => order(a) - order(b)).map((x) => row(x, 'achievement', codex));
  const total = ready.daily.length + ready.achievement.length;
  const note = tab === 'daily' ? '매일 자정에 새로 시작합니다' : `받은 업적 ${achievements.filter((x) => x.claimed).length} / ${achievements.length}`;
  return `<div class="ms"><div class="im-ribbon"><b>미션 / 업적</b></div>
    <div class="ms-head"><div class="subtabs" role="tablist">${tabs}</div><button type="button" class="primary" data-action="mission-claim" ${total ? '' : 'disabled'}>모두 받기${total ? ` ${total}` : ''}</button></div>
    <div class="trial-scroll"><p class="ms-note">${note}</p><ul class="ms-list">${rows.join('')}</ul></div></div>`;
}

const NAMES = [['damage', '모든 피해'], ['hp', '체력'], ['mining', '블록·채굴'], ['exp', '경험치'], ['essence', '정수 획득']];

/** 도감 맨 위: 전체 수집률, 적용 중인 보너스 한 줄, 다음 구간까지 */
export function codexBonusHtml(codex) {
  const { progress: { found, total, pct }, next, archivist, steps } = codex;
  const now = NAMES.filter(([key]) => codex[key]).map(([key, name]) => `<span>${name} <b>+${Math.round(codex[key] * 100)}%</b></span>`).join('');
  const marks = CODEX_STEPS.map((s) => `<i class="${steps.includes(s) ? 'on' : ''}" style="left:${s.pct}%" title="${s.pct}% ${s.text}"></i>`).join('');
  return `<section class="card cdx-bonus" aria-label="도감 수집 보너스"><p><b>전체 수집률</b><strong>${found} / ${total} · ${pct}%</strong></p>
    <span class="cdx-bar"><span class="bar"><i style="width:${(found / total) * 100}%"></i></span>${marks}</span>
    <p class="cdx-now">${now || '<span>아직 적용 중인 보너스가 없습니다</span>'}</p>
    <p class="cdx-next">${next ? `<span>다음 ${next.step.pct}%까지 <b>${next.left}개</b></span><span>${next.step.text}</span>` : '<span>모든 구간 달성</span>'}${archivist ? `<span class="gold">[${ARCHIVIST.name}]</span>` : ''}</p></section>`;
}
