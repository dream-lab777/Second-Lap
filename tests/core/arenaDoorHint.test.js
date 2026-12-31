// 보스방 지붕에 막혀 선 사람에게 입구 방향을 알려 주는지
import { describe, expect, it } from 'vitest';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { TILE_CODES as T } from '../../src/core/abyss/AbyssMap.js';
import { defaultAbyss } from '../../src/core/abyss/abyssProfile.js';
import { ABYSS_BOSSES } from '../../src/data/abyssMonsters.js';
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

describe('보스 권장 레벨', () => {
  const near = (level) => {
    const s = new AbyssState({ profile: { ...defaultAbyss(), level }, seed: 5 });
    const y = roof - ABYSS_MAP.bossWarnRows;
    s.map.set(ABYSS_MAP.startX, y, T.empty);
    Object.assign(s.hero, { x: ABYSS_MAP.startX, prevX: ABYSS_MAP.startX, y, prevY: y });
    s.monsters = [];
    s.drainEvents();
    s.update(TICK_MS);
    const first = s.drainEvents().filter((e) => e.type === 'bossAhead');
    s.update(TICK_MS);
    return [first, s.drainEvents().filter((e) => e.type === 'bossAhead')];
  };

  it('모자란 레벨로 다가가면 한 번만 알린다', () => {
    const { name, recommendLevel } = ABYSS_BOSSES.caveLord;
    expect(near(4)).toEqual([[{ type: 'bossAhead', name, need: recommendLevel, level: 4 }], []]);
    expect(near(recommendLevel)).toEqual([[], []]);
  });

  it('보스에게 쓰러지면 결과에 권장 레벨이 담긴다', () => {
    const s = new AbyssState({ profile: defaultAbyss(), seed: 5 });
    const y = roof + 3;
    Object.assign(s.hero, { x: ABYSS_MAP.startX, prevX: ABYSS_MAP.startX, y, prevY: y });
    s.update(TICK_MS);
    expect(s.summary().slainBy).toBeNull();
    s.hero.hp = 0;
    s.update(TICK_MS);
    expect(s.outcome).toBe('dead');
    expect(s.summary().slainBy).toMatchObject({ need: ABYSS_BOSSES.caveLord.recommendLevel, level: 1 });
  });

  it('깊은 보스일수록 권장 레벨이 높다', () => {
    const list = Object.values(ABYSS_BOSSES).sort((a, b) => a.act - b.act).map((b) => b.recommendLevel);
    expect(list).toEqual([...list].sort((a, b) => a - b));
  });
});
