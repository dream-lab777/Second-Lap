// 플레이어 입력은 모두 명령 객체로 바꿔 GameState.applyCommand()에 전달한다
export const CommandType = {
  SUMMON: 'SUMMON', RALLY: 'RALLY', CLEAR_RALLY: 'CLEAR_RALLY', CHOOSE_RELIC: 'CHOOSE_RELIC',
};

export const summon = (weaponId) => ({ type: CommandType.SUMMON, weaponId });
/** 이미 있는 핑 근처를 다시 찍으면 해제된다 */
export const rallyAt = (x, y) => ({ type: CommandType.RALLY, x, y });
export const clearRally = () => ({ type: CommandType.CLEAR_RALLY });
export const chooseRelic = (relicId) => ({ type: CommandType.CHOOSE_RELIC, relicId });
