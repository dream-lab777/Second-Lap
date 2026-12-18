// 심연 탐사 중 플레이어 입력. 모두 명령 객체로 바꿔 AbyssState.applyCommand()에 전달한다
export const AbyssCommandType = {
  MOVE: 'MOVE', AIM: 'AIM', ATTACK: 'ATTACK', SKILL: 'SKILL', DASH: 'DASH', RETURN: 'RETURN', ALLOCATE: 'ALLOCATE',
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
