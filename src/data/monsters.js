// 몬스터. 체력과 피해는 스테이지 보정(stages.js의 STAGE_SCALING)을 곱해 쓴다.
// boss: 'mid' 중간 보스, 'final' 최종 보스. bodyRadius: 몸집 반지름(칸). 근접 공격이 닿는 거리에 더한다
// splash: 공격이 노린 소인 주변 몇 칸까지 함께 맞히는지 (0 = 한 명)
// 특수 몬스터는 이후 스테이지 확장 때 같은 모양으로 추가한다
export const MONSTERS = {
  mite: { id: 'mite', name: '땅굴 진드기', hp: 35, damage: 6, attackIntervalSec: 0.8, speed: 3.0, shards: 4 },
  beetle: { id: 'beetle', name: '바위 딱정벌레', hp: 140, damage: 14, attackIntervalSec: 1.3, speed: 2.0, shards: 15 },
  golem: {
    id: 'golem', name: '암반 파수꾼 골렘', boss: 'mid', hp: 900, damage: 20, attackIntervalSec: 2.2, speed: 1.5,
    shards: 60, splash: 1.3, bodyRadius: 0.45,
    skills: { firstSec: 3, everySec: 6, order: ['quake', 'shell'] },
    quake: { telegraphSec: 0.9, radius: 2.2, damageMul: 0.9, knockback: 0.8, stunSec: 0.5 },
    shell: { hpRatio: 0.12, breakShards: 30 },
  },
  guardian: {
    id: 'guardian', name: '심연의 코어 수호자', boss: 'final', hp: 2200, damage: 30, attackIntervalSec: 1.9, speed: 1.7,
    shards: 150, splash: 0.6, bodyRadius: 0.6,
    skills: { firstSec: 3, everySec: 6, order: ['sweep', 'reinforce'] },
    sweep: { telegraphSec: 0.95, angleDeg: 60, range: 5, damageMul: 0.9 },
    reinforce: { monster: 'mite', count: 2, maxAlive: 4 },
  },
};

/** 둥지 블록 종류 → 나오는 몬스터 */
export const NESTS = {
  nest: { monster: 'mite', count: 3 },
  eliteNest: { monster: 'beetle', count: 1 },
};
