// 보스방 지붕에 막혀 선 사람에게 입구 방향을 알려 주는지
import { describe, expect, it } from 'vitest';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { TILE_CODES as T } from '../../src/core/abyss/AbyssMap.js';
import { defaultAbyss } from '../../src/core/abyss/abyssProfile.js';
import { ABYSS_MAP } from '../../src/data/abyssBalance.js';
import { TICK_MS } from '../../src/data/balance.js';

const roof = ABYSS_MAP.bossEvery - ABYSS_MAP.arenaRows;
const standAt = (s, x) => {
  s.monsters = [];
  s.map.set(x, roof - 1, T.empty);
  Object.assign(s.hero, { x, prevX: x, y: roof - 1, prevY: roof - 1 });
  s.drainEvents();
  s.update(TICK_MS);
  return s.drainEvents().filter((e) => e.type === 'arenaDoorHint');
};

describe('보스방 입구 안내', () => {
  it('지붕에 막히면 입구 쪽과 남은 칸을 관문마다 한 번 알려 준다', () => {
    const s = new AbyssState({ profile: defaultAbyss(), seed: 5 });
    expect(standAt(s, ABYSS_MAP.startX - 5)).toEqual([{ type: 'arenaDoorHint', dir: 1, cells: 4 }]);
    // 알려 준 만큼 가면 정말 열려 있다
    expect(s.map.get(ABYSS_MAP.startX - 5 + 4, roof)).toBe(T.arena);
    expect(s.map.get(ABYSS_MAP.startX - 5 + 3, roof)).toBe(T.wall);
    expect(standAt(s, ABYSS_MAP.startX + 6)).toEqual([]);
    expect(new Set(standAt(new AbyssState({ profile: defaultAbyss(), seed: 5 }), ABYSS_MAP.startX + 6).map((e) => e.dir))).toEqual(new Set([-1]));
  });

  it('입구 앞에 섰거나 관문이 이미 열렸으면 알리지 않는다', () => {
    const s = new AbyssState({ profile: defaultAbyss(), seed: 5 });
    expect(standAt(s, ABYSS_MAP.startX)).toEqual([]);
    s.map.openGates.add(ABYSS_MAP.bossEvery);
    expect(standAt(s, ABYSS_MAP.startX - 5)).toEqual([]);
  });
});
