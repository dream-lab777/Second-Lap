// 표현 전용 상수 (게임 규칙에 영향 없음)
import { ELEMENTS } from '../data/elements.js';
export const TILE = 32; // 1칸의 월드 픽셀 크기

/**
 * 도트 그래픽 (MVP 4.5B). 도트 1칸을 월드 scale픽셀로 굽는다 (블록 16×16 도트 = TILE).
 * font는 DOM과 Phaser 글자에 함께 쓰는 도트 한글 글꼴 (갈무리, OFL)
 */
export const PIXEL = { scale: 2, font: "'Galmuri11', 'Malgun Gothic', sans-serif", fontWaitMs: 2500 };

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
  // 레이저 포탑: 깨어나면 금속 받침 위에 붉은 렌즈가 보인다
  turret: { base: 0x59627a, light: 0x8d98b0, dark: 0x2c3242 },
  // 토벌전 동력 수정 (MVP 4.5C). 그림은 textures.js의 drawCrystal, 여기 색은 깨질 때 파편에 쓴다
  powerCrystal: { base: 0x5fe8ff, light: 0xe8ffff, dark: 0x2a8fa8 },
};

/** 레이저 포탑 연출. aim 조준선, beam 광선, lens 렌즈 */
export const TURRET_VIEW = { aim: 0xff3b3b, beam: 0xff6a5a, core: 0xfff1e8, lens: 0xff2d2d, aimWidth: 2, beamWidth: 7, beamMs: 170 };

/** 코어 탐지 신호: 금빛·청록 나침반 화살표가 코어 쪽을 가리키며 잠깐 맥동한다 */
export const CORE_HINT_VIEW = { colors: [0xffd75e, 0x5fe8ff], ms: 1300, alpha: 0.55, offset: 0.6 };

/**
 * 떠오르는 피해 숫자 (view/DamageNumberView.js). 같은 대상을 mergeMs 안에 또 때리면 숫자를 합친다.
 * normal 흰색 작게, strong(에픽·전설·연타) 금색, heavy(포탑·보스를 강하게) 주황 크게
 */
export const DAMAGE_TEXT = {
  pool: 60, mergeMs: 120, riseMs: 700, risePx: 22,
  normal: { size: 11, color: '#ffffff' },
  strong: { size: 15, color: '#ffd75e' },
  heavy: { size: 18, color: '#ff9a3d' },
  bonus: { size: 12, color: '#7dffb0' }, // 6V 기본 채굴 광맥 보너스 "+30%"
};

/** 6V 피격 하이라이트: ms 동안 alpha만큼 밝게, gapMs 안에는 다시 켜지 않는다. ally는 우리 편이 맞았을 때 덧입히는 색 */
export const HIT_FLASH = { ms: 70, gapMs: 160, alpha: 0.6, ally: 0xff8a80 };

/** 로비를 PC 3단(대장간·심연 한 화면)으로 그리는 최소 폭. lobby.css의 미디어 쿼리와 같은 값 (6F) */
export const UI_VIEW = { wideMinPx: 1024 };
/** 7A 스탯 말풍선: 칩과의 틈, 화면 가장자리 여백, 저절로 사라지는 시간 */
export const STAT_TIP = { gapPx: 8, edgePx: 8, lifeMs: 3000 };

/** 6Z-1 재료·재화 등급색 (data/materials.js MATERIAL_GRADES). 장비 희귀도 색과 같은 계열이고 희귀(파랑)만 재료에 있다 */
export const GRADE_VIEW = { common: 0x9aa4b8, uncommon: 0x5fd16b, rare: 0x4aa8ff, epic: 0xb06bff, legendary: 0xffd23f };

/** 재료 아이콘 색 (data/materials.js의 id). 없으면 kind 색 */
export const MATERIAL_VIEW = {
  kinds: { region: 0xc9a66b, byproduct: 0xe2557a, rune: 0xb57bff, special: 0x5fe8ff, gem: 0xff9a5a },
  ids: {
    rockShard: 0xc9a66b, iceCrystal: 0x9fe0ff, ancientGear: 0x7fe3b0, obsidian: 0xff6a3d,
    golemCore: 0xffb347, guardianHeart: 0xff4fd8, runeStone: 0xe0b070, runeIron: 0x9fb8d8, runeWind: 0x7fe3b0, runeFlame: 0xff7840, runeFang: 0xff5a7a,
    runeAbyss: 0xa45bff, runeExtractor: 0x5fe8ff,
    runeEmber: 0xff9a3d, runeFrost: 0xa8ecff, runeBolt: 0xffe45c, runeLeech: 0xd8315b, runePierce: 0xe8eef5, runeLuck: 0x6fe38a,
  },
  flyMs: 520, // 바닥의 드롭이 오른쪽 위 전리품 칸까지 날아가는 시간
};

/**
 * 6K 바닥에 떨어지는 실물 드롭 (view/DropView.js). size 월드 px, minScreenPx 화면이 작게 보일 때도 지키는 크기,
 * pop 포물선(높이·시간), bounce 한 번 튕김, restMs 등급별로 바닥에 머무는 시간, max 한 화면의 드롭 수 (넘으면 바로 흡수)
 */
export const DROP_VIEW = {
  size: 26, minScreenPx: 26, max: 36,
  popMs: 420, popPx: 34, spreadPx: 18, bounceMs: 190, bouncePx: 8, absorbMs: 360,
  restMs: { common: 260, uncommon: 620, rare: 1300, epic: 2100, mythic: 2800 },
  grow: { common: 1, uncommon: 1.1, rare: 1.25, epic: 1.4, mythic: 1.7 }, // 등급이 높을수록 조금 크게
  flashMs: 620, flashGapMs: 900,
};
/** 6K 드롭 이펙트 등급 (view/VfxManager.js dropLanded). cross 십자 섬광(px·ms), beam 빛기둥(높이·폭 px·진하기), aura 도는 별 수 */
export const DROP_FX = {
  mythic: { color: 0xff2e4c, stars: 14, ring: 104, cross: { px: 84, ms: 820 }, beam: { h: 230, w: 26, alpha: 0.75 }, aura: 8, sound: 'dropMythic' }, // 6Z-1
  common: { color: 0xffffff, sparkle: 3, sound: 'dropPop' },
  uncommon: { color: 0x6ff2c4, stars: 5, ring: 40, sound: 'dropNice' },
  rare: { color: 0x8f8bff, stars: 6, ring: 52, cross: { px: 34, ms: 420 }, beam: { h: 92, w: 14, alpha: 0.5 }, sound: 'dropRare' },
  epic: { color: 0xffd23f, stars: 10, ring: 74, cross: { px: 56, ms: 620 }, beam: { h: 168, w: 20, alpha: 0.62 }, aura: 6, sound: 'dropEpic' },
};

/** 무기별 구분 색 (모자·버튼 테두리). 무기를 추가하면 여기에도 색을 추가 */
export const WEAPON_COLORS = { pickaxe: 0xffd23f, sword: 0xf2f5f7, mage: 0xb57bff, hammer: 0x58c7f3 };

/** 한 판에 처음 보는 보스 패턴의 알림 제목 (cast.id) */
export const BOSS_CAST_TIPS = { sweep: '부채꼴 레이저!', leap: '덮쳐 온다!', cross: '십자 광선!', rockfall: '머리 위 낙석!' };

export const MONSTER_COLORS = { mite: 0xe2557a, beetle: 0x9c3b2e, golem: 0x8a8f9e, guardian: 0x5b2a86, caveLord: 0x8a5a3a, crystalQueen: 0x6be0ff, abyssColossus: 0x6a4fb0,
  // 6I 원정 전용 8종 (그림을 못 읽었을 때 쓰는 코드 도트와 부서지는 파편 색)
  gravelCrab: 0x9a917f, caveShroom: 0x7a4a55, icicleHare: 0xbfe6f7, frostCrab: 0x6fb2dc,
  gearBug: 0xb98a3c, shieldDrone: 0xa87f45, emberLizard: 0xe8572c, magmaSnail: 0x4a3a3c,
  // 7F 심연에서 올라온 8종
  oreSlime: 0x8fd16b, sonicBat: 0x8a6bd1, caveMole: 0xa0704a, crystalSpider: 0x6be0ff,
  frostSpirit: 0xc8f2ff, lavaImp: 0xff6a3d, fossilGolem: 0xb8a98a, abyssWraith: 0x9d6bff,
  // 7G 새 6종
  mimic: 0x9a5a34, glowJelly: 0x5fe8ff, frostWolf: 0x9fd0f0, ancientEye: 0xd86a4a, flameScorpion: 0xe0562c, voidMoth: 0x9d6bff,
};

/** 몬스터 크기 배율과 공격할 때 앞으로 튀어나오는 거리(px). 보스는 오라 색도 */
export const MONSTER_VIEW = {
  mite: { scale: 1.05, lungePx: 7 },
  beetle: { scale: 1.15, lungePx: 11 },
  gravelCrab: { scale: 1.1, lungePx: 9 },
  caveShroom: { scale: 1.1, lungePx: 4 },
  icicleHare: { scale: 1.1, lungePx: 10 },
  frostCrab: { scale: 1.15, lungePx: 10 },
  gearBug: { scale: 1.05, lungePx: 6 },
  shieldDrone: { scale: 1.15, lungePx: 3 },
  emberLizard: { scale: 1.1, lungePx: 4 },
  magmaSnail: { scale: 1.25, lungePx: 6 },
  oreSlime: { scale: 1.1, lungePx: 6 },
  sonicBat: { scale: 1.1, lungePx: 4 },
  caveMole: { scale: 1.15, lungePx: 8 },
  crystalSpider: { scale: 1.1, lungePx: 9 },
  frostSpirit: { scale: 1.15, lungePx: 4 },
  lavaImp: { scale: 1.15, lungePx: 4 },
  fossilGolem: { scale: 1.3, lungePx: 9 },
  abyssWraith: { scale: 1.25, lungePx: 10 },
  mimic: { scale: 1.2, lungePx: 13 },
  glowJelly: { scale: 1.1, lungePx: 4, hover: true },
  frostWolf: { scale: 1.2, lungePx: 11 },
  ancientEye: { scale: 1.2, lungePx: 4, hover: true },
  flameScorpion: { scale: 1.25, lungePx: 10 },
  voidMoth: { scale: 1.2, lungePx: 5, hover: true },
  golem: { scale: 1.55, lungePx: 14, aura: 0xffb347 },
  guardian: { scale: 1.75, lungePx: 16, aura: 0xc06bff },
  // 심연 보스의 원정판. radius: 그림 크기 (SPRITE_VIEW.abyssBoss 배수)
  caveLord: { scale: 1.6, lungePx: 15, aura: 0xd8a05a, radius: 1.12 },
  crystalQueen: { scale: 1.7, lungePx: 12, aura: 0x7fdcff, radius: 1.25 },
  abyssColossus: { scale: 1.8, lungePx: 14, aura: 0x9d6bff, radius: 1.35 },
};

/** 6I 준보스 오라·이름표, 몬스터 탄(kind별 색·크기), 보호막·독·폭발 색 */
/** 7H 상태 이상 배지: 이름(눌러 보는 설명·화면 읽기)과 그림이 없을 때의 색 */
export const STATUS_VIEW = {
  shield: { name: '보호막', color: '#ffd23f' }, stagger: { name: '기절', color: '#ffe08a' }, burn: { name: '화상', color: '#ff7a2d' }, poison: { name: '중독', color: '#7bdc4a' },
  ice: { name: '빙결', color: '#8fd8ff' }, shock: { name: '감전', color: '#ffe14d' }, void: { name: '둔화', color: '#a35ad6' }, heal: { name: '재생', color: '#7dffb0' },
};
/** 7H 미믹이 깨어날 때: 이빨을 드러낸 첫 그림을 bareMs 보인 뒤 덮치는 두 번째 그림을 actMs */
export const MIMIC_WAKE = { bareMs: 260, actMs: 520 };
export const MOB_FX = {
  subAura: 0xff5d5d, subLabel: '준보스',
  shots: {
    spore: { core: 0xe6b3ff, glow: 0xa35ad6, size: 4, trail: 3 },
    beam: { core: 0xe8ffff, glow: 0x4fe3ff, size: 3, trail: 7 },
    ember: { core: 0xfff1a8, glow: 0xff7a2d, size: 4, trail: 4 },
    sonic: { core: 0xf0e6ff, glow: 0x8a6bd1, size: 4, trail: 2 }, // 7F 초음파 박쥐
    frost: { core: 0xffffff, glow: 0x8fd8ff, size: 4, trail: 4 }, // 7F 서리 정령
    spark: { core: 0xffffff, glow: 0x5fe8ff, size: 4, trail: 3 }, // 7G 형광 해파리
    void: { core: 0xe8d8ff, glow: 0x8a4fe0, size: 5, trail: 5 }, // 7G 공허 나방
  },
  barrier: 0x7fe8ff, eliteGuard: 0xffc14d, poison: 0xb06be0, chill: 0x8fd8ff, burst: 0xff7a2d, burn: 0xff8a3d,
  heal: 0x7dffb0, void: 0x8a4fe0, wake: 0xffd23f, laserMs: 240, hoverPx: 3, // 7G 회복 파동, 순간이동, 미믹 정체, 감시안 광선
};

/** 덩어리 테마별 색. tint는 블록에 곱하는 색, ground는 바탕색 (stages.js의 THEMES와 같은 키) */
export const THEME_VIEW = {
  // gimmickArt: 6O 상단 스테이지 배지의 기믹 그림 (없으면 배지에 번호만)
  rock: { tint: 0xffffff, ground: 0x23403a, accent: 0xffc857, gimmickArt: null },
  ice: { tint: 0xbfe2ff, ground: 0x24404f, accent: 0x9fe0ff, gimmickArt: 'drop_ice_crystal' },
  machine: { tint: 0xe6d3a8, ground: 0x33352c, accent: 0x7fe3b0, gimmickArt: 'drop_gear_part' },
  volcano: { tint: 0xd89a86, ground: 0x3a2424, accent: 0xff6a3d, gimmickArt: 'drop_lava_core' },
};

/**
 * 6D 원정 지형 타일 (그림이 있을 때만). kinds: 블록 종류 → 타일 이름 끝, floorTint: 바닥을 어둡게 눌러 블록·소인이 도드라지게,
 * pit: 블록이 사라진 자리의 어둠, buriedTint: 아직 드러나지 않은 안쪽 블록, debris: 테마 타일 색에 맞춘 파편 [기본, 밝은, 어두운]
 */
export const EXP_TILE_VIEW = {
  kinds: { shell: 'outer', rock: 'inner', relic: 'relic', nest: 'nest', eliteNest: 'nest', core: 'core', turret: 'inner' },
  floorTint: { rock: 0x8c8c94, ice: 0x8a929c, machine: 0x7c7c86, volcano: 0xb0a4a4 },
  pit: { color: 0x0c0a12, alpha: 0.5 },
  buriedTint: 0xa9a9b8,
  hintGlow: { relic: 0xffd23f, nest: 0xff3b4a, eliteNest: 0xff2bd0, turret: 0xff3b3b },
  debris: {
    rock: { shell: [0x8a7663, 0xb39c84, 0x5a4a3c], rock: [0x565d66, 0x7a838c, 0x33383f] },
    ice: { shell: [0xa8d8ea, 0xe6f8ff, 0x5f9dbd], rock: [0x3f7fb4, 0x8fd0ee, 0x1f4a78] },
    machine: { shell: [0xa3917a, 0xc9b89e, 0x5e5140], rock: [0x7d6336, 0xc29a52, 0x3e3120] },
    volcano: { shell: [0x4a4750, 0x6c6872, 0x232127], rock: [0x3c3a42, 0xff7a2e, 0x232127] },
  },
};

/** 유물 등급 ★1~★5 테두리 색: 회색, 초록, 파랑, 보라, 황금 */
export const STAR_COLORS = [0xb7bcc2, 0x5fd16b, 0x4aa3ff, 0xb06bff, 0xffc93c];

/** 지열 분출 연출 */
export const VENT_VIEW = { warn: 0xff3b1f, erupt: 0xff8a3d };

/**
 * 도트 캐릭터 움직임 (MVP 4.5C). 소인·몬스터·보스는 회전하지 않고 좌우 반전(flipX)으로 방향을 바꾼다.
 * bouncePx 걸을 때 통통 튀는 높이, stepMs 한 걸음 주기, squash 착지할 때 눌리는 정도,
 * faceDeadzone 이만큼(칸) 이상 좌우로 움직여야 방향을 바꾼다 (제자리 떨림 방지),
 * rankOffsetPx 희귀도 배지가 머리 위로 떠 있는 높이
 */
export const MOTION = {
  unit: { bouncePx: 3, stepMs: 85, squash: 0.08 },
  monster: { bouncePx: 2, stepMs: 70, squash: 0.06 },
  boss: { bouncePx: 3, stepMs: 150, squash: 0.05 },
  faceDeadzone: 0.01,
  rankOffsetPx: 15,
};

/** 희귀도 1~4단계(일반·고급·에픽·전설)의 크기와 색: 흰색, 초록, 보라, 금색. mark: outline 얇은 테두리, aura 빛나는 오라 */
export const RARITY_VIEW = [
  { scale: 1, color: 0xffffff, mark: null },
  { scale: 1.12, color: 0x5fd16b, mark: 'outline' },
  { scale: 1.25, color: 0xb06bff, mark: 'aura' },
  { scale: 1.42, color: COLORS.elite, mark: 'aura' },
  { scale: 1.42, color: 0xff2e4c, mark: 'aura' }, // 6Z-1 신화 (장비만. 소인 희귀도는 4까지)
];
/** 6Z-1 신화 색. dark 이중 테두리 바깥쪽, wave 고유 효과의 도트 충격파 (칸 수, 단계 수, 시간, 동시에 뜨는 수), ghost 무기 잔상 진하기와 사라지는 시간 */
export const MYTHIC_VIEW = {
  color: 0xff2e4c, dark: 0x8f0b1e, gold: 0xffd23f,
  wave: { dots: 22, steps: 6, ms: 340, max: 14, px: 5 },
  ghost: { alpha: 0.6, ms: 260 }, glow: { size: 0.62, alpha: 0.55, beatMs: 210 },
};
export const MYTHIC_CSS = '#ff2e4c';

// 타격 이펙트 등급 1~4. size 크기 배율, layers 링·폭발·베기 겹 수, shake 화면 흔들림 세기
export const VFX_TIERS = [
  { size: 1, layers: 1, particles: 1, bouncePx: 6, shake: 0 },
  { size: 1.35, layers: 2, particles: 1.6, bouncePx: 11, shake: 0.0018 },
  { size: 1.6, layers: 3, particles: 2.2, bouncePx: 14, shake: 0.0026 },
  { size: 1.9, layers: 4, particles: 3, bouncePx: 18, shake: 0.0036 },
];

/**
 * 3~4등급(대장간 장비)에서만 붙는 추가 연출. 인덱스 0 = 3등급, 1 = 4등급
 * hammer: 균열 장판 크기(칸)·유지 시간, 강한 팝업 크기 / mage: 연쇄 폭발 수와 간격
 * pickaxe: 파쇄 섬광 크기와 추가 파편 / sword: 넓은 검기 호 크기 배율과 투명도
 */
export const VFX_TIER_EXTRAS = {
  hammer: [{ crack: 2.6, crackMs: 650, pop: 1.6 }, { crack: 3.4, crackMs: 900, pop: 2.2 }],
  mage: [{ chain: 2, gapMs: 80, spread: 0.7 }, { chain: 3, gapMs: 70, spread: 0.9 }],
  pickaxe: [{ flash: 1.4, debris: 4 }, { flash: 1.9, debris: 7 }],
  sword: [{ arc: 1.5, alpha: 0.55 }, { arc: 1.9, alpha: 0.7 }],
};

/** 동시에 보일 수 있는 이펙트 수 상한 (성능) */
export const VFX_LIMITS = {
  sprites: { ring: 48, puff: 24, slash: 32, star: 64, bolt: 16, crack: 12 },
  particles: 400,
  shakeGapMs: 400,
};

/** 마법사 이펙트. 여럿이 함께 쏴도 눈이 편하도록 옅게 두고, 겹치는 폭발은 합친다 */
export const MAGIC_VFX = {
  puffAlpha: 0.3,
  ringAlpha: 0.35,
  trailAlpha: 0.35,
  trailGapMs: 45,
  merge: { windowMs: 100, radius: 1.2 },
};

const NEUTRAL_VFX = { pickaxe: 0xffe08a, sword: 0xffffff, mage: COLORS.magic, hammer: 0xd9f3ff, chain: 0x8fe3ff };

/** 6B 5속성 색 (data/elements.js의 #hex를 숫자로). lightning2는 번개 보조색 */
const hexOf = (css) => parseInt(css.slice(1), 16);
export const ELEMENT_HEX = Object.fromEntries(Object.values(ELEMENTS).map((e) => [e.id, hexOf(e.color)]));
ELEMENT_HEX.lightning2 = hexOf(ELEMENTS.lightning.color2);

/**
 * 타격 이펙트 속성 색. 물리는 무기 고유 색(곡괭이 노랑·검 흰색·망치 하늘색)을 그대로 쓰고,
 * 나머지 4속성만 덮는다 (6B: 원정 기본 소인이 모두 물리라 전투 화면 색이 한꺼번에 바뀌지 않게)
 */
export const ELEMENT_COLORS = { fire: ELEMENT_HEX.fire, ice: ELEMENT_HEX.ice, lightning: ELEMENT_HEX.lightning, abyss: ELEMENT_HEX.abyss };

/**
 * 6B 속성 상태 표시: 화상 불씨, 빙결 서리 고리, 번개 전격선, 심연 보라 잔상, 화염 소폭발, 빙결 보호막.
 * 몬스터마다 그리는 것은 화상·감속 둘뿐이고 모두 한 Graphics에 그린다
 */
export const ELEMENT_FX = {
  emberEveryMs: 140, emberRisePx: 9, emberAlpha: 0.85,
  frostAlpha: 0.55,
  arcMs: 160, arcJitterPx: 4,
  burstMs: 260, shieldMs: 420,
  afterimageMs: 120, afterimageAlpha: 0.45,
  damageTint: 0.4, // 피해 숫자(보통 글자)를 속성 색 쪽으로 섞는 비율. 강타 노랑·보스 주황은 그대로
};

export const vfxColor = (kind, element) => ELEMENT_COLORS[element] ?? NEUTRAL_VFX[kind];

/** 흰색 글자를 속성 색 쪽으로 k만큼 섞은 CSS 색 (물리·속성 없음은 null) */
export function damageTintCss(element, k = ELEMENT_FX.damageTint) {
  const c = ELEMENT_COLORS[element];
  if (c == null) return null;
  const mix = (sh) => Math.round(255 + (((c >> sh) & 0xff) - 255) * k);
  return `#${[16, 8, 0].map((sh) => mix(sh).toString(16).padStart(2, '0')).join('')}`;
}

export const toWorld = (cell) => (cell + 0.5) * TILE;
export const toCell = (world) => world / TILE - 0.5;
export const cssColor = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

/**
 * 효과음 (view/SoundManager.js). volume은 전체 음량.
 * maxVoices: 동시에 날 수 있는 소리 수, gapMs: 같은 소리 사이 최소 간격 (소인 150명이 동시에 쳐도 찢어지지 않게)
 */
export const SOUND = {
  volume: 0.625, // 6X 설정의 효과음 음량(기본 80%)을 곱한다
  limits: {
    maxVoices: 14,
    defaultGapMs: 60,
    gapMs: { hitPickaxe: 45, hitSword: 60, hitMage: 70, hitHammer: 90, blockBreak: 50, summon: 50, dropPop: 90, dropNice: 120, dropEpic: 700, ventWarn: 150, click: 30 },
  },
};

/**
 * 체험형 대장간 연출 (view/ForgeRitualView.js, MVP 4.5B).
 * hitCooldownMs 모루 연타 간격, revealMs 마지막 두드림 뒤 결과까지, artScale 모루 도트 배율
 */
export const FORGE_VIEW = { hitCooldownMs: 150, revealMs: 420, sparks: 7, artScale: 5 };

/**
 * 6O 획득 칩 (view/LootView.js): 마지막으로 얻은 뒤 ms 동안 보이고 fadeMs에 걸쳐 사라진다.
 * 한 번에 max줄, 화면 폭이 phonePx보다 좁으면 maxPhone줄. fadeMs는 hud.css #loot-hud li.out과 같다
 */
export const LOOT_TOAST = { ms: 2800, fadeMs: 400, max: 5, maxPhone: 3, phonePx: 720 };

/** 6O 코어 빛: 드러난 1×1 코어 뒤의 빛 크기와, 남은 코어가 적을 때 숨은 코어 자리의 희미한 반짝임 */
export const CORE_VIEW = { glowScale: 0.55, shimmerAlpha: 0.32, shimmerMs: 1700 };

/**
 * 전투 맵 카메라 조작 (view/CameraControl.js).
 * dragPx 이만큼 움직이면 탭이 아니라 끌기, openTilePx 처음 보여 줄 한 칸의 최소 화면 크기 (넓은 맵에서 소인이 개미만 해지지 않게),
 * minZoomMul 맵 전체(빈 땅까지) 맞춤 배율 대비 축소 한계, maxZoomMul 덩어리 맞춤 배율 대비 확대 한계,
 * wheelStep 휠 한 칸의 확대 정도, bottomReservePx 맵을 맞출 때 아래쪽 합체 줄 자리로 비워 둘 높이
 */
export const CAMERA_VIEW = { dragPx: 10, openTilePx: 17, minZoomMul: 0.95, maxZoomMul: 5, wheelStep: 0.0015, bottomReservePx: 60, topGapPx: 6 };

/**
 * 보스 토벌전 동력 수정과 그로기 (view/RaidView.js, MVP 4.5C).
 * crystal 수정 색, link 보스로 이어지는 에너지 선 색(도트 dotPx 간격 gapPx, 흐르는 속도 flowPxPerSec),
 * shieldColor 수정이 살아 있는 동안 보스를 감싸는 막, groggyStars 그로기 별 수, shardChunks 페이즈 파편 뭉치 수(화면 표시만)
 */
export const RAID_VIEW = {
  crystal: 0x5fe8ff, link: 0x7ff3ff, dotPx: 6, gapPx: 6, flowPxPerSec: 60,
  shieldColor: 0x5fe8ff, groggyColor: 0xffd75e, groggyStars: 4, shardChunks: 10, riseMs: 420,
};

/**
 * 6G 보스 패턴 그림 (view/bossShapes.js, BossPatternView.js).
 * safe 도넛 안전지대, pullLines 중력 흡인선 수, laserMs·sweepMs·ringMs 섬광 시간, leapPx 도약 높이, phase2 2페이즈 오라 색
 */
export const BOSS_VIEW = {
  laser: 0xff4fa3, frost: 0x8fd8ff, safe: 0x7dff9a, web: 0xe8e4d8, gravity: 0xb57bff, link: 0x8fe8ff,
  shell: 0x8d8474, shellLight: 0xc4b8a2, shellHit: 0xa99f8b, shellDark: 0x3f3930, shellPlates: 12, shellFlashMs: 70,
  pullLines: 20, laserMs: 260, sweepMs: 320, ringMs: 320, leapPx: 54, phase2: 0xff3b3b,
};

/**
 * 심연 탐사 화면 (MVP 5A).
 * biomes: Act별 땅 색 (1 석회 동굴, 2 수정 심층, 3 화산 심연과 그 너머)
 * fogExplored: 지나온 곳(안개 1)의 어둡기, zoomCells: 화면 짧은 변에 보이는 칸 수
 */
export const ABYSS_VIEW = {
  topPad: { wide: 3, tall: 6 }, // 6Y 지표 근처에서 화면 위에 남길 줄 수 (세로 화면은 위쪽 HUD에 캠프가 가리지 않게)
  biomes: {
    1: { bg: 0x1d1a22, floor: 0x2a2530, rock: { base: 0x9a8f7e, light: 0xc4b8a2, dark: 0x6b6254 }, hard: { base: 0x6f6878, light: 0x8f88a0, dark: 0x45404f } },
    2: { bg: 0x141a2a, floor: 0x1c2438, rock: { base: 0x5a6f9a, light: 0x87a0cc, dark: 0x3a4a6c }, hard: { base: 0x3f4d72, light: 0x5d6d96, dark: 0x262f4a } },
    3: { bg: 0x1f1012, floor: 0x2c1416, rock: { base: 0x7a4a3e, light: 0xa36652, dark: 0x4f2c26 }, hard: { base: 0x4a2b2e, light: 0x6b3d40, dark: 0x2a1618 } },
  },
  // 6D 지형 타일 (그림이 있을 때만). 바닥은 어둡게 눌러 영웅·몬스터가 도드라지게, 암석은 Act 색을 옅게 입힌다
  tiles: {
    floorTint: { 1: 0x8e8c98, 2: 0x9a9ab0, 3: 0xb09aa4, dimension: 0x8c8c98 },
    bossFloorTint: 0xb07482, // 보스방 바닥: 같은 바닥에 붉은 기운
    rockTint: { 1: 0xffffff, 2: 0xb4c8f4, 3: 0xf0ac9c },
    debris: { 1: [0x66707a, 0x8e99a2, 0x3c434b], 2: [0x4a5a86, 0x7a90c4, 0x2b3757], 3: [0x6a4a48, 0x96706a, 0x3a2626] },
  },
  sparkle: { everyMs: 1900, ms: 420, gold: 0xfff0b0, crystal: 0xe8ffff },
  gold: { base: 0xe0a93a, light: 0xffe08a, dark: 0x9a6a1c },
  crystal: { base: 0x5fe8ff, light: 0xe8ffff, dark: 0x2a8fa8 },
  gate: { base: 0x8a2be2, light: 0xd28cff, dark: 0x4a1680 },
  wall: { base: 0x2b2730, light: 0x3d3844, dark: 0x16131a },
  arena: 0x3a2030,
  fogExplored: 0.62,
  zoomCells: 13,
  zoom: { min: 0.8, max: 2.6 },
  cameraLerp: 0.14,
  heroScale: 1.45,
  monsterScale: 1.2,
  bossScale: 2.2,
  telegraph: 0xff3b1f,
  // 6B 5속성 색 + 옛 id(몬스터 탄 등에서 남은 것) 호환
  elements: {
    physical: ELEMENT_HEX.physical, fire: ELEMENT_HEX.fire, ice: ELEMENT_HEX.ice, lightning: ELEMENT_HEX.lightning2, abyss: ELEMENT_HEX.abyss,
    neutral: 0xffe08a, earth: 0xd9a066, arcane: 0xb57bff, void: 0x9d6bff,
  },
  // 6A 스킬 확장팩 연출. [무기] 스킬은 손에 든 무기 그림을 쓴다 (weaponSpriteMapper.weaponSkin). ~Px: 무기 그림의 크기, cloneRest: 분신이 쉴 때 세운 각도
  skills6a: {
    weaponTool: { rustyPick: 'pickaxe', minerDrill: 'pickaxe', boneBlade: 'sword', emberStaff: 'mage', quakeMaul: 'hammer', crystalSpear: 'sword', voidEdge: 'sword', crimsonStaff: 'mage' },
    cloneAura: 0x9fd8ff, cloneAlpha: 0.75, cloneSwingMs: 160, clonePx: 36, cloneRest: 0.7, sawPx: 36, sawSpinPerSec: 14,
    throwPx: 36, throwSpinPerSec: 16,
    afterimageMs: 80, afterimageAlpha: 0.55, afterimageTint: 0xbfe9ff,
    boltMs: 180, boltJitterPx: 7, boltWidth: 3, boltCore: 0xffffff,
    meteorWarn: 0xff8a3d, burn: 0xff5a1f, burnAlpha: 0.28,
    beamMs: 220, beam: 0xc79bff, vortex: 0x7fb0ff, vortexMs: 380, shatter: 0xfff0c0,
  },
  // 지도 창: 1칸 = cellPx 픽셀
  minimap: {
    cellPx: 5, unseen: '#0b0a0e', empty: '#3d3646', rock: '#6b6254', hard: '#45404f', gold: '#ffd23f', crystal: '#5fe8ff',
    gate: '#d28cff', wall: '#16131a', arena: '#7a2840', hero: '#ffffff', explored: 0.55,
  },
  // 7F 화면 오른쪽 위 미니맵. cellPx 캔버스 한 칸(px), refreshMs 다시 그리는 간격, markCells 점 크기(칸), tickAt 바라보는 눈금 거리(칸)
  hudMinimap: {
    cellPx: 6, refreshMs: 170, blinkMs: 340, blinkAlpha: 0.25, exploredAlpha: 0.7, edge: 'rgb(8 10 16 / 0.85)', edgePx: 2, tickAt: 2,
    tiles: { empty: '#6a6d7c', rock: '#2c3b69', gold: '#ffc93f', crystal: '#4fe0d0', boss: '#d8323f', wall: '#161d35', safe: '#b98a42' },
    marks: {
      chest: '#ffd23f', merchant: '#5fe08a', portal: '#c06bff', note: '#7fd4ff', gate: '#3f8bff', vein: '#4fe0d0', boss: '#ff2e3f', monster: '#ff9340',
      hero: '#ffffff', heroDim: '#5ff0ff', tick: '#5ff0ff',
    },
    markCells: { base: 1.7, monster: 1.1, boss: 3, hero: 2, heroSmall: 1.6, tick: 0.9 },
  },
  monsters: {
    mimic: 0x9a5a34, glowJelly: 0x5fe8ff, frostWolf: 0x9fd0f0, ancientEye: 0xd86a4a, flameScorpion: 0xe0562c, voidMoth: 0x9d6bff, // 7G
    oreSlime: 0x8fd16b, sonicBat: 0x8a6bd1, caveMole: 0xa0704a, crystalSpider: 0x6be0ff,
    frostSpirit: 0xc8f2ff, lavaImp: 0xff6a3d, fossilGolem: 0xb8a98a, abyssWraith: 0x9d6bff,
    // 7F 원정에서 내려온 종의 탄과 보스 펫의 탄
    caveShroom: 0xb06be0, emberLizard: 0xff7a2d, shieldDrone: 0x4fe3ff, crystalQueen: 0x8fe8ff, crystalMirror: 0xb8f4ff, voidDevourer: 0x9d6bff,
  },
  // 보스 도트 (5B: 원정 골렘·수호자에 색만 입히던 것을 Act 보스·히든 보스 전용 도트로 바꿈)
  bosses: {
    caveLord: { body: 0x8a7a62, light: 0xb8a684, dark: 0x5a4c3a, eye: 0xffb347, ore: 0xe0a93a },
    crystalQueen: { body: 0x4a6fa8, light: 0x8fe8ff, dark: 0x2a3e66, eye: 0xff4fd8, ore: 0xe8ffff },
    abyssColossus: { body: 0x5a2a2a, light: 0x8a4a3e, dark: 0x2f1414, eye: 0xff7a3d, ore: 0xffd23f },
    voidDevourer: { body: 0x3a1f66, light: 0x9d6bff, dark: 0x1c0d38, eye: 0xff4fd8, ore: 0xe8d8ff },
    crystalMirror: { body: 0x7ad8ff, light: 0xe8ffff, dark: 0x2a8fa8, eye: 0xffffff, ore: 0xb57bff },
    abyssalSmith: { body: 0x4a3a36, light: 0x7a6a60, dark: 0x241a18, eye: 0xff7a3d, ore: 0xffb347 },
  },
  bossTextureScale: 1.15, // 34~36도트 보스의 표시 배율 (radius 1 기준)
  // 상자 (닫힘·열림 도트). 정식 그림을 못 읽었을 때 쓴다
  chests: {
    normal: { wood: 0x45342a, light: 0x5e4838, band: 0x41474d, lock: 0x767f80 },
    golden: { wood: 0x785627, light: 0xc9a564, band: 0x4a3318, lock: 0xc52d38 },
    abyss: { wood: 0x3a1f66, light: 0x9d6bff, band: 0x1c0d38, lock: 0x5fe8ff },
    secret: { wood: 0x7f1a30, light: 0xe2b04a, band: 0x785627, lock: 0xffe9a6 }, // 7G 숨은 마을
  },
  chestArt: { normal: 'chest_normal', golden: 'chest_gold', abyss: 'chest-abyss', secret: 'chest_secret' },
  /**
   * 6Y 상자 둘레의 픽셀 십자 별. 빛 번짐은 쓰지 않는다
   * at: 상자 발치에서의 자리(px)와 팔 길이(도트), beat: 별마다 다른 박자(ms), onMs: 켜져 있는 시간
   */
  chestSpark: {
    dot: 1, onMs: 520,
    normal: { colors: [0xb9c2c4], alpha: 0.5, stars: [{ at: [9, -24], arm: 1, beat: 3100 }] },
    golden: { colors: [0xffe28a, 0xffffff], alpha: 1, stars: [{ at: [-14, -21], arm: 2, beat: 1500 }, { at: [14, -26], arm: 2, beat: 1970 }, { at: [16, -6], arm: 1, beat: 1230 }] },
    abyss: { colors: [0xd9b8ff, 0xffffff], alpha: 1, stars: [{ at: [-14, -21], arm: 2, beat: 1500 }, { at: [14, -26], arm: 2, beat: 1970 }, { at: [16, -6], arm: 1, beat: 1230 }] },
    secret: { colors: [0xffd23f, 0xffffff], alpha: 1, stars: [{ at: [-15, -22], arm: 2, beat: 1300 }, { at: [15, -27], arm: 2, beat: 1710 }, { at: [17, -6], arm: 1, beat: 1130 }, { at: [-17, -5], arm: 1, beat: 1490 }] },
  },
  /** 상자를 열 때 튀는 파편: 재질(EffectsView 파티클)과 수 */
  chestBurst: { normal: { key: 'rock', count: 8 }, golden: { key: 'goldShard', count: 34 }, abyss: { key: 'powerCrystal', count: 26 }, secret: { key: 'goldShard', count: 54 } },
  merchant: { robe: 0x3f7a5a, robeLight: 0x5fa87a, hood: 0x2a4a3a, skin: 0xf2c79a, pack: 0x8a5a32, lamp: 0xffd23f },
  // 포탈: 들어가는 차원 포탈(보라), 아레나 후퇴(파랑), 처치 뒤 복귀(금)
  portals: { portal: 0xb57bff, retreat: 0x5fb8ff, exit: 0xffd23f, spinMs: 2400, pulseMs: 700, scale: 1.6, sheetTint: { retreat: 0x9fd4ff, exit: 0xffe08a } },
  lava: 0xff5a1f,
  charge: 0xff3b1f,
  mirrorShield: 0x8fe8ff,
  // 원거리 탄 색 (일반 몬스터 색이 없을 때): 히든 보스·반사 수정
  shots: { voidDevourer: 0xb57bff, crystalMirror: 0x8fe8ff, mirrorCrystal: 0xe8ffff, venom: 0x9be04a, crystalQueen: 0x8fe8ff, abyssalSmith: 0xff7a3d },
  // 지도 창 아이콘 색
  minimapVillage: { iconPx: 17, text: '#ffcf8a', shadow: '#0b0a0e' }, // 6M 석판·이정표·마을 아이콘 크기(캔버스 px)
  minimapObjects: { chest: '#ffd23f', chestOpened: '#6b6254', merchant: '#7fe3b0', portal: '#d28cff', portalUsed: '#4a3a5a' },
  // 5C 동행 펫: 몬스터 도트를 작게 쓰고 아군 오라(청록)를 깐다. downAlpha: 골렘이 쓰러져 부활을 기다릴 때
  pets: {
    boss: { ring: 0xffc93f, ring2: 0xb06bff, ringPx: 13, scale: 0.95 }, // 7F 보스 펫 발밑의 금빛·보라 고리
    scale: 0.85, aura: 0x5fffd0, auraAlpha: 0.32, auraScale: 1.25, downAlpha: 0.35, shotScale: 1.3, bar: 0x5fffd0,
    laser: { core: 0xf0e0ff, glow: 0xc06bff, len: 16 }, poison: 0x9be05a, // 7F 수호자의 관통 레이저, 동굴 군주의 독탄
  },
  // 5C 초음파 박쥐 펄스: 퍼지는 고리와 드러난 위치 표시 색
  // 5B 핫픽스: 채굴 대상 4모서리 조준 브래킷 (맥동), 가상 조이스틱 데드존(반경 비율)
  // 6B: 얇은 반투명 픽셀 코너 가이드. 대상 칸이 바뀌면 followMs 동안 미끄러지듯 따라간다
  mineBracket: { color: 0xfff0b0, shadow: 0x000000, arm: 5, thick: 1, pulseMs: 640, pulsePx: 1, alpha: 0.6, followMs: 70, fadeMs: 90 },
  // 6F 영웅 발밑의 바라보는 방향 화살표: radius 몸 중심에서 거리(px), squash 세로 납작하게(바닥에 누운 느낌), turnMs 방향이 따라 도는 시간
  aimMarker: { tip: 0xffd23f, wing: 0x5fe8ff, shadow: 0x10141f, alpha: 0.78, radius: 26, footY: 5, squash: 0.82, turnMs: 60, pulseMs: 520, pulsePx: 1.5 },
  stickDeadzone: 0.1,
  actionDedupMs: 180, // 6B: 같은 동작이 다른 입력 경로(키보드·버튼 접근성 click)로 이 시간 안에 또 오면 무시
  board: { dragPx: 6, shakeMs: 420, holdMs: 220, edgePx: 56, edgeStep: 9 }, // 6소켓 보드: 이만큼 끌면 드래그, 거부 흔들기 길이, 손가락은 이만큼 누르면 집힘, 끌다가 가장자리에 닿으면 화면을 미는 폭과 속도
  pulse: { ring: 0xb9a6ff, marks: { tablet: 0x7fe8ff, signpost: 0xffb347, chest: 0xffd23f, vein: 0x5fe8ff, merchant: 0x7fe3b0, portal: 0xd28cff, exit: 0xffd23f, retreat: 0x5fb8ff, secret: 0xffd98a } },
  /** 7G 깨진 틈: line 늘 보이는 실금, 그 위로 everyMs마다 glowMs 동안 따뜻한 빛과 티끌이 샌다. dust 티끌 수, drift 떠가는 거리(px) */
  secretCrack: { line: 0x9a8f86, lineAlpha: 0.3, dark: 0x05060a, glow: 0xffb35c, glowAlpha: 0.2, everyMs: 3400, glowMs: 1500, dust: 5, drift: 30, dustAlpha: 0.75 },
  captureBanner: 0x5fffd0,
};

/** 5C 원정 [심연 영웅 소환]: 1.35배 도트, 금·청록 오라, 작은 체력 막대 */
export const ABYSS_HERO_VIEW = {
  scale: 1.35, aura: 0xffd23f, auraInner: 0x5fffd0, auraAlpha: 0.4, bar: 0xffd23f, warpColor: 0x5fffd0, skillColor: 0xffd23f,
};

/**
 * 그래픽 품질 (MVP 6C, settings.graphicsQuality).
 * particles 파티클 수 배율, damagePool 피해 숫자 글자 수, sprites 타격 이미지 풀 배율, ambient 배경 불씨·반짝임 배율, glow 오라 맥동·번쩍이는 빛,
 * beamLayers 희귀 드롭 빛기둥 겹 수 (6K), debris 화면에 한꺼번에 사는 파편·먼지·번쩍임 최대 수 (7B)
 */
export const GRAPHICS = {
  high: { name: '높음', debris: 220, particles: 1, damagePool: DAMAGE_TEXT.pool, sprites: 1, ambient: 1, glow: true, beamLayers: 3 },
  medium: { name: '보통', debris: 130, particles: 0.55, damagePool: 35, sprites: 0.75, ambient: 0.5, glow: true, beamLayers: 2 },
  low: { name: '낮음', debris: 60, particles: 0.2, damagePool: 18, sprites: 0.5, ambient: 0, glow: false, beamLayers: 1 },
};

/** 6W 일회성 집결 핑 연출. holdMs까지 또렷하고 fadeMs에 완전히 사라진다. 파동은 ringDelaysMs마다 하나씩 퍼진다 */
export const RALLY_VIEW = { fadeMs: 2200, holdMs: 500, dropPx: 46, dropMs: 320, ringMs: 1100, ringDelaysMs: [0, 420, 840], ringScale: [0.15, 1.2] };

/**
 * 정식 2프레임 그림 (MVP 6C, view/assetLoader.js). 숫자는 몸 높이(월드 px, 1칸 = 32).
 * footRatio 칸 중심에서 발까지의 비율, actUntil 휘두르기가 이만큼 남을 때까지 행동 프레임,
 * bossActMs 보스가 행동 프레임을 유지하는 시간, breathe 서 있는 보스가 숨 쉬는 정도
 */
export const SPRITE_VIEW = {
  unit: { pickaxe: 35, sword: 38, mage: 38, hammer: 41 },
  hero: 46,
  boss: { golem: 104, guardian: 124 },
  abyssBoss: 92, // radius 1 기준
  // 6D 심연 일반 몬스터와 오브젝트. 펫은 몬스터 높이 × petMul
  abyssMonster: { oreSlime: 26, sonicBat: 26, caveMole: 31, crystalSpider: 27, frostSpirit: 38, lavaImp: 38, fossilGolem: 44, abyssWraith: 42, mirrorCrystal: 44 },
  petMul: 0.74,
  bossPetBase: 44, bossPetMul: 0.86, // 7F 보스 펫: 가장 큰 일반 몬스터 높이 × 0.86
  abyssObject: { chest_normal: 26, chest_gold: 29, chest_secret: 34, 'chest-abyss': 32, merchant: 46, portal: 58 },
  // 6D 원정 잡몹과 포탑·동력 수정·집결 깃발
  mob: {
    mite: 24, beetle: 31, gravelCrab: 30, caveShroom: 31, icicleHare: 31, frostCrab: 34,
    gearBug: 27, shieldDrone: 30, emberLizard: 27, magmaSnail: 35,
    mimic: 34, mimicClosed: 26, glowJelly: 32, frostWolf: 31, ancientEye: 33, flameScorpion: 33, voidMoth: 34, // 7G (mimicClosed는 일반 상자와 같은 크기)
  },
  expObject: { turret: 38, powerCrystal: 42, rallyFlag: 44 },
  crystalFrameMs: 520, flagFrameMs: 260, turretFireMs: 220,
  portalFrameMs: 420, waveMs: 700, waveEveryMs: 2600,
  footRatio: 0.42, actUntil: 0.2, bossActMs: 380, breathe: 0.018, breatheMs: 520,
};

/**
 * 6L 빈손 몸통에서 무기를 쥔 손의 자리 (64×64 프레임 안의 도트 좌표, 오른쪽을 볼 때). 그림을 바꾸면 여기만 고친다
 * idle 대기 프레임, act 행동 프레임의 주먹 한가운데 (6N: 도트를 찍어 보며 1:1로 맞췄다)
 * fingers: 손잡이를 감은 손가락 수. 몸집이 크면 4(주먹 10도트), 아니면 3(8도트). 주먹 그림은 view/handArt.js
 */
export const HANDS = {
  unit_base_miner: { idle: [45, 48], act: [55, 32], fingers: 4 },
  unit_base_knight: { idle: [43, 48], act: [54, 34], fingers: 3 },
  unit_base_wizard: { idle: [43, 51], act: [55, 35], fingers: 3 },
  unit_base_warrior: { idle: [47, 49], act: [57, 29], fingers: 4 },
  abyss_base_novice: { idle: [43, 48], act: [55, 36], fingers: 3 },
  abyss_base_knight: { idle: [47, 49], act: [54, 37], fingers: 3 },
  abyss_base_mage: { idle: [45, 50], act: [56, 35], fingers: 3 },
  abyss_base_breaker: { idle: [47, 49], act: [57, 33], fingers: 4 },
  abyss_base_void: { idle: [46, 48], act: [58, 37], fingers: 3 },
};
/**
 * 손에 든 무기. 각도는 손목 회전(라디안): 0이면 그림처럼 오른쪽 위 45도, -0.785면 똑바로 선다. 더 작으면 등 뒤로 눕는다
 * grip: 그림에서 손이 쥐는 자리(비율). 실제로는 이 근처 손잡이의 한가운데를 build-assets.mjs가 찾아 manifest에 적은 값을 쓴다
 * size: 무기 그림 한 변 ÷ 몸 높이, head: 손에서 무기 머리까지(그림 폭의 배수)
 * 6Q 각도는 컷마다 하나씩이고 사이를 잇지 않는다: idle 어깨 옆에 세움, walk 걸음 두 컷, ready 머리 위로 치켜들어 뒤로 젖힘, strike 맞는 순간
 * front: 몸 앞에 그리는 컷 (나머지는 몸 뒤)
 */
export const HELD = {
  pickaxe: { grip: [0.25, 0.75], size: 0.65, head: 0.72, idle: -0.12, walk: [-0.24, 0], lift: -0.6, ready: -1.5, swing: -0.35, strike: 0.85, follow: 1.35, front: ['idle', 'walk0', 'walk1'] },
  sword: { grip: [0.2, 0.8], size: 0.7, head: 0.85, idle: -0.45, walk: [-0.57, -0.33], lift: -0.8, ready: -1.55, swing: -0.3, strike: 0.9, follow: 1.45, front: ['idle', 'walk0', 'walk1'] },
  mage: { grip: [0.25, 0.75], size: 0.68, head: 0.72, idle: -0.45, walk: [-0.56, -0.34], lift: -0.7, ready: -1.15, swing: -0.4, strike: 0.5, follow: 0.7, front: ['idle', 'walk0', 'walk1'] },
  hammer: { grip: [0.23, 0.77], size: 0.7, head: 0.66, idle: -0.12, walk: [-0.24, 0], lift: -0.65, ready: -1.6, swing: -0.4, strike: 0.9, follow: 1.4, front: ['idle', 'walk0', 'walk1'] },
};

/**
 * 6U 무기를 든 팔을 몸 그림에서 떼어 내는 자리 (64×64 프레임 안의 도트 좌표). 어깨 → 팔꿈치 → 손(HANDS)으로 이어진다
 * shoulder 어깨 관절, bend 어깨에서 손까지 중 팔꿈치가 있는 곳(0~1)
 * wide: 어깨→손 축에서 팔로 볼 폭 [바깥·위쪽, 안쪽·아래쪽]
 */
export const ARMS = {
  unit_base_miner: { idle: { shoulder: [43, 39], bend: 0.5, wide: [5, 2] }, act: { shoulder: [45, 38], bend: 0.45, wide: [6, 5] } },
  unit_base_knight: { idle: { shoulder: [42, 38], bend: 0.5, wide: [4, 2] }, act: { shoulder: [42, 38], bend: 0.45, wide: [4, 5] } },
  unit_base_wizard: { idle: { shoulder: [41, 40], bend: 0.55, wide: [6, 2] }, act: { shoulder: [43, 39], bend: 0.5, wide: [4, 9] } },
  unit_base_warrior: { idle: { shoulder: [44, 36], bend: 0.5, wide: [6, 3] }, act: { shoulder: [44, 35], bend: 0.45, wide: [5, 5] } },
  abyss_base_novice: { idle: { shoulder: [41, 39], bend: 0.5, wide: [5, 2] }, act: { shoulder: [41, 37], bend: 0.45, wide: [3, 5] } },
  abyss_base_knight: { idle: { shoulder: [44, 36], bend: 0.5, wide: [6, 2] }, act: { shoulder: [43, 37], bend: 0.45, wide: [4, 5] } },
  abyss_base_mage: { idle: { shoulder: [41, 38], bend: 0.55, wide: [6, 2] }, act: { shoulder: [43, 38], bend: 0.5, wide: [4, 7] } },
  abyss_base_breaker: { idle: { shoulder: [43, 32], bend: 0.5, wide: [6, 3] }, act: { shoulder: [47, 31], bend: 0.4, wide: [8, 5] } },
  abyss_base_void: { idle: { shoulder: [44, 37], bend: 0.5, wide: [5, 2] }, act: { shoulder: [47, 36], bend: 0.45, wide: [4, 6] } },
};

/** 6U 컷마다 어깨와 팔꿈치를 그림에서 얼마나 돌릴지 (라디안, 음수가 위로). 무기 각도(HELD)와 같은 순서로 이어진다 */
export const ARM_SNAP = {
  idle: [0, -0.45], walk0: [0.14, -0.4], walk1: [-0.14, -0.55],
  lift: [-0.3, -0.2], ready: [-0.75, 0.1], swing: [-0.45, 0.05], strike: [0.2, 0.05], follow: [0.6, 0.15],
};
/** 지팡이는 내려치지 않고 앞으로 내민다 */
export const ARM_SNAP_MAGE = { strike: [0.05, 0], follow: [0.15, 0.05] };
/**
 * 6Q 컷마다 몸 전체(몸통·무기·주먹 한 덩어리)에 똑같이 거는 변형. frame 시트 프레임, tilt 기울기(라디안, 앞이 +),
 * push 앞으로 나가는 정도(1이 타격 돌진 거리), lift 뜨는 높이(몸 도트), sx·sy 눌림
 */
export const BODY_SNAP = {
  idle: { frame: 0, tilt: 0, push: 0, lift: 0, sx: 1, sy: 1 },
  walk0: { frame: 0, tilt: 0, push: 0, lift: 0, sx: 1.03, sy: 0.97 },
  walk1: { frame: 0, tilt: 0.03, push: 0, lift: 2, sx: 1, sy: 1 },
  lift: { frame: 1, tilt: -0.08, push: -0.15, lift: 0, sx: 1, sy: 1 },
  ready: { frame: 1, tilt: -0.16, push: -0.35, lift: 0, sx: 1.04, sy: 0.96 },
  swing: { frame: 1, tilt: 0, push: 0.45, lift: 1, sx: 0.98, sy: 1.03 },
  strike: { frame: 1, tilt: 0.1, push: 1, lift: 0, sx: 1.05, sy: 0.96 },
  follow: { frame: 1, tilt: 0.15, push: 0.7, lift: 0, sx: 1.03, sy: 0.96 },
};
/**
 * 컷을 바꾸는 때. s는 맞은 순간 1 → 동작 끝 0
 * strikeUntil: 맞은 뒤 타격 컷을 붙잡는 비율(hit-hold), arcUntil: 베기 잔상이 보이는 비율,
 * castReady·castStrike: 준비 시간 없이 때리는 심연 영웅이 젖힘·타격 컷을 끝내는 때
 * walkMs·idleMs: 걸음과 숨 쉬기 두 컷의 길이, idleDip: 숨 쉴 때 낮아지는 키
 * arc*: 잔상의 길이(라디안)·가장 두꺼운 곳(도트)·투명도
 */
export const SWING = {
  liftUntil: 0.25, readyUntil: 0.72, // 원정: 다음 타격 직전 0 → 1에서 들기, 젖히기, 나머지는 내려치는 중
  strikeUntil: 0.38, arcUntil: 0.3, followUntil: 0.75,
  castReady: 0.22, castSwing: 0.34, castStrike: 0.6, castArc: 0.52, castFollow: 0.86,
  walkMs: 130, idleMs: 620, idleDip: 0.982,
  arcSpan: 1.35, arcDots: 3, arcAlpha: 0.75,
  loop: [['idle', 700], ['dip', 620], ['idle', 700], ['dip', 420], ['lift', 90], ['ready', 200], ['swing', 60], ['arc', 80], ['strike', 60], ['follow', 150], ['lift', 80]], // 페이퍼돌이 되풀이하는 컷과 ms
};
/** 6L 강화 광채(steps: +5, +8부터)와 방어구 보호 링. armor: 방어구 id → 테마 색 */
export const GEAR_GLOW = {
  steps: [5, 8], gold: 0xffd23f, beatMs: 260,
  ringMs: 420, ringWidth: 0.95, ringSquash: 0.38, ringAlpha: 0.42,
  armor: {
    armor_leather_vest: 0xd09a5c, armor_quarry_plate: 0xb9c2cc, armor_frost_cloak: 0x8fe3ff, armor_clockwork_mail: 0xffc861,
    armor_obsidian_plate: 0xff7a3d, armor_abyss_robe: 0xb06bff, armor_golem_fortress: 0xe0b25a, armor_guardian_plate: 0x7ff0e0,
  },
};

/** 타이틀·로비 배경의 불씨와 수정 반짝임 (view/AmbientFx.js) */
export const AMBIENT = {
  fps: 30, embers: 46, sparkles: 18, lobbyMul: 0.4,
  emberColors: ['#ffb347', '#ff7a3d', '#ffd75e'], sparkleColors: ['#8ff5ff', '#c79bff', '#ffffff'],
};

/**
 * 6M 숨겨진 마을과 석판. size: 그림 높이(칸), floorTint: 안전 구역 바닥에 입히는 따뜻한 색
 * light: 모닥불 빛 (반지름 칸, 겹 수와 겹마다 투명도, 일렁임, 구워 둘 그림 크기 px), bubble: 가까이 가면 뜨는 말풍선
 */
export const VILLAGE_VIEW = {
  size: { campfire: 1.7, tent: 2.7, tablet: 1.7, spring: 2.1, elder: 1.55, scholar: 1.55, keeper: 1.55, signpost: 1.7, guide: 1.55, torch: 1.25,
    anvil: 1.6, compass: 1.8, furnace: 1.7, smith: 1.7, supply: 1.4, gate: 2.4 },
  floorTint: 0xe8b98a,
  light: { color: 0xff9a3d, radius: 8.5, layers: 6, alpha: 0.05, flicker: 0.07, texture: 256 },
  tabletGlow: 0x5fe8ff, springGlow: 0x7fd8ff, refugeGlow: 0xffc35a,
  bubble: { near: 2.6, fill: 0xfff3d6, line: 0x3a2a1c, w: 26, h: 16 },
};

/** 6Y 0m 캠프: 바닥 색, 돌길, 횃불 도트와 빛, 차원문 색과 이동 연출 */
export const CAMP_VIEW = {
  floorTint: 0xd8c0a0, pathTint: 0xc9bda8,
  /** 지표 위쪽: 캠프를 감싸는 바위 지붕. 줄마다 어두워지고 그 위는 검다 */
  roof: { halfW: 11, tints: [0x6f6a66, 0x4a4746, 0x292828, 0x131313], coverRows: 30 },
  path: { stone: 0x7d8a8f, light: 0x9aa7a8, dark: 0x59656b, gap: 0x343c42 },
  torch: { post: 0x5e4838, band: 0x41474d, flame: [0xff7a3d, 0xffb347, 0xfff0a6], frameMs: 150, light: 3.2 },
  gate: { tint: 0x8fc4ff, height: 68, hitHalfW: 30, hitH: 76 }, // hit: 누르는 자리 (발치에서)
  warp: { color: 0x4aa8ff, light: 0xbfe4ff, ms: 420, columnW: 26, columnH: 150, shards: 22 },
};

/** 7E-1 진동 길이(ms) */
export const HAPTICS = { anvil: 15, core: 20, grade: 30, mythic: 30 };

/** 7E-1 맥락형 안내 (view/tutorialOverlay.js). gapPx 가리킨 것과 칩 사이, edgePx 화면 끝 여백, ringPx 테두리가 밖으로 나가는 폭, aimPx 암석 위 표시 크기 */
export const GUIDE_VIEW = { gapPx: 12, edgePx: 8, ringPx: 5, aimPx: 58 };

/** 7E-1 결과 창 딜 기여도 막대 색 (병종은 WEAPON_COLORS) */
export const SHARE_COLORS = { basic: '#e2b65a', q: '#6fb8ff', e: '#c58bff', pet: '#5fffd0', hero: '#ffd23f' };

/** 로비 알림에 이름을 적는 보상의 최대 가짓수 */
export const REWARD_NOTICE_MAX = 4;

/** 전투 알림 칩 (view/pickToast.js, 7E-1부터 모든 전투 알림). gapPx 상단 줄과의 틈, widthPx 칩의 최대 폭(hud.css .pick-toasts와 같게) */
export const PICK_TOAST = { ttlMs: 1900, max: 2, gapPx: 6, widthPx: 190 };

/**
 * 7B 블록 타격·파괴 파편 (view/debrisPool.js). 크기 px, 속도 px/초, lift 위로 솟는 속도, spin 회전 라디안/초 폭.
 * break 보통 블록, core 코어·정예 둥지. accents 테마·광맥마다 섞이는 빛나는 조각 색 (지형 색 자체는 EXP_TILE_VIEW.debris)
 */
export const DEBRIS_VIEW = {
  gravity: 620, bounce: 0.42, groundDrag: 0.55, flashMs: 60, zoomBoost: { at: 0.9, max: 1.7 },
  chunk: {
    big: { size: [10, 14], speed: [35, 80], lift: [130, 180], spin: 10, lifeMs: [620, 780] },
    mid: { size: [6, 9], speed: [50, 115], lift: [120, 200], spin: 16, lifeMs: [520, 700] },
    small: { size: [3, 5], speed: [70, 160], lift: [90, 190], spin: 24, lifeMs: [360, 560] },
  },
  accentChance: { big: 0, mid: 0.2, small: 0.5 },
  crumb: { count: [3, 5], arc: 1.9, size: [2.5, 5], speed: [45, 130], lift: [60, 130], lifeMs: [220, 380] },
  puff: { count: [3, 4], size: [14, 22], speed: [40, 80], lifeMs: [280, 460] },
  break: { big: [2, 3], mid: [3, 4], small: [4, 5] },
  core: { big: [4, 6], mid: [7, 8], small: [7, 10] },
  coreShake: { ms: 160, power: 0.006 },
  accents: {
    rock: [0xd8d2c4], ice: [0xffffff, 0xd8f6ff], machine: [0xff9a3c, 0xffd06a], volcano: [0xff3b1f, 0xff8a3d],
    relic: [0xffe27a, 0xc58bff], powerCrystal: [0xe8ffff, 0xc58bff], core: [0xffe27a, 0xff8a3d], boulder: [0xffc04a, 0xfff2b8],
    rock1: [0xd8d2c4], rock2: [0xbfe6ff, 0xffffff], rock3: [0xff3b1f, 0xff8a3d],
  },
  boulder: [0x9a8f8a, 0x5f5862, 0xb9ada0],
};

/** 6Z 딜 측정: 등급 색, 거암 그림(128px → 칸 수)과 맞을 때 흔들림, 승급·종료 연출 */
export const DPS_VIEW = {
  grades: { D: '#9aa6bd', C: '#7fe08a', B: '#6fb4ff', A: '#c58bff', S: '#ffc857', SS: '#ff8a4a', SSS: '#ff5a7a' },
  boulder: {
    cells: 5, shakePx: 2, bigShakePx: 4, shakeMs: 90, shadow: 0.34,
    bigHit: { ratio: 0.6, gapMs: 420, warmupMs: 1200, flashMs: 60 }, // 지금까지 최고 한 방의 ratio배가 넘으면 크게 번쩍이고 움찔한다
    energy: { from: 2, alpha: 0.13, ms: 900, colors: [0xffc04a, 0xffc04a, 0xffc04a, 0xffa03a, 0xff8a3a, 0xff6a3a, 0xff4a4a] }, // 등급별 금 속 빛
  },
  gradeBurst: { counts: { big: [6, 8], mid: [8, 10], small: [6, 10] }, power: 2, spread: [30, 78], scale: 1.6, puffs: [10, 12] },
  viewCells: { expedition: 13, abyss: 14 }, minZoom: 0.6, // 처음에 거암 둘레로 보여 줄 칸 수
  followHero: 0.3, // 심연: 카메라가 거암 가운데에서 영웅 쪽으로 치우치는 정도
  gradeShake: { ms: 420, power: 0.011 },
  // 측정 끝: 달아오르며 연달아 터지다가(gapsMs 간격, 점점 빨라진다) 마지막에 통째로 산산조각 난다
  finale: {
    gapsMs: [0, 190, 170, 150, 130, 110, 95, 80, 70, 60, 50], pop: { counts: { big: [1, 2], mid: [3, 4], small: [4, 6] }, power: 1.7, spread: [0, 14], scale: 1.4 }, popShake: { ms: 90, power: 0.006 },
    burst: { counts: { big: [16, 18], mid: [34, 38], small: [60, 66] }, power: 3, spread: [0, 80], scale: 2.6, lifeMul: 1.5 }, puffs: [18, 20], shake: { ms: 900, power: 0.02 },
    waves: [{ size: 8, ms: 420, color: 0xffffff }, { size: 13, ms: 700, color: 0xff6a3a }, { size: 19, ms: 1000, color: 0xffc04a }], waveGapMs: 90, flashCells: 12,
  },
  effectGapMs: { strike: 70, mythicEffect: 160, cleave: 260, projectileLanded: 140, elementBurst: 260, elementArc: 120, shattered: 260, chained: 120 }, // 온 부대가 한곳을 때리므로 타격 연출을 솎아 거암의 금이 보이게 한다
  cameraUp: 1.7, // 심연: 시계가 거암을 가리지 않게 화면을 위로 올리는 칸 수
  resultDelayMs: 1300, clockRoomPx: 104, // 원정: 시계 아래로 비워 두는 높이
};
