import { describe, it, expect } from 'vitest';
import { GameState } from '../../src/core/GameState.js';
import { generateStage } from '../../src/core/stageGenerator.js';
import { createRng } from '../../src/core/rng.js';
import { summon, rallyAt, chooseRelic } from '../../src/core/commands.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { MONSTERS } from '../../src/data/monsters.js';
import { MASTERY } from '../../src/data/mastery.js';
import { RELICS } from '../../src/data/relics.js';
import { BLOCK_TYPES, ELITE } from '../../src/data/balance.js';
import { STAGES } from '../../src/data/stages.js';
import { gridFrom, tickUntil } from './helpers.js';

const only = (weapon, count = 1) => [{ weapon, count }];
const EMPTY = Array(9).fill('.........');
const withBlock = (ch) => EMPTY.map((row, y) => (y === 4 ? `....${ch}....` : row));
const make = (rows, options = {}) => new GameState({ grid: gridFrom(rows), eliteChance: 0, ...options });
/** 둥지를 바로 부숴 몬스터를 꺼낸다 */
function openNest(state, x = 4, y = 4) {
  const attacker = { x, y, weapon: WEAPONS.pickaxe, stats: { bonusShardChance: 0 } };
  state._damageBlock(x, y, 9999, attacker);
}

describe('매장물 배치', () => {
  it('유물 3, 둥지 3, 정예 둥지 2가 3칸 이상 떨어져 묻히고 시작할 때 노출되지 않는다', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const grid = generateStage(STAGES.lump, createRng(seed));
      const buried = grid.blocks.filter((b) => b && BLOCK_TYPES[b.type].buried);
      expect(grid.remaining).toMatchObject({ relic: 3, nest: 3, eliteNest: 2 });
      for (const a of buried) {
        expect(grid.isExposed(a.x, a.y)).toBe(false);
        for (const b of buried) {
          if (a !== b) expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it('힌트는 자신이나 상하좌우 블록이 노출됐을 때만 보인다', () => {
    const deep = gridFrom(['.......', '.rrrrr.', '.rrrrr.', '.rrRrr.', '.rrrrr.', '.rrrrr.', '.......']);
    expect(deep.isHinted(3, 3)).toBe(false);
    deep.damage(3, 1, 9999);
    expect(deep.isHinted(3, 3)).toBe(true);
  });

  it.each(['relic', 'nest', 'eliteNest'])('노출되지 않은 %s는 아무리 맞아도 체력 1이 남는다', (type) => {
    const ch = { relic: 'R', nest: 'n', eliteNest: 'N' }[type];
    const grid = gridFrom(['.....', '.rrr.', `.r${ch}r.`, '.rrr.', '.....']);
    expect(grid.damage(2, 2, 9999)).toMatchObject({ destroyed: false, block: { type, hp: 1 } });
    grid.damage(2, 1, 9999);
    expect(grid.damage(2, 2, 1).destroyed).toBe(true);
  });

  it('망치의 3×3 피해도 묻힌 둥지를 부수지 못한다', () => {
    const state = make(['.......', '.sssss.', '.ssnss.', '.sssss.', '.......', '.......', '.......'], { startUnits: only('hammer') });
    const nest = state.grid.blockAt(3, 2);
    nest.hp = 2;
    state.applyCommand(rallyAt(3, 1));
    tickUntil(state, () => nest.hp === 1);
    expect(state.grid.isExposed(3, 2)).toBe(false);
    expect(state.monsters).toHaveLength(0);
  });
});

describe('둥지와 몬스터', () => {
  it('일반 둥지에서 진드기 3마리, 정예 둥지에서 딱정벌레 1마리가 나온다', () => {
    for (const [ch, id, count] of [['n', 'mite', 3], ['N', 'beetle', 1]]) {
      const state = make(withBlock(ch));
      openNest(state);
      expect(state.monsters.map((m) => m.def.id)).toEqual(Array(count).fill(id));
    }
  });

  it('몬스터는 소인을 쫓아가 쓰러뜨린다', () => {
    const state = make(withBlock('N'), { startUnits: only('pickaxe', 1), startShards: 50 });
    openNest(state);
    tickUntil(state, () => state.units.length === 0);
    expect(state.drainEvents().some((e) => e.type === 'unitDied')).toBe(true);
  });

  it('검/방패는 멀리 있는 몬스터를 쫓아가 처치하고 파편을 얻는다', () => {
    const state = make(withBlock('n'), { startUnits: only('sword', 3) });
    openNest(state);
    const before = state.shards;
    tickUntil(state, () => state.monsters.length === 0);
    expect(state.monstersKilled).toBe(3);
    expect(state.shards).toBeGreaterThanOrEqual(before + MONSTERS.mite.shards * 3);
  });
});

describe('마법사', () => {
  const ROW = ['.........', '.........', '.........', '.........', '.sssssss.', '.sssssss.', '.sssssss.', '.........', '.........'];

  it('붙지 않고 사거리 안에서 멈춰 투사체로 블록을 캔다', () => {
    const state = make(ROW, { startUnits: only('mage') });
    tickUntil(state, () => state.projectiles.length > 0);
    const [unit] = state.units;
    const gap = unit.distanceTo(unit.target);
    expect(gap).toBeLessThanOrEqual(WEAPONS.mage.range);
    expect(gap).toBeGreaterThan(1.5);
    const block = unit.target;
    expect(block.hp).toBe(block.maxHp); // 아직 날아가는 중
    tickUntil(state, () => block.hp < block.maxHp);
    expect(block.maxHp - block.hp).toBe(WEAPONS.mage.blockDamage);
  });

  it('사거리 안에 몬스터가 있으면 블록보다 먼저 노리고, 밖에 있으면 블록을 캔다', () => {
    const state = make(withBlock('N'), { startUnits: only('mage') });
    openNest(state);
    state.grid.setBlock(0, 0, 'shell');
    state.grid.refreshOpen();
    const [unit] = state.units;
    const [beetle] = state.monsters;
    beetle.def = { ...beetle.def, speed: 0 };

    unit.x = 1; unit.y = 1; unit.cell = { x: 1, y: 1 }; // 딱정벌레(4,4)까지 4.2칸
    state.tick();
    expect(unit.foe).toBeNull();
    expect(unit.target).toMatchObject({ x: 0, y: 0 });

    unit.x = 2; unit.y = 2; unit.cell = { x: 2, y: 2 }; // 2.8칸
    state.tick();
    expect(unit.foe).toBe(beetle);
    expect(unit.target).toBeNull();
  });

  it('숙련도 2단계 폭발은 주변 블록에 50% 피해를 준다', () => {
    const state = make(ROW, { startUnits: only('mage') });
    state.mastery.progress.mage = { count: 35, level: 2 };
    state._refreshStats();
    let landed;
    tickUntil(state, () => (landed = state.drainEvents().find((e) => e.type === 'projectileLanded')));
    expect(landed.blast).toBe(true);
    const full = BLOCK_TYPES.shell.hp;
    expect(state.grid.blockAt(landed.x, landed.y).hp).toBe(full - WEAPONS.mage.blockDamage);
    expect(state.grid.blockAt(landed.x, landed.y + 1).hp).toBe(full - WEAPONS.mage.blockDamage * 0.5);
  });
});

describe('정예 소인', () => {
  it('확률 1이면 모두 정예이고 체력이 배율만큼 크다', () => {
    const state = make(EMPTY, { startUnits: only('sword', 4), eliteChance: 1 });
    for (const u of state.units) {
      expect(u.isElite).toBe(true);
      expect(u.hp).toBe(WEAPONS.sword.hp * ELITE.hpMul);
    }
  });

  it('기본 확률은 약 8%다', () => {
    let elites = 0;
    for (let seed = 1; seed <= 40; seed++) {
      elites += make(EMPTY, { seed, startUnits: only('pickaxe', 100), eliteChance: null }).units.filter((u) => u.isElite).length;
    }
    expect(elites / 4000).toBeGreaterThan(0.06);
    expect(elites / 4000).toBeLessThan(0.1);
  });
});

describe('숙련도 해금', () => {
  it.each(Object.keys(MASTERY))('%s: 임계치 직전에는 잠겨 있고 도달하면 열린다', (id) => {
    const state = make(EMPTY, { startUnits: only(id) });
    const { metric, tiers } = MASTERY[id];
    let count = 0;
    tiers.forEach((tier, i) => {
      for (; count < tier.need - 1; count++) state._train(id, metric);
      expect(state.mastery.level(id)).toBe(i);
      state._train(id, metric);
      count++;
      expect(state.mastery.level(id)).toBe(i + 1);
      expect(state.drainEvents().at(-1)).toMatchObject({ type: 'masteryUnlocked', weaponId: id, text: tier.text });
    });
  });

  it('이미 나와 있는 소인에게도 바로 적용된다', () => {
    const state = make(EMPTY, { startUnits: only('pickaxe') });
    for (let i = 0; i < 20; i++) state._train('pickaxe', 'blocks');
    expect(state.units[0].stats.attackIntervalSec).toBeCloseTo(0.4);
  });
});

describe('유물', () => {
  it('유물 블록을 부수면 멈추고 서로 다른 3개를 제시하며, 고르면 이어진다', () => {
    const state = make(withBlock('R'));
    openNest(state);
    state.tick();
    expect(new Set(state.relicOffer).size).toBe(3);
    const frozen = state.elapsedMs;
    state.update(1000);
    expect(state.elapsedMs).toBe(frozen);
    expect(state.applyCommand(summon('pickaxe'))).toBe(false);

    const [pick] = state.relicOffer;
    const other = Object.keys(RELICS).find((id) => !state.relicOffer.includes(id));
    expect(state.applyCommand(chooseRelic(other))).toBe(false);
    expect(state.applyCommand(chooseRelic(pick))).toBe(true);
    expect(state.relics).toEqual([pick]);
    state.update(1000);
    expect(state.elapsedMs).toBeGreaterThan(frozen);
  });

  it('이미 가진 유물은 다시 나오지 않는다', () => {
    const state = make(EMPTY);
    for (let i = 0; i < 2; i++) {
      state._offersWaiting = 1;
      state.tick();
      expect(state.relicOffer.some((id) => state.relics.includes(id))).toBe(false);
      state.applyCommand(chooseRelic(state.relicOffer[0]));
    }
  });

  const own = (state, id) => {
    state.relicOffer = [id];
    state.applyCommand(chooseRelic(id));
  };

  it('강철 방패는 나와 있는 검/방패의 체력도 늘린다', () => {
    const state = make(EMPTY, { startUnits: only('sword') });
    own(state, 'steelShield');
    expect(state.units[0]).toMatchObject({ hp: 120, maxHp: 120 });
  });

  it('파편 사냥꾼은 최소 1개를 더 준다', () => {
    const state = make(withBlock('s'));
    own(state, 'shardHunter');
    const before = state.shards;
    openNest(state);
    expect(state.shards - before).toBe(BLOCK_TYPES.shell.shards + 1);
  });

  it('전리품 소집은 처치할 때마다 곡괭이 소인을 부른다', () => {
    const state = make(withBlock('N'), { startUnits: only('sword') });
    own(state, 'lootCall');
    openNest(state);
    state._damageMonster(state.monsters[0], 9999, state.units[0]);
    expect(state.units.filter((u) => u.weapon.id === 'pickaxe')).toHaveLength(1);
  });
});

describe('패배 조건', () => {
  it('소인이 없고 파편이 10보다 적으면 패배', () => {
    const state = make(withBlock('s'), { startUnits: [], startShards: 9 });
    state.tick();
    expect(state.result).toBe('defeat');
    expect(state.drainEvents().at(-1).type).toBe('defeated');
  });

  it('소인이 없어도 파편이 10이면 계속할 수 있다', () => {
    const state = make(withBlock('s'), { startUnits: [], startShards: 10 });
    state.tick();
    expect(state.result).toBeNull();
    expect(state.applyCommand(summon('pickaxe'))).toBe(true);
  });

  it('파편이 없어도 소인이 살아 있으면 패배가 아니다', () => {
    const state = make(withBlock('s'), { startUnits: only('pickaxe') });
    state.tick();
    expect(state.result).toBeNull();
  });
});

describe('타격 연출 정보', () => {
  const eventsUntil = (state, type) => {
    const events = [];
    tickUntil(state, () => events.push(...state.drainEvents()) && events.some((e) => e.type === type));
    return events.find((e) => e.type === type);
  };

  it('타격 이벤트에 이펙트 등급과 속성이 실린다', () => {
    const normal = make(withBlock('s'), { startUnits: only('pickaxe') });
    expect(eventsUntil(normal, 'strike')).toMatchObject({ weaponId: 'pickaxe', vfxTier: 1, vfxElement: 'neutral', onMonster: false });
    const elite = make(withBlock('r'), { startUnits: only('hammer'), eliteChance: 1 });
    expect(eventsUntil(elite, 'strike')).toMatchObject({ weaponId: 'hammer', vfxTier: 2, splash: 1 });
  });

  it('마법탄은 장비의 이펙트를 착탄까지 들고 간다', () => {
    const equipment = { mage: { weapon: 'mage', mods: { vfxTier: 4, vfxElement: 'ice' } } };
    const state = make(withBlock('r'), { startUnits: only('mage'), equipment });
    expect(eventsUntil(state, 'projectileLanded')).toMatchObject({ weaponId: 'mage', vfxTier: 4, vfxElement: 'ice' });
  });

  it('연쇄 파쇄가 터지면 두 블록을 잇는 이벤트가 나온다', () => {
    const rows = EMPTY.map((row, y) => (y === 4 ? '...rrr...' : row));
    const state = make(rows, { startUnits: only('pickaxe', 5) });
    const id = Object.keys(RELICS).find((key) => RELICS[key].mods.chain);
    state.relicOffer = [id];
    state.applyCommand(chooseRelic(id));
    const e = eventsUntil(state, 'chained');
    expect(Math.abs(e.x - e.fromX) + Math.abs(e.y - e.fromY)).toBe(1);
  });
});
