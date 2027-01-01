import { describe, it, expect } from 'vitest';
import { GameState } from '../../src/core/GameState.js';
import { summon, buyRelic, chooseRelic, resetMastery } from '../../src/core/commands.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { RARITIES, SUMMON, UNIT_CAP } from '../../src/data/balance.js';
import { ImpactThrottle } from '../../src/view/ImpactThrottle.js';
import { gridFrom } from './helpers.js';
import { ELEMENTS } from '../../src/data/elements.js';

const P = ELEMENTS.physical.damageMul; // 6B: 무기 미장착 = 물리

const make = (options = {}) => new GameState({ grid: gridFrom(Array(9).fill('.........')), startUnits: [], ...options });

describe('랜덤 소환', () => {
  it('12명까지 1명은 SUMMON.cost, 5명은 그 5배이고 모자라면 거절한다', () => {
    const state = make({ startShards: SUMMON.cost - 1 });
    expect(state.applyCommand(summon())).toBe(false);
    state.shards = SUMMON.cost * 6 - 1;
    expect(state.applyCommand(summon(5))).toBe(true);
    expect([state.shards, state.units.length]).toEqual([SUMMON.cost - 1, 5]);
    expect(state.applyCommand(summon(5))).toBe(false);
  });

  it('인원 상한을 넘기는 묶음과 잘못된 수는 거절한다', () => {
    const state = make({ startUnits: [{ weapon: 'pickaxe', count: UNIT_CAP - 3 }], startShards: 9999 });
    for (const bad of [5, 0, -1, 1.5]) expect(state.applyCommand(summon(bad))).toBe(false);
    expect(state.shards).toBe(9999);
    expect(state.applyCommand(summon(1))).toBe(true);
  });

  it('무기와 희귀도가 정해진 비율대로 나온다', () => {
    const seen = { weapon: {}, rarity: {} };
    const total = 12000;
    for (let i = 0; i < total / 100; i++) {
      const state = make({ seed: i + 1, startShards: SUMMON.maxCost * 100 });
      state.applyCommand(summon(100));
      for (const u of state.units) {
        seen.weapon[u.weapon.id] = (seen.weapon[u.weapon.id] ?? 0) + 1;
        seen.rarity[u.rarity] = (seen.rarity[u.rarity] ?? 0) + 1;
      }
    }
    for (const w of Object.values(WEAPONS)) expect(Math.abs(seen.weapon[w.id] / total - 0.25)).toBeLessThan(0.02);
    for (const r of RARITIES) expect(Math.abs((seen.rarity[r.level] ?? 0) / total - r.chance)).toBeLessThan(0.02);
    expect(seen.rarity[4]).toBeUndefined(); // 전설은 3합체로만
  });

  it('시작 소인 5명은 항상 1단계 곡괭이다', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { units } = new GameState({ grid: gridFrom(['...', '...', '...']), seed });
      expect(units.map((u) => [u.weapon.id, u.rarity])).toEqual(Array(5).fill(['pickaxe', 1]));
    }
  });
});

describe('유물 상점', () => {
  it('살 때마다 45, 80, 115, 150로 오르고 바로 3택 1이 열린다', () => {
    const state = make({ startShards: 390 });
    const costs = [];
    for (let i = 0; i < 4; i++) {
      costs.push(state.relicCost);
      expect(state.applyCommand(buyRelic())).toBe(true);
      expect(new Set(state.relicOffer.map((r) => r.id)).size).toBe(3);
      expect(state.offerIsFree).toBe(false);
      expect(state.applyCommand(buyRelic())).toBe(false); // 고르는 중에는 또 살 수 없다
      state.applyCommand(chooseRelic(state.relicOffer[0].id));
    }
    expect(costs).toEqual([45, 80, 115, 150]);
    expect(state.shards).toBe(0);
    expect(state.applyCommand(buyRelic())).toBe(false);
  });

  it('묻힌 유물은 무료이고 구매 비용을 올리지 않는다', () => {
    const state = make({ startUnits: [{ weapon: 'pickaxe', count: 1 }] });
    state._offersWaiting = 2;
    for (let i = 0; i < 2; i++) {
      state.tick();
      expect(state.offerIsFree).toBe(true);
      state.applyCommand(chooseRelic(state.relicOffer[0].id));
    }
    expect([state.relicCost, state.relics.length]).toEqual([45, 2]);
  });

  it('가진 유물도 다시 나와 여러 번 쌓을 수 있다', () => {
    const state = make({ startShards: 1e6 });
    for (let i = 0; i < 40; i++) {
      state.applyCommand(buyRelic());
      const offer = state.relicOffer.map((r) => r.id);
      state.applyCommand(chooseRelic(offer.includes('diamondEdge') ? 'diamondEdge' : offer[0]));
    }
    expect(state.relics).toHaveLength(40);
    expect(state.relics.filter((r) => r.id === 'diamondEdge').length).toBeGreaterThan(3);
  });
});

describe('숙련도 이어하기와 초기화', () => {
  it('저장된 숙련도가 시작 소인부터 적용되고, 초기화하면 기본값으로 돌아간다', () => {
    const state = make({ startUnits: [{ weapon: 'pickaxe', count: 1 }], mastery: { pickaxe: 400 } });
    const [unit] = state.units;
    expect(unit.stats.blockDamage).toBeCloseTo(3 * 1.08 * P);
    expect(state.applyCommand(resetMastery())).toBe(true);
    expect(unit.stats.blockDamage).toBeCloseTo(3 * P);
    expect(state.mastery.counts).toEqual({ pickaxe: 0, sword: 0, mage: 0, hammer: 0 });
  });
});

describe('공격 간격', () => {
  it('틱(50ms)보다 잘게 줄어든 간격도 평균 공격 횟수에 반영된다', () => {
    const strikes = (mastery) => {
      const grid = gridFrom(['.....', '.....', '..c..', '.....', '.....']);
      grid.blockAt(2, 2).hp = 1e9;
      const state = new GameState({ grid, startUnits: [{ weapon: 'pickaxe', count: 1 }], mastery });
      for (let i = 0; i < 20000; i++) state.tick(); // 1000초
      return state.drainEvents().filter((e) => e.type === 'strike').length;
    };
    expect(Math.abs(strikes({}) - 2000)).toBeLessThan(12);
    expect(Math.abs(strikes({ pickaxe: 150 }) - 1000 / 0.49)).toBeLessThan(12);
  });
});

describe('마법 폭발 합치기', () => {
  it('100ms 안에 1.2칸 안에서 겹치면 한 번만 보여 준다', () => {
    const t = new ImpactThrottle({ windowMs: 100, radius: 1.2 });
    expect(t.allow(5, 5, 0)).toBe(true);
    expect(t.allow(6, 5, 50)).toBe(false);
    expect(t.allow(7, 5, 50)).toBe(true);
    expect(t.allow(5, 5, 100)).toBe(true);
  });
});
