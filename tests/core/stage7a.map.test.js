import { describe, expect, it } from 'vitest';
import { generateStage } from '../../src/core/stageGenerator.js';
import { mapLayout, stageInfo } from '../../src/core/stageProgress.js';
import { createRng } from '../../src/core/rng.js';
import { summon } from '../../src/core/commands.js';
import { GameState } from '../../src/core/GameState.js';
import { TICK_MS } from '../../src/data/balance.js';
import { STAGES } from '../../src/data/stages.js';

const count = (grid, type) => grid.blocks.filter((b) => b?.type === type).length;
const cores = (grid) => grid.blocks.filter((b) => b?.type === 'core');

describe('7A 넓은 맵', () => {
  it.each([[1, 32, 4, [7, 7]], [3, 40, 5, [9, 10]], [5, 46, 6, [11, 12]], [10, 52, 6, [11, 12]]])('스테이지 %i: %i칸, 유물 %i개, 둥지 수, 코어 7개', (n, size, relics, [min, max]) => {
    for (let seed = 1; seed <= 6; seed++) {
      const grid = generateStage(mapLayout(n), createRng(seed), stageInfo(n).blockHpMul);
      expect(mapLayout(n).gridSize).toBe(size);
      expect(count(grid, 'relic')).toBe(relics);
      const nests = count(grid, 'nest') + count(grid, 'eliteNest');
      expect(nests).toBeGreaterThanOrEqual(min);
      expect(nests).toBeLessThanOrEqual(max);
      expect(cores(grid)).toHaveLength(7);
    }
  });

  it('짝수 크기도 덩어리가 맵 가운데에 놓이고, 둘레 빈 땅이 네 방향에 남는다', () => {
    for (const n of [1, 3, 5, 10]) for (let seed = 1; seed <= 4; seed++) {
      const layout = mapLayout(n);
      const grid = generateStage(layout, createRng(seed * 31));
      const xs = grid.blocks.filter(Boolean).map((b) => b.x);
      const ys = grid.blocks.filter(Boolean).map((b) => b.y);
      const last = grid.size - 1;
      for (const gap of [Math.min(...xs), Math.min(...ys), last - Math.max(...xs), last - Math.max(...ys)]) expect(gap).toBeGreaterThanOrEqual(layout.margin - 1);
    }
  });

  it('코어 사이는 예전 최대 간격(6칸)보다 넓게 벌어진다', () => {
    let sum = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const list = cores(generateStage(mapLayout(10), createRng(seed)));
      sum += Math.min(...list.flatMap((a) => list.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
    }
    expect(sum / 12).toBeGreaterThan(6);
  });

  it('블록이 늘어난 만큼 블록 하나의 숙련도는 줄어든다', () => {
    const [a, b] = [1, 10].map((n) => {
      const state = new GameState({ stageNumber: n, seed: 4 });
      const unit = state.units[0];
      const index = [...state.grid.exposed][0];
      const block = state.grid.blocks[index];
      state._damageBlock(block.x, block.y, 1e9, unit);
      return state.runeUse[unit.weapon.id];
    });
    expect(b).toBeLessThan(a);
  });

  it('52×52 맵에서 소인이 맵 밖으로 나가지 않고 문제없이 돌아간다', () => {
    const state = new GameState({ stageNumber: 10, seed: 9, startShards: 4000 });
    for (let i = 0; i < 40 * (1000 / TICK_MS); i++) {
      if (i % 20 === 0) state.applyCommand(summon(1));
      state.tick();
      state.drainEvents();
      for (const u of state.units) {
        expect(u.x >= -0.6 && u.x <= state.grid.size - 0.4 && u.y >= -0.6 && u.y <= state.grid.size - 0.4).toBe(true);
      }
    }
    expect(state.blocksDestroyed).toBeGreaterThan(100);
  });

  it('기본 맵 값도 40칸이다', () => expect(STAGES.lump.gridSize).toBe(40));
});
