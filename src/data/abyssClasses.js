// MVP 5A 심연 탐사 직업. 새 직업은 여기에 항목을 더하면 된다 (core에 직업 id로 분기하지 않는다)
//
// basic: 기본 공격
//   kind: melee(근접 부채꼴) / bolt(원거리 마법탄) / quake(목표 칸 중심 정사각 강타)
//   reach: 사거리(칸), arc: 부채꼴 각도(도), intervalMul: 공격 간격 배율, damageMul: 피해 배율
//   blockRadius: quake가 함께 때리는 타일 반경 (1이면 3×3)
//   element(6B): 'weapon'이면 장착 심연 무기의 5속성을 따른다(미장착이면 물리). 공허파괴자만 심연으로 고정
// passive: 스킬 보정. tags 중 하나라도 스킬에 있으면 적용된다
//   shieldOnCast: 시전할 때 보호막(최대 체력 비율), projectilesAdd, cooldownMul, blockRadiusAdd, damageMul
// requires: 전직 조건 (평생 기록 classProgress 기준)
//   kills 심연 처치, blocks 부순 타일, skillCasts 스킬 시전, maxDepth 최고 깊이(m), rebirths 환생 횟수, actsCleared 깬 Act 수
// tier: 0 초보, 1 1차 전직, 2 숨은 직업
// body·tool: 도트 텍스처 (view에서 원정 병종 그림을 다시 쓴다)
export const ABYSS_CLASSES = {
  novice: {
    id: 'novice', name: '견습 굴착꾼', tier: 0,
    desc: '빠른 곡괭이 근접 공격. [Space] 대시',
    basic: { kind: 'melee', reach: 1.25, arc: 110, intervalMul: 0.85, damageMul: 1, element: 'weapon' },
    passive: [],
    requires: {},
    body: 'pickaxe',
  },
  knight: {
    id: 'knight', name: '기사', tier: 1,
    desc: '넓은 근접 베기. [근접] 스킬을 쓰면 보호막',
    basic: { kind: 'melee', reach: 1.55, arc: 170, intervalMul: 1.05, damageMul: 1.15, element: 'weapon' },
    passive: [{ tags: ['melee'], shieldOnCast: 0.12 }],
    requires: { kills: 30, maxDepth: 25 },
    body: 'sword',
  },
  archmage: {
    id: 'archmage', name: '대마법사', tier: 1,
    desc: '원거리 마법탄. [투사체/마법] 스킬 투사체 +1, 재사용 대기 -15%',
    basic: { kind: 'bolt', reach: 6.5, speed: 12, intervalMul: 1.1, damageMul: 0.95, element: 'weapon' },
    passive: [{ tags: ['projectile', 'magic'], projectilesAdd: 1, cooldownMul: 0.85 }],
    requires: { maxDepth: 35, skillCasts: 40 },
    body: 'mage',
  },
  earthshaker: {
    id: 'earthshaker', name: '대지파괴자', tier: 1,
    desc: '3×3 묵직한 강타. [범위/지진] 스킬의 타일 반경 +1',
    basic: { kind: 'quake', reach: 1.6, blockRadius: 1, intervalMul: 1.45, damageMul: 1.3, element: 'weapon' },
    passive: [{ tags: ['area', 'quake'], blockRadiusAdd: 1 }],
    requires: { blocks: 250, maxDepth: 30 },
    body: 'hammer',
  },
  voidbreaker: {
    id: 'voidbreaker', name: '공허파괴자', tier: 2, hidden: true,
    desc: '관통하는 공허 베기. 모든 스킬 피해 +25%, 재사용 대기 -10%',
    basic: { kind: 'melee', reach: 1.9, arc: 200, intervalMul: 0.9, damageMul: 1.35, element: 'abyss' },
    passive: [{ tags: ['*'], damageMul: 1.25, cooldownMul: 0.9 }],
    requires: { rebirths: 1, actsCleared: 2 },
    body: 'sword',
  },
};

export const ABYSS_CLASS_IDS = Object.keys(ABYSS_CLASSES);
export const START_CLASS = 'novice';

/** 조건 이름 (전직소 화면 표시용) */
export const CLASS_REQUIREMENT_NAMES = {
  kills: '심연 처치', blocks: '부순 타일', skillCasts: '스킬 시전', maxDepth: '최고 깊이(m)',
  rebirths: '환생', actsCleared: '깬 Act',
};
