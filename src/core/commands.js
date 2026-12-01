// 플레이어 입력·AI·(추후) 네트워크가 공통으로 쓰는 명령 객체
export const CommandType = { SEND: 'SEND' };

export function sendCommand(owner, fromId, toId) {
  return { type: CommandType.SEND, owner, fromId, toId };
}
