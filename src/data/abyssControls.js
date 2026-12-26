// 심연 탐사 키보드 배치 (MVP 6F). 이름은 Phaser KeyCodes와 같다. 한 동작에 키를 여러 개 둘 수 있다
// 오른손 화살표 + 왼손 Z·X·C, 또는 왼손 WASD + 오른손 J 어느 쪽으로도 할 수 있게 짝지었다

/** 누르고 있는 동안 이동 */
export const ABYSS_MOVE_KEYS = {
  up: ['W', 'UP'], down: ['S', 'DOWN'], left: ['A', 'LEFT'], right: ['D', 'RIGHT'],
};

/** 누르고 있는 동안 기본 공격·채굴 */
export const ABYSS_ATTACK_KEYS = ['SPACE', 'J'];

/** 누르는 순간 한 번 */
export const ABYSS_ACTION_KEYS = {
  q: ['Q', 'Z'], e: ['E', 'X'], dash: ['SHIFT', 'C'], interact: ['F'], map: ['M'], panel: ['TAB'], close: ['ESC'],
};

/** 화면에 적는 키 이름 */
export const ABYSS_KEY_LABELS = { q: 'Q/Z', e: 'E/X', dash: 'Shift/C', attack: 'Space/J', interact: 'F' };
