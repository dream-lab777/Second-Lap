// 무기 숙련도. 모든 판에 걸쳐 영구 누적된다.
// metric: blocks = 그 무기로 파괴한 블록 수, monsterHits = 몬스터를 때린 횟수
// needs[i] = Lv.(i+1)에 필요한 누적치. milestones의 키는 레벨, mods는 core/statCalculator.js가 해석한다
const BLOCK_NEEDS = [150, 400, 850, 1600, 2800, 4500, 7000, 10500, 15000, 21000];
const HIT_NEEDS = BLOCK_NEEDS.map((n) => n * 0.4);

/** 레벨마다 얻는 기본 보상. 피해는 레벨만큼 더하고, 공격 간격은 레벨만큼 거듭 곱한다 */
export const MASTERY_PER_LEVEL = { damagePct: 0.04, attackIntervalMul: 0.98 };

export const MASTERY = {
  pickaxe: {
    metric: 'blocks',
    needs: BLOCK_NEEDS,
    milestones: {
      2: { text: '공격 간격 추가 10% 단축', mods: { attackIntervalMul: 0.9 } },
      5: { text: '블록 파괴 시 20% 확률로 파편 +1', mods: { bonusShardChanceAdd: 0.2 } },
      8: { text: '블록 파괴 시 15% 확률로 옆 블록에도 피해', mods: { breakChainChanceAdd: 0.15 } },
    },
  },
  sword: {
    metric: 'monsterHits',
    needs: HIT_NEEDS,
    milestones: {
      2: { text: '받는 피해 15% 감소', mods: { damageTakenMul: 0.85 } },
      5: { text: '몬스터 피해 +4, 처치 시 체력 15 회복', mods: { monsterDamageAdd: 4, healOnKillAdd: 15 } },
      8: { text: '받는 피해 추가 15% 감소', mods: { damageTakenMul: 0.85 } },
    },
  },
  mage: {
    metric: 'blocks',
    needs: BLOCK_NEEDS,
    milestones: {
      2: { text: '사거리 +0.8칸', mods: { rangeAdd: 0.8 } },
      5: { text: '착탄 지점 주변 1칸에 40% 피해', mods: { blast: { radius: 1, ratio: 0.4 } } },
      8: { text: '사거리 +0.7칸, 주변 피해 60%로 증가', mods: { rangeAdd: 0.7, blast: { radius: 1, ratio: 0.6 } } },
    },
  },
  hammer: {
    metric: 'blocks',
    needs: BLOCK_NEEDS,
    milestones: {
      2: { text: '3×3 피해 +2', mods: { blockDamageAdd: 2, monsterDamageAdd: 2 } },
      5: { text: '맞은 몬스터 0.8초 동안 40% 둔화', mods: { slow: { mul: 0.6, sec: 0.8 } } },
      8: { text: '3×3 피해 +20%', mods: { damageMul: 1.2 } },
    },
  },
};
