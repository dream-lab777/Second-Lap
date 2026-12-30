// 6W 일회성 집결 핑 (주력 병종 선택은 7D에서 없앴다: stage7d.test.js)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GameState } from '../../src/core/GameState.js';
import { rallyAt, rallyCall, summon } from '../../src/core/commands.js';
import { RALLY, TICK_MS, UNIT_CAP } from '../../src/data/balance.js';
import { gridFrom } from './helpers.js';

const OPEN = Array.from({ length: 15 }, (_, y) => (y === 7 ? '.......r.......' : '...............')); // 가운데 블록 하나뿐인 빈 땅
const only = (weapon, count = 1) => [{ weapon, count }];
const make = (rows, options = {}) => new GameState({ grid: gridFrom(rows), startUnits: [], startShards: 0, ...options });
const wait = (state, sec) => { for (let i = 0; i < Math.round((sec * 1000) / TICK_MS); i++) state.tick(); };
const put = (unit, x, y) => Object.assign(unit, { x, y, prevX: x, prevY: y, cell: { x, y } });

describe('6W 일회성 집결 핑', () => {
  it('지금 있는 소인만 목표를 받고, 나중에 나온 소인은 평소대로 움직인다', () => {
    const state = make(OPEN, { startUnits: only('pickaxe', 4), startShards: 9999 });
    state.units.forEach((u) => put(u, 1, 1));
    expect(state.applyCommand(rallyAt(13, 1))).toBe(true);
    const old = [...state.units];
    expect(old.every((u) => u.rallyTarget.x === 13 && u.rallyTarget.y === 1 && u.rallyTimer === RALLY.holdSec)).toBe(true);
    state.applyCommand(summon(5));
    const fresh = state.units.filter((u) => !old.includes(u));
    expect(fresh).toHaveLength(5);
    state.tick();
    expect(fresh.every((u) => u.rallyTarget === null && u.target)).toBe(true);
    expect(old.every((u) => u.target === null)).toBe(true);
    wait(state, 1);
    expect(old.every((u) => u.x > 3)).toBe(true); // 블록이 있는 아래가 아니라 핑이 있는 오른쪽으로 간다
  });

  it('목표 반경에 도착하면 풀리고 다시 스스로 캔다', () => {
    const state = make(OPEN, { startUnits: only('pickaxe') });
    const [u] = state.units;
    put(u, 1, 1);
    state.applyCommand(rallyAt(6, 1));
    let sec = 0;
    while (u.rallyTarget && sec < 5) {
      state.tick();
      sec += TICK_MS / 1000;
    }
    expect(sec).toBeLessThan(RALLY.holdSec);
    expect(Math.hypot(u.x - 6, u.y - 1)).toBeLessThanOrEqual(RALLY.arriveRadius);
    state.tick();
    expect(u.target).toMatchObject({ x: 7, y: 7 });
  });

  it('멀어서 못 닿으면 시간이 지나 풀린다', () => {
    const state = make(OPEN, { startUnits: only('hammer') });
    const [u] = state.units;
    u.stats = { ...u.stats, speed: 0.5 };
    put(u, 0, 0);
    state.applyCommand(rallyAt(14, 14));
    wait(state, RALLY.holdSec - 0.2);
    expect(u.rallyTarget).not.toBeNull();
    wait(state, 0.3);
    expect(u.rallyTarget).toBeNull();
  });

  it('블록 위를 찍으면 가까운 블록으로 가서 파기 시작할 때 풀리고 그 블록을 마저 판다', () => {
    const state = make(['.........', ...Array(7).fill('.rrrrrrr.'), '.........'], { startUnits: only('pickaxe') });
    const [u] = state.units;
    put(u, 0, 0);
    state.applyCommand(rallyAt(6, 1));
    let guard = 200;
    while (u.rallyTarget && guard--) state.tick();
    expect(u.attacking).toBe(true);
    expect(u.target).toMatchObject({ x: 6, y: 1 });
  });

  it('다시 부르면 새 자리로 덮어쓴다', () => {
    const state = make(OPEN, { startUnits: only('sword', 3) });
    state.units.forEach((u) => put(u, 7, 1));
    state.applyCommand(rallyAt(13, 1));
    wait(state, 1);
    state.applyCommand(rallyAt(1, 1));
    expect(state.units.every((u) => u.rallyTarget.x === 1 && u.rallyTimer === RALLY.holdSec)).toBe(true);
    const before = state.units.map((u) => u.x);
    wait(state, 0.5);
    expect(state.units.every((u, i) => u.x < before[i])).toBe(true);
  });

  it('[집결] 버튼은 보스 → 드러난 코어 → 받은 자리 순으로 한 번 부르고 켜진 상태를 남기지 않는다', () => {
    const pinged = (state, x, y) => {
      state.drainEvents();
      expect(state.applyCommand(rallyCall(x, y))).toBe(true);
      return state.drainEvents().filter((e) => e.type === 'rallyPing');
    };
    const plain = make(OPEN, { startUnits: only('sword', 2) });
    expect(pinged(plain, 3, 4)).toEqual([{ type: 'rallyPing', x: 3, y: 4, count: 2 }]);

    const cored = make(['.........', '.rrrrrrr.', '.rrcrrrr.', ...Array(5).fill('.rrrrrrr.'), 'c........'], { startUnits: only('sword') });
    expect(pinged(cored, 3, 2)[0]).toMatchObject({ x: 0, y: 8 }); // 묻힌 코어(3,2)는 고르지 않는다

    const raid = new GameState({ raid: 'golem', seed: 3 });
    const [boss] = raid.bosses;
    expect(pinged(raid, 0, 0)[0]).toMatchObject({ x: boss.x, y: boss.y });

    wait(plain, RALLY.holdSec + 0.2);
    expect(plain.units.every((u) => u.rallyTarget === null)).toBe(true);
    expect(plain.lastPing).toBeNull();
    expect(plain).not.toHaveProperty('rally');
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    expect(html.includes('<button id="rally-call"')).toBe(true);
    expect(html.includes('rally-clear')).toBe(false);
    const hud = readFileSync(new URL('../../src/view/HudView.js', import.meta.url), 'utf8');
    expect(/rally-c\w+'\)\.classList\.toggle/.test(hud)).toBe(false);
  });

  it('소인 상한만큼 있어도 한 판이 끝까지 돈다', () => {
    const state = new GameState({ stageNumber: 1, seed: 4, startUnits: only('pickaxe', UNIT_CAP) });
    for (let i = 0; i < 400 && !state.isOver; i++) {
      if (state.relicOffer) state.relicOffer = null;
      if (i % 40 === 0) state.applyCommand(rallyAt(i % 25, (i * 7) % 25));
      state.tick();
      expect(state.units.every((u) => state.grid.isOpen(u.cell.x, u.cell.y))).toBe(true);
    }
  });
});
