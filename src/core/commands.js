import { SEND_RATIO_DEFAULT } from '../data/balance.js';

// 플레이어 입력·AI·(추후) 네트워크가 공통으로 쓰는 명령 객체
export const CommandType = {
  SEND: 'SEND',       // 출병
  RETREAT: 'RETREAT', // 이동 중인 부대 회군
};

export function sendCommand(owner, fromId, toId, ratio = SEND_RATIO_DEFAULT) {
  return { type: CommandType.SEND, owner, fromId, toId, ratio };
}

export function retreatCommand(owner, troopId) {
  return { type: CommandType.RETREAT, owner, troopId };
}
