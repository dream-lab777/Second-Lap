// 심연 키보드 입력 해석 (순수 JS, MVP 6F). 어느 키가 어떤 동작인지는 data/abyssControls.js만 본다
import { ABYSS_MOVE_KEYS, ABYSS_ATTACK_KEYS, ABYSS_ACTION_KEYS } from '../../data/abyssControls.js';

const ACTION_OF = new Map(Object.entries(ABYSS_ACTION_KEYS).flatMap(([action, keys]) => keys.map((k) => [k, action])));

/** 누르는 순간 발동하는 동작 이름. 없으면 null */
export const keyAction = (key) => ACTION_OF.get(key) ?? null;

/** 지금 눌린 키로 이동 벡터 (-1·0·1). isDown(키 이름) → 눌렸는지 */
export function moveVector(isDown) {
  const on = (dir) => ABYSS_MOVE_KEYS[dir].some(isDown);
  return [on('right') - on('left'), on('down') - on('up')];
}

/** 공격 키를 누르고 있는지 */
export const attackKeyHeld = (isDown) => ABYSS_ATTACK_KEYS.some(isDown);

/** 장면이 지켜볼 키 전부 */
export const HELD_KEYS = [...Object.values(ABYSS_MOVE_KEYS).flat(), ...ABYSS_ATTACK_KEYS];

/** 브라우저 기본 동작(스크롤·초점 이동)을 막을 키 */
export const CAPTURED_KEYS = ['SPACE', 'TAB', 'UP', 'DOWN', 'LEFT', 'RIGHT'];

/**
 * 공격을 누르고 있는 곳이 여럿일 수 있다 (마우스·키보드·터치 버튼). 하나라도 누르고 있으면 공격이고,
 * 하나를 떼도 나머지가 남아 있으면 이어진다
 */
export class HoldSet {
  constructor() {
    this.sources = new Set();
  }

  get held() {
    return this.sources.size > 0;
  }

  has(source) {
    return this.sources.has(source);
  }

  /** 전체 상태가 바뀌었으면 true */
  set(source, on) {
    const before = this.held;
    if (on) this.sources.add(source);
    else this.sources.delete(source);
    return before !== this.held;
  }

  clear() {
    const before = this.held;
    this.sources.clear();
    return before;
  }
}
