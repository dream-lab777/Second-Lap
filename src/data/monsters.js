// 몬스터. 체력과 피해는 스테이지 보정(stages.js의 STAGE_SCALING)을 곱해 쓴다.
// boss: 'mid' 중간 보스, 'final' 최종 보스. bodyRadius: 몸집 반지름(칸). 근접 공격이 닿는 거리에 더한다
// splash: 공격이 노린 소인 주변 몇 칸까지 함께 맞히는지 (0 = 한 명)
// 7F부터 원정과 심연이 같은 일반·정예 몬스터를 쓴다 (7G부터 24종) (목록과 그림은 data/monsterPool.js).
// 여기는 원정에서 쓰는 수치이고, 같은 id의 심연 수치는 data/abyssMonsters.js에 있다
// 특성(종류 이름이 아니라 데이터로):
// - damageTakenMul 받는 피해 배율(단단한 껍질), shot 원거리 공격 { range, speed, kind(그림), dot: { ratio, sec, tickSec } 독, chill: 맞은 소인 둔화 { moveMul, attackSpeedMul, sec } }
// - dash 돌진 { min, max 거리, speedMul, sec, everySec, damageMul }, chillTouch 때린·근접으로 때린 소인 둔화 { moveMul, attackSpeedMul, sec, reach }
// - barrier 짧은 보호막 { hpRatio, everySec, sec }, deathBurst 죽을 때 폭발 { radius, damageMul }
// 7G: disguise 닫힌 상자로 위장 { wakeSec, wakeDistance 소인이 이만큼(칸) 다가오면 } (맞으면 바로 깨어난다), lootMul 처치 파편·재료 배율, hold 이 거리(칸)에서 멈춰 선다
// - healAura 주변 아군 회복 { everySec, radius, hpRatio } (보스 제외), burnTouch 때린 소인 화상 { ratio 한 번 피해 대비 총량, sec, tickSec }
// - trail 지나간 자리의 불씨 { everySec, sec, radius, ratio, tickSec }, blink 먹잇감 둘레 빈칸으로 순간이동 { everySec, radius }
export const MONSTERS = {
  mite: { id: 'mite', name: '땅굴 진드기', hp: 35, damage: 6, attackIntervalSec: 0.8, speed: 3.0, shards: 4 },
  beetle: { id: 'beetle', name: '바위 딱정벌레', hp: 140, damage: 14, attackIntervalSec: 1.3, speed: 2.0, shards: 15 },
  // 암반
  gravelCrab: { id: 'gravelCrab', name: '자갈 집게', hp: 95, damage: 9, attackIntervalSec: 1.3, speed: 1.8, shards: 9, damageTakenMul: 0.65 },
  caveShroom: {
    id: 'caveShroom', name: '동굴 버섯', hp: 34, damage: 5, attackIntervalSec: 2, speed: 1.9, shards: 4,
    shot: { range: 3.2, speed: 4.5, kind: 'spore', dot: { ratio: 0.8, sec: 3, tickSec: 0.5 } },
  },
  // 빙결
  icicleHare: {
    id: 'icicleHare', name: '고드름 토끼', hp: 30, damage: 7, attackIntervalSec: 1.1, speed: 3.2, shards: 4,
    dash: { min: 1.4, max: 4.5, speedMul: 2.4, sec: 0.8, everySec: 4, damageMul: 1.5 },
  },
  frostCrab: {
    id: 'frostCrab', name: '서리 집게게', hp: 110, damage: 11, attackIntervalSec: 1.4, speed: 1.9, shards: 12, damageTakenMul: 0.75,
    chillTouch: { moveMul: 0.75, attackSpeedMul: 0.8, sec: 2, reach: 1.6 },
  },
  // 고대 기계
  gearBug: { id: 'gearBug', name: '태엽 톱니벌레', hp: 36, damage: 3.5, attackIntervalSec: 0.4, speed: 2.8, shards: 4 },
  shieldDrone: {
    id: 'shieldDrone', name: '방패 소형 드론', hp: 85, damage: 8, attackIntervalSec: 1.7, speed: 2.2, shards: 11,
    shot: { range: 3.6, speed: 9, kind: 'beam' }, barrier: { hpRatio: 0.3, everySec: 7, sec: 3 },
  },
  // 화산
  emberLizard: {
    id: 'emberLizard', name: '불씨 도마뱀', hp: 40, damage: 7, attackIntervalSec: 1.5, speed: 2.4, shards: 5,
    shot: { range: 3.4, speed: 6, kind: 'ember' },
  },
  magmaSnail: {
    id: 'magmaSnail', name: '용암 달팽이', hp: 190, damage: 12, attackIntervalSec: 1.5, speed: 1.3, shards: 15,
    deathBurst: { radius: 1.3, damageMul: 1.2 },
  },
  // 7F 심연에서 올라온 8종. 같은 둥지에서 나오는 원정 몬스터와 체력·피해를 맞춘다
  oreSlime: { id: 'oreSlime', name: '광석 슬라임', hp: 44, damage: 6, attackIntervalSec: 1.1, speed: 2.1, shards: 5 },
  sonicBat: {
    id: 'sonicBat', name: '초음파 박쥐', hp: 28, damage: 5, attackIntervalSec: 1.7, speed: 3.0, shards: 4,
    shot: { range: 3.3, speed: 7, kind: 'sonic' },
  },
  caveMole: { id: 'caveMole', name: '동굴 두더지', hp: 48, damage: 7, attackIntervalSec: 1.2, speed: 2.0, shards: 5 },
  crystalSpider: { id: 'crystalSpider', name: '수정 거미', hp: 34, damage: 6, attackIntervalSec: 0.9, speed: 3.0, shards: 5 },
  frostSpirit: {
    id: 'frostSpirit', name: '서리 정령', hp: 32, damage: 5, attackIntervalSec: 1.9, speed: 2.1, shards: 5,
    shot: { range: 3.4, speed: 5, kind: 'frost', chill: { moveMul: 0.8, attackSpeedMul: 0.9, sec: 1.5 } },
  },
  lavaImp: {
    id: 'lavaImp', name: '용암 임프', hp: 42, damage: 8, attackIntervalSec: 1.7, speed: 2.5, shards: 5,
    shot: { range: 3.5, speed: 6.5, kind: 'ember' },
  },
  fossilGolem: { id: 'fossilGolem', name: '화석 골렘', hp: 150, damage: 14, attackIntervalSec: 1.6, speed: 1.4, shards: 14, damageTakenMul: 0.85 },
  abyssWraith: {
    id: 'abyssWraith', name: '심연 망령', hp: 95, damage: 11, attackIntervalSec: 1.2, speed: 2.4, shards: 12,
    dash: { min: 1.4, max: 4, speedMul: 2.2, sec: 0.7, everySec: 5, damageMul: 1.4 },
  },
  // 7G 새로 그린 6종
  mimic: {
    id: 'mimic', name: '보물 미믹', hp: 130, damage: 15, attackIntervalSec: 1.1, speed: 2.4, shards: 14,
    disguise: { wakeSec: 1.4, wakeDistance: 1.5 }, lootMul: 3,
  },
  glowJelly: {
    id: 'glowJelly', name: '형광 해파리', hp: 36, damage: 4, attackIntervalSec: 1.9, speed: 1.8, shards: 5,
    shot: { range: 3.4, speed: 6, kind: 'spark' }, healAura: { everySec: 5, radius: 3, hpRatio: 0.08 },
  },
  frostWolf: {
    id: 'frostWolf', name: '서리 늑대', hp: 40, damage: 4, attackIntervalSec: 0.55, speed: 3.4, shards: 5,
    chillTouch: { moveMul: 0.8, attackSpeedMul: 1, sec: 1.5, reach: 0 },
  },
  ancientEye: {
    id: 'ancientEye', name: '고대 감시안', hp: 90, damage: 10, attackIntervalSec: 1.5, speed: 1.8, shards: 13, hold: 3.4,
    skills: { firstSec: 0.8, everySec: 2.4, order: ['laser'] },
    laser: { telegraphSec: 0.6, range: 4.2, width: 0.7, damageMul: 1.5 },
  },
  flameScorpion: {
    id: 'flameScorpion', name: '불꽃 전갈', hp: 120, damage: 11, attackIntervalSec: 1.4, speed: 2, shards: 14,
    burnTouch: { ratio: 0.6, sec: 2, tickSec: 0.5 }, trail: { everySec: 0.5, sec: 2, radius: 0.55, ratio: 0.3, tickSec: 0.5 },
  },
  voidMoth: {
    id: 'voidMoth', name: '공허 나방', hp: 80, damage: 11, attackIntervalSec: 1.6, speed: 2.2, shards: 14,
    shot: { range: 3.6, speed: 5, kind: 'void' }, blink: { everySec: 4, radius: 3 },
  },
  golem: {
    id: 'golem', name: '암반 파수꾼 골렘', boss: 'mid', hp: 1200, damage: 24, attackIntervalSec: 2.2, speed: 1.5,
    shards: 60, splash: 1.3, bodyRadius: 0.45,
    skills: { firstSec: 2.5, everySec: 4.7, order: ['quake', 'shell'] },
    quake: { telegraphSec: 1.2, radius: 2.2, damageMul: 1.8, knockback: 0.8, stunSec: 0.5 },
    shell: { hpRatio: 0.12, breakShards: 30 },
  },
  guardian: {
    id: 'guardian', name: '심연의 코어 수호자', boss: 'final', hp: 2200, damage: 33, attackIntervalSec: 1.9, speed: 1.7,
    shards: 150, splash: 0.6, bodyRadius: 0.6,
    skills: { firstSec: 2.5, everySec: 4.7, order: ['sweep', 'reinforce'] },
    sweep: { telegraphSec: 1.2, angleDeg: 60, range: 5, damageMul: 1.8 },
    reinforce: { monster: 'mite', count: 2, maxAlive: 4 },
  },
  // 심연 Act 보스 3종의 원정판. 이름과 그림은 심연과 같고 수치·패턴만 따로다 (등장 순서는 stages.js BOSS_WAVES)
  // enrage: 체력이 이 비율 아래면 leap은 두 번 이어 뛰고, cross는 대각선이 더해지고, rockfall은 낙석이 늘어난다
  caveLord: {
    id: 'caveLord', name: '동굴 군주', boss: 'mid', hp: 1300, damage: 24, attackIntervalSec: 2, speed: 1.6,
    shards: 80, splash: 1, bodyRadius: 0.45, enrage: 0.5,
    skills: { firstSec: 2.5, everySec: 4.6, order: ['leap', 'reinforce'] },
    leap: { telegraphSec: 1.1, range: 7, radius: 2.1, damageMul: 1.7, knockback: 0.7, stunSec: 0.4, againSec: 0.7 },
    reinforce: { monster: 'caveMole', count: 2, maxAlive: 4 },
  },
  crystalQueen: {
    id: 'crystalQueen', name: '수정 여왕', boss: 'final', hp: 2900, damage: 32, attackIntervalSec: 1.8, speed: 1.6,
    shards: 190, splash: 0.9, bodyRadius: 0.5, enrage: 0.5,
    skills: { firstSec: 2.5, everySec: 4.4, order: ['cross', 'reinforce', 'cross'] },
    cross: { telegraphSec: 1.1, length: 6, width: 1.1, damageMul: 1.6, chill: { moveMul: 0.65, attackSpeedMul: 0.75, sec: 2 } },
    reinforce: { monster: 'crystalSpider', count: 2, maxAlive: 4 },
  },
  abyssColossus: {
    id: 'abyssColossus', name: '심연의 거신', boss: 'final', hp: 1700, damage: 28, attackIntervalSec: 2.3, speed: 1.3,
    shards: 120, splash: 1.3, bodyRadius: 0.6, enrage: 0.5,
    skills: { firstSec: 2.5, everySec: 4.6, order: ['rockfall', 'quake'] },
    rockfall: { telegraphSec: 1.2, range: 8, radius: 1.3, count: 3, enrageCount: 5, damageMul: 1.5, knockback: 0.4, stunSec: 0.3 },
    quake: { telegraphSec: 1.2, radius: 2.3, damageMul: 1.7, knockback: 0.8, stunSec: 0.5 },
  },
};

/**
 * 둥지 블록 종류 → 테마별 몬스터 가중치 (6I). 둥지가 열릴 때 한 마리씩 따로 굴린다.
 * 마릿수는 맵 크기를 따른다 (stages.js MAP_SIZES의 pack). 정예 둥지에서 나온 몬스터는 '정예'
 */
export const NEST_POOLS = {
  nest: {
    rock: { mite: 3, caveShroom: 2, oreSlime: 2, caveMole: 1, glowJelly: 1 },
    ice: { icicleHare: 3, mite: 2, crystalSpider: 2, frostSpirit: 1, frostWolf: 2, glowJelly: 1 },
    machine: { gearBug: 3, mite: 2, sonicBat: 2 },
    volcano: { emberLizard: 3, mite: 2, lavaImp: 2 },
  },
  eliteNest: {
    rock: { gravelCrab: 3, beetle: 2, fossilGolem: 1, mimic: 0.4 },
    ice: { frostCrab: 3, beetle: 2, mimic: 0.4 },
    machine: { shieldDrone: 3, beetle: 2, abyssWraith: 1, ancientEye: 2, mimic: 0.4 },
    volcano: { magmaSnail: 3, beetle: 2, flameScorpion: 2, voidMoth: 1, mimic: 0.4 },
  },
};

/** 7G from 스테이지부터 모든 테마의 둥지 풀에 더하는 몬스터 (이미 있는 종은 위 가중치를 쓴다) */
export const NEST_LATE = { from: 21, eliteNest: { voidMoth: 1 } };

/** 7D 정예 둥지에서 나온 정예의 등장 보호막: sec초 동안 받는 피해 × damageTakenMul */
export const ELITE_GUARD = { sec: 1, damageTakenMul: 0.5 };

/**
 * 준보스 (6I): 토벌전을 깬 보스가 약해져서 일반 스테이지 중층의 정예 둥지 하나에 숨어 나온다.
 * raid: raids 기록에서 이 토벌전을 1회 이상 클리어해야 하고, from 스테이지부터, 그 보스가 정식으로 나오는 스테이지는 뺀다
 * hpMul·damageMul·sizeMul: 원본 보스 대비 배율, skills: 쓰는 패턴, shards: 처치 파편
 */
export const SUB_BOSSES = {
  golem: { raid: 'golem', from: 6, hpMul: 0.45, damageMul: 0.65, sizeMul: 0.8, skills: ['quake'], shards: 40 },
  guardian: { raid: 'guardian', from: 11, hpMul: 0.45, damageMul: 0.65, sizeMul: 0.8, skills: ['sweep'], shards: 80 },
};
