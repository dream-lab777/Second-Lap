// 무기 숙련도. 모든 판에 걸쳐 영구 누적된다.
// gains: 어떤 일이 일어났을 때 숙련도 점수를 얼마나 받는지 (core/MasteryTracker.js가 해석)
//   blocks = 블록 1개 파괴, kills = 몬스터 1마리 처치, monsterDamage = 몬스터에게 입힌 피해 1
// needs[i] = Lv.(i+1)에 필요한 누적 점수. milestones의 키는 레벨, mods는 core/statCalculator.js가 해석한다
// 기준: 4병종 모두 소환만 하는 평균적인 판 기준 Lv.10까지 약 90~130판 (PROJECT_CONTEXT.md 시뮬레이션 참고)

/** 레벨 곡선 모양. 최고 레벨 기준값만 무기마다 다르다 */
const CURVE = [150, 400, 850, 1600, 2800, 4500, 7000, 10500, 15000, 21000];
const needsUpTo = (max) => CURVE.map((n) => Math.round((n / 21000) * max));

/** 레벨마다 얻는 기본 보상. 피해는 레벨만큼 더하고, 공격 간격은 레벨만큼 거듭 곱한다 */
export const MASTERY_PER_LEVEL = { damagePct: 0.04, attackIntervalMul: 0.98 };

export const MASTERY = {
  pickaxe: {
    gains: { blocks: 1 },
    unit: '파괴 블록',
    needs: needsUpTo(21000),
    milestones: {
      2: { text: '공격 간격 추가 10% 단축', mods: { attackIntervalMul: 0.9 } },
      5: { text: '블록 파괴 시 20% 확률로 파편 +1', mods: { bonusShardChanceAdd: 0.2 } },
      8: { text: '블록 파괴 시 15% 확률로 옆 블록에도 피해', mods: { breakChainChanceAdd: 0.15 } },
    },
  },
  sword: {
    gains: { monsterDamage: 1 },
    unit: '몬스터에게 준 피해',
    needs: needsUpTo(55000),
    milestones: {
      2: { text: '받는 피해 15% 감소', mods: { damageTakenMul: 0.85 } },
      5: { text: '몬스터 피해 +4, 처치 시 체력 15 회복', mods: { monsterDamageAdd: 4, healOnKillAdd: 15 } },
      8: { text: '받는 피해 추가 15% 감소', mods: { damageTakenMul: 0.85 } },
    },
  },
  mage: {
    gains: { blocks: 1, kills: 5 },
    unit: '파괴 블록 + 처치×5',
    // 지시서 값 8,500은 시뮬레이션에서 약 170판이 걸려 목표(90~130판)를 벗어나 5,500으로 낮췄다
    needs: needsUpTo(5500),
    milestones: {
      2: { text: '사거리 +0.8칸', mods: { rangeAdd: 0.8 } },
      5: { text: '착탄 지점 주변 1칸에 40% 피해', mods: { blast: { radius: 1, ratio: 0.4 } } },
      8: { text: '사거리 +0.7칸, 주변 피해 60%로 증가', mods: { rangeAdd: 0.7, blast: { radius: 1, ratio: 0.6 } } },
    },
  },
  hammer: {
    gains: { blocks: 1 },
    unit: '파괴 블록',
    // 5C: 12,000 → 10,500 (중간 레벨도 같은 곡선으로 함께 내려간다). 저장은 누적 점수라 레벨은 새 기준으로 다시 계산된다
    needs: needsUpTo(10500),
    milestones: {
      2: { text: '3×3 피해 +2', mods: { blockDamageAdd: 2, monsterDamageAdd: 2 } },
      5: { text: '맞은 몬스터 0.8초 동안 40% 둔화', mods: { slow: { mul: 0.6, sec: 0.8 } } },
      8: { text: '3×3 피해 +20%', mods: { damageMul: 1.2 } },
    },
  },
};

/**
 * 세이브 버전 1의 기준 (곡괭이·마법사·망치는 파괴 블록, 검/방패는 몬스터 타격 횟수).
 * 예전 저장값을 옮길 때만 쓴다 (core/saveStorage.js의 마이그레이션)
 */
export const MASTERY_V1_NEEDS = {
  pickaxe: CURVE,
  sword: CURVE.map((n) => n * 0.4),
  mage: CURVE,
  hammer: CURVE,
};
