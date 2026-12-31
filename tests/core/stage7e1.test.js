// 7E-1 자동 영창 켬/끔, 환생 누적 패시브, 일시정지, 6소켓·펫 프리셋, 딜 기여도, 맥락형 안내
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { VILLAGE_SPOTS } from '../../src/core/abyss/AbyssMap.js';
import { selectPresetInRun, toggleAutoCastInRun } from '../../src/core/abyss/abyssCommands.js';
import {
  addGem, applyAbyssHubCommand, autoCastOn, bulkMergeGems, cleanAbyss, defaultAbyss, expGainMul, heroStats, presetIndexOf, presetsOf, rebirthPassive, selectAbyssPreset, toggleAutoCast,
} from '../../src/core/abyss/abyssProfile.js';
import { GameState } from '../../src/core/GameState.js';
import { chooseRelic, mergeUnits, summon } from '../../src/core/commands.js';
import { DamageTally, HERO_KEY, sharePercents } from '../../src/core/damageShare.js';
import { expeditionSetup } from '../../src/core/dpsChallenge.js';
import { hapticsOf, SaveStorage, SAVE_VERSION, screenShakeOf } from '../../src/core/saveStorage.js';
import { abyssStep, completeSteps, expeditionStep, lobbyStep, readTutorial, resetTutorial, skipGroup, tutorialText } from '../../src/core/tutorial.js';
import { ABYSS_MAP } from '../../src/data/abyssBalance.js';
import { TICK_MS } from '../../src/data/balance.js';
import { TUTORIAL } from '../../src/data/tutorial.js';
import { WEAPONS } from '../../src/data/weapons.js';

vi.mock('../../src/view/PauseMenu.js', () => ({
  PauseMenu: class {
    constructor(options) { Object.assign(this, options, { isOpen: false }); }
    open() { this.isOpen = true; }
    close() { this.isOpen = false; this.onClose(); }
    destroy() {}
  },
}));

const memory = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
};
const hub = (profile, command) => {
  const r = applyAbyssHubCommand(profile, command);
  expect(r.ok).toBe(true);
  return r;
};
/** Q·E에 자동 영창이 붙은 프로필 */
const autoProfile = () => {
  const p = defaultAbyss();
  p.level = 60;
  p.bestLevel = 60;
  p.skillBoard.sockets = ['fireball', 'autoTrigger', null, 'weaponThrow', 'autoTrigger', null].map((id) => (id ? addGem(p, id) : null));
  return cleanAbyss(p);
};
const auto = (s) => Object.fromEntries(s.skillSlots().filter((k) => k.key !== 'dash').map((k) => [k.key, k.auto]));
const casts = (s) => s.drainEvents().filter((e) => e.type === 'skillCast').length;
/** 안전 구역 밖 빈 굴에 세운다 */
const outside = (s) => {
  Object.assign(s.hero, { y: s.hero.y + 40, prevY: s.hero.y + 40 });
  expect(s.inSafeZone).toBe(false);
};

describe('7E-1 심연 자동 영창 켬/끔', () => {
  it('Q와 E를 따로 끄고 켜며, 세이브를 오가도 남는다', () => {
    const s = new AbyssState({ profile: autoProfile(), seed: 5 });
    expect(auto(s)).toEqual({ q: true, e: true });
    expect(s.applyCommand(toggleAutoCastInRun('q'))).toMatchObject({ ok: true, on: false });
    expect(auto(s)).toEqual({ q: false, e: true });
    const backend = memory();
    new SaveStorage(backend).set('abyss', s.profile);
    const next = new AbyssState({ profile: cleanAbyss(new SaveStorage(backend).get('abyss')), seed: 6 });
    expect(auto(next)).toEqual({ q: false, e: true });
    expect(hub(next.profile, toggleAutoCast('q')).profile.autoCast?.q ?? true).toBe(true);
    expect(SAVE_VERSION).toBe(7);
  });

  it('꺼 둔 칸만 저절로 나가지 않는다', () => {
    const cast = (off) => {
      const s = new AbyssState({ profile: autoProfile(), seed: 5 });
      for (const slot of off) s.applyCommand(toggleAutoCastInRun(slot));
      outside(s);
      s._autoCast();
      return ['q', 'e'].filter((k) => s.hero.skillCd[k] > 0);
    };
    expect(cast([])).toEqual(['q', 'e']);
    expect(cast(['q'])).toEqual(['e']);
    expect(cast(['q', 'e'])).toEqual([]);
  });

  it('0m 캠프와 숨겨진 마을 안에서는 켜져 있어도 쉰다', () => {
    const s = new AbyssState({ profile: autoProfile(), seed: 5 });
    expect(s.inCamp).toBe(true);
    s.update(TICK_MS * 4);
    expect(casts(s)).toBe(0);
    for (const v of Object.values(VILLAGE_SPOTS)) {
      s.map.chunk(Math.floor(v.y / ABYSS_MAP.chunkRows));
      Object.assign(s.hero, { x: v.x, y: v.y, prevX: v.x, prevY: v.y });
      s.update(TICK_MS * 2);
      expect(s.inSafeZone && s.autoCastPaused).toBe(true);
      expect(casts(s)).toBe(0);
      expect(auto(s)).toEqual({ q: true, e: true });
    }
  });

  it('예전 세이브에는 항목이 없어도 켜진 것으로 읽고, 이상한 값은 버린다', () => {
    expect(autoCastOn(cleanAbyss({}), 'q')).toBe(true);
    expect(cleanAbyss({}).autoCast).toBeUndefined();
    expect(autoCastOn(cleanAbyss({ autoCast: 'x' }), 'e')).toBe(true);
    expect(applyAbyssHubCommand(defaultAbyss(), toggleAutoCast('dash')).ok).toBe(false);
  });
});

describe('7E-1 환생 누적 패시브', () => {
  const at = (rebirthCount) => ({ ...defaultAbyss(), rebirthCount });

  it('1~10회 +6%씩, 11회부터 +2%씩, 상한 +100%. 경험치는 +5%씩 +50%까지', () => {
    const stat = Array.from({ length: 16 }, (_, n) => rebirthPassive(at(n)).stat);
    expect(stat).toEqual([0, 0.06, 0.12, 0.18, 0.24, 0.3, 0.36, 0.42, 0.48, 0.54, 0.6, 0.62, 0.64, 0.66, 0.68, 0.7]);
    expect([1, 3, 10, 15].map((n) => rebirthPassive(at(n)).exp)).toEqual([0.05, 0.15, 0.5, 0.5]);
    expect([30, 31, 500].map((n) => rebirthPassive(at(n)).stat)).toEqual([1, 1, 1]);
  });

  it('공격력·채굴력·최대 체력과 경험치 획득에 실제로 붙는다', () => {
    const base = heroStats(at(0));
    for (const n of [1, 10, 15]) {
      const s = heroStats(at(n));
      const { stat, exp } = rebirthPassive(at(n));
      for (const key of ['atk', 'mining', 'maxHp']) expect(Math.abs(s[key] / base[key] - (1 + stat)), `${n}회 ${key}`).toBeLessThan(0.02);
      expect(expGainMul(at(n)) / expGainMul(at(0))).toBeCloseTo(1 + exp);
    }
  });
});

describe('7E-1 6소켓·펫 프리셋', () => {
  const setup = () => {
    const p = autoProfile();
    p.pets.owned = {};
    return cleanAbyss(p);
  };

  it('지금 배치는 저절로 저장되고, 빈 번호는 지금 배치를 이어받는다', () => {
    const p = setup();
    const one = [...p.skillBoard.sockets];
    const two = hub(p, selectAbyssPreset(1)).profile;
    expect(presetIndexOf(two)).toBe(1);
    expect(two.skillBoard.sockets).toEqual(one);
    two.skillBoard.sockets = [one[3], null, null, null, null, null];
    const back = hub(two, selectAbyssPreset(0)).profile;
    expect(back.skillBoard.sockets).toEqual(one);
    const again = hub(cleanAbyss(JSON.parse(JSON.stringify(back))), selectAbyssPreset(1)).profile;
    expect(again.skillBoard.sockets).toEqual([one[3], null, null, null, null, null]);
    expect(presetsOf(again)[2]).toBeNull();
  });

  it('없어진 젬 칸만 비우고 나머지는 끼운다', () => {
    const p = setup();
    const one = [...p.skillBoard.sockets];
    const two = hub(p, selectAbyssPreset(1)).profile;
    two.gems = two.gems.filter((g) => g.uid !== one[1]);
    const r = hub(two, selectAbyssPreset(0));
    expect(r.missing).toBe(1);
    expect(r.profile.skillBoard.sockets).toEqual([one[0], null, one[2], one[3], one[4], one[5]]);
  });

  it('다른 프리셋에 적힌 젬은 일괄 합성이 재료로 쓰지 않는다', () => {
    const p = setup();
    const kept = [...p.skillBoard.sockets];
    const two = hub(p, selectAbyssPreset(1)).profile;
    two.skillBoard.sockets = Array(6).fill(null);
    for (let i = 0; i < 4; i++) addGem(two, 'autoTrigger');
    const merged = applyAbyssHubCommand(two, bulkMergeGems());
    const uids = new Set((merged.ok ? merged.profile : two).gems.map((g) => g.uid));
    for (const uid of kept.filter((v) => v !== null)) expect(uids.has(uid)).toBe(true);
  });

  it('탐사 중에도 바꾸면 스킬이 바로 다시 만들어지고, 없는 번호는 거절한다', () => {
    const p = setup();
    const two = hub(p, selectAbyssPreset(1)).profile;
    two.skillBoard.sockets = [two.skillBoard.sockets[3], null, null, null, null, null];
    const s = new AbyssState({ profile: cleanAbyss(two), seed: 5 });
    expect(s.skills.q.gemId).toBe('weaponThrow');
    expect(s.applyCommand(selectPresetInRun(0)).ok).toBe(true);
    expect([s.skills.q.gemId, s.skills.e.gemId]).toEqual(['fireball', 'weaponThrow']);
    expect(s.applyCommand(selectPresetInRun(3)).ok).toBe(false);
  });
});

describe('7E-1 일시정지', () => {
  let listeners;
  beforeEach(() => {
    listeners = {};
    vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: (t, f) => { listeners[t] = f; }, removeEventListener: (t) => { delete listeners[t]; } });
  });
  afterEach(() => vi.unstubAllGlobals());

  /** 멈춘 장면은 Phaser가 update를 부르지 않는다 */
  const run = async (state) => {
    const { PauseControl } = await import('../../src/scenes/pauseControl.js');
    const scene = { paused: false, input: { keyboard: { resetKeys: vi.fn() } }, guide: { hide: vi.fn() } };
    scene.scene = { pause: () => { scene.paused = true; }, resume: () => { scene.paused = false; } };
    const hidden = vi.fn();
    const pauses = new PauseControl(scene, { buttons: [{ id: 'resume' }], canOpen: () => !state.isOver, onHidden: hidden });
    return { scene, pauses, hidden, frames: (n) => { for (let i = 0; i < n; i++) if (!scene.paused) state.update(TICK_MS); } };
  };

  it('멈춘 동안 시간·유닛·딜 측정 타이머가 서고, 이어서 하면 그대로 흐른다', async () => {
    for (const options of [{ stageNumber: 1 }, { raid: 'golem' }, expeditionSetup('2026-12-28')]) {
      const s = new GameState({ seed: 3, ...options });
      const r = await run(s);
      while (s.relicOffer) s.applyCommand(chooseRelic(s.relicOffer[0].id)); // 딜 측정은 유물부터 고른다
      r.frames(10);
      const before = [s.elapsedMs, JSON.stringify(s.units.map((u) => [u.x, u.y])), s.shards];
      r.pauses.open();
      r.frames(100);
      expect([s.elapsedMs, JSON.stringify(s.units.map((u) => [u.x, u.y])), s.shards]).toEqual(before);
      r.pauses.menu.close();
      r.frames(10);
      expect(s.elapsedMs).toBe(before[0] + TICK_MS * 10);
      expect(r.scene.input.keyboard.resetKeys).toHaveBeenCalledOnce();
    }
  });

  it('화면이 가려지면 임시 저장 뒤 스스로 멈추고, 돌아와도 기다린다', async () => {
    const s = new AbyssState({ profile: defaultAbyss(), seed: 3 });
    const r = await run(s);
    document.visibilityState = 'hidden';
    listeners.visibilitychange();
    document.visibilityState = 'visible';
    listeners.visibilitychange();
    expect(r.hidden).toHaveBeenCalledOnce();
    expect(r.scene.paused).toBe(true);
    expect(s.outcome).toBeNull();
    r.pauses.destroy();
    expect(listeners.visibilitychange).toBeUndefined();
  });

  it('흔들림·진동 설정은 없으면 켬이다', () => {
    expect([screenShakeOf(undefined), hapticsOf({}), screenShakeOf({ screenShake: false }), hapticsOf({ haptics: false })]).toEqual([true, true, false, false]);
  });
});

describe('7E-1 딜 기여도', () => {
  const sum = (rows) => rows.reduce((n, r) => n + r.pct, 0);

  it('반올림해도 합이 100%이고, 가장 많이 때린 항목이 MVP다', () => {
    const t = new DamageTally(['a', 'b', 'c']);
    for (const key of ['a', 'b', 'c']) t.add(key, 1);
    expect(sum(t.result().rows)).toBe(100);
    t.add('b', 5);
    expect(t.result().mvp).toBe('b');
    expect(new DamageTally(['a']).result()).toEqual({ rows: [{ key: 'a', amount: 0, pct: 0 }], mvp: null });
    expect(Object.values(sharePercents({ a: 0.335, b: 0.335, c: 0.33 })).reduce((a, b) => a + b)).toBe(100);
  });

  it('원정은 네 병종, 심연 영웅은 때렸을 때만 한 줄 더', () => {
    const s = new GameState({ stageNumber: 1, seed: 2, startUnits: Object.keys(WEAPONS).map((weapon) => ({ weapon, count: 2 })) });
    for (let i = 0; i < 1200 && !s.isOver; i++) s.update(TICK_MS);
    const { rows, mvp } = s.tally.result();
    expect(rows.map((r) => r.key).sort()).toEqual(Object.keys(WEAPONS).sort());
    expect(sum(rows)).toBe(100);
    expect(mvp).toBe(rows[0].key);
    s.tally.add(HERO_KEY, 1e9);
    expect(s.tally.result().rows[0].key).toBe(HERO_KEY);
    expect(s.tally.result().mvp).toBe(mvp); // MVP는 병종 가운데에서
  });

  it('심연은 평타·Q·E·펫 네 항목', () => {
    const s = new AbyssState({ profile: autoProfile(), seed: 5 });
    outside(s);
    for (let i = 0; i < 200; i++) s.update(TICK_MS);
    const { rows } = s.summary().share;
    expect(rows.map((r) => r.key).sort()).toEqual(['basic', 'e', 'pet', 'q']);
    expect([0, 100]).toContain(sum(rows));
  });
});

describe('7E-1 맥락형 안내', () => {
  const none = { done: [], replay: false };
  const stage1 = { stage: 1, units: 0, canMerge: false, relicOffer: false };

  it('원정: 소환 → 집결 → 합체, 유물은 창이 뜬 순간', () => {
    let t = none;
    expect(expeditionStep(t, stage1)).toBe('summon');
    expect(expeditionStep(t, { ...stage1, relicOffer: true })).toBe('relic');
    t = completeSteps(t, ['summon']);
    expect(expeditionStep(t, { ...stage1, units: 2 })).toBeNull();
    expect(expeditionStep(t, { ...stage1, units: 3 })).toBe('aim');
    t = completeSteps(t, ['aim']);
    expect(expeditionStep(t, { ...stage1, units: 5 })).toBeNull();
    expect(expeditionStep(t, { ...stage1, units: 5, canMerge: true })).toBe('merge');
    t = completeSteps(t, ['merge', 'relic']);
    expect(expeditionStep(t, { ...stage1, units: 9, canMerge: true, relicOffer: true })).toBeNull();
    expect(completeSteps(t, ['merge'])).toBe(t);
  });

  it('실제 판에서 소환·합체 명령이 단계의 조건을 채운다', () => {
    const s = new GameState({ stageNumber: 1, seed: 2, startUnits: [{ weapon: 'sword', count: 2 }], startShards: 5000 });
    expect(s.canMerge()).toBe(false);
    for (let i = 0; i < 40 && !s.canMerge(); i++) expect(s.applyCommand(summon(1))).toBeTruthy();
    expect(expeditionStep({ done: ['summon', 'aim'] }, { stage: 1, units: s.units.length, canMerge: s.canMerge(), relicOffer: false })).toBe('merge');
    expect(s.applyCommand(mergeUnits())).toBeTruthy();
  });

  it('로비와 심연 단계', () => {
    expect(lobbyStep(none, { tab: 'sortie', hasGear: true, onBoard: false, foundGem: false })).toBe('gear');
    expect(lobbyStep(none, { tab: 'sortie', hasGear: false, onBoard: false, foundGem: true })).toBeNull();
    expect(lobbyStep(none, { tab: 'abyss', hasGear: true, onBoard: true, foundGem: true })).toBe('board');
    expect(lobbyStep(none, { tab: 'abyss', hasGear: true, onBoard: true, foundGem: false })).toBeNull();
    expect(abyssStep(none, { inCamp: true })).toBe('dig');
    expect(abyssStep(none, { inCamp: false })).toBeNull();
  });

  it('건너뛰기는 그 구간만 끝낸다', () => {
    const t = skipGroup(none, 'aim');
    expect(t.done.sort()).toEqual(TUTORIAL.expedition.map((s) => s.id).sort());
    expect(abyssStep(t, { inCamp: true })).toBe('dig');
  });

  it('이미 해 본 세이브는 그 구간을 건너뛰고, 다시 보기는 처음부터', () => {
    expect(readTutorial(undefined, { best: 2, depth: 9 }).done).toEqual([]);
    expect(readTutorial(undefined, { best: 3, depth: 0 }).done.sort()).toEqual(['aim', 'gear', 'merge', 'relic', 'summon']);
    expect(readTutorial(undefined, { best: 1, depth: 10 }).done.sort()).toEqual(['board', 'dig']);
    const again = readTutorial(JSON.parse(JSON.stringify(resetTutorial())), { best: 30, depth: 300 });
    expect(expeditionStep(again, { ...stage1, stage: 17 })).toBe('summon');
    expect(expeditionStep(none, { ...stage1, stage: 17 })).toBeNull();
  });

  it('모든 안내는 한 줄이다', () => {
    for (const { id } of Object.values(TUTORIAL).flat()) {
      expect(tutorialText(id)).not.toContain('\n');
      expect(tutorialText(id).length).toBeLessThanOrEqual(34);
    }
  });
});
