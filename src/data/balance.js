// 공통 규칙 수치. 거리 단위는 "칸"(타일 1개 = 1)

export const TICK_MS = 50; // core 고정 틱 간격

export const START_SHARDS = 0;
export const START_UNITS = [{ weapon: 'pickaxe', count: 5 }];
export const UNIT_CAP = 150; // 동시에 존재할 수 있는 소인 수 (성능 상한)

export const PASSIVE_SHARDS_PER_SEC = 0.5; // 기본 보급: 블록을 부수지 않아도 들어오는 파편

// 정예 소인
export const ELITE = { chance: 0.08, hpMul: 2, damageMul: 1.8 };

// 타격 이펙트 등급 (1~4). 장비가 mods.vfxTier로 3~4등급을 줄 수 있다
export const VFX = { baseTier: 1, boostedTier: 2, maxTier: 4, boostedMasteryLevel: 2, defaultElement: 'neutral' };

export const FIELD_MARGIN = 4; // 덩어리 바깥 빈 땅 두께(칸)

// 블록 종류별 수치. shards = 파괴 시 얻는 파편
// buried: 중층에 묻힌 특수 블록. 노출되기 전에는 범위 피해로 부서지지 않는다 (최소 체력 1)
export const BLOCK_TYPES = {
  shell: { name: '외피', hp: 12, shards: 1 },
  rock: { name: '중층', hp: 70, shards: 3 },
  core: { name: '코어', hp: 1200, shards: 0 },
  relic: { name: '유물', hp: 70, shards: 3, buried: true },
  nest: { name: '몬스터 둥지', hp: 70, shards: 3, buried: true },
  eliteNest: { name: '정예 둥지', hp: 70, shards: 3, buried: true },
};

// 목표 블록 선택 점수 (낮을수록 우선)
export const TARGETING = {
  pathWeight: 1, // 평소: 걸어갈 거리
  crowdWeight: 0.45, // 이미 그 블록을 노리는 소인 1명당 벌점 (한 블록에 다 몰리지 않게)
  rallyWeight: 3, // 집결 핑이 있을 때: 핑까지의 거리
  rallyPathWeight: 0.05,
};

export const RALLY_CLEAR_RADIUS = 1.2; // 핑에서 이 거리 안을 다시 누르면 해제

export const COMBAT = {
  meleeReach: 0.95, // 근접 공격이 닿는 거리 (소인, 몬스터 공통)
  splashPad: 0.5, // 범위 피해가 몬스터에게 닿는 거리 = splash + splashPad
  repathSec: 0.25, // 움직이는 상대를 쫓을 때 경로를 다시 찾는 간격
};
