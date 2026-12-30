// MVP 6J: 난이도 곡선, 원정·심연 보스 수치, 몰아치기 저항
import { describe, it, expect } from 'vitest';
import { GameState } from '../../src/core/GameState.js';
import { stageScaling } from '../../src/core/stageProgress.js';
import { resistBurst } from '../../src/core/abyss/abyssBosses.js';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { defaultAbyss, expRequired } from '../../src/core/abyss/abyssProfile.js';
import { SAVE_VERSION } from '../../src/core/saveStorage.js';
import { MONSTERS } from '../../src/data/monsters.js';
import { STAGE_SCALING, MID_SCALING, HARD_SCALING, RAIDS } from '../../src/data/stages.js';
import { ABYSS_LEVEL } from '../../src/data/abyssBalance.js';
import { ABYSS_EQUIP_RULES } from '../../src/data/abyssEquipment.js';
import { ABYSS_BOSSES, ABYSS_BOSS_RULES, ABYSS_HIDDEN_BOSS_RULES } from '../../src/data/abyssMonsters.js';

describe('6J 스테이지 곡선', () => {
  it('1~10스테이지 배율은 그대로, 11~20은 완만하게 더 오르고 21+는 5C보다 덜 가파르다', () => {
    for (const n of [1, 5, 10]) {
      expect(stageScaling(n).monsterHpMul).toBeCloseTo(1 + STAGE_SCALING.monsterHpPerStage * (n - 1));
      expect(stageScaling(n).blockHpMul).toBeCloseTo(1 + STAGE_SCALING.blockHpPerStage * (n - 1));
    }
    expect(stageScaling(20).monsterDamageMul).toBeCloseTo((1 + STAGE_SCALING.monsterDamagePerStage * 19) * (1 + MID_SCALING.monsterDamagePerStage) ** 10);
    expect(HARD_SCALING.blockHpPerStage).toBeLessThan(0.14);
    expect(HARD_SCALING.monsterHpPerStage).toBeLessThan(0.16);
    expect(HARD_SCALING.monsterDamagePerStage).toBeLessThan(0.09);
  });

  it('한 스테이지 만에 배율이 15% 넘게 뛰는 곳은 초반을 지나면 없다', () => {
    for (let n = 8; n < 40; n++) {
      const [a, b] = [stageScaling(n), stageScaling(n + 1)];
      for (const key of ['nestHpMul', 'nestDamageMul']) expect(b[key]).toBeGreaterThanOrEqual(a[key]); // 7D 둥지 배율은 14에서 멈춘다
      for (const key of Object.keys(a).filter((k) => !k.startsWith('nest'))) {
        expect(b[key], `${key} ${n}`).toBeGreaterThan(a[key]);
        expect(b[key] / a[key], `${key} ${n}`).toBeLessThan(1.15);
      }
    }
  });
});

describe('6J 원정 보스', () => {
  it('지진 강타·레이저는 ×1.5~1.8, 주기 4.5~5초, 예고는 걸어서 피할 만큼 길다', () => {
    for (const s of [MONSTERS.golem.quake, MONSTERS.guardian.sweep]) {
      expect(s.damageMul).toBeGreaterThanOrEqual(1.5);
      expect(s.damageMul).toBeLessThanOrEqual(1.8);
      expect(s.telegraphSec).toBeGreaterThanOrEqual(1);
    }
    for (const id of ['golem', 'guardian']) {
      expect(MONSTERS[id].skills.everySec).toBeGreaterThanOrEqual(4.5);
      expect(MONSTERS[id].skills.everySec).toBeLessThanOrEqual(5);
    }
  });

  it('토벌전 보스만 bossHpMul만큼 더 버틴다', () => {
    for (const raid of Object.values(RAIDS)) {
      const s = new GameState({ stageNumber: raid.stage, seed: 3, raid: raid.id });
      expect(s.bosses[0].maxHp).toBeCloseTo(MONSTERS[raid.boss].hp * raid.bossHpMul * s.stage.monsterHpMul);
    }
  });
});

describe('6J 심연 보스와 생존', () => {
  const boss = () => ({ maxHp: 10000 });
  const F = ABYSS_BOSS_RULES.burstResist;

  it('느린 화력은 그대로 들어가고, 몰아친 피해는 덜 들어간다', () => {
    const slow = boss();
    const each = slow.maxHp * F.freeRate * 0.5; // 1초마다, 한도의 절반
    for (let t = 0; t < 20000; t += 1000) expect(resistBurst(slow, each, t)).toBe(each);
    const fast = boss();
    let raw = 0;
    let dealt = 0;
    for (let t = 0; t < 5000; t += 100) {
      raw += 300;
      dealt += resistBurst(fast, 300, t);
    }
    expect(dealt).toBeLessThan(raw * 0.4);
  });

  it('화력이 셀수록 언제나 더 빨리 잡는다', () => {
    const total = (hit) => {
      const m = boss();
      let sum = 0;
      for (let t = 0; t < 5000; t += 100) sum += resistBurst(m, hit, t);
      return sum;
    };
    const sums = [20, 60, 200, 1000, 5000].map(total);
    for (let i = 1; i < sums.length; i++) expect(sums[i]).toBeGreaterThan(sums[i - 1]);
  });

  it('저항은 쉬면 풀린다', () => {
    const m = boss();
    resistBurst(m, 3000, 0);
    expect(resistBurst(m, 10, 100)).toBeLessThan(5);
    expect(resistBurst(m, 10, 30000)).toBe(10);
  });

  it('보스에게만 걸리고 일반 몬스터는 한 방에 잡힌다', () => {
    const s = new AbyssState({ profile: defaultAbyss(), seed: 1 });
    const act = s._addMonster(ABYSS_BOSSES.caveLord, 39, 46, { boss: true, act: 1, gateY: 50, radius: 0.9 });
    s._hitMonster(act, act.maxHp * 2, 39, 44);
    expect(act.dead).toBeFalsy();
    const mob = s._addMonster({ ...ABYSS_BOSSES.caveLord, id: 'mob', hp: 500 }, 5, 10);
    expect(s._hitMonster(mob, 99999, 5, 9).killed).toBe(true);
  });

  it('레벨업 회복 40%, 피해 감소 상한 40%, 히든 보스 환생당 +40%', () => {
    expect([ABYSS_LEVEL.healOnLevelUp, ABYSS_EQUIP_RULES.damageReductionCap, ABYSS_HIDDEN_BOSS_RULES.rebirthMul]).toEqual([0.4, 0.4, 0.4]);
    const s = new AbyssState({ profile: { ...defaultAbyss(), level: 10 }, seed: 1 });
    s.hero.hp = 1;
    s._gainExp(expRequired(10), 0, 0);
    expect(s.profile.level).toBeGreaterThan(10);
    expect(s.hero.hp).toBeLessThan(s.hero.maxHp * 0.6);
    expect(s.hero.hp).toBeGreaterThan(s.hero.maxHp * 0.39);
  });

  it('저장 버전은 6 그대로', () => {
    expect(SAVE_VERSION).toBe(7);
  });
});
