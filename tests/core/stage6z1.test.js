import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { CURRENCY_GRADES, MATERIALS, MATERIAL_GRADES } from '../../src/data/materials.js';
import { MYTHIC_ABYSS, MYTHIC_CRAFT, MYTHIC_DROPS, MYTHIC_EFFECTS, MYTHIC_IDS, MYTHIC_RARITY, MYTHIC_WEAPONS } from '../../src/data/mythic.js';
import { ABYSS_EQUIPMENT_IDS } from '../../src/data/abyssEquipment.js';
import { ABYSS_CHESTS } from '../../src/data/abyssBalance.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { RECIPES, WEAPON_VFX_TIERS } from '../../src/data/forge.js';
import { createRng } from '../../src/core/rng.js';
import { abyssMythicTable, craftMythic, craftShortage, grantMythic, mythicGear, rollMythic } from '../../src/core/mythicForge.js';
import { addGear, applyForgeCommand, bulkTargets, buildEquipment, cleanForge } from '../../src/core/forgeLogic.js';
import { bulkMergeRunes, dismantleItem, dismantleItems, lockItem } from '../../src/core/commands.js';
import { cleanAbyss, heroStats } from '../../src/core/abyss/abyssProfile.js';
import { weakAbyssGear, weakGear, betterAbyss, betterGear } from '../../src/core/gearScore.js';
import { calcUnitStats } from '../../src/core/statCalculator.js';
import { MasteryTracker } from '../../src/core/MasteryTracker.js';
import { SAVE_VERSION } from '../../src/core/saveStorage.js';
import { gradeOf, dropTier, isTreasure, slotColor, dropLabel } from '../../src/view/dropArt.js';
import { DROP_FX, GRADE_VIEW, MYTHIC_CSS, RARITY_VIEW } from '../../src/view/theme.js';
import { MYTHIC_SPRITE, abyssWeaponLook, forgeWeaponLook } from '../../src/view/weaponSpriteMapper.js';

const RICH = { mythicCore: 99, golemCore: 99, guardianHeart: 99, rockShard: 999, iceCrystal: 999, ancientGear: 999, obsidian: 999, beetleShell: 999 };
const meta = (extra = {}) => ({ forge: cleanForge(null), materials: { ...RICH }, abyss: { ...cleanAbyss(null), essence: 5000 }, ...extra });

describe('6Z-1 재료 등급', () => {
  it('모든 재료와 재화가 5등급 중 하나이고 색·짧은 이름이 있다', () => {
    for (const m of Object.values(MATERIALS)) expect(MATERIAL_GRADES[m.grade], m.id).toBeTruthy();
    for (const g of Object.values(CURRENCY_GRADES)) expect(MATERIAL_GRADES[g]).toBeTruthy();
    expect(Object.keys(GRADE_VIEW)).toEqual(Object.keys(MATERIAL_GRADES));
    expect(new Set(Object.values(GRADE_VIEW)).size).toBe(5);
    expect(MATERIALS.mythicCore.grade).toBe('legendary');
  });

  it('등급은 아이콘 색·드롭 이펙트·배너로 이어진다', () => {
    expect(gradeOf({ id: 'mythicCore' })).toBe('legendary');
    expect(gradeOf({ kind: 'rune', id: 'runeFlame', tier: 2 })).toBeNull();
    expect(slotColor({ id: 'iceCrystal' })).toBe('#5fd16b');
    expect(isTreasure({ id: 'mythicCore' })).toBe(true);
    expect(isTreasure({ id: 'rockShard' })).toBe(false);
    expect(dropLabel({ id: 'golemCore' })).toMatch(/^\[에픽\]/);
  });
});

describe('6Z-1 신화 데이터', () => {
  it('원정 4병종과 심연 2종, 고유 효과와 제작 비용이 있고 무작위 드롭 목록에는 없다', () => {
    expect(MYTHIC_IDS).toHaveLength(6);
    expect(Object.values(MYTHIC_WEAPONS).map((w) => w.frame).sort()).toEqual(Object.keys(WEAPONS).sort());
    for (const id of MYTHIC_IDS) {
      expect((MYTHIC_WEAPONS[id] ?? MYTHIC_ABYSS[id]).effect.text, id).toBeTruthy();
      expect(MYTHIC_CRAFT.cost[id].materials.mythicCore, id).toBeGreaterThan(0);
      for (const m of Object.keys(MYTHIC_CRAFT.cost[id].materials)) expect(MATERIALS[m], m).toBeTruthy();
      expect(ABYSS_EQUIPMENT_IDS).not.toContain(id);
    }
    expect(WEAPON_VFX_TIERS.mythic).toEqual([{ minLevel: 0, tier: 4 }]);
  });

  it('그림 6장이 있고 화면에서 붉은색, 손에 든 무기는 신화 표시를 갖는다', () => {
    const manifest = readFileSync(new URL('../../public/assets/manifest.json', import.meta.url), 'utf8');
    for (const id of MYTHIC_IDS) expect(manifest, id).toContain(`"${MYTHIC_SPRITE[id]}"`);
    expect(existsSync(new URL('../../public/assets/manifest.json', import.meta.url))).toBe(true);
    expect(RARITY_VIEW).toHaveLength(MYTHIC_RARITY);
    expect(dropTier({ kind: 'gear', id: 'mythicSword', rarity: 5 })).toBe('mythic');
    expect(dropTier({ kind: 'equip', base: 'titanHeart', tier: 5 })).toBe('mythic');
    expect(slotColor({ kind: 'equip', base: 'titanHeart', tier: 5 })).toBe(MYTHIC_CSS);
    expect(DROP_FX.mythic.sound).toBe('dropMythic');
    expect(forgeWeaponLook('sword', { recipe: 'mythicSword', level: 0 })).toMatchObject({ key: 'myth_sword', mythic: true });
    expect(abyssWeaponLook('miner', { base: 'crimsonStaff', tier: 5 })).toMatchObject({ key: 'myth_moonstaff', mythic: true });
  });
});

describe('6Z-1 신화 장비의 스탯과 고유 효과', () => {
  const statsWith = (recipe) => {
    const forge = cleanForge(null);
    const { item } = addGear(forge, mythicGear(recipe));
    const { frame } = RECIPES[recipe];
    forge.equipped[frame].weapon = item.id;
    return calcUnitStats({ weapon: WEAPONS[frame], masteryLevel: 1, equipment: buildEquipment(forge) });
  };

  it('원정 무기 4종은 스탯에 고유 효과를 싣는다', () => {
    const key = { mythicPickaxe: 'crossBlast', mythicSword: 'thornShield', mythicStaff: 'bloodMeteor', mythicHammer: 'quakeFan' };
    for (const [id, fx] of Object.entries(key)) {
      const s = statsWith(id);
      expect(s[fx], id).toEqual(MYTHIC_EFFECTS[fx]);
      expect(calcUnitStats({ weapon: WEAPONS[RECIPES[id].frame], masteryLevel: 1 })[fx] ?? null).toBeNull();
    }
  });

  it('심연 장비 2종은 영웅 스탯에 잔상·무적·쿨타임을 싣는다', () => {
    const base = heroStats(cleanAbyss(null));
    const wear = (id) => {
      const { abyss, item } = grantMythic({ forge: cleanForge(null), abyss: cleanAbyss(null) }, id, createRng(5));
      abyss.equipment[item.slot] = item.uid;
      return heroStats(cleanAbyss(abyss));
    };
    expect(wear('crimsonStaff').skillEcho).toEqual({ delayMs: 250, ratio: 0.45 });
    const heart = wear('titanHeart');
    expect(heart.hitInvulnMs - base.hitInvulnMs).toBe(400);
    expect(heart.skillCooldownMul).toBeCloseTo(base.skillCooldownMul * 0.85);
  });
});

describe('6Z-1 잠금과 일괄 분해', () => {
  it('신화는 저절로 잠기고 일괄 분해·약한 장비 목록에 들어가지 않는다', () => {
    const { forge, item } = grantMythic({ forge: cleanForge(null), abyss: cleanAbyss(null) }, 'mythicSword', createRng(1));
    addGear(forge, { recipe: Object.values(RECIPES).find((r) => r.frame === 'sword' && !r.boss).id, rarity: 1, sockets: 0 });
    expect(item).toMatchObject({ rarity: 5, locked: true });
    expect(bulkTargets(forge, 5).map((it) => it.id)).not.toContain(item.id);
    const model = { forge, materials: {}, abyss: cleanAbyss(null), mastery: new MasteryTracker({}) };
    expect(weakGear(model)).not.toContain(item);
    expect(betterGear(model, 'sword', 'weapon').has(item)).toBe(true);
    expect(applyForgeCommand(model, dismantleItem(item.id), createRng(1)).ok).toBe(false);
    const bulk = applyForgeCommand(model, dismantleItems(forge.items.map((it) => it.id)), createRng(1));
    expect((bulk.forge ?? forge).items.some((it) => it.id === item.id)).toBe(true);
  });

  it('원정 장비 잠금을 풀면 하나씩은 분해할 수 있다', () => {
    const { forge, item } = grantMythic({ forge: cleanForge(null), abyss: cleanAbyss(null) }, 'mythicHammer', createRng(1));
    const open = applyForgeCommand({ forge, materials: {} }, lockItem(item.id, false), createRng(1));
    expect(open.ok).toBe(true);
    expect(applyForgeCommand({ forge: open.forge, materials: {} }, dismantleItem(item.id), createRng(1)).ok).toBe(true);
    expect(bulkMergeRunes().type).toBeTruthy();
  });

  it('심연 신화도 잠기고 약한 장비가 아니며, 빈 칸이면 ▲가 뜬다', () => {
    const { abyss, item } = grantMythic({ forge: cleanForge(null), abyss: cleanAbyss(null) }, 'titanHeart', createRng(2));
    expect(item).toMatchObject({ tier: 5, locked: true });
    expect(weakAbyssGear(abyss)).not.toContain(item);
    expect(betterAbyss(abyss, 'charm').has(item)).toBe(true);
  });
});

describe('6Z-1 확정 제작', () => {
  it.each(MYTHIC_IDS)('%s: 재료와 정수를 빼고 가방에 하나를 넣는다', (id) => {
    const before = meta();
    const r = craftMythic(before, id, createRng(3));
    const cost = MYTHIC_CRAFT.cost[id];
    expect(r.ok).toBe(true);
    for (const [m, n] of Object.entries(cost.materials)) expect(r.materials[m]).toBe(RICH[m] - n);
    expect(r.abyss.essence).toBe(5000 - cost.essence);
    const bag = MYTHIC_WEAPONS[id] ? r.forge.items : r.abyss.equipment.inventory;
    expect(bag).toHaveLength(1);
    expect(r.event.item).toBe(bag[0]);
    expect(before.materials).toEqual(RICH); // 원본은 그대로
  });

  it('재료나 정수가 모자라면 만들지 않고, 모자란 만큼 알려 준다', () => {
    expect(craftMythic(meta({ materials: { ...RICH, mythicCore: 11 } }), 'mythicSword', createRng(1)).ok).toBe(false);
    expect(craftMythic(meta({ abyss: { ...cleanAbyss(null), essence: 799 } }), 'mythicSword', createRng(1)).ok).toBe(false);
    expect(craftShortage({ materials: { ...RICH, mythicCore: 2 }, essence: 700 }, 'mythicSword')).toEqual({ materials: { mythicCore: 10 }, essence: 100 });
    expect(craftMythic(meta(), 'nope', createRng(1)).ok).toBe(false);
  });
});

describe('6Z-1 드롭 표', () => {
  it('심연은 150m부터, 황금 상자·심연 상자·보스에서만', () => {
    expect(abyssMythicTable('golden', 149)).toBeNull();
    for (const place of ['golden', 'abyss', 'actBoss', 'hiddenBoss']) expect(abyssMythicTable(place, 150)).toEqual(MYTHIC_DROPS.abyss[place]);
    expect(abyssMythicTable('wood', 300)).toBeNull();
    expect(ABYSS_CHESTS).toBeTruthy();
  });

  it('확률대로 나온다 (황금 상자 2만 번)', () => {
    const rng = createRng(9);
    let gear = 0;
    let cores = 0;
    const seen = new Set();
    for (let i = 0; i < 20000; i++) {
      const r = rollMythic(rng, MYTHIC_DROPS.abyss.golden);
      if (r.id) {
        gear++;
        seen.add(r.id);
      }
      cores += r.cores;
    }
    expect(gear / 20000).toBeCloseTo(0.03, 1);
    expect(cores / 20000).toBeCloseTo(0.5, 1);
    expect(seen.size).toBe(6);
    expect(rollMythic(rng, null)).toEqual({ id: null, cores: 0 });
  });
});

describe('6Z-1 세이브', () => {
  it('버전은 7 그대로, 잠금이 없던 옛 장비와 새 신화가 함께 읽힌다', () => {
    expect(SAVE_VERSION).toBe(7);
    const old = Object.values(RECIPES).find((r) => r.frame === 'sword' && !r.boss).id;
    const forge = cleanForge(null);
    addGear(forge, { recipe: old, rarity: 2, sockets: 1 });
    delete forge.items[0].locked;
    addGear(forge, mythicGear('mythicStaff'));
    const again = cleanForge(JSON.parse(JSON.stringify(forge)));
    expect(again.items).toHaveLength(2);
    expect(!!again.items[0].locked).toBe(false);
    expect(again.items[1]).toMatchObject({ recipe: 'mythicStaff', rarity: 5, locked: true });
  });
});
