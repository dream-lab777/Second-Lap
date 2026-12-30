// 6X 배경음: 다섯 곡(bgmTracks.js)을 WebAudio로 그 자리에서 합성해 되풀이한다. 곡이 바뀌면 fadeSec 동안 겹쳐 넘어간다
import { audioDevice } from './audioDevice.js';
import { BGM, BGM_TRACKS } from './bgmTracks.js';

export const STEPS = 16; // 한 마디의 칸 수
const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

/** 'f#5' → 주파수 */
export function noteFreq(name) {
  const [, letter, mark, octave] = /^([a-g])([#b]?)(\d)$/.exec(name);
  const midi = NOTE[letter] + (mark === '#' ? 1 : mark === 'b' ? -1 : 0) + (Number(octave) + 1) * 12;
  return 440 * 2 ** ((midi - 69) / 12);
}

/** 'Bbm' → { root: 근음 주파수(옥타브 2), tones: 화음의 음들(옥타브 4부터 위로) } */
export function chordOf(name) {
  const [, letter, mark, minor] = /^([A-G])([#b]?)(m?)$/.exec(name);
  const at = (oct, semi) => noteFreq(`${letter.toLowerCase()}${mark}${oct}`) * 2 ** (semi / 12);
  const steps = [0, minor ? 3 : 4, 7];
  return { root: at(2, 0), tones: [0, 1, 2, 3, 4, 5].map((i) => at(4, steps[i % 3] + 12 * Math.floor(i / 3)) / (NOTE[letter.toLowerCase()] >= 7 ? 2 : 1)) };
}

const parsed = new Map();

/** 곡을 칸마다의 음 목록으로 편다: [{ lead: [주파수, 칸수] | null, arp, bass, k, s, h }] */
export function trackSteps(id) {
  if (parsed.has(id)) return parsed.get(id);
  const t = BGM_TRACKS[id];
  const out = [];
  for (const key of t.order) {
    const { chords, lead } = t.parts[key];
    chords.forEach((name, bar) => {
      const { root, tones } = chordOf(name);
      const base = out.length;
      for (let i = 0; i < STEPS; i++) {
        const b = t.bass[i];
        out.push({
          lead: null, arp: t.arp[i] === '.' ? null : tones[t.arp[i]], bass: b === '.' ? null : root * { R: 1, r: 2, 5: 1.5 }[b],
          k: t.drums.k[i] === 'x', s: t.drums.s[i] === 'x', h: t.drums.h[i] === 'x',
        });
      }
      let at = 0;
      for (const token of lead[bar].split(' ')) {
        const [note, len] = token.split('.');
        if (note !== '-') out[base + at].lead = [noteFreq(note), Number(len)];
        at += Number(len);
      }
    });
  }
  parsed.set(id, out);
  return out;
}

/** 원정 전투의 곡: 보스가 살아 있으면(토벌전 포함) boss, 쓰러뜨렸거나 판이 끝나면 expedition */
export const battleTrack = (state) => (!state.isOver && (state.challenge || state.bosses.length) ? 'boss' : 'expedition');

/** 심연의 곡: 보스와 싸우는 중이면 boss, 숨겨진 마을 안이면 village, 나머지는 abyss */
export function abyssTrack(state) {
  if (!state.outcome && (state.challenge || state.monsters.some((m) => m.boss && m.hp > 0))) return 'boss';
  return state.village ? 'village' : 'abyss';
}

export class BgmPlayer {
  constructor(device = audioDevice) {
    this.device = device;
    this.track = null; // 지금 틀어야 하는 곡
    this.audio = { muted: false, bgmOn: true, bgmVolume: 0.5 };
    this.deck = null; // 실제로 울리는 것 { id, gain, step, at }
    this.places = {}; // 곡마다 멈춘 자리 (보스전 뒤에 이어서 튼다)
    this.timer = null;
    device.whenReady((ctx) => this._start(ctx));
  }

  /** 들려야 하는지 (꺼져 있으면 합성도 쉰다) */
  get audible() {
    return !this.audio.muted && this.audio.bgmOn && this.audio.bgmVolume > 0;
  }

  /** 곡을 바꾼다. 같은 곡이면 그대로 이어 간다 (매 프레임 불러도 된다) */
  play(id) {
    if (id === this.track || (id !== null && !BGM_TRACKS[id])) return;
    this.track = id;
    this._sync();
  }

  /** @param audio core/saveStorage.js audioSettingsOf()의 결과 */
  apply(audio) {
    this.audio = audio;
    if (this.bus) this.bus.gain.setTargetAtTime(this.audible ? BGM.level * audio.bgmVolume : 0, this.ctx.currentTime, 0.05);
    this._sync();
  }

  _start(ctx) {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = this.audible ? BGM.level * this.audio.bgmVolume : 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 4;
    this.bus.connect(comp).connect(ctx.destination);
    this.waves = Object.fromEntries([['pulse12', 0.125], ['pulse25', 0.25], ['pulse50', 0.5]].map(([name, duty]) => [name, pulseWave(ctx, duty)]));
    this.waves.bell = bellWave(ctx);
    this.noise = noiseBuffer(ctx);
    this._sync();
  }

  /** 울리는 곡을 틀어야 하는 곡에 맞춘다 */
  _sync() {
    if (!this.ctx) return;
    const want = this.audible ? this.track : null;
    if ((this.deck?.id ?? null) !== want) {
      if (this.deck) this._fadeOut(this.deck);
      this.deck = want ? this._newDeck(want) : null;
    }
    if (this.deck && !this.timer) this.timer = setInterval(() => this._pump(), BGM.tickMs);
    if (!this.deck && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.deck) this._pump();
  }

  _newDeck(id) {
    const { ctx } = this;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(BGM_TRACKS[id].gain, now + BGM.fadeSec);
    gain.connect(this.bus);
    // 가락에만 거는 메아리
    const lead = ctx.createGain();
    const delay = ctx.createDelay(1);
    const back = ctx.createGain();
    const wet = ctx.createGain();
    delay.delayTime.value = BGM.echo.sec;
    back.gain.value = BGM.echo.feedback;
    wet.gain.value = BGM.echo.wet;
    lead.connect(gain);
    lead.connect(delay).connect(back).connect(delay);
    delay.connect(wet).connect(gain);
    return { id, gain, lead, nodes: [gain, lead, delay, back, wet], step: this.places[id] ?? 0, at: now + 0.05 };
  }

  _fadeOut(deck) {
    const { gain } = deck.gain;
    const now = this.ctx.currentTime;
    // 예약해 둔 만큼(aheadSec)은 되돌려, 다음에 들릴 자리에서 마디 처음부터 잇는다
    const left = Math.max(0, Math.round((deck.at - now) / stepSec(deck.id)));
    const total = trackSteps(deck.id).length;
    this.places[deck.id] = Math.floor(((deck.step - left + total) % total) / STEPS) * STEPS;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else {
      const v = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(v, now);
    }
    gain.linearRampToValueAtTime(0.0001, now + BGM.fadeSec);
    setTimeout(() => {
      for (const n of deck.nodes) n.disconnect();
    }, (BGM.fadeSec + 0.1) * 1000);
  }

  /** aheadSec 앞까지의 음을 예약한다 */
  _pump() {
    const { ctx, deck } = this;
    if (!deck || ctx.state !== 'running') return;
    const steps = trackSteps(deck.id);
    const sec = stepSec(deck.id);
    if (deck.at < ctx.currentTime) deck.at = ctx.currentTime + 0.03; // 오래 멈췄으면 밀린 음을 몰아치지 않는다
    while (deck.at < ctx.currentTime + BGM.aheadSec) {
      this._note(deck, steps[deck.step], deck.at, sec);
      deck.step = (deck.step + 1) % steps.length;
      deck.at += sec;
    }
  }

  _note(deck, s, t, sec) {
    const [leadWave, arpWave] = BGM_TRACKS[deck.id].wave;
    const V = BGM.voices;
    if (s.lead) this._tone(deck.lead, t, s.lead[0], s.lead[1] * sec * 0.94, leadWave, V.lead, leadWave === 'bell' ? 0.05 : 0.55);
    if (s.arp) this._tone(deck.gain, t, s.arp, sec * 1.8, arpWave, V.arp, 0.2);
    if (s.bass) this._tone(deck.gain, t, s.bass, sec * 2, 'triangle', V.bass, 0.5);
    if (s.k) this._kick(deck.gain, t);
    if (s.s) this._hit(deck.gain, t, 0.11, 'bandpass', 1900, V.snare);
    if (s.h) this._hit(deck.gain, t, 0.035, 'highpass', 7000, V.hat);
  }

  /** @param sustain 끝까지 남는 크기의 비율 (0에 가까우면 퉁기는 소리) */
  _tone(out, t, freq, dur, wave, gain, sustain) {
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    if (this.waves[wave]) osc.setPeriodicWave(this.waves[wave]);
    else osc.type = wave;
    osc.frequency.setValueAtTime(freq, t);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(gain, t + 0.008);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * sustain), t + dur * 0.8);
    amp.gain.linearRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _kick(out, t) {
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.frequency.setValueAtTime(130, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.1);
    amp.gain.setValueAtTime(BGM.voices.kick, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(amp).connect(out);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  _hit(out, t, dur, type, freq, gain) {
    const src = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const amp = this.ctx.createGain();
    src.buffer = this.noise;
    filter.type = type;
    filter.frequency.value = freq;
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(amp).connect(out);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}

const stepSec = (id) => 60 / BGM_TRACKS[id].bpm / 4;

/** 폭이 duty인 네모파 (옛 게임기의 가락 음색). 배음을 24개까지만 써서 귀를 찌르지 않는다 */
function pulseWave(ctx, duty) {
  const n = 25;
  const real = new Float32Array(n);
  for (let k = 1; k < n; k++) real[k] = (2 / (k * Math.PI)) * Math.sin(Math.PI * k * duty) * (1 - k / (n * 1.4));
  return ctx.createPeriodicWave(real, new Float32Array(n));
}

/** 오르골: 기음과 높은 배음 몇 개 */
const bellWave = (ctx) => ctx.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, 0.05, 0.28, 0, 0.04, 0.12]));

function noiseBuffer(ctx) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 1;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed / 2147483647) * 2 - 1;
  }
  return buffer;
}

/** 장면이 바뀌어도 이어지는 하나뿐인 플레이어 */
export const bgm = new BgmPlayer();
