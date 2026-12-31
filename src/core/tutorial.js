// 7E-1 맥락형 안내의 진행. 세이브의 선택 항목 tutorial = { done: [단계 id], replay }. 순수 로직
import { TUTORIAL, TUTORIAL_RULES } from '../data/tutorial.js';

const ids = (group) => TUTORIAL[group].map((s) => s.id);
const ALL = Object.keys(TUTORIAL).flatMap(ids);
const STEPS = Object.fromEntries(Object.values(TUTORIAL).flat().map((s) => [s.id, s]));

export const tutorialText = (id) => STEPS[id].text;

/**
 * 저장된 안내 진행을 읽는다. 항목이 없으면(안내가 생기기 전 세이브) 이미 해 본 구간을 끝낸 것으로 시작한다
 * @param known { best 최고 스테이지, depth 심연 최고 깊이 }
 */
export function readTutorial(saved, { best = 1, depth = 0 } = {}) {
  if (Array.isArray(saved?.done)) return { done: ALL.filter((id) => saved.done.includes(id)), replay: saved.replay === true };
  const veteran = best >= TUTORIAL_RULES.knownBest;
  return {
    done: [...(veteran ? [...ids('expedition'), ...ids('lobby')] : []), ...(depth >= TUTORIAL_RULES.knownDepth ? ids('abyss') : [])],
    replay: false,
  };
}

/** [초반 가이드 다시 보기] */
export const resetTutorial = () => ({ done: [], replay: true });

/** 단계를 끝낸다. 이미 끝난 것뿐이면 같은 객체를 그대로 돌려준다 */
export function completeSteps(tut, list) {
  const fresh = list.filter((id) => STEPS[id] && !tut.done.includes(id));
  return fresh.length ? { ...tut, done: [...tut.done, ...fresh] } : tut;
}

/** [건너뛰기]: 그 단계가 든 구간을 모두 끝낸다 */
export const skipGroup = (tut, id) => completeSteps(tut, ids(Object.keys(TUTORIAL).find((g) => ids(g).includes(id))));

/** 이 구간에 남은 안내가 있는지 */
export const groupLeft = (tut, group) => ids(group).some((id) => !tut.done.includes(id));

/** 지금 보일 원정 안내 단계 id (없으면 null). facts: { stage, units, canMerge, relicOffer, canSummon 소환할 파편이 있는지 }. 지금 할 수 없는 일은 시키지 않는다 */
export function expeditionStep(tut, { stage, units, canMerge, relicOffer, canSummon = true }) {
  if (stage > TUTORIAL_RULES.maxStage && !tut.replay) return null;
  const left = (id) => !tut.done.includes(id);
  if (relicOffer) return left('relic') ? 'relic' : null;
  if (left('summon') && canSummon) return 'summon';
  if (left('aim') && units >= TUTORIAL_RULES.aimUnits) return 'aim';
  return left('merge') && canMerge ? 'merge' : null;
}

/** 로비 안내 단계. facts: { tab, hasGear, onBoard 6소켓 보드가 보이는지, foundGem 처음 젬 말고 얻은 젬이 있는지 } */
export function lobbyStep(tut, { tab, hasGear, onBoard, foundGem }) {
  const left = (id) => !tut.done.includes(id);
  if (onBoard) return left('board') && foundGem ? 'board' : null;
  return left('gear') && hasGear && tab !== 'abyss' ? 'gear' : null;
}

/** 심연 탐사 안내 단계. facts: { inCamp } */
export const abyssStep = (tut, { inCamp }) => (inCamp && !tut.done.includes('dig') ? 'dig' : null);
