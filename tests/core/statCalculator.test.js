import { describe, it, expect } from 'vitest';
import { calcUnitStats, calcGlobalStats, mergeMods } from '../../src/core/statCalculator.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { ELITE } from '../../src/data/balance.js';

const { pickaxe, sword, mage, hammer } = WEAPONS;

describe('스탯 합산', () => {
  it('보정이 없으면 무기 기본값 그대로다', () => {
    for (const weapon of Object.values(WEAPONS)) {
      expect(calcUnitStats({ weapon })).toMatchObject({
        maxHp: weapon.hp, blockDamage: weapon.blockDamage, monsterDamage: weapon.monsterDamage,
        attackIntervalSec: weapon.attackIntervalSec, range: weapon.range,
      });
    }
  });

  it('정예는 체력과 두 피해가 배율만큼 커지고 공격 속도는 같다', () => {
    const stats = calcUnitStats({ weapon: sword, isElite: true });
    expect(stats.maxHp).toBeCloseTo(sword.hp * ELITE.hpMul);
    expect(stats.blockDamage).toBeCloseTo(sword.blockDamage * ELITE.damageMul);
    expect(stats.monsterDamage).toBeCloseTo(sword.monsterDamage * ELITE.damageMul);
    expect(stats.attackIntervalSec).toBe(sword.attackIntervalSec);
  });

  it('숙련도 단계가 순서대로 누적된다', () => {
    expect(calcUnitStats({ weapon: mage, masteryLevel: 1 })).toMatchObject({ range: mage.range + 1, blast: null });
    expect(calcUnitStats({ weapon: mage, masteryLevel: 2 })).toMatchObject({
      range: mage.range + 1, blast: { radius: 1, ratio: 0.5 },
    });
  });

  it('무기 + 숙련도 + 유물 + 장비를 더한 뒤 정예 배율을 곱한다', () => {
    const equipment = { hand: { weapon: 'pickaxe', mods: { blockDamageAdd: 1 } }, armor: null };
    const stats = calcUnitStats({ weapon: pickaxe, masteryLevel: 1, relics: ['diamondEdge'], equipment, isElite: true });
    expect(stats.blockDamage).toBeCloseTo((pickaxe.blockDamage + 2 + 1) * ELITE.damageMul);
    expect(stats.attackIntervalSec).toBeCloseTo(pickaxe.attackIntervalSec * 0.8);
  });

  it('무기 전용 유물은 다른 무기에 적용되지 않는다', () => {
    const relics = ['steelShield', 'arcaneAmplifier', 'overloadHammer'];
    expect(calcUnitStats({ weapon: pickaxe, relics })).toEqual(calcUnitStats({ weapon: pickaxe }));
    expect(calcUnitStats({ weapon: sword, relics }).maxHp).toBeCloseTo(sword.hp * 1.5);
    expect(calcUnitStats({ weapon: mage, relics }).monsterDamage).toBeCloseTo(mage.monsterDamage * 1.35);
    expect(calcUnitStats({ weapon: hammer, relics }).attackIntervalSec).toBeCloseTo(hammer.attackIntervalSec * 0.75);
  });

  it('황금 혈통은 정예 확률을 10%p 올린다', () => {
    expect(calcGlobalStats({}).eliteChance).toBeCloseTo(ELITE.chance);
    expect(calcGlobalStats({ relics: ['goldenBlood'] }).eliteChance).toBeCloseTo(ELITE.chance + 0.1);
  });

  it('이펙트 등급은 기본 1, 정예이거나 숙련도 2단계면 2다', () => {
    expect(calcUnitStats({ weapon: hammer })).toMatchObject({ vfxTier: 1, vfxElement: 'neutral' });
    expect(calcUnitStats({ weapon: hammer, masteryLevel: 1 }).vfxTier).toBe(1);
    expect(calcUnitStats({ weapon: hammer, masteryLevel: 2 }).vfxTier).toBe(2);
    expect(calcUnitStats({ weapon: hammer, isElite: true }).vfxTier).toBe(2);
    expect(calcUnitStats({ weapon: hammer, masteryLevel: 2, isElite: true }).vfxTier).toBe(2);
  });

  it('장비의 이펙트 등급과 속성은 해당 무기에만 적용되고, 등급은 더하지 않고 높은 쪽을 쓴다', () => {
    const equipment = {
      sword: { weapon: 'sword', mods: { vfxTier: 3, vfxElement: 'fire' } },
      charm: { mods: { vfxTier: 2 } },
    };
    expect(calcUnitStats({ weapon: sword, equipment, isElite: true })).toMatchObject({ vfxTier: 3, vfxElement: 'fire' });
    expect(calcUnitStats({ weapon: mage, equipment })).toMatchObject({ vfxTier: 2, vfxElement: 'neutral' });
    expect(calcUnitStats({ weapon: mage, equipment: { a: { mods: { vfxTier: 9 } } } }).vfxTier).toBe(4);
  });

  it('Mul은 곱하고 나머지 숫자는 더한다', () => {
    expect(mergeMods([{ aMul: 2, b: 1 }, { aMul: 3, b: 4 }])).toEqual({ aMul: 6, b: 5 });
  });
});
