// 심연 탐사 중 플레이어 입력. 모두 명령 객체로 바꿔 AbyssState.applyCommand()에 전달한다
export const AbyssCommandType = {
  MOVE: 'MOVE', AIM: 'AIM', ATTACK: 'ATTACK', SKILL: 'SKILL', DASH: 'DASH', RETURN: 'RETURN',
  // 5B
  INTERACT: 'INTERACT', ENTER_PORTAL: 'ENTER_PORTAL', BUY: 'BUY', CLOSE_SHOP: 'CLOSE_SHOP',
  AUTO_EQUIP_ABYSS: 'AUTO_EQUIP_ABYSS', EQUIP_ABYSS_ITEM: 'EQUIP_ABYSS_ITEM', UNEQUIP_ABYSS_ITEM: 'UNEQUIP_ABYSS_ITEM', DISMANTLE_ABYSS_ITEM: 'DISMANTLE_ABYSS_ITEM',
  // 5C
  TOGGLE_LOCK_ABYSS_ITEM: 'TOGGLE_LOCK_ABYSS_ITEM', EQUIP_ABYSS_PET: 'EQUIP_ABYSS_PET', UNEQUIP_ABYSS_PET: 'UNEQUIP_ABYSS_PET',
  // 5B 핫픽스: 탐사 중 Tab 창에서도 스킬 보드를 직접 고친다 (거점 명령과 이름·규칙이 같다)
  SOCKET: 'SOCKET', UNSOCKET: 'UNSOCKET', UNSOCKET_ALL: 'UNSOCKET_ALL', SWAP_ABYSS_SOCKETS: 'SWAP_ABYSS_SOCKETS', MERGE_GEM: 'MERGE_GEM', BULK_MERGE_GEMS: 'BULK_MERGE_GEMS',
  // 6H 회차 특성
  CHOOSE_PERK: 'CHOOSE_PERK',
  // 6A: 자동 영창 멈춤 (지도·Tab 창이 열려 있는 동안)
  HOLD_AUTO_CAST: 'HOLD_AUTO_CAST',
  // 6M: 치유의 샘 축복 고르기
  CHOOSE_BLESSING: 'CHOOSE_BLESSING',
  // 8A: 안식처의 모루·석문에서 고르기
  CHOOSE_REFUGE: 'CHOOSE_REFUGE',
  // 6Y: 0m 캠프 차원문
  WARP: 'WARP',
  // 7E-1: 자동 영창 켬·끔, 6소켓·펫 프리셋 (거점 명령과 이름·규칙이 같다)
  TOGGLE_AUTO_CAST: 'TOGGLE_AUTO_CAST', SELECT_PRESET: 'SELECT_PRESET',
};

/** 이동 방향 (WASD·방향키·가상 조이스틱). 길이가 1보다 크면 1로 줄인다 */
export const moveHero = (dx, dy) => ({ type: AbyssCommandType.MOVE, dx, dy });
/** 조준 방향 (마우스 위치 - 영웅 위치) */
/** 조준. cursor면 (dx, dy)는 영웅 → 마우스 커서 칸 거리 그대로 (6B 붓질 채굴) */
export const aimHero = (dx, dy, cursor = false) => ({ type: AbyssCommandType.AIM, dx, dy, cursor });
/** 공격 버튼·마우스를 누르고 있으면 조준한 쪽 타일을 계속 캔다 */
export const holdAttack = (held) => ({ type: AbyssCommandType.ATTACK, held });
/** slot: 'q' 또는 'e' */
export const castSkill = (slot) => ({ type: AbyssCommandType.SKILL, slot });
export const dash = () => ({ type: AbyssCommandType.DASH });
/** [귀환]: 전리품을 모두 들고 안전하게 돌아간다 */
export const returnToHub = () => ({ type: AbyssCommandType.RETURN });
/** 6H 탐사 중 회차 특성 고르기 (거점과 같은 규칙) */
export const choosePerkInRun = (level, perkId) => ({ type: AbyssCommandType.CHOOSE_PERK, level, perkId });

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
export const autoEquipInRun = (uids) => ({ type: AbyssCommandType.AUTO_EQUIP_ABYSS, uids });
export const unequipInRun = (slot) => ({ type: AbyssCommandType.UNEQUIP_ABYSS_ITEM, slot });
export const dismantleInRun = (uid) => ({ type: AbyssCommandType.DISMANTLE_ABYSS_ITEM, uid });

export const toggleAutoCastInRun = (slot) => ({ type: AbyssCommandType.TOGGLE_AUTO_CAST, slot });
export const selectPresetInRun = (index) => ({ type: AbyssCommandType.SELECT_PRESET, index });

/** 6Y 0m 캠프의 고대 차원문에서 열린 깊이(m)로 이동한다 */
export const warpTo = (depth) => ({ type: AbyssCommandType.WARP, depth });

// ── 5C 펫과 장비 잠금 ─────────────────────────────────

/** 탐사 중 장비 [잠금/해제] (거점 명령과 같은 규칙) */
export const toggleLockInRun = (uid) => ({ type: AbyssCommandType.TOGGLE_LOCK_ABYSS_ITEM, uid });
/** 탐사 중 동행 펫 바꾸기: slotIndex(0~2) 칸에 포획한 몬스터 id */
export const equipPetInRun = (slotIndex, monsterId) => ({ type: AbyssCommandType.EQUIP_ABYSS_PET, slotIndex, monsterId });
export const unequipPetInRun = (slotIndex) => ({ type: AbyssCommandType.UNEQUIP_ABYSS_PET, slotIndex });

// ── 5B 핫픽스: 탐사 중 스킬 보드 ─────────────────────

/** 탐사 중 index번 소켓에 젬 uid를 끼운다 (다른 소켓에 있던 젬이면 옮긴다) */
export const socketInRun = (index, uid) => ({ type: AbyssCommandType.SOCKET, index, uid });
export const unsocketInRun = (index) => ({ type: AbyssCommandType.UNSOCKET, index });
export const unsocketAllInRun = () => ({ type: AbyssCommandType.UNSOCKET_ALL });
export const swapSocketsInRun = (a, b) => ({ type: AbyssCommandType.SWAP_ABYSS_SOCKETS, a, b });
/** 6H 탐사 중 젬 3합성: 거점 가방의 젬만 쓴다 (이번 판에 주운 젬은 돌아가야 들어온다) */
export const mergeGemInRun = (gemId, tier) => ({ type: AbyssCommandType.MERGE_GEM, gemId, tier });

/** 6P 탐사 중 젬 일괄 합성 (꽂힌 젬 제외) */
export const bulkMergeGemsInRun = () => ({ type: AbyssCommandType.BULK_MERGE_GEMS });

/** 6A 자동 영창 멈춤/재개. 지도·Tab 창을 열면 true, 닫으면 false */
export const holdAutoCast = (held) => ({ type: AbyssCommandType.HOLD_AUTO_CAST, held });

// ── 6M 이야기와 숨겨진 마을 (말 걸기·석판 읽기·샘은 interact) ──

/** 가까운 치유의 샘에서 축복 하나를 고른다 (SPRING_BLESSINGS의 id) */
export const chooseBlessing = (id) => ({ type: AbyssCommandType.CHOOSE_BLESSING, id });
/** 8A 가까운 고대 룬 모루(장비 uid)나 봉인된 석문(GATE_CHOICES의 id)에서 하나를 고른다 */
export const chooseRefugeEvent = (id) => ({ type: AbyssCommandType.CHOOSE_REFUGE, id: String(id) });
