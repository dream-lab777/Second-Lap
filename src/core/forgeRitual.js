import { FORGE_RITUAL } from '../data/forge.js';

/**
 * 체험형 강화의 진행 상태 (MVP 4.5B, 6H부터 모루만). 순수 함수: 상태를 바꾸지 않고 새 상태와 이벤트를 돌려준다.
 * 판정(성공·실패)은 여기서 하지 않는다. hammer(모루 두드리기 anvilHits번) → done이 되면 화면이 강화 명령을 보낸다
 */
export function startEnhanceRitual(config = FORGE_RITUAL) {
  return { kind: 'enhance', phase: 'hammer', hits: 0, config };
}

export const ritualDone = (r) => r.phase === 'done';

/** 0~1 진행도 (진행 막대용) */
export const ritualProgress = (r) => (ritualDone(r) ? 1 : r.hits / r.config.anvilHits);

/**
 * @param action { type: 'hit' } | { type: 'skip' }
 * @returns { ritual, event } 할 수 없는 행동이면 event가 null이고 상태는 그대로
 */
export function stepRitual(r, action) {
  const none = { ritual: r, event: null };
  if (ritualDone(r)) return none;
  if (action.type === 'hit') {
    const hits = r.hits + 1;
    const left = r.config.anvilHits - hits;
    return { ritual: { ...r, hits, phase: left > 0 ? 'hammer' : 'done' }, event: { type: 'hit', n: hits, left, ready: left <= 0 } };
  }
  if (action.type === 'skip' && r.config.skip) {
    return { ritual: { ...r, hits: r.config.anvilHits, phase: 'done' }, event: { type: 'ready', skipped: true } };
  }
  return none;
}
