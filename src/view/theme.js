// 표현 전용 상수 (게임 규칙에 영향 없음)
export const TILE = 32; // 1칸의 월드 픽셀 크기

export const COLORS = {
  ground: 0x23403a,
  groundDot: 0x2e5048,
  pit: 0x2a1f24, // 블록이 사라진 자리의 바닥
  body: 0xffe3c2,
  outline: 0x1b1418,
  rally: 0xff5d5d,
  elite: 0xffd75e,
  danger: 0xff3b3b,
  magic: 0xc79bff,
};

export const BLOCK_COLORS = {
  shell: { base: 0xd99f5b, light: 0xf0c283, dark: 0xa8713a },
  rock: { base: 0x76708f, light: 0x9b95b3, dark: 0x4f4a68 },
  core: { base: 0xff6b4a, light: 0xffb27a, dark: 0xc23a33 },
  // 묻힌 블록은 중층과 똑같이 생겼고, 힌트와 부서질 때의 파편 색만 다르다
  relic: { base: 0xffcf4a, light: 0xfff0a8, dark: 0xb98317 },
  nest: { base: 0xd8434e, light: 0xff8a7d, dark: 0x7c1f35 },
  eliteNest: { base: 0xd8434e, light: 0xff8a7d, dark: 0x7c1f35 },
};

/** 무기별 구분 색 (모자·버튼 테두리). 무기를 추가하면 여기에도 색을 추가 */
export const WEAPON_COLORS = { pickaxe: 0xffd23f, sword: 0xf2f5f7, mage: 0xb57bff, hammer: 0x58c7f3 };

export const MONSTER_COLORS = { mite: 0xe2557a, beetle: 0x9c3b2e };

// 타격 이펙트 등급 1~4. size 크기 배율, layers 링·폭발·베기 겹 수, shake 화면 흔들림 세기
export const VFX_TIERS = [
  { size: 1, layers: 1, particles: 1, bouncePx: 6, shake: 0 },
  { size: 1.35, layers: 2, particles: 1.6, bouncePx: 11, shake: 0.0018 },
  { size: 1.6, layers: 3, particles: 2.2, bouncePx: 14, shake: 0.0026 },
  { size: 1.9, layers: 4, particles: 3, bouncePx: 18, shake: 0.0036 },
];

/** 동시에 보일 수 있는 이펙트 수 상한 (성능) */
export const VFX_LIMITS = {
  sprites: { ring: 48, blast: 48, slash: 32, star: 64, bolt: 16 },
  particles: 400,
  shakeGapMs: 400,
};

const NEUTRAL_VFX = { pickaxe: 0xffe08a, sword: 0xffffff, mage: COLORS.magic, hammer: 0xd9f3ff, chain: 0x8fe3ff };

/** 속성별 이펙트 색. 3단계에서 속성이 정해지면 { 속성: 색 }을 추가한다. 없는 속성은 무속성 색을 쓴다 */
export const ELEMENT_COLORS = {};

export const vfxColor = (kind, element) => ELEMENT_COLORS[element] ?? NEUTRAL_VFX[kind];

export const toWorld = (cell) => (cell + 0.5) * TILE;
export const toCell = (world) => world / TILE - 0.5;
export const cssColor = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
