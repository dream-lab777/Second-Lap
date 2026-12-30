import { describe, it, expect } from 'vitest';
import { SaveStorage, gameSpeedOf, nextGameSpeed } from '../../src/core/saveStorage.js';
import { MasteryTracker } from '../../src/core/MasteryTracker.js';
import { MASTERY } from '../../src/data/mastery.js';

const fakeBackend = (initial = null) => {
  let text = initial;
  return { getItem: () => text, setItem: (_, value) => { text = value; }, peek: () => text };
};

describe('영구 저장', () => {
  it('저장한 항목을 다시 열어도 읽을 수 있고, 항목끼리 섞이지 않는다', () => {
    const backend = fakeBackend();
    const save = new SaveStorage(backend);
    save.set('mastery', { pickaxe: 151 });
    save.set('codex', ['a']);
    const again = new SaveStorage(backend);
    expect(again.get('mastery')).toEqual({ pickaxe: 151 });
    again.remove('mastery');
    expect(new SaveStorage(backend).get('mastery', 'none')).toBe('none');
    expect(new SaveStorage(backend).get('codex')).toEqual(['a']);
  });

  it.each(['{깨짐', 'null', '[]', '{"version":99,"data":{"mastery":{}}}', '{"version":1,"data":[1]}'])('읽을 수 없는 내용(%s)이면 빈 상태로 시작한다', (text) => {
    expect(new SaveStorage(fakeBackend(text)).get('mastery', null)).toBeNull();
  });

  it('저장소가 없거나 막혀 있어도 오류 없이 이번 접속 동안 값을 유지한다', () => {
    const blocked = { getItem() { throw new Error('막힘'); }, setItem() { throw new Error('막힘'); } };
    for (const backend of [null, blocked]) {
      const save = new SaveStorage(backend);
      expect(save.set('mastery', { mage: 3 })).toBe(false);
      expect(save.get('mastery')).toEqual({ mage: 3 });
    }
  });
});

describe('숙련도 누적', () => {
  it('저장된 누적치에서 이어지고, 기준에 닿는 순간에만 새 레벨을 알린다', () => {
    const m = new MasteryTracker({ pickaxe: MASTERY.pickaxe.needs[0] - 2 });
    expect([m.add('pickaxe', 'blocks'), m.add('pickaxe', 'blocks'), m.add('pickaxe', 'blocks')]).toEqual([0, 1, 0]);
    expect(m.level('pickaxe')).toBe(1);
    expect(m.add('sword', 'blocks')).toBe(0);
    expect(m.counts.sword).toBe(0);
  });

  it('진행률은 이번 레벨 안에서 계산하고 최고 레벨이면 다음 목표가 없다', () => {
    const [one, two] = MASTERY.pickaxe.needs;
    const m = new MasteryTracker({ pickaxe: (one + two) / 2, mage: 99999 });
    expect(m.info('pickaxe')).toMatchObject({ level: 1, next: two, ratio: 0.5 });
    expect(m.info('mage')).toMatchObject({ level: 10, maxLevel: 10, next: null, ratio: 1 });
  });

  it('이상한 저장값은 0으로 본다', () => {
    for (const bad of [null, 'x', { pickaxe: -5 }, { pickaxe: 'abc' }, { pickaxe: NaN }]) {
      expect(new MasteryTracker(bad).counts.pickaxe).toBe(0);
    }
  });
});

describe('전투 배속 설정', () => {
  it('저장된 배속을 읽고, 없거나 이상한 값이면 1배', () => {
    expect(gameSpeedOf({ gameSpeed: 2 })).toBe(2);
    expect(gameSpeedOf({ gameSpeed: 3 })).toBe(3);
    for (const bad of [undefined, null, {}, { gameSpeed: 0 }, { gameSpeed: 10 }, { gameSpeed: '2' }]) {
      expect(gameSpeedOf(bad)).toBe(1);
    }
  });

  it('1 → 2 → 3 → 1로 돈다', () => {
    expect(nextGameSpeed(1)).toBe(2);
    expect(nextGameSpeed(2)).toBe(3);
    expect(nextGameSpeed(3)).toBe(1);
    expect(nextGameSpeed(7)).toBe(1);
  });

  it('배속 설정은 내보내기·불러오기를 거쳐도 남는다', () => {
    const save = new SaveStorage(fakeBackend());
    save.set('settings', { muted: false, gameSpeed: 3 });
    const other = new SaveStorage(fakeBackend());
    expect(other.importText(save.exportText()).ok).toBe(true);
    expect(gameSpeedOf(other.get('settings'))).toBe(3);
  });
});
