import { FORGE_RITUAL } from '../data/forge.js';

/**
 * 체험형 대장간의 진행 상태 (MVP 4.5B). 순수 함수: 상태를 바꾸지 않고 새 상태와 이벤트를 돌려준다.
 * 판정(성공·실패, 소켓 수)은 여기서 하지 않는다. phase가 'done'이 되면 화면이 제작·강화 명령을 보낸다.
 *
 * 제작: feed(재료 종류마다 한 번) → fire(불 지피기 대기) → smelt(녹이는 중, tick으로 진행) → done
 * 강화: hammer(모루 두드리기 anvilHits번) → done
 */

/** @param cost 레시피 비용 { 재료id: 개수 }. 넣을 재료는 종류 단위 */
export function startCraftRitual(cost, config = FORGE_RITUAL) {
  return { kind: 'craft', phase: 'feed', need: Object.keys(cost), fed: [], heatMs: 0, hits: 0, config };
}

export function startEnhanceRitual(config = FORGE_RITUAL) {
  return { kind: 'enhance', phase: 'hammer', need: [], fed: [], heatMs: 0, hits: 0, config };
}

export const ritualDone = (r) => r.phase === 'done';

/** 아직 화로에 넣지 않은 재료 */
export const ritualLeft = (r) => r.need.filter((id) => !r.fed.includes(id));

/** 0~1 진행도 (진행 막대용) */
export function ritualProgress(r) {
  if (r.phase === 'done') return 1;
  if (r.kind === 'enhance') return r.hits / r.config.anvilHits;
  const feedShare = 0.5;
  if (r.phase === 'smelt') return feedShare + (1 - feedShare) * Math.min(1, r.heatMs / r.config.smeltMs);
  return (feedShare * r.fed.length) / Math.max(1, r.need.length);
}

/**
 * @param action { type: 'feed', id } | { type: 'ignite' } | { type: 'tick', ms } | { type: 'hit' } | { type: 'skip' }
 * @returns { ritual, event } 할 수 없는 행동이면 event가 null이고 상태는 그대로
 */
export function stepRitual(r, action) {
  const none = { ritual: r, event: null };
  if (r.phase === 'done') return none;
  switch (action.type) {
    case 'feed': {
      if (r.phase !== 'feed' || !r.need.includes(action.id) || r.fed.includes(action.id)) return none;
      const fed = [...r.fed, action.id];
      const left = r.need.length - fed.length;
      return { ritual: { ...r, fed, phase: left ? 'feed' : 'fire' }, event: { type: 'fed', id: action.id, left } };
    }
    case 'ignite':
      if (r.phase !== 'fire') return none;
      return { ritual: { ...r, phase: 'smelt' }, event: { type: 'ignited' } };
    case 'tick': {
      if (r.phase !== 'smelt' || !(action.ms > 0)) return none;
      const heatMs = r.heatMs + action.ms;
      if (heatMs < r.config.smeltMs) return { ritual: { ...r, heatMs }, event: null };
      return { ritual: { ...r, heatMs: r.config.smeltMs, phase: 'done' }, event: { type: 'ready' } };
    }
    case 'hit': {
      if (r.phase !== 'hammer') return none;
      const hits = r.hits + 1;
      const left = r.config.anvilHits - hits;
      const ritual = { ...r, hits, phase: left > 0 ? 'hammer' : 'done' };
      return { ritual, event: { type: 'hit', n: hits, left, ready: left <= 0 } };
    }
    case 'skip':
      if (!r.config.skip) return none;
      return {
        ritual: { ...r, fed: [...r.need], heatMs: r.kind === 'craft' ? r.config.smeltMs : 0, hits: r.kind === 'enhance' ? r.config.anvilHits : r.hits, phase: 'done' },
        event: { type: 'ready', skipped: true },
      };
    default:
      return none;
  }
}
