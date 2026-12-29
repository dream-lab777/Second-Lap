// 6W 원정 주력 병종(깃발). 고른 병종의 소환 확률과 전용 유물 등장 무게가 오른다
// weapon: 몰아줄 병종 (null이면 균형). mods: 그 병종만 받는 보정 (6X 곡괭이: 생존은 까다롭지만 가장 빨리 파고드는 빌드), tag·perk: 짧은 말과 설명
// 저장은 세이브의 settings.expeditionFocus (없으면 balanced)
export const EXPEDITION_FOCUS = {
  balanced: { id: 'balanced', name: '균형', weapon: null },
  miner: {
    id: 'miner', name: '곡괭이', weapon: 'pickaxe', tag: '채굴 강화',
    perk: '블록 피해 +20%, 코어 피해 +25%, 블록마다 파편 +1 확률 70%, 받는 피해 -25%',
    mods: { blockDamageMul: 1.2, coreHitPctAdd: 0.25, bonusShardChanceAdd: 0.7, damageTakenMul: 0.75 },
  },
  knight: { id: 'knight', name: '검/방패', weapon: 'sword' },
  wizard: { id: 'wizard', name: '마법사', weapon: 'mage' },
  warrior: { id: 'warrior', name: '대형 망치', weapon: 'hammer' },
};
export const DEFAULT_FOCUS = 'balanced';

export const FOCUS_RULES = {
  summonMain: 52, // 주력 병종 소환 비율(%)
  summonOther: 16, // 나머지 세 병종 각각
  relicMul: 2.5, // 주력 병종 전용 유물의 등장 무게
};
