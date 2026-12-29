// MVP 6H: 제작 폐지·드롭 전환, 룬/젬 등급·3합성·사용 레벨, 히든 룬워드 힌트·등급 스케일링, Lv.50 회차 특성, 윤회의 정수, 세이브 v6
import { describe, it, expect } from 'vitest';
import { SaveStorage, SAVE_VERSION } from '../../src/core/saveStorage.js';
import {
  defaultForge, applyForgeCommand, addGear, addRune, addForgeLoot, applyRuneUse, runeMods, itemMods, bulkTargets, mergeableRunes, buildEquipment,
} from '../../src/core/forgeLogic.js';
import { ForgeCommandType, socketRune, mergeRune, bulkDismantle, equipItem, summon } from '../../src/core/commands.js';
import { rollGear, rollRuneTier, stageBand } from '../../src/core/gearDrops.js';
import { addUseExp, mergeResult, pickMergeSet, runewordPower, scalePower, useExpNeed } from '../../src/core/growth.js';
import { GameState } from '../../src/core/GameState.js';
import { createRng } from '../../src/core/rng.js';
import {
  defaultAbyss, applyAbyssHubCommand, mergeGem, addGem, choosePerk, pendingPerks, rebirth, rebirthGain, buyUpgrade, socketGem, heroStats,
  openSockets, addExp, rerollAbyssItem, AbyssHubCommandType, cleanAbyss, migrateAbyssV5,
} from '../../src/core/abyss/abyssProfile.js';
import { rollAbyssEquipment, addEquipment } from '../../src/core/abyss/abyssEquipment.js';
import { buildSkills } from '../../src/core/abyss/abyssSkillEngine.js';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { castSkill, choosePerkInRun } from '../../src/core/abyss/abyssCommands.js';
import { MATERIALS } from '../../src/data/materials.js';
import { RUNES, FORGE_RUNEWORDS } from '../../src/data/runes.js';
import { WEAPON_RECIPES, CHARM_RECIPES } from '../../src/data/forge.js';
import { DROP_BANDS, GEAR_RARITIES } from '../../src/data/gearDrops.js';
import { SKILL_RUNEWORDS } from '../../src/data/abyssSkills.js';
import { ABYSS_CLASSES } from '../../src/data/abyssClasses.js';
import { ABYSS_PERKS, ABYSS_PERK_LEVELS, REBIRTH_LEVEL_CAP, ABYSS_UPGRADES, ABYSS_CRIT } from '../../src/data/abyssBalance.js';
import { ABYSS_BOSSES } from '../../src/data/abyssMonsters.js';
import { gridFrom } from './helpers.js';

const KEY = 'tiny-breakers-save';
const memory = (entries = {}) => {
  const map = new Map(Object.entries(entries));
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k), map };
};
const rngOf = (...v) => () => (v.length ? v.shift() : 0.5);
const forgeRun = (meta, command, rng = rngOf()) => {
  const r = applyForgeCommand(meta, command, rng);
  expect(r.ok, r.reason).toBe(true);
  return r;
};
const hub = (p, command) => {
  const r = applyAbyssHubCommand(p, command);
  expect(r.ok, r.reason).toBe(true);
  return r;
};

/** 6G까지의 세이브 모양 */
const v5Data = () => ({
  mastery: { pickaxe: 1200 },
  settings: { muted: true, pcAimMode: 'mouse' },
  progress: { best: 23, current: 21 },
  materials: { rockShard: 40, runeExtractor: 5, runeStone: 7, runeAbyss: 2 },
  forge: {
    items: [
      { id: 3, recipe: 'charmQuarry', level: 4, failBonus: 0, spent: { rockShard: 5 } },
      { id: 8, recipe: Object.keys(WEAPON_RECIPES)[0], level: 7, failBonus: 0.1, spent: {}, sockets: ['runeStone', null, 'runeFang'] },
    ],
    equipped: {}, codex: { charmQuarry: true }, nextItemId: 9,
  },
  raids: { cleared: { golem: 4 } },
  abyss: {
    level: 33, exp: 120, statPoints: 6, essence: 777, rebirthCount: 2, bestDepth: 130, bestAct: 2, checkpointAct: 3,
    stats: { atk: 40, mining: 20, moveSpeed: 5, atkSpeed: 5, hp: 20, captureRate: 0 },
    upgrades: { petSlots: 2, visionLevel: 3, expGainLevel: 4, essenceGainLevel: 1, chestNpcRateLevel: 0, portalRateLevel: 2 },
    currentClass: 'knight', unlockedClasses: ['novice', 'knight'], classProgress: { kills: 500, blocks: 3000, bossKills: 5, rebirths: 2 },
    skillBoard: { sockets: [1, 2, 3, 4, null, null] },
    gems: [{ uid: 1, id: 'fireball', level: 6 }, { uid: 2, id: 'multiProjectile', level: 3 }, { uid: 3, id: 'blastWave', level: 2 }, { uid: 4, id: 'heavyStrike', level: 1 }],
    nextGemId: 5,
    equipment: { weapon: null, charm: null, enchant: null, inventory: [] },
    pets: { captured: { oreSlime: { count: 7, level: 3 } }, activeSlots: ['oreSlime', null, null] },
    expeditionSummonCharges: 12,
  },
});

const expectMigrated = (save) => {
  const old = v5Data();
  for (const key of ['mastery', 'settings', 'progress', 'raids']) expect(save.get(key), key).toEqual(old[key]);
  expect(save.get('materials')).toEqual({ rockShard: 40, runeExtractor: 5 });
  const forge = save.get('forge');
  const bag = (id) => forge.runes.filter((r) => r.id === id);
  expect([bag('runeStone').length, bag('runeAbyss').length]).toEqual([7, 2]);
  expect(forge.runes.every((r) => r.tier === 1 && r.level === 1)).toBe(true);
  expect(forge.items.map((it) => [it.id, it.level])).toEqual([[3, 4], [8, 7]]);
  expect(forge.items[1].sockets.map((r) => r?.id ?? null)).toEqual(['runeStone', null, 'runeFang']);
  const uids = [...forge.runes, ...forge.items[1].sockets.filter(Boolean)].map((r) => r.uid);
  expect(new Set(uids).size).toBe(uids.length);
  const a = save.get('abyss');
  expect(a).toMatchObject({
    level: 33, exp: 120, essence: 777, rebirthCount: 2, bestDepth: 130, checkpointAct: 3, currentClass: 'knight', expeditionSummonCharges: 12,
    upgrades: { petSlots: 2, visionLevel: 3, expGainLevel: 4, essenceGainLevel: 1, portalRateLevel: 2 },
  });
  expect(a.rebirthEssence).toBe(6 + 40 + 20 + 5 + 5 + 20); // 찍은 스탯 + 남은 포인트를 100% 환급
  expect(a.stats).toBeUndefined();
  expect(a.gems.map((g) => [g.id, g.tier, g.level])).toEqual([['fireball', 1, 6], ['multiProjectile', 1, 3], ['blastWave', 1, 2], ['heavyStrike', 1, 1]]);
  expect(a.skillBoard.sockets).toEqual([1, 2, 3, 4, null, null]);
  expect(a.runewords).toEqual({ meteorBarrage: true }); // 이미 발동 중이던 룬워드는 발견한 것으로 친다
  expect(a.pets.activeSlots[0]).toBe('oreSlime');
};

describe('6H 세이브 v5 → v6', () => {
  it('자동 저장·3슬롯·.json 모두 잃는 것 없이 옮긴다', () => {
    expect(SAVE_VERSION).toBe(7);
    const auto = memory({ [KEY]: JSON.stringify({ version: 5, data: v5Data() }) });
    expectMigrated(new SaveStorage(auto));
    expect(JSON.parse(auto.map.get(KEY)).version).toBe(SAVE_VERSION);
    expectMigrated(new SaveStorage(auto)); // 다시 읽어도 한 번만 옮긴다
    for (const slot of [1, 2, 3]) {
      const save = new SaveStorage(memory({ [`tiny-breakers-slot-${slot}`]: JSON.stringify({ game: 'tiny-breakers', version: 5, savedAt: 1, data: v5Data() }) }));
      expect(save.loadSlot(slot).ok).toBe(true);
      expectMigrated(save);
    }
    const file = new SaveStorage(memory());
    expect(file.importText(JSON.stringify({ game: 'tiny-breakers', version: 5, data: v5Data() })).ok).toBe(true);
    expectMigrated(file);
    const again = new SaveStorage(memory());
    expect(again.importText(file.exportText()).ok).toBe(true);
    expectMigrated(again);
  });

  it('룬이 아주 많으면 미리 합성해 옮기되 가치(1등급 환산)는 그대로다', () => {
    const data = { ...v5Data(), materials: { runeWind: 5000 } };
    const save = new SaveStorage(memory({ [KEY]: JSON.stringify({ version: 5, data }) }));
    const runes = save.get('forge').runes;
    expect(runes.reduce((sum, r) => sum + 3 ** (r.tier - 1), 0)).toBe(5000);
    expect(runes.length).toBeLessThan(1500);
  });

  it('v1~v4 세이브도 끝까지 옮겨지고, 이미 하던 사람의 소켓·펫 칸은 다시 잠기지 않는다', () => {
    for (const version of [1, 2, 3, 4]) {
      const save = new SaveStorage(memory({ [KEY]: JSON.stringify({ version, data: { progress: { best: 4, current: 3 }, materials: { runeFang: 1 } } }) }));
      expect(save.get('progress')).toEqual({ best: 4, current: 3 });
      expect(save.get('forge').runes).toHaveLength(1);
    }
    expect(openSockets(migrateAbyssV5({ level: 2 }))).toBe(6);
    expect(openSockets(migrateAbyssV5(defaultAbyss()))).toBe(3); // 한 번도 안 한 기록은 처음부터
  });
});

describe('6H 제작 폐지와 드롭 전환', () => {
  it('제작 명령이 없고, 장비 74종이 모두 드롭으로 나온다', () => {
    expect(Object.keys(ForgeCommandType)).not.toContain('CRAFT');
    expect(applyForgeCommand({ forge: defaultForge(), materials: {} }, { type: 'CRAFT', recipeId: 'charmFrost' }, rngOf()).ok).toBe(false);
    const rng = createRng(5);
    const seen = new Set();
    for (let i = 0; i < 20000; i++) seen.add(rollGear(rng, { band: 2, bossByproduct: i % 2 ? 'golemCore' : 'guardianHeart', bossShare: 0.5 }).recipe);
    expect(seen.size).toBe(Object.keys(WEAPON_RECIPES).length + Object.keys(CHARM_RECIPES).length);
  });

  it('깊은 구간일수록 희귀도·소켓·룬 등급이 오른다', () => {
    const avg = (band) => {
      const rng = createRng(9);
      let [rarity, sockets, tier] = [0, 0, 0];
      for (let i = 0; i < 4000; i++) {
        const g = rollGear(rng, { band, charmShare: 0 });
        expect(g.sockets).toBeGreaterThanOrEqual(1);
        expect(g.sockets).toBeLessThanOrEqual(3);
        rarity += g.rarity;
        sockets += g.sockets;
        tier += rollRuneTier(rng, band);
      }
      return [rarity, sockets, tier];
    };
    const rows = DROP_BANDS.map((_, i) => avg(i));
    for (let i = 1; i < rows.length; i++) rows[i].forEach((v, k) => expect(v).toBeGreaterThan(rows[i - 1][k]));
    expect([1, 6, 11, 21, 31].map(stageBand)).toEqual([0, 1, 2, 3, 4]);
    for (const band of DROP_BANDS) for (const key of ['gear', 'rune']) expect(band[key].reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    for (const r of Object.values(GEAR_RARITIES)) expect(r.sockets.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });

  it('토벌전은 보스 장비 1개를 확정으로 주고, 전리품을 넣으면 획득 도감에 남는다', () => {
    const state = new GameState({ raid: 'golem', seed: 4 });
    state._damageMonster(state.bosses[0], 1e9, state.units[0]);
    expect(state.result).toBe('clear');
    expect(state.gearLoot.length).toBeGreaterThanOrEqual(1);
    const { forge, discovered } = addForgeLoot(defaultForge(), { gear: state.gearLoot, runes: state.runeLoot });
    expect(forge.items).toHaveLength(state.gearLoot.length);
    for (const id of [...state.gearLoot.map((g) => g.recipe), ...state.runeLoot.map((r) => r.id)]) {
      expect(forge.codex[id]).toBe(true);
      expect(discovered).toContain(id);
    }
  });

  it('일괄 분해는 고른 희귀도 이하만, 장착·강화·룬 장착 장비는 남긴다', () => {
    const forge = defaultForge();
    const recipe = Object.values(WEAPON_RECIPES).find((r) => r.frame === 'pickaxe').id;
    const make = (rarity) => addGear(forge, { recipe, rarity, sockets: 2 }).item;
    const [plain, worn, leveled, runed, epic] = [make(1), make(1), make(1), make(1), make(3)];
    leveled.level = 2;
    runed.sockets[0] = { uid: 90, id: 'runeStone', tier: 1, level: 1, exp: 0 };
    let r = forgeRun({ forge, materials: {} }, equipItem('pickaxe', worn.id));
    expect(bulkTargets(r.forge, 2).map((it) => it.id)).toEqual([plain.id]);
    r = forgeRun(r, bulkDismantle(2));
    expect(r.forge.items.map((it) => it.id)).toEqual([worn.id, leveled.id, runed.id, epic.id]);
    expect(Object.values(r.materials).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    expect(applyForgeCommand(r, bulkDismantle(2), rngOf()).ok).toBe(false);
  });
});

describe('6H 룬·젬 공통 성장', () => {
  it('룬 12종은 재료에서 빠졌고 효과 이름이 모두 해석된다', () => {
    expect(Object.keys(RUNES)).toHaveLength(12);
    expect(Object.keys(MATERIALS).filter((id) => RUNES[id])).toEqual([]);
  });

  it('같은 종류·같은 등급 3개 → 다음 등급 1개, 가장 높은 레벨과 경험치를 물려받는다', () => {
    const forge = defaultForge();
    addRune(forge, 'runeStone', 1, 2, 5);
    addRune(forge, 'runeStone', 1, 6, 33);
    addRune(forge, 'runeStone', 1, 6, 10);
    addRune(forge, 'runeStone', 2);
    expect(mergeableRunes(forge)).toEqual([{ id: 'runeStone', tier: 1, count: 3 }]);
    const r = forgeRun({ forge, materials: {} }, mergeRune('runeStone', 1));
    expect(r.event.rune).toMatchObject({ id: 'runeStone', tier: 2, level: 6, exp: 33 });
    expect(r.forge.runes).toHaveLength(2);
    expect(applyForgeCommand(r, mergeRune('runeStone', 2), rngOf()).ok).toBe(false);
  });

  it('심연 젬도 같은 규칙이고 소켓에 낀 젬은 재료로 쓰지 않는다', () => {
    const p = defaultAbyss(); // 1번 소켓에 강타 채굴
    addGem(p, 'heavyStrike', 1, 4, 20);
    addGem(p, 'heavyStrike');
    expect(applyAbyssHubCommand(p, mergeGem('heavyStrike', 1)).ok).toBe(false);
    addGem(p, 'heavyStrike');
    const r = hub(p, mergeGem('heavyStrike', 1));
    expect(r.gem).toMatchObject({ tier: 2, level: 4, exp: 20 });
    expect(r.profile.skillBoard.sockets[0]).toBe(1);
    expect(r.profile.gems).toHaveLength(2);
  });

  it('최고 등급은 합성할 수 없고, 등급이 섞이면 거절한다', () => {
    const g = (uid, tier) => ({ uid, id: 'echo', tier, level: 1, exp: 0 });
    expect(mergeResult([g(1, 5), g(2, 5), g(3, 5)]).ok).toBe(false);
    expect(mergeResult([g(1, 1), g(2, 1), g(3, 2)]).ok).toBe(false);
    expect(pickMergeSet([g(1, 1), g(2, 1), g(3, 2)], 'echo', 1)).toHaveLength(2);
  });

  it('사용 경험치가 차면 저절로 레벨업하고 Lv.10에서 멈춘다', () => {
    const rune = { level: 1, exp: 0 };
    expect(addUseExp(rune, useExpNeed(1, 40) + 3, 40)).toBe(1);
    expect(rune).toEqual({ level: 2, exp: 3 });
    addUseExp(rune, 1e9, 40);
    expect(rune).toEqual({ level: 10, exp: 0 });
  });

  it('원정에서 블록·처치로 쌓인 경험치가 장착 무기의 룬에 들어간다', () => {
    const forge = defaultForge();
    const recipe = Object.values(WEAPON_RECIPES).find((r) => r.frame === 'pickaxe').id;
    const { item } = addGear(forge, { recipe, rarity: 1, sockets: 2 });
    const { rune } = addRune(forge, 'runeStone');
    let r = forgeRun({ forge, materials: {} }, socketRune(item.id, 0, rune.uid));
    r = forgeRun(r, equipItem('pickaxe', item.id));
    const state = new GameState({ grid: gridFrom(['....', '.ss.', '.sc.', '....']), stageNumber: 1, seed: 1, startShards: 999, equipment: buildEquipment(r.forge) });
    for (let i = 0; i < 2400 && !state.isOver; i++) {
      if (i % 40 === 0) state.applyCommand(summon());
      state.tick();
    }
    expect(state.runeUse.pickaxe).toBeGreaterThan(0);
    const used = applyRuneUse(r.forge, { pickaxe: 500, sword: 9999 });
    expect(used.levelUps[0]).toMatchObject({ id: 'runeStone', from: 1 });
    expect(used.forge.items[0].sockets[0].level).toBeGreaterThan(1);
  });

  it('심연에서 시전하면 그 링크의 젬만, 처치하면 낀 젬 모두 경험치를 얻는다', () => {
    const p = cleanAbyss({ ...defaultAbyss(), bestLevel: 15 });
    const e = addGem(p, 'fireball');
    const s = new AbyssState({ profile: hub(p, socketGem(3, e)).profile, seed: 2 });
    s.monsters = [];
    s.applyCommand(castSkill('q'));
    s.tick();
    const exp = (uid) => s.profile.gems.find((g) => g.uid === uid).exp;
    expect(exp(1)).toBeGreaterThan(exp(e));
    const boss = s._addMonster(ABYSS_BOSSES.caveLord, 39, 46, { boss: true, act: 1, gateY: 50, radius: 0.9 });
    boss.hp = 1; // 6J 몰아치기 저항: 보스는 한 방에 쓰러지지 않는다
    s._hitMonster(boss, 99999, 39, 44);
    s.tick();
    expect(exp(e)).toBeGreaterThan(50);
  });

  it('메아리 위력은 100%를 넘지 않는다', () => {
    const gems = [{ uid: 1, id: 'heavyStrike', tier: 1, level: 1 }, { uid: 2, id: 'echo', tier: 5, level: 10 }];
    const { q } = buildSkills([1, 2, null, null, null, null], gems, ABYSS_CLASSES.novice, heroStats(defaultAbyss()));
    expect(q.echo).toBe(1);
  });
});

describe('6H 히든 룬워드', () => {
  it('무기 룬워드 6~8종, 심연 룬워드 +4~6종. 모두 효과명과 추리 힌트가 있고 힌트에 재료 이름이 없다', () => {
    const forge = Object.values(FORGE_RUNEWORDS);
    expect(forge.length).toBeGreaterThanOrEqual(6);
    expect(forge.length).toBeLessThanOrEqual(8);
    expect(Object.keys(SKILL_RUNEWORDS).length).toBe(12 + 5);
    for (const rw of [...forge, ...Object.values(SKILL_RUNEWORDS)]) {
      expect(rw.effect && rw.hint, rw.id).toBeTruthy();
      for (const id of rw.runes ?? []) expect(rw.hint).not.toContain(RUNES[id].name);
    }
    for (const rw of forge) expect([2, 3]).toContain(rw.runes.length);
  });

  it('효과는 조합에서 가장 낮은 등급을 따른다 (×0.65 / 0.8 / 1 / 1.15 / 1.3)', () => {
    expect([1, 2, 3, 4, 5].map((t) => runewordPower([t, 5, 5]))).toEqual([0.65, 0.8, 1, 1.15, 1.3]);
    expect(scalePower({ damageMul: 1.4, hitsAdd: 2, trail: true }, 0.5)).toEqual({ damageMul: 1.2, hitsAdd: 1, trail: true });
    const recipe = Object.keys(WEAPON_RECIPES)[0];
    const r = (id, tier) => ({ uid: 1, id, tier, level: 1, exp: 0 });
    const bonus = (a, b) => {
      const sockets = [r('runeStone', a), r('runePierce', b)];
      const base = itemMods({ recipe, level: 0, sockets: [null], spent: {} }).blockDamageMul ?? 1;
      return itemMods({ recipe, level: 0, sockets, spent: {} }).blockDamageMul / base / runeMods(sockets[0]).blockDamageMul - 1;
    };
    expect(bonus(1, 5)).toBeCloseTo(0.2 * 0.65);
    expect(bonus(5, 1)).toBeCloseTo(0.2 * 0.65);
    expect(bonus(5, 3)).toBeCloseTo(0.2);
  });

  it('소켓에 맞춰 박는 순간 발견되고 두 번째부터는 알리지 않는다 (무기)', () => {
    const forge = defaultForge();
    const { item } = addGear(forge, { recipe: Object.keys(WEAPON_RECIPES)[0], rarity: 3, sockets: 2 });
    const { item: other } = addGear(forge, { recipe: Object.keys(WEAPON_RECIPES)[0], rarity: 3, sockets: 2 });
    const uids = ['runeFrost', 'runeIron', 'runeFrost', 'runeIron'].map((id) => addRune(forge, id).rune.uid);
    let r = forgeRun({ forge, materials: {} }, socketRune(item.id, 0, uids[0]));
    expect([r.event.discovered, r.forge.runewords]).toEqual([null, {}]);
    r = forgeRun(r, socketRune(item.id, 1, uids[1]));
    expect(r.event).toMatchObject({ runeword: 'absoluteZero', discovered: 'absoluteZero' });
    expect(r.forge.runewords).toEqual({ absoluteZero: true });
    r = forgeRun(r, socketRune(other.id, 0, uids[2]));
    r = forgeRun(r, socketRune(other.id, 1, uids[3]));
    expect(r.event).toMatchObject({ runeword: 'absoluteZero', discovered: null });
  });

  it('소켓에 맞춰 끼우는 순간 발견된다 (심연)', () => {
    let p = cleanAbyss({ ...defaultAbyss(), gems: [], bestLevel: 15 });
    const [a, b, c] = ['spinSlash', 'chainHop', 'heavyPower'].map((id) => addGem(p, id));
    p = hub(p, socketGem(0, a)).profile;
    p = hub(p, socketGem(1, b)).profile;
    const r = hub(p, socketGem(2, c));
    expect(r.discovered).toEqual(['galeSever']);
    expect(r.profile.runewords).toEqual({ galeSever: true });
  });
});

describe('6H Lv.50 회차 특성', () => {
  it('정확히 5번, 레벨마다 셋 중 하나이고 모든 특성이 수치에 반영된다', () => {
    expect(REBIRTH_LEVEL_CAP).toBe(50);
    expect(ABYSS_PERK_LEVELS).toEqual([10, 20, 30, 40, 50]);
    const top = { ...defaultAbyss(), level: 50, bestLevel: 50 };
    const base = heroStats(top);
    for (const lv of ABYSS_PERK_LEVELS) {
      expect(ABYSS_PERKS[lv]).toHaveLength(3);
      for (const perk of ABYSS_PERKS[lv]) expect(heroStats(hub(top, choosePerk(lv, perk.id)).profile), perk.id).not.toEqual(base);
    }
    expect(base.critMul).toBe(ABYSS_CRIT.damage);
  });

  it('레벨이 닿으면 대기로 남고, 탐사 중에 고르거나 나중에 골라도 된다', () => {
    const p = { ...defaultAbyss(), level: 21, bestLevel: 21 };
    expect(pendingPerks(p)).toEqual([10, 20]);
    const s = new AbyssState({ profile: p, seed: 1 });
    const cd = s.dashCooldownMs;
    expect(s.applyCommand(choosePerkInRun(10, 'swiftStep')).ok).toBe(true);
    expect(s.dashCooldownMs).toBeCloseTo(cd * 0.65);
    expect(pendingPerks(s.profile)).toEqual([20]);
    expect(applyAbyssHubCommand(s.profile, choosePerk(10, 'runeScholar')).ok).toBe(false);
    expect(applyAbyssHubCommand(s.profile, choosePerk(30, 'ironBody')).ok).toBe(false);
  });

  it('레벨은 50에서 멈추고 수동 스탯 명령은 없다', () => {
    const p = defaultAbyss();
    addExp(p, 1e9);
    expect([p.level, p.exp]).toEqual([50, 0]);
    expect(Object.keys(AbyssHubCommandType)).not.toContain('ALLOCATE');
    expect(applyAbyssHubCommand(p, { type: 'ALLOCATE', stat: 'atk', points: 1 }).ok).toBe(false);
    expect(applyAbyssHubCommand(p, { type: 'LEVEL_GEM', uid: 1 }).ok).toBe(false);
  });

  it('불굴: 한 탐사에 한 번만 다시 일어선다', () => {
    const p = { ...defaultAbyss(), level: 50, bestLevel: 50, perks: { 50: 'secondLife' } };
    const s = new AbyssState({ profile: p, seed: 1 });
    s.hero.y = 12; // 6Y 입구 캠프는 안전하다
    s.monsters = [];
    const fall = () => {
      s.hero.invulnMs = 0;
      s.hero.hp = 1;
      s._hurtHero(1e6, 0, 0);
      s.tick();
    };
    fall();
    expect(s.outcome).toBeNull();
    expect(s.hero.hp).toBeCloseTo(s.hero.maxHp * 0.4, 0);
    for (let i = 0; i < 100; i++) s.tick();
    fall();
    expect(s.outcome).toBe('dead');
  });
});

describe('6H 심연의 정수와 윤회의 정수', () => {
  const veteran = () => ({
    ...defaultAbyss(), level: 50, bestLevel: 50, bestDepth: 160, bestAct: 3, cycleBossKills: 4, essence: 500,
    perks: { 10: 'swiftStep', 20: 'keenEye' }, classProgress: { ...defaultAbyss().classProgress, bossKills: 4 },
  });

  it('영구 트리는 윤회의 정수로만 찍는다', () => {
    const p = { ...defaultAbyss(), essence: 1e6 };
    for (const key of Object.keys(ABYSS_UPGRADES)) {
      expect(applyAbyssHubCommand(p, buyUpgrade(key)).ok, key).toBe(false);
      const r = hub({ ...p, rebirthEssence: 1000 }, buyUpgrade(key));
      expect([r.profile.essence, r.profile.upgrades[key]]).toEqual([1e6, 1]);
      expect(r.profile.rebirthEssence).toBeLessThan(1000);
    }
  });

  it('환생: 레벨·깊이·보스에 비례하고 만렙이면 +25%, 레벨과 특성은 초기화, 장비·젬·정수는 남는다', () => {
    const p = veteran();
    const low = rebirthGain({ ...p, level: 49 });
    const cap = rebirthGain(p);
    expect([low.capped, cap.capped]).toEqual([false, true]);
    expect(cap.total).toBe(Math.floor((cap.level + cap.depth + cap.boss) * 1.25));
    for (const more of [{ bestDepth: 200 }, { cycleBossKills: 6 }]) expect(rebirthGain({ ...p, ...more }).total).toBeGreaterThan(cap.total);
    const { profile } = hub(p, rebirth(true));
    expect(profile).toMatchObject({ level: 1, perks: {}, essence: 500, rebirthEssence: cap.total, bestLevel: 50, cycleBossKills: 0 });
    expect(profile.gems).toEqual(p.gems);
    expect(openSockets(profile)).toBe(6);
    expect(applyAbyssHubCommand(profile, rebirth(true)).ok).toBe(false); // 다시 Lv.20까지 올려야 한다
  });

  it('심연의 정수로 장비 특수 접사를 다시 굴린다', () => {
    const p = { ...defaultAbyss(), essence: 1000 };
    addEquipment(p, rollAbyssEquipment(createRng(3), { tier: 4, depth: 50 }));
    const item = p.equipment.inventory[0];
    const r = hub(p, rerollAbyssItem(item.uid, 77));
    expect(r.profile.essence).toBeLessThan(1000);
    expect(Object.keys(r.item.affixes)).toHaveLength(Object.keys(item.affixes).length);
    expect(r.item.affixes).not.toEqual(item.affixes);
    expect(hub(p, rerollAbyssItem(item.uid, 77)).item.affixes).toEqual(r.item.affixes); // 같은 시드면 같은 결과
  });
});
