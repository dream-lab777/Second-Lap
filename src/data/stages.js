// 스테이지(덩어리) 정의. 반지름 단위는 칸
export const STAGES = {
  lump: {
    id: 'lump',
    name: '미확인 덩어리',
    gridSize: 40,
    radius: 18.1, // 평균 반지름 (격자 40 기준. 다른 크기는 radiusRatio로 바꾼다)
    radiusRatio: 0.452, // 반지름 = 격자 크기 × 이 값
    wobble: 0.9, // 외곽이 울퉁불퉁한 정도 (비정형)
    rockRatio: 0.64, // 외피 두께 = 반지름 × (1 - rockRatio). 외곽에서 이보다 깊으면 중층
    // 6O 흩어진 1×1 코어. count: 개수, depth: 가장 깊은 자리 깊이의 이 비율 이상인 중층에만 놓는다 (얕으면 보스가 너무 일찍 나온다)
    // spacing: 코어끼리 직선 거리(칸), 맵 크기별, minSpacing: 자리가 모자랄 때 줄이는 하한, sectors: 덩어리를 네 방향으로 나눠 코어가 있어야 하는 최소 방향 수
    cores: { count: 7, depth: 0.55, spacing: { 32: 6, 40: 8, 46: 9, 52: 10 }, minSpacing: 4, sectors: 4 },
    buried: { relic: 3, nest: 3, eliteNest: 2 }, // 중층에 묻는 특수 블록 수
    pack: { nest: [3, 3], eliteNest: [1, 1] }, // 둥지 하나에서 나오는 몬스터 수
    buriedSpacing: 4, // 특수 블록끼리 떨어지는 최소 칸 수
    turrets: [0, 0], // 레이저 포탑 수 [최소, 최대]. 스테이지별 수는 MAP_SIZES
    turretSpacing: 8, // 포탑끼리 떨어지는 최소 칸 수
    silhouette: 'round',
  },
};

/**
 * 스테이지 번호별 맵 크기 (MVP 4.5A, 7A에서 약 2.5배 넓이로 확대). 위에서부터 처음 맞는 규칙을 쓴다.
 * upTo: 이 번호까지의 도입 스테이지. every 스테이지마다 offset번째 (5, 15, 25... 대형 / 10, 20, 30... 초대형)
 * margin: 덩어리 바깥 빈 땅 두께(칸). 소인이 나타나는 자리
 * hpMul: 외피·중층·묻힌 블록(코어·포탑 제외) 체력 배율. 넓어진 만큼 무르게 해 판 시간을 지킨다
 * gainMul: 블록 하나로 얻는 숙련도·룬 경험치·지역 재료 확률 배율. 블록 수가 늘어도 판당 성장이 그대로이게 한다
 * boss: 보스가 나올 때쯤 소인이 더 많이 모여 있어 보스 체력·피해에 더 곱하는 배율
 * buried·turrets는 그 크기에서 묻는 특수 블록(7E-1: 유물은 2·3·4개로 드물게)과 포탑 수, pack은 둥지 하나에서 나오는 몬스터 수 [최소, 최대]
 */
export const MAP_SIZES = [
  { upTo: 2, name: '도입', gridSize: 32, margin: 4, hpMul: 0.8, gainMul: 0.6, buried: { relic: 2, nest: 5, eliteNest: 2 }, pack: { nest: [3, 3], eliteNest: [1, 1] }, turrets: [1, 2] },
  { every: 10, offset: 0, name: '초대형', gridSize: 52, margin: 6, hpMul: 0.7, gainMul: 0.45, boss: { hpMul: 1.3, damageMul: 1.7 }, buried: { relic: 4, nest: 8, eliteNest: 4 }, pack: { nest: [5, 6], eliteNest: [1, 2] }, turrets: [5, 6] },
  { every: 10, offset: 5, name: '대형', gridSize: 46, margin: 5, hpMul: 0.7, gainMul: 0.45, boss: { hpMul: 1.3, damageMul: 1.6 }, buried: { relic: 4, nest: 8, eliteNest: 3 }, pack: { nest: [4, 4], eliteNest: [1, 2] }, turrets: [3, 4] },
  { every: 1, offset: 0, name: '보통', gridSize: 40, margin: 5, hpMul: 0.6, gainMul: 0.4, buried: { relic: 3, nest: 7, eliteNest: 3 }, pack: { nest: [3, 3], eliteNest: [1, 1] }, turrets: [2, 3] },
];

/**
 * 덩어리 실루엣 6종. 스테이지 번호 순서대로 SILHOUETTE_CYCLE을 돈다 (테마 4종과 엇갈려 조합이 바뀐다).
 * 모양 계산은 core/stageGenerator.js의 SHAPES가 id별로 맡는다. 수치는 반지름 R에 대한 비율
 * shellMul: 외피 두께 배율 (팔다리가 가는 모양은 얇게 해서 중층이 남게 한다)
 */
export const SILHOUETTES = {
  round: { id: 'round', name: '불규칙 암석', shellMul: 1 },
  chest: { id: 'chest', name: '거대 보물상자', shellMul: 0.85, halfW: 0.92, halfH: 0.7, knob: 0.16, lock: 0.14 },
  ruin: { id: 'ruin', name: '십자형 고대 유적', shellMul: 0.7, arm: 0.44, plaza: 0.64, erode: 0.35 },
  crystal: { id: 'crystal', name: '수정 군집', shellMul: 0.7, base: 0.74, spikes: [5, 7], spikeWidth: 0.34 },
  cave: { id: 'cave', name: '동굴 암반', shellMul: 1, cavities: [3, 4], cavityRadius: [1.2, 1.9] },
  statue: { id: 'statue', name: '고대 모루상', shellMul: 0.6 },
};

export const SILHOUETTE_CYCLE = ['round', 'chest', 'ruin', 'crystal', 'cave', 'statue'];

/**
 * 원정(일반 스테이지) 보스 보정 (6O). 흩어진 코어는 예전 3×3 코어보다 얕아 보스가 30~50초 일찍 나온다.
 * 그만큼 체력·피해를 낮추고, 보스가 나타나는 순간 비상 파편을 준다. 토벌전·심연 보스에는 쓰지 않는다
 */
export const EXPEDITION_BOSS = { hpMul: 0.7, damageMul: 0.8, alertShards: 200 };

/**
 * 코어 은닉 (MVP 4.5A, 6O 흩어진 코어). 드러나기 전에는 중층 블록처럼 보인다.
 * 아직 드러나지 않은 코어에서 radius칸(직선 거리) 안의 블록을 부수거나 파고 있으면 everySec마다 가장 가까운 코어 쪽을 가리키는 신호가 난다.
 * 남은 코어가 lastCount개 이하면 반경이 lastRadius로 넓어지고, 숨은 코어 자리가 희미하게 반짝인다
 */
export const CORE_HINT = { radius: 4, everySec: 2.5, lastCount: 2, lastRadius: 6.5 };

/**
 * 보스 토벌전 (MVP 4.5A). unlockStage를 처음 클리어하면 열린다.
 * stage: 체력·피해 배율을 가져올 스테이지 번호. arena: 경기장 한 변(칸), ring: 바깥 작은 암석 고리
 * turrets: 보스 옆 호위 포탑 수, turretDistance: 보스에서 떨어진 칸 수
 * startShards: 경기장에 캘 덩어리가 거의 없어 처음에 한 번에 받는 파편. 4.5C부터 페이즈 파편·그로기 보상(phase)이 중반 수급을 맡는다
 * drops: 클리어 확정 보상 (보스 처치 드롭 대신 이것만 준다)
 */
export const RAIDS = {
  golem: {
    id: 'golem', name: '골렘 토벌전', boss: 'golem', unlockStage: 5, stage: 5, theme: 'rock',
    arena: 25, ring: { inner: 9.7, outer: 11.6, gaps: 4, gapWidth: 0.42 }, turrets: 2, turretDistance: 4.5, startShards: 200, bossHpMul: 3.2,
    phase: { phaseShards: 130, groggyShards: 90, crystalHp: 90 },
    drops: [
      { id: 'golemCore', chance: 1 }, { id: 'golemCore', chance: 0.5 },
      { id: 'runeExtractor', chance: 1 }, { id: 'runeAbyss', chance: 0.4 },
    ],
  },
  guardian: {
    id: 'guardian', name: '수호자 토벌전', boss: 'guardian', unlockStage: 10, stage: 10, theme: 'rock',
    arena: 25, ring: { inner: 9.7, outer: 11.6, gaps: 4, gapWidth: 0.42 }, turrets: 2, turretDistance: 4.5, startShards: 350, bossHpMul: 4.2,
    phase: { phaseShards: 220, groggyShards: 150, crystalHp: 130 },
    drops: [
      { id: 'guardianHeart', chance: 1 }, { id: 'guardianHeart', chance: 0.5 },
      { id: 'runeExtractor', chance: 1 }, { id: 'runeAbyss', chance: 0.45 },
    ],
  },
};

/**
 * 보스 토벌전 페이즈 (MVP 4.5C). 보스 체력이 thresholds 비율 아래로 처음 내려갈 때마다 한 번씩:
 * - 페이즈 파편: 보스 자리에서 phaseShards만큼 파편이 튀어 나와 들어온다
 * - 동력 수정 crystals기가 보스에게서 crystalDistance(칸) 떨어진 빈칸에 솟는다.
 *   하나라도 살아 있으면 보스가 받는 피해 × shieldMul (−40%)
 * - 그 수정을 모두 부수면 보스가 groggySec초 그로기(이동·공격 멈춤), 그동안 받는 피해 × groggyDamageMul, 보너스 파편 groggyShards
 * 토벌전마다 다른 값(파편, 수정 체력)은 RAIDS의 phase에 둔다. crystalHp는 스테이지 블록 체력 배율을 곱해 쓴다
 */
export const RAID_PHASES = {
  thresholds: [0.9, 0.6, 0.3], // 첫 단계는 일찍: 시작 파편만으로 버티는 구간이 길면 보스를 깎기도 전에 전멸한다
  crystals: 2,
  crystalDistance: [2.5, 4.5],
  shieldMul: 0.6,
  groggySec: 3,
  groggyDamageMul: 1.5,
};

export const DEFAULT_STAGE = 'lump';

/**
 * 덩어리 테마 4종. 스테이지 번호 순서대로 돌아가며 나온다 (THEME_CYCLE).
 * gimmick은 속성 상성이 아닌 순수 메커니즘이며 core/GameState.js가 type별로 처리한다.
 * material/runes: 이 테마에서 나오는 지역 주재료(materials.js)와 룬 두 종(runes.js, 6H)
 */
export const THEMES = {
  rock: { id: 'rock', name: '일반 암반', desc: '특별한 기믹 없음', material: 'rockShard', runes: ['runeStone', 'runePierce'], gimmick: null },
  ice: {
    id: 'ice', name: '빙결 수정', desc: '[한기] 근접 소인 공격·이동 속도 -15%', material: 'iceCrystal', runes: ['runeWind', 'runeFrost'],
    // 공격 속도 -15% = 공격 간격 ÷ 0.85. appliesTo: 'melee'는 사거리 0인 무기
    gimmick: { type: 'chill', appliesTo: 'melee', mods: { attackIntervalMul: 1 / 0.85, speedMul: 0.85 } },
  },
  machine: {
    id: 'machine', name: '고대 기계', desc: '[자가 수복] 8초마다 상처 난 노출 중층 블록 일부가 체력 10% 회복',
    material: 'ancientGear', runes: ['runeIron', 'runeBolt'],
    // share: 상처 난 노출 중층 블록 중 회복하는 비율, maxBlocks: 한 번에 회복하는 최대 수
    gimmick: { type: 'repair', everySec: 8, healRatio: 0.1, share: 0.5, maxBlocks: 12 },
  },
  volcano: {
    id: 'volcano', name: '화산 흑요석', desc: '[지열 분출] 10초마다 붉은 경고 뒤 지열이 솟아 주변 소인에게 피해',
    material: 'obsidian', runes: ['runeFlame', 'runeEmber'],
    // vents: 분출 지점 수 [최소, 최대]. 지점은 노출 블록과 맞닿은 열린 칸. radius 안의 소인이 damage만큼 맞는다
    gimmick: { type: 'vents', everySec: 10, vents: [2, 3], warnSec: 1.5, radius: 1.2, damage: 8 },
  },
};

export const THEME_CYCLE = ['rock', 'ice', 'machine', 'volcano'];

/** 스테이지가 1 오를 때마다 더해지는 배율. 1스테이지 = ×1 */
export const STAGE_SCALING = {
  blockHpPerStage: 0.08, // 모든 블록 체력
  monsterHpPerStage: 0.1, // 몬스터·보스 체력
  monsterDamagePerStage: 0.05, // 몬스터·보스 공격력과 지열 분출 피해
};

/**
 * 강화 체크포인트 구간 (6J). from 스테이지를 넘으면 to 스테이지까지 직선 배율에 (1 + 값)을 거듭 곱하고, 그 뒤로는 멈춘 값을 유지한다.
 * 11~20: 보스 두 마리와 준보스에 맞춰 +5 장비가 필요한 벽을 완만하게 세운다
 */
export const MID_SCALING = {
  from: 10, to: 20,
  blockHpPerStage: 0.03,
  monsterHpPerStage: 0.06,
  monsterDamagePerStage: 0.08,
  turretPerStage: 0.045,
};

/**
 * 7D 둥지 몬스터 존재감: from 스테이지를 넘으면 to 스테이지까지 고르게 올라 hpMul·damageMul에 닿고 그 뒤로 유지한다.
 * 둥지에서 나온 일반·정예 몬스터에만 곱한다. 보스·준보스·증원은 그대로
 */
export const NEST_SCALING = { from: 10, to: 14, hpMul: 1.5, damageMul: 1.6 };

/**
 * 고난도 구간 (MVP 5C). from 스테이지를 넘으면 위 배율에 스테이지마다 (1 + 값)을 거듭 곱한다.
 * 포탑 체력·공격력은 블록·몬스터 대신 turretPerStage로 키운다
 * 6J: 11~20 구간이 올라간 만큼 급커브를 눌렀다 (목표: +8 장비·T2~T3 룬·아티팩트로 25~30스테이지 승률 60~80%)
 */
export const HARD_SCALING = {
  from: 20,
  blockHpPerStage: 0.07,
  monsterHpPerStage: 0.085,
  monsterDamagePerStage: 0.05,
  turretPerStage: 0.06,
};

/**
 * 보스 등장 순서. 코어와 맞닿은 블록이 처음 노출될 때 나온다. every 스테이지마다 list를 차례로 쓰고,
 * 끝까지 가면 loopFrom번째부터 되풀이한다 (5 골렘, 10 수호자+골렘, 15 동굴 군주, 20 수정 여왕, 25 심연의 거신, 30 수호자+골렘, 35 동굴 군주…)
 */
export const BOSS_WAVES = {
  every: 5, loopFrom: 2,
  list: [['golem'], ['guardian', 'golem'], ['caveLord'], ['crystalQueen'], ['abyssColossus'], ['guardian', 'golem']],
};
