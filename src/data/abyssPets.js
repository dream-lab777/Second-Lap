// MVP 5C 심연 몬스터 포획 · 동행 펫 · 원정 아티팩트 · 심연 영웅 소환권 수치.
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
 * 동행 AI 공통
 * - follow: 영웅 뒤 distance칸 둘레에 칸마다 다른 자리로 따라온다. 영웅과 warpDistance칸 이상 벌어지면 영웅 옆 빈칸으로 순간 이동
 * - speedMul: 영웅 이동 속도 대비 (뒤처지지 않게 조금 빠르다)
 * - aggro: 영웅에게서 이 거리 안의 깨어 있는 몬스터를 노린다
 * - mineReach: 펫 몸에서 이만큼 안의 타일을 캔다
 */
export const ABYSS_PET_AI = {
  radius: 0.28,
  follow: { distance: 1.5, warpDistance: 8 },
  speedMul: 1.15,
  aggro: 6,
  meleeReach: 0.95,
  mineReach: 2.2,
  shotRadius: 0.28,
};

/**
 * 펫 8종: 동행 전투 방식과 고유 유틸
 * - kind: melee(달려가 문다) / ranged(탄을 쏜다: range, projSpeed, splash 폭발 반경, phase 벽 통과) / miner(채굴 우선)
 * - atkMul·mineMul: 영웅 공격력·채굴력 대비 비율 (Lv.1). attackMs: 공격·채굴 간격
 * - onHit: 맞힌 적에게 둔화 { mul, ms }
 * - tank: 몬스터 근접 공격을 대신 받는다 (hpMul: 영웅 최대 체력 대비, reviveMs: 쓰러진 뒤 다시 일어서는 시간)
 * - util: 동행하는 동안 영웅에게 붙는 효과 (core/abyss/abyssPets.js petUtilBonus가 합친다)
 *   miningMul 채굴력, visionAdd 시야(칸), atkMul 공격력, damageTakenMul 받는 피해, skillCooldownMul 스킬 대기,
 *   lootMul 정수·재료 드롭 확률(자석 회수), gemDropMul 몬스터 처치 젬 드롭, rareDropMul 광맥·보스 희귀 드롭(소환권 포함)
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
