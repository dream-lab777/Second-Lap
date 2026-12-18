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
