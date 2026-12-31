// 6H 원정 무기·부적·룬 드롭 (제작을 대신한다). 굴리는 곳은 core/gearDrops.js

/**
 * 원정 장비 희귀도 1~5. statMul: 기본 스탯 배율, sockets: 무기 소켓 수 [1칸, 2칸, 3칸] 확률, refundMul: 분해 재료 배율
 * 5단계까지 만들던 장비(v5 이하 세이브)는 일반 무기·부적 = 1, 보스 무기·부적 = 2로 옮긴다
 */
export const GEAR_RARITIES = {
  1: { name: '일반', statMul: 1, sockets: [0.7, 0.26, 0.04], refundMul: 1 },
  2: { name: '고급', statMul: 1.1, sockets: [0.42, 0.44, 0.14], refundMul: 1.5 },
  3: { name: '에픽', statMul: 1.22, sockets: [0.16, 0.5, 0.34], refundMul: 2.2 },
  4: { name: '전설', statMul: 1.36, sockets: [0.04, 0.36, 0.6], refundMul: 3.2 },
  5: { name: '신화', statMul: 1.6, sockets: [0, 0, 1], refundMul: 4 }, // 6Z-1 data/mythic.js 6종만. 드롭 구간에서는 나오지 않는다
};
export const LEGACY_GEAR_RARITY = { normal: 1, boss: 2 };

/**
 * 드롭 구간. 스테이지·토벌전·심연 깊이가 높을수록 뒤 구간을 쓴다 (핵심 재미: 깊이 갈수록 희귀도·소켓·룬 등급이 오른다)
 * gear: 희귀도 1~4 확률, rune: 룬 등급 1~5 확률
 */
export const DROP_BANDS = [
  { id: 'early', gear: [0.86, 0.13, 0.01, 0], rune: [1, 0, 0, 0, 0] },
  { id: 'mid', gear: [0.6, 0.32, 0.075, 0.005], rune: [0.94, 0.06, 0, 0, 0] },
  { id: 'late', gear: [0.36, 0.42, 0.19, 0.03], rune: [0.78, 0.2, 0.02, 0, 0] },
  { id: 'hard', gear: [0.14, 0.4, 0.35, 0.11], rune: [0.52, 0.36, 0.11, 0.01, 0] },
  { id: 'peak', gear: [0.05, 0.28, 0.45, 0.22], rune: [0.32, 0.4, 0.23, 0.05, 0] },
];
/** 원정 스테이지 → 구간 번호 (from 이상이면 그 구간. 뒤쪽이 우선) */
export const STAGE_BANDS = [{ from: 1, band: 0 }, { from: 6, band: 1 }, { from: 11, band: 2 }, { from: 21, band: 3 }, { from: 31, band: 4 }];
/** 보스·토벌전은 그 스테이지 구간보다 이만큼 높은 구간으로 굴린다 */
export const BOSS_BAND_BONUS = 1;
export const RAID_BANDS = { golem: 2, guardian: 3 };

/**
 * 장비 드롭 자리. chance: 확률, charm: 나온 장비가 부적일 비율, boss: 보스 부산물 장비일 비율 (그 보스의 부산물)
 * - relicBlock 묻힌 유물 블록, elite 정예 둥지 몬스터, subBoss 준보스, clear 스테이지 클리어, boss 보스 처치, raid 토벌전 클리어(1개 확정 + chance로 하나 더)
 * - armor: 방어구(6L)가 따로 하나 나올 확률
 * 지역은 그 스테이지 테마 주재료, 부산물은 몬스터 부산물 둘 중 하나. 무기 병종은 네 가지가 고르게 나온다
 */
export const GEAR_DROPS = {
  relicBlock: { chance: 0.12, armor: 0.015, charm: 0.3, boss: 0 },
  elite: { chance: 0.04, armor: 0.01, charm: 0.4, boss: 0 },
  clear: { chance: 0.35, armor: 0.08, charm: 0.25, boss: 0 },
  subBoss: { chance: 0.25, armor: 0.12, charm: 0.25, boss: 0.35 }, // 6I 준보스
  boss: { chance: 0.7, armor: 0.22, charm: 0.2, boss: 0.75 },
  raid: { chance: 0.4, armor: 0.35, charm: 0.2, boss: 1, guaranteed: 1 },
};
/** 보스 id → 그 보스의 장비 부산물 (data/forge.js FORGE_BYPRODUCTS) */
export const BOSS_BYPRODUCTS = { golem: 'golemCore', guardian: 'guardianHeart', caveLord: 'golemCore', crystalQueen: 'guardianHeart', abyssColossus: 'golemCore' };
