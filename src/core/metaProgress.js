import { MATERIALS } from '../data/materials.js';
import { RAIDS } from '../data/stages.js';

/**
 * 판 바깥에 남는 진행 상황(스테이지, 재료)을 다루는 순수 함수들.
 * 저장은 saveStorage의 'progress', 'materials' 항목으로 한다
 */

/** 저장된 스테이지 진행. 이상한 값은 1스테이지로 본다 */
export function cleanProgress(saved) {
  const best = toStage(saved?.best);
  return { best, current: Math.min(best, toStage(saved?.current)) };
}

/** 판이 끝난 뒤: 클리어하면 다음 스테이지까지 열린다. 처음 깼으면 새로 열린 곳을 고른 채로 두고, 깬 곳을 다시 돌았으면 그대로 둔다 */
export function afterRun(progress, stageNumber, result) {
  const clean = cleanProgress(progress);
  const best = result === 'clear' ? Math.max(clean.best, stageNumber + 1) : clean.best;
  return { best, current: best > clean.best ? best : Math.min(best, stageNumber) };
}

/** 다음에 시작할 스테이지를 고른다 (열린 스테이지까지만) */
export function chooseStage(progress, stageNumber) {
  const clean = cleanProgress(progress);
  return { best: clean.best, current: Math.min(clean.best, toStage(stageNumber)) };
}

/** 저장된 재료 목록. 모르는 id나 이상한 개수는 버린다 */
export function cleanMaterials(saved) {
  const out = {};
  for (const id of Object.keys(MATERIALS)) {
    const n = saved?.[id];
    if (Number.isInteger(n) && n > 0) out[id] = n;
  }
  return out;
}

/** 이번 판 전리품을 보유량에 더한다 */
export function addLoot(saved, loot) {
  const out = cleanMaterials(saved);
  for (const [id, n] of Object.entries(loot)) {
    if (MATERIALS[id] && Number.isInteger(n) && n > 0) out[id] = (out[id] ?? 0) + n;
  }
  return out;
}

export const defaultRaids = () => ({ cleared: {} });

/** 저장된 토벌전 기록 ('raids' 항목). 모르는 id나 이상한 횟수는 버린다 */
export function cleanRaids(saved) {
  const cleared = {};
  for (const id of Object.keys(RAIDS)) {
    const n = saved?.cleared?.[id];
    if (Number.isInteger(n) && n > 0) cleared[id] = n;
  }
  return { cleared };
}

/** 토벌전이 끝난 뒤: 이기면 클리어 횟수 +1. 스테이지 진행은 바꾸지 않는다 */
export function afterRaid(saved, raidId, result) {
  const raids = cleanRaids(saved);
  if (result === 'clear' && RAIDS[raidId]) raids.cleared[raidId] = (raids.cleared[raidId] ?? 0) + 1;
  return raids;
}

const toStage = (n) => (Number.isInteger(n) && n > 0 ? n : 1);
