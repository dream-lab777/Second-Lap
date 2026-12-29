// 6X 소리 설정: 배경음·효과음을 따로 켜고 끄고(도트 스위치) 음량을 10칸으로 맞춘다. 로비 설정 창 전체판, 전투·심연 톱니 창은 스위치만 쓴다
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

/** 전투·심연 톱니 창의 작은 스위치 줄 */
export const audioTogglesHtml = (audio) => Object.entries(KINDS).map(([id, name]) => {
  const on = audio[`${id}On`] && !audio.muted;
  return `<button type="button" data-audio="${id}" aria-pressed="${on}">${name} ${on ? '켬' : '끔'}</button>`;
}).join('');

/** 누른 단추(data-audio) → 바꿀 설정 (audio/audioControl.js change). 소리 단추가 아니면 null */
export function audioPatch(target, audio) {
  const el = target.closest?.('[data-audio]');
  if (!el || el.disabled) return null;
  const { audio: id, volume } = el.dataset;
  if (volume !== undefined) return { [`${id}Volume`]: Number(volume), [`${id}On`]: true };
  return { [`${id}On`]: audio.muted || !audio[`${id}On`] };
}
