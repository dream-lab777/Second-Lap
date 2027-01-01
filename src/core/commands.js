// 플레이어 입력은 모두 명령 객체로 바꿔 GameState.applyCommand()에 전달한다
export const CommandType = {
  SUMMON: 'SUMMON', RALLY: 'RALLY', RALLY_CALL: 'RALLY_CALL',
  BUY_RELIC: 'BUY_RELIC', CHOOSE_RELIC: 'CHOOSE_RELIC', RESET_MASTERY: 'RESET_MASTERY', MERGE: 'MERGE',
  SUMMON_ABYSS_HERO: 'SUMMON_ABYSS_HERO',
};

/** 무기와 희귀도는 무작위 */
export const summon = (count = 1) => ({ type: CommandType.SUMMON, count });
/** 6W 일회성 집결: 지금 살아 있는 소인만 한 번 불러 모은다 */
export const rallyAt = (x, y) => ({ type: CommandType.RALLY, x, y });
/** 6W [집결] 버튼: (x, y)에서 가장 가까운 보스 → 드러난 코어 → (x, y) 자리로 한 번 불러 모은다 */
export const rallyCall = (x, y) => ({ type: CommandType.RALLY_CALL, x, y });
/** 파편을 내고 유물 3택 1을 연다 */
export const buyRelic = () => ({ type: CommandType.BUY_RELIC });
export const chooseRelic = (relicId) => ({ type: CommandType.CHOOSE_RELIC, relicId });
export const resetMastery = () => ({ type: CommandType.RESET_MASTERY });
/** 3합체. weaponId를 주면 그 병종만, null이면 모든 병종을 되는 만큼 (일괄 합체) */
export const mergeUnits = (weaponId = null) => ({ type: CommandType.MERGE, weaponId });
/** 5C [심연 영웅 소환]: 소환권 1개로 스테이지당 한 번 심연 영웅을 부른다 */
export const summonAbyssHero = () => ({ type: CommandType.SUMMON_ABYSS_HERO });

// 로비 대장간 입력. core/forgeLogic.js의 applyForgeCommand()에 전달한다
export const ForgeCommandType = {
  ENHANCE: 'ENHANCE', SOCKET_RUNE: 'SOCKET_RUNE', EXTRACT_RUNE: 'EXTRACT_RUNE', EXTRACT_ALL_RUNES: 'EXTRACT_ALL_RUNES', MERGE_RUNE: 'MERGE_RUNE',
  BULK_MERGE_RUNES: 'BULK_MERGE_RUNES', DISMANTLE: 'DISMANTLE', BULK_DISMANTLE: 'BULK_DISMANTLE', EQUIP: 'EQUIP', AUTO_EQUIP: 'AUTO_EQUIP', UNEQUIP: 'UNEQUIP', LOCK: 'LOCK',
};

export const enhanceItem = (itemId) => ({ type: ForgeCommandType.ENHANCE, itemId });
/** 가방의 룬(uid)을 빈 소켓에 박는다 (무료) */
export const socketRune = (itemId, index, runeUid) => ({ type: ForgeCommandType.SOCKET_RUNE, itemId, index, runeUid });
/** 6L 꽂힌 룬을 빼고(추출석 1개) 가방의 다른 룬을 바로 끼운다 */
export const replaceRune = (itemId, index, runeUid) => ({ type: ForgeCommandType.SOCKET_RUNE, itemId, index, runeUid, replace: true });
/** 박힌 룬을 룬 추출석 1개를 써서 꺼낸다 */
export const extractRune = (itemId, index) => ({ type: ForgeCommandType.EXTRACT_RUNE, itemId, index });
/** 박힌 룬을 앞 소켓부터 모두 꺼낸다 (개당 추출석 1개). 추출석이 모자라면 되는 만큼만 */
export const extractAllRunes = (itemId) => ({ type: ForgeCommandType.EXTRACT_ALL_RUNES, itemId });
/** 6H 같은 룬·같은 등급 3개 → 다음 등급 1개 */
export const mergeRune = (runeId, tier) => ({ type: ForgeCommandType.MERGE_RUNE, runeId, tier });
/** 6P 가방의 룬을 낮은 등급부터 되는 만큼 모두 3합성 */
export const bulkMergeRunes = () => ({ type: ForgeCommandType.BULK_MERGE_RUNES });
/** 6H 희귀도 maxRarity 이하 일괄 분해 (장착·강화·룬 박힌 장비는 빼고) */
export const bulkDismantle = (maxRarity) => ({ type: ForgeCommandType.BULK_DISMANTLE, maxRarity });
/** 6S 고른 장비 여러 개를 한 번에 분해 (core/gearScore.js weakGear). 장착·강화·룬 박힌 장비는 섞여 있어도 남는다 */
export const dismantleItems = (itemIds) => ({ type: ForgeCommandType.BULK_DISMANTLE, itemIds });
/** destroyRunes: 박힌 룬과 함께 분해해도 된다고 확인받았을 때 true */
export const dismantleItem = (itemId, destroyRunes = false) => ({ type: ForgeCommandType.DISMANTLE, itemId, destroyRunes });
export const equipItem = (classId, itemId) => ({ type: ForgeCommandType.EQUIP, classId, itemId });
export const lockItem = (itemId, locked) => ({ type: ForgeCommandType.LOCK, itemId, locked });
/** 7E-3 자동 장착: 고른 미장착 장비들(core/gearSort.js autoEquipPlan)을 한 병종에게 한 번에 입힌다 */
export const autoEquipItems = (classId, itemIds) => ({ type: ForgeCommandType.AUTO_EQUIP, classId, itemIds });
export const unequipItem = (classId, slot) => ({ type: ForgeCommandType.UNEQUIP, classId, slot });
