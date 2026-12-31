// 6I 양방향 드롭 (배타 아님). 원정에서도 심연 젬·보조 룬이, 심연에서도 원정 장비·룬·강화 재료가 나온다.
// 처음부터 낮은 확률로 나오고, 스테이지·깊이가 오를수록 확률과 등급이 함께 오른다. 굴리는 곳은 core/crossDrops.js

/**
 * 원정 → 심연 젬. bands: from 스테이지 이상이면 그 구간 (뒤쪽이 우선)
 * chance: 자리별 확률 (relicBlock 묻힌 유물, elite 정예, subBoss 준보스, boss 보스, clear 클리어)
 * pool: 액티브 / 일반 보조 룬 / 희귀 보조 룬 가중치, tiers: 등급 1~5 확률
 */
export const EXPEDITION_GEMS = {
  bands: [
    { from: 1, chance: { relicBlock: 0.01, elite: 0.012, subBoss: 0.1, boss: 0.12, clear: 0.06 }, pool: { active: 2, common: 5, rare: 0 }, tiers: [1, 0, 0, 0, 0] },
    { from: 11, chance: { relicBlock: 0.025, elite: 0.03, subBoss: 0.25, boss: 0.4, clear: 0.2 }, pool: { active: 3, common: 5, rare: 0.6 }, tiers: [0.62, 0.32, 0.06, 0, 0] },
    { from: 21, chance: { relicBlock: 0.04, elite: 0.05, subBoss: 0.4, boss: 0.65, clear: 0.35 }, pool: { active: 3, common: 4, rare: 1.5 }, tiers: [0.32, 0.46, 0.22, 0, 0] },
  ],
  /** 토벌전 클리어 (스테이지 구간 대신 쓴다) */
  raids: {
    golem: { chance: 0.4, pool: { active: 3, common: 5, rare: 0.6 }, tiers: [0.6, 0.34, 0.06, 0, 0] },
    guardian: { chance: 0.55, pool: { active: 3, common: 4, rare: 1.2 }, tiers: [0.4, 0.42, 0.18, 0, 0] },
  },
};

/**
 * 심연 → 원정 장비·룬·강화 재료. 얻는 순간 원정 가방에 적립되고 쓰러져도 잃지 않는다
 * bands: from 깊이(m) 이상이면 그 구간. band는 gearDrops.js DROP_BANDS 번호(희귀도·소켓·룬 등급), mul은 확률 배율
 * places: rune·gear·armor(7E-1 심연 전용 방어구: 심연 가방으로)·material 확률, bandBonus: 더 높은 구간으로 굴리는 단계 수 (황금·심연 상자, 보스)
 */
export const ABYSS_TO_EXPEDITION = {
  bands: [
    { from: 0, band: 0, mul: 1 },
    { from: 50, band: 1, mul: 1.6 },
    { from: 100, band: 2, mul: 2.2 },
    { from: 150, band: 3, mul: 2.8 },
    { from: 250, band: 4, mul: 3.2 },
  ],
  places: {
    vein: { rune: 0.004, gear: 0.002, armor: 0, material: 0.01, bandBonus: 0 },
    monster: { rune: 0.002, gear: 0.0015, armor: 0, material: 0.004, bandBonus: 0 },
    normal: { rune: 0, gear: 0, armor: 0, material: 0.12, bandBonus: 0 }, // 6Y 재료 전용
    golden: { rune: 0.14, gear: 0.08, armor: 0.05, material: 0.15, bandBonus: 1 },
    abyss: { rune: 0.15, gear: 0.18, armor: 0.1, material: 0.3, bandBonus: 1 },
    actBoss: { rune: 0.18, gear: 0.22, armor: 0.16, material: 0.35, bandBonus: 1 },
    hiddenBoss: { rune: 0.26, gear: 0.3, armor: 0.22, material: 0.4, bandBonus: 1 },
  },
  charmShare: 0.25, // 나온 장비가 부적일 비율
  bossShare: 0.3, // 보스·심연 상자에서 나온 장비가 원정 보스 부산물 장비일 비율 (bandBonus가 있는 자리만)
  armorBossShare: 0.18, // 보스·황금 상자의 방어구가 보스 방어구일 비율 (아래 둘 가운데 하나)
  armorDeepShare: 0.35, // 나머지 가운데 심연의 로브일 비율
  bossByproducts: ['golemCore', 'guardianHeart'],
  // 강화 재료: 구간이 높을수록 많이, special은 이 구간부터 보스 부산물·룬 추출석도
  material: { count: [2, 3, 4, 5, 6], specialFrom: 2, specialChance: 0.25, special: ['runeExtractor', 'golemCore', 'guardianHeart'] },
};
