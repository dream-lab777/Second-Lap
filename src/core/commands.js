// 플레이어 입력은 모두 명령 객체로 바꿔 GameState.applyCommand()에 전달한다
export const CommandType = {
  SUMMON: 'SUMMON', RALLY: 'RALLY', CLEAR_RALLY: 'CLEAR_RALLY',
  BUY_RELIC: 'BUY_RELIC', CHOOSE_RELIC: 'CHOOSE_RELIC', RESET_MASTERY: 'RESET_MASTERY',
};

/** 무기와 희귀도는 무작위 */
export const summon = (count = 1) => ({ type: CommandType.SUMMON, count });
/** 이미 있는 핑 근처를 다시 찍으면 해제된다 */
export const rallyAt = (x, y) => ({ type: CommandType.RALLY, x, y });
export const clearRally = () => ({ type: CommandType.CLEAR_RALLY });
/** 파편을 내고 유물 3택 1을 연다 */
export const buyRelic = () => ({ type: CommandType.BUY_RELIC });
export const chooseRelic = (relicId) => ({ type: CommandType.CHOOSE_RELIC, relicId });
export const resetMastery = () => ({ type: CommandType.RESET_MASTERY });
