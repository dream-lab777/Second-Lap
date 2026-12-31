// 7E-1 로비와 일시정지 창이 같이 쓰는 설정 바꾸기. 바꾸면 바로 저장하고 화면에 적용한다
import { hapticsOf, screenShakeOf, showsDamageNumbers } from '../core/saveStorage.js';
import { applyFeel } from '../view/feel.js';

/** 켜고 끄는 설정의 지금 값 */
export function switchStates(save) {
  const s = save.get('settings');
  return { showDamageNumbers: showsDamageNumbers(s), screenShake: screenShakeOf(s), haptics: hapticsOf(s) };
}

/** 설정 하나를 뒤집어 저장하고 새 값들을 돌려준다 */
export function flipSwitch(save, key) {
  save.set('settings', { ...save.get('settings', {}), [key]: !switchStates(save)[key] });
  applyFeel(save.get('settings'));
  return switchStates(save);
}

/** 전투 장면의 일시정지 창(view/PauseMenu.js)에 넘길 설정 */
export const battleSettings = (scene) => ({
  audio: () => scene.audio.settings,
  onAudio: (patch) => scene.audio.change(patch),
  switches: () => switchStates(scene.save),
  onSwitch: (key) => {
    const states = flipSwitch(scene.save, key);
    scene.damageNumbers.setEnabled(states.showDamageNumbers);
    return states;
  },
  onGuide: () => scene.guide.replay(),
});
