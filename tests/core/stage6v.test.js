// 6V 연락장 질문 5건 확정 반영: 장비 비교 무게, 기본 채굴 이득, 코어 7개, 직업 조건 표시
import { describe, expect, it } from 'vitest';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { canChangeClass, classGateStatus, classRequirementStatus, cleanAbyss, defaultAbyss } from '../../src/core/abyss/abyssProfile.js';
import { ABYSS_CLASSES } from '../../src/data/abyssClasses.js';
import { ABYSS_BASIC_MINING, ABYSS_TILES } from '../../src/data/abyssBalance.js';
import { HERO_SCORE, UNIT_SCORE } from '../../src/data/gearScore.js';
import { STAGES } from '../../src/data/stages.js';
import { unitScore } from '../../src/core/gearScore.js';
import { calcUnitStats } from '../../src/core/statCalculator.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { generateStage } from '../../src/core/stageGenerator.js';
import { stageInfo } from '../../src/core/stageProgress.js';
import { createRng } from '../../src/core/rng.js';

describe('6V 장비 종합 비교 무게', () => {
  it('병종마다 블록·몬스터·체력 무게의 합이 1이고 기획서 값과 같다', () => {
    const { pickaxe, sword, mage, hammer } = UNIT_SCORE.byUnit;
    for (const w of [pickaxe, sword, mage, hammer]) expect(w.blockDamage + w.monsterDamage + w.maxHp).toBeCloseTo(1, 9);
    expect(pickaxe.blockDamage).toBe(0.7);
    expect(sword).toMatchObject({ monsterDamage: 0.35, maxHp: 0.45 });
    expect(HERO_SCORE.ratio.skillDamageMul).toBe(0.65);
  });

  it('곡괭이는 블록 피해를, 검/방패는 체력을 더 높게 친다', () => {
    const base = (id) => calcUnitStats({ weapon: WEAPONS[id], rarity: 1, masteryLevel: 0, relics: [], equipment: {}, fieldMods: [], artifacts: [] });
    const gain = (id, key) => {
      const s = base(id);
      return unitScore({ ...s, [key]: s[key] * 1.2 }, id) - unitScore(s, id);
    };
    expect(gain('pickaxe', 'blockDamage')).toBeGreaterThan(gain('pickaxe', 'monsterDamage'));
    expect(gain('pickaxe', 'blockDamage')).toBeGreaterThan(gain('pickaxe', 'maxHp'));
    expect(gain('sword', 'maxHp')).toBeGreaterThan(gain('sword', 'blockDamage'));
    expect(gain('mage', 'monsterDamage')).toBeGreaterThan(gain('mage', 'blockDamage'));
  });
});

describe('6V 기본 채굴 이득', () => {
  const state = () => new AbyssState({ profile: defaultAbyss(), seed: 11 });

  it('기본 채굴로 부순 광맥만 정수·재료가 30% 더 잘 나온다', () => {
    expect(ABYSS_BASIC_MINING).toEqual({ veinLootMul: 1.3, cooldownCutMs: 120 });
    const s = state();
    const seen = [];
    s._veinDrops = (x, y, code, mul = 1) => seen.push(mul);
    const [x, y] = [Math.round(s.hero.x), 12];
    const breakVein = (basic) => {
      s.map.set(x, y, ABYSS_TILES.goldVein.code);
      s.drainEvents();
      s._hitTile(x, y, 1e9, null, null, basic);
      return s.drainEvents().some((e) => e.type === 'veinBonus');
    };
    expect(breakVein(true)).toBe(true);
    expect(breakVein(false)).toBe(false);
    expect(seen).toEqual([1.3, 1]);
  });

  it('한 번 휘두를 때 Q·E 재사용 대기가 0.12초 줄고 0 아래로 내려가지 않는다', () => {
    const s = state();
    s.hero.skillCd = { q: 1000, e: 50 };
    s._miningRhythm();
    expect(s.hero.skillCd).toEqual({ q: 880, e: 0 });
  });
});

describe('6V 코어 7개', () => {
  it('일반 스테이지마다 코어가 7개 놓이고 서로 떨어져 있다', () => {
    expect(STAGES.lump.cores.count).toBe(7);
    for (const n of [1, 5, 10, 20, 35]) {
      for (let seed = 1; seed <= 5; seed++) {
        const grid = generateStage(stageInfo(n).map, createRng(seed), 1);
        const cores = grid.blocks.filter((b) => b?.type === 'core');
        expect(cores).toHaveLength(7);
        for (const a of cores) for (const b of cores) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(STAGES.lump.cores.minSpacing);
      }
    }
  });
});

describe('6V 직업 조건 표시', () => {
  it('화면에 보이는 조건이 모두 채워졌을 때만 [전직]이 켜진다', () => {
    const profiles = [];
    for (const current of ['novice', 'knight', 'archmage']) {
      for (const level of [1, 100]) {
        for (const n of [0, 1e6]) {
          const p = cleanAbyss({ ...defaultAbyss(), level, currentClass: current });
          for (const k of Object.keys(p.classProgress)) if (typeof p.classProgress[k] === 'number') p.classProgress[k] = n;
          profiles.push(p);
        }
      }
    }
    const seen = new Set();
    for (const p of profiles) {
      for (const id of Object.keys(ABYSS_CLASSES)) {
        if (id === p.currentClass) continue;
        const shown = classGateStatus(p, id).every((g) => g.done) && classRequirementStatus(p, id).met;
        expect(canChangeClass(p, id).ok).toBe(shown);
        seen.add(shown);
      }
    }
    expect(seen).toEqual(new Set([true, false]));
  });
});
