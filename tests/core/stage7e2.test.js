// 7E-2 일일 미션, 업적, 도감·석판 영구 보너스, 병종 × 등급 인원 집계
import { describe, expect, it } from 'vitest';
import { bareProfile, cleanAbyss, defaultAbyss, heroStats, withCodexBonus } from '../../src/core/abyss/abyssProfile.js';
import { GEAR_ENTRIES, codexBonus, codexMods, codexProgress, hasGear, withEssenceBonus } from '../../src/core/codexProgress.js';
import { mergeUnits, summon } from '../../src/core/commands.js';
import { cleanDpsChallenge, expeditionSetup } from '../../src/core/dpsChallenge.js';
import { applyRuneUse, defaultForge } from '../../src/core/forgeLogic.js';
import { GameState } from '../../src/core/GameState.js';
import { achievementState, achievementStats, claimMissions, cleanMissions, dailyState, readyMissions, recordBlocks, recordDaily, rollDay } from '../../src/core/missionTracker.js';
import { SaveStorage, SAVE_VERSION } from '../../src/core/saveStorage.js';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { SKILL_RUNEWORDS } from '../../src/data/abyssSkills.js';
import { LORE_IDS } from '../../src/data/abyssStory.js';
import { VILLAGE_IDS } from '../../src/data/abyssVillages.js';
import { CODEX_STEPS } from '../../src/data/codexBonus.js';
import { DPS_GRADES } from '../../src/data/dpsChallenge.js';
import { MATERIALS } from '../../src/data/materials.js';
import { ACHIEVEMENTS, DAILY_ALL, DAILY_MISSIONS } from '../../src/data/missions.js';
import { FORGE_RUNEWORDS } from '../../src/data/runes.js';
import { WEAPONS } from '../../src/data/weapons.js';

const DAY = '2026-12-31';
const NEXT = '2027-01-01';
const fresh = () => ({ missions: null, progress: { best: 1, current: 1 }, abyss: cleanAbyss(defaultAbyss()), forge: defaultForge(), dps: cleanDpsChallenge(null), mastery: { counts: {} }, materials: {} });
const doAll = (saved = null, day = DAY) => DAILY_MISSIONS.reduce((m, x) => recordDaily(m, day, x.kind, x.goal), saved);
const memory = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
};
/** 도감을 앞에서부터 n개 채운다 */
const fillGear = (forge, n) => GEAR_ENTRIES.slice(0, n).forEach((r) => { forge.codex[r.id] = true; });

describe('7E-2 일일 미션', () => {
  it('네 가지 일이 각자 진행되고, 심연 깊이는 여러 판이 더해진다', () => {
    let m = recordDaily(null, DAY, 'abyss', 30);
    expect(dailyState(m, DAY).list.find((x) => x.mission.id === 'abyss')).toMatchObject({ have: 30, done: false });
    m = recordDaily(m, DAY, 'abyss', 25);
    expect(dailyState(m, DAY).list.find((x) => x.mission.id === 'abyss')).toMatchObject({ have: 50, done: true });
    m = recordDaily(m, DAY, 'expedition');
    expect(dailyState(m, DAY).all).toMatchObject({ have: 2, done: false });
    expect(recordDaily(m, DAY, '모름')).toEqual(m);
    expect(dailyState(doAll(), DAY).all).toMatchObject({ have: 4, done: true, claimed: false });
  });

  it('올클리어 보상까지 한 번만 받는다', () => {
    const model = { ...fresh(), missions: doAll() };
    const r = claimMissions(model, DAY);
    expect(r).toMatchObject({ ok: true, count: 5 });
    expect(r.dps.trialShards).toBe(10 + DAILY_ALL.reward.trialShards);
    expect(r.abyss.essence).toBe([...DAILY_MISSIONS, DAILY_ALL].reduce((n, x) => n + (x.reward.essence ?? 0), 0));
    expect(model.abyss.essence).toBe(0); // 원본은 그대로
    const again = { ...model, missions: r.missions, dps: r.dps, abyss: r.abyss };
    expect(claimMissions(again, DAY).ok).toBe(false);
    expect(claimMissions(again, DAY, { kind: 'daily', id: 'all' }).ok).toBe(false);
    // 받은 뒤 같은 일을 더 해도 다시 열리지 않는다
    expect(readyMissions({ ...again, missions: doAll(r.missions) }, DAY).daily).toEqual([]);
  });

  it('넷을 다 채우기 전에는 올클리어를 받지 못하고, 하나씩 받을 수도 있다', () => {
    const missions = recordDaily(null, DAY, 'dps');
    const model = { ...fresh(), missions };
    expect(claimMissions(model, DAY, { kind: 'daily', id: 'all' }).ok).toBe(false);
    const r = claimMissions(model, DAY, { kind: 'daily', id: 'dps' });
    expect(r.got).toMatchObject({ trialShards: 10, essence: 0 });
    expect(r.missions.claimed).toEqual(['dps']);
  });

  it('날짜가 바뀌면 일일 칸만 비고, 시계를 되돌려도 다시 받지 못한다', () => {
    const r = claimMissions({ ...fresh(), progress: { best: 6 }, missions: doAll() }, DAY);
    expect(r.missions.achievements).toContain('stage5');
    const next = rollDay(r.missions, NEXT);
    expect(next).toMatchObject({ day: NEXT, progress: {}, claimed: [], achievements: ['stage5'] });
    expect(readyMissions({ ...fresh(), missions: r.missions }, NEXT).daily).toEqual([]);
    const tomorrow = claimMissions({ ...fresh(), missions: doAll(next, NEXT) }, NEXT);
    expect(tomorrow.count).toBe(5);
    expect(rollDay(tomorrow.missions, DAY).claimed).toHaveLength(5);
  });

  it('깨진 저장은 고치고, 세이브 버전은 그대로다', () => {
    expect(cleanMissions({ day: 'x', progress: { abyss: -3 }, claimed: 'no', achievements: ['stage5', '모름'], blocks: NaN })).toEqual({ day: null, progress: {}, claimed: [], achievements: ['stage5'], blocks: null });
    expect(cleanMissions({ day: DAY, progress: { abyss: 9e9, 모름: 1 }, claimed: ['dps', '모름'] })).toMatchObject({ progress: { abyss: 50 }, claimed: ['dps'] });
    expect(SAVE_VERSION).toBe(7);
    const a = new SaveStorage(memory());
    a.set('missions', doAll());
    const b = new SaveStorage(memory());
    expect(b.importText(a.exportText()).ok).toBe(true);
    expect(dailyState(b.get('missions'), DAY).all.done).toBe(true);
  });

  it('보상 재료는 모두 있는 재료다', () => {
    for (const m of [...DAILY_MISSIONS, DAILY_ALL, ...ACHIEVEMENTS]) for (const id of Object.keys(m.reward.materials ?? {})) expect(MATERIALS[id], `${m.id} ${id}`).toBeTruthy();
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
  });
});

describe('7E-2 업적', () => {
  it('예전 세이브의 누적 기록으로 이미 이룬 업적을 바로 받을 수 있다', () => {
    const model = fresh();
    model.progress.best = 21; // 20스테이지까지 깼다
    model.abyss.classProgress.maxDepth = 160;
    model.abyss.classProgress.blocks = 1000;
    model.abyss.classProgress.rebirths = 1;
    model.mastery.counts.pickaxe = 4200;
    model.dps = cleanDpsChallenge({ records: { abyss: { totalDamage: DPS_GRADES[4].min.abyss, date: DAY } } });
    model.abyss.runewords[Object.keys(SKILL_RUNEWORDS)[0]] = true;
    model.forge.codex.mythicSword = true;
    expect(readyMissions(model, DAY).achievement.sort()).toEqual(['blocks5k', 'depth150', 'depth50', 'dpsA', 'dpsS', 'mythic', 'rebirth', 'runeword', 'stage10', 'stage20', 'stage5'].sort());
    const r = claimMissions(model, DAY);
    const won = ACHIEVEMENTS.filter((a) => r.missions.achievements.includes(a.id));
    expect(won).toHaveLength(11);
    expect(r.abyss.essence).toBe(won.reduce((n, a) => n + (a.reward.essence ?? 0), 0));
    expect(r.dps.trialShards).toBe(won.reduce((n, a) => n + (a.reward.trialShards ?? 0), 0));
    expect(r.abyss.rebirthEssence).toBe(20);
    expect(r.materials.mythicCore).toBe(won.reduce((n, a) => n + (a.reward.materials?.mythicCore ?? 0), 0));
    expect(claimMissions({ ...model, missions: r.missions }, DAY).ok).toBe(false);
  });

  it('새 세이브는 이룬 것이 없고, 스테이지는 깬 수로 센다', () => {
    expect(readyMissions(fresh(), DAY).achievement).toEqual([]);
    expect(achievementStats({ ...fresh(), progress: { best: 5 } }).stage).toBe(4);
  });

  it('블록 누적은 곡괭이 기록에서 이어 세고, 숙련도를 초기화해도 줄지 않는다', () => {
    const m = recordBlocks(null, 300, 4000);
    expect(m.blocks).toBe(4300);
    expect(recordBlocks(m, 200, 0).blocks).toBe(4500);
    expect(achievementStats({ ...fresh(), missions: m }).blocks).toBe(4300);
  });

  it('받은 업적은 기록이 줄어도 받은 것으로 남는다', () => {
    const state = achievementState({ ...fresh(), missions: { achievements: ['rebirth'] } }).find((x) => x.mission.id === 'rebirth');
    expect(state).toMatchObject({ claimed: true, done: true });
  });
});

describe('7E-2 도감·석판 보너스', () => {
  it('달성률 구간마다 더해지고 다음 구간까지 남은 수를 알려 준다', () => {
    const model = fresh();
    const { total, found } = codexProgress(model);
    const none = codexBonus(model);
    expect(none).toMatchObject({ damage: 0, hp: 0, archivist: false, steps: [] });
    expect(none.next.left).toBe(Math.ceil(total * 0.1) - found);
    fillGear(model.forge, none.next.left - 1);
    expect(codexBonus(model)).toMatchObject({ damage: 0, next: { left: 1 } });
    fillGear(model.forge, none.next.left);
    expect(codexBonus(model)).toMatchObject({ damage: 0.02, hp: 0, next: { step: { pct: 25 } } });
  });

  it('모두 모으면 100%이고 보너스가 다 붙는다', () => {
    const model = fresh();
    model.progress.best = 40;
    fillGear(model.forge, GEAR_ENTRIES.length);
    for (const id of Object.keys(FORGE_RUNEWORDS)) model.forge.runewords[id] = true;
    for (const id of Object.keys(SKILL_RUNEWORDS)) model.abyss.runewords[id] = true;
    Object.assign(model.abyss, { bestDepth: 400, storyLogs: [...LORE_IDS], discoveredVillages: [...VILLAGE_IDS] });
    model.abyss.classProgress.actsCleared = 9;
    expect(codexBonus(model).progress.pct).toBeLessThan(100); // 7F 히든 보스가 남았다
    model.abyss.pets.captured = { voidDevourer: { count: 1, level: 1 }, crystalMirror: { count: 1, level: 1 }, abyssalSmith: { count: 1, level: 1 } };
    const b = codexBonus(model);
    expect(b.progress.pct).toBe(100);
    expect(b).toMatchObject({ archivist: true, essence: 0.1, next: null });
    expect(b.steps).toEqual(CODEX_STEPS);
    expect(b.damage).toBeCloseTo(0.05);
    expect(b.exp).toBeCloseTo(0.08);
  });

  it('원정 소인과 심연 영웅의 실제 스탯에 반영된다', () => {
    const bonus = { damage: 0.05, hp: 0.05, mining: 0.05, exp: 0.08, essence: 0.1 };
    const stats = (bonusMods) => new GameState({ seed: 1, bonusMods }).units[0].stats;
    const [a, b] = [stats(null), stats(codexMods(bonus))];
    expect(b.maxHp / a.maxHp).toBeCloseTo(1.05);
    expect(b.monsterDamage / a.monsterDamage).toBeCloseTo(1.05);
    expect(b.blockDamage / a.blockDamage).toBeCloseTo(1.05 * 1.05);
    expect(codexMods(codexBonus(fresh()))).toBeNull();

    const hero = cleanAbyss(defaultAbyss());
    const [h, k] = [heroStats(hero), heroStats(withCodexBonus(hero, bonus))];
    expect(k.atk / h.atk).toBeCloseTo(1.05);
    expect(k.mining / h.mining).toBeCloseTo(1.05 * 1.05);
    expect(k.maxHp).toBe(Math.round(h.maxHp * 1.05));
    expect(k.expGainMul / h.expGainMul).toBeCloseTo(1.08);
    expect(k.essenceGainMul / h.essenceGainMul).toBeCloseTo(1.1);
    const run = new AbyssState({ profile: withCodexBonus(hero, bonus), seed: 3 });
    expect(run.stats.essenceGainMul).toBeCloseTo(1.1);
  });

  it('계산용 보너스는 세이브에 남지 않는다', () => {
    const p = withCodexBonus(cleanAbyss(defaultAbyss()), { damage: 1 });
    expect(bareProfile(p)).not.toHaveProperty('codexBonus');
    expect(cleanAbyss(p)).not.toHaveProperty('codexBonus');
  });

  it('심연의 기록자는 미션 정수에도 붙고, 룬 경험치에는 도감 보너스가 붙는다', () => {
    expect(withEssenceBonus(100, { essence: 0.1 })).toBe(110);
    const model = { ...fresh(), missions: recordDaily(null, DAY, 'expedition') };
    expect(claimMissions(model, DAY, null, { essence: 0.1 }).got.essence).toBe(33);
    const forge = defaultForge();
    forge.items.push({ id: 1, recipe: 'x', sockets: [{ id: 'runeIron', tier: 1, level: 1, exp: 0 }] });
    forge.equipped = { sword: { weapon: 1 } };
    expect(applyRuneUse(forge, { sword: 1 }, 1.05).forge.items[0].sockets[0].exp).toBeCloseTo(1.05);
  });

  it('심연 신화는 분해해도 도감에 남는다', () => {
    const p = cleanAbyss(defaultAbyss());
    p.mythicSeen = ['crimsonStaff', '모름'];
    const abyss = cleanAbyss(p);
    expect(abyss.mythicSeen).toEqual(['crimsonStaff']);
    expect(hasGear({ forge: defaultForge(), abyss }, 'crimsonStaff')).toBe(true);
  });
});

describe('7E-2 병종 × 등급 인원', () => {
  const table = (s) => Object.fromEntries(Object.entries(s.rarityCounts()).map(([id, rows]) => [id, rows.map((r) => r.count)]));
  const game = (startUnits, extra = {}) => new GameState({ seed: 7, startUnits, startShards: 1e6, ...extra });

  it('소환하면 바로 늘고, 3명부터 합체 가능으로 표시한다', () => {
    const s = game([{ weapon: 'pickaxe', count: 2, rarity: 1 }, { weapon: 'mage', count: 4, rarity: 2 }, { weapon: 'hammer', count: 3, rarity: 4 }]);
    expect(table(s)).toEqual({ pickaxe: [2, 0, 0, 0], sword: [0, 0, 0, 0], mage: [0, 4, 0, 0], hammer: [0, 0, 0, 3] });
    expect(s.rarityCounts().pickaxe[0].canMerge).toBe(false);
    expect(s.rarityCounts().mage[1]).toEqual({ rarity: 2, count: 4, merges: 1, canMerge: true });
    expect(s.rarityCounts().hammer[3].canMerge).toBe(false); // 가장 높은 등급
    const sum = () => Object.values(table(s)).flat().reduce((a, b) => a + b, 0);
    s.applyCommand(summon(5));
    expect(sum()).toBe(14);
    expect(sum()).toBe(s.aliveUnits);
  });

  it('3합체 직후 아래 등급이 셋 줄고 위 등급이 하나 는다', () => {
    const s = game([{ weapon: 'sword', count: 4, rarity: 1 }]);
    expect(s.applyCommand(mergeUnits('sword'))).toBe(true);
    expect(table(s).sword).toEqual([1, 1, 0, 0]);
    expect(s.rarityCounts().sword.some((r) => r.canMerge)).toBe(false);
    expect(s.mergeCounts().sword).toBe(0);
  });

  it('죽은 소인과 심연 영웅은 세지 않는다', () => {
    const s = game([{ weapon: 'sword', count: 3, rarity: 1 }]);
    s.units[0].hp = 0;
    expect(table(s).sword[0]).toBe(2);
    expect(s.rarityCounts().sword[0].canMerge).toBe(false);
    s.units[1].isAbyssHero = true;
    expect(table(s).sword[0]).toBe(1);
  });

  it('토벌전과 딜 측정에서도 같은 집계를 쓴다', () => {
    for (const s of [game(undefined, { raid: 'golem' }), new GameState({ seed: 1, ...expeditionSetup(DAY) })]) {
      const t = table(s);
      expect(Object.keys(t)).toEqual(Object.keys(WEAPONS));
      expect(Object.values(t).flat().reduce((a, b) => a + b, 0)).toBe(s.aliveUnits);
    }
  });
});
