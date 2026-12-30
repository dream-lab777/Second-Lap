// 6Z-2 시련 교환소: 딜 측정으로 모은 시련의 조각(세이브 dpsChallenge.trialShards)으로 사는 것과 칭호. 규칙은 core/trialShopLogic.js
// id는 세이브에 저장되므로 바꾸지 않는다

/** 칭호. damagePct: 가지고만 있어도 모든 피해에 더해진다 (두 개면 합쳐서 +6%). sprite 순위표 이름 옆의 배지 */
export const TITLES = {
  boulderCrusher: { id: 'boulderCrusher', name: '거암 분쇄자', damagePct: 0.03, sprite: 'title_boulder_crusher' },
  abyssOverlord: { id: 'abyssOverlord', name: '심연의 패왕', damagePct: 0.03, sprite: 'title_abyss_overlord' },
};

/**
 * 상품. price 조각, limit { per: 'week' ISO 주 | 'month' 달 | 'once' 영구, n }
 * give: 받는 것. material 재료, rune·gem 무작위 한 종의 등급, bundle 재료 묶음과 정수, mythic 신화 6종 중 고르기, title 칭호
 * grade: 테두리 등급 (materials.js MATERIAL_GRADES 또는 'mythic')
 */
export const TRIAL_SHOP = {
  mythicCore: { id: 'mythicCore', name: '심연의 적핵', text: '신화 제작 재료 1개', price: 45, limit: { per: 'week', n: 2 }, grade: 'legendary', sprite: 'mat_mythic_core', give: { type: 'material', id: 'mythicCore', n: 1 } },
  runeBox: { id: 'runeBox', name: 'T4 룬 상자', text: '원정 T4 룬 1개 확정', price: 60, limit: { per: 'week', n: 2 }, grade: 'epic', sprite: 'trial_box_rune', give: { type: 'rune', tier: 4 } },
  gemBox: { id: 'gemBox', name: 'T4 젬 상자', text: '심연 T4 젬 1개 확정', price: 60, limit: { per: 'week', n: 2 }, grade: 'epic', sprite: 'trial_box_gem', give: { type: 'gem', tier: 4 } },
  catalyst: {
    id: 'catalyst', name: '고대 강화 촉매', text: '정수와 강화 재료 묶음', price: 30, limit: { per: 'week', n: 3 }, grade: 'rare', sprite: 'trial_catalyst',
    give: { type: 'bundle', essence: 300, materials: { rockShard: 30, iceCrystal: 20, ancientGear: 20, obsidian: 20, golemCore: 1 } },
  },
  mythicBox: { id: 'mythicBox', name: '신화 장비 선택 상자', text: '신화 6종 중 1종 선택', price: 220, limit: { per: 'month', n: 1 }, grade: 'mythic', sprite: 'trial_box_mythic', give: { type: 'mythic' } },
  boulderCrusher: { id: 'boulderCrusher', name: '칭호: 거암 분쇄자', text: '모든 피해 영구 +3%', price: 90, limit: { per: 'once', n: 1 }, grade: 'epic', sprite: TITLES.boulderCrusher.sprite, give: { type: 'title', id: 'boulderCrusher' } },
  abyssOverlord: { id: 'abyssOverlord', name: '칭호: 심연의 패왕', text: '모든 피해 영구 +3%', price: 150, limit: { per: 'once', n: 1 }, grade: 'legendary', sprite: TITLES.abyssOverlord.sprite, give: { type: 'title', id: 'abyssOverlord' } },
};
export const LIMIT_NAMES = { week: '이번 주', month: '이번 달', once: '영구' };
