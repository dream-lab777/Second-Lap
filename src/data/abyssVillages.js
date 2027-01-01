// 6M 숨겨진 지하 마을과 고대 석판·이정표 배치. 7G부터 마을은 지도 가장자리의 '깨진 틈' 너머에 있다. 글은 data/abyssStory.js
// id는 세이브(abyss.discoveredVillages, storyLogs)에 그대로 저장되므로 바꾸지 않는다

/** 깊이(m) → 층. 0층은 입구 */
export const ABYSS_FLOOR_ROWS = 10;
export const floorOf = (depth) => Math.floor(Math.max(0, depth) / ABYSS_FLOOR_ROWS);

/**
 * rows: 깨진 틈이 생길 수 있는 깊이 [첫 줄, 끝 줄] (좌우와 줄은 판 시드로 정한다). 보스방(41~49m, 141~149m…)은 벽이 두 겹이라 비켜 간다
 * maxRow: 마을이 내려올 수 있는 마지막 줄 (바로 아래가 보스방이다)
 * gift: 장로의 비밀 대보상. 영구 1회 (equip 심연 장비 | gem 젬 상자 | essence | core 심연의 적핵 | trial 시련의 조각 | ticket 심연 영웅 소환권)
 */
export const ABYSS_VILLAGES = {
  lanternRest: {
    id: 'lanternRest', name: '등불 쉼터', rows: [35, 39], maxRow: 40,
    gift: [{ kind: 'gem', tier: 3 }, { kind: 'essence', count: 150 }, { kind: 'equip', tier: 3 }],
  },
  forgottenArchive: {
    id: 'forgottenArchive', name: '잊힌 기록소', rows: [120, 139], maxRow: 140,
    gift: [{ kind: 'core', count: 3 }, { kind: 'gem', tier: 4 }, { kind: 'trial', count: 30 }],
  },
  lastCampfire: {
    id: 'lastCampfire', name: '마지막 모닥불', rows: [220, 239], maxRow: 240,
    gift: [{ kind: 'core', count: 5 }, { kind: 'equip', tier: 4 }, { kind: 'ticket', count: 1 }, { kind: 'trial', count: 50 }],
  },
};
export const VILLAGE_IDS = Object.keys(ABYSS_VILLAGES);

/** 320m부터 100m마다 하나씩 되풀이되는 안식처. 장로의 대보상은 없고 상자·샘·상인·학자는 그대로다 */
export const FAR_VILLAGE = { id: 'beyond', name: '심연 너머의 안식처', far: true, from: 320, every: 100, span: 19, maxRow: 20 };

/**
 * 틈과 마을의 크기 (칸). 경계벽 바로 안쪽부터: 틈 1칸 → 통로 length칸 → 마을 cols×rows
 * crackRows: 틈의 세로 칸 수(통로 폭과 같다), above: 마을 첫 줄이 틈보다 이만큼 위에서 시작한다
 * spots: 마을 한가운데에서의 자리 (x는 바깥쪽이 +). spawnGap: 둘레 이만큼은 몬스터가 태어나지 않는다
 * signRow: 단서 이정표는 틈이 생길 수 있는 첫 줄보다 이만큼 위, signSpread: 가운데 열에서 좌우로 흩어지는 폭
 */
export const VILLAGE_LAYOUT = {
  crackRows: 2, passage: 4, cols: 13, rows: 9, above: 4, spawnGap: 3, signRow: 3, signSpread: 5,
  spots: {
    chest: [0, 0], campfire: [0, -3], elder: [-3, -2], scholar: [-3, 2], keeper: [3, -1], tent: [5, -2], spring: [3, 3],
  },
};

/** 이정표와 나침반 제단이 알려 주는 깊이 구간의 크기(m). 틈이 실제로 있는 구간 하나만 말한다 (0~50, 50~100, …) */
export const CRACK_HINT_SPAN = 50;

/**
 * 탐사 한 번에 나오는 히든 장소는 전체 깊이에서 딱 한 곳이다 (8A-2). 얕은 곳부터 이 수만큼이 후보이고 확률은 같다.
 * 그중 가 본 최고 깊이 안에 있는 곳만 뽑는다. 첫 장소는 깊이와 상관없이 늘 후보다
 * 5: 등불 쉼터, 잊힌 기록소, 마지막 모닥불, 320m·420m 안식처 (0~500m)
 */
export const HIDDEN_PLACE_POOL = 5;

/** 깨진 틈이 초음파 박쥐 펄스에 드러나는 거리(칸) */
export const CRACK_ECHO = 12;

/** 치유의 샘 비밀 축복 3택 1. 이번 탐사가 끝날 때까지, 한 번에 하나만 (다른 마을에서 고르면 바뀐다) */
export const SPRING_BLESSINGS = {
  fury: { id: 'fury', name: '고대의 격노', desc: '모든 피해 +30%', mods: { damageMul: 1.3 } },
  digger: { id: 'digger', name: '심연의 곡괭이', desc: '채굴력 +40% · 이동 속도 +18%', mods: { miningMul: 1.4, moveSpeedMul: 1.18 } },
  fortune: { id: 'fortune', name: '비밀의 행운', desc: '드롭률 +40% · 포획 확률 +30%', mods: { dropMul: 1.4, captureMul: 1.3 } },
};

/**
 * 마을 한가운데의 비밀 보물 상자 (탐사·마을마다 한 번, 얻는 즉시 영구 저장)
 * equip: 희귀도 범위와 가중치, gemTiers: 젬 등급 범위와 가중치, essence: [얕을 때, 깊을 때] fullDepth에서 최대, core: 적핵 확률
 */
export const SECRET_CHEST = {
  equip: { tiers: [3, 4], weights: [2, 1] }, gem: { tiers: [3, 4], weights: [2, 1] }, essence: [60, 140], fullDepth: 320, core: { chance: 0.35, count: 1 },
};

/**
 * 암시장 상인: 떠돌이 상인과 같은 값 계산(ABYSS_MERCHANT)에서 discount만큼 깎는다
 * equip: 장비 수와 희귀도, gemMinTier: 희귀 보조 룬의 최소 등급, corePrice: 적핵 1개의 기본값 (한 판에 1개)
 */
export const KEEPER_SHOP = {
  discount: 0.3, equip: { count: 2, tiers: [3, 4], weights: [2, 1] }, gemMinTier: 3, corePrice: 320, consumables: ['healPotion', 'minerLantern'],
};

/** 지하 학자의 가르침: 지금 6소켓에 낀 모든 젬에 주는 사용 경험치 (탐사마다 한 번, 무료) */
export const SCHOLAR_LESSON = { exp: 200 };

/** 고대 석판: 청크(25m)마다 나올 확률과 보상. 이미 다 모았으면 againMul만큼만 준다 */
export const LORE_TABLETS = { fromDepth: 6, chance: 0.4, exp: 40, expPerMeter: 0.02, essence: 6, essencePerMeter: 0.02, againMul: 0.4 };
