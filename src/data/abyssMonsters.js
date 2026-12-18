// MVP 5A 심연 몬스터 8종과 Act 보스 3종.
// depth: [최소, 최대] 깊이(m)에서 나온다. 최대가 null이면 끝없이
// hp·damage는 0m 기준이며 깊이에 따라 ABYSS_SCALING으로 커진다. speed는 칸/초
// attack: melee(몸통 박치기) / ranged(탄을 쏜다: range, projSpeed)
// digs: 흙을 파며 다가온다, phase: 벽을 통과한다
// baseCaptureRate: 포획 기본 확률 (최종 = min(0.95, base × (1 + 포획 스탯/100)))
// petEffect·artifactEffect: 5C 펫·유물 효과 메타데이터 (지금은 표시만)
// id는 세이브(포획 기록)에 저장되므로 바꾸지 않는다
export const ABYSS_MONSTERS = {
  oreSlime: {
    id: 'oreSlime', name: '광석 슬라임', depth: [0, 50], weight: 5,
    hp: 22, damage: 6, speed: 1.6, attack: 'melee', attackMs: 900, exp: 10, baseCaptureRate: 0.16,
    petEffect: { mod: 'miningMul', value: 1.05, desc: '채굴력 +5%' },
    artifactEffect: { mod: 'expGainMul', value: 1.03, desc: '경험치 +3%' },
  },
  sonicBat: {
    id: 'sonicBat', name: '초음파 박쥐', depth: [0, 50], weight: 3,
    hp: 14, damage: 5, speed: 3, attack: 'ranged', range: 5, projSpeed: 6, attackMs: 1800, exp: 20, baseCaptureRate: 0.14, flies: true,
    petEffect: { mod: 'visionAdd', value: 0.5, desc: '시야 +0.5' },
    artifactEffect: { mod: 'moveSpeedMul', value: 1.03, desc: '이동 속도 +3%' },
  },
  caveMole: {
    id: 'caveMole', name: '동굴 두더지', depth: [10, 100], weight: 3,
    hp: 34, damage: 8, speed: 1.3, attack: 'melee', attackMs: 1000, exp: 15, baseCaptureRate: 0.12, digs: true,
    petEffect: { mod: 'blockMul', value: 1.1, desc: '타일 피해 +10%' },
    artifactEffect: { mod: 'miningMul', value: 1.04, desc: '채굴력 +4%' },
  },
  crystalSpider: {
    id: 'crystalSpider', name: '수정 거미', depth: [50, 100], weight: 4,
    hp: 40, damage: 10, speed: 2.6, attack: 'melee', attackMs: 750, exp: 20, baseCaptureRate: 0.1,
    petEffect: { mod: 'atkSpeedMul', value: 1.05, desc: '공격 속도 +5%' },
    artifactEffect: { mod: 'critAdd', value: 0.03, desc: '치명 +3%' },
  },
  frostSpirit: {
    id: 'frostSpirit', name: '서리 정령', depth: [50, 100], weight: 3,
    hp: 30, damage: 9, speed: 1.9, attack: 'ranged', range: 5.5, projSpeed: 5, attackMs: 2000, exp: 22, baseCaptureRate: 0.09, flies: true,
    slowOnHit: { mul: 0.7, ms: 1200 },
    petEffect: { mod: 'slowAdd', value: 0.1, desc: '스킬 둔화 +10%' },
    artifactEffect: { mod: 'hpMul', value: 1.04, desc: '최대 체력 +4%' },
  },
  lavaImp: {
    id: 'lavaImp', name: '용암 임프', depth: [100, null], weight: 4,
    hp: 48, damage: 13, speed: 2.4, attack: 'ranged', range: 6, projSpeed: 7, attackMs: 1600, exp: 28, baseCaptureRate: 0.07,
    petEffect: { mod: 'fireDamageMul', value: 1.1, desc: '화염 피해 +10%' },
    artifactEffect: { mod: 'atkMul', value: 1.04, desc: '공격력 +4%' },
  },
  fossilGolem: {
    id: 'fossilGolem', name: '화석 골렘', depth: [100, null], weight: 3,
    hp: 110, damage: 18, speed: 1.1, attack: 'melee', attackMs: 1300, exp: 38, baseCaptureRate: 0.06, digs: true,
    petEffect: { mod: 'shieldAdd', value: 0.05, desc: '보호막 +5%' },
    artifactEffect: { mod: 'hpMul', value: 1.06, desc: '최대 체력 +6%' },
  },
  abyssWraith: {
    id: 'abyssWraith', name: '심연 망령', depth: [70, null], weight: 1,
    hp: 60, damage: 15, speed: 2.2, attack: 'melee', attackMs: 1100, exp: 50, baseCaptureRate: 0.04, phase: true,
    petEffect: { mod: 'essenceGainMul', value: 1.05, desc: '정수 +5%' },
    artifactEffect: { mod: 'dashCooldownMul', value: 0.9, desc: '대시 대기 -10%' },
  },
};

export const ABYSS_MONSTER_IDS = Object.keys(ABYSS_MONSTERS);

/** 청크당 몬스터 수: base + 깊이 × perMeter (최대 max) */
export const ABYSS_SPAWN = { base: 4, perMeter: 0.04, max: 11, minDistanceFromStart: 6 };

/**
 * Act 보스. 처치하면 관문이 열리고 큰 경험치, 정수, 희귀 보조 룬, 원정 대장간 재료를 준다
 * slam: 텔레그래프 뒤 원형 강타 (radius, damageMul, everyMs)
 * summon: everyMs마다 adds 중 count마리 소환
 * rareRune: 처음 잡을 때 주는 희귀 보조 룬 (이후에는 RARE 목록에서 무작위)
 * materials: 원정 대장간 재료 (data/materials.js id)
 */
export const ABYSS_BOSSES = {
  caveLord: {
    id: 'caveLord', name: '동굴 군주', act: 1, hp: 1500, damage: 18, speed: 1.4, radius: 0.9, exp: 400, essence: 25,
    slam: { radius: 2.6, damageMul: 1.6, everyMs: 4200 },
    summon: { adds: ['oreSlime', 'sonicBat'], count: 2, everyMs: 9000 },
    rareRune: 'multiProjectile',
    materials: [{ id: 'rockShard', count: 6 }, { id: 'runeStone', count: 1 }, { id: 'runeExtractor', count: 1 }],
  },
  crystalQueen: {
    id: 'crystalQueen', name: '수정 여왕', act: 2, hp: 3600, damage: 26, speed: 1.6, radius: 0.95, exp: 1100, essence: 60,
    slam: { radius: 2.9, damageMul: 1.6, everyMs: 3800 },
    summon: { adds: ['crystalSpider', 'frostSpirit'], count: 2, everyMs: 8500 },
    rareRune: 'chainBounce',
    materials: [{ id: 'iceCrystal', count: 6 }, { id: 'runeWind', count: 1 }, { id: 'runeIron', count: 1 }],
  },
  abyssColossus: {
    id: 'abyssColossus', name: '심연의 거신', act: 3, hp: 7800, damage: 36, speed: 1.2, radius: 1.1, exp: 2600, essence: 120,
    slam: { radius: 3.2, damageMul: 1.7, everyMs: 3500 },
    summon: { adds: ['lavaImp', 'fossilGolem'], count: 2, everyMs: 8000 },
    rareRune: 'blastWave',
    materials: [{ id: 'obsidian', count: 6 }, { id: 'runeFlame', count: 1 }, { id: 'runeAbyss', count: 1 }],
  },
};

/**
 * MVP 5B 차원 포탈 너머 히든 보스 3종. 포탈 깊이와 환생 횟수로 하나가 고른다
 * (순서 = (floor(깊이 / 50) + 환생 횟수 - 1) % 3)
 * hp·damage는 0m·환생 1회 기준. 깊이는 ABYSS_SCALING(체력·피해), 환생 1회마다 rebirthMul만큼 더 강해진다
 * - slam: 예고 원 강타 / volley: 공허탄 count발을 spreadDeg 간격으로 산개
 * - barrage: 회전 수정 탄막 count발을 everyMs마다, 한 번에 turnDeg씩 돌린다 / mirrors: 부술 수 있는 반사 수정 소환
 *   (수정이 살아 있으면 보스가 받는 피해 ×shieldMul, 수정은 영웅에게 탄을 되쏜다)
 * - charge: 직선 돌진 예고(폭 width칸) 뒤 length칸 돌진 / lava: 영웅 둘레 3×3 용암 균열 예고 뒤 durationMs 장판
 * rewards: 경험치·정수, 원정 대장간 보스 재료(bossMaterial 중 하나 + fixed), 아레나 중앙 심연 상자
 */
export const ABYSS_HIDDEN_BOSSES = {
  voidDevourer: {
    id: 'voidDevourer', name: '공허의 포식자', hp: 2600, damage: 22, speed: 1.5, radius: 1, exp: 900, essence: 70,
    slam: { radius: 2.8, damageMul: 1.5, everyMs: 4000 },
    volley: { count: 3, spreadDeg: 22, speed: 6, range: 11, damageMul: 0.8, everyMs: 2600 },
  },
  crystalMirror: {
    id: 'crystalMirror', name: '수정 거울 군주', hp: 2300, damage: 20, speed: 1.1, radius: 0.95, exp: 900, essence: 70,
    barrage: { count: 8, speed: 4.5, range: 10, damageMul: 0.7, everyMs: 2200, turnDeg: 17 },
    mirrors: { count: 2, hp: 160, everyMs: 12000, shieldMul: 0.4, shotMs: 2400, distance: 4 },
  },
  abyssalSmith: {
    id: 'abyssalSmith', name: '심연의 대장장이', hp: 3000, damage: 26, speed: 1.3, radius: 1.05, exp: 900, essence: 70,
    charge: { length: 7, width: 1.6, telegraphMs: 800, damageMul: 1.6, everyMs: 4600 },
    lava: { size: 3, telegraphMs: 900, durationMs: 3500, tickMs: 500, damageMul: 0.35, everyMs: 5200 },
  },
};
export const ABYSS_HIDDEN_BOSS_IDS = Object.keys(ABYSS_HIDDEN_BOSSES);

/** 히든 보스 공통: 환생 배율, 보상 재료 */
export const ABYSS_HIDDEN_BOSS_RULES = {
  rebirthMul: 0.25,
  bossMaterial: ['golemCore', 'guardianHeart'],
  fixedMaterials: [{ id: 'runeExtractor', count: 1 }, { id: 'runeAbyss', count: 1 }],
};

/** 수정 거울 군주가 부르는 반사 수정. 움직이지 않고 영웅에게 탄을 되쏜다 (피해는 보스 피해 × damageMul) */
export const ABYSS_MIRROR_CRYSTAL = {
  id: 'mirrorCrystal', name: '반사 수정', hp: 160, damage: 0, damageMul: 0.5, speed: 0, attack: 'ranged', range: 9, projSpeed: 5,
  attackMs: 2400, exp: 20, baseCaptureRate: 0, stationary: true,
};
