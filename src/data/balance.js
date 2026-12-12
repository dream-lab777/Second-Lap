// 공통 규칙 수치. 거리 단위는 "칸"(타일 1개 = 1)

export const TICK_MS = 50; // core 고정 틱 간격

export const START_SHARDS = 0;
export const START_UNITS = [{ weapon: 'pickaxe', count: 5 }];
export const UNIT_CAP = 150; // 동시에 존재할 수 있는 소인 수 (성능 상한)

export const FIELD_MARGIN = 4; // 덩어리 바깥 빈 땅 두께(칸)

// 블록 종류별 수치. shards = 파괴 시 얻는 파편
export const BLOCK_TYPES = {
  shell: { name: '외피', hp: 12, shards: 1 },
  rock: { name: '중층', hp: 70, shards: 3 },
  core: { name: '코어', hp: 1200, shards: 0 },
};

// 목표 블록 선택 점수 (낮을수록 우선)
export const TARGETING = {
  pathWeight: 1, // 평소: 걸어갈 거리
  crowdWeight: 0.45, // 이미 그 블록을 노리는 소인 1명당 벌점 (한 블록에 다 몰리지 않게)
  rallyWeight: 3, // 집결 핑이 있을 때: 핑까지의 거리
  rallyPathWeight: 0.05,
};

export const RALLY_CLEAR_RADIUS = 1.2; // 핑에서 이 거리 안을 다시 누르면 해제
