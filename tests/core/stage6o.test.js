import { describe, expect, it } from 'vitest';
import { GameState } from '../../src/core/GameState.js';
import { coreSectors, generateStage } from '../../src/core/stageGenerator.js';
import { mapLayout, stageInfo } from '../../src/core/stageProgress.js';
import { createRng } from '../../src/core/rng.js';
import { BLOCK_TYPES, TICK_MS } from '../../src/data/balance.js';
import { CORE_HINT, EXPEDITION_BOSS, STAGES } from '../../src/data/stages.js';
import { MATERIALS } from '../../src/data/materials.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { ToastStack } from '../../src/view/toastStack.js';
import { dropSpriteName } from '../../src/view/dropArt.js';
import { LOOT_TOAST } from '../../src/view/theme.js';
import { gridFrom } from './helpers.js';

const make = (rows, options = {}) => new GameState({ grid: gridFrom(rows), startUnits: [], startShards: 999, ...options });
const breaker = { x: 0, y: 0, weapon: WEAPONS.pickaxe, stats: { bonusShardChance: 0, blockDamage: 0 } };
const breakAt = (state, x, y) => state._damageBlock(x, y, 1e9, breaker);
const events = (state, type) => state.drainEvents().filter((e) => e.type === type);
const wait = (state, sec) => {
  for (let i = 0; i < Math.round((sec * 1000) / TICK_MS); i++) state.tick();
};
const coresOf = (grid) => grid.blocks.filter((b) => b?.type === 'core');

// 코어 셋: (2,2) (8,2) (5,8)
const THREE = [
  '...........',
  '.rrrrrrrrr.',
  '.rcrrrrrcr.',
  '.rrrrrrrrr.',
  '.rrrrrrrrr.',
  '.rrrrrrrrr.',
  '.rrrrrrrrr.',
  '.rrrrrrrrr.',
  '.rrrrcrrrr.',
  '.rrrrrrrrr.',
  '...........',
];

describe('흩어진 1×1 코어 배치', () => {
  const { cores } = STAGES.lump;

  // 32·40·46·52 맵과 실루엣 6종이 모두 들어간다
  it.each([1, 2, 3, 4, 5, 6, 10, 15, 20, 30, 50, 60])('스테이지 %i: 개수·간격·네 방향 분산을 지키고 유물·둥지·포탑과 맞닿지 않는다', (n) => {
    for (let seed = 1; seed <= 5; seed++) {
      const grid = generateStage(mapLayout(n), createRng(seed * 131 + n), stageInfo(n).blockHpMul);
      const list = coresOf(grid);
      expect(list).toHaveLength(cores.count);
      expect(coreSectors(list, (grid.size - 1) / 2)).toBe(4);
      for (const a of list) {
        for (const b of list) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(cores.minSpacing);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const near = grid.blockAt(a.x + dx, a.y + dy);
            expect(BLOCK_TYPES[near.type].buried ?? false).toBe(false);
          }
        }
      }
    }
  });

  it('코어 총 체력은 예전 3×3 코어(1,200 × 9)와 비슷하다', () => {
    const total = BLOCK_TYPES.core.hp * cores.count;
    expect(Math.abs(total / 10800 - 1)).toBeLessThan(0.1);
  });

  it('토벌전에는 코어가 없다', () => {
    const state = new GameState({ raid: 'golem', seed: 1 });
    expect(state.isRaid).toBe(true);
    expect(state.cores).toHaveLength(0);
  });
});

describe('코어 드러내기와 클리어', () => {
  it('드러나기 전에는 범위 피해로 부서지지 않고, 코어마다 하나씩 드러난다', () => {
    const state = make(THREE);
    breakAt(state, 2, 2);
    expect(state.coresLeft).toBe(3);
    state.drainEvents();
    breakAt(state, 2, 1);
    expect(events(state, 'coreRevealed')).toMatchObject([{ x: 2, y: 2, first: true }]);
    breakAt(state, 8, 1);
    expect(events(state, 'coreRevealed')).toMatchObject([{ x: 8, y: 2, first: false }]);
    expect(state.cores.map((c) => c.revealed)).toEqual([true, true, false]);
  });

  it('모두 부숴야 클리어하고, 남은 수를 알려 준다', () => {
    const state = make(THREE);
    for (const [x, y] of [[2, 1], [2, 2], [8, 1], [8, 2]]) breakAt(state, x, y);
    expect(events(state, 'coreDestroyed')).toMatchObject([{ left: 2, total: 3 }, { left: 1, total: 3 }]);
    expect(state.result).toBeNull();
    breakAt(state, 5, 9);
    breakAt(state, 5, 8);
    expect(state.result).toBe('clear');
    expect(state.lastCore).toEqual({ x: 5, y: 8 });
  });

  it('보스는 첫 코어 둘레가 드러날 때 한 번만 나오고 비상 파편을 준다', () => {
    const state = make(THREE, { stageNumber: 10 });
    const before = state.shards;
    breakAt(state, 5, 1);
    expect(events(state, 'bossSpawned')).toHaveLength(1);
    expect(state.bosses).toHaveLength(2);
    expect(state.shards - before).toBeGreaterThanOrEqual(EXPEDITION_BOSS.alertShards);
    for (const [x, y] of [[2, 1], [2, 2], [8, 1], [8, 2], [5, 9]]) breakAt(state, x, y);
    expect(events(state, 'bossSpawned')).toHaveLength(0);
    expect(state.bosses).toHaveLength(2);
  });
});

describe('탐지 신호', () => {
  const dig = (state, x, y) => {
    breakAt(state, x, y);
    state.drainEvents();
    wait(state, CORE_HINT.everySec);
    return events(state, 'coreHint');
  };

  it('아직 숨은 코어 중 가장 가까운 쪽을 가리킨다', () => {
    const state = make(THREE);
    expect(dig(state, 9, 5)).toMatchObject([{ coreX: 8, coreY: 2 }]);
    breakAt(state, 8, 1); // (8,2)가 드러나면 다음으로 가까운 숨은 코어를 찾는다
    expect(dig(state, 7, 9)).toMatchObject([{ coreX: 5, coreY: 8 }]);
  });

  it('남은 코어가 적으면 반경이 넓어지고 반짝임이 켜진다', () => {
    const state = make(THREE);
    expect(state.coreShimmer).toBe(false);
    expect(state.coreHintRadius).toBe(CORE_HINT.radius);
    breakAt(state, 2, 1);
    breakAt(state, 2, 2);
    expect(state.coresLeft).toBe(2);
    expect(state.coreShimmer).toBe(true);
    expect(state.coreHintRadius).toBe(CORE_HINT.lastRadius);
  });
});

describe('획득 칩 (ToastStack)', () => {
  const stack = (max = LOOT_TOAST.maxPhone) => new ToastStack({ ttlMs: LOOT_TOAST.ms, max });

  it('같은 아이템은 수량을 합치고 시간을 다시 잰다', () => {
    const s = stack();
    s.add('rockShard', 1, 0);
    const { row, fresh } = s.add('rockShard', 2, 2000);
    expect(fresh).toBe(false);
    expect(row.count).toBe(3);
    expect(s.expire(LOOT_TOAST.ms)).toEqual([]);
    expect(s.expire(2000 + LOOT_TOAST.ms)).toEqual(['rockShard']);
    expect(s.nextIn(9999)).toBeNull();
  });

  it('줄 수가 넘치면 가장 오래된 줄부터 빠진다', () => {
    const s = stack();
    ['a', 'b', 'c'].forEach((id, i) => s.add(id, 1, i));
    s.add('a', 1, 10); // a가 가장 새 줄이 된다
    expect(s.add('d', 1, 11).dropped).toEqual(['b']);
    expect(s.rows.map((r) => r.id)).toEqual(['c', 'a', 'd']);
  });

  it('시간이 지나 사라진 뒤 다시 얻으면 새로 센다', () => {
    const s = stack();
    s.add('a', 5, 0);
    s.expire(LOOT_TOAST.ms);
    expect(s.add('a', 1, 5000)).toMatchObject({ fresh: true, row: { count: 1 } });
  });
});

describe('드롭 그림 구분', () => {
  it('재료마다 그림이 모두 다르다 (6R 색 입히기 대신 그림 한 장씩)', () => {
    const looks = Object.keys(MATERIALS).map((id) => dropSpriteName({ kind: 'material', id }));
    expect(new Set(looks).size).toBe(looks.length);
  });
});

describe('알림 줄 치우기', () => {
  it('창이 열리면 떠 있던 줄을 모두 빼고, 그 뒤의 알림은 새 줄로 뜬다', () => {
    const s = new ToastStack({ ttlMs: 1000, max: 3 });
    s.add('a', 1, 0);
    s.add('b', 1, 0);
    expect(s.clear()).toEqual(['a', 'b']);
    expect(s.nextIn(10)).toBeNull();
    expect(s.add('a', 1, 20)).toMatchObject({ fresh: true, row: { count: 1 } });
  });
});
