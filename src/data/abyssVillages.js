// 6M 숨겨진 지하 마을 3곳과 고대 석판·이정표 배치. 1층 = 10m (5층 = 50m 일대). 글은 data/abyssStory.js
// id는 세이브(abyss.discoveredVillages)에 그대로 저장되므로 바꾸지 않는다

/** 깊이(m) → 층. 0층은 입구 */
export const ABYSS_FLOOR_ROWS = 10;
export const floorOf = (depth) => Math.floor(Math.max(0, depth) / ABYSS_FLOOR_ROWS);

/**
 * side: 마을이 있는 쪽 (1 오른쪽 끝, -1 왼쪽 끝)
 * gift: 장로가 처음 만난 날 주는 선물 (gear 방어구 | rune 룬 | material 강화 재료)
 * armor: 캠프 상인이 파는 이 구간 방어구, materials: 파는 강화 재료
 */
export const ABYSS_VILLAGES = {
  lanternRest: {
    id: 'lanternRest', name: '등불 쉼터', floor: 5, side: 1,
    gift: { kind: 'gear', recipe: 'armor_frost_cloak', rarity: 2 },
    armor: { recipe: 'armor_clockwork_mail', rarity: 2 }, materials: [{ id: 'iceCrystal', count: 4 }, { id: 'runeExtractor', count: 1 }],
  },
  forgottenArchive: {
    id: 'forgottenArchive', name: '잊힌 기록소', floor: 15, side: -1,
    gift: { kind: 'rune', id: 'runeAbyss', tier: 3 },
    armor: { recipe: 'armor_obsidian_plate', rarity: 3 }, materials: [{ id: 'obsidian', count: 5 }, { id: 'runeExtractor', count: 1 }],
  },
  lastCampfire: {
    id: 'lastCampfire', name: '마지막 모닥불', floor: 25, side: 1,
    gift: { kind: 'material', id: 'guardianHeart', count: 2 },
    armor: { recipe: 'armor_abyss_robe', rarity: 3 }, materials: [{ id: 'obsidian', count: 8 }, { id: 'golemCore', count: 1 }],
  },
};
export const VILLAGE_IDS = Object.keys(ABYSS_VILLAGES);

/**
 * 배치 (칸). 마을 층에서는 side 쪽 벽이 extraWidth칸 더 물러난다 (층 첫 줄 아래 rows줄 동안)
 * inset: 바깥벽에서 마을 한가운데까지, row: 층 첫 줄에서 한가운데까지, rx·ry: 안전 구역 타원 반지름
 * spots: 한가운데에서의 자리 (x는 side 쪽이 +), signposts: 가운데 열에서의 거리와 줄
 * spawnGap: 마을 둘레 이만큼은 몬스터가 태어나지 않는다
 */
export const VILLAGE_LAYOUT = {
  extraWidth: 14, rows: 13, inset: 9, row: 7, rx: 7, ry: 4, spawnGap: 3,
  spots: {
    campfire: [0, 0], tent: [4, -2], spring: [3, 2], elder: [-2, -1], scholar: [-3, 2], keeper: [1, -3],
  },
  signposts: [{ x: 4, row: 3 }, { x: 15, row: 6 }],
};

/** 치유의 샘 축복 3택 1. 이번 탐사가 끝날 때까지, 한 번에 하나만 (다른 마을에서 고르면 바뀐다) */
export const SPRING_BLESSINGS = {
  swift: { id: 'swift', name: '물결의 걸음', desc: '이동 속도 +12%', mods: { moveSpeedMul: 1.12 } },
  digger: { id: 'digger', name: '바위의 숨', desc: '채굴력 +15%', mods: { miningMul: 1.15 } },
  fortune: { id: 'fortune', name: '맑은 눈', desc: '드롭률 +15%', mods: { dropMul: 1.15 } },
};

/** 캠프 상인 값 (심연의 정수). 소모품 값은 abyssEquipment.js. 깊을수록 ABYSS_MERCHANT.pricePerMeter만큼 비싸진다 */
export const KEEPER_SHOP = {
  consumables: ['healPotion', 'minerLantern'],
  materialPrice: { iceCrystal: 4, obsidian: 5, runeExtractor: 30, golemCore: 45 },
  armorPrice: { 1: 40, 2: 70, 3: 130, 4: 260 },
};

/** 고대 석판: 청크(25m)마다 나올 확률과 보상. 이미 다 모았으면 againMul만큼만 준다 */
export const LORE_TABLETS = { fromDepth: 6, chance: 0.4, exp: 40, expPerMeter: 0.02, essence: 6, essencePerMeter: 0.02, againMul: 0.4 };
