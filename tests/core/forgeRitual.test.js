import { describe, it, expect } from 'vitest';
import {
  startCraftRitual, startEnhanceRitual, stepRitual, ritualDone, ritualLeft, ritualProgress,
} from '../../src/core/forgeRitual.js';
import { FORGE_RITUAL, WEAPON_RECIPES } from '../../src/data/forge.js';

const run = (r, actions) => actions.reduce((acc, a) => {
  const { ritual, event } = stepRitual(acc.ritual, a);
  return { ritual, events: [...acc.events, event] };
}, { ritual: r, events: [] });

describe('체험형 대장간: 화로 제작 (4.5B)', () => {
  const cost = { rockShard: 6, miteJaw: 3 };

  it('재료 종류마다 한 번씩 넣어야 불을 지필 수 있다', () => {
    let r = startCraftRitual(cost);
    expect(r.phase).toBe('feed');
    expect(stepRitual(r, { type: 'ignite' }).event).toBeNull();
    ({ ritual: r } = stepRitual(r, { type: 'feed', id: 'rockShard' }));
    expect(ritualLeft(r)).toEqual(['miteJaw']);
    const again = stepRitual(r, { type: 'feed', id: 'rockShard' });
    expect(again.event).toBeNull(); // 같은 재료를 두 번 넣지 않는다
    expect(stepRitual(r, { type: 'feed', id: 'obsidian' }).event).toBeNull(); // 레시피에 없는 재료
    const fed = stepRitual(r, { type: 'feed', id: 'miteJaw' });
    expect(fed.event).toEqual({ type: 'fed', id: 'miteJaw', left: 0 });
    expect(fed.ritual.phase).toBe('fire');
  });

  it('불을 지피면 smeltMs 동안 녹인 뒤 끝난다', () => {
    const { ritual, events } = run(startCraftRitual(cost), [
      { type: 'feed', id: 'miteJaw' }, { type: 'feed', id: 'rockShard' }, { type: 'ignite' },
      { type: 'tick', ms: FORGE_RITUAL.smeltMs / 2 },
    ]);
    expect(ritual.phase).toBe('smelt');
    expect(events[2]).toEqual({ type: 'ignited' });
    expect(ritualProgress(ritual)).toBeCloseTo(0.75);
    const done = stepRitual(ritual, { type: 'tick', ms: FORGE_RITUAL.smeltMs });
    expect(done.event).toEqual({ type: 'ready' });
    expect(ritualDone(done.ritual)).toBe(true);
    expect(stepRitual(done.ritual, { type: 'tick', ms: 50 }).event).toBeNull(); // 끝난 뒤에는 아무 일도 없다
  });

  it('실제 레시피 비용으로 시작할 수 있고 원래 상태를 바꾸지 않는다', () => {
    const recipe = Object.values(WEAPON_RECIPES)[0];
    const r = startCraftRitual(recipe.cost);
    expect(r.need).toEqual(Object.keys(recipe.cost));
    stepRitual(r, { type: 'feed', id: r.need[0] });
    expect(r.fed).toEqual([]);
  });
});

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

  it('강화 중에는 화로 행동을 받지 않는다', () => {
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
    const craft = stepRitual(startCraftRitual({ rockShard: 6 }), { type: 'skip' });
    expect(craft.event).toEqual({ type: 'ready', skipped: true });
    expect(ritualDone(craft.ritual)).toBe(true);
    const enhance = stepRitual(startEnhanceRitual(), { type: 'skip' });
    expect(enhance.ritual.hits).toBe(FORGE_RITUAL.anvilHits);
  });

  it('skip이 꺼져 있으면 건너뛸 수 없다', () => {
    const r = startEnhanceRitual({ ...FORGE_RITUAL, skip: false });
    expect(stepRitual(r, { type: 'skip' }).event).toBeNull();
  });
});
