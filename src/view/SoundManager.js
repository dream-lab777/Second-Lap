import { SoundThrottle } from './SoundThrottle.js';
import { SOUND } from './theme.js';
import { audioDevice } from '../audio/audioDevice.js';

/**
 * 외부 음원 없이 Web Audio API로 효과음을 합성한다.
 * AudioContext는 배경음과 같이 쓰며, 첫 누름에 audio/audioDevice.js가 켠다.
 * 모든 소리는 압축기(compressor)를 거쳐 여러 개가 겹쳐도 갑자기 커지지 않는다
 */
export class SoundManager {
  /** @param audio core/saveStorage.js audioSettingsOf()의 결과 */
  constructor(audio) {
    this.ctx = null;
    this.throttle = new SoundThrottle(SOUND.limits);
    this.apply(audio);
    audioDevice.whenReady((ctx) => !this.dead && this._start(ctx));
  }

  apply({ muted, sfxOn, sfxVolume }) {
    this.muted = muted || !sfxOn || sfxVolume <= 0;
    this.volume = this.muted ? 0 : SOUND.volume * sfxVolume;
    this.master?.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
  }

  /** 울리던 꼬리는 마저 들리게 잠시 뒤에 연결을 뗀다 */
  destroy() {
    this.dead = true;
    if (this.master) setTimeout(() => this.out.disconnect(), 2500);
  }

  _start(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 6;
    this.master.connect(comp).connect(ctx.destination);
    this.out = comp;
    noise ??= makeNoise(ctx);
    this.noise = noise;
  }

  /** 소리 하나. name은 아래 RECIPES의 키 */
  play(name) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const recipe = RECIPES[name];
    if (!recipe) return;
    if (!this.throttle.allow(name, this.ctx.currentTime * 1000, recipe.ms)) return;
    recipe.make(this, this.ctx.currentTime);
  }

  // ── 합성 재료 ──

  /** 음 하나. slide가 있으면 그 주파수로 미끄러진다 */
  tone(t, { freq, slide = null, ms, type = 'sine', gain = 0.3, attack = 0.004 }) {
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    const end = t + ms / 1000;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, end);
    envelope(amp.gain, t, end, gain, attack);
    osc.connect(amp).connect(this.master);
    osc.start(t);
    osc.stop(end + 0.02);
  }

  /** 걸러 낸 잡음 (부서지는 소리, 휘두르는 소리) */
  hiss(t, { ms, filter = 'lowpass', freq = 1000, slide = null, q = 1, gain = 0.3 }) {
    const src = this.ctx.createBufferSource();
    const biquad = this.ctx.createBiquadFilter();
    const amp = this.ctx.createGain();
    const end = t + ms / 1000;
    src.buffer = this.noise;
    biquad.type = filter;
    biquad.frequency.setValueAtTime(freq, t);
    if (slide) biquad.frequency.exponentialRampToValueAtTime(slide, end);
    biquad.Q.value = q;
    envelope(amp.gain, t, end, gain, 0.002);
    src.connect(biquad).connect(amp).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(end + 0.02);
  }

  /** 음 여러 개를 차례로 (팡파르, 클리어음) */
  notes(t, freqs, { stepMs, ms, type = 'triangle', gain = 0.22 }) {
    freqs.forEach((freq, i) => this.tone(t + (i * stepMs) / 1000, { freq, ms, type, gain }));
  }
}

let noise = null; // 잡음은 장면이 바뀌어도 한 번만 만든다

function envelope(param, t, end, peak, attack) {
  param.setValueAtTime(0.0001, t);
  param.exponentialRampToValueAtTime(peak, t + attack);
  param.exponentialRampToValueAtTime(0.0001, end);
}

function makeNoise(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

const C5 = 523.25;
const semi = (n) => C5 * 2 ** (n / 12);

/** 모루 한 번 (깡): 높은 쇳소리 + 짧은 충격 */
function clang(s, t, freq) {
  s.tone(t, { freq, slide: freq * 0.94, ms: 220, type: 'triangle', gain: 0.15 });
  s.tone(t, { freq: freq * 1.5, ms: 140, gain: 0.07 });
  s.hiss(t, { ms: 60, filter: 'highpass', freq: 3000, gain: 0.18 });
}

/** 소리 만드는 법. ms는 동시 재생 수를 셀 때 쓰는 길이 */
const RECIPES = {
  hitPickaxe: { ms: 70, make: (s, t) => {
    s.hiss(t, { ms: 45, filter: 'bandpass', freq: 3600, q: 2, gain: 0.18 });
    s.tone(t, { freq: 1300, slide: 900, ms: 50, type: 'triangle', gain: 0.08 });
  } },
  hitSword: { ms: 110, make: (s, t) => {
    s.hiss(t, { ms: 100, filter: 'highpass', freq: 1800, slide: 5000, gain: 0.16 });
    s.tone(t + 0.03, { freq: 1700, ms: 80, type: 'triangle', gain: 0.05 });
  } },
  hitMage: { ms: 130, make: (s, t) => s.tone(t, { freq: 520, slide: 1250, ms: 120, gain: 0.08 }) },
  hitHammer: { ms: 200, make: (s, t) => {
    s.tone(t, { freq: 140, slide: 45, ms: 190, gain: 0.4 });
    s.hiss(t, { ms: 140, freq: 500, gain: 0.25 });
  } },
  blockBreak: { ms: 120, make: (s, t) => s.hiss(t, { ms: 120, freq: 1400, slide: 300, gain: 0.22 }) },
  coreBreak: { ms: 420, make: (s, t) => {
    s.tone(t, { freq: 90, slide: 35, ms: 400, gain: 0.5 });
    s.hiss(t, { ms: 380, freq: 900, slide: 120, gain: 0.35 });
  } },
  summon: { ms: 80, make: (s, t) => s.tone(t, { freq: 660, slide: 990, ms: 70, type: 'square', gain: 0.05 }) },
  rareSummon: { ms: 260, make: (s, t) => s.notes(t, [semi(4), semi(7), semi(12)], { stepMs: 70, ms: 150, gain: 0.14 }) },
  legendSummon: { ms: 900, make: (s, t) => {
    s.notes(t, [semi(0), semi(4), semi(7), semi(12)], { stepMs: 110, ms: 260, gain: 0.2 });
    s.notes(t + 0.48, [semi(16), semi(19)], { stepMs: 0, ms: 420, type: 'sawtooth', gain: 0.07 });
  } },
  // 6Z-1 신화 획득: 낮은 북소리 뒤 짧은 팡파르
  dropMythic: { ms: 1600, make: (s, t) => {
    s.tone(t, { freq: 82, slide: 41, ms: 420, type: 'sawtooth', gain: 0.2 });
    s.notes(t + 0.1, [semi(0), semi(0), semi(7), semi(12)], { stepMs: 95, ms: 210, type: 'square', gain: 0.09 });
    s.notes(t + 0.56, [semi(12), semi(16), semi(19), semi(24)], { stepMs: 0, ms: 900, type: 'sawtooth', gain: 0.055 });
    s.notes(t + 0.62, [semi(24), semi(28), semi(31), semi(36)], { stepMs: 80, ms: 260, gain: 0.07 });
  } },
  mythicPulse: { ms: 170, make: (s, t) => {
    s.tone(t, { freq: 190, slide: 70, ms: 150, type: 'sawtooth', gain: 0.08 });
    s.hiss(t, { ms: 120, freq: 900, slide: 200, gain: 0.08 });
  } },
  relic: { ms: 600, make: (s, t) => {
    s.tone(t, { freq: semi(12), ms: 550, gain: 0.16 });
    s.tone(t + 0.09, { freq: semi(19), ms: 500, gain: 0.12 });
  } },
  boss: { ms: 1500, make: (s, t) => {
    s.tone(t, { freq: 55, ms: 1400, type: 'sawtooth', gain: 0.22, attack: 0.15 });
    s.tone(t, { freq: 82.4, ms: 1400, type: 'sawtooth', gain: 0.12, attack: 0.2 });
    s.hiss(t, { ms: 1200, freq: 300, gain: 0.2 });
  } },
  bossDown: { ms: 900, make: (s, t) => {
    s.tone(t, { freq: 160, slide: 30, ms: 850, type: 'sawtooth', gain: 0.25 });
    s.hiss(t, { ms: 800, freq: 1200, slide: 150, gain: 0.3 });
  } },
  vent: { ms: 450, make: (s, t) => s.hiss(t, { ms: 450, freq: 250, slide: 1800, q: 0.7, gain: 0.3 }) },
  ventWarn: { ms: 200, make: (s, t) => s.tone(t, { freq: 880, ms: 160, type: 'square', gain: 0.04 }) },
  clear: { ms: 1300, make: (s, t) => s.notes(t, [semi(0), semi(4), semi(7), semi(12), semi(16), semi(19), semi(24)], { stepMs: 90, ms: 380, gain: 0.18 }) },
  defeat: { ms: 1100, make: (s, t) => s.notes(t, [semi(0), semi(-2), semi(-5), semi(-9)], { stepMs: 220, ms: 400, type: 'sine', gain: 0.18 }) },
  click: { ms: 40, make: (s, t) => s.tone(t, { freq: 1500, ms: 30, type: 'square', gain: 0.03 }) },
  // 대장간 (로비)
  anvil: { ms: 300, make: (s, t) => {
    s.tone(t, { freq: 1760, slide: 1600, ms: 260, type: 'triangle', gain: 0.12 });
    s.tone(t, { freq: 2637, ms: 180, type: 'sine', gain: 0.06 });
    s.hiss(t, { ms: 90, freq: 4000, gain: 0.12 });
  } },
  // 체험형 대장간 (MVP 4.5B): 전리품 획득음(feed) · 모루 깡깡깡 → 띠링 / 퍽
  feed: { ms: 120, make: (s, t) => {
    s.tone(t, { freq: 320, slide: 140, ms: 110, type: 'square', gain: 0.06 });
    s.hiss(t + 0.02, { ms: 80, freq: 900, gain: 0.08 });
  } },
  clang1: { ms: 90, make: (s, t) => clang(s, t, 1480) },
  clang2: { ms: 90, make: (s, t) => clang(s, t, 1660) },
  clang3: { ms: 90, make: (s, t) => clang(s, t, 1975) },
  ding: { ms: 700, make: (s, t) => {
    s.tone(t, { freq: semi(19), ms: 300, gain: 0.16 });
    s.tone(t + 0.11, { freq: semi(24), ms: 620, gain: 0.18 });
    s.tone(t + 0.11, { freq: semi(31), ms: 420, type: 'triangle', gain: 0.05 });
  } },
  thud: { ms: 450, make: (s, t) => {
    s.tone(t, { freq: 120, slide: 45, ms: 260, gain: 0.45 });
    s.hiss(t, { ms: 220, freq: 420, slide: 120, gain: 0.32 });
    s.tone(t + 0.12, { freq: 196, slide: 98, ms: 300, type: 'sawtooth', gain: 0.06 });
  } },
  // ── 6G 보스 패턴 ──
  // 포효: 낮게 갈라지며 솟았다 가라앉는 울음
  roar: { ms: 900, make: (s, t) => {
    s.tone(t, { freq: 70, slide: 150, ms: 320, type: 'sawtooth', gain: 0.26, attack: 0.05 });
    s.tone(t + 0.28, { freq: 150, slide: 42, ms: 560, type: 'sawtooth', gain: 0.26 });
    s.tone(t + 0.05, { freq: 103, slide: 50, ms: 760, type: 'square', gain: 0.07 });
    s.hiss(t, { ms: 820, filter: 'bandpass', freq: 420, slide: 180, q: 1.2, gain: 0.4 });
  } },
  // 레이저: 쨍하게 내려꽂히는 톱니음
  laser: { ms: 300, make: (s, t) => {
    s.tone(t, { freq: 2100, slide: 260, ms: 260, type: 'sawtooth', gain: 0.09 });
    s.hiss(t, { ms: 240, filter: 'highpass', freq: 2600, slide: 900, gain: 0.16 });
  } },
  // 서리 폭발: 얼음이 갈라지는 고음 두 겹
  frost: { ms: 420, make: (s, t) => {
    s.hiss(t, { ms: 340, filter: 'highpass', freq: 4200, slide: 1500, gain: 0.26 });
    s.tone(t, { freq: 1500, slide: 700, ms: 320, type: 'triangle', gain: 0.1 });
    s.tone(t, { freq: 120, slide: 50, ms: 260, gain: 0.28 });
  } },
  // 중력 흡인: 1초 동안 빨려 드는 낮은 상승음
  gravity: { ms: 1000, make: (s, t) => {
    s.tone(t, { freq: 48, slide: 210, ms: 980, type: 'sawtooth', gain: 0.13, attack: 0.1 });
    s.hiss(t, { ms: 980, filter: 'bandpass', freq: 200, slide: 1500, q: 1.5, gain: 0.24 });
  } },
  // ── 보스 토벌전 (MVP 4.5C) ──
  // 페이즈: 보스가 움찔하며 파편이 쏟아지는 낮은 울림과 반짝이
  bossPhase: { ms: 700, make: (s, t) => {
    s.tone(t, { freq: 90, slide: 55, ms: 420, gain: 0.35 });
    s.notes(t + 0.12, [semi(12), semi(16), semi(19)], { stepMs: 60, ms: 160, gain: 0.08 });
  } },
  // 동력 수정이 솟는다: 위로 올라가는 유리 울림
  crystalRise: { ms: 500, make: (s, t) => {
    s.tone(t, { freq: 700, slide: 1600, ms: 380, type: 'triangle', gain: 0.1 });
    s.hiss(t, { ms: 300, filter: 'highpass', freq: 2500, gain: 0.08 });
  } },
  // 동력 수정이 깨진다: 유리 파열
  crystalBreak: { ms: 300, make: (s, t) => {
    s.hiss(t, { ms: 260, filter: 'highpass', freq: 3200, slide: 1200, gain: 0.25 });
    s.tone(t, { freq: 1900, slide: 900, ms: 200, type: 'triangle', gain: 0.08 });
  } },
  // 그로기: 휘청이는 하강음과 머리 위 별 반짝임
  groggy: { ms: 1100, make: (s, t) => {
    s.tone(t, { freq: 330, slide: 110, ms: 600, type: 'sawtooth', gain: 0.1 });
    s.notes(t + 0.2, [semi(24), semi(28), semi(24), semi(28)], { stepMs: 110, ms: 120, type: 'triangle', gain: 0.07 });
  } },
  enhanceFail: { ms: 400, make: (s, t) => {
    s.tone(t, { freq: 220, slide: 110, ms: 350, type: 'sawtooth', gain: 0.1 });
    s.hiss(t, { ms: 200, freq: 600, slide: 200, gain: 0.12 });
  } },
  // ── 심연 탐사 5B ──
  // 상자 열기: 짧은 팡파르 (빠라밤)
  chestOpen: { ms: 700, make: (s, t) => {
    s.notes(t, [semi(7), semi(7), semi(12)], { stepMs: 90, ms: 160, type: 'square', gain: 0.07 });
    s.tone(t + 0.27, { freq: semi(16), ms: 420, type: 'triangle', gain: 0.16 });
    s.tone(t + 0.27, { freq: semi(19), ms: 420, gain: 0.08 });
  } },
  // 동전: 상점 결제·정수 획득 (짤랑)
  coin: { ms: 180, make: (s, t) => {
    s.tone(t, { freq: 1975, ms: 70, type: 'square', gain: 0.05 });
    s.tone(t + 0.06, { freq: 2637, ms: 150, type: 'square', gain: 0.05 });
  } },
  // 차원 이동: 아래로 감기는 소용돌이 + 바람
  warp: { ms: 900, make: (s, t) => {
    s.tone(t, { freq: 1200, slide: 120, ms: 800, type: 'sine', gain: 0.14 });
    s.tone(t + 0.05, { freq: 600, slide: 1800, ms: 600, type: 'triangle', gain: 0.06 });
    s.hiss(t, { ms: 850, filter: 'bandpass', freq: 3000, slide: 300, q: 2, gain: 0.25 });
  } },
  // 5C 포획 성공: 통통 튀는 올림 아르페지오 + 반짝임
  capture: { ms: 800, make: (s, t) => {
    s.notes(t, [semi(0), semi(7), semi(12), semi(16)], { stepMs: 70, ms: 180, type: 'square', gain: 0.06 });
    s.tone(t + 0.3, { freq: semi(24), ms: 450, type: 'triangle', gain: 0.12 });
    s.tone(t + 0.36, { freq: semi(28), ms: 380, type: 'sine', gain: 0.07 });
  } },
  // 7F 보스 포획: 낮은 북 두 번 뒤 올라가는 금관 팡파르와 긴 화음
  bossCapture: { ms: 1900, make: (s, t) => {
    for (const at of [0, 0.14]) s.tone(t + at, { freq: 110, slide: 55, ms: 200, type: 'sine', gain: 0.22 });
    s.notes(t + 0.26, [semi(0), semi(4), semi(7), semi(12)], { stepMs: 95, ms: 200, type: 'sawtooth', gain: 0.05 });
    for (const n of [12, 16, 19, 24]) s.tone(t + 0.68, { freq: semi(n), ms: 1100, type: 'triangle', gain: 0.07 });
    s.tone(t + 0.72, { freq: semi(31), ms: 700, type: 'sine', gain: 0.05 });
  } },
  // 6M 숨겨진 마을 발견: 멀리서 울리는 작은 종
  village: { ms: 2200, make: (s, t) => {
    s.notes(t, [semi(7), semi(12), semi(16), semi(19)], { stepMs: 190, ms: 1100, type: 'sine', gain: 0.09 });
    s.tone(t + 0.76, { freq: semi(24), ms: 1300, type: 'triangle', gain: 0.05 });
  } },
  // 6M 치유의 샘: 물방울이 차례로 떨어진다
  spring: { ms: 900, make: (s, t) => {
    for (const [i, n] of [12, 16, 19, 24].entries()) s.tone(t + i * 0.11, { freq: semi(n), slide: semi(n + 5), ms: 240, type: 'sine', gain: 0.09 });
    s.hiss(t, { ms: 700, filter: 'bandpass', freq: 1800, slide: 3600, q: 3, gain: 0.08 });
  } },
  // 7G 깨진 틈: 쩍! 갈라지는 돌과 와르르 무너지는 소리
  crackOpen: { ms: 1100, make: (s, t) => {
    s.hiss(t, { ms: 70, filter: 'highpass', freq: 2600, gain: 0.42 });
    s.tone(t, { freq: 420, slide: 90, ms: 120, type: 'square', gain: 0.14 });
    s.tone(t + 0.09, { freq: 88, slide: 34, ms: 620, type: 'sine', gain: 0.34 });
    for (const [at, freq] of [[0.12, 900], [0.24, 620], [0.4, 760], [0.58, 480]]) s.hiss(t + at, { ms: 170, filter: 'bandpass', freq, slide: freq * 0.5, q: 1.2, gain: 0.2 });
  } },
  // 7G 미믹: 덜컹 열리는 뚜껑과 으르렁
  mimic: { ms: 520, make: (s, t) => {
    s.tone(t, { freq: 240, slide: 90, ms: 110, type: 'square', gain: 0.1 });
    s.tone(t + 0.1, { freq: 130, slide: 62, ms: 380, type: 'sawtooth', gain: 0.11 });
    s.hiss(t + 0.08, { ms: 260, filter: 'bandpass', freq: 900, slide: 300, q: 1.5, gain: 0.14 });
  } },
  // 7G 형광 해파리의 회복 파동: 물속 종소리 두 음
  mobHeal: { ms: 420, make: (s, t) => {
    s.tone(t, { freq: semi(12), slide: semi(14), ms: 200, type: 'sine', gain: 0.06 });
    s.tone(t + 0.12, { freq: semi(19), ms: 280, type: 'sine', gain: 0.05 });
  } },
  // 5C 초음파 박쥐 펄스: 높은 핑이 퍼진다
  pulse: { ms: 500, make: (s, t) => {
    s.tone(t, { freq: 2600, slide: 1800, ms: 120, type: 'sine', gain: 0.05 });
    s.tone(t + 0.14, { freq: 2600, slide: 1800, ms: 260, type: 'sine', gain: 0.025 });
  } },
  // 5B 핫픽스 스킬 보드: 젬이 소켓에 딸깍 끼워짐
  gemSocket: { ms: 260, make: (s, t) => {
    s.tone(t, { freq: 1500, slide: 900, ms: 50, type: 'square', gain: 0.07 });
    s.tone(t + 0.04, { freq: semi(19), ms: 180, type: 'triangle', gain: 0.1 });
  } },
  // 젬이 빠짐: 낮게 떨어지는 소리
  gemUnsocket: { ms: 220, make: (s, t) => {
    s.tone(t, { freq: 900, slide: 300, ms: 160, type: 'triangle', gain: 0.09 });
  } },
  // 거부(액티브 3개째 등): 짧은 두 번 버저
  gemDeny: { ms: 260, make: (s, t) => {
    s.tone(t, { freq: 160, ms: 80, type: 'square', gain: 0.07 });
    s.tone(t + 0.11, { freq: 140, ms: 100, type: 'square', gain: 0.07 });
  } },
  // 룬워드 각성: 번쩍이는 상승 화음 + 반짝임
  runeword: { ms: 1100, make: (s, t) => {
    s.hiss(t, { ms: 300, filter: 'highpass', freq: 5000, gain: 0.08 });
    s.notes(t, [semi(0), semi(4), semi(7), semi(11), semi(14), semi(19)], { stepMs: 55, ms: 420, type: 'triangle', gain: 0.1 });
    s.tone(t + 0.35, { freq: semi(24), ms: 650, type: 'sine', gain: 0.1 });
  } },
  // 5C 심연 영웅 도착: 소용돌이 + 묵직한 착지 + 금빛 화음
  heroArrive: { ms: 1400, make: (s, t) => {
    s.tone(t, { freq: 180, slide: 900, ms: 500, type: 'sawtooth', gain: 0.05 });
    s.hiss(t, { ms: 550, filter: 'bandpass', freq: 600, slide: 3200, q: 1.5, gain: 0.2 });
    s.tone(t + 0.5, { freq: 70, slide: 40, ms: 350, type: 'sine', gain: 0.35 });
    s.notes(t + 0.55, [semi(-5), semi(0), semi(4), semi(7), semi(12)], { stepMs: 60, ms: 600, type: 'triangle', gain: 0.12 });
  } },
  // ── 6K 드롭 등급별 획득음 ──
  // 일반: 바닥에 톡
  dropPop: { ms: 70, make: (s, t) => s.tone(t, { freq: 520, slide: 780, ms: 60, type: 'triangle', gain: 0.05 }) },
  // 고급: 맑은 한 음
  dropNice: { ms: 220, make: (s, t) => {
    s.tone(t, { freq: semi(16), ms: 200, type: 'triangle', gain: 0.1 });
    s.tone(t, { freq: semi(28), ms: 140, gain: 0.04 });
  } },
  // 희귀: 또렷한 2단 차임
  dropRare: { ms: 620, make: (s, t) => {
    s.tone(t, { freq: semi(12), ms: 260, type: 'triangle', gain: 0.17 });
    s.tone(t + 0.13, { freq: semi(19), ms: 480, type: 'triangle', gain: 0.18 });
    s.tone(t + 0.13, { freq: semi(31), ms: 360, gain: 0.05 });
  } },
  // 에픽·전설: 보물 팡파르 (따다단-딴!)
  dropEpic: { ms: 1300, make: (s, t) => {
    s.notes(t, [semi(7), semi(7), semi(7)], { stepMs: 85, ms: 110, type: 'square', gain: 0.07 });
    s.notes(t + 0.27, [semi(12), semi(16), semi(19), semi(24)], { stepMs: 0, ms: 760, type: 'triangle', gain: 0.1 });
    s.notes(t + 0.42, [semi(24), semi(28), semi(31), semi(36)], { stepMs: 70, ms: 320, type: 'sine', gain: 0.06 });
    s.hiss(t + 0.27, { ms: 420, filter: 'highpass', freq: 5200, gain: 0.06 });
  } },
  // ── 6A 스킬 확장팩 ──
  // 점멸 난타 '슈팍': 짧게 찢는 바람 + 날카로운 타격
  flicker: { ms: 90, make: (s, t) => {
    s.hiss(t, { ms: 60, filter: 'highpass', freq: 2500, slide: 7000, gain: 0.18 });
    s.tone(t + 0.04, { freq: 2200, slide: 900, ms: 45, type: 'square', gain: 0.05 });
  } },
  // 투척·톱날 회전 '휘리릭': 오르내리는 바람결
  whirl: { ms: 320, make: (s, t) => {
    s.hiss(t, { ms: 300, filter: 'bandpass', freq: 900, slide: 2600, q: 3, gain: 0.16 });
    s.tone(t, { freq: 340, slide: 620, ms: 280, type: 'triangle', gain: 0.04 });
  } },
  // 연쇄 번개 '찌릿': 떨리는 고음 톱니 + 지직
  zap: { ms: 200, make: (s, t) => {
    s.tone(t, { freq: 1900, slide: 420, ms: 160, type: 'sawtooth', gain: 0.06 });
    s.tone(t + 0.02, { freq: 2600, slide: 700, ms: 120, type: 'square', gain: 0.03 });
    s.hiss(t, { ms: 140, filter: 'highpass', freq: 4000, gain: 0.14 });
  } },
  // 운석 '콰앙': 낮게 떨어지는 굉음 + 긴 파열
  meteor: { ms: 650, make: (s, t) => {
    s.tone(t, { freq: 110, slide: 28, ms: 600, gain: 0.5 });
    s.hiss(t, { ms: 560, freq: 1600, slide: 90, gain: 0.38 });
    s.tone(t, { freq: 60, ms: 420, type: 'sawtooth', gain: 0.1 });
  } },
};
