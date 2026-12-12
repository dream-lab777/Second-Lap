import { describe, it, expect } from 'vitest';
import { GameState } from '../../src/core/GameState.js';
import { summon, rallyAt, clearRally, chooseRelic } from '../../src/core/commands.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { BLOCK_TYPES, UNIT_CAP, PASSIVE_SHARDS_PER_SEC, TICK_MS } from '../../src/data/balance.js';
import { STAGES } from '../../src/data/stages.js';
import { gridFrom, tickUntil } from './helpers.js';

const FIVE = ['.......', '.sssss.', '.sssss.', '.sssss.', '.sssss.', '.sssss.', '.......'];
const only = (weapon, count = 1) => [{ weapon, count }];

/** 첫 타격이 일어난 틱의 이벤트 */
function firstStrike(state) {
  let events = [];
  tickUntil(state, () => {
    events = state.drainEvents();
    return events.some((e) => e.type === 'strike');
  });
  return { strike: events.find((e) => e.type === 'strike'), hits: events.filter((e) => e.type === 'blockHit') };
}

describe('무기 피해 범위', () => {
  it('곡괭이는 한 칸만 때린다', () => {
    const state = new GameState({ grid: gridFrom(FIVE), startUnits: only('pickaxe') });
    const { strike, hits } = firstStrike(state);
    expect(hits).toHaveLength(1);
    expect(hits[0].block).toMatchObject({ x: strike.x, y: strike.y });
  });

  it('망치는 타격 지점 주변 3×3의 모든 블록에 같은 피해를 준다', () => {
    const grid = gridFrom(FIVE);
    const state = new GameState({ grid, startUnits: only('hammer'), eliteChance: 0 });
    const { strike } = firstStrike(state);
    const hp = BLOCK_TYPES.shell.hp;
    for (let y = 1; y <= 5; y++) {
      for (let x = 1; x <= 5; x++) {
        const near = Math.abs(x - strike.x) <= 1 && Math.abs(y - strike.y) <= 1;
        expect(grid.blockAt(x, y).hp).toBe(near ? hp - WEAPONS.hammer.blockDamage : hp);
      }
    }
  });
});

describe('자원과 소환', () => {
  it('블록을 부수면 종류별 파편을 얻는다', () => {
    const state = new GameState({ grid: gridFrom(['...', '.r.', '...']), startUnits: only('pickaxe') });
    let before = 0;
    tickUntil(state, () => {
      if (state.blocksDestroyed === 1) return true;
      before = state.shards;
      return false;
    });
    // 같은 틱에 기본 보급 1이 겹칠 수 있다
    expect([0, 1]).toContain(state.shards - before - BLOCK_TYPES.rock.shards);
  });

  it('블록을 부수지 않아도 기본 보급으로 파편이 쌓인다', () => {
    const state = new GameState({ grid: gridFrom(['...', '...', '...']), startUnits: only('pickaxe') });
    for (let ms = 0; ms < 20000; ms += TICK_MS) state.tick();
    expect(state.blocksDestroyed).toBe(0);
    expect(Math.abs(state.shards - 20 * PASSIVE_SHARDS_PER_SEC)).toBeLessThanOrEqual(1);
  });

  it('파편이 모자라면 소환할 수 없고, 충분하면 비용이 빠진다', () => {
    const { cost } = WEAPONS.hammer;
    const state = new GameState({ grid: gridFrom(FIVE), startUnits: [], startShards: cost - 1 });
    expect(state.applyCommand(summon('hammer'))).toBe(false);
    state.shards = cost + 3;
    expect(state.applyCommand(summon('hammer'))).toBe(true);
    expect(state.shards).toBe(3);
    expect(state.units).toHaveLength(1);
  });

  it('없는 무기와 인원 상한 초과는 거절한다', () => {
    const state = new GameState({ grid: gridFrom(FIVE), startUnits: only('pickaxe', UNIT_CAP), startShards: 9999 });
    expect(state.applyCommand(summon('laser'))).toBe(false);
    expect(state.applyCommand(summon('pickaxe'))).toBe(false);
    expect(state.shards).toBe(9999);
  });
});

describe('집결 핑', () => {
  it('핑을 찍으면 핑에 가장 가까운 노출 블록으로 목표가 바뀐다', () => {
    const state = new GameState({ grid: gridFrom(FIVE), startUnits: only('pickaxe') });
    state.tick();
    for (const [x, y] of [[1, 1], [5, 5], [1, 5]]) {
      state.applyCommand(rallyAt(x, y));
      state.tick();
      expect(state.units[0].target).toMatchObject({ x, y });
    }
  });

  it('핑을 다시 누르거나 해제 명령을 내리면 사라진다', () => {
    const state = new GameState({ grid: gridFrom(FIVE) });
    state.applyCommand(rallyAt(3, 3));
    state.applyCommand(rallyAt(3.5, 3.5));
    expect(state.rally).toBeNull();
    state.applyCommand(rallyAt(3, 3));
    expect(state.applyCommand(clearRally())).toBe(true);
    expect(state.rally).toBeNull();
    expect(state.applyCommand(clearRally())).toBe(false);
  });

  it('여럿이면 한 블록에 전부 몰리지 않고 나뉜다', () => {
    const state = new GameState({ grid: gridFrom(FIVE), startUnits: only('pickaxe', 30) });
    state.applyCommand(rallyAt(3, 1));
    state.tick();
    expect(new Set(state.units.map((u) => u.target.index)).size).toBeGreaterThan(1);
  });
});

describe('클리어 판정', () => {
  it('코어 칸이 하나라도 남으면 진행 중, 모두 부서지면 클리어', () => {
    const grid = gridFrom(['....', '.cc.', '....', '....']);
    const state = new GameState({ grid, startUnits: only('pickaxe', 10) });
    tickUntil(state, () => grid.remaining.core === 1);
    expect(state.result).toBeNull();
    tickUntil(state, () => grid.remaining.core === 0);
    expect(state.result).toBe('clear');
    expect(state.drainEvents().at(-1).type).toBe('cleared');
    expect(state.applyCommand(rallyAt(0, 0))).toBe(false);
  });

  it('외피만 다 부숴도 클리어가 아니다', () => {
    const grid = gridFrom(['.....', '.s...', '...c.', '.....', '.....']);
    grid.damage(1, 1, 999);
    const state = new GameState({ grid, startUnits: only('pickaxe') });
    state.tick();
    expect(state.isOver).toBe(false);
  });
});

describe('스테이지 한 판', () => {
  it('코어는 외피·중층에 완전히 둘러싸여 시작한다', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { grid } = new GameState({ stage: STAGES.lump, seed });
      expect(grid.remaining.core).toBe(9);
      expect(grid.remaining.shell).toBeGreaterThan(100);
      expect(grid.remaining.rock).toBeGreaterThan(100);
      const exposedTypes = new Set([...grid.exposed].map((i) => grid.blocks[i].type));
      expect([...exposedTypes]).toEqual(['shell']);
    }
  });

  it('네 무기를 섞어 소환하면 끝까지 진행되고, 소인과 몬스터는 블록 안으로 들어가지 않는다', () => {
    const state = new GameState({ stage: STAGES.lump, seed: 7 });
    const order = ['pickaxe', 'sword', 'pickaxe', 'mage', 'hammer'];
    let n = 0;
    tickUntil(state, () => {
      if (state.relicOffer) state.applyCommand(chooseRelic(state.relicOffer[0]));
      if (state.applyCommand(summon(order[n % order.length]))) n++;
      for (const m of [...state.units, ...state.monsters]) expect(state.grid.isOpen(m.cell.x, m.cell.y)).toBe(true);
      return state.isOver;
    });
    expect(state.result).toBe('clear');
  });
});
