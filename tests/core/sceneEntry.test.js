import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { abyssEntry, clearEntry, dpsEntry, expeditionEntry, isDpsEntry, lobbyEntry, tabState } from '../../src/core/sceneEntry.js';
import { DpsMeter, expeditionSetup } from '../../src/core/dpsChallenge.js';
import { GameState } from '../../src/core/GameState.js';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { cleanAbyss } from '../../src/core/abyss/abyssProfile.js';

/** Phaser의 장면 관리자 흉내: 데이터를 주지 않으면 그 장면이 지난번에 받은 데이터를 다시 쓴다 (Systems.start) */
class Scenes {
  constructor({ clears = true } = {}) {
    this.clears = clears;
    this.scenes = {};
    this.now = null;
  }

  start(key, data) {
    if (this.now && this.clears) clearEntry(this.scenes[this.now]);
    const scene = (this.scenes[key] ??= { sys: { settings: { data: {} } } });
    if (data) scene.sys.settings.data = data;
    this.now = key;
    return scene.sys.settings.data;
  }
}

// 장면의 create()가 상태를 만드는 방법과 같다
const abyssOf = (data) => new AbyssState({ profile: cleanAbyss(null), seed: 3, challenge: isDpsEntry(data) ? new DpsMeter('abyss') : null });
const stageOf = (data) => new GameState({ stageNumber: data.stage ?? 1, raid: data.raid, seed: 3, ...(isDpsEntry(data) ? expeditionSetup() : {}) });
const lobbyOf = (data) => ({ tab: data.dps ? 'sortie' : data.tab ?? 'sortie', sortieView: data.dps ? 'dps' : 'stage' });

const isCamp = (state) => {
  expect(state.challenge).toBeNull();
  expect(state.dimension).toBeNull();
  expect(state.depth).toBeLessThanOrEqual(1); // 0m 입구 캠프
};

describe('딜 측정 상태 누수 핫픽스', () => {
  it.each([true, false])('① 원정 딜 측정 → 로비 → [심연] 탭 → [심연 출격]: 정상 거점과 0m 캠프 (종료 때 비움 %s)', (clears) => {
    const s = new Scenes({ clears });
    expect(stageOf(s.start('GameScene', dpsEntry())).challenge).not.toBeNull();
    for (const back of [lobbyEntry({ tab: 'sortie' }), lobbyEntry({ dps: 'expedition' }), lobbyEntry({ dps: 'expedition', shop: true })]) {
      const view = tabState(lobbyOf(s.start('LobbyScene', back)), 'abyss');
      expect(view).toEqual({ tab: 'abyss', sortieView: 'stage' });
      isCamp(abyssOf(s.start('AbyssScene', abyssEntry())));
    }
  });

  it.each([true, false])('② 심연 딜 측정 → 로비 → [심연] 탭 → [심연 출격]: 거암이 아니라 0m 캠프 (종료 때 비움 %s)', (clears) => {
    const s = new Scenes({ clears });
    expect(abyssOf(s.start('AbyssScene', dpsEntry())).dimension?.challenge).toBe(true);
    const view = tabState(lobbyOf(s.start('LobbyScene', lobbyEntry({ dps: 'abyss' }))), 'abyss');
    expect(view).toEqual({ tab: 'abyss', sortieView: 'stage' });
    isCamp(abyssOf(s.start('AbyssScene', abyssEntry())));
  });

  it.each([true, false])('③ 심연 딜 측정 중도 이탈 → [원정] → 스테이지·토벌전 출격: 정상 판 (종료 때 비움 %s)', (clears) => {
    const s = new Scenes({ clears });
    s.start('GameScene', dpsEntry());
    s.start('LobbyScene', lobbyEntry({ dps: 'expedition' }));
    s.start('AbyssScene', dpsEntry());
    const view = tabState(lobbyOf(s.start('LobbyScene', lobbyEntry({ tab: 'abyss' }))), 'sortie');
    expect(view).toEqual({ tab: 'sortie', sortieView: 'stage' });
    const stage = stageOf(s.start('GameScene', expeditionEntry({ stage: 3 })));
    expect(stage.challenge).toBeNull();
    expect(stage.stage.number).toBe(3);
    expect(stage.cores.length).toBeGreaterThan(0);
    s.start('LobbyScene', lobbyEntry());
    const raid = stageOf(s.start('GameScene', expeditionEntry({ raid: 'golem' })));
    expect(raid.challenge).toBeNull();
    expect(raid.isRaid).toBe(true);
    s.start('LobbyScene', lobbyEntry());
    expect(stageOf(s.start('GameScene', expeditionEntry({ stage: 2 }))).isRaid).toBe(false); // 토벌전도 새지 않는다
  });

  it('장면이 끝나면 데이터가 비어, 데이터 없이 시작해도 딜 측정이 되살아나지 않는다', () => {
    const s = new Scenes();
    s.start('AbyssScene', dpsEntry());
    s.start('LobbyScene', lobbyEntry());
    expect(isDpsEntry(s.start('AbyssScene'))).toBe(false);
  });

  it('딜 측정이 아닌 시작 데이터에는 dps: false가 적혀 있고, 다른 탭의 화면은 그대로 둔다', () => {
    for (const d of [abyssEntry(), expeditionEntry(), expeditionEntry({ stage: 4 }), expeditionEntry({ raid: 'golem' })]) expect(d.dps).toBe(false);
    for (const d of [null, undefined, {}, { dps: null }, { dps: 'abyss' }]) expect(isDpsEntry(d)).toBe(false);
    expect(tabState({ sortieView: 'raid' }, 'abyss').sortieView).toBe('raid');
  });

  it('모든 장면 시작은 sceneEntry가 만든 데이터를 넘기고, 세 장면 모두 끝날 때 비운다', () => {
    const dir = new URL('../../src/scenes/', import.meta.url);
    const files = readdirSync(dir).map((f) => [f, readFileSync(new URL(f, dir), 'utf8')]);
    for (const [name, text] of files) {
      for (const [call] of text.matchAll(/scene\.(?:start|restart)\(.*/g)) {
        if (name === 'lazyScenes.js') continue; // 받은 것을 그대로 넘긴다
        expect(call, name).toMatch(/(lobbyEntry|expeditionEntry|abyssEntry|dpsEntry)\(/);
      }
      for (const [call] of text.matchAll(/this\._start\('.*/g)) expect(call, name).toMatch(/Entry\(/);
    }
    for (const name of ['LobbyScene.js', 'GameScene.js', 'AbyssScene.js']) {
      expect(files.find(([f]) => f === name)[1]).toMatch(/once\('shutdown', \(\) => \{\s*clearEntry\(this\);/);
    }
  });
});
