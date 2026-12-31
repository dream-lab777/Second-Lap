// MVP 5C 심연 몬스터 포획(7F 보스 8종 포함) · 동행 펫 · 원정 아티팩트 · 심연 영웅 소환권 수치.
// 로직: core/abyss/abyssPets.js(기록·아티팩트), core/abyss/AbyssPet.js(동행 AI), core/abyssHero.js(원정 소환)
// 펫 id는 심연 몬스터 id(data/abyssMonsters.js)와 같고 세이브(abyss.pets)에 저장되므로 바꾸지 않는다

/**
 * 포획·성장 규칙
 * - levels[i] = Lv.(i+1)에 필요한 누적 포획 수 (Lv.1 = 1마리, Lv.5 = 15마리)
 * - powerPerLevel: 동행 펫 공격력·채굴력 +15%/레벨, artifactPerLevel: 원정 아티팩트 효과 +10%/레벨
 * - maxLevelEssence: 이미 Lv.5인 종을 또 잡으면 주는 심연의 정수
 * - baseSlots: 동행 칸 기본 수 (윤회 트리 petSlots 1단계마다 +1, 최대 maxSlots)
 */
export const ABYSS_PET_RULES = {
  levels: [1, 3, 6, 10, 15],
  powerPerLevel: 0.15,
  artifactPerLevel: 0.1,
  maxLevelEssence: 12,
  baseSlots: 1,
  maxSlots: 3,
};

/**
 * 7F 보스 포획. 보스를 쓰러뜨릴 때마다 한 번 굴린다: min(maxRate, 기본 확률 × (1 + 포획 스탯/100))
 * - rate: 원정 보스와 Act 보스, hiddenRate: 차원 포탈 히든 보스
 * - pity: 못 잡은 채 이 번째로 쓰러뜨리면 확정 (보스마다 따로 세고, 잡으면 0부터)
 * - levels·maxLevelEssence는 위와 같은 뜻 (Lv.5 뒤로 또 잡으면 정수)
 */
export const ABYSS_BOSS_CAPTURE = { rate: 0.03, hiddenRate: 0.025, maxRate: 0.15, pity: 15, levels: [1, 2, 4, 6, 9], maxLevelEssence: 40 };

/**
 * 동행 AI 공통
 * - follow: 영웅 뒤 distance칸 둘레에 칸마다 다른 자리로 따라온다. 영웅과 warpDistance칸 이상 벌어지면 영웅 옆 빈칸으로 순간 이동
 * - speedMul: 영웅 이동 속도 대비 (뒤처지지 않게 조금 빠르다)
 * - aggro: 영웅에게서 이 거리 안의 깨어 있는 몬스터를 노린다
 * - mineReach: 펫 몸에서 이만큼 안의 타일을 캔다
 * - splashMul: 광역 공격이 노린 적 말고 주변에 주는 피해 비율
 */
export const ABYSS_PET_AI = {
  radius: 0.28,
  follow: { distance: 1.5, warpDistance: 8 },
  speedMul: 1.15,
  aggro: 6,
  meleeReach: 0.95,
  mineReach: 2.2,
  shotRadius: 0.28,
  splashMul: 0.6,
};

/**
 * 일반·정예 펫 24종: 동행 전투 방식과 고유 유틸 (가운데 10종은 7F, 뒤 6종은 7G)
 * - kind: melee(달려가 문다) / ranged(탄을 쏜다: range, projSpeed, splash 폭발 반경, phase 벽 통과) / miner(채굴 우선)
 * - atkMul·mineMul: 영웅 공격력·채굴력 대비 비율 (Lv.1). attackMs: 공격·채굴 간격
 * - homing: 탄이 노린 적을 따라간다 (7G)
 * - onHit: 맞힌 적에게 둔화 { mul, ms }, poison: 맞힌 적에게 독 { ratio 한 번 피해 대비 총량, ms, tickMs }
 * - splash: 근접이면 물 때, 원거리면 탄이 터질 때 주변 피해 반경(칸)
 * - tank: 몬스터 근접 공격을 대신 받는다 (hpMul: 영웅 최대 체력 대비, reviveMs: 쓰러진 뒤 다시 일어서는 시간)
 * - util: 동행하는 동안 영웅에게 붙는 효과 (core/abyss/abyssPets.js petUtilBonus가 합친다)
 *   miningMul 채굴력, visionAdd 시야(칸), atkMul 공격력, damageTakenMul 받는 피해, skillCooldownMul 스킬 대기,
 *   hpMul 최대 체력, moveSpeedMul 이동 속도, attackSpeedMul 기본 공격 속도, bossDamageMul 보스 피해, skillDamageMul 스킬 피해,
 *   critAdd 치명타 확률, damageMul 모든 피해(공격·채굴), burnBlastMul 화상·폭발 피해,
 *   lootMul 정수·재료 드롭 확률(자석 회수), gemDropMul 몬스터 처치 젬 드롭, rareDropMul 광맥·보스 희귀 드롭(소환권 포함)
 *   regen: everyMs마다 최대 체력의 hpRatio만큼 회복 (7G)
 *   pulse: everyMs마다 radius칸 안 상자·광맥·상인·포탈 위치를 showMs 동안 표시
 */
export const ABYSS_PETS = {
  oreSlime: {
    kind: 'melee', atkMul: 0.35, mineMul: 0.5, attackMs: 900,
    util: { miningMul: 1.2, lootMul: 1.15 },
    utilDesc: '영웅·펫 채굴 피해 +20%, 자석 회수(정수·재료 드롭 +15%)',
  },
  sonicBat: {
    kind: 'ranged', atkMul: 0.3, mineMul: 0.3, attackMs: 1100, range: 4.5, projSpeed: 9,
    util: { visionAdd: 2, pulse: { everyMs: 4000, radius: 12, showMs: 2500 } },
    utilDesc: '시야 +2칸, 4초마다 초음파 펄스(12칸 안 상자·광맥·상인·포탈 표시)',
  },
  caveMole: {
    kind: 'miner', atkMul: 0.3, mineMul: 0.9, attackMs: 650,
    util: {},
    utilDesc: '채굴력 1.8배 굴착 (영웅 앞쪽·아래쪽 우선)',
  },
  crystalSpider: {
    kind: 'melee', atkMul: 0.4, mineMul: 0.35, attackMs: 800, onHit: { mul: 0.6, ms: 2500 },
    util: { gemDropMul: 1.2 },
    utilDesc: '공격 적중 시 적 이동 -40%(2.5초), 처치 시 스킬석·보조 룬 드롭 +20%',
  },
  frostSpirit: {
    kind: 'ranged', atkMul: 0.4, mineMul: 0.25, attackMs: 1300, range: 5, projSpeed: 8, element: 'frost',
    util: { skillCooldownMul: 0.9 },
    utilDesc: '냉기탄 지원 사격, 영웅 Q/E 재사용 대기 -10%',
  },
  lavaImp: {
    kind: 'ranged', atkMul: 0.45, mineMul: 0.3, attackMs: 1500, range: 4.5, projSpeed: 7, splash: 1, element: 'fire',
    util: { atkMul: 1.15 },
    utilDesc: '화염구 투척(주변 1칸 폭발), 영웅 공격력 +15%',
  },
  fossilGolem: {
    kind: 'melee', atkMul: 0.35, mineMul: 0.4, attackMs: 1100, tank: { hpMul: 0.9, reviveMs: 8000, taunt: 1.6 },
    util: { damageTakenMul: 0.85 },
    utilDesc: '근접 어그로 분산(쓰러지면 8초 뒤 부활), 영웅 받는 피해 -15%',
  },
  abyssWraith: {
    kind: 'ranged', atkMul: 0.4, mineMul: 0.2, attackMs: 1200, range: 5.5, projSpeed: 8, phase: true, element: 'void',
    util: { rareDropMul: 1.2 },
    utilDesc: '벽 통과 추적 공격, 광맥·보스 희귀 드롭(소환권·희귀 룬) +20%',
  },
  mite: {
    kind: 'melee', atkMul: 0.2, mineMul: 0.3, attackMs: 450,
    util: { atkMul: 1.06 },
    utilDesc: '빠르게 물어뜯기, 영웅 공격력 +6%',
  },
  beetle: {
    kind: 'melee', atkMul: 0.45, mineMul: 0.4, attackMs: 1300, tank: { hpMul: 0.6, reviveMs: 9000, taunt: 1.8 },
    util: { bossDamageMul: 1.05 },
    utilDesc: '근접 어그로 분산(쓰러지면 9초 뒤 부활), 보스 피해 +5%',
  },
  gravelCrab: {
    kind: 'miner', atkMul: 0.35, mineMul: 0.7, attackMs: 800,
    util: { miningMul: 1.08 },
    utilDesc: '집게로 함께 굴착, 영웅·펫 채굴 피해 +8%',
  },
  caveShroom: {
    kind: 'ranged', atkMul: 0.3, mineMul: 0.2, attackMs: 1600, range: 4.5, projSpeed: 6, poison: { ratio: 0.6, ms: 3000, tickMs: 500 },
    util: { lootMul: 1.1 },
    utilDesc: '독 포자탄(3초 동안 독), 정수·재료 드롭 +10%',
  },
  icicleHare: {
    kind: 'melee', atkMul: 0.3, mineMul: 0.3, attackMs: 850, onHit: { mul: 0.75, ms: 1200 },
    util: { moveSpeedMul: 1.06 },
    utilDesc: '적중 시 적 이동 -25%(1.2초), 영웅 이동 속도 +6%',
  },
  frostCrab: {
    kind: 'melee', atkMul: 0.35, mineMul: 0.35, attackMs: 1200, onHit: { mul: 0.7, ms: 1500 }, tank: { hpMul: 0.7, reviveMs: 9000, taunt: 1.6 },
    util: { damageTakenMul: 0.93 },
    utilDesc: '근접 어그로 분산과 냉기 집게, 영웅 받는 피해 -7%',
  },
  gearBug: {
    kind: 'melee', atkMul: 0.18, mineMul: 0.35, attackMs: 380,
    util: { attackSpeedMul: 1.06 },
    utilDesc: '톱니 연타, 영웅 기본 공격 속도 +6%',
  },
  shieldDrone: {
    kind: 'ranged', atkMul: 0.35, mineMul: 0.25, attackMs: 1200, range: 5, projSpeed: 11,
    util: { hpMul: 1.08 },
    utilDesc: '광선 지원 사격, 영웅 최대 체력 +8%',
  },
  emberLizard: {
    kind: 'ranged', atkMul: 0.38, mineMul: 0.25, attackMs: 1300, range: 4.5, projSpeed: 7, splash: 0.7, element: 'fire',
    util: { burnBlastMul: 1.08 },
    utilDesc: '불씨 뱉기(작은 폭발), 화상·폭발 피해 +8%',
  },
  magmaSnail: {
    kind: 'melee', atkMul: 0.5, mineMul: 0.45, attackMs: 1500, splash: 0.9, element: 'fire',
    util: { skillDamageMul: 1.05 },
    utilDesc: '느리고 묵직한 용암 몸통 박치기(주변 0.9칸), 스킬 피해 +5%',
  },
  mimic: {
    kind: 'melee', atkMul: 0.4, mineMul: 0.35, attackMs: 1000, leap: { range: 4, everyMs: 2400 },
    util: { lootMul: 1.18 },
    utilDesc: '입을 벌리고 돌진해 물기, 정수·재료 드롭 +18%',
  },
  glowJelly: {
    kind: 'ranged', atkMul: 0.3, mineMul: 0.2, attackMs: 1200, range: 4.5, projSpeed: 9,
    util: { regen: { everyMs: 4000, hpRatio: 0.02 } },
    utilDesc: '전기탄 지원 사격, 4초마다 영웅 최대 체력 2% 회복',
  },
  frostWolf: {
    kind: 'melee', atkMul: 0.2, mineMul: 0.3, attackMs: 420, onHit: { mul: 0.8, ms: 1500 },
    util: { moveSpeedMul: 1.08 },
    utilDesc: '빠른 연속 할퀴기(적 이동 -20%), 영웅 이동 속도 +8%',
  },
  ancientEye: {
    kind: 'ranged', atkMul: 0.38, mineMul: 0.2, attackMs: 1500, range: 5, projSpeed: 13, pierce: true,
    util: { critAdd: 0.04 },
    utilDesc: '줄지은 적을 꿰뚫는 광선, 치명타 확률 +4%p',
  },
  flameScorpion: {
    kind: 'melee', atkMul: 0.42, mineMul: 0.35, attackMs: 1200, element: 'fire', poison: { ratio: 0.6, ms: 2000, tickMs: 500, element: 'fire' },
    util: { burnBlastMul: 1.12 },
    utilDesc: '독침으로 2초 화상, 화염(화상)·폭발 피해 +12%',
  },
  voidMoth: {
    kind: 'ranged', atkMul: 0.42, mineMul: 0.2, attackMs: 1400, range: 5.5, projSpeed: 7, homing: true, element: 'void',
    util: { skillCooldownMul: 0.94 },
    utilDesc: '적을 따라가는 공허탄, 영웅 Q/E 재사용 대기 -6%',
  },
};

/**
 * 7F 보스 펫 8종. 일반 펫과 같은 동행 칸을 쓴다. 위 항목에 더해
 * - shots: 원거리 여러 발 { count, spreadDeg 간격 } 또는 { count, ring: true, turnDeg 쏠 때마다 도는 각 }, pierce: 관통
 * - leap: 멀리 있으면 이 거리(칸)까지 한 번에 뛰어든다 { range, everyMs }, venom: 물 때 같이 쏘는 독탄 { mul 공격 대비, range, projSpeed }
 * - mineArea: 캐는 칸 둘레 이만큼(칸)까지 함께 캔다, trail: 돌진한 자리에 남는 불 장판 { radius, ms, tickMs, ratio }
 */
export const ABYSS_BOSS_PETS = {
  golem: {
    kind: 'melee', atkMul: 0.6, mineMul: 0.6, attackMs: 1400, splash: 1.3,
    util: { damageTakenMul: 0.9 },
    utilDesc: '지진 강타(주변 1.3칸), 영웅 받는 피해 -10%',
  },
  guardian: {
    kind: 'ranged', atkMul: 0.5, mineMul: 0.3, attackMs: 1200, range: 6, projSpeed: 13, pierce: true,
    util: { bossDamageMul: 1.1 },
    utilDesc: '줄지은 적을 꿰뚫는 레이저, 보스 피해 +10%',
  },
  caveLord: {
    kind: 'melee', atkMul: 0.5, mineMul: 0.4, attackMs: 1000, onHit: { mul: 0.7, ms: 2000 }, poison: { ratio: 0.8, ms: 3000, tickMs: 500 },
    leap: { range: 4, everyMs: 2600 }, venom: { mul: 0.4, range: 5, projSpeed: 8 },
    util: {},
    utilDesc: '도약해 물고 독탄 발사, 적중한 적 이동 -30%와 3초 독',
  },
  crystalQueen: {
    kind: 'ranged', atkMul: 0.3, mineMul: 0.25, attackMs: 1200, range: 5.5, projSpeed: 9, shots: { count: 3, spreadDeg: 14 },
    util: { skillDamageMul: 1.1 },
    utilDesc: '세 갈래 수정 창, 스킬 피해 +10%',
  },
  abyssColossus: {
    kind: 'miner', atkMul: 0.7, mineMul: 0.8, attackMs: 1100, splash: 1.2, mineArea: 1,
    util: { miningMul: 1.25 },
    utilDesc: '둘레까지 부수는 광역 굴착과 강타, 영웅·펫 채굴 피해 +25%',
  },
  voidDevourer: {
    kind: 'ranged', atkMul: 0.28, mineMul: 0.25, attackMs: 1200, range: 5.5, projSpeed: 8, shots: { count: 3, spreadDeg: 22 }, phase: true, element: 'void',
    util: { damageMul: 1.1 },
    utilDesc: '벽을 지나는 공허탄 세 갈래, 모든 피해 +10%',
  },
  crystalMirror: {
    kind: 'ranged', atkMul: 0.22, mineMul: 0.25, attackMs: 1300, range: 5, projSpeed: 7, shots: { count: 6, ring: true, turnDeg: 17 },
    util: { critAdd: 0.06 },
    utilDesc: '사방으로 도는 수정 탄막, 치명타 확률 +6%p',
  },
  abyssalSmith: {
    kind: 'melee', atkMul: 0.55, mineMul: 0.45, attackMs: 1200, element: 'fire', leap: { range: 4.5, everyMs: 3000 },
    trail: { radius: 0.9, ms: 2000, tickMs: 500, ratio: 0.25 },
    util: { burnBlastMul: 1.15 },
    utilDesc: '화염 돌진과 작은 불 장판, 화상·폭발 피해 +15%',
  },
};

/**
 * 원정 영구 아티팩트 8종. 포획해 두기만 하면 원정 일반 스테이지와 토벌전 전체에 적용된다
 * Lv.1 기준 값이며 Lv.2~5는 레벨마다 효과의 크기(1에서 벗어난 몫)가 +10%씩 커진다
 * - mods: 판 전체 보정 (weapon이 있으면 그 무기만). core/statCalculator.js가 유물·장비처럼 합친다
 * - field: 판 규칙 보정 (core/GameState.js가 읽는다)
 *   coreHintRadiusAdd 코어 탐지 반경, buriedHintRadius 중층 유물·포탑 사전 힌트 반경, monsterSpeedMul 몬스터 이동,
 *   runeChanceMul 룬 드롭 확률 배율, chillRelief [한기] 페널티 완화 비율, ventDamageMul [지열 분출] 피해
 */
export const ABYSS_ARTIFACTS = {
  oreSlime: {
    name: '점액 용해', desc: '전 소인 블록 피해 +8%, 파편 획득 +5%',
    sources: [{ mods: { blockDamageMul: 1.08, shardBonusAdd: 0.05 } }],
  },
  sonicBat: {
    name: '초음파 탐지', desc: '코어 탐지 반경 +2칸, 중층 유물·포탑 사전 힌트',
    field: { coreHintRadiusAdd: 2, buriedHintRadius: 2.5 },
  },
  caveMole: {
    name: '땅굴 개척', desc: '곡괭이·망치 공격 속도 +8%',
    sources: [{ weapon: 'pickaxe', mods: { attackIntervalMul: 1 / 1.08 } }, { weapon: 'hammer', mods: { attackIntervalMul: 1 / 1.08 } }],
  },
  crystalSpider: {
    name: '수정 그물', desc: '원정 몬스터 이동 속도 -10%, 룬 드롭 확률 +25%',
    field: { monsterSpeedMul: 0.9, runeChanceMul: 1.25 },
  },
  frostSpirit: {
    name: '냉기 공명', desc: '빙결 [한기] 페널티 50% 완화, 마법사 사거리 +0.5칸',
    sources: [{ weapon: 'mage', mods: { rangeAdd: 0.5 } }],
    field: { chillRelief: 0.5 },
  },
  lavaImp: {
    name: '불씨 세례', desc: '화산 [지열 분출] 피해 -30%, 전 소인 광역·폭발 피해 +10%',
    sources: [{ mods: { areaDamageMul: 1.1 } }],
    field: { ventDamageMul: 0.7 },
  },
  fossilGolem: {
    name: '고대 외피', desc: '검/방패 최대 체력 +15%, 레이저 포탑에게 받는 피해 -15%',
    sources: [{ weapon: 'sword', mods: { hpMul: 1.15 } }, { mods: { turretDamageTakenMul: 0.85 } }],
  },
  abyssWraith: {
    name: '심연의 축복', desc: '원정 보스 피해 +15%, 에픽 +1.0%p · 전설 +0.2%p 소환 확률',
    sources: [{ mods: { bossDamagePctAdd: 0.15, rareChanceAdd: 0.01, legendChanceAdd: 0.002 } }],
  },
};

/**
 * 7F 보스 인장 8종. 보스를 포획해 두기만 하면 원정과 심연에 함께 적용된다. 세기는 아티팩트와 같이 레벨마다 +10%(Lv.5 ×1.4)
 * - mods: 원정 전 소인 (statCalculator), hero: 심연 영웅 (abyssProfile.heroStats. 이름은 펫 util과 같다)
 */
export const ABYSS_BOSS_SEALS = {
  golem: { name: '파수꾼의 인장', desc: '최대 체력 +3%', mods: { hpMul: 1.03 }, hero: { hpMul: 1.03 } },
  guardian: { name: '수호자의 인장', desc: '보스 피해 +3%', mods: { bossHitPctAdd: 0.03 }, hero: { bossDamageMul: 1.03 } },
  caveLord: { name: '동굴 군주의 인장', desc: '공격력 +2%', mods: { damagePctAdd: 0.02 }, hero: { atkMul: 1.02 } },
  crystalQueen: { name: '수정 여왕의 인장', desc: '원정 광역 · 심연 스킬 피해 +3%', mods: { areaDamageMul: 1.03 }, hero: { skillDamageMul: 1.03 } },
  abyssColossus: { name: '거신의 인장', desc: '채굴 피해 +3%', mods: { blockDamageMul: 1.03 }, hero: { miningMul: 1.03 } },
  voidDevourer: { name: '포식자의 인장', desc: '원정 파편 · 심연의 정수 +3%', mods: { shardBonusAdd: 0.03 }, hero: { essenceMul: 1.03 } },
  crystalMirror: { name: '거울 군주의 인장', desc: '원정 공격 속도 +2% · 심연 치명타 확률 +2%p', mods: { attackIntervalMul: 1 / 1.02 }, hero: { critAdd: 0.02 } },
  abyssalSmith: { name: '대장장이의 인장', desc: '받는 피해 -2%', mods: { damageTakenMul: 0.98 }, hero: { damageTakenMul: 0.98 } },
};

/**
 * 원정 [심연 영웅 소환]권 (abyss.expeditionSummonCharges). 6I부터 아주 귀한 전략 자원
 * - crystalVeinChance: crystalFromDepth(m) 아래 수정 광맥을 부술 때
 * - actBossChance: bossFromAct 이상의 Act 보스 처치 때, hiddenBossChance: 차원 포탈 히든 보스 처치 때
 * - 셋 모두 심연 망령을 동행하면 rareDropMul을 곱한다
 * - max: 새로 얻을 수 있는 상한. 전부터 더 가진 소환권(legacyMax까지)은 그대로 두고 더 얻는 것만 막는다
 */
export const ABYSS_SUMMON_CHARGES = {
  crystalVeinChance: 0.0015, crystalFromDepth: 100, actBossChance: 0.03, bossFromAct: 3, hiddenBossChance: 0.08, max: 5, legacyMax: 99,
};

/**
 * 원정 전장의 심연 영웅 (스테이지당 1회)
 * - template: 심연 기본 공격 종류 → 원정 병종 틀 (사거리·광역·이동 방식)
 * - 체급 = 그 병종 전설(희귀도 4) 소인 × power (min~max). power = min + (영웅 전투력 - 1) × perPower
 *   영웅 전투력 = (공격력/기본 + 채굴력/기본 + 최대 체력/기본) / 3 (장비·펫 효과 포함)
 * - skillRadius: Q/E 스킬을 원정 목표 둘레 이 반경(칸)의 광역 타격으로 바꾼다 (skillRadiusMax 상한)
 * - skillDamageCap: 스킬 한 번 피해 배율 상한 (기본 공격 대비)
 * - scale: 도트 크기 배율 (view)
 */
export const ABYSS_HERO_SUMMON = {
  template: { melee: 'sword', bolt: 'mage', quake: 'hammer' },
  power: { min: 1.2, max: 2, perPower: 0.16 },
  skillRadius: 1, skillRadiusMax: 2, skillDamageCap: 4,
  skillCooldownMinSec: 2,
};
