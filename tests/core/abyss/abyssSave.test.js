import { describe, it, expect } from 'vitest';
import { SaveStorage, SAVE_VERSION } from '../../../src/core/saveStorage.js';
import { defaultAbyss, cleanAbyss } from '../../../src/core/abyss/abyssProfile.js';

const memory = (entries = {}) => {
  const map = new Map(Object.entries(entries));
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k), map };
};

const v4Data = {
  mastery: { pickaxe: 120, sword: 40 },
  settings: { muted: true, showDamageNumbers: false, gameSpeed: 2 },
  progress: { best: 14, current: 9 },
  materials: { rockShard: 7, runeExtractor: 2 },
  forge: { items: [{ id: 1, recipe: 'charmQuarry', level: 2 }], equipped: {}, codex: {}, nextItemId: 2 },
  raids: { cleared: { golemRaid: 3 } },
};

describe('세이브 v5: 심연 기록 추가', () => {
  it('v4 세이브를 읽으면 원정·대장간·설정은 그대로 두고 abyss 기본값을 더한다', () => {
    expect(SAVE_VERSION).toBe(5);
    const backend = memory({ 'tiny-breakers-save': JSON.stringify({ version: 4, data: v4Data }) });
    const save = new SaveStorage(backend);
    expect(save.get('mastery')).toEqual(v4Data.mastery);
    expect(save.get('settings')).toEqual(v4Data.settings);
    expect(save.get('progress')).toEqual(v4Data.progress);
    expect(save.get('materials')).toEqual(v4Data.materials);
    expect(save.get('forge').items).toHaveLength(1);
    expect(save.get('raids')).toEqual(v4Data.raids);
    expect(save.get('abyss')).toEqual(defaultAbyss());
    // 옮긴 결과가 바로 v5로 다시 저장된다
    expect(JSON.parse(backend.map.get('tiny-breakers-save')).version).toBe(5);
  });

  it('기본 abyss 모양: 레벨 1, 6스탯 0, 강타 채굴 젬 하나가 1번 소켓, 5B·5C 예약 칸', () => {
    const a = defaultAbyss();
    expect(a).toMatchObject({ level: 1, exp: 0, statPoints: 0, essence: 0, rebirthCount: 0, bestDepth: 0, bestAct: 0, checkpointAct: 1, currentClass: 'novice' });
    expect(a.stats).toEqual({ atk: 0, mining: 0, moveSpeed: 0, atkSpeed: 0, hp: 0, captureRate: 0 });
    expect(a.upgrades).toEqual({ petSlots: 0, visionLevel: 0, expGainLevel: 0, essenceGainLevel: 0, chestNpcRateLevel: 0, portalRateLevel: 0 });
    expect(a.skillBoard.sockets).toEqual([1, null, null, null, null, null]);
    expect(a.gems).toEqual([{ uid: 1, id: 'heavyStrike', level: 1 }]);
    expect(a.equipment).toEqual({ weapon: null, charm: null, enchant: null, inventory: [] });
    expect(a.pets).toEqual({ captured: {}, activeSlots: [null, null, null] });
    expect(a.expeditionSummonCharges).toBe(0);
  });

  it('v1~v3 세이브도 차례로 옮겨 abyss까지 생긴다', () => {
    const save = new SaveStorage(memory({ 'tiny-breakers-save': JSON.stringify({ version: 2, data: { progress: { best: 3, current: 2 } } }) }));
    expect(save.get('progress')).toEqual({ best: 3, current: 2 });
    expect(save.get('raids')).toEqual({ cleared: {} });
    expect(save.get('abyss').level).toBe(1);
  });

  it('슬롯과 .json 백업: v4 슬롯을 불러오고, v5 내보내기를 다른 기기에서 그대로 받는다', () => {
    const backend = memory({
      'tiny-breakers-slot-3': JSON.stringify({ game: 'tiny-breakers', version: 4, savedAt: 1, data: v4Data }),
    });
    const save = new SaveStorage(backend);
    expect(save.slotInfo(3)).toMatchObject({ slot: 3, best: 14, items: 1 });
    expect(save.loadSlot(3).ok).toBe(true);
    expect(save.get('abyss').currentClass).toBe('novice');
    const abyss = { ...defaultAbyss(), level: 12, essence: 345, stats: { ...defaultAbyss().stats, atk: 9 } };
    save.set('abyss', abyss);
    const other = new SaveStorage(memory());
    expect(other.importText(save.exportText()).ok).toBe(true);
    expect(other.get('abyss')).toEqual(abyss);
    expect(other.get('materials')).toEqual(v4Data.materials);
  });

  it('깨진 abyss 값은 거절하거나 읽을 수 있는 값만 남긴다', () => {
    const save = new SaveStorage(memory());
    const bad = JSON.stringify({ game: 'tiny-breakers', version: 5, data: { abyss: [1, 2] } });
    expect(save.importText(bad).ok).toBe(false);
    const messy = cleanAbyss({
      level: -3, exp: 'x', stats: { atk: 4.7, hp: -2 }, currentClass: 'wizard', unlockedClasses: ['knight', 'zzz'],
      gems: [{ uid: 5, id: 'fireball', level: 99 }, { uid: 6, id: 'nope' }, { uid: 5, id: 'echo' }],
      skillBoard: { sockets: [5, 5, 9, null] }, nextGemId: 2,
    });
    expect(messy.level).toBe(1);
    expect(messy.exp).toBe(0);
    expect(messy.stats.atk).toBe(4);
    expect(messy.stats.hp).toBe(0);
    expect(messy.currentClass).toBe('novice');
    expect(messy.unlockedClasses).toEqual(['novice', 'knight']);
    expect(messy.gems.map((g) => g.id)).toEqual(['fireball', 'echo']);
    expect(messy.gems[0].level).toBe(10);
    expect(messy.skillBoard.sockets).toEqual([5, null, null, null, null, null]); // 같은 젬 두 번·없는 젬은 비운다
    expect(messy.nextGemId).toBe(6);
  });
});
