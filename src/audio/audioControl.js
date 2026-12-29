// 6X 장면마다 만드는 소리 조절: 저장된 설정을 효과음과 배경음에 함께 걸고, 바꾸면 저장한다
import { audioSettingsOf } from '../core/saveStorage.js';
import { SoundManager } from '../view/SoundManager.js';
import { bgm } from './bgmPlayer.js';

/**
 * 바꾼 뒤의 소리 설정 항목 (순수 함수)
 * - 전체 음소거 중에 하나만 켜면 그것만 들린다 (화면에는 둘 다 꺼진 것으로 보이므로)
 */
export function nextAudio(audio, patch) {
  if (!audio.muted || 'muted' in patch) return patch;
  const wakes = patch.bgmOn || patch.sfxOn;
  return wakes ? { bgmOn: false, sfxOn: false, ...patch, muted: false } : patch;
}

/** 스피커 단추: 들리는 것이 있으면 전체 음소거, 없으면 모두 푼다 (둘 다 꺼 두었으면 둘 다 켠다) */
export function toggledMute({ muted, bgmOn, sfxOn }) {
  if (!muted && (bgmOn || sfxOn)) return { muted: true };
  return bgmOn || sfxOn ? { muted: false } : { muted: false, bgmOn: true, sfxOn: true };
}

export class AudioControl {
  constructor(save) {
    this.save = save;
    this.sfx = new SoundManager(this.settings);
    bgm.apply(this.settings);
  }

  /** { muted, bgmOn, bgmVolume, sfxOn, sfxVolume } */
  get settings() {
    return audioSettingsOf(this.save.get('settings'));
  }

  play(track) {
    bgm.play(track);
  }

  /** 세이브를 바꿔 넣은 뒤에도 부른다 */
  refresh() {
    this.sfx.apply(this.settings);
    bgm.apply(this.settings);
    return this.settings;
  }

  /** @param patch 바꿀 항목 (view/settingsHtml.js audioPatch) */
  change(patch) {
    this.save.set('settings', { ...this.save.get('settings', {}), ...nextAudio(this.settings, patch) });
    return this.refresh();
  }

  toggleMute() {
    return this.change(toggledMute(this.settings));
  }
}
