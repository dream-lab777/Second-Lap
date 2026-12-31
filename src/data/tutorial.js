// 7E-1 초반 맥락형 안내. 한 단계에 한 줄, 직접 해 보면 사라진다. id는 세이브(tutorial.done)에 저장되므로 바꾸지 않는다

/** 구간별 단계 (보이는 순서) */
export const TUTORIAL = {
  expedition: [
    { id: 'summon', text: '파편으로 소인을 소환해 암석을 깨세요' },
    { id: 'aim', text: '암석을 탭하면 소인들이 그쪽으로 집중합니다' },
    { id: 'merge', text: '같은 병종 3명을 합치면 크게 강해집니다' },
    { id: 'relic', text: '유물을 골라 원하는 병종 군단을 키워보세요' },
  ],
  lobby: [{ id: 'gear', text: '얻은 장비를 장착하고 강화해 보세요' }],
  abyss: [
    { id: 'dig', text: '아래로 파고 내려가 탐사하세요. 50m마다 차원문이 열립니다' },
    { id: 'board', text: '스킬 젬 옆에 보조 룬을 꽂으면 스킬이 진화합니다' },
  ],
};

export const TUTORIAL_RULES = {
  maxStage: 2, // 원정 안내가 나오는 마지막 스테이지 (다시 보기 중이면 어느 스테이지에서나)
  aimUnits: 3, // 소인이 이만큼 있으면 집결 안내
  // 안내가 생기기 전의 세이브: 이만큼 했으면 그 구간을 이미 아는 것으로 본다
  knownBest: 2, // 최고 스테이지 (2 = 스테이지 1을 깼다)
  knownDepth: 10, // 심연 최고 깊이(m)
};
