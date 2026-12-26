// MVP 5A 심연 탐사 수치. 로직(core/abyss)은 숫자를 여기서만 읽는다

/** 지도: 폭 고정, 아래로 청크 단위 무한 생성. 1행 = 1m */
export const ABYSS_MAP = {
  width: 29,
  chunkRows: 25,
  surfaceRows: 3, // 0~2행은 처음부터 뚫린 출발 지점
  startX: 14,
  // 굴(빈 길) 생성: 청크마다 지렁이 굴 개수와 길이
  worms: { min: 2, max: 4, length: [18, 34], wideChance: 0.25 },
  caveChance: 0.0, // 예비
  // 깊이에 따른 단단한 암석 비율 (0m에서 base, 1m마다 perMeter, 최대 max)
  hardRatio: { base: 0.08, perMeter: 0.0035, max: 0.45 },
  // 특수 광맥 덩어리: 청크마다 개수와 덩어리 크기
  veins: { perChunk: [2, 4], size: [2, 5], crystalFromDepth: 40 },
  // 보스방: 50m마다. 방은 보스 깊이 바로 위 arenaRows행, 바닥 행이 관문
  bossEvery: 50,
  arenaRows: 9,
  arenaMargin: 3, // 방 좌우 벽 두께
};

/**
 * 타일 종류. code는 지도 배열에 들어가는 값 (세이브에 저장하지 않으므로 바꿔도 된다)
 * hp: 부수는 데 필요한 채굴 피해, exp: 부쉈을 때 경험치, solid: 막힘
 * unbreakable: 부술 수 없다 (관문은 보스 처치 때 열린다)
 */
export const ABYSS_TILES = {
  empty: { code: 0, solid: false },
  rock: { code: 1, solid: true, hp: 20, exp: 3 },
  hard: { code: 2, solid: true, hp: 45, exp: 7 },
  goldVein: { code: 3, solid: true, hp: 28, exp: 18, vein: true }, // 암석의 6배
  crystalVein: { code: 4, solid: true, hp: 36, exp: 24, vein: true }, // 암석의 8배
  gate: { code: 5, solid: true, unbreakable: true },
  arena: { code: 6, solid: false }, // 보스방 바닥 (빈 칸과 같지만 그림과 지도가 다르다)
  wall: { code: 7, solid: true, unbreakable: true }, // 보스방 테두리
};

/** 깊이 비례 강화: 타일 hp ×(1 + depth×tileHpPerMeter), 몬스터 hp·피해도 같은 방식 */
export const ABYSS_SCALING = {
  tileHpPerMeter: 0.015,
  monsterHpPerMeter: 0.02,
  monsterDamagePerMeter: 0.012,
  monsterExpPerMeter: 0.015,
  // 150m 너머 무한 구간: 50m마다 추가로 곱한다
  beyondEvery: 50,
  beyondMul: 1.35,
  beyondFrom: 150,
};

/** 시야. 기본 반경 + 강화 단계당 */
export const ABYSS_VISION = { base: 5.5, perLevel: 0.5 };

/** 성장: 레벨업 요구 경험치 floor(base × L^power), 레벨당 스탯 포인트 */
export const ABYSS_LEVEL = { base: 20, power: 1.5, pointsPerLevel: 3, maxLevel: 200 };

/**
 * 6스탯. base는 0포인트일 때 값, per는 포인트당.
 * atkSpeed는 공격 간격(초) = base ÷ (1 + per × p), moveSpeed는 base × (1 + per × p)
 * captureRate는 포획 스탯(%)이며 calculateCaptureChance의 captureStat으로 들어간다
 */
export const ABYSS_STATS = {
  atk: { name: '공격력', base: 10, per: 1.5 },
  mining: { name: '채굴력', base: 8, per: 1.2 },
  moveSpeed: { name: '이동 속도', base: 4.2, per: 0.02 },
  atkSpeed: { name: '공격 속도', base: 0.42, per: 0.02 },
  hp: { name: '최대 체력', base: 100, per: 12 },
  captureRate: { name: '포획 확률', base: 0, per: 4 },
};
export const ABYSS_STAT_IDS = Object.keys(ABYSS_STATS);

/** 포획: 최종 확률 = min(cap, baseRate × (1 + captureStat/100)) */
export const ABYSS_CAPTURE = { cap: 0.95 };

/** 영웅 몸과 조작 */
export const ABYSS_HERO = {
  radius: 0.32,
  dash: { distance: 3, durationMs: 150, invulnMs: 260, cooldownMs: 1600 },
  hitInvulnMs: 350, // 맞은 직후 잠깐 무적 (연타 방지)
  regenPerSec: 0, // 예비
};

/** 죽음: 이번 판 쌓이는 전리품 10% 손실(내림), 현재 레벨 요구 경험치의 15% 손실(레벨 다운 없음) */
export const ABYSS_DEATH = { lootLoss: 0.1, expLoss: 0.15 };

/**
 * 환생: 첫 Act 1 보스를 잡은 뒤 열린다.
 * 정수 = floor((최고 깊이 × perMeter + 깬 Act × perAct) × (1 + 정수 보너스))
 */
export const ABYSS_REBIRTH = { perMeter: 1, perAct: 50 };

/**
 * 심연의 정수로 사는 영구 특성. cost = costBase × (현재 단계 + 1)
 * locked: 이후 단계에서 열린다. 화면에 잠김으로만 보인다 (5C부터 모두 열림)
 */
export const ABYSS_UPGRADES = {
  visionLevel: { name: '시야', desc: '시야 반경 +0.5칸', max: 5, costBase: 30 },
  expGainLevel: { name: '경험치 획득', desc: '경험치 +8%', max: 10, costBase: 25, per: 0.08 },
  essenceGainLevel: { name: '정수 획득', desc: '환생 정수 +8%', max: 10, costBase: 25, per: 0.08 },
  chestNpcRateLevel: { name: '상자·상인 확률', desc: '보물 상자와 떠돌이 상인 등장 +12%', max: 10, costBase: 30, per: 0.12 },
  portalRateLevel: { name: '포털 확률', desc: '차원 포탈 등장 +15% (환생 1회 이상)', max: 10, costBase: 30, per: 0.15 },
  // 5C: 동행 펫 칸 기본 1 → 1단계 2칸 → 2단계 3칸
  petSlots: { name: '동행 펫 슬롯', desc: '동행 펫 칸 +1 (기본 1칸, 최대 3칸)', max: 2, costBase: 80 },
};

/** 젬·룬 레벨업: 비용 = costPerLevel × 현재 레벨, 최대 레벨 */
export const ABYSS_GEM_LEVEL = {
  costPerLevel: 20, max: 10,
  activeDamagePerLevel: 0.12, // 액티브 피해 +12%/레벨
  supportPowerPerLevel: 0.1, // 보조 룬 효과 +10%/레벨
};

/**
 * 드롭. chance는 0~1
 * - vein: 특수 광맥을 부술 때. supportGem은 일반 보조 룬, activeGem은 액티브 젬
 * - monster: 일반 몬스터 처치 때 (material은 그 Act의 지역 재료)
 * - rareFromDepth: 이 깊이부터 광맥에서 희귀 보조 룬이 rareVeinChance로 나온다
 */
export const ABYSS_DROPS = {
  vein: { supportGem: 0.07, activeGem: 0.025, material: 0.35, essence: { chance: 0.3, amount: 1 } },
  monster: { material: 0.12, essence: { chance: 0.15, amount: 1 }, supportGem: 0.015 },
  rareFromDepth: 100,
  rareVeinChance: 0.01,
  // 6A 확장팩 젬: fromDepth부터 특수 광맥이 veinChance로 하나 더 준다 (액티브·일반·희귀 가중치)
  // 상자는 fromDepth부터 젬 칸과 희귀 룬 칸이 확장팩까지 포함한 목록에서 고른다. 상인은 깊이와 상관없이 포함
  // Act 보스는 잡을 때마다 확장팩 액티브 하나, 히든 보스는 확장팩 희귀 룬 하나 (가진 수가 가장 적은 것부터)
  sixA: { fromDepth: 40, veinChance: 0.02, weights: { active: 1, common: 1.5, rare: 0.6 } },
};

/** 기본 공격과 몬스터 접촉 판정 */
export const ABYSS_COMBAT = {
  mineReach: 1.25, // 바라보는 쪽 타일을 캘 수 있는 거리
  autoTargetBonus: 0.15,
  monsterAggro: 7,
  monsterMeleeReach: 0.85,
  projectileHitRadius: 0.45,
  bossTelegraphMs: 900,
};

/** 5B 핫픽스: 이동·채굴 조작 보정 */
export const ABYSS_CONTROL = {
  // 6B 리튜닝: 레일 정렬·45% 벽 슬라이딩 차단·60° 채굴 고정을 걷어 내고 자유 이동으로 되돌렸다
  cornerProbe: 0.2, // 주축으로 이만큼(칸) 앞이 막혔을 때만 코너 슬립을 본다 (열린 곳에서는 간섭 없음)
  cornerSlipMax: 0.42, // 몸이 옆 열린 칸 중심에서 이만큼(칸) 안쪽으로 벗어나 모서리에 걸쳤을 때만 비켜 준다
  cornerSlipMul: 0.85, // 비켜 주는 속도 = 이동 속도 × 이 값
  mineHysteresisDeg: 10, // 새 채굴 후보가 지금 대상보다 이 각도 넘게 더 정면일 때만 갈아탄다 (45° 대각선 떨림 방지)
  mineContact: 0.26, // 이동 방향 채굴: 정면 암반과 몸 사이 틈이 이 칸 이하일 때만 '밀고 있다'고 본다 (이동은 0.25칸 단위로 끊어 벽 앞에서 그만큼 남을 수 있다)
  facingGraceMs: 90, // 6F: 대각선에서 한 키를 먼저 떼도 이 시간 안에 마저 떼면 대각선을 계속 바라본다
  mineKeepReach: 1.6, // 영웅 중심과 대상 칸 중심 거리가 이보다 멀면 놓는다
};

// ── MVP 5B 탐험 보상 ────────────────────────────────────

/** 상호작용 거리(칸). 상자는 접촉(touch 이내)하면 저절로 열린다 */
export const ABYSS_INTERACT = { reach: 1.3, touch: 0.7 };

/**
 * 보물 상자 3등급. 청크마다 perChunk번 굴리고 하나마다 chance(× (1 + 상자·상인 특성))로 놓는다
 * 등급 무게 = base + 깊이 × perMeter (깊을수록 황금·심연 비율 상승)
 * equip: [최저, 최고] 장비 희귀도, equipChance: 장비가 나올 확률(1이면 확정, 아니면 젬)
 * rareRune: 희귀 보조 룬 확률, essence: [최소, 최대] (깊이 비례 ×(1 + 깊이 × essencePerMeter))
 * material: [최소, 최대] 그 Act의 지역 재료, special: 추가 원정 재료 확률과 후보
 */
export const ABYSS_CHESTS = {
  perChunk: 3, chance: 0.4, essencePerMeter: 0.01,
  tiers: {
    normal: { name: '일반 상자', weight: { base: 1, perMeter: 0 }, equip: [1, 2], equipChance: 0.6, rareRune: 0, essence: [3, 6], material: [1, 2] },
    golden: { name: '황금 상자', weight: { base: 0.12, perMeter: 0.004 }, equip: [2, 3], equipChance: 1, rareRune: 0.25, essence: [8, 14], material: [2, 3] },
    abyss: {
      name: '심연 상자', weight: { base: 0.02, perMeter: 0.0015 }, equip: [3, 4], equipChance: 1, rareRune: 0.6, essence: [20, 35], material: [2, 4],
      special: { chance: 0.5, ids: ['runeExtractor', 'golemCore', 'guardianHeart'] },
    },
  },
  // 희귀도 범위 안에서 낮은 쪽이 더 잘 나온다 (앞이 낮은 등급)
  equipTierWeights: [3, 1],
};

/**
 * 떠돌이 상인. 청크마다 chance(× (1 + 상자·상인 특성))로 3×3 작은 동굴을 파고 나타난다
 * fromDepth부터, 한 판에 maxPerRun명, 바로 위 청크에 상인이 있으면 나오지 않는다
 * stock: 만남마다 상품 수 [최소, 최대] = 장비 2~3 + 젬 1~2 + 소모품 1~2 (합 4~6)
 * 값(정수) = 기본값 × (1 + 깊이 × pricePerMeter). 장비 값 = 분해 정수 × equipPriceMul
 */
export const ABYSS_MERCHANT = {
  chance: 0.14, fromDepth: 12, maxPerRun: 2,
  stock: { equip: [2, 3], gem: [1, 2], consumable: [1, 2] },
  equipTierWeights: { 2: 5, 3: 3, 4: 1 },
  pricePerMeter: 0.01, equipPriceMul: 4, activeGemPrice: 60, rareRunePrice: 90,
};

/**
 * 차원 포탈: 환생 1회 이상이면 fromDepth 이후 청크에 chance(× (1 + 포털 특성))로 1기
 * reenterCooldownMs: 돌아온 직후 다시 들어가지 않게 막는 시간
 * arena: 폭 29 지도 가운데 size×size 폐쇄 석실 (후퇴 포탈은 위, 보스는 가운데)
 */
export const ABYSS_PORTAL = {
  minRebirths: 1, fromDepth: 25, chance: 0.18, reenterCooldownMs: 1200,
  arena: { size: 19, top: 2 },
};

/**
 * 몬스터 벽 우회 길찾기: 막히면 반경 radius칸 안을 BFS(노드 maxNodes개까지)로 찾고 repathMs마다 다시 계산
 * 땅을 파는(digs)·벽을 통과하는(phase) 몬스터는 쓰지 않는다
 */
export const ABYSS_PATHING = { radius: 9, maxNodes: 80, repathMs: 350 };

/** 5B 장비 드롭: Act 보스는 장비 1개 확정, 광맥은 낮은 확률 */
export const ABYSS_EQUIP_DROPS = {
  actBoss: { tiers: [2, 3] },
  vein: { chance: 0.02, tiers: [1, 2] },
};
