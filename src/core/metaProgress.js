import { MATERIALS } from '../data/materials.js';

/**
 * 판 바깥에 남는 진행 상황(스테이지, 재료)을 다루는 순수 함수들.
 * 저장은 saveStorage의 'progress', 'materials' 항목으로 한다
 */

/** 저장된 스테이지 진행. 이상한 값은 1스테이지로 본다 */
export function cleanProgress(saved) {
  const best = toStage(saved?.best);
  return { best, current: Math.min(best, toStage(saved?.current)) };
}

/** 판이 끝난 뒤: 클리어하면 다음 스테이지까지 열린다. current는 플레이어가 고를 때 바꾼다 */
export function afterRun(progress, stageNumber, result) {
  const clean = cleanProgress(progress);
  const best = result === 'clear' ? Math.max(clean.best, stageNumber + 1) : clean.best;
  return { best, current: Math.min(best, stageNumber) };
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

const toStage = (n) => (Number.isInteger(n) && n > 0 ? n : 1);
