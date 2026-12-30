// 7D 인게임 빌드: 소환 가중치와 유물 쏠림 규칙. 출격 전 주력 병종 선택(6W)은 없앴다.
// 판은 늘 네 병종 균등으로 시작하고, 고른 유물이 소환 비율과 다음 유물 후보를 바꾼다 (core/focus.js)
// 예전 세이브의 settings.expeditionFocus는 읽지 않는다

export const BUILD_RULES = {
  baseWeight: 100, // 병종마다의 기본 소환 가중치
  relicWeight: 25, // 소집 유물이 아닌 병종 전용 유물 한 장마다. 소집 유물은 relics.js의 mods.summonWeightAdd × 등급 배율
  maxShare: 0.7, // 한 병종의 소환 확률 상한
  showShare: 0.4, // 전투 화면 배지에 주력 병종을 띄우는 소환 확률
  earlyDraws: 2, // 이 횟수까지의 유물 뽑기는 서로 다른 병종으로 채운다
  rallyChance: 0.9, // 그때 한 칸을 소집 유물로 채울 확률 (못 채워도 나머지 칸에서 나올 수 있다)
  stackBonus: 0.35, // 그 뒤: 가진 병종 유물 한 장마다 같은 병종 유물의 등장 무게
  maxRelicMul: 2.5, // 등장 무게의 상한
};

/** 딜 측정 순위표의 주력 병종 표시. 기록에 id로 저장되므로 이름을 바꾸지 않는다 */
export const BUILD_TAGS = {
  balanced: { id: 'balanced', name: '균형', weapon: null },
  miner: { id: 'miner', name: '곡괭이', weapon: 'pickaxe' },
  knight: { id: 'knight', name: '검/방패', weapon: 'sword' },
  wizard: { id: 'wizard', name: '마법사', weapon: 'mage' },
  warrior: { id: 'warrior', name: '대형 망치', weapon: 'hammer' },
};
