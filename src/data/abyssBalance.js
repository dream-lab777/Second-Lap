// MVP 5A 심연 탐사 수치. 로직(core/abyss)은 숫자를 여기서만 읽는다

/** 지도: 폭 고정, 아래로 청크 단위 무한 생성. 1행 = 1m */
export const ABYSS_MAP = {
  // 6M: 배열 폭은 고정이고, 실제로 파 들어갈 수 있는 폭은 Act마다 다르다 (모두 startX를 가운데로). 바깥은 벽
  // 7G: 가장 넓은 구간의 벽 바깥으로 틈 1 + 통로 4 + 마을 13 + 테두리 1칸이 들어간다
  width: 85,
  actWidths: [37, 41, 47], // Act 1, 2, 3 이후 (6L까지는 29)
  baseWidth: 29, // 굴·광맥·상자·몬스터 수의 기준 폭. 넓어진 만큼 비례해 늘린다
  chunkRows: 25,
  surfaceRows: 3, // 0~2행은 처음부터 뚫린 출발 지점
  startX: 42,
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
  bossWarnRows: 6, // 보스방까지 이만큼 남으면 권장 레벨을 알린다
  arenaHalf: 11, // 방 바닥은 가운데에서 좌우 11칸 (폭 23, 지도가 넓어져도 그대로)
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
  secretCrack: { code: 8, solid: true, hp: 36, exp: 20, secret: true }, // 7G 경계벽의 깨진 틈 (암석의 1.8배). 부서지기 전까지 벽처럼 보인다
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

/** 6H 만렙: 여기까지 자라고 환생하면 보너스를 받는다 (경험치·퍽·환생 계산이 모두 이 값을 쓴다) */
export const REBIRTH_LEVEL_CAP = 50;

/**
 * 성장: 레벨업 요구 경험치 floor(base × L^power). 6H부터 스탯 포인트는 없고 레벨마다 기초 체급이 저절로 조금 오른다
 * healOnLevelUp: 레벨업하면 회복하는 최대 체력 비율
 * growth: 레벨 1을 넘을 때마다 더하는 값 (공격력, 같은 도구로 치는 채굴력, 최대 체력)
 */
export const ABYSS_LEVEL = { base: 20, power: 1.5, maxLevel: REBIRTH_LEVEL_CAP, growth: { atk: 0.9, mining: 0.7, hp: 7 }, healOnLevelUp: 0.4 };

/**
 * 6H 레벨 구간 해금. 도달한 최고 레벨(bestLevel) 기준이라 환생해도 다시 잠기지 않는다
 * sockets: 열린 6소켓 수, pet: 동행 펫 기본 칸, classChange: 1차 전직, rebirth: 환생(이번 회차 레벨도 이 이상이어야 한다)
 */
export const ABYSS_MILESTONES = [
  { level: 1, sockets: 3, text: '6소켓 보드 1~3번 (Q 스킬)' },
  { level: 3, pet: 1, text: '동행 펫 칸' },
  { level: 5, sockets: 4, text: '4번 소켓 (E 스킬)' },
  { level: 8, classChange: true, text: '1차 전직' },
  { level: 10, sockets: 5, text: '5번 소켓' },
  { level: 15, sockets: 6, text: '6번 소켓' },
  { level: 20, rebirth: true, text: '환생' },
];

/**
 * 6H 회차 특성(퍽): 이 레벨에 닿을 때마다 셋 중 하나. 정확히 5번이고 환생하면 레벨과 함께 사라진다
 * mods 해석은 abyssProfile.perkBonus → heroStats (Mul은 곱하고 나머지는 더한다)
 *   dashCooldownMul 대시 대기, useExpMul 룬·젬 사용 경험치, dropMul 정수·재료·젬 드롭 확률, critChance·critDamage 치명타,
 *   mineSplash 기본 채굴이 옆 칸에도 주는 피해 비율, shieldEveryMs·shieldPct 주기 보호막, revive 한 판 한 번 부활(최대 체력 비율)
 */
export const ABYSS_PERKS = {
  10: [
    { id: 'swiftStep', name: '질풍 발놀림', shortText: '대시 대기 -35%', desc: '대시 재사용 대기 -35%', mods: { dashCooldownMul: 0.65 } },
    { id: 'runeScholar', name: '룬 학자', shortText: '룬·젬 경험치\n+60%', desc: '룬·젬 사용 경험치 +60%', mods: { useExpMul: 1.6 } },
    { id: 'treasureNose', name: '보물 사냥꾼', shortText: '드롭 확률\n+25%', desc: '정수·재료·젬 드롭 확률 +25%', mods: { dropMul: 1.25 } },
  ],
  20: [
    { id: 'keenEye', name: '급소 간파', shortText: '치명타 확률 +15%\n피해 ×1.6', desc: '치명타 확률 +15% (피해 ×1.6)', mods: { critChance: 0.15 } },
    { id: 'wideSwing', name: '갱도 확장', shortText: '양옆 칸에도\n채굴 50%', desc: '기본 채굴이 양옆 칸에도 50% 피해', mods: { mineSplash: 0.5 } },
    { id: 'stoneWard', name: '암반 가호', shortText: '12초마다\n보호막 15%', desc: '12초마다 최대 체력 15% 보호막', mods: { shieldEveryMs: 12000, shieldPct: 0.15 } },
  ],
  30: [
    { id: 'battleRage', name: '투쟁심', shortText: '공격력 +18%', desc: '공격력 +18%', mods: { atkMul: 1.18 } },
    { id: 'ironBody', name: '강철 육체', shortText: '최대 체력 +25%', desc: '최대 체력 +25%', mods: { hpMul: 1.25 } },
    { id: 'quickMind', name: '빠른 사고', shortText: '스킬 대기 -14%', desc: '스킬 재사용 대기 -14%', mods: { skillCooldownMul: 0.86 } },
  ],
  40: [
    { id: 'giantBane', name: '거신 사냥', shortText: '보스 피해 +22%', desc: '보스 피해 +22%', mods: { bossDamageMul: 1.22 } },
    { id: 'thickSkin', name: '두꺼운 가죽', shortText: '받는 피해 -12%', desc: '받는 피해 -12%', mods: { damageTakenMul: 0.88 } },
    { id: 'deepMiner', name: '심층 광부', shortText: '채굴력 +35%\n이동 속도 +8%', desc: '채굴력 +35%, 이동 속도 +8%', mods: { miningMul: 1.35, moveSpeedMul: 1.08 } },
  ],
  50: [
    { id: 'executioner', name: '처형자', shortText: '치명타 확률 +12%\n치명타 피해 +80%', desc: '치명타 확률 +12%, 치명타 피해 +80%', mods: { critChance: 0.12, critDamage: 0.8 } },
    { id: 'archSkill', name: '대마도', shortText: '스킬 피해 +25%', desc: '스킬 피해 +25%', mods: { skillDamageMul: 1.25 } },
    { id: 'secondLife', name: '불굴', shortText: '한 번 부활\n체력 40%', desc: '한 탐사에 한 번, 쓰러지면 체력 40%로 다시 일어선다', mods: { revive: 0.4 } },
  ],
};
export const ABYSS_PERK_LEVELS = Object.keys(ABYSS_PERKS).map(Number);
/** 치명타 기본 배율 (퍽 critDamage를 더한다) */
export const ABYSS_CRIT = { damage: 1.6 };

/**
 * 6스탯. base는 Lv.1 값, per는 장비가 주는 포인트 하나당 (6H: 손으로 찍는 포인트는 없다).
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

/**
 * 죽음: 이번 판 쌓이는 재료·정수를 가장 깊이 간 곳에 따라 잃고(내림), 현재 레벨 요구 경험치의 30%를 잃는다 (레벨 다운 없음)
 * lootLoss는 얕은 곳부터. from m 이상이면 그 줄의 rate
 */
export const ABYSS_DEATH = {
  lootLoss: [{ from: 0, rate: 0.35 }, { from: 100, rate: 0.45 }, { from: 200, rate: 0.5 }],
  expLoss: 0.3,
};

/**
 * 환생 (6H): 레벨 1·회차 특성 초기화를 대가로 영구 트리 전용 재화 '윤회의 정수'(rebirthEssence)를 받는다
 * 윤회의 정수 = floor((레벨 × perLevel + 이번 회차 최고 깊이 × perMeter + 이번 회차 보스 처치 × perBoss) × 트리 보너스 × 만렙 보너스)
 * capBonus: Lv.REBIRTH_LEVEL_CAP에서 환생하면 +25%. maxBosses: 한 회차에 세는 보스 수 상한 (Act 1 보스 반복 사냥 방지)
 */
export const ABYSS_REBIRTH = { perLevel: 1.5, perMeter: 0.8, perBoss: 25, maxBosses: 12, capBonus: 0.25 };

/**
 * 7E-1 환생할 때마다 저절로 쌓이는 패시브. 공격력·채굴력·최대 체력이 함께 오른다
 * 처음 early.count번은 1회마다 early.per, 그 뒤로는 latePer (상한 max). 경험치는 1회마다 expPer (상한 expMax)
 */
export const ABYSS_REBIRTH_PASSIVE = { early: { count: 10, per: 0.06 }, latePer: 0.02, max: 1, expPer: 0.05, expMax: 0.5 };

/** 7E-1 6소켓·동행 펫 프리셋 칸 수 */
export const ABYSS_PRESET_SLOTS = 3;

/**
 * 윤회의 정수로만 찍는 영구 트리. cost = costBase × (현재 단계 + 1). 일반 '심연의 정수'로는 살 수 없다 (6H)
 * per: 단계마다 더하는 비율
 */
export const ABYSS_UPGRADES = {
  mightLevel: { name: '윤회의 힘', desc: '공격력 +5%', max: 10, costBase: 20, per: 0.05 },
  miningLevel: { name: '윤회의 곡괭이', desc: '채굴력 +6%', max: 10, costBase: 20, per: 0.06 },
  vitalityLevel: { name: '윤회의 육신', desc: '최대 체력 +5%', max: 10, costBase: 20, per: 0.05 },
  visionLevel: { name: '시야', desc: '시야 반경 +0.5칸', max: 5, costBase: 30 },
  expGainLevel: { name: '경험치 획득', desc: '경험치 +8%', max: 10, costBase: 25, per: 0.08 },
  essenceGainLevel: { name: '윤회 정수 획득', desc: '환생할 때 윤회의 정수 +8%', max: 10, costBase: 25, per: 0.08 },
  chestNpcRateLevel: { name: '상자·상인 확률', desc: '보물 상자와 떠돌이 상인 등장 +12%', max: 10, costBase: 30, per: 0.12 },
  portalRateLevel: { name: '포털 확률', desc: '차원 포탈 등장 +15% (환생 1회 이상)', max: 10, costBase: 30, per: 0.15 },
  // 5C: 동행 펫 칸 기본 1 → 1단계 2칸 → 2단계 3칸
  petSlots: { name: '동행 펫 슬롯', desc: '동행 펫 칸 +1 (기본 1칸, 최대 3칸)', max: 2, costBase: 80 },
};

/**
 * 6H 특수 재굴림: 심연의 정수로 고급 이상 심연 장비의 특수 접사를 다시 굴린다 (종류와 값 모두)
 * 비용 = 분해 정수 × costMul
 */
export const ABYSS_REROLL = { costMul: 1.5 };

/** v5 이하 세이브: 손으로 찍은(또는 남은) 스탯 포인트 1개를 윤회의 정수로 바꿔 준다 (저장된 해금은 최소 legacyBestLevel까지 인정) */
export const ABYSS_V6_REFUND = { essencePerStatPoint: 1, legacyBestLevel: 20 };

/** 젬·룬 사용 레벨 (1~10). 등급과 경험치는 growth.js. 6H: 정수로 올리지 않는다 */
export const ABYSS_GEM_LEVEL = {
  max: 10,
  activeDamagePerLevel: 0.08, // 액티브 피해 +8%/레벨
  supportPowerPerLevel: 0.06, // 보조 룬 효과 +6%/레벨
};

/**
 * 6H 젬 드롭 등급: 깊이 from(m)부터 그 줄의 T1~T5 확률. bonus(보스·심연 상자)는 한 줄 아래(더 깊은 쪽) 확률로 굴린다
 */
export const ABYSS_GEM_TIERS = [
  { from: 0, chances: [1, 0, 0, 0, 0] },
  { from: 50, chances: [0.9, 0.1, 0, 0, 0] },
  { from: 100, chances: [0.74, 0.23, 0.03, 0, 0] },
  { from: 150, chances: [0.55, 0.34, 0.1, 0.01, 0] },
  { from: 250, chances: [0.36, 0.4, 0.2, 0.04, 0] },
];

/**
 * 드롭. chance는 0~1
 * - vein: 특수 광맥을 부술 때. supportGem은 일반 보조 룬, activeGem은 액티브 젬
 * - monster: 일반 몬스터 처치 때 (material은 그 Act의 지역 재료)
 * - bossGem: 6I Act 보스의 희귀 룬(첫 처치는 확정)·확장팩 액티브, 히든 보스의 확장팩 희귀 룬 확률
 * - rareFromDepth: 이 깊이부터 광맥에서 희귀 보조 룬이 rareVeinChance로 나온다
 */
export const ABYSS_DROPS = {
  bossGem: { actRare: 0.4, actActive: 0.4, hiddenRare: 0.45 },
  vein: { supportGem: 0.028, activeGem: 0.01, material: 0.35, essence: { chance: 0.3, amount: 1 } },
  monster: { material: 0.12, essence: { chance: 0.15, amount: 1 }, supportGem: 0.006 },
  rareFromDepth: 100,
  rareVeinChance: 0.004,
  // 6A 확장팩 젬: fromDepth부터 특수 광맥이 veinChance로 하나 더 준다 (액티브·일반·희귀 가중치)
  // 상자는 fromDepth부터 젬 칸과 희귀 룬 칸이 확장팩까지 포함한 목록에서 고른다. 상인은 깊이와 상관없이 포함
  // Act 보스는 확장팩 액티브, 히든 보스는 확장팩 희귀 룬 (확률은 bossGem, 가진 수가 가장 적은 것부터)
  sixA: { fromDepth: 40, veinChance: 0.008, weights: { active: 1, common: 1.5, rare: 0.6 } },
};

/**
 * 6V 기본 채굴 전용 이득 (스킬 채굴은 그대로)
 * veinLootMul: 광맥을 기본 채굴로 부쉈을 때 정수·재료가 나올 확률에 곱한다, cooldownCutMs: 기본 채굴로 블록을 때릴 때마다 Q·E 재사용 대기 단축 (한 번 휘두를 때 한 번)
 */
export const ABYSS_BASIC_MINING = { veinLootMul: 1.3, cooldownCutMs: 120 };

/** 기본 공격과 몬스터 접촉 판정 */
export const ABYSS_COMBAT = {
  mineReach: 1.25, // 바라보는 쪽 타일을 캘 수 있는 거리
  autoTargetBonus: 0.15,
  monsterAggro: 7,
  monsterMeleeReach: 0.85,
  projectileHitRadius: 0.45,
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
 * 보물 상자. 청크마다 perChunk번 굴리고 하나마다 chance(× (1 + 상자·상인 특성))로 놓는다. 상자끼리 minGap칸 이상 떨어진다
 * 6Y: 일반 상자는 재료만(양 ×amountMul), 금색 상자는 장비나 높은 등급 젬을 반드시 준다. 심연 상자는 차원 석실 보상 전용(무게 없음)
 * 종류 무게 = base + 깊이 × perMeter (금색 0m 25% → 250m 35%)
 * highGem: 장비가 아닐 때 나오는 젬 { bonus 등급 단계, minTier 최저 등급 }
 * equip: [최저, 최고] 장비 희귀도, equipChance: 장비가 나올 확률, 장비가 아니면 gemChance로 젬
 * rareRune: 희귀 보조 룬 확률, essence: [최소, 최대] (깊이 비례 ×(1 + 깊이 × essencePerMeter))
 * material: [최소, 최대] 그 Act의 지역 재료, special: 추가 원정 재료 확률과 후보
 */
export const ABYSS_CHESTS = {
  perChunk: 3, chance: 0.212, minGap: 8, essencePerMeter: 0.01,
  tiers: {
    normal: { name: '일반 상자', weight: { base: 1, perMeter: 0 }, equipChance: 0, gemChance: 0, rareRune: 0, amountMul: 1.3, essence: [3, 6], material: [1, 2] },
    golden: { name: '금색 상자', weight: { base: 0.3333, perMeter: 0.00082 }, equip: [2, 3], equipChance: 0.75, gemChance: 1, highGem: { bonus: 1, minTier: 3 }, rareRune: 0.1, essence: [8, 14], material: [2, 3] },
    secret: { name: '비밀 보물 상자' }, // 7G 내용물은 abyssVillages.js SECRET_CHEST
    abyss: {
      name: '심연 상자', equip: [3, 4], equipChance: 1, gemChance: 0, rareRune: 0.25, essence: [20, 35], material: [2, 4],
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
  pricePerMeter: 0.01, equipPriceMul: 4, activeGemPrice: 60, rareRunePrice: 90, tierPriceMul: [1, 2.2, 4.5, 9, 18],
};

/**
 * 차원 포탈: 환생 1회 이상이면 fromDepth 이후 청크에 chance(× (1 + 포털 특성))로 1기
 * reenterCooldownMs: 돌아온 직후 다시 들어가지 않게 막는 시간
 * arena: 폭 29 지도 가운데 size×size 폐쇄 석실 (후퇴 포탈은 위, 보스는 가운데)
 */
export const ABYSS_PORTAL = {
  minRebirths: 1, fromDepth: 25, chance: 0.18, reenterCooldownMs: 1200,
  arena: { size: 19, top: 2, width: 29 },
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
