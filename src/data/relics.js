// 유물. weapon이 있으면 그 무기에만 적용, 없으면 판 전체에 적용.
// 같은 유물을 여러 번 얻으면 mods가 그 수만큼 합쳐진다 (합치는 규칙은 core/statCalculator.js의 mergeMods).
// maxStacks: 효과가 상한에 닿아 더 얻어도 의미 없는 수. 다 모으면 후보에서 빠진다. 없으면 무한
export const RELICS = {
  diamondEdge: { id: 'diamondEdge', name: '다이아 곡괭이 날', desc: '곡괭이 블록 피해 +2', weapon: 'pickaxe', mods: { blockDamageAdd: 2 } },
  overloadHammer: { id: 'overloadHammer', name: '과부하 망치', desc: '대형 망치 공격 간격 25% 단축', weapon: 'hammer', maxStacks: 8, mods: { attackIntervalMul: 0.75 } },
  steelShield: { id: 'steelShield', name: '강철 방패', desc: '검/방패 최대 체력 +50%', weapon: 'sword', mods: { hpPctAdd: 0.5 } },
  arcaneAmplifier: { id: 'arcaneAmplifier', name: '비전 증폭기', desc: '마법사의 모든 피해 +35%', weapon: 'mage', mods: { damagePctAdd: 0.35 } },
  goldenBlood: { id: 'goldenBlood', name: '황금 혈통', desc: '희귀 소인 확률 +3%p, 전설 소인 확률 +1.5%p', maxStacks: 10, mods: { rareChanceAdd: 0.03, legendChanceAdd: 0.015 } },
  shardHunter: { id: 'shardHunter', name: '파편 사냥꾼', desc: '블록·몬스터 파편 +35% (최소 +1)', mods: { shardBonusAdd: 0.35 } },
  chainCrush: { id: 'chainCrush', name: '연쇄 파쇄', desc: '곡괭이가 옆 블록도 때릴 확률 +20% (최대 80%), 그 피해 +3', weapon: 'pickaxe', mods: { chainChanceAdd: 0.2, chainDamageAdd: 3 } },
  lootCall: { id: 'lootCall', name: '전리품 소집', desc: '몬스터 처치 시 곡괭이 소인 +1명 무료 소환', mods: { spawnOnKill: 'pickaxe', spawnOnKillCountAdd: 1 } },
};

export const RELIC_CHOICES = 3; // 한 번에 제시하는 개수

/** 파편으로 살 때의 비용: base + 산 횟수 × step. 묻힌 유물은 무료이고 횟수에 들어가지 않는다 */
export const RELIC_SHOP = { baseCost: 30, stepCost: 20 };
