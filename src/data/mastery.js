// 무기 숙련도. 한 판 동안 누적되며 need에 도달하면 자동 해금된다.
// metric: blocks = 그 무기로 파괴한 블록 수, monsterHits = 몬스터를 때린 횟수
// mods의 키는 core/statCalculator.js가 해석한다
export const MASTERY = {
  pickaxe: {
    metric: 'blocks',
    tiers: [
      { need: 20, text: '공격 속도 20% 단축', mods: { attackIntervalMul: 0.8 } },
      { need: 60, text: '블록 파괴 시 25% 확률로 파편 +1', mods: { bonusShardChance: 0.25 } },
    ],
  },
  sword: {
    metric: 'monsterHits',
    tiers: [
      { need: 15, text: '받는 피해 20% 감소', mods: { damageTakenMul: 0.8 } },
      { need: 40, text: '몬스터 피해 +4, 처치 시 체력 20 회복', mods: { monsterDamageAdd: 4, healOnKill: 20 } },
    ],
  },
  mage: {
    metric: 'blocks',
    tiers: [
      { need: 12, text: '사거리 +1칸', mods: { rangeAdd: 1 } },
      { need: 35, text: '마법탄이 주변 1칸에 50% 폭발 피해', mods: { blast: { radius: 1, ratio: 0.5 } } },
    ],
  },
  hammer: {
    metric: 'blocks',
    tiers: [
      { need: 15, text: '3×3 피해 +2', mods: { blockDamageAdd: 2, monsterDamageAdd: 2 } },
      { need: 45, text: '맞은 몬스터 0.8초 동안 40% 둔화', mods: { slow: { mul: 0.6, sec: 0.8 } } },
    ],
  },
};
