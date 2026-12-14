// 스테이지(덩어리) 정의. 반지름 단위는 칸
export const STAGES = {
  lump: {
    id: 'lump',
    name: '미확인 덩어리',
    gridSize: 25,
    radius: 11.3, // 평균 반지름
    wobble: 0.9, // 외곽이 울퉁불퉁한 정도 (비정형)
    rockRatio: 0.64, // 중심에서 외곽까지의 비율이 이보다 작으면 중층
    coreHalf: 1, // 1 = 3×3 코어
    buried: { relic: 3, nest: 3, eliteNest: 2 }, // 중층에 묻는 특수 블록 수
    buriedSpacing: 3, // 특수 블록끼리 떨어지는 최소 칸 수
  },
};

export const DEFAULT_STAGE = 'lump';

/**
 * 덩어리 테마 4종. 스테이지 번호 순서대로 돌아가며 나온다 (THEME_CYCLE).
 * gimmick은 속성 상성이 아닌 순수 메커니즘이며 core/GameState.js가 type별로 처리한다.
 * material/rune: 이 테마에서 나오는 지역 주재료와 클리어 보상 룬 (materials.js)
 */
export const THEMES = {
  rock: { id: 'rock', name: '일반 암반', desc: '특별한 기믹 없음', material: 'rockShard', rune: 'runeStone', gimmick: null },
  ice: {
    id: 'ice', name: '빙결 수정', desc: '[한기] 근접 소인 공격·이동 속도 -15%', material: 'iceCrystal', rune: 'runeWind',
    // 공격 속도 -15% = 공격 간격 ÷ 0.85. appliesTo: 'melee'는 사거리 0인 무기
    gimmick: { type: 'chill', appliesTo: 'melee', mods: { attackIntervalMul: 1 / 0.85, speedMul: 0.85 } },
  },
  machine: {
    id: 'machine', name: '고대 기계', desc: '[자가 수복] 8초마다 상처 난 노출 중층 블록 일부가 체력 10% 회복',
    material: 'ancientGear', rune: 'runeIron',
    // share: 상처 난 노출 중층 블록 중 회복하는 비율, maxBlocks: 한 번에 회복하는 최대 수
    gimmick: { type: 'repair', everySec: 8, healRatio: 0.1, share: 0.5, maxBlocks: 12 },
  },
  volcano: {
    id: 'volcano', name: '화산 흑요석', desc: '[지열 분출] 10초마다 붉은 경고 뒤 지열이 솟아 주변 소인에게 피해',
    material: 'obsidian', rune: 'runeFlame',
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
 * 보스 등장 규칙. 코어와 맞닿은 블록이 처음 노출될 때 나온다.
 * every 스테이지마다, offset번째 스테이지에서 (5, 15, 25... / 10, 20, 30...)
 */
export const BOSS_WAVES = [
  { every: 10, offset: 5, monsters: ['golem'] },
  { every: 10, offset: 0, monsters: ['guardian', 'golem'] },
];
