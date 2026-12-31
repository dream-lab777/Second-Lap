// 7E-1 화면 흔들림과 진동(햅틱). 켜짐은 세이브 설정(settings.screenShake·haptics)을 따르고, 실제 떨림은 이 문으로만 나간다
import { hapticsOf, screenShakeOf } from '../core/saveStorage.js';
import { HAPTICS } from './theme.js';

const state = { shake: true, haptics: true };

/** 설정을 읽거나 바꾼 뒤에 부른다 */
export function applyFeel(settings) {
  state.shake = screenShakeOf(settings);
  state.haptics = hapticsOf(settings);
}

export const shakeOn = () => state.shake;

/** 짧게 떤다. kind: theme.js HAPTICS의 이름. 꺼 두었거나 지원하지 않는 기기에서는 조용히 넘어간다 */
export function vibrate(kind) {
  if (!state.haptics) return;
  try {
    globalThis.navigator?.vibrate?.(HAPTICS[kind]);
  } catch {
    // 막힌 기기에서는 떨지 않는다
  }
}
