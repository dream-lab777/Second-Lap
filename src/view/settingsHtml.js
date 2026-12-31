// 6X 소리 설정: 배경음·효과음을 따로 켜고 끄고(도트 스위치) 음량을 10칸으로 맞춘다. 로비 설정 창과 일시정지 창(view/PauseMenu.js)이 같이 쓴다
import { version } from '../../package.json';

const KINDS = { bgm: '배경음', sfx: '효과음' };
export const VOLUME_CELLS = 10;

const cells = (volume) => Math.round(volume * VOLUME_CELLS);

/** 로비 설정 창의 소리 칸 @param audio core/saveStorage.js audioSettingsOf()의 결과 */
export function audioSettingsHtml(audio) {
  return Object.entries(KINDS).map(([id, name]) => {
    const on = audio[`${id}On`] && !audio.muted;
    const n = cells(audio[`${id}Volume`]);
    const step = (d, label, off) => `<button type="button" class="vol-btn" data-audio="${id}" data-volume="${(n + d) / VOLUME_CELLS}" aria-label="${name} 음량 ${label}" ${off ? 'disabled' : ''}>${d > 0 ? '+' : '−'}</button>`;
    return `<div class="audio-row"><button type="button" class="dot-switch" role="switch" data-audio="${id}" aria-checked="${on}"><span>${name}</span><i aria-hidden="true"></i></button>
      <div class="vol${on ? '' : ' off'}" role="group" aria-label="${name} 음량">${step(-1, '줄이기', n <= 0)}<span class="vol-bar" role="img" aria-label="${n * 10}%">${Array.from({ length: VOLUME_CELLS }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span><b>${n * 10}</b>${step(1, '키우기', n >= VOLUME_CELLS)}</div></div>`;
  }).join('');
}

/** 누른 단추(data-audio) → 바꿀 설정 (audio/audioControl.js change). 소리 단추가 아니면 null */
export function audioPatch(target, audio) {
  const el = target.closest?.('[data-audio]');
  if (!el || el.disabled) return null;
  const { audio: id, volume } = el.dataset;
  if (volume !== undefined) return { [`${id}Volume`]: Number(volume), [`${id}On`]: true };
  return { [`${id}On`]: audio.muted || !audio[`${id}On`] };
}

/** 7E-1 켜고 끄는 화면·진동 설정 (키는 세이브 settings의 이름) */
const SWITCHES = { showDamageNumbers: '전투 중 피해 숫자', screenShake: '화면 흔들림', haptics: '진동 (햅틱)' };

/** @param states { 키: 켬 } (scenes/playSettings.js switchStates) */
export const switchesHtml = (states) => Object.entries(SWITCHES)
  .map(([key, name]) => `<button type="button" class="dot-switch" role="switch" data-switch="${key}" aria-checked="${!!states[key]}"><span>${name}</span><i aria-hidden="true"></i></button>`).join('');

/** 설정 맨 아래: 안내 다시 보기와 2줄 크레딧 */
export const creditsHtml = () => `<button type="button" class="guide-replay" data-guide-replay>초반 가이드 다시 보기</button>
  <p class="credits">소인국 해체단 v${version}<br />글꼴 갈무리11 © Lee Minseo · SIL OFL 1.1</p>`;

/** [초반 가이드 다시 보기]를 눌렀다: 안내를 처음으로 돌리고 단추에 그렇게 적는다 */
export function replayGuide(button, reset) {
  reset();
  button.disabled = true;
  button.textContent = '처음부터 다시 안내합니다';
}
