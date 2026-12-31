// MVP 5A 심연 몬스터와 Act 보스 3종. 7F부터 원정 몬스터 10종도 심연 수치로 함께 나온다 (공용 목록은 data/monsterPool.js).
// depth: [최소, 최대] 깊이(m)에서 나온다. 최대가 null이면 끝없이
// hp·damage는 0m 기준이며 깊이에 따라 ABYSS_SCALING으로 커진다. speed는 칸/초
// attack: melee(몸통 박치기) / ranged(탄을 쏜다: range, projSpeed)
// digs: 흙을 파며 다가온다, phase: 벽을 통과한다
// 7G (core/abyss/abyssTraits.js): disguise 닫힌 상자로 위장 { wakeDistance }, lootMul 정수·재료 배율, healAura { everyMs, radius, hpRatio },
//   laser 조준선 예고 뒤 직선 관통 { range, width, telegraphMs, damageMul, everyMs }, burnOnHit 영웅 화상 { ratio, ms, tickMs },
//   trail 지나간 자리의 불씨 { everyMs, ms, radius, ratio, tickMs }, blink 영웅 둘레 빈칸으로 순간이동 { everyMs, radius }, homing 유도 탄 { turnDegPerSec, ms }
// baseCaptureRate: 포획 기본 확률 (최종 = min(0.95, base × (1 + 포획 스탯/100)))
// 5C 포획한 몬스터의 동행 펫 행동·유틸과 원정 아티팩트는 data/abyssPets.js에 같은 id로 둔다
// id는 세이브(포획 기록)에 저장되므로 바꾸지 않는다
export const ABYSS_MONSTERS = {
  oreSlime: {
    id: 'oreSlime', name: '광석 슬라임', depth: [0, 50], weight: 5,
    hp: 22, damage: 6, speed: 1.6, attack: 'melee', attackMs: 900, exp: 10, baseCaptureRate: 0.16,
  },
  sonicBat: {
    id: 'sonicBat', name: '초음파 박쥐', depth: [0, 50], weight: 3,
    hp: 14, damage: 5, speed: 3, attack: 'ranged', range: 5, projSpeed: 6, attackMs: 1800, exp: 20, baseCaptureRate: 0.14, flies: true,
  },
  caveMole: {
    id: 'caveMole', name: '동굴 두더지', depth: [10, 100], weight: 3,
    hp: 34, damage: 8, speed: 1.3, attack: 'melee', attackMs: 1000, exp: 15, baseCaptureRate: 0.12, digs: true,
  },
  crystalSpider: {
    id: 'crystalSpider', name: '수정 거미', depth: [50, 100], weight: 4,
    hp: 40, damage: 10, speed: 2.6, attack: 'melee', attackMs: 750, exp: 20, baseCaptureRate: 0.1,
  },
  frostSpirit: {
    id: 'frostSpirit', name: '서리 정령', depth: [50, 100], weight: 3,
    hp: 30, damage: 9, speed: 1.9, attack: 'ranged', range: 5.5, projSpeed: 5, attackMs: 2000, exp: 22, baseCaptureRate: 0.09, flies: true,
    slowOnHit: { mul: 0.7, ms: 1200 },
  },
  lavaImp: {
    id: 'lavaImp', name: '용암 임프', depth: [100, null], weight: 4,
    hp: 48, damage: 13, speed: 2.4, attack: 'ranged', range: 6, projSpeed: 7, attackMs: 1600, exp: 28, baseCaptureRate: 0.07,
  },
  fossilGolem: {
    id: 'fossilGolem', name: '화석 골렘', depth: [100, null], weight: 3,
    hp: 110, damage: 18, speed: 1.1, attack: 'melee', attackMs: 1300, exp: 38, baseCaptureRate: 0.06, digs: true,
  },
  abyssWraith: {
    id: 'abyssWraith', name: '심연 망령', depth: [70, null], weight: 1,
    hp: 60, damage: 15, speed: 2.2, attack: 'melee', attackMs: 1100, exp: 50, baseCaptureRate: 0.04, phase: true,
  },
  // 7F 원정에서 내려온 10종. Act 1
  mite: {
    id: 'mite', name: '땅굴 진드기', depth: [0, 50], weight: 3,
    hp: 16, damage: 5, speed: 2.6, attack: 'melee', attackMs: 800, exp: 10, baseCaptureRate: 0.15,
  },
  caveShroom: {
    id: 'caveShroom', name: '동굴 버섯', depth: [0, 50], weight: 2,
    hp: 20, damage: 5, speed: 0.9, attack: 'ranged', range: 4.5, projSpeed: 4.5, attackMs: 2200, exp: 14, baseCaptureRate: 0.13,
  },
  gravelCrab: {
    id: 'gravelCrab', name: '자갈 집게', depth: [0, 50], weight: 1,
    hp: 42, damage: 8, speed: 1.2, attack: 'melee', attackMs: 1300, exp: 18, baseCaptureRate: 0.12,
  },
  // Act 2
  icicleHare: {
    id: 'icicleHare', name: '고드름 토끼', depth: [50, 100], weight: 3,
    hp: 28, damage: 9, speed: 3, attack: 'melee', attackMs: 1000, exp: 19, baseCaptureRate: 0.1,
  },
  frostCrab: {
    id: 'frostCrab', name: '서리 집게게', depth: [50, 100], weight: 2,
    hp: 62, damage: 11, speed: 1.5, attack: 'melee', attackMs: 1400, exp: 26, baseCaptureRate: 0.09,
    slowOnHit: { mul: 0.75, ms: 1000 },
  },
  gearBug: {
    id: 'gearBug', name: '태엽 톱니벌레', depth: [50, 100], weight: 3,
    hp: 32, damage: 6, speed: 2.4, attack: 'melee', attackMs: 450, exp: 20, baseCaptureRate: 0.1,
  },
  // Act 3부터
  emberLizard: {
    id: 'emberLizard', name: '불씨 도마뱀', depth: [100, null], weight: 3,
    hp: 42, damage: 12, speed: 2.2, attack: 'ranged', range: 5, projSpeed: 6.5, attackMs: 1700, exp: 27, baseCaptureRate: 0.07,
  },
  magmaSnail: {
    id: 'magmaSnail', name: '용암 달팽이', depth: [100, null], weight: 2,
    hp: 115, damage: 16, speed: 1, attack: 'melee', attackMs: 1500, exp: 36, baseCaptureRate: 0.06,
  },
  shieldDrone: {
    id: 'shieldDrone', name: '방패 소형 드론', depth: [100, null], weight: 2,
    hp: 72, damage: 12, speed: 1.9, attack: 'ranged', range: 5.5, projSpeed: 8, attackMs: 1900, exp: 32, baseCaptureRate: 0.06, flies: true,
  },
  beetle: {
    id: 'beetle', name: '바위 딱정벌레', depth: [100, null], weight: 2,
    hp: 90, damage: 17, speed: 1.8, attack: 'melee', attackMs: 1300, exp: 34, baseCaptureRate: 0.07,
  },
  // 7G 새로 그린 6종
  mimic: {
    id: 'mimic', name: '보물 미믹', depth: [0, null], weight: 0.3,
    hp: 80, damage: 11, speed: 2.5, attack: 'melee', attackMs: 1000, exp: 60, baseCaptureRate: 0.08,
    disguise: { wakeDistance: 1.5 }, lootMul: 3,
  },
  glowJelly: {
    id: 'glowJelly', name: '형광 해파리', depth: [0, 100], weight: 2,
    hp: 24, damage: 5, speed: 1.3, attack: 'ranged', range: 5, projSpeed: 5.5, attackMs: 2100, exp: 18, baseCaptureRate: 0.13, flies: true,
    healAura: { everyMs: 5000, radius: 3, hpRatio: 0.08 },
  },
  frostWolf: {
    id: 'frostWolf', name: '서리 늑대', depth: [50, 100], weight: 3,
    hp: 36, damage: 7, speed: 3.2, attack: 'melee', attackMs: 550, exp: 22, baseCaptureRate: 0.11,
    slowOnHit: { mul: 0.8, ms: 1500 },
  },
  ancientEye: {
    id: 'ancientEye', name: '고대 감시안', depth: [50, 150], weight: 2,
    hp: 70, damage: 12, speed: 1.5, attack: 'laser', attackMs: 1500, exp: 36, baseCaptureRate: 0.07, flies: true,
    laser: { range: 4.2, width: 0.7, telegraphMs: 600, damageMul: 1.4, everyMs: 2600 },
  },
  flameScorpion: {
    id: 'flameScorpion', name: '불꽃 전갈', depth: [100, null], weight: 2,
    hp: 96, damage: 15, speed: 1.8, attack: 'melee', attackMs: 1300, exp: 36, baseCaptureRate: 0.07,
    burnOnHit: { ratio: 0.6, ms: 2000, tickMs: 500 }, trail: { everyMs: 450, ms: 2000, radius: 0.5, ratio: 0.3, tickMs: 500 },
  },
  voidMoth: {
    id: 'voidMoth', name: '공허 나방', depth: [100, null], weight: 1.5,
    hp: 62, damage: 14, speed: 2, attack: 'ranged', range: 5.5, projSpeed: 4.6, attackMs: 1900, exp: 44, baseCaptureRate: 0.05, flies: true,
    blink: { everyMs: 4000, radius: 3 }, homing: { turnDegPerSec: 80, ms: 1600 },
  },
};

export const ABYSS_MONSTER_IDS = Object.keys(ABYSS_MONSTERS);

/** 청크당 몬스터 수: base + 깊이 × perMeter (최대 max) */
export const ABYSS_SPAWN = { base: 4, perMeter: 0.04, max: 11, minDistanceFromStart: 6, restRows: 22, restCols: 28 };

/**
 * 6G 보스 공통 규칙 (core/abyss/abyssBosses.js)
 * phase2At: 체력이 이 비율 이하로 처음 내려가면 2페이즈. roarMs: 포효하며 멈춰 있는 시간, phase2CooldownMul: 공격 쿨타임 배율
 * burstResist (6J): 짧은 시간에 몰린 피해일수록 덜 받는다. 최근 windowSec초 동안 받은 피해(최대 체력 비율/초)가 freeRate를 넘으면
 *   넘은 만큼은 로그로만 늘어난다. 룬워드·환생으로 화력이 몇 배가 돼도 패턴을 몇 번은 보게 하고, 느린 화력은 손해 보지 않는다
 * nearDist·farDist: 패턴 가중치가 near에서 far로 바뀌는 영웅 거리(칸). firstDelay: 첫 패턴까지 = patternGapMs × 이 값
 */
export const ABYSS_BOSS_RULES = {
  phase2At: 0.5, roarMs: 600, phase2CooldownMul: 0.85, phase2FirstDelay: 0.3,
  nearDist: 2.5, farDist: 6, firstDelay: 0.6, webLingerMs: 150,
  burstResist: { windowSec: 2, freeRate: 0.0072 },
};

/**
 * Act 보스. 처치하면 관문이 열리고 큰 경험치, 정수, 희귀 보조 룬, 원정 대장간 재료를 준다
 * attackMs: 몸이 닿을 때 치는 간격, patternGapMs: 패턴이 끝난 뒤 다음 패턴까지
 * patterns: 쓸 수 있는 패턴 id → 거리별 가중치 { near, far, phase2Only? }. 같은 이름의 항목이 그 패턴의 수치이고,
 *   그 안의 phase2는 2페이즈에서 덮어쓰는 값이다. telegraphMs 예고 시간, damageMul 보스 피해 배율, radius 반경(칸)
 * - slam: 영웅 자리 예고 원 강타 / leapSlam: 예고 원으로 뛰어올라 강타 (count번 연속, airMs 공중 시간)
 * - webField: 영웅 둘레 거미줄 장판 count곳, 안에서 이동 속도 ×slowMul / venomFan: 부채꼴 독탄 count발
 * - crystalCross: 십자 관통 광선, diagonal이면 diagonalMs 뒤 X자 한 번 더 / homingShards: 완만히 휘는 수정 창
 * - frostRing: 보스 둘레 도넛 폭발 (inner 안쪽은 안전) + 둔화
 * - quakeWave: 영웅 쪽으로 가까운 곳부터 steps번 / gravityPull: pullMs 동안 speed칸/초로 끌어당긴 뒤 폭발
 * - rockfall: 영웅 둘레 count[최소, 최대]곳 낙석을 waves번
 * summon: 패턴과 별도로 everyMs마다 adds 중 count마리 소환
 * rareRune: 처음 잡을 때 주는 희귀 보조 룬 (이후에는 RARE 목록에서 무작위)
 * materials: 원정 대장간 재료 (data/materials.js id). chance가 있으면 그 확률로 (6I: 룬은 40%)
 */
export const ABYSS_BOSSES = {
  caveLord: {
    id: 'caveLord', name: '동굴 군주', act: 1, recommendLevel: 14, hp: 7500, damage: 21, speed: 1.4, radius: 0.9, exp: 400, essence: 25,
    attackMs: 2200, patternGapMs: 2600,
    patterns: { slam: { near: 3, far: 1 }, leapSlam: { near: 1, far: 3 }, webField: { near: 1.5, far: 2 }, venomFan: { near: 1, far: 3 } },
    slam: { radius: 2.6, damageMul: 1.6, telegraphMs: 900 },
    leapSlam: { radius: 2.2, damageMul: 1.5, telegraphMs: 850, airMs: 350, maxDistance: 8, count: 1, phase2: { count: 2 } },
    webField: { count: 2, radius: 1.5, spread: [0.8, 2.4], telegraphMs: 500, durationMs: 4500, slowMul: 0.65 },
    venomFan: { count: 3, spreadDeg: 16, speed: 6.5, range: 9, damageMul: 0.8, telegraphMs: 450, id: 'venom', phase2: { count: 5 } },
    summon: { adds: ['oreSlime', 'sonicBat'], count: 2, everyMs: 9000 },
    rareRune: 'multiProjectile',
    materials: [{ id: 'rockShard', count: 6 }, { id: 'runeStone', count: 1, chance: 0.4 }, { id: 'runeExtractor', count: 1 }],
  },
  crystalQueen: {
    id: 'crystalQueen', name: '수정 여왕', act: 2, recommendLevel: 26, hp: 18000, damage: 36, speed: 1.6, radius: 0.95, exp: 1100, essence: 60,
    attackMs: 2200, patternGapMs: 2400,
    patterns: { slam: { near: 3, far: 1 }, crystalCross: { near: 1, far: 3 }, homingShards: { near: 1, far: 3 }, frostRing: { near: 3, far: 1 } },
    slam: { radius: 2.9, damageMul: 1.6, telegraphMs: 900 },
    crystalCross: { length: 13, width: 1.1, damageMul: 1.4, telegraphMs: 850, diagonalMs: 500, diagonal: false, phase2: { diagonal: true } },
    homingShards: { count: 3, spreadDeg: 40, speed: 4.2, range: 13, damageMul: 0.75, turnDegPerSec: 75, homingMs: 2200, telegraphMs: 350, id: 'crystalQueen' },
    frostRing: { inner: 1.8, outer: 4.6, damageMul: 1.3, telegraphMs: 950, slow: { mul: 0.6, ms: 1500 } },
    summon: { adds: ['crystalSpider', 'frostSpirit'], count: 2, everyMs: 8500 },
    rareRune: 'chainBounce',
    materials: [{ id: 'iceCrystal', count: 6 }, { id: 'runeWind', count: 1, chance: 0.4 }, { id: 'runeIron', count: 1, chance: 0.4 }],
  },
  abyssColossus: {
    id: 'abyssColossus', name: '심연의 거신', act: 3, recommendLevel: 38, hp: 39000, damage: 50, speed: 1.2, radius: 1.1, exp: 2600, essence: 120,
    attackMs: 2200, patternGapMs: 2200,
    patterns: { slam: { near: 3, far: 1 }, quakeWave: { near: 1.5, far: 3 }, gravityPull: { near: 3, far: 1.5 }, rockfall: { near: 1, far: 3 } },
    slam: { radius: 3.2, damageMul: 1.7, telegraphMs: 900 },
    quakeWave: { steps: 3, firstDistance: 1.9, stepDistance: 2.1, radius: 1.45, damageMul: 1.3, telegraphMs: 750, stepMs: 280 },
    gravityPull: { pullMs: 1000, pullRadius: 8, speed: 2.4, radius: 2.6, damageMul: 1.8, phase2: { speed: 2.4 * 1.3 } },
    rockfall: { count: [5, 6], spread: 4.2, radius: 1.15, minGap: 1.5, damageMul: 1.1, telegraphMs: 900, waves: 1, waveGapMs: 550, phase2: { waves: 2 } },
    summon: { adds: ['lavaImp', 'fossilGolem'], count: 2, everyMs: 8000 },
    rareRune: 'blastWave',
    materials: [{ id: 'obsidian', count: 6 }, { id: 'runeFlame', count: 1, chance: 0.4 }, { id: 'runeAbyss', count: 1, chance: 0.4 }],
  },
};

/**
 * MVP 5B 차원 포탈 너머 히든 보스 3종. 포탈 깊이와 환생 횟수로 하나가 고른다
 * (순서 = (floor(깊이 / 50) + 환생 횟수 - 1) % 3)
 * hp·damage는 0m·환생 1회 기준. 깊이는 ABYSS_SCALING(체력·피해), 환생 1회마다 rebirthMul만큼 더 강해진다
 * 패턴 수치는 위 ABYSS_BOSSES와 같은 규칙. 히든 보스만 쓰는 패턴:
 * - volley: 공허탄 count발을 spreadDeg 간격으로 산개 / shadowBlink(2페이즈): 영웅 등 뒤 빈칸으로 순간이동한 뒤 예고 강타
 * - barrage: 회전 수정 탄막 count발씩 waves번, 한 번에 turnDeg씩 돌린다 (alternate면 쓸 때마다 도는 방향이 바뀐다)
 * - linkBeam(2페이즈): 살아 있는 반사 수정 두 개를 잇는 위험 광선. 수정이 깨지면 끊긴다
 * - mirrors: 패턴과 별도로 everyMs마다 부술 수 있는 반사 수정을 채운다 (살아 있으면 보스가 받는 피해 ×shieldMul, 영웅에게 탄을 되쏜다)
 * - charge: 직선 돌진 예고(폭 width칸) 뒤 length칸 돌진. count번 이어서, zigzagDeg씩 엇갈린다. trail이 있으면 지나온 길에 불길이 남는다
 * - lava: 영웅 둘레 size×size 용암 균열 예고 뒤 durationMs 장판
 * rewards: 경험치·정수, 원정 대장간 보스 재료(bossMaterial 중 하나 + fixed), 아레나 중앙 심연 상자
 */
export const ABYSS_HIDDEN_BOSSES = {
  voidDevourer: {
    id: 'voidDevourer', name: '공허의 포식자', hp: 13000, damage: 22, speed: 1.5, radius: 1, exp: 900, essence: 70,
    attackMs: 2200, patternGapMs: 1700,
    patterns: { slam: { near: 3, far: 1 }, volley: { near: 1, far: 3 }, gravityPull: { near: 2, far: 1 }, shadowBlink: { near: 1, far: 3, phase2Only: true } },
    slam: { radius: 2.8, damageMul: 1.5, telegraphMs: 900 },
    volley: { count: 3, spreadDeg: 22, speed: 6, range: 11, damageMul: 0.8, phase2: { count: 5 } },
    gravityPull: { pullMs: 1000, pullRadius: 7, speed: 2, radius: 2.4, damageMul: 1.4, phase2: { speed: 2 * 1.3 } },
    shadowBlink: { behind: 1.7, radius: 2.3, damageMul: 1.5, telegraphMs: 650 },
  },
  crystalMirror: {
    id: 'crystalMirror', name: '수정 거울 군주', hp: 10500, damage: 20, speed: 1.1, radius: 0.95, exp: 900, essence: 70,
    attackMs: 2200, patternGapMs: 1700,
    patterns: { slam: { near: 3, far: 1 }, barrage: { near: 1.5, far: 3 }, homingShards: { near: 1, far: 2 }, linkBeam: { near: 3, far: 3, phase2Only: true } },
    slam: { radius: 2.5, damageMul: 1.5, telegraphMs: 900 },
    barrage: { count: 8, speed: 4.5, range: 10, damageMul: 0.7, turnDeg: 17, waves: 1, waveMs: 280, alternate: false, phase2: { waves: 3, alternate: true } },
    homingShards: { count: 2, spreadDeg: 60, speed: 4, range: 12, damageMul: 0.7, turnDegPerSec: 65, homingMs: 2000, telegraphMs: 350, id: 'crystalMirror' },
    linkBeam: { width: 0.8, damageMul: 0.9, telegraphMs: 800, durationMs: 1800, tickMs: 450 },
    mirrors: { count: 2, hp: 160, everyMs: 12000, shieldMul: 0.4, shotMs: 2400, distance: 4 },
  },
  abyssalSmith: {
    id: 'abyssalSmith', name: '심연의 대장장이', hp: 14000, damage: 23, speed: 1.3, radius: 1.05, exp: 900, essence: 70,
    attackMs: 2200, patternGapMs: 2000,
    patterns: { slam: { near: 3, far: 1 }, charge: { near: 1, far: 3 }, lava: { near: 2, far: 2 } },
    slam: { radius: 2.6, damageMul: 1.5, telegraphMs: 900 },
    charge: {
      length: 7, width: 1.6, telegraphMs: 800, damageMul: 1.6, count: 1, zigzagDeg: 0, trail: null,
      phase2: { count: 2, zigzagDeg: 14, trail: { width: 1.2, durationMs: 2500, tickMs: 500, damageMul: 0.35 } },
    },
    lava: { size: 3, telegraphMs: 900, durationMs: 3500, tickMs: 500, damageMul: 0.35 },
  },
};
export const ABYSS_HIDDEN_BOSS_IDS = Object.keys(ABYSS_HIDDEN_BOSSES);

/** 히든 보스 공통: 환생 배율, 보상 재료 */
export const ABYSS_HIDDEN_BOSS_RULES = {
  rebirthMul: 0.4,
  bossMaterial: ['golemCore', 'guardianHeart'],
  fixedMaterials: [{ id: 'runeExtractor', count: 1 }, { id: 'runeAbyss', count: 1, chance: 0.4 }],
};

/** 수정 거울 군주가 부르는 반사 수정. 움직이지 않고 영웅에게 탄을 되쏜다 (피해는 보스 피해 × damageMul) */
export const ABYSS_MIRROR_CRYSTAL = {
  id: 'mirrorCrystal', name: '반사 수정', hp: 160, damage: 0, damageMul: 0.5, speed: 0, attack: 'ranged', range: 9, projSpeed: 5,
  attackMs: 2400, exp: 20, baseCaptureRate: 0, stationary: true,
};
