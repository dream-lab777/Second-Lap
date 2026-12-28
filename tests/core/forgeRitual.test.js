import { describe, it, expect } from 'vitest';
import {
  startEnhanceRitual, stepRitual, ritualDone, ritualProgress,
} from '../../src/core/forgeRitual.js';
import { FORGE_RITUAL } from '../../src/data/forge.js';

const run = (r, actions) => actions.reduce((acc, a) => {
  const { ritual, event } = stepRitual(acc.ritual, a);
  return { ritual, events: [...acc.events, event] };
}, { ritual: r, events: [] });

describe('체험형 대장간: 모루 강화 (4.5B)', () => {
  it(`모루를 ${FORGE_RITUAL.anvilHits}번 두드려야 끝난다`, () => {
    const actions = Array.from({ length: FORGE_RITUAL.anvilHits }, () => ({ type: 'hit' }));
    const { ritual, events } = run(startEnhanceRitual(), actions);
    expect(events.map((e) => e.n)).toEqual(actions.map((_, i) => i + 1));
    expect(events.at(-1).ready).toBe(true);
    expect(events.slice(0, -1).every((e) => !e.ready)).toBe(true);
    expect(ritualDone(ritual)).toBe(true);
    expect(stepRitual(ritual, { type: 'hit' }).event).toBeNull();
  });

  it('모르는 행동(없어진 화로 행동 포함)은 받지 않는다', () => {
    const r = startEnhanceRitual();
    expect(stepRitual(r, { type: 'feed', id: 'rockShard' }).event).toBeNull();
    expect(stepRitual(r, { type: 'ignite' }).event).toBeNull();
  });

  it('두드림 횟수는 데이터로 바꿀 수 있다', () => {
    const { ritual } = run(startEnhanceRitual({ ...FORGE_RITUAL, anvilHits: 5 }), Array(4).fill({ type: 'hit' }));
    expect(ritual.phase).toBe('hammer');
    expect(ritualProgress(ritual)).toBeCloseTo(0.8);
  });
});

describe('체험형 대장간: 건너뛰기 (4.5B)', () => {
  it('skip이 켜져 있으면 어느 단계에서든 바로 끝난다', () => {
    const enhance = stepRitual(startEnhanceRitual(), { type: 'skip' });
    expect(enhance.event).toEqual({ type: 'ready', skipped: true });
    expect(ritualDone(enhance.ritual)).toBe(true);
    expect(enhance.ritual.hits).toBe(FORGE_RITUAL.anvilHits);
  });

  it('skip이 꺼져 있으면 건너뛸 수 없다', () => {
    const r = startEnhanceRitual({ ...FORGE_RITUAL, skip: false });
    expect(stepRitual(r, { type: 'skip' }).event).toBeNull();
  });
});
