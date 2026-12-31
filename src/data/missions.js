// 7E-2 일일 미션과 누적 업적. 규칙은 core/missionTracker.js
// id는 세이브(missions)에 저장되므로 바꾸지 않는다
// reward: essence 심연의 정수(심연의 기록자 +10%를 받는다), trialShards 시련의 조각, rebirthEssence 윤회의 정수, materials 재료 { id: n }

/**
 * 하루 네 가지. kind는 missionTracker.recordDaily에 넘기는 일의 종류, goal은 필요한 양
 * expedition: 원정(토벌전 포함) 한 판을 끝까지, abyss: 이번 탐사의 최고 깊이(m)를 판마다 더한다
 */
export const DAILY_MISSIONS = [
  { id: 'expedition', kind: 'expedition', goal: 1, name: '원정 출격', text: '원정 한 판을 끝내기 (승패 무관)', reward: { essence: 30, materials: { rockShard: 10 } } },
  { id: 'abyss', kind: 'abyss', goal: 50, unit: 'm', name: '심연 탐사', text: '심연 50m 탐사 (여러 판 합산)', reward: { essence: 45, materials: { iceCrystal: 4, ancientGear: 3 } } },
  { id: 'craft', kind: 'craft', goal: 1, name: '대장간 손질', text: '장비 강화 또는 룬·젬 합성', reward: { essence: 30, materials: { ancientGear: 3, obsidian: 2 } } },
  { id: 'dps', kind: 'dps', goal: 1, name: '거암 측정', text: '30초 딜 측정 끝내기', reward: { trialShards: 10 } },
];

/** 네 가지를 모두 채우면 한 번 더 */
export const DAILY_ALL = { id: 'all', name: '오늘의 미션 완료', text: '일일 미션 4개 모두 달성', reward: { trialShards: 15, essence: 100 } };

/**
 * 누적 업적. stat은 missionTracker.achievementStats의 이름, need 이상이면 달성
 * dpsGrade는 두 부문 중 높은 등급의 순서 (data/dpsChallenge.js DPS_GRADES: D 0 … SSS 6)
 */
export const ACHIEVEMENTS = [
  { id: 'stage5', stat: 'stage', need: 5, name: '견습 해체단', text: '원정 5스테이지 클리어', reward: { essence: 60, materials: { runeExtractor: 1 } } },
  { id: 'stage10', stat: 'stage', need: 10, name: '숙련 해체단', text: '원정 10스테이지 클리어', reward: { essence: 120, materials: { runeExtractor: 2 } } },
  { id: 'stage20', stat: 'stage', need: 20, name: '정예 해체단', text: '원정 20스테이지 클리어', reward: { essence: 250, materials: { mythicCore: 1 } } },
  { id: 'stage30', stat: 'stage', need: 30, name: '전설의 해체단', text: '원정 30스테이지 클리어', reward: { essence: 500, materials: { mythicCore: 2 } } },
  { id: 'depth50', stat: 'depth', need: 50, unit: 'm', name: '첫 어둠', text: '심연 50m 도달', reward: { essence: 80, trialShards: 10 } },
  { id: 'depth150', stat: 'depth', need: 150, unit: 'm', name: '깊은 숨', text: '심연 150m 도달', reward: { essence: 250, materials: { mythicCore: 1 } } },
  { id: 'depth300', stat: 'depth', need: 300, unit: 'm', name: '바닥 없는 곳', text: '심연 300m 도달', reward: { essence: 600, materials: { mythicCore: 2 } } },
  { id: 'runeword', stat: 'runewords', need: 1, name: '숨은 문장', text: '히든 룬워드 첫 발동', reward: { essence: 100, materials: { runeExtractor: 2 } } },
  { id: 'mythic', stat: 'mythics', need: 1, name: '붉은 이름', text: '신화 장비 첫 획득·제작', reward: { trialShards: 30, materials: { mythicCore: 1 } } },
  { id: 'rebirth', stat: 'rebirths', need: 1, name: '다시, 처음부터', text: '첫 환생', reward: { rebirthEssence: 20, trialShards: 20 } },
  { id: 'dpsA', stat: 'dpsGrade', need: 3, name: '거암의 균열', text: '딜 측정 A등급', reward: { trialShards: 20 } },
  { id: 'dpsS', stat: 'dpsGrade', need: 4, name: '거암의 천적', text: '딜 측정 S등급', reward: { trialShards: 35 } },
  { id: 'dpsSSS', stat: 'dpsGrade', need: 6, name: '한계 돌파', text: '딜 측정 SSS등급', reward: { trialShards: 60, materials: { mythicCore: 2 } } },
  { id: 'blocks5k', stat: 'blocks', need: 5_000, name: '돌먼지', text: '블록 5,000개 파괴', reward: { essence: 80, materials: { rockShard: 40 } } },
  { id: 'blocks50k', stat: 'blocks', need: 50_000, name: '산을 옮긴 자', text: '블록 50,000개 파괴', reward: { essence: 400, materials: { golemCore: 2, mythicCore: 1 } } },
];
