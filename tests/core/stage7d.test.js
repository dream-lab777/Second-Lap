// 7D 인게임 빌드(소집 유물·소환 가중치·유물 쏠림), 인원 비례 소환 비용, 유물 희귀도, 정예 등장 보호막
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GameState } from '../../src/core/GameState.js';
import { buyRelic, chooseRelic, mergeUnits, summon } from '../../src/core/commands.js';
import { expeditionSetup } from '../../src/core/dpsChallenge.js';
import { buildTag, mainWeapon, relicWeight, rollRelics, summonShares, summonWeights } from '../../src/core/focus.js';
import { createRng } from '../../src/core/rng.js';
import { SaveStorage, SAVE_VERSION } from '../../src/core/saveStorage.js';
import { calcUnitStats, relicMods, relicStarChances, summonCostAt } from '../../src/core/statCalculator.js';
import { SUMMON, TICK_MS } from '../../src/data/balance.js';
import { BUILD_RULES } from '../../src/data/focus.js';
import { ELITE_GUARD } from '../../src/data/monsters.js';
import { RELICS, RELIC_STARS } from '../../src/data/relics.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { gridFrom } from './helpers.js';

const IDS = Object.keys(WEAPONS);
const RALLY = { pickaxe: 'pickaxeMuster', sword: 'shieldMuster', mage: 'towerCall', hammer: 'hammerRally' };
const PLAIN = { pickaxe: 'diamondEdge', sword: 'whetstone', mage: 'farSight', hammer: 'quakeCore' };
const star2 = (id, n = 1) => Array.from({ length: n }, () => ({ id, star: 2 }));
const EMPTY = Array(9).fill('.........');
const make = (options = {}) => new GameState({ grid: gridFrom(EMPTY), startUnits: [], startShards: 0, ...options });
const take = (state, id, star = 2) => {
  state.relicOffer = [{ id, star }];
  expect(state.applyCommand(chooseRelic(id))).toBe(true);
};
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('7D 소환 가중치', () => {
  it('원정·토벌전·딜 측정 모두 네 병종 균등(각 100)으로 시작한다', () => {
    for (const options of [{ stageNumber: 1 }, { raid: 'golem' }, { ...expeditionSetup('2026-12-28') }]) {
      const state = new GameState({ seed: 3, ...options });
      expect(state.getSummonWeights()).toEqual({ pickaxe: 100, sword: 100, mage: 100, hammer: 100 });
      expect(Object.values(summonShares(state.relics))).toEqual([0.25, 0.25, 0.25, 0.25]);
    }
  });

  it('소집 유물은 +120(★2), 일반 전용 유물은 한 장마다 +25, 공통 유물은 그대로', () => {
    for (const id of IDS) {
      const state = make();
      take(state, RALLY[id]);
      expect(state.getSummonWeights()[id]).toBe(220);
      take(state, PLAIN[id], 5);
      expect(state.getSummonWeights()[id]).toBe(245);
      take(state, 'coreDrill');
      expect(Object.values(state.getSummonWeights()).reduce((a, b) => a + b)).toBe(545);
    }
    expect(relicMods('towerCall', 5).summonWeightAdd).toBeCloseTo(120 * RELIC_STARS.scale[4]);
  });

  it('아무리 모아도 한 병종은 70%에서 멈춘다', () => {
    for (const id of IDS) {
      expect(summonShares(star2(RALLY[id], 3))[id]).toBeLessThan(BUILD_RULES.maxShare);
      expect(summonShares(star2(RALLY[id], 12))[id]).toBeCloseTo(BUILD_RULES.maxShare);
    }
    const both = summonShares([...star2('towerCall', 9), ...star2('hammerRally', 9)]);
    expect(both.mage).toBeCloseTo(both.hammer);
  });

  it('소환과 ×5 소환이 실시간 가중치대로 뽑는다', () => {
    for (const count of [1, 5]) {
      const state = make({ seed: 11 });
      take(state, 'towerCall');
      take(state, 'towerCall');
      const seen = {};
      for (let i = 0; i < 2000; i += count) {
        state.units = [];
        state.shards = 1e6;
        expect(state.applyCommand(summon(count))).toBe(true);
        for (const u of state.units) seen[u.weapon.id] = (seen[u.weapon.id] ?? 0) + 1;
      }
      const shares = summonShares(state.relics);
      for (const id of IDS) expect(Math.abs(seen[id] / 2000 - shares[id])).toBeLessThan(0.04);
    }
  });

  it('40%를 넘은 병종만 주력으로 보인다', () => {
    expect(mainWeapon([])).toBeNull();
    expect(mainWeapon(star2(PLAIN.sword, 3))).toBeNull(); // 175/475 = 37%
    expect(mainWeapon(star2(RALLY.sword))).toBe('sword'); // 220/520 = 42%
    expect(buildTag([])).toBe('balanced');
    expect(buildTag(star2(RALLY.pickaxe))).toBe('miner');
  });

  it('소집 유물은 그 병종만 강하게 한다', () => {
    const stat = (id, relics) => calcUnitStats({ weapon: WEAPONS[id], relics });
    expect(stat('pickaxe', star2('pickaxeMuster')).blockDamage).toBeCloseTo(stat('pickaxe', []).blockDamage * 1.1);
    expect(stat('pickaxe', star2('pickaxeMuster')).monsterDamage).toBeCloseTo(stat('pickaxe', []).monsterDamage);
    expect(stat('sword', star2('shieldMuster')).maxHp).toBeCloseTo(stat('sword', []).maxHp * 1.12);
    for (const id of ['mage', 'hammer']) expect(stat(id, star2(RALLY[id])).blockDamage).toBeCloseTo(stat(id, []).blockDamage * 1.1);
    expect(stat('mage', star2('hammerRally'))).toEqual(stat('mage', []));
  });
});

describe('7D 유물 3택 1', () => {
  it('첫 두 번은 서로 다른 병종 셋이고 대부분 소집 유물이 들어 있다', () => {
    const rng = createRng(5);
    const rallies = Object.values(RALLY);
    for (const have of [[], star2('coreDrill')]) {
      let withRally = 0;
      for (let i = 0; i < 1000; i++) {
        const offer = rollRelics(have, rng);
        expect(new Set(offer.map((id) => RELICS[id].weapon)).size).toBe(3);
        expect(offer.every((id) => RELICS[id].weapon)).toBe(true);
        if (offer.some((id) => rallies.includes(id))) withRally++;
      }
      expect(withRally).toBeGreaterThan(900);
    }
  });

  it('그 뒤로는 모은 병종 유물의 무게가 한 장마다 0.35씩, 2.5배까지 오른다', () => {
    const weight = (n) => relicWeight('farSight', star2('blastOrb', n));
    expect([0, 1, 2, 4].map(weight)).toEqual([1, 1.35, 1.7, 2.4]);
    expect([5, 20].map(weight)).toEqual([2.5, 2.5]);
    expect(relicWeight('coreDrill', star2('blastOrb', 9))).toBe(1);
    expect(relicWeight('whetstone', star2('blastOrb', 9))).toBe(1);
    const share = (have) => {
      const rng = createRng(8);
      let own = 0;
      for (let i = 0; i < 3000; i++) {
        const offer = rollRelics(have, rng);
        expect(new Set(offer).size).toBe(3);
        own += offer.filter((id) => RELICS[id].weapon === 'mage').length;
      }
      return own / 9000;
    };
    const even = share(star2('coreDrill', 5));
    const deep = share(star2('blastOrb', 5));
    expect(even).toBeCloseTo(4 / 24, 1);
    expect(deep).toBeGreaterThan(even * 1.6);
    expect(deep).toBeLessThan(even * BUILD_RULES.maxRelicMul);
  });

  it('더 얻어도 소용없는 유물은 쏠림 무게를 받지 않는다', () => {
    const count = (maxed) => {
      const rng = createRng(2);
      let n = 0;
      for (let i = 0; i < 3000; i++) if (rollRelics(star2('blastOrb', 6), rng, (id) => maxed && id === 'farSight').includes('farSight')) n++;
      return n;
    };
    expect(count(true)).toBeLessThan(count(false) * 0.7);
  });

  it('딜 측정 시작 유물은 같은 주면 장비·숙련도·고른 유물이 달라도 같은 후보다', () => {
    const offers = (date, seed, pick, options = {}) => {
      const s = new GameState({ seed, ...options, ...expeditionSetup(date) });
      const seen = [];
      while (s.relicOffer) {
        seen.push(s.relicOffer.map((o) => `${o.id}${o.star}`).join());
        s.applyCommand(chooseRelic(s.relicOffer[pick].id));
      }
      return seen;
    };
    const fast = { mastery: { pickaxe: 1e6, mage: 1e6 }, equipment: { 'pickaxe:weapon': { weapon: 'pickaxe', mods: { attackIntervalMul: 0.1 } } } };
    const base = offers('2026-12-28', 1, 0);
    expect(base).toHaveLength(2);
    expect(offers('2027-01-03', 99, 2, fast)).toEqual(base);
    expect(offers('2027-01-04', 1, 0)).not.toEqual(base);
  });
});

describe('7D 인원 비례 소환 비용', () => {
  it('8명까지 26, 그 뒤 1명마다 +4, 170에서 멈춘다', () => {
    expect([0, 8, 9, 15, 25, 30, 43, 44, 150].map((n) => summonCostAt(n))).toEqual([26, 26, 30, 54, 94, 114, 166, 170, 170]);
  });

  it('할인은 오른 비용에 곱하고 14 아래로는 내려가지 않는다', () => {
    expect(summonCostAt(30, 0.1)).toBe(103);
    expect(summonCostAt(0, 0.9)).toBe(SUMMON.minCost);
    expect(summonCostAt(200, 0.95)).toBe(SUMMON.minCost);
  });

  it('×5는 한 명씩 다섯 번 뽑은 값과 같고, 뽑을수록 비싸진다', () => {
    const [a, b] = [1, 1].map(() => make({ startUnits: [{ weapon: 'sword', count: 18 }], startShards: 5000 }));
    const price = a.summonPrice(5);
    expect(price).toBe([18, 19, 20, 21, 22].reduce((n, x) => n + summonCostAt(x), 0));
    a.applyCommand(summon(5));
    for (let i = 0; i < 5; i++) b.applyCommand(summon());
    expect([a.shards, b.shards]).toEqual([5000 - price, 5000 - price]);
    expect(a.summonCost).toBe(summonCostAt(23));
    a.shards = a.summonPrice(5) - 1;
    expect([a.canSummon(5), a.canSummon(1)]).toEqual([false, true]);
  });

  it('3합체와 죽음은 다음 비용을 바로 내린다. 심연 영웅은 세지 않는다', () => {
    const state = make({ startUnits: [{ weapon: 'sword', count: 24 }] });
    expect(state.summonCost).toBe(90);
    state.applyCommand(mergeUnits('sword'));
    expect(state.summonCost).toBe(summonCostAt(state.units.length));
    expect(state.summonCost).toBeLessThan(90);
    const before = make({ startUnits: [{ weapon: 'sword', count: 20 }] });
    before._damageUnit(before.units[0], 1e9);
    expect(before.aliveUnits).toBe(19);
    expect(before.summonCost).toBe(summonCostAt(19));
    before.units[1].isAbyssHero = true;
    expect(before.summonCost).toBe(summonCostAt(18));
  });

  it('소인이 없고 기본 비용도 못 내면 진다. 낼 수 있으면 지지 않는다', () => {
    const run = (startShards, relic) => {
      const state = make({ grid: gridFrom(['...', '.s.', '...']), startUnits: [{ weapon: 'sword', count: 30 }], startShards });
      if (relic) take(state, relic, 2);
      for (const u of state.units) state._damageUnit(u, 1e9);
      state.tick();
      return state.result;
    };
    expect(run(SUMMON.cost - 1)).toBe('defeat');
    expect(run(SUMMON.cost)).toBeNull();
    expect(run(23, 'recruitBanner')).toBeNull(); // 26 × 0.9 = 23
  });
});

describe('7D 유물 희귀도', () => {
  it('기본 58/27/11/3.2/0.8%에서 천천히 오르고 ★1은 36% 아래로 내려가지 않는다', () => {
    expect(relicStarChances(1, 0)).toEqual([0.58, 0.27, 0.11, 0.032, 0.008]);
    expect(relicStarChances(2, 0)[0]).toBeCloseTo(0.575);
    expect(relicStarChances(1, 1)[0]).toBeCloseTo(0.576);
    expect(relicStarChances(99, 99)[0]).toBeCloseTo(0.36);
  });

  it('어디서든 합은 1, ★4 ≤ 7.5%, ★5 ≤ 2.5%', () => {
    for (const buried of [false, true]) for (let stage = 1; stage <= 60; stage++) for (const draws of [0, 5, 15, 40]) {
      const c = relicStarChances(stage, draws, buried);
      expect(c.reduce((a, b) => a + b)).toBeCloseTo(1);
      expect(Math.min(...c)).toBeGreaterThan(0);
      expect(c[0]).toBeGreaterThanOrEqual(0.36 - 1e-9);
      expect(c[3]).toBeLessThanOrEqual(0.075 + 1e-9);
      expect(c[4]).toBeLessThanOrEqual(0.025 + 1e-9);
    }
  });

  it('바위 속 유물은 ★3 이상이 8%p 더 나온다', () => {
    const high = (c) => c[2] + c[3] + c[4];
    for (const [stage, draws] of [[1, 0], [10, 8], [30, 20]]) {
      expect(high(relicStarChances(stage, draws, true)) - high(relicStarChances(stage, draws))).toBeCloseTo(0.08);
    }
    const sample = (buried) => {
      const state = make({ seed: 21, startUnits: [{ weapon: 'sword', count: 1 }] });
      let n = 0;
      for (let i = 0; i < 4000; i++) {
        state.relicOffer = null;
        state.shards = 1e6;
        if (buried) state._offerRelics(true);
        else state.applyCommand(buyRelic());
        n += state.relicOffer.filter((r) => r.star >= 3).length;
      }
      return n / 12000;
    };
    expect(sample(true) - sample(false)).toBeCloseTo(0.08, 1);
  });
});

describe('7D 정예 등장 보호막', () => {
  const hatch = (type, options = {}) => {
    const state = new GameState({ stageNumber: 1, seed: 4, startUnits: [], ...options });
    state.monsters = [];
    state._hatch(state.grid.blocks.find((b) => b?.type === type));
    return state;
  };

  it('정예 둥지에서 나온 정예만 1초 동안 피해를 절반 받는다', () => {
    const state = hatch('eliteNest');
    const [m] = state.monsters;
    const attacker = { stats: {}, weapon: WEAPONS.sword, rarity: 1 };
    const hit = () => {
      const before = m.hp;
      state._damageMonster(m, 10, attacker);
      return before - m.hp;
    };
    const guarded = hit();
    m.guardLeft = 0;
    expect(guarded).toBeCloseTo(hit() * ELITE_GUARD.damageTakenMul);
    expect(hatch('nest').monsters.every((x) => x.guardLeft === 0)).toBe(true);
    const timed = hatch('eliteNest');
    timed.shards = 1e6; // 소인이 없어도 지지 않게
    const [e] = timed.monsters;
    for (let ms = 0; ms < 900; ms += TICK_MS) timed.tick();
    expect(e.guardLeft).toBeGreaterThan(0);
    for (let ms = 0; ms < 150; ms += TICK_MS) timed.tick();
    expect(e.guardLeft).toBe(0);
  });

  it('11스테이지부터 둥지 몬스터가 더 버틴다. 10까지와 보스는 그대로', () => {
    const at = (n) => hatch('eliteNest', { stageNumber: n });
    const ratio = (n) => {
      const s = at(n);
      const [m] = s.monsters;
      return m.maxHp / s.stage.monsterHpMul;
    };
    expect([1, 10].map((n) => at(n).stage.nestHpMul)).toEqual([1, 1]);
    expect(at(14).stage.nestHpMul).toBeCloseTo(1.5);
    expect(at(30).stage.nestDamageMul).toBeCloseTo(1.6);
    expect(ratio(14)).toBeGreaterThan(95 * 1.4);
  });
});

describe('7D 출격 전 선택 폐지와 세이브', () => {
  it('v7 세이브는 expeditionFocus가 있어도 없어도 그대로 읽히고 판에는 영향이 없다', () => {
    expect(SAVE_VERSION).toBe(7);
    for (const settings of [{ muted: true }, { muted: true, expeditionFocus: 'miner' }, { expeditionFocus: 3 }]) {
      const map = new Map([['tiny-breakers-save', JSON.stringify({ version: 7, data: { settings, mastery: { pickaxe: 10 } } })]]);
      const save = new SaveStorage({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) });
      expect(save.get('settings')).toEqual(settings);
      const state = new GameState({ stageNumber: 1, seed: 1, mastery: save.get('mastery') });
      expect(state.getSummonWeights()).toEqual(summonWeights([]));
    }
  });

  it('선택 바와 저장값을 읽는 코드가 남아 있지 않다', () => {
    for (const file of ['src/view/LobbyView.js', 'src/view/dpsBoardHtml.js', 'src/scenes/LobbyScene.js', 'src/scenes/GameScene.js', 'src/lobby.css', 'src/skin.css', 'src/hud.css']) {
      expect(read(file), file).not.toMatch(/focus-bar|focusBar|expeditionFocus|focus-line/);
    }
    expect(read('index.html')).toContain('id="relic-odds"');
  });

  it('소집 유물 4종의 그림 파일이 있다', () => {
    for (const name of ['pickaxe_muster', 'shield_muster', 'tower_call', 'hammer_rally']) {
      expect(existsSync(new URL(`../../public/assets/icons/relic_${name}.webp`, import.meta.url)), name).toBe(true);
    }
  });
});
