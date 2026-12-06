// 화면·색상 등 표현 관련 설정 (게임 규칙 수치는 src/data/balance.js)
export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
export const BG_COLOR = '#0f1320';

export const OWNER_COLORS = {
  player: 0x3fa9f5,
  enemy: 0xe5484d,
  neutral: 0x8a8f98,
};

// 등급별 도시 반지름 (px). 드래그 판정에도 사용
export const CITY_RADIUS = { 1: 28, 2: 36, 3: 44 };
export const TROOP_RADIUS = 15; // 세 자리 병력 숫자가 들어가도록
