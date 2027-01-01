import { describe, it, expect } from 'vitest';
import { calcUnitStats, calcGlobalStats, mergeMods } from '../../src/core/statCalculator.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { MASTERY } from '../../src/data/mastery.js';
import { RARITIES, STAT_LIMITS } from '../../src/data/balance.js';
import { ELEMENTS } from '../../src/data/elements.js';

const { pickaxe, sword, mage, hammer } = WEAPONS;
const times = (id, n) => Array(n).fill(id);
// 6B: 무기를 끼지 않은 소인은 물리 속성 → 피해(블록·몬스터) ×1.08
const P = ELEMENTS.physical.damageMul;

describe('스탯 합산', () => {
  it('보정이 없으면 무기 기본값 그대로다', () => {
    for (const weapon of Object.values(WEAPONS)) {
      expect(calcUnitStats({ weapon })).toMatchObject({
        maxHp: weapon.hp, attackIntervalSec: weapon.attackIntervalSec, range: weapon.range, element: 'physical',
      });
      expect(calcUnitStats({ weapon }).blockDamage).toBeCloseTo(weapon.blockDamage * P);
      expect(calcUnitStats({ weapon }).monsterDamage).toBeCloseTo(weapon.monsterDamage * P);
    }
  });

  it.each([[1, 1], [2, 1], [3, 2], [4, 2]])('희귀도 %i단계: 체력·피해·공격 속도 배율이 따로 붙고 이펙트 %i등급', (rarity, vfxTier) => {
    const { hpMul, damageMul, atkSpeedMul } = RARITIES[rarity - 1];
    // 검/방패는 특수 능력이 공격 간격을 바꾸지 않는다
    const stats = calcUnitStats({ weapon: sword, rarity });
    expect(stats.maxHp).toBeCloseTo(sword.hp * hpMul);
    expect(stats.blockDamage).toBeCloseTo(sword.blockDamage * damageMul * P);
    expect(stats.monsterDamage).toBeCloseTo(sword.monsterDamage * damageMul * P);
    expect(stats.attackIntervalSec).toBeCloseTo(sword.attackIntervalSec / atkSpeedMul);
    expect(stats.vfxTier).toBe(vfxTier);
  });

  it('무기 + 유물 + 장비를 더한 뒤 숙련도와 희귀도 배율을 곱한다 (에픽 곡괭이는 [고속 연타] 블록 피해 ×1.5)', () => {
    const equipment = { hand: { weapon: 'pickaxe', mods: { blockDamageAdd: 1 } }, armor: null };
    const stats = calcUnitStats({ weapon: pickaxe, masteryLevel: 1, relics: ['diamondEdge'], equipment, rarity: 2 });
    expect(stats.blockDamage).toBeCloseTo((pickaxe.blockDamage + 2 + 1) * 1.04 * RARITIES[1].damageMul * P);
    const epic = calcUnitStats({ weapon: pickaxe, masteryLevel: 1, relics: ['diamondEdge'], equipment, rarity: 3 });
    expect(epic.blockDamage).toBeCloseTo((pickaxe.blockDamage + 2 + 1) * 1.04 * RARITIES[2].damageMul * 1.5 * P);
    expect(stats.attackIntervalSec).toBeCloseTo((pickaxe.attackIntervalSec * 0.98) / RARITIES[1].atkSpeedMul);
  });

  it('3합체가 손해가 아니다: 한 단계 위 1명의 화력(피해×공격 속도)과 체력이 하위 3명 합계 이상', () => {
    for (let r = 1; r < RARITIES.length; r++) {
      const [low, high] = [RARITIES[r - 1], RARITIES[r]];
      expect(high.damageMul * high.atkSpeedMul).toBeGreaterThanOrEqual(3 * low.damageMul * low.atkSpeedMul);
      expect(high.hpMul).toBeGreaterThanOrEqual(3 * low.hpMul);
    }
  });

  it('장비의 이펙트 등급과 속성은 해당 무기에만 적용되고, 등급은 높은 쪽을 쓴다', () => {
    const equipment = {
      sword: { weapon: 'sword', mods: { vfxTier: 3, vfxElement: 'fire' } },
      charm: { mods: { vfxTier: 2 } },
    };
    expect(calcUnitStats({ weapon: sword, equipment, rarity: 4 })).toMatchObject({ vfxTier: 3, vfxElement: 'fire' });
    expect(calcUnitStats({ weapon: mage, equipment })).toMatchObject({ vfxTier: 2, vfxElement: 'physical' }); // 6B: 속성 없으면 물리 색
    expect(calcUnitStats({ weapon: mage, equipment: { a: { mods: { vfxTier: 9 } } } }).vfxTier).toBe(4);
  });

  it('Mul은 곱하고, Add는 더하고, 나머지는 나중 것을 쓴다', () => {
    expect(mergeMods([{ aMul: 2, bAdd: 1, c: 'x' }, { aMul: 3, bAdd: 4, c: 'y' }])).toEqual({ aMul: 6, bAdd: 5, c: 'y' });
  });
});

describe('유물 중첩', () => {
  it('무기 전용 유물은 다른 무기에 적용되지 않는다', () => {
    const relics = ['steelShield', 'arcaneAmplifier', 'overloadHammer'];
    expect(calcUnitStats({ weapon: pickaxe, relics })).toEqual(calcUnitStats({ weapon: pickaxe }));
  });

  it('같은 유물을 겹치면 효과가 쌓인다', () => {
    expect(calcUnitStats({ weapon: pickaxe, relics: times('diamondEdge', 3) }).blockDamage).toBeCloseTo((pickaxe.blockDamage + 6) * P);
    expect(calcUnitStats({ weapon: sword, relics: times('steelShield', 3) }).maxHp).toBeCloseTo(sword.hp * 2.5);
    expect(calcUnitStats({ weapon: mage, relics: times('arcaneAmplifier', 2) }).monsterDamage).toBeCloseTo(mage.monsterDamage * 1.7 * P);
    expect(calcUnitStats({ weapon: hammer, relics: times('overloadHammer', 2) }).attackIntervalSec)
      .toBeCloseTo(hammer.attackIntervalSec * 0.8 ** 2);
    expect(calcGlobalStats({ relics: times('lootCall', 3) }).spawnOnKillChance).toBeCloseTo(1.5);
  });

  it('공격 간격은 0.15초, 연쇄 확률은 80% 아래로 묶인다', () => {
    expect(calcUnitStats({ weapon: hammer, relics: times('overloadHammer', 30) }).attackIntervalSec).toBe(STAT_LIMITS.minAttackIntervalSec);
    expect(calcUnitStats({ weapon: pickaxe, relics: times('chainCrush', 9) }).chain).toEqual({ chance: 0.8, damage: 27 });
  });

  it('황금 혈통을 많이 모으면 일반 확률이 하한에 닿는다', () => {
    expect(calcGlobalStats({ relics: times('goldenBlood', 40) }).rarityChances[0]).toBeCloseTo(STAT_LIMITS.minCommonChance);
  });

  it('황금 혈통은 일반에서 빼서 에픽 +1.5%p, 전설 +0.25%p를 올린다. 합은 항상 1이다', () => {
    expect(calcGlobalStats({}).rarityChances).toEqual(RARITIES.map((r) => r.chance));
    const [common, fine, rare, legend] = calcGlobalStats({ relics: times('goldenBlood', 2) }).rarityChances;
    expect([common, fine, rare, legend].map((n) => +n.toFixed(4))).toEqual([0.685, 0.26, 0.05, 0.005]);
    for (const n of [0, 1, 10, 50]) {
      const chances = calcGlobalStats({ relics: times('goldenBlood', n) }).rarityChances;
      expect(chances.reduce((a, b) => a + b)).toBeCloseTo(1);
      expect(Math.min(...chances)).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('영구 숙련도 보상', () => {
  it('레벨마다 피해 +4%, 공격 간격 2% 단축(곱연산)', () => {
    const stats = calcUnitStats({ weapon: sword, masteryLevel: 1 });
    expect(stats.monsterDamage).toBeCloseTo(sword.monsterDamage * 1.04 * P);
    expect(calcUnitStats({ weapon: sword, masteryLevel: 4 }).attackIntervalSec).toBeCloseTo(sword.attackIntervalSec * 0.98 ** 4);
  });

  it('마일스톤 특성은 Lv.2, 5, 8에서 열린다', () => {
    const at = (weapon, masteryLevel) => calcUnitStats({ weapon, masteryLevel });
    expect(at(pickaxe, 2).attackIntervalSec).toBeCloseTo(0.5 * 0.98 ** 2 * 0.9);
    expect([4, 5].map((l) => at(pickaxe, l).bonusShardChance)).toEqual([0, 0.2]);
    expect([7, 8].map((l) => at(pickaxe, l).breakChainChance)).toEqual([0, 0.15]);
    expect(at(hammer, 2).blockDamage).toBeCloseTo((hammer.blockDamage + 2) * 1.08 * P);
    expect([4, 5].map((l) => at(hammer, l).slow)).toEqual([null, { mul: 0.6, sec: 0.8 }]);
    expect(at(hammer, 8).blockDamage).toBeCloseTo((hammer.blockDamage + 2) * 1.32 * 1.2 * P);
    expect([1, 2, 8].map((l) => +at(mage, l).range.toFixed(2))).toEqual([3.5, 4.3, 5]);
    expect([4, 5, 8].map((l) => at(mage, l).blast?.ratio)).toEqual([undefined, 0.4, 0.6]);
    expect([1, 2, 8].map((l) => +at(sword, l).damageTakenMul.toFixed(4))).toEqual([1, 0.85, 0.7225]);
    expect(at(sword, 5)).toMatchObject({ healOnKill: 15 });
    expect(at(sword, 5).monsterDamage).toBeCloseTo((sword.monsterDamage + 4) * 1.2 * P);
  });

  it('누적 기준은 10단계이고 무기마다 최고 기준만 다르다', () => {
    expect(MASTERY.pickaxe.needs).toEqual([125, 333, 708, 1333, 2333, 3750, 5833, 8750, 12500, 17500]);
    expect(Object.fromEntries(Object.entries(MASTERY).map(([id, m]) => [id, m.needs.at(-1)])))
      .toEqual({ pickaxe: 17500, hammer: 12300, mage: 7400, sword: 113000 });
    for (const { needs } of Object.values(MASTERY)) {
      expect(needs).toHaveLength(10);
      needs.forEach((n, i) => i > 0 && expect(n).toBeGreaterThan(needs[i - 1]));
    }
  });
});
