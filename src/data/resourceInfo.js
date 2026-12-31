// 6X 자원 안내: 상단 자원 바와 재료 목록을 누르면 나오는 사용처 태그와 주요 획득처 (한두 줄)
// 실제로 쓰이는 곳만 적는다. 쓰임이나 드롭이 바뀌면 여기도 고친다. 룬은 테마에 따라 나오는 곳이 달라 core/resourceInfo.js가 stages.js를 보고 채운다

/** 룬 공통. 자기만의 획득처가 있으면 RUNE_SOURCES에 적는다 */
export const RUNE_INFO = {
  uses: ['무기 소켓 장착', '룬 합성', '룬워드'],
  from: '스테이지 클리어·유물 블록·정예 몬스터',
  extra: '심연 상자와 보스에서도 나옵니다',
};
export const RUNE_SOURCES = {
  runeFang: ['딱정벌레 · 골렘 처치'],
  runeAbyss: ['골렘 · 수호자 보스', '보스 부산물 장비 분해'],
  runeLeech: ['땅굴 진드기 처치'],
  runeLuck: ['묻힌 유물 블록 (모든 테마)'],
};

export const RESOURCE_INFO = {
  // 재화·기록
  stage: { name: '최고 스테이지', uses: ['다음 스테이지 해금', '토벌전 해금'], from: ['원정 스테이지 클리어'] },
  depth: { name: '심연 최고 깊이', uses: ['전직 조건', '환생 보상', '차원문 해금'], from: ['심연 탐사에서 더 깊이 내려가기'] },
  essence: { name: '심연의 정수', uses: ['심연 장비 접사 재설정', '심연 상인', '캠프 상점', '신화 제작'], from: ['심연 광맥 · 몬스터 · 보물 상자', '심연 장비 분해 · 일일 미션 · 업적'] },
  rebirthEssence: { name: '윤회의 정수', uses: ['윤회 트리'], from: ['심연 [환생] (깊이와 Act 보스가 많을수록 많이)'] },
  ticket: { name: '심연 영웅 소환권', uses: ['원정 심연 영웅 소환'], from: ['심연 Act 3 이상 보스 · 차원 포탈 보스', '깊이 100m 아래 수정 광맥 (드묾)'] },
  trialShard: { name: '시련의 조각', uses: ['시련 교환소'], from: ['딜 측정 일일 · 주간 보상 (부문마다 하루 한 번)', '일일 미션 · 업적'] },
  materials: { name: '재료 주머니', uses: ['장비 강화', '룬 꺼내기'], from: ['원정 스테이지 · 토벌전 · 심연 상자'] },
  runes: { name: '룬 가방', uses: RUNE_INFO.uses, from: [`원정 ${RUNE_INFO.from}`, RUNE_INFO.extra] },

  // 재료 (materials.js의 모든 id)
  rockShard: { uses: ['암석 장비 강화'], from: ['일반 암반 스테이지 · 골렘 토벌전', '암석 장비 분해'] },
  iceCrystal: { uses: ['빙결 장비 강화'], from: ['빙결 수정 스테이지 · 심연 캠프 상점', '빙결 장비 분해'] },
  ancientGear: { uses: ['고대 장비 강화'], from: ['고대 기계 스테이지', '고대 장비 분해'] },
  obsidian: { uses: ['흑요석 장비 강화'], from: ['화산 흑요석 스테이지 · 심연 캠프 상점', '흑요석 장비 분해'] },
  miteJaw: { uses: ['공격형 장비 강화', '보스 장비 강화'], from: ['땅굴 진드기 같은 작은 몬스터 처치'] },
  beetleShell: { uses: ['방어형 장비 강화'], from: ['바위 딱정벌레 같은 단단한 몬스터 처치'] },
  golemCore: { uses: ['골렘 장비 +8 이상 강화', '신화 제작'], from: ['골렘 토벌전 · 골렘이 나오는 보스 스테이지', '심연 상자 · 캠프 상점'] },
  guardianHeart: { uses: ['수호자 장비 +8 이상 강화', '신화 제작'], from: ['수호자 토벌전 · 수호자가 나오는 보스 스테이지', '심연 상자'] },
  mythicCore: { uses: ['신화 장비 6종 확정 제작'], from: ['수호자 토벌전 (확정) · 골렘 토벌전', '심연 150m 아래 금색 상자 · 보스방'] },
  runeExtractor: { uses: ['소켓의 룬 꺼내기', '룬 바꿔 끼우기'], from: ['보스 · 준보스 처치, 보스 없는 스테이지 클리어', '심연 상자 · 캠프 상점'] },
};
