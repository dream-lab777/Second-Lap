// MVP 6L: 세이브 v7, 룬 1클릭 장착·교체·추출·3합성, 장착 무기 → 손 무기 그림(eq_*), 방어구 8종(소켓 없음·감소 상한·드롭·강화)
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { SaveStorage, SAVE_VERSION } from '../../src/core/saveStorage.js';
import {
  HERO, defaultForge, cleanForge, applyForgeCommand, addGear, addRune, buildEquipment, itemMods, itemBaseMods, heroArmor, canEquip, bulkTargets, enhanceCost,
} from '../../src/core/forgeLogic.js';
import { socketRune, replaceRune, extractRune, mergeRune, equipItem, unequipItem, enhanceItem, dismantleItem } from '../../src/core/commands.js';
import { calcUnitStats } from '../../src/core/statCalculator.js';
import { rollArmor, rollGearDrops } from '../../src/core/gearDrops.js';
import { rollAbyssToExpedition } from '../../src/core/crossDrops.js';
import { GameState } from '../../src/core/GameState.js';
import { createRng } from '../../src/core/rng.js';
import { defaultAbyss, cleanAbyss, heroStats, withArmor } from '../../src/core/abyss/abyssProfile.js';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { ARMORS, ARMOR_IDS, ARMOR_RULES, GEAR_SLOTS } from '../../src/data/armors.js';
import { RECIPES, WEAPON_RECIPES } from '../../src/data/forge.js';
import { GEAR_DROPS } from '../../src/data/gearDrops.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { ABYSS_EQUIPMENT } from '../../src/data/abyssEquipment.js';
import { ABYSS_CLASSES } from '../../src/data/abyssClasses.js';
import { ELEMENT_IDS } from '../../src/data/elements.js';
import { weaponSpriteKey, weaponGlow, forgeWeaponLook, abyssWeaponLook, forgeLoadout, armorLook } from '../../src/view/weaponSpriteMapper.js';
import { handPoint, swingPose } from '../../src/view/heldPose.js';
import { dropSpriteName, dropTier } from '../../src/view/dropArt.js';
import { HANDS, HELD, GEAR_GLOW } from '../../src/view/theme.js';
import { parseManifest } from '../../src/view/assetLoader.js';
import { statRows, slotItems, runePopup, socketButtons, PARTY, slotsOf } from '../../src/view/partyHtml.js';
import { statChips } from '../../src/view/itemModal.js';
import { MasteryTracker } from '../../src/core/MasteryTracker.js';
import { gridFrom } from './helpers.js';

const manifest = parseManifest(JSON.parse(readFileSync(new URL('../../public/assets/manifest.json', import.meta.url), 'utf8')));
// 화면 조각 시험: 그림 목록이 없으면 코드 도트를 그리려 하므로 캔버스만 흉내 낸다
globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }), toDataURL: () => 'data:,' }) };
const KEY = 'tiny-breakers-save';
const memory = (entries = {}) => {
  const map = new Map(Object.entries(entries));
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k), map };
};
const run = (meta, command, rng = () => 0) => {
  const r = applyForgeCommand(meta, command, rng);
  expect(r.ok, r.reason).toBe(true);
  return r;
};
const RICH = { rockShard: 999, iceCrystal: 999, ancientGear: 999, obsidian: 999, miteJaw: 999, beetleShell: 999, golemCore: 99, guardianHeart: 99, runeExtractor: 5 };
/** 소켓 3칸 무기 하나와 룬 몇 개 */
const armed = (runes = []) => {
  const forge = defaultForge();
  const { item } = addGear(forge, { recipe: 'w_pickaxe_iceCrystal_beetleShell', rarity: 3, sockets: 3 });
  const list = runes.map((r) => addRune(forge, ...r).rune);
  return { meta: { forge, materials: { ...RICH } }, item, runes: list };
};

describe('6L 세이브 v6 → v7', () => {
  const v6Data = () => {
    const { meta, item, runes } = armed([['runeStone', 2, 4, 11], ['runeFlame', 1]]);
    let m = run(meta, socketRune(item.id, 1, runes[0].uid));
    m = run(m, equipItem('pickaxe', item.id));
    const forge = structuredClone(m.forge);
    delete forge.equipped[HERO];
    for (const slots of Object.values(forge.equipped)) delete slots.armor; // v6 모양
    const abyss = { ...defaultAbyss(), level: 33, essence: 777, bestDepth: 61 };
    delete abyss.storyLogs;
    delete abyss.discoveredVillages;
    return { mastery: { pickaxe: 1234, sword: 5 }, progress: { best: 14, current: 13 }, materials: { ...RICH }, settings: { muted: true, gameSpeed: 2 }, raids: { cleared: { golem: 3 } }, forge, abyss };
  };
  const expectMoved = (save) => {
    const old = v6Data();
    expect(save.get('mastery')).toMatchObject(old.mastery);
    expect(save.get('progress')).toEqual(old.progress);
    expect(save.get('materials')).toEqual(old.materials);
    expect(save.get('settings')).toMatchObject(old.settings);
    expect(save.get('raids')).toEqual(old.raids);
    const forge = cleanForge(save.get('forge'));
    expect(forge.items).toEqual(old.forge.items);
    expect(forge.runes).toEqual(old.forge.runes);
    expect(forge.codex).toEqual(old.forge.codex);
    expect(forge.equipped.pickaxe).toEqual({ weapon: old.forge.items[0].id, charm: null, armor: null });
    expect(forge.equipped[HERO]).toEqual({ armor: null });
    expect(cleanAbyss(save.get('abyss'))).toMatchObject({ level: 33, essence: 777, bestDepth: 61, storyLogs: [], discoveredVillages: [] });
  };

  it('자동 저장·3슬롯·.json 모두 잃는 것 없이 옮긴다', () => {
    expect(SAVE_VERSION).toBe(7);
    const auto = memory({ [KEY]: JSON.stringify({ version: 6, data: v6Data() }) });
    expectMoved(new SaveStorage(auto));
    expect(JSON.parse(auto.map.get(KEY)).version).toBe(7);
    expectMoved(new SaveStorage(auto));
    for (const slot of [1, 2, 3]) {
      const save = new SaveStorage(memory({ [`tiny-breakers-slot-${slot}`]: JSON.stringify({ game: 'tiny-breakers', version: 6, savedAt: 1, data: v6Data() }) }));
      expect(save.loadSlot(slot).ok).toBe(true);
      expectMoved(save);
    }
    const file = new SaveStorage(memory());
    expect(file.importText(JSON.stringify({ game: 'tiny-breakers', version: 6, data: v6Data() })).ok).toBe(true);
    expectMoved(file);
  });

  it('v1 세이브도 끝까지 옮겨지고, 이상한 기록은 정리된다', () => {
    const save = new SaveStorage(memory({ [KEY]: JSON.stringify({ version: 1, data: { mastery: { pickaxe: 10 } } }) }));
    expect(cleanForge(save.get('forge')).equipped[HERO]).toEqual({ armor: null });
    expect(cleanAbyss({ ...defaultAbyss(), storyLogs: ['a', 'a', 3, null], discoveredVillages: 'x' })).toMatchObject({ storyLogs: ['a'], discoveredVillages: [] });
  });

  it('심연 영웅 방어구 요약은 심연 기록에 저장되지 않는다', () => {
    const p = withArmor(defaultAbyss(), { id: 'armor_leather_vest', level: 1, mods: { hpPctAdd: 0.1 } });
    expect('armor' in cleanAbyss(JSON.parse(JSON.stringify(p)))).toBe(false);
  });
});

describe('6L 룬 1클릭 장착·교체·추출·3합성', () => {
  it('빈 소켓에 고른 룬 하나가 그대로 들어간다', () => {
    const { meta, item, runes } = armed([['runeStone', 1], ['runeStone', 3, 5, 7]]);
    const r = run(meta, socketRune(item.id, 2, runes[1].uid));
    expect(r.forge.items[0].sockets).toEqual([null, null, runes[1]]);
    expect(r.forge.runes).toEqual([runes[0]]);
  });

  it('꽂힌 소켓은 추출석 1개로 바로 교체되고, 빠진 룬은 키운 그대로 가방에 돌아온다', () => {
    const { meta, item, runes } = armed([['runeStone', 2, 6, 3], ['runeFlame', 1]]);
    const m = run(meta, socketRune(item.id, 0, runes[0].uid));
    expect(applyForgeCommand(m, socketRune(item.id, 0, runes[1].uid), () => 0).ok).toBe(false); // 그냥 박기는 여전히 거절
    const r = run(m, replaceRune(item.id, 0, runes[1].uid));
    expect(r.forge.items[0].sockets[0]).toEqual(runes[1]);
    expect(r.forge.runes).toEqual([runes[0]]);
    expect(r.materials.runeExtractor).toBe(4);
    expect(r.event.replaced).toEqual(runes[0]);
    const poor = applyForgeCommand({ forge: m.forge, materials: { runeExtractor: 0 } }, replaceRune(item.id, 0, runes[1].uid), () => 0);
    expect(poor.ok).toBe(false);
    expect(m.forge.items[0].sockets[0]).toEqual(runes[0]);
  });

  it('추출하고, 같은 룬 3개를 합성한다', () => {
    const { meta, item, runes } = armed([['runeStone', 1, 3], ['runeStone', 1], ['runeStone', 1]]);
    let m = run(meta, socketRune(item.id, 0, runes[0].uid));
    expect(applyForgeCommand(m, mergeRune('runeStone', 1), () => 0).ok).toBe(false); // 박힌 룬은 재료가 아니다
    m = run(m, extractRune(item.id, 0));
    m = run(m, mergeRune('runeStone', 1));
    expect(m.forge.runes).toHaveLength(1);
    expect(m.forge.runes[0]).toMatchObject({ id: 'runeStone', tier: 2, level: 3 });
  });

  it('팝업은 룬을 하나하나 보이고, 추출석이 없으면 교체만 막는다', () => {
    const { meta, item, runes } = armed([['runeStone', 1], ['runeStone', 1], ['runeStone', 1], ['runeFlame', 2, 3]]);
    const model = { forge: meta.forge, materials: { runeExtractor: 0 } };
    const open = runePopup(model, item, 0);
    expect(open.match(/data-action="rune-put"/g)).toHaveLength(4);
    for (const r of runes) expect(open).toContain(`data-rune="${r.uid}"`);
    expect(open).toContain('data-action="rune-merge" data-rune="runeStone:1"');
    expect(open).not.toMatch(/rune-put[^>]*disabled/);
    const m = run(meta, socketRune(item.id, 0, runes[3].uid));
    const filled = runePopup({ forge: m.forge, materials: { runeExtractor: 0 } }, m.forge.items[0], 0);
    expect(filled.match(/data-action="rune-put"[^>]*disabled/g)).toHaveLength(3);
    expect(filled).toContain('data-action="extract"');
    expect(socketButtons(m.forge.items[0]).match(/data-action="rune-open"/g)).toHaveLength(3);
  });
});

describe('6L 방식 A: 장착 무기 → 손 무기 그림', () => {
  it('무기 4종 × 속성 5종 그림 20장과 빈손 몸통 9장이 등록되어 있다', () => {
    const kinds = Object.keys(WEAPONS);
    const keys = kinds.flatMap((k) => ELEMENT_IDS.map((el) => weaponSpriteKey(k, el)));
    expect(new Set(keys).size).toBe(20);
    for (const key of keys) {
      expect(manifest.weapons[key], key).toBeTruthy();
      expect(existsSync(new URL(`../../public/assets/${manifest.weapons[key].url}`, import.meta.url)), key).toBe(true);
    }
    const bases = Object.values(manifest.sprites).filter((s) => ['unitBase', 'abyssBase'].includes(s.role));
    expect(bases.map((s) => s.id).sort()).toEqual([...kinds, ...Object.keys(ABYSS_CLASSES)].sort());
    for (const s of bases) expect(HANDS[s.name], s.name).toBeTruthy();
    expect(weaponSpriteKey('nope', 'nope')).toBe('eq_pickaxe_phys');
  });

  it('원정: 없으면 물리 무기, 장착하면 레시피 속성과 강화 광채를 따른다', () => {
    const { meta, item } = armed();
    expect(forgeLoadout(meta.forge, defaultAbyss()).pickaxe.weapon).toMatchObject({ key: 'eq_pickaxe_phys', glow: 0 });
    const m = run(meta, equipItem('pickaxe', item.id));
    m.forge.items[0].level = 6;
    expect(forgeLoadout(m.forge, defaultAbyss()).pickaxe.weapon).toMatchObject({ key: 'eq_pickaxe_ice', element: 'ice', glow: 1 });
    for (const r of Object.values(WEAPON_RECIPES)) expect(manifest.weapons[forgeWeaponLook(r.frame, { recipe: r.id, level: 0 }).key], r.id).toBeTruthy();
    expect([0, 4, 5, 7, 8, 10].map(weaponGlow)).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it('심연: 장비 베이스마다 그림이 있고, 미장착은 직업 기본 물리 무기', () => {
    for (const [base, e] of Object.entries(ABYSS_EQUIPMENT)) {
      if (e.slot === 'weapon') expect(manifest.weapons[abyssWeaponLook('novice', { base, tier: 3 }).key], base).toBeTruthy();
    }
    expect(abyssWeaponLook('novice', { base: 'emberStaff', tier: 4 })).toMatchObject({ key: 'eq_staff_fire', glow: 2 });
    for (const [id, c] of Object.entries(ABYSS_CLASSES)) expect(abyssWeaponLook(id, null).key).toBe(weaponSpriteKey(c.body, 'physical'));
  });

  it('손 자리는 방향을 뒤집으면 좌우 대칭이고, 휘두르면 무기가 앞으로 넘어간다', () => {
    const pose = { sheet: { name: 'unit_base_miner', anchor: [0.5, 0.9], frameWidth: 64, frameHeight: 64 }, scale: 1, foot: 10 };
    const right = handPoint(pose, 100, 50, 1, false);
    const left = handPoint(pose, 100, 50, -1, false);
    expect(right.x - 100).toBeCloseTo(100 - left.x);
    expect(right.y).toBe(left.y);
    expect(handPoint(pose, 100, 50, 1, true).y).toBeLessThan(right.y);
    for (const kind of Object.keys(WEAPONS)) {
      expect(swingPose(kind, { s: 1 }).rot).toBeCloseTo(HELD[kind].strike);
      expect(swingPose(kind, { ready: 1 }).rot).toBeCloseTo(HELD[kind].strike);
      expect(swingPose(kind).rot).toBeCloseTo(HELD[kind].idle);
    }
  });
});

describe('6L 방어구 8종', () => {
  it('8종 모두 소켓이 없고 공격력을 올리지 않으며, 그림과 오라 색이 있다', () => {
    expect(ARMOR_IDS).toHaveLength(8);
    for (const a of Object.values(ARMORS)) {
      expect(a.sockets).toBe(0);
      expect(RECIPES[a.id]).toBe(a);
      const keys = Object.keys(Object.assign({}, ...a.mods));
      expect(keys.every((k) => ['hpPctAdd', 'damageTakenMul', 'fireTakenMul', 'iceTakenMul', 'blastTakenMul'].includes(k)), a.id).toBe(true);
      expect(manifest.armors[a.id], a.id).toBeTruthy();
      expect(armorLook({ recipe: a.id, level: 0 }).color).toBe(GEAR_GLOW.armor[a.id]);
      expect(dropSpriteName({ kind: 'gear', id: a.id, rarity: 1 })).toBe(a.id);
      expect(['rare', 'epic']).toContain(dropTier({ kind: 'gear', id: a.id, rarity: 1 }));
    }
    expect(GEAR_SLOTS.boots.open).toBe(false); // 신발은 자리만
    expect(defaultForge().equipped.sword).toEqual({ weapon: null, charm: null, armor: null });
  });

  const wear = (who, recipe, level = 0, rarity = 1) => {
    const forge = defaultForge();
    const { item } = addGear(forge, { recipe, rarity, sockets: 3 });
    item.level = level;
    return run({ forge, materials: { ...RICH } }, equipItem(who, item.id));
  };

  it('병종 4종과 심연 영웅이 입고, 무기 칸에는 못 넣는다', () => {
    for (const who of PARTY) expect(wear(who, 'armor_leather_vest').forge.equipped[who].armor).toBe(1);
    const { forge } = wear('sword', 'armor_leather_vest');
    expect(forge.items[0].sockets).toBeUndefined();
    expect(canEquip(forge.items[0], 'sword', 'weapon')).toBe(false);
    expect(run({ forge, materials: {} }, unequipItem('sword', 'armor')).forge.equipped.sword.armor).toBeNull();
    // 한 벌은 한 명만: 다른 병종에 입히면 옮겨 간다
    const moved = run({ forge, materials: {} }, equipItem(HERO, 1)).forge;
    expect([moved.equipped.sword.armor, moved.equipped[HERO].armor]).toEqual([null, 1]);
  });

  it('강화 +1마다 기본 스탯이 8%씩 오르고, 체력과 피해 감소가 유닛에 반영된다', () => {
    const at = (level) => itemBaseMods({ recipe: 'armor_quarry_plate', rarity: 1, level }).hpPctAdd;
    expect(at(1) / at(0)).toBeCloseTo(1.08);
    expect(at(10) / at(0)).toBeCloseTo(1.8);
    const stats = (forge) => calcUnitStats({ weapon: WEAPONS.hammer, masteryLevel: 1, equipment: buildEquipment(forge) });
    const none = stats(defaultForge());
    const worn = stats(wear('hammer', 'armor_quarry_plate', 5).forge);
    expect(worn.maxHp).toBeGreaterThan(none.maxHp);
    expect(worn.damageTakenMul).toBeLessThan(none.damageTakenMul);
    expect(worn.harmMul.blast).toBeLessThan(1);
    expect([worn.blockDamage, worn.monsterDamage]).toEqual([none.blockDamage, none.monsterDamage]);
    const m = run(wear('hammer', 'armor_quarry_plate'), enhanceItem(1), () => 0.5);
    expect(m.forge.items[0].level).toBe(1);
    expect(run(run(m, unequipItem('hammer', 'armor')), dismantleItem(1)).forge.items).toHaveLength(0);
  });

  it('무엇을 입어도 방어구가 올리는 피해 감소는 합산 40%를 넘지 못한다', () => {
    const others = { a: { weapon: 'sword', mods: { damageTakenMul: 0.7 } } };
    for (const id of ARMOR_IDS) {
      const equipment = { ...buildEquipment(wear('sword', id, 10, 4).forge), ...others };
      const s = calcUnitStats({ weapon: WEAPONS.sword, masteryLevel: 1, equipment });
      const base = calcUnitStats({ weapon: WEAPONS.sword, masteryLevel: 1, equipment: {} });
      expect(s.damageTakenMul / base.damageTakenMul, id).toBeGreaterThanOrEqual(1 - ARMOR_RULES.maxReduction - 1e-9);
      for (const v of Object.values(s.harmMul)) expect(v).toBeGreaterThanOrEqual(ARMOR_RULES.minHarmMul);
      const hero = heroStats(withArmor(defaultAbyss(), { id, level: 10, mods: { ...itemMods({ recipe: id, rarity: 4, level: 10 }), damageTakenMul: 0.3 } }));
      expect(hero.damageReduction).toBeLessThanOrEqual(0.4);
    }
  });

  it('심연 영웅: 방어구 체력·감소·저항이 스탯과 맞는 피해에 듣는다', () => {
    const { forge } = wear(HERO, 'armor_obsidian_plate', 5);
    const bare = defaultAbyss();
    const clad = withArmor(bare, heroArmor(forge));
    expect(heroStats(clad).maxHp).toBeGreaterThan(heroStats(bare).maxHp);
    const hit = (profile, harm) => {
      const s = new AbyssState({ profile: structuredClone(profile), seed: 5 });
      s.hero.hp = s.hero.maxHp = 1e4;
      s.hero.invulnMs = 0;
      s._hurtHero(1000, 0, 0, undefined, harm);
      return 1e4 - s.hero.hp;
    };
    expect(hit(clad)).toBeLessThan(hit(bare));
    expect(hit(clad, 'fire')).toBeLessThan(hit(clad));
    expect(hit(clad, 'ice')).toBe(hit(clad));
  });

  it('원정: 화염 저항은 화염 공격에만 듣는다', () => {
    const equipment = buildEquipment(wear('sword', 'armor_obsidian_plate', 5).forge);
    const hit = (harm) => {
      const s = new GameState({ grid: gridFrom(['...', '.d.', '...']), seed: 1, equipment });
      s._spawn(WEAPONS.sword, 1, 0, 0);
      const u = s.units.at(-1);
      u.hp = u.maxHp = 1000;
      u.shield = 0;
      s._damageUnit(u, 100, null, harm);
      return 1000 - u.hp;
    };
    expect(hit()).toBeGreaterThan(0);
    expect(hit('fire')).toBeLessThan(hit());
    expect(hit('ice')).toBe(hit());
  });

  it('드롭: 보스가 잡몹보다 잘 주고, 보스 방어구와 심연 로브는 제 자리에서만 나온다', () => {
    const C = GEAR_DROPS;
    expect(C.raid.armor).toBeGreaterThan(C.boss.armor);
    expect(C.boss.armor).toBeGreaterThan(C.subBoss.armor);
    expect(C.subBoss.armor).toBeGreaterThan(C.elite.armor);
    const rng = createRng(3);
    const many = (opts) => new Set(Array.from({ length: 400 }, () => rollArmor(rng, opts).recipe));
    const plain = many({ band: 1, region: 'iceCrystal' });
    expect([...plain]).toEqual(['armor_frost_cloak']);
    expect(many({ band: 3, region: 'rockShard', bossByproduct: 'golemCore' }).has('armor_golem_fortress')).toBe(true);
    const deep = many({ band: 2, abyss: true });
    expect(deep.has('armor_abyss_robe')).toBe(true);
    expect([...deep].some((id) => ARMORS[id].boss)).toBe(false);
    const count = (place) => Array.from({ length: 600 }, () => rollGearDrops(rng, place, { band: 2, region: 'obsidian' })).flat().filter((g) => ARMORS[g.recipe]).length;
    expect(count('raid')).toBeGreaterThan(count('clear'));
    const chest = Array.from({ length: 800 }, () => rollAbyssToExpedition(rng, 'abyss', { depth: 60, region: 'obsidian' }).gear).flat();
    expect(chest.some((g) => ARMORS[g.recipe])).toBe(true);
    // 드롭 → 가방 → 일괄 분해 대상
    const forge = defaultForge();
    addGear(forge, rollArmor(rng, { band: 0 }));
    expect(bulkTargets(forge, 4)).toHaveLength(1);
    expect(Object.keys(enhanceCost(forge.items[0])).length).toBe(2);
  });
});

describe('6L [부대 · 장비] 화면 자료', () => {
  it('5명이 저마다의 칸과 낄 수 있는 장비를 갖고, 비교 칩은 달라지는 수치에만 ▲▼를 붙인다', () => {
    const forge = defaultForge();
    addGear(forge, { recipe: 'w_pickaxe_iceCrystal_beetleShell', rarity: 2, sockets: 2 });
    addGear(forge, { recipe: 'armor_golem_fortress', rarity: 4 });
    const model = { forge, abyss: defaultAbyss(), mastery: new MasteryTracker({}), materials: {} };
    expect(PARTY).toHaveLength(5);
    expect(slotsOf(HERO)).toContain('armor');
    expect(slotItems(model, 'pickaxe', 'weapon')).toHaveLength(1);
    expect(slotItems(model, 'sword', 'weapon')).toHaveLength(0);
    for (const who of PARTY) {
      const [armor] = slotItems(model, who, 'armor');
      const html = statChips(statRows(model, who), statRows(model, who, 'armor', armor));
      expect(html).toMatch(/class="up" title="체력"/);
      expect(html).toMatch(/class="up" title="피해 감소"/);
      expect(html).not.toMatch(/title="공격 간격"|class="down"|NaN|undefined/);
    }
  });
});
