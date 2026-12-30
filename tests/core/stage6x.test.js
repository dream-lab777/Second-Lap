// 6X 배경음 5곡, 곡괭이 집중 상향, 깊은 블록 핑, 자원 사용처 안내
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nextAudio, toggledMute } from '../../src/audio/audioControl.js';
import { BgmPlayer, STEPS, abyssTrack, battleTrack, trackSteps } from '../../src/audio/bgmPlayer.js';
import { BGM, BGM_TRACKS } from '../../src/audio/bgmTracks.js';
import { GameState } from '../../src/core/GameState.js';
import { rallyAt, summon } from '../../src/core/commands.js';
import { resourceInfo } from '../../src/core/resourceInfo.js';
import { AUDIO_DEFAULTS, SAVE_VERSION, SaveStorage, audioSettingsOf } from '../../src/core/saveStorage.js';
import { calcUnitStats } from '../../src/core/statCalculator.js';
import { RALLY, TICK_MS } from '../../src/data/balance.js';
import { EXPEDITION_FOCUS } from '../../src/data/focus.js';
import { MATERIALS } from '../../src/data/materials.js';
import { RESOURCE_INFO } from '../../src/data/resourceInfo.js';
import { RUNES } from '../../src/data/runes.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { petModal, petsHtml } from '../../src/view/abyssBoardHtml.js';
import { fistDots, isOldHand } from '../../src/view/handArt.js';
import { PARTY, UNITS } from '../../src/view/partyHtml.js';
import { audioPatch } from '../../src/view/settingsHtml.js';
import { cleanAbyss } from '../../src/core/abyss/abyssProfile.js';
import { PET_IDS } from '../../src/core/abyss/abyssPets.js';
import { gridFrom } from './helpers.js';

const make = (rows, options = {}) => new GameState({ grid: gridFrom(rows), startUnits: [], startShards: 0, ...options });
const wait = (state, sec) => { for (let i = 0; i < Math.round((sec * 1000) / TICK_MS); i++) state.tick(); };
const put = (unit, x, y) => Object.assign(unit, { x, y, prevX: x, prevY: y, cell: { x, y } });

describe('6X 배경음', () => {
  it('다섯 곡이 모두 마디가 맞고 0.3~0.5초 동안 넘어간다', () => {
    expect(Object.keys(BGM_TRACKS).sort()).toEqual(['abyss', 'boss', 'expedition', 'lobby', 'village']);
    expect(BGM.fadeSec).toBeGreaterThanOrEqual(0.3);
    expect(BGM.fadeSec).toBeLessThanOrEqual(0.5);
    for (const [id, track] of Object.entries(BGM_TRACKS)) {
      const steps = trackSteps(id);
      expect(steps.length).toBe([...track.order].reduce((n, key) => n + track.parts[key].chords.length, 0) * STEPS);
      for (const { lead, bass, arp } of steps) for (const f of [lead?.[0], bass, arp]) if (f) expect(f).toBeGreaterThan(30);
      for (const { lead } of Object.values(track.parts)) for (const bar of lead) expect(bar.split(' ').reduce((n, x) => n + Number(x.split('.')[1]), 0)).toBe(STEPS);
    }
  });

  it('보스전과 마을에서 곡이 바뀌고, 끝나면 원래 곡으로 돌아온다', () => {
    expect(battleTrack({ isOver: false, bosses: [] })).toBe('expedition');
    expect(battleTrack(new GameState({ raid: 'golem', seed: 1 }))).toBe('boss');
    expect(battleTrack({ isOver: true, bosses: [{}] })).toBe('expedition');
    const boss = { boss: true, hp: 5 };
    expect(abyssTrack({ outcome: null, monsters: [], village: null })).toBe('abyss');
    expect(abyssTrack({ outcome: null, monsters: [], village: 'lanternRest' })).toBe('village');
    expect(abyssTrack({ outcome: null, monsters: [boss], village: null })).toBe('boss');
    expect(abyssTrack({ outcome: null, monsters: [{ ...boss, hp: 0 }], village: null })).toBe('abyss');
  });

  it('첫 손길 전에는 소리 장치를 쓰지 않고, 모르는 곡은 무시한다', () => {
    let ready = null;
    const player = new BgmPlayer({ whenReady: (fn) => { ready = fn; } });
    player.play('lobby');
    player.play('nope');
    expect(player.track).toBe('lobby');
    expect(player.deck).toBeNull();
    expect(ready).toBeTypeOf('function');
    player.apply({ muted: true, bgmOn: true, bgmVolume: 1 });
    expect(player.audible).toBe(false);
  });

  it('기존 v7 세이브는 기본값으로 읽고, 바꾼 소리 설정은 저장된다', () => {
    expect(SAVE_VERSION).toBe(7);
    const map = new Map([['tiny-breakers-save', JSON.stringify({ version: 7, data: { settings: { muted: true } } })]]);
    const save = new SaveStorage({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) });
    expect(audioSettingsOf(save.get('settings'))).toEqual({ ...AUDIO_DEFAULTS, muted: true });
    save.set('settings', { ...save.get('settings'), ...nextAudio(audioSettingsOf(save.get('settings')), { bgmOn: true }), bgmVolume: 0.3 });
    expect(audioSettingsOf(save.get('settings'))).toEqual({ muted: false, bgmOn: true, bgmVolume: 0.3, sfxOn: false, sfxVolume: 0.8 });
    for (const bad of [null, 3, { bgmVolume: 'x' }, { bgmVolume: NaN }]) expect(audioSettingsOf(bad)).toEqual(AUDIO_DEFAULTS);
    expect(audioSettingsOf({ bgmVolume: 9, sfxVolume: -1 })).toMatchObject({ bgmVolume: 1, sfxVolume: 0 });
  });

  it('스피커 단추는 전체 음소거를 켜고 끈다', () => {
    expect(toggledMute(AUDIO_DEFAULTS)).toEqual({ muted: true });
    expect(toggledMute({ ...AUDIO_DEFAULTS, muted: true })).toEqual({ muted: false });
    expect(toggledMute({ muted: false, bgmOn: false, sfxOn: false })).toEqual({ muted: false, bgmOn: true, sfxOn: true });
    expect(audioPatch).toBeTypeOf('function');
  });
});

describe('6X 곡괭이 집중', () => {
  it('곡괭이만 블록·코어 피해와 파편 보너스를 받는다', () => {
    const { mods } = EXPEDITION_FOCUS.miner;
    const fieldMods = [{ appliesTo: 'pickaxe', mods }];
    const base = calcUnitStats({ weapon: WEAPONS.pickaxe });
    const boosted = calcUnitStats({ weapon: WEAPONS.pickaxe, fieldMods });
    expect(boosted.blockDamage).toBeCloseTo(base.blockDamage * mods.blockDamageMul);
    expect(boosted.coreHitMul).toBeCloseTo(1 + mods.coreHitPctAdd);
    expect(boosted.monsterDamage).toBeCloseTo(base.monsterDamage); // 싸움은 세지지 않는다
    for (const id of ['sword', 'mage', 'hammer']) expect(calcUnitStats({ weapon: WEAPONS[id], fieldMods })).toEqual(calcUnitStats({ weapon: WEAPONS[id] }));
  });

  it('실제 판에서 같은 시간에 더 깊이 판다', () => {
    const dug = (focus) => {
      let sum = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const state = new GameState({ stageNumber: 5, seed, focus, startUnits: [{ weapon: 'pickaxe', count: 6 }], startShards: 0 });
        wait(state, 30); // 7A: 넓은 맵은 걸어가는 시간이 길다
        sum += state.blocksDestroyed;
      }
      return sum;
    };
    expect(dug('miner')).toBeGreaterThan(dug('knight') * 1.05);
  });
});

describe('6X 깊은 블록 핑', () => {
  const ROCK = ['...............', ...Array(13).fill('.rrrrrrrrrrrrr.'), '...............'];
  const TARGET = { x: 7, y: 7 };

  it('겉블록을 치기 시작해도 풀리지 않고 3.5초 동안 핑 쪽으로 파고든다', () => {
    const state = make(ROCK, { startUnits: [{ weapon: 'pickaxe', count: 6 }] });
    state.units.forEach((u) => { put(u, 7, 0); });
    for (const b of state.grid.blocks) if (b) b.hp = b.maxHp = 12;
    state.applyCommand(rallyAt(TARGET.x, TARGET.y));
    wait(state, 1.5);
    expect(state.blocksDestroyed).toBeGreaterThan(0);
    expect(state.units.every((u) => u.rallyTarget && u.rallyTarget.x === TARGET.x)).toBe(true);
    wait(state, RALLY.holdSec - 1.7);
    expect(state.units.some((u) => u.rallyTarget)).toBe(true);
    // 부순 자리는 핑 바로 위 세로 줄 근처에 모인다
    const open = [];
    for (let y = 1; y < 14; y++) for (let x = 1; x < 14; x++) if (state.grid.isOpen(x, y)) open.push({ x, y });
    expect(Math.max(...open.map((c) => c.y))).toBeGreaterThanOrEqual(3);
    expect(open.every((c) => Math.abs(c.x - TARGET.x) <= 2)).toBe(true);
    wait(state, 0.4);
    expect(state.units.every((u) => u.rallyTarget === null)).toBe(true);
  });

  it('유지하는 동안 새로 나온 소인은 영향을 받지 않는다', () => {
    const state = make(ROCK, { startUnits: [{ weapon: 'pickaxe', count: 2 }], startShards: 9999 });
    state.applyCommand(rallyAt(TARGET.x, TARGET.y));
    const old = [...state.units];
    wait(state, 1);
    state.applyCommand(summon(3));
    const fresh = state.units.filter((u) => !old.includes(u));
    wait(state, 0.5);
    expect(fresh.length).toBe(3);
    expect(fresh.every((u) => u.rallyTarget === null)).toBe(true);
    expect(old.some((u) => u.rallyTarget)).toBe(true);
  });
});

describe('6X 자원 안내', () => {
  it('상단 바와 목록의 모든 자원에 사용처와 한두 줄 획득처가 있다', () => {
    const ids = [...Object.keys(MATERIALS), ...Object.keys(RUNES), 'stage', 'depth', 'essence', 'rebirthEssence', 'ticket', 'trialShard', 'materials', 'runes'];
    for (const id of ids) {
      const info = resourceInfo(id);
      expect(info, id).not.toBeNull();
      expect(info.name).toBeTruthy();
      expect(info.uses.length).toBeGreaterThan(0);
      expect(info.from.length).toBeGreaterThan(0);
      expect(info.from.length).toBeLessThanOrEqual(2);
      for (const line of info.from) expect(line.length).toBeLessThanOrEqual(44);
    }
    for (const id of Object.keys(RESOURCE_INFO)) expect(ids).toContain(id);
    expect(resourceInfo('toString')).toBeNull();
    const view = readFileSync('src/view/LobbyView.js', 'utf8');
    for (const [, id] of view.matchAll(/chip\('(\w+)'/g)) expect(resourceInfo(id), id).not.toBeNull();
  });
});

describe('6X 화면 정리', () => {
  it('부대 화면은 원정 4병종만 다루고 심연 영웅은 심연 탭에 있다', () => {
    expect(UNITS).toEqual(['pickaxe', 'sword', 'mage', 'hammer']);
    expect(PARTY.filter((id) => !UNITS.includes(id))).toHaveLength(1);
  });

  it('두 그림 모두에서 손 자리의 빈손을 지우고, 주먹은 어두운 외곽선으로 둘러싼다', () => {
    for (const frame of [0, 1]) expect(isOldHand(0, 0, frame)).toBe(true);
    expect(isOldHand(0, -5, 0)).toBe(false); // 늘어뜨린 팔의 팔목
    expect(isOldHand(-4, 0, 1)).toBe(false); // 뻗은 팔의 팔목
    for (const name of ['unit_base_miner', 'unit_base_warrior', 'abyss_base_mage']) {
      const dots = new Map(fistDots(name).map(([x, y, c]) => [`${x},${y}`, c]));
      for (const [key, c] of dots) {
        const [x, y] = key.split(',').map(Number);
        const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !dots.has(`${x + dx},${y + dy}`));
        if (edge) expect(c, `${name} ${key}`).toBe('o');
      }
    }
  });

  it('펫은 그림 격자로 보이고 설명은 눌렀을 때만 나온다', () => {
    const [id] = PET_IDS;
    const profile = cleanAbyss({ level: 30, pets: { captured: { [id]: { count: 3, level: 1 } }, activeSlots: [null, null, null] } });
    const html = petsHtml(profile);
    expect(html.match(/data-action="abyss-pet"/g)).toHaveLength(PET_IDS.length);
    expect(html).not.toContain('동행 시');
    expect(petModal(profile, id)).toContain('abyss-pet-equip');
    expect(petModal(profile, PET_IDS[1])).toContain('미포획');
  });
});
