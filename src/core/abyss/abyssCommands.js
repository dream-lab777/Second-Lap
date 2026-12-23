// 심연 탐사 중 플레이어 입력. 모두 명령 객체로 바꿔 AbyssState.applyCommand()에 전달한다
export const AbyssCommandType = {
  MOVE: 'MOVE', AIM: 'AIM', ATTACK: 'ATTACK', SKILL: 'SKILL', DASH: 'DASH', RETURN: 'RETURN', ALLOCATE: 'ALLOCATE',
  // 5B
  INTERACT: 'INTERACT', ENTER_PORTAL: 'ENTER_PORTAL', BUY: 'BUY', CLOSE_SHOP: 'CLOSE_SHOP',
  EQUIP_ABYSS_ITEM: 'EQUIP_ABYSS_ITEM', UNEQUIP_ABYSS_ITEM: 'UNEQUIP_ABYSS_ITEM', DISMANTLE_ABYSS_ITEM: 'DISMANTLE_ABYSS_ITEM',
  // 5C
  TOGGLE_LOCK_ABYSS_ITEM: 'TOGGLE_LOCK_ABYSS_ITEM', EQUIP_ABYSS_PET: 'EQUIP_ABYSS_PET', UNEQUIP_ABYSS_PET: 'UNEQUIP_ABYSS_PET',
};

/** 이동 방향 (WASD·방향키·가상 조이스틱). 길이가 1보다 크면 1로 줄인다 */
export const moveHero = (dx, dy) => ({ type: AbyssCommandType.MOVE, dx, dy });
/** 조준 방향 (마우스 위치 - 영웅 위치) */
export const aimHero = (dx, dy) => ({ type: AbyssCommandType.AIM, dx, dy });
/** 공격 버튼·마우스를 누르고 있으면 조준한 쪽 타일을 계속 캔다 */
export const holdAttack = (held) => ({ type: AbyssCommandType.ATTACK, held });
/** slot: 'q' 또는 'e' */
export const castSkill = (slot) => ({ type: AbyssCommandType.SKILL, slot });
export const dash = () => ({ type: AbyssCommandType.DASH });
/** [귀환]: 전리품을 모두 들고 안전하게 돌아간다 */
export const returnToHub = () => ({ type: AbyssCommandType.RETURN });
/** 탐사 중 스탯 포인트 배분 */
export const allocateInRun = (stat, amount = 1) => ({ type: AbyssCommandType.ALLOCATE, stat, amount });

// ── 5B 탐험 보상 ──────────────────────────────────────

/** [F] 가까운 상자 열기 · 상인과 거래 · 포탈(확인 뒤 enterPortal) · 후퇴/복귀 포탈 */
export const interact = () => ({ type: AbyssCommandType.INTERACT });
/** 확인 창에서 [진입]: 가까운 차원 포탈로 들어간다 */
export const enterPortal = () => ({ type: AbyssCommandType.ENTER_PORTAL });
/** 열린 상점의 index번 상품을 산다 */
export const buyItem = (index) => ({ type: AbyssCommandType.BUY, index });
export const closeShop = () => ({ type: AbyssCommandType.CLOSE_SHOP });
/** 탐사 중 장비 장착·해제·분해 (거점 명령과 같은 규칙) */
export const equipInRun = (uid) => ({ type: AbyssCommandType.EQUIP_ABYSS_ITEM, uid });
export const unequipInRun = (slot) => ({ type: AbyssCommandType.UNEQUIP_ABYSS_ITEM, slot });
export const dismantleInRun = (uid) => ({ type: AbyssCommandType.DISMANTLE_ABYSS_ITEM, uid });

// ── 5C 펫과 장비 잠금 ─────────────────────────────────

/** 탐사 중 장비 [잠금/해제] (거점 명령과 같은 규칙) */
export const toggleLockInRun = (uid) => ({ type: AbyssCommandType.TOGGLE_LOCK_ABYSS_ITEM, uid });
/** 탐사 중 동행 펫 바꾸기: slotIndex(0~2) 칸에 포획한 몬스터 id */
export const equipPetInRun = (slotIndex, monsterId) => ({ type: AbyssCommandType.EQUIP_ABYSS_PET, slotIndex, monsterId });
export const unequipPetInRun = (slotIndex) => ({ type: AbyssCommandType.UNEQUIP_ABYSS_PET, slotIndex });
