// 화면·색상 등 표현 관련 설정 (게임 규칙 수치는 src/data/balance.js)
export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
export const BG_COLOR = '#0f1320';
export const BG_COLOR_HEX = 0x0f1320;

export const OWNER_COLORS = {
  player: 0x3fa9f5,
  enemy: 0xe5484d,
  neutral: 0x8a8f98,
};

export const EDGE_COLOR = 0x3a4256;
export const FULL_SEND_COLOR = 0xffb020; // 100% 출병 안내선 색

// 등급별 도시 반지름 (px). 드래그 판정에도 사용
export const CITY_RADIUS = { 1: 28, 2: 36, 3: 44 };
export const CITY_HIT_PADDING = 14; // 터치 조작을 위해 판정 범위를 도형보다 넓게
export const TROOP_RADIUS = 15;     // 세 자리 병력 숫자가 들어가도록
export const TROOP_HIT_RADIUS = 30; // 부대 클릭(회군) 판정 반경
