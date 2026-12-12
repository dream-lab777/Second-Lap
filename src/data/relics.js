// 유물. weapon이 있으면 그 무기에만 적용, 없으면 판 전체에 적용
// mods의 키는 core/statCalculator.js가 해석한다
export const RELICS = {
  diamondEdge: { id: 'diamondEdge', name: '다이아 곡괭이 날', desc: '곡괭이 블록 피해 +2', weapon: 'pickaxe', mods: { blockDamageAdd: 2 } },
  overloadHammer: { id: 'overloadHammer', name: '과부하 망치', desc: '대형 망치 공격 간격 25% 단축', weapon: 'hammer', mods: { attackIntervalMul: 0.75 } },
  steelShield: { id: 'steelShield', name: '강철 방패', desc: '검/방패 최대 체력 +50%', weapon: 'sword', mods: { hpMul: 1.5 } },
  arcaneAmplifier: { id: 'arcaneAmplifier', name: '비전 증폭기', desc: '마법사의 모든 피해 +35%', weapon: 'mage', mods: { blockDamageMul: 1.35, monsterDamageMul: 1.35 } },
  goldenBlood: { id: 'goldenBlood', name: '황금 혈통', desc: '정예 소인 소환 확률 +10%p', mods: { eliteChanceAdd: 0.1 } },
  shardHunter: { id: 'shardHunter', name: '파편 사냥꾼', desc: '블록·몬스터 파편 +35% (최소 +1)', mods: { shardBonusAdd: 0.35 } },
  chainCrush: { id: 'chainCrush', name: '연쇄 파쇄', desc: '곡괭이 타격 시 20% 확률로 옆 블록에 피해 3', weapon: 'pickaxe', mods: { chain: { chance: 0.2, damage: 3 } } },
  lootCall: { id: 'lootCall', name: '전리품 소집', desc: '몬스터 처치 시 곡괭이 소인 1명 무료 소환', mods: { spawnOnKill: 'pickaxe' } },
};

export const RELIC_CHOICES = 3; // 한 번에 제시하는 개수
