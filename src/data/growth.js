// 6H 룬·젬 공통 성장 규칙: 원정 룬(대장간)과 심연 6소켓 젬/보조 룬이 같이 쓴다. 해석은 core/growth.js

/** 등급 1~5 이름과 색 */
export const TIER_NAMES = ['일반', '고급', '희귀', '에픽', '전설'];
export const TIER_COLORS = ['#c9d2cc', '#7fd88a', '#6cb8ff', '#c58aff', '#ffb648'];

/**
 * - mergeCount: 같은 종류·같은 등급 3개 → 다음 등급 1개. 셋 중 가장 많이 키운 것의 레벨과 사용 경험치를 물려받는다
 * - 사용 레벨 1~maxLevel: 장착하고 싸우면 저절로 오른다. 다음 레벨까지 = floor(expBase × 레벨^expPower)
 */
export const GROWTH = { maxTier: 5, mergeCount: 3, maxLevel: 10, expPower: 1.5 };

/** 원정 룬: 효과 = mods × tierPower × (1 + levelPower × (레벨 - 1)). 1등급 Lv.1이 ×1 */
export const RUNE_GROWTH = {
  expBase: 40,
  tierPower: [1, 1.35, 1.75, 2.2, 2.7],
  levelPower: 0.05,
  /** 그 무기를 든 병종이 한 일마다 그 무기에 박힌 룬 모두가 얻는 사용 경험치 */
  gain: { block: 1, hit: 0.05, kill: 4, boss: 80 },
};

/** 심연 젬·보조 룬: 등급 배율. 레벨 배율은 abyssBalance.js의 ABYSS_GEM_LEVEL */
export const GEM_GROWTH = {
  expBase: 90,
  activeTierPower: [1, 1.2, 1.42, 1.68, 2],
  supportTierPower: [1, 1.12, 1.26, 1.42, 1.6],
  echoCap: 1, // 메아리 위력 상한 100%
  minCooldownMul: 0.45, // 신속 시전이 아무리 커도 재사용 대기는 45% 밑으로 줄지 않는다
  /** cast·hit는 그 스킬에 연결된 젬만, block·kill·boss는 소켓에 낀 젬 모두 */
  gain: { block: 1, cast: 2, hit: 0.25, kill: 3, boss: 80 },
};

/** 모든 히든 룬워드의 효과 배율: 조합에 쓴 룬·젬 중 가장 낮은 등급 기준 (T1~T5) */
export const RUNEWORD_TIER_POWER = [0.65, 0.8, 1, 1.15, 1.3];
