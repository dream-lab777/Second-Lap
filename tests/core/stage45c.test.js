import { describe, it, expect } from 'vitest';
import { GameState } from '../../src/core/GameState.js';
import { calcUnitStats } from '../../src/core/statCalculator.js';
import { mergeUnits, rallyAt } from '../../src/core/commands.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { RAIDS, RAID_PHASES } from '../../src/data/stages.js';
import { RARITIES, TICK_MS } from '../../src/data/balance.js';
import { gridFrom } from './helpers.js';

const { pickaxe, sword, mage, hammer } = WEAPONS;
const ticks = (state, sec) => {
  for (let i = 0; i < Math.round((sec * 1000) / TICK_MS); i++) state.tick();
};
const eventsOf = (state, type) => state.drainEvents().filter((e) => e.type === type);
/** 보스 피해를 그대로 주는 곡괭이 (보스 추가 피해 없음) */
const hitter = (state) => state._spawn(pickaxe, 1, 1, 1);
/** 보스 체력을 비율로 맞춘다 (페이즈를 건너뛰지 않도록 직접 넣는다) */
const setHp = (boss, ratio) => {
  boss.hp = boss.maxHp * ratio;
};

describe('4.5C 희귀도 개편과 3합체', () => {
  it('3합체 결과물이 재료 3명보다 화력(블록·몬스터 피해 / 공격 간격)과 체력 모두 크다 (모든 병종, 1→2, 2→3, 3→4)', () => {
    for (const weapon of Object.values(WEAPONS)) {
      for (let r = 1; r < RARITIES.length; r++) {
        const low = calcUnitStats({ weapon, rarity: r });
        const high = calcUnitStats({ weapon, rarity: r + 1 });
        const dps = (s) => s.monsterDamage / s.attackIntervalSec;
        expect(dps(high)).toBeGreaterThan(3 * dps(low) * 0.99);
        expect(high.maxHp).toBeGreaterThan(3 * low.maxHp);
      }
    }
  });

  it('일반 9명을 합치면 에픽 1명이 되고, 그 소인은 에픽 배율 스탯을 갖는다', () => {
    const state = new GameState({ grid: gridFrom(Array(9).fill('.........')), startUnits: [], startShards: 999 });
    for (let i = 0; i < 9; i++) state._spawn(sword, 1, 1 + (i % 7), 1 + Math.floor(i / 7));
    state.applyCommand(mergeUnits());
    expect(state.units).toHaveLength(1);
    const [epic] = state.units;
    expect(epic.rarity).toBe(3);
    expect(epic.maxHp).toBeCloseTo(sword.hp * RARITIES[2].hpMul);
  });
});

describe('4.5C 보스 토벌전 페이즈', () => {
  it('보스 체력 90% / 60% / 30%에서 한 번씩: 페이즈 파편과 동력 수정 2기', () => {
    const state = new GameState({ raid: 'golem', seed: 3 });
    const boss = state.bosses[0];
    const unit = hitter(state);
    state.drainEvents();
    const before = state.shards;
    state._damageMonster(boss, boss.maxHp * 0.08, unit);
    expect(state.raidPhase).toBe(0);
    expect(state.crystals).toHaveLength(0);

    state._damageMonster(boss, boss.maxHp * 0.04, unit); // 88%
    expect(state.raidPhase).toBe(1);
    expect(state.crystals).toHaveLength(RAID_PHASES.crystals);
    expect(state.shards).toBe(before + RAIDS.golem.phase.phaseShards);
    const events = state.drainEvents();
    expect(events.filter((e) => e.type === 'bossPhase')).toHaveLength(1);
    expect(events.filter((e) => e.type === 'crystalSpawned')).toHaveLength(2);

    // 같은 구간에서 더 때려도 다시 나오지 않는다
    state._damageMonster(boss, 1, unit);
    expect(state.raidPhase).toBe(1);
  });

  it('동력 수정은 보스에게서 정해진 거리의 빈칸에 솟고, 주변 8칸이 비어 있어 길을 막지 않는다', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const state = new GameState({ raid: 'guardian', seed });
      const boss = state.bosses[0];
      setHp(boss, RAID_PHASES.thresholds[0] + 0.01);
      state._damageMonster(boss, boss.maxHp * 0.02, hitter(state));
      const [near, far] = RAID_PHASES.crystalDistance;
      for (const c of state.crystals) {
        const d = Math.hypot(c.x - boss.x, c.y - boss.y);
        expect(d).toBeGreaterThanOrEqual(near);
        expect(d).toBeLessThanOrEqual(far);
        expect(state.grid.exposed.has(c.index)).toBe(true);
        expect(c.hp).toBeCloseTo(RAIDS.guardian.phase.crystalHp * state.stage.blockHpMul);
      }
      const [a, b] = state.crystals;
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(2);
    }
  });

  it('한 번에 여러 구간을 넘기면 페이즈가 하나씩 모두 일어난다', () => {
    const state = new GameState({ raid: 'golem', seed: 7 });
    const boss = state.bosses[0];
    state._damageMonster(boss, boss.maxHp * 0.6, hitter(state)); // 40%
    expect(state.raidPhase).toBe(2);
    expect(state.crystals).toHaveLength(4);
  });

  it('동력 수정이 하나라도 살아 있으면 보스가 받는 피해 -40%', () => {
    const state = new GameState({ raid: 'golem', seed: 3 });
    const boss = state.bosses[0];
    const unit = hitter(state);
    setHp(boss, 0.76);
    state._damageMonster(boss, boss.maxHp * 0.02, unit);
    expect(state.crystals).toHaveLength(2);
    const hp = boss.hp;
    state._damageMonster(boss, 100, unit);
    expect(hp - boss.hp).toBeCloseTo(100 * RAID_PHASES.shieldMul);

    const [first] = state.crystals;
    state._damageBlock(first.x, first.y, 1e9, unit);
    expect(state.crystals).toHaveLength(1);
    const hp2 = boss.hp;
    state._damageMonster(boss, 100, unit);
    expect(hp2 - boss.hp).toBeCloseTo(100 * RAID_PHASES.shieldMul); // 아직 하나 남음
  });

  it('수정 2기를 모두 부수면 3초 그로기: 공격·이동 멈춤, 받는 피해 +50%, 보너스 파편', () => {
    const state = new GameState({ raid: 'golem', seed: 5 });
    const boss = state.bosses[0];
    const unit = hitter(state);
    setHp(boss, 0.76);
    state._damageMonster(boss, boss.maxHp * 0.02, unit);
    const shards = state.shards;
    state.drainEvents();
    for (const c of [...state.crystals]) state._damageBlock(c.x, c.y, 1e9, unit);
    expect(state.crystals).toHaveLength(0);
    expect(boss.groggyLeft).toBe(RAID_PHASES.groggySec);
    expect(state.shards).toBe(shards + RAIDS.golem.phase.groggyShards);
    const [groggy] = eventsOf(state, 'bossGroggy');
    expect(groggy).toMatchObject({ sec: 3, shards: RAIDS.golem.phase.groggyShards });

    const hp = boss.hp;
    state._damageMonster(boss, 100, unit);
    expect(hp - boss.hp).toBeCloseTo(100 * RAID_PHASES.groggyDamageMul);

    // 바로 옆 소인을 때리지 않고 제자리에 서 있다 (호위 포탑은 꺼 둔다)
    state.turrets = [];
    const prey = state._spawn(sword, 1, boss.x + 0.5, boss.y);
    const at = { x: boss.x, y: boss.y };
    const preyHp = prey.hp;
    ticks(state, 2.9);
    expect(prey.hp).toBe(preyHp);
    expect({ x: boss.x, y: boss.y }).toEqual(at);
    ticks(state, 0.2);
    expect(boss.groggyLeft).toBe(0);
    expect(eventsOf(state, 'bossRecovered')).toHaveLength(1);
  });

  it('공격이 닿는 곳에 동력 수정이 있으면 보스보다 먼저 친다 (검/방패도)', () => {
    const state = new GameState({ raid: 'golem', seed: 3 });
    const boss = state.bosses[0];
    setHp(boss, 0.76);
    state._damageMonster(boss, boss.maxHp * 0.02, hitter(state));
    const [crystal] = state.crystals;
    const unit = state._spawn(sword, 1, crystal.x + 1, crystal.y);
    unit.cooldown = 0;
    state.tick();
    expect(unit.target).toBe(crystal);
    expect(unit.foe).toBeNull();
    expect(crystal.hp).toBeLessThan(crystal.maxHp);
  });

  it('집결 핑을 동력 수정에 올리면 멀리 있는 마법사도 수정을 노리고, 수정이 부서지면 집결이 끝난다', () => {
    const state = new GameState({ raid: 'golem', seed: 3 });
    const boss = state.bosses[0];
    setHp(boss, 0.76);
    state._damageMonster(boss, boss.maxHp * 0.02, hitter(state));
    const [crystal] = state.crystals;
    const caster = state._spawn(mage, 1, boss.x + 1, boss.y); // 보스가 사거리 안에 있다
    state.applyCommand(rallyAt(crystal.x, crystal.y));
    state.tick();
    expect(caster.foe).toBeNull();
    expect(caster.target).toBe(crystal);
    state._damageBlock(crystal.x, crystal.y, 1e9, caster);
    expect(caster.rallyTarget).toBeNull();
  });

  it('일반 스테이지 보스에는 페이즈·수정이 없다', () => {
    const state = new GameState({ stageNumber: 5, seed: 1 });
    const [boss] = state._spawnMonsters(['golem'], 3, 3);
    state._damageMonster(boss, boss.maxHp * 0.6, state._spawn(hammer, 1, 2, 3));
    expect(state.raidPhase).toBe(0);
    expect(state.crystals).toHaveLength(0);
  });
});
