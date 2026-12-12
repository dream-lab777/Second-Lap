export const MONSTERS = {
  mite: { id: 'mite', name: '땅굴 진드기', hp: 35, damage: 6, attackIntervalSec: 0.8, speed: 3.0, shards: 4 },
  beetle: { id: 'beetle', name: '바위 딱정벌레', hp: 140, damage: 14, attackIntervalSec: 1.3, speed: 2.0, shards: 15 },
};

/** 둥지 블록 종류 → 나오는 몬스터 */
export const NESTS = {
  nest: { monster: 'mite', count: 3 },
  eliteNest: { monster: 'beetle', count: 1 },
};
