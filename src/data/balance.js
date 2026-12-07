// 게임 규칙 수치. GDD에 없는 값은 PROJECT_CONTEXT.md "임시 결정 사항" 참고

export const TICK_MS = 100; // core 고정 틱 간격

export const OWNERS = { PLAYER: 'player', ENEMY: 'enemy', NEUTRAL: 'neutral' };

// 거점 종류. MVP는 city만 (특수 거점은 GDD 6절 Post-MVP)
export const NODE_TYPES = { CITY: 'city' };

// 경로 종류. 우회로 개척(MVP 6단계)은 'bypass'로 추가 예정
export const EDGE_KINDS = { ROAD: 'road' };

// 병력 수 기준 도시 등급. 배율은 GDD 3-A, 경계값은 GDD(20/50)보다 키워 조정 (PROJECT_CONTEXT 참고)
// 오름차순으로 정의
export const TIERS = [
  { tier: 1, min: 0, productionMul: 1.0, defenseMul: 1.0 },
  { tier: 2, min: 50, productionMul: 1.2, defenseMul: 1.0 },
  { tier: 3, min: 150, productionMul: 1.4, defenseMul: 1.15 },
];

export const BASE_PRODUCTION_PER_SEC = 2; // 1단계 기본 생산량
export const MAX_TROOPS = 300;            // 이 이상은 자동 생산 정지 (증원으로는 초과 가능)
export const NEUTRAL_PRODUCES = false;

export const SEND_RATIO_DEFAULT = 0.5; // 기본 드래그 출병 비율
export const SEND_RATIO_FULL = 1.0;    // 우클릭·Shift 드래그(또는 100% 모드) 출병 비율
export const TROOP_SPEED_PX = 120;    // 부대 이동 속도 (px/초)
