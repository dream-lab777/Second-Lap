import { describe, it, expect } from 'vitest';
import { GameState } from '../../src/core/GameState.js';
import { generateStage, generateRaid, sealedCells } from '../../src/core/stageGenerator.js';
import { stageInfo, mapLayout, unlockedRaids } from '../../src/core/stageProgress.js';
import { walkDistances } from '../../src/core/pathfinding.js';
import { calcUnitStats, abilitiesOf } from '../../src/core/statCalculator.js';
import { SaveStorage, SAVE_VERSION, showsDamageNumbers } from '../../src/core/saveStorage.js';
import { afterRaid, cleanRaids } from '../../src/core/metaProgress.js';
import { createRng } from '../../src/core/rng.js';
import { mergeUnits, rallyAt } from '../../src/core/commands.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { TURRETS } from '../../src/data/turrets.js';
import { RAIDS, SILHOUETTE_CYCLE, CORE_HINT } from '../../src/data/stages.js';
import { BLOCK_TYPES, RARITIES, TICK_MS } from '../../src/data/balance.js';
import { gridFrom, tickUntil } from './helpers.js';
import { ELEMENTS } from '../../src/data/elements.js';

// 6B: 무기를 끼지 않은 소인은 물리 속성 → 외피·중층 블록 채굴 ×1.12
const ROCK = ELEMENTS.physical.rockMineMul;

const { pickaxe, sword, mage, hammer } = WEAPONS;
const LASER = TURRETS.laser;
const open = (n) => Array(n).fill('.'.repeat(n));
const put = (rows, x, y, ch) => rows.map((row, ry) => (ry === y ? row.slice(0, x) + ch + row.slice(x + 1) : row));
const make = (rows, options = {}) => new GameState({ grid: gridFrom(rows), startUnits: [], startShards: 999, ...options }); // 소인이 없어도 지지 않게 파편을 둔다
const ticks = (state, sec) => {
  for (let i = 0; i < Math.round((sec * 1000) / TICK_MS); i++) state.tick();
};
const eventsOf = (state, type) => state.drainEvents().filter((e) => e.type === type);
/** 블록 하나를 바로 부수는 가짜 공격자 */
const breaker = (x = 0, y = 0) => ({ x, y, weapon: pickaxe, stats: { bonusShardChance: 0, blockDamage: 0 } });

/** 노출 블록을 하나씩 계속 부숴 코어까지 도달하는지 */
function digToCore(grid) {
  let guard = grid.blocks.length;
  while (grid.remaining.core > 0) {
    const i = grid.exposed.values().next().value;
    if (i === undefined || guard-- < 0) return false;
    const b = grid.blocks[i];
    grid.damage(b.x, b.y, 1e9);
  }
  return true;
}

const coresOf = (grid) => grid.blocks.filter((b) => b?.type === 'core');

/** 열린 칸이 모두 바깥 가장자리에서 걸어갈 수 있는지 */
function allOpenReachable(grid) {
  const { dist } = walkDistances(grid, 0, 0);
  for (let i = 0; i < grid.blocks.length; i++) if (grid.open[i] && dist[i] === -1) return false;
  return true;
}

describe('맵 실루엣 6종과 대형 맵', () => {
  it('스테이지 1~6은 실루엣 6종을 한 번씩 돈다', () => {
    const ids = [1, 2, 3, 4, 5, 6].map((n) => mapLayout(n).silhouette);
    expect(new Set(ids).size).toBe(6);
    expect(ids).toEqual(SILHOUETTE_CYCLE);
    expect(mapLayout(7).silhouette).toBe(SILHOUETTE_CYCLE[0]);
  });

  it('격자 크기: 1·2 스테이지 32, 보통 40, 5·15·25 스테이지 46, 10·20·30 스테이지 52', () => {
    expect([1, 2, 3, 4, 5, 9, 10, 15, 20, 25, 30].map((n) => mapLayout(n).gridSize)).toEqual([32, 32, 40, 40, 46, 40, 52, 46, 52, 46, 52]);
  });

  // 실루엣 6종 × (보통·대형·초대형): 스테이지 1~6, 그리고 같은 실루엣의 46/52 맵
  const cases = [1, 2, 3, 4, 5, 6, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60];
  it.each(cases)('스테이지 %i: 흩어진 코어가 중층 안에 숨고, 모든 블록을 파 들어가 코어에 닿으며, 열린 칸은 모두 걸어갈 수 있다', (n) => {
    for (let seed = 1; seed <= 4; seed++) {
      const layout = mapLayout(n);
      const grid = generateStage(layout, createRng(seed * 977 + n), stageInfo(n).blockHpMul);
      expect(grid.size).toBe(layout.gridSize + layout.margin * 2);
      expect(grid.silhouette).toBe(layout.silhouette);
      const cores = coresOf(grid);
      expect(cores).toHaveLength(layout.cores.count);
      // 코어 둘레 8칸은 외피가 아니다 (중층 안에 묻힘). 처음에는 코어가 노출되지 않는다
      for (const c of cores) {
        expect(grid.isExposed(c.x, c.y)).toBe(false);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const b = grid.blockAt(c.x + dx, c.y + dy);
            expect(b).not.toBeNull();
            expect(BLOCK_TYPES[b.type].layer).not.toBe('outer');
          }
        }
      }
      const [min, max] = layout.turrets;
      expect(grid.remaining.turret ?? 0).toBeGreaterThanOrEqual(min);
      expect(grid.remaining.turret ?? 0).toBeLessThanOrEqual(max);
      expect(allOpenReachable(grid)).toBe(true);
      expect(digToCore(grid)).toBe(true);
      expect(allOpenReachable(grid)).toBe(true);
    }
  });

  it('동굴 실루엣에는 뚫리기 전까지 들어갈 수 없는 빈 굴이 있다', () => {
    const n = SILHOUETTE_CYCLE.indexOf('cave') + 1;
    const grid = generateStage(mapLayout(n), createRng(5));
    expect(sealedCells(grid)).toBeGreaterThan(0);
  });

  it('코어 위치는 판마다 달라진다', () => {
    const spots = new Set();
    for (let seed = 1; seed <= 12; seed++) {
      const [core] = coresOf(generateStage(mapLayout(1), createRng(seed)));
      spots.add(`${core.x},${core.y}`);
    }
    expect(spots.size).toBeGreaterThan(4);
  });

  it('포탑은 서로 turretSpacing칸 이상 떨어져 묻힌다 (52 맵 5~6개)', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const layout = mapLayout(10);
      const turrets = generateStage(layout, createRng(seed)).blocks.filter((b) => b?.type === 'turret');
      expect(turrets.length).toBeGreaterThanOrEqual(4);
      for (const a of turrets) {
        for (const b of turrets) {
          if (a !== b) expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThanOrEqual(layout.turretSpacing);
        }
      }
    }
  });

  it('스테이지 번호만 주면 그 번호의 맵으로 시작한다', () => {
    const state = new GameState({ stageNumber: 10, seed: 3 });
    expect(state.grid.size).toBe(52 + 12);
    expect(state.turrets.length).toBeGreaterThanOrEqual(4);
    expect(state.turrets.every((t) => !t.active)).toBe(true);
  });
});

describe('코어 탐지 신호', () => {
  const rows = [
    '...........',
    '.rrrrrrrrr.',
    '.rrrrrrrrr.',
    '.rrrrrrrrr.',
    '.rrrrrrrrr.',
    '.rrrrrrrrr.',
    '.rrrrrrrrr.',
    '.rrrrrrcrr.',
    '.rrrrrrrrr.',
    '.rrrrrrrrr.',
    '...........',
  ];

  it('코어 4칸 안의 블록을 부수면 다음 주기에 코어 쪽 신호가 난다', () => {
    const state = make(rows);
    expect(state.cores).toMatchObject([{ x: 7, y: 7, revealed: false }]);
    state._damageBlock(9, 9, 1e9, breaker(9, 10));
    state.drainEvents();
    ticks(state, CORE_HINT.everySec);
    const [hint] = eventsOf(state, 'coreHint');
    expect(hint).toMatchObject({ x: 9, y: 9, coreX: 7, coreY: 7 });
  });

  it('멀리서 파면 신호가 없고, 코어가 드러나면 더 이상 신호를 내지 않는다', () => {
    const state = make(rows);
    state._damageBlock(1, 1, 1e9, breaker(0, 1));
    ticks(state, CORE_HINT.everySec * 2);
    expect(eventsOf(state, 'coreHint')).toHaveLength(0);
    state._damageBlock(9, 9, 1e9, breaker(9, 10));
    state._damageBlock(8, 9, 1e9, breaker(9, 10));
    state._damageBlock(7, 9, 1e9, breaker(9, 10));
    state._damageBlock(7, 8, 1e9, breaker(9, 10));
    expect(eventsOf(state, 'coreRevealed')).toHaveLength(1);
    expect(state.cores[0].revealed).toBe(true);
    ticks(state, CORE_HINT.everySec * 2);
    expect(eventsOf(state, 'coreHint')).toHaveLength(0);
  });
});

describe('레이저 포탑', () => {
  const buried = ['.......', '.rrrrr.', '.rrrrr.', '.rrTrr.', '.rrrrr.', '.rrrrr.', '.......'];

  it('노출 전에는 범위 피해로 부서지지 않고(체력 1) 깨어나지 않는다', () => {
    const state = make(buried);
    const block = state.grid.blockAt(3, 3);
    expect(block.hp).toBe(BLOCK_TYPES.rock.hp * LASER.hpMul);
    state._damageBlock(3, 3, 1e9, breaker());
    expect(block.hp).toBe(1);
    expect(state.turrets[0].active).toBe(false);
  });

  it('노출되면 깨어나 사거리 안 가장 가까운 소인을 0.5초 조준한 뒤 광선을 쏜다', () => {
    const rows = put(open(13), 6, 6, 'T');
    const state = make(rows);
    expect(state.turrets[0].active).toBe(true);
    const near = state._spawn(sword, 1, 6, 9); // 3칸
    state._spawn(sword, 1, 6, 12); // 6칸: 사거리 밖
    state.drainEvents();
    ticks(state, LASER.aimSec + 0.05); // 깨어난 뒤 aimSec 기다렸다가 조준을 시작한다
    const [aim] = eventsOf(state, 'turretAiming');
    expect(aim.unit).toBe(near);
    const hp = near.hp;
    tickUntil(state, () => near.hp < hp, Math.ceil((LASER.aimSec * 1000) / TICK_MS) + 1);
    expect(hp - near.hp).toBeCloseTo(LASER.damage);
  });

  it('흩어진 일반 곡괭이는 한 방에 녹는다. 발사 간격은 1.6초', () => {
    const state = make(put(open(13), 6, 6, 'T'));
    let unit = state._spawn(pickaxe, 1, 6, 9);
    unit.cooldown = 99; // 포탑을 치지 않게
    const fired = [];
    for (let i = 0; i < 120; i++) {
      state.tick();
      if (state.drainEvents().some((e) => e.type === 'turretFired')) fired.push(state.elapsedMs);
      if (!unit.alive) {
        unit = state._spawn(pickaxe, 1, 6, 9);
        unit.cooldown = 99;
      }
    }
    expect(fired.length).toBeGreaterThanOrEqual(3);
    expect(fired[1] - fired[0]).toBe(LASER.intervalSec * 1000);
    expect(state.units.length).toBe(1);
  });

  it('부서지면 파편 보너스, 지역 재료 1~2개 확정, 주변 1칸 블록에 연쇄 피해', () => {
    const rows = ['.......', '.......', '..rrr..', '..rT...', '..rrr..', '.......', '.......'];
    const state = make(rows);
    const shards = state.shards;
    state._damageBlock(3, 3, 1e9, breaker(3, 1));
    expect(state.shards - shards).toBe(LASER.shards);
    const material = state.stage.theme.material;
    expect(state.loot[material]).toBeGreaterThanOrEqual(1);
    expect(state.loot[material]).toBeLessThanOrEqual(2);
    expect(state.grid.blockAt(2, 2).hp).toBeCloseTo(BLOCK_TYPES.rock.hp - LASER.burst.damage * ROCK);
    expect(state.turrets).toHaveLength(1); // 다음 틱에 목록에서 빠진다
    state.tick();
    expect(state.turrets).toHaveLength(0);
  });

  it('검/방패는 깨어난 포탑을 먼저 노린다', () => {
    let rows = open(15);
    for (let x = 1; x <= 4; x++) rows = put(rows, x, 13, 'r');
    rows = put(rows, 12, 2, 'T');
    const state = make(rows);
    const unit = state._spawn(sword, 1, 2, 12);
    state.tick();
    expect(unit.target.type).toBe('turret');
  });
});

describe('희귀도 재조정과 3합체', () => {
  it('희귀도 표 (8A-3): 72/26/2/0%, 합은 1. 전설은 직접 나오지 않는다', () => {
    expect(RARITIES.map((r) => r.chance)).toEqual([0.72, 0.26, 0.02, 0]);
    expect(RARITIES.reduce((sum, r) => sum + r.chance, 0)).toBeCloseTo(1);
  });

  it('같은 병종·같은 등급 3명이 한 단계 위 1명이 된다. 장비·숙련도·유물 스탯이 그대로 붙는다', () => {
    const equipment = { a: { weapon: 'pickaxe', mods: { blockDamageAdd: 1 } } };
    const state = make(open(9), { equipment, mastery: { pickaxe: 0 } });
    for (let i = 0; i < 3; i++) state._spawn(pickaxe, 1, 2 + i, 2);
    state._spawn(sword, 1, 6, 6);
    expect(state.mergeCounts()).toMatchObject({ pickaxe: 1, sword: 0 });
    state.drainEvents();
    expect(state.applyCommand(mergeUnits('pickaxe'))).toBe(true);
    expect(state.units.map((u) => [u.weapon.id, u.rarity])).toEqual([['sword', 1], ['pickaxe', 2]]);
    const merged = state.units[1];
    expect(merged.stats).toEqual(calcUnitStats({ weapon: pickaxe, rarity: 2, equipment }));
    const [e] = eventsOf(state, 'unitsMerged');
    expect(e.from).toHaveLength(3);
    expect(e.unit).toBe(merged);
    expect(state.applyCommand(mergeUnits('pickaxe'))).toBe(false);
  });

  it('일괄 합체는 모든 병종을 낮은 등급부터 연쇄로 합친다 (일반 9명 → 에픽 1명)', () => {
    const state = make(open(9));
    for (let i = 0; i < 9; i++) state._spawn(hammer, 1, 1 + (i % 7), 1 + Math.floor(i / 7));
    for (let i = 0; i < 4; i++) state._spawn(mage, 2, 1 + i, 6);
    state.applyCommand(mergeUnits());
    const tiers = state.units.map((u) => `${u.weapon.id}${u.rarity}`).sort();
    expect(tiers).toEqual(['hammer3', 'mage2', 'mage3']);
  });

  it('전설은 더 합칠 수 없다', () => {
    const state = make(open(9));
    for (let i = 0; i < 3; i++) state._spawn(sword, 4, 2 + i, 2);
    expect(state.canMerge()).toBe(false);
    expect(state.applyCommand(mergeUnits())).toBe(false);
  });
});

describe('특수 능력 8종', () => {
  it('에픽·전설 능력 이름: 전설은 에픽 능력도 함께 가진다', () => {
    expect(abilitiesOf(mage, 2)).toEqual([]);
    expect(abilitiesOf(mage, 3).map((a) => a.name)).toEqual(['이중 영창']);
    expect(abilitiesOf(mage, 4).map((a) => a.name)).toEqual(['이중 영창', '연쇄 폭렬']);
  });

  it('[마법사 에픽] 이중 영창: 2발, 한 발 피해 75%, 옆 블록으로 갈라진다', () => {
    const state = make(['.......', '.......', '..rrr..', '.......', '.......', '.......', '.......']);
    const unit = state._spawn(mage, 3, 3, 5);
    state._attack(unit, state.grid.blockAt(3, 2));
    expect(state.projectiles).toHaveLength(2);
    expect(state.projectiles[0].stats.blockDamage).toBeCloseTo(unit.stats.blockDamage * 0.75);
    expect(new Set(state.projectiles.map((p) => p.aim)).size).toBe(2);
  });

  it('[마법사 전설] 연쇄 폭렬: 착탄 주변 1칸 50% 폭발', () => {
    expect(calcUnitStats({ weapon: mage, rarity: 4 }).blast).toEqual({ radius: 1, ratio: 0.5 });
    expect(calcUnitStats({ weapon: mage, rarity: 3 }).blast).toBeNull();
  });

  it('[곡괭이 에픽] 고속 연타: 3번째 공격마다 2연타', () => {
    const state = make(put(open(9), 4, 1, 'r'));
    const unit = state._spawn(pickaxe, 3, 4, 2);
    const block = state.grid.blockAt(4, 1);
    block.hp = block.maxHp = 1e6;
    const hits = [];
    for (let i = 0; i < 6; i++) {
      state._attack(unit, block);
      hits.push(eventsOf(state, 'blockHit').length);
    }
    expect(hits).toEqual([1, 1, 2, 1, 1, 2]);
  });

  it('[곡괭이 전설] 균열 파쇄: 블록을 부수면 맞닿은 노출 블록 2개에 충격파, 파편 보너스 30%', () => {
    const state = make(['.......', '.......', '.rrrrr.', '.......', '.......']);
    const unit = state._spawn(pickaxe, 4, 3, 3);
    expect(unit.stats.bonusShardChance).toBeCloseTo(0.3);
    for (let x = 1; x <= 4; x++) { // 격자 크기는 줄 수(5)라 x=4까지
      const b = state.grid.blockAt(x, 2);
      b.hp = b.maxHp = 1e6; // 전설 배율이 커서 한 번에 부서지지 않게
    }
    const target = state.grid.blockAt(3, 2);
    target.hp = 1;
    state._attack(unit, target);
    expect(state.grid.blockAt(2, 2).hp).toBeLessThan(1e6);
    expect(state.grid.blockAt(4, 2).hp).toBeLessThan(1e6);
    expect(state.grid.blockAt(1, 2).hp).toBe(1e6);
  });

  it('[망치 에픽] 충격파 강화: 몬스터 0.5초 기절과 넉백, 기절 중에는 공격하지 않는다', () => {
    const state = make(open(9));
    const unit = state._spawn(hammer, 3, 4, 4);
    const [mite] = state._spawnMonsters(['mite'], 5, 4);
    mite.hp = mite.maxHp = 1e6; // 에픽 배율로 한 번에 죽지 않게
    state._attack(unit, mite);
    expect(mite.stunLeft).toBeCloseTo(0.5);
    expect(mite.x).toBeGreaterThan(5);
    const hp = unit.hp;
    ticks(state, 0.45);
    expect(unit.hp).toBe(hp);
  });

  it('[망치 전설] 대지 강타: 3번째 공격은 5×5, 포탑 피해 +40%·보스 피해 +40%', () => {
    const rows = ['.........', '.........', '.........', '.........', '....T....', '.........', '......r..', '.........', '.........'];
    const state = make(rows);
    const unit = state._spawn(hammer, 4, 4, 5);
    const turret = state.grid.blockAt(4, 4);
    turret.hp = turret.maxHp = 1e6;
    const rock = state.grid.blockAt(6, 6);
    state._attack(unit, turret);
    expect(1e6 - turret.hp).toBeCloseTo(unit.stats.blockDamage * 1.4);
    expect(unit.stats.bossDamageMul).toBeCloseTo(1.4);
    state._attack(unit, turret);
    expect(rock.hp).toBe(BLOCK_TYPES.rock.hp); // 3×3 밖
    state._attack(unit, turret);
    expect(rock.hp).toBeLessThan(BLOCK_TYPES.rock.hp); // 5×5 안
    const strikes = state.drainEvents().filter((e) => e.type === 'strike');
    expect(strikes.map((e) => e.splash)).toEqual([1, 1, 2]);
  });

  it('[검 에픽] 회전 베기: 주변 적 3체까지 함께 베고, 소환 때 최대 체력 30% 보호막', () => {
    const state = make(open(9));
    const unit = state._spawn(sword, 3, 4, 4);
    expect(unit.shield).toBeCloseTo(unit.maxHp * 0.3);
    const mites = state._spawnMonsters(['mite', 'mite', 'mite', 'mite'], 4, 5);
    mites[3].x = 8; // 멀리
    state._attack(unit, mites[0]);
    const hurt = mites.filter((m) => m.hp < m.maxHp);
    expect(hurt).toHaveLength(3);
    const hp = unit.hp;
    state._damageUnit(unit, 10, null);
    expect(unit.hp).toBe(hp);
  });

  it('[검 전설] 지휘관 오라: 2.5칸 안 아군 피해 -20%, 맞으면 검기 반격', () => {
    const state = make(open(9));
    const leader = state._spawn(sword, 4, 4, 4);
    leader.shield = 0;
    const ally = state._spawn(pickaxe, 1, 5, 4);
    const far = state._spawn(pickaxe, 1, 8, 8);
    state.tick();
    const [mite] = state._spawnMonsters(['mite'], 6, 4);
    state._damageUnit(ally, 10, null);
    state._damageUnit(far, 10, null);
    expect(ally.maxHp - ally.hp).toBeCloseTo(8);
    expect(far.maxHp - far.hp).toBeCloseTo(10);
    state.drainEvents();
    state._damageUnit(leader, 5, mite);
    expect(eventsOf(state, 'counterWave')).toHaveLength(1);
    expect(mite.hp).toBeLessThan(mite.maxHp);
  });
});

describe('보스 토벌전', () => {
  it('보스가 경기장 가운데에 바로 나오고, 호위 포탑 2기가 깨어 있다', () => {
    const state = new GameState({ raid: 'golem', seed: 4 });
    expect(state.isRaid).toBe(true);
    expect(state.grid.size).toBe(RAIDS.golem.arena + 8);
    expect(state.bosses).toHaveLength(1);
    const c = state.grid.arenaCenter;
    expect(state.bosses[0].distanceTo(c)).toBeLessThan(0.5);
    expect(state.turrets).toHaveLength(2);
    expect(state.turrets.every((t) => t.active)).toBe(true);
    expect(state.grid.remaining.shell).toBeGreaterThan(20);
    expect(state.shards).toBe(RAIDS.golem.startShards);
  });

  it('보스를 쓰러뜨리면 클리어: 부산물 1~2, 룬 추출석 1, 심연 룬 1 확정 (보스 처치 드롭은 따로 없음)', () => {
    const state = new GameState({ raid: 'golem', seed: 9 });
    const unit = state._spawn(sword, 4, 9, 9);
    state._damageMonster(state.bosses[0], 1e9, unit);
    expect(state.result).toBe('clear');
    expect(state.loot.golemCore).toBeGreaterThanOrEqual(1);
    expect(state.loot.golemCore).toBeLessThanOrEqual(2);
    expect(state.loot).toMatchObject({ runeExtractor: 1 });
    expect(state.runeLoot.map((r) => r.id)).toEqual(['runeAbyss']);
    expect(state.gearLoot.length).toBeGreaterThanOrEqual(1); // 6H: 보스 장비 1개 확정
  });

  it('보스를 잡을 때까지는 클리어되지 않는다', () => {
    const state = new GameState({ raid: 'guardian', seed: 2 });
    for (const b of state.grid.blocks) if (b) state._damageBlock(b.x, b.y, 1e9, breaker());
    expect(state.result).toBeNull();
    expect(state.bosses[0].def.id).toBe('guardian');
  });

  it('5스테이지를 처음 클리어하면 골렘, 10스테이지면 수호자 토벌전이 열린다', () => {
    expect(unlockedRaids({ best: 5 })).toEqual([]);
    expect(unlockedRaids({ best: 6 })).toEqual(['golem']);
    expect(unlockedRaids({ best: 11 })).toEqual(['golem', 'guardian']);
    expect(unlockedRaids(null)).toEqual([]);
  });

  it('토벌전 기록: 이기면 횟수 +1, 이상한 값은 버린다', () => {
    expect(afterRaid({}, 'golem', 'clear')).toEqual({ cleared: { golem: 1 } });
    expect(afterRaid({ cleared: { golem: 2 } }, 'golem', 'defeat')).toEqual({ cleared: { golem: 2 } });
    expect(cleanRaids({ cleared: { golem: -1, nope: 3, guardian: 1 } })).toEqual({ cleared: { guardian: 1 } });
  });

  it('경기장은 매번 같은 모양 규칙: 고리에 틈이 있어 바깥에서 가운데까지 걸어갈 수 있다', () => {
    const grid = generateRaid(RAIDS.golem, createRng(1));
    const { dist } = walkDistances(grid, 0, 0);
    expect(dist[grid.index(grid.arenaCenter.x, grid.arenaCenter.y)]).toBeGreaterThan(0);
  });
});

describe('피해 숫자 이벤트', () => {
  it('블록·몬스터를 때리면 실제 들어간 피해가 damage 이벤트로 쌓인다. 영웅 이상은 강조', () => {
    const state = make(['.....', '.....', '..r..', '.....', '.....']);
    const unit = state._spawn(pickaxe, 1, 2, 3);
    state._attack(unit, state.grid.blockAt(2, 2));
    const [e] = eventsOf(state, 'damage');
    expect(e).toMatchObject({ x: 2, y: 2, strong: false, heavy: false, element: 'physical' });
    expect(e.amount).toBeCloseTo(unit.stats.blockDamage * ROCK);
    const epic = state._spawn(pickaxe, 3, 2, 1);
    state._attack(epic, state.grid.blockAt(2, 2));
    expect(eventsOf(state, 'damage')[0].strong).toBe(true);
  });
});

describe('세이브 v4: 슬롯 3개와 파일 저장', () => {
  const memory = () => {
    const map = new Map();
    return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k), map };
  };

  it('슬롯에 저장·요약·불러오기·삭제', () => {
    const backend = memory();
    const save = new SaveStorage(backend);
    save.set('progress', { best: 12, current: 3 });
    save.set('forge', { items: [{ id: 1, recipe: 'charmQuarry', level: 0 }], equipped: {}, nextItemId: 2 });
    expect(save.saveSlot(2, 1700000000000)).toBe(true);
    expect(save.slotInfo(2)).toEqual({ slot: 2, savedAt: 1700000000000, best: 12, items: 1 });
    expect(save.slotInfo(1)).toBeNull();

    save.set('progress', { best: 1, current: 1 });
    expect(save.loadSlot(2).ok).toBe(true);
    expect(save.get('progress')).toEqual({ best: 12, current: 3 });
    expect(new SaveStorage(backend).get('progress')).toEqual({ best: 12, current: 3 }); // 자동 저장에도 반영

    expect(save.deleteSlot(2)).toBe(true);
    expect(save.slotInfo(2)).toBeNull();
    expect(save.loadSlot(2).ok).toBe(false);
    expect(save.saveSlot(4, 1)).toBe(false);
  });

  it('파일(.json) 내용은 예전 문자열 백업과 같은 형식이라 서로 불러올 수 있다', () => {
    const a = new SaveStorage(memory());
    a.set('settings', { muted: true, showDamageNumbers: false });
    const text = a.exportText();
    expect(JSON.parse(text)).toMatchObject({ game: 'tiny-breakers', version: SAVE_VERSION });
    const b = new SaveStorage(memory());
    expect(b.importText(text).ok).toBe(true);
    expect(showsDamageNumbers(b.get('settings'))).toBe(false);
    // v3 문자열 백업도 옮겨서 받는다 (피해 숫자 기본 켬)
    const v3 = JSON.stringify({ game: 'tiny-breakers', version: 3, data: { settings: { muted: false } } });
    expect(b.importText(v3).ok).toBe(true);
    expect(showsDamageNumbers(b.get('settings'))).toBe(true);
    expect(b.get('raids')).toEqual({ cleared: {} });
    expect(showsDamageNumbers(undefined)).toBe(true);
  });
});

describe('기존 규칙 유지', () => {
  it('집결 명령은 여전히 동작한다', () => {
    const state = make(['.....', '.rrr.', '.rcr.', '.rrr.', '.....'], { startUnits: [{ weapon: 'pickaxe', count: 2 }] });
    expect(state.applyCommand(rallyAt(2, 1))).toBe(true);
  });
});
