import { describe, it, expect } from 'vitest';
import { createRng } from '../../../src/core/rng.js';
import { SaveStorage } from '../../../src/core/saveStorage.js';
import {
  defaultAbyss, cleanAbyss, heroStats, applyAbyssHubCommand, equipAbyssItem, unequipAbyssItem, dismantleAbyssItem,
  buyUpgrade, settleRun,
} from '../../../src/core/abyss/abyssProfile.js';
import {
  rollAbyssEquipment, cleanAbyssEquipment, addEquipment, dismantleValue, equipmentBonus, bagCount,
} from '../../../src/core/abyss/abyssEquipment.js';
import { buildSkills } from '../../../src/core/abyss/abyssSkillEngine.js';
import { AbyssState } from '../../../src/core/abyss/AbyssState.js';
import { AbyssMap, TILE_CODES as T, rollChestTier } from '../../../src/core/abyss/AbyssMap.js';
import { stepBoss } from '../../../src/core/abyss/abyssBosses.js';
import { DimensionArena } from '../../../src/core/abyss/DimensionArena.js';
import {
  interact, enterPortal, buyItem, closeShop, equipInRun, dismantleInRun,
} from '../../../src/core/abyss/abyssCommands.js';
import {
  ABYSS_EQUIPMENT, ABYSS_EQUIPMENT_IDS, ABYSS_EQUIP_TIERS, ABYSS_EQUIP_RULES,
} from '../../../src/data/abyssEquipment.js';
import { ABYSS_MERCHANT, ABYSS_PORTAL, ABYSS_UPGRADES } from '../../../src/data/abyssBalance.js';
import { ABYSS_CLASSES } from '../../../src/data/abyssClasses.js';
import { ABYSS_MONSTERS, ABYSS_HIDDEN_BOSS_IDS } from '../../../src/data/abyssMonsters.js';

const freshState = (profile = defaultAbyss(), extra = {}) => {
  const s = new AbyssState({ profile, seed: 42, ...extra });
  s.monsters = [];
  s.objects = [];
  for (let i = 0; i < 12; i++) s.spawnedChunks.add(i); // 테스트는 직접 배치한다
  s.drainEvents();
  return s;
};
const eventsOf = (s, type) => s.drainEvents().filter((e) => e.type === type);
const item = (over = {}) => ({ ...rollAbyssEquipment(createRng(7), { depth: 20, tier: 2, base: 'boneBlade' }), ...over });

// ── 장비 ───────────────────────────────────────────────

describe('심연 장비 데이터와 생성기', () => {
  it('4칸 27종 베이스, 희귀도 5단계 (신화는 무작위 목록에 없다)', () => {
    expect(ABYSS_EQUIPMENT_IDS).toHaveLength(27);
    for (const slot of ['weapon', 'charm', 'enchant', 'armor']) {
      expect(ABYSS_EQUIPMENT_IDS.filter((id) => ABYSS_EQUIPMENT[id].slot === slot).length).toBeGreaterThanOrEqual(6);
    }
    expect(Object.keys(ABYSS_EQUIP_TIERS)).toEqual(['1', '2', '3', '4', '5']);
  });

  it('같은 난수면 같은 장비, 칸 지정, 희귀도마다 접사 수, 깊을수록 스탯이 크다', () => {
    const a = rollAbyssEquipment(createRng(3), { depth: 40, tier: 3, slot: 'charm' });
    const b = rollAbyssEquipment(createRng(3), { depth: 40, tier: 3, slot: 'charm' });
    expect(a).toEqual(b);
    expect(a.slot).toBe('charm');
    for (const tier of [1, 2, 3, 4]) {
      const it = rollAbyssEquipment(createRng(tier), { depth: 0, tier, base: 'voidEdge' });
      expect(Object.keys(it.affixes)).toHaveLength(ABYSS_EQUIP_TIERS[tier].affixes);
    }
    const shallow = rollAbyssEquipment(createRng(1), { depth: 0, tier: 4, base: 'voidEdge' });
    const deep = rollAbyssEquipment(createRng(1), { depth: 150, tier: 4, base: 'voidEdge' });
    expect(deep.stats.atk).toBeGreaterThan(shallow.stats.atk);
    expect(dismantleValue(deep)).toBeGreaterThan(dismantleValue(shallow));
    expect(dismantleValue({ tier: 4, depth: 0 })).toBe(ABYSS_EQUIP_TIERS[4].dismantle);
  });
});

describe('장착·해제·분해와 스탯 반영', () => {
  it('장착하면 heroStats와 스킬 피해에 스탯·접사가 모두 반영된다', () => {
    const p = defaultAbyss();
    const weapon = { ...item(), stats: { atk: 10 }, affixes: { skillDamageMul: 1.2, bossDamageMul: 1.1 } };
    const charm = { ...rollAbyssEquipment(createRng(2), { tier: 1, base: 'ironWard' }), stats: { hp: 5 }, affixes: { visionAdd: 1, damageReduction: 0.1 } };
    const enchant = { ...rollAbyssEquipment(createRng(2), { tier: 1, base: 'goldLump' }), stats: { mining: 4 }, affixes: { expGainMul: 1.1, essenceGainMul: 1.2 } };
    const uids = [weapon, charm, enchant].map((it) => addEquipment(p, it).uid);
    const before = heroStats(p);
    let next = p;
    for (const uid of uids) next = applyAbyssHubCommand(next, equipAbyssItem(uid)).profile;
    const after = heroStats(next);
    expect(after.atk).toBeCloseTo(before.atk + 10 * 1.5);
    expect(after.maxHp).toBe(before.maxHp + 5 * 12);
    expect(after.mining).toBeCloseTo(before.mining + 4 * 1.2);
    expect(after.vision).toBeCloseTo(before.vision + 1);
    expect(after.expGainMul).toBeCloseTo(before.expGainMul * 1.1);
    expect(after).toMatchObject({ skillDamageMul: 1.2, bossDamageMul: 1.1, essenceGainMul: 1.2, damageReduction: 0.1 });
    const cls = ABYSS_CLASSES.novice;
    const q0 = buildSkills(p.skillBoard.sockets, p.gems, cls, before).q;
    const q1 = buildSkills(next.skillBoard.sockets, next.gems, cls, after).q;
    expect(q1.damage).toBeCloseTo((q0.damage / before.atk) * after.atk * 1.2);
    // 해제하면 원래대로
    const off = applyAbyssHubCommand(next, unequipAbyssItem('weapon')).profile;
    expect(heroStats(off).atk).toBeCloseTo(before.atk);
    expect(applyAbyssHubCommand(off, unequipAbyssItem('weapon')).ok).toBe(false);
    expect(applyAbyssHubCommand(off, unequipAbyssItem('boots')).ok).toBe(false);
  });

  it('같은 칸에 다른 장비를 장착하면 바뀌고, 장착 중인 장비는 분해할 수 없다', () => {
    const p = defaultAbyss();
    const a = addEquipment(p, item()).uid;
    const b = addEquipment(p, item({ base: 'voidEdge' })).uid;
    let next = applyAbyssHubCommand(p, equipAbyssItem(a)).profile;
    next = applyAbyssHubCommand(next, equipAbyssItem(b)).profile;
    expect(next.equipment.weapon).toBe(b);
    expect(applyAbyssHubCommand(next, dismantleAbyssItem(b))).toMatchObject({ ok: false });
    const r = applyAbyssHubCommand(next, dismantleAbyssItem(a));
    expect(r.ok).toBe(true);
    expect(r.gained).toBe(dismantleValue(next.equipment.inventory.find((it) => it.uid === a)));
    expect(r.profile.essence).toBe(next.essence + r.gained);
    expect(r.profile.equipment.inventory.map((it) => it.uid)).toEqual([b]);
    expect(applyAbyssHubCommand(r.profile, dismantleAbyssItem(a)).ok).toBe(false);
  });

  it('가방이 가득 차면(장착 제외 40개) 새 장비가 가장 낮은 등급이면 바로 정수로 분해한다', () => {
    const p = defaultAbyss();
    for (let i = 0; i < ABYSS_EQUIP_RULES.bagMax; i++) addEquipment(p, item());
    expect(bagCount(p.equipment)).toBe(ABYSS_EQUIP_RULES.bagMax);
    const extra = item({ tier: 1 });
    const r = addEquipment(p, extra);
    expect(r).toMatchObject({ uid: null, dismantled: dismantleValue(extra), dismantledItem: extra });
    expect(p.essence).toBe(dismantleValue(extra));
    expect(p.equipment.inventory).toHaveLength(ABYSS_EQUIP_RULES.bagMax);
  });

  it('윤회 트리 2종(상자·상인, 포털)을 윤회의 정수로 강화할 수 있다', () => {
    const p = { ...defaultAbyss(), rebirthEssence: 500 };
    for (const key of ['chestNpcRateLevel', 'portalRateLevel']) {
      expect(ABYSS_UPGRADES[key].locked).toBeFalsy();
      const r = applyAbyssHubCommand(p, buyUpgrade(key));
      expect(r.ok).toBe(true);
      expect(r.profile.upgrades[key]).toBe(1);
    }
    expect(applyAbyssHubCommand(p, buyUpgrade('petSlots')).ok).toBe(true); // 5C에서 열림
  });
});

describe('세이브 v5 호환과 cleanAbyssEquipment', () => {
  it('5A 모양의 v5 세이브(장비 비어 있음, nextEquipId 없음)를 그대로 읽는다', () => {
    const fiveA = { ...defaultAbyss(), level: 7, essence: 33 };
    delete fiveA.nextEquipId;
    const backend = { getItem: () => JSON.stringify({ version: 5, data: { abyss: fiveA, materials: { rockShard: 2 } } }), setItem() {}, removeItem() {} };
    const save = new SaveStorage(backend);
    const a = cleanAbyss(save.get('abyss')); // 씬은 불러온 기록을 cleanAbyss로 읽는다
    expect(a).toMatchObject({ level: 7, essence: 33, nextEquipId: 1 });
    expect(a.equipment).toEqual({ weapon: null, charm: null, enchant: null, armor: null, inventory: [] });
    expect(save.get('materials')).toEqual({ rockShard: 2 });
  });

  it('nextEquipId가 없으면 가방의 가장 큰 uid 다음으로 맞춘다', () => {
    const it7 = { ...item(), uid: 7 };
    const a = cleanAbyss({ ...defaultAbyss(), nextEquipId: undefined, equipment: { weapon: 7, inventory: [it7] } });
    expect(a.nextEquipId).toBe(8);
    expect(a.equipment.weapon).toBe(7);
  });

  it('모르는 장비·같은 uid·없는 uid 장착·칸이 맞지 않는 장착·두 칸 중복 장착을 정리한다', () => {
    const weapon = { ...item(), uid: 1 };
    const charm = { ...rollAbyssEquipment(createRng(1), { tier: 2, base: 'ironWard' }), uid: 2 };
    const clean = cleanAbyssEquipment({
      weapon: 2, // 부적을 무기 칸에
      charm: 2,
      enchant: 99, // 없는 uid
      inventory: [weapon, charm, { ...weapon }, { uid: 3, base: 'laserSword', tier: 2 }, { uid: 4, base: 'goldLump', tier: 9 }, 'x', null],
    });
    expect(clean.inventory.map((it) => it.uid)).toEqual([1, 2]);
    expect(clean).toMatchObject({ weapon: null, charm: 2, enchant: null });
    expect(cleanAbyssEquipment(null)).toEqual({ weapon: null, charm: null, enchant: null, armor: null, inventory: [] });
    const dupe = cleanAbyssEquipment({ weapon: 1, charm: 1, inventory: [weapon] });
    expect(dupe).toMatchObject({ weapon: 1, charm: null });
    // 장착 효과도 정리된 기준
    expect(equipmentBonus(clean).points.hp).toBe(charm.stats.hp);
  });
});

// ── 보물 상자 ──────────────────────────────────────────

describe('보물 상자 3등급', () => {
  const chestAt = (s, tier, dx = 1) => {
    const h = s.hero;
    const o = { id: `t-${tier}`, kind: 'chest', tier, x: Math.round(h.x) + dx, y: Math.round(h.y), opened: false };
    s.map.set(o.x, o.y, T.empty);
    s.objects.push(o);
    return o;
  };

  it('[F]로 열면 보상이 나오고 다시 열리지 않는다', () => {
    const s = freshState();
    const o = chestAt(s, 'normal');
    expect(s.nearbyInteractable()).toBe(o);
    expect(s.applyCommand(interact())).toMatchObject({ ok: true, kind: 'chest' });
    expect(o.opened).toBe(true);
    const ev = s.drainEvents();
    expect(ev.filter((e) => e.type === 'chestOpened')).toHaveLength(1);
    expect(s.loot.essence).toBeGreaterThan(0);
    expect(Object.values(s.loot.materials).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    expect(s.loot.equipment.length + s.loot.gems.length).toBe(0); // 6Y 일반 상자는 재료만
    // 두 번째는 없다
    expect(s.nearbyInteractable()).toBe(null);
    expect(s.applyCommand(interact()).ok).toBe(false);
    expect(s._openChest(o)).toBe(false);
    expect(eventsOf(s, 'chestOpened')).toHaveLength(0);
  });

  it('금색 상자는 고급~에픽 장비 또는 T3 이상 젬 확정, 심연 상자는 에픽~전설 장비 확정', () => {
    for (let i = 0; i < 20; i++) {
      const s = new AbyssState({ profile: defaultAbyss(), seed: 100 + i });
      s.objects = [];
      const g = chestAt(s, 'golden');
      s._openChest(g);
      const tiers = () => s.loot.equipment.map((uid) => s.profile.equipment.inventory.find((it) => it.uid === uid).tier);
      const got = tiers(); // 확정 장비 뒤에 심연 방어구가 덤으로 붙을 수 있다 (7E-1)
      if (!got.length) expect(s.loot.gems[0].tier).toBeGreaterThanOrEqual(3);
      const a = chestAt(s, 'abyss', -1);
      s._openChest(a);
      expect(tiers().length).toBeGreaterThan(got.length);
      expect(Math.max(...tiers().slice(got.length))).toBeGreaterThanOrEqual(3);
    }
  });

  it('몸이 닿으면 저절로 열리고, 채굴·스킬 피해로는 부서지지 않는다', () => {
    const s = freshState();
    const o = chestAt(s, 'normal', 3);
    // 상자 칸을 때려도 아무 일 없다
    expect(s.map.damage(o.x, o.y, 9999)).toBe(null);
    s._hitTilesWhere(o.x, o.y, 2, () => true, 9999);
    s._explode(o.x, o.y, 2, 999, 999, 'fire');
    expect(o.opened).toBe(false);
    expect(s.objects).toContain(o);
    s.hero.x = o.x - 0.5;
    s.hero.y = o.y;
    s._afterMove();
    expect(o.opened).toBe(true);
  });

  it('지도 생성: 상자가 청크에 놓이고, 깊을수록 금색 비율이 조금 오른다', () => {
    const map = new AbyssMap(9, { chestRateMul: 2 });
    const chests = [];
    for (let i = 0; i < 12; i++) chests.push(...map.objectsIn(i).filter((o) => o.kind === 'chest'));
    expect(chests.length).toBeGreaterThan(5);
    for (const c of chests) expect(map.isSolid(c.x, c.y)).toBe(false);
    const rare = (y) => {
      const rng = createRng(5);
      let n = 0;
      for (let i = 0; i < 2000; i++) if (rollChestTier(rng, y) !== 'normal') n++;
      return n;
    };
    expect(rare(250)).toBeGreaterThan(rare(0) * 1.2);
  });
});

// ── 떠돌이 상인 ────────────────────────────────────────

describe('떠돌이 상인과 정수 장부', () => {
  const shopState = (profileEssence = 100) => {
    const s = freshState({ ...defaultAbyss(), essence: profileEssence });
    const h = s.hero;
    const o = { id: 'merchant-t', kind: 'merchant', x: Math.round(h.x) + 1, y: Math.round(h.y), stock: s._rollStock(3, 40) };
    s.objects.push(o);
    return { s, o };
  };

  it('만남마다 4~6종 (장비 2~3, 젬 1~2, 소모품 1~2)', () => {
    for (let i = 0; i < 30; i++) {
      const s = freshState();
      const stock = s._rollStock(i, 30 + i);
      expect(stock.length).toBeGreaterThanOrEqual(4);
      expect(stock.length).toBeLessThanOrEqual(6);
      const n = (k) => stock.filter((e) => e.kind === k).length;
      expect(n('equip')).toBeGreaterThanOrEqual(ABYSS_MERCHANT.stock.equip[0]);
      expect(n('equip')).toBeLessThanOrEqual(ABYSS_MERCHANT.stock.equip[1]);
      expect(n('gem')).toBeGreaterThanOrEqual(1);
      expect(n('consumable')).toBeGreaterThanOrEqual(1);
      const slots = stock.filter((e) => e.kind === 'equip').map((e) => e.item.slot);
      expect(new Set(slots).size).toBe(slots.length);
      for (const e of stock) expect(e.price).toBeGreaterThan(0);
    }
  });

  it('상점을 열면 탐사 틱이 멈춘다', () => {
    const { s } = shopState();
    expect(s.applyCommand(interact())).toMatchObject({ ok: true, kind: 'merchant' });
    const t = s.timeMs;
    s.update(2000);
    expect(s.timeMs).toBe(t);
    expect(s.applyCommand(closeShop()).ok).toBe(true);
    s.update(100);
    expect(s.timeMs).toBeGreaterThan(t);
  });

  it('이번 판 정수를 먼저 쓰고 모자라면 보유 정수를 쓴다. 부족하면 거부하고 아무것도 바뀌지 않는다', () => {
    const { s, o } = shopState(100);
    s.loot.essence = 10;
    s.applyCommand(interact());
    o.stock[0].price = 30;
    const r = s.applyCommand(buyItem(0));
    expect(r.ok).toBe(true);
    expect(s.loot.essence).toBe(0);
    expect(s.profile.essence).toBe(80);
    expect(s.ledger).toMatchObject({ spentRunEssence: 10, spentProfileEssence: 20 });
    expect(s.applyCommand(buyItem(0))).toMatchObject({ ok: false }); // 이미 판 상품
    o.stock[1].price = 81;
    const before = { loot: s.loot.essence, profile: s.profile.essence, inv: s.profile.equipment.inventory.length };
    expect(s.applyCommand(buyItem(1))).toMatchObject({ ok: false, reason: '심연의 정수가 부족합니다' });
    expect({ loot: s.loot.essence, profile: s.profile.essence, inv: s.profile.equipment.inventory.length }).toEqual(before);
    expect(o.stock[1].sold).toBe(false);
  });

  it('산 장비·젬은 바로 영구 기록에 들어가고, 죽어도 복사되거나 음수가 되지 않는다', () => {
    const { s, o } = shopState(50);
    s.loot.essence = 40;
    s.applyCommand(interact());
    const eq = o.stock.findIndex((e) => e.kind === 'equip');
    const gem = o.stock.findIndex((e) => e.kind === 'gem');
    o.stock[eq].price = 30;
    o.stock[gem].price = 30;
    const gems0 = s.profile.gems.length;
    expect(s.applyCommand(buyItem(eq)).ok).toBe(true);
    expect(s.applyCommand(buyItem(gem)).ok).toBe(true);
    expect(s.loot.essence).toBe(0);
    expect(s.profile.essence).toBe(30);
    expect(s.profile.gems).toHaveLength(gems0 + 1);
    expect(s.profile.equipment.inventory).toHaveLength(1);
    // 쓰러져 정산: 낸 정수는 돌아오지 않고, 산 것은 한 번만 남는다
    const settled = settleRun(s.profile, {}, { ...s.summary(), outcome: 'dead' });
    expect(settled.profile.essence).toBe(30);
    expect(settled.profile.equipment.inventory).toHaveLength(1);
    expect(settled.profile.gems).toHaveLength(gems0 + 1);
    expect(settled.kept.essence).toBe(0);
    // 이번 판 정수가 남아 있으면 그 10%만 잃는다
    s.loot.essence = 20;
    const again = settleRun(s.profile, {}, { ...s.summary(), outcome: 'dead' });
    expect(again.profile.essence).toBe(30 + 18);
  });

  it('소모품: 치유 물약은 체력을 채우고, 탐광 등불은 이번 판 시야·채굴력을 올린다', () => {
    const { s, o } = shopState(500);
    s.applyCommand(interact());
    o.stock.push({ kind: 'consumable', id: 'healPotion', price: 1, sold: false }, { kind: 'consumable', id: 'minerLantern', price: 1, sold: false });
    s.hero.hp = 5;
    s.applyCommand(buyItem(o.stock.length - 2));
    expect(s.hero.hp).toBe(s.hero.maxHp);
    const vision = s.stats.vision;
    const mining = s.stats.mining;
    s.applyCommand(buyItem(o.stock.length - 1));
    expect(s.stats.vision).toBeCloseTo(vision + 2);
    expect(s.stats.mining).toBeCloseTo(mining * 1.25);
  });

  it('지도 생성: 상인은 3×3 빈 동굴 가운데에 서고, 한 판에 최대 2명', () => {
    let found = 0;
    for (let seed = 1; seed < 40; seed++) {
      const map = new AbyssMap(seed, { chestRateMul: 3 });
      let n = 0;
      for (let i = 0; i < 10; i++) {
        for (const o of map.objectsIn(i).filter((x) => x.kind === 'merchant')) {
          n++;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) expect(map.isSolid(o.x + dx, o.y + dy)).toBe(false);
          expect(o.y).toBeGreaterThanOrEqual(ABYSS_MERCHANT.fromDepth);
        }
      }
      expect(n).toBeLessThanOrEqual(ABYSS_MERCHANT.maxPerRun);
      found += n;
    }
    expect(found).toBeGreaterThan(0);
  });

  it('탐사 중 장비 장착·분해 명령', () => {
    const s = freshState();
    const uid = addEquipment(s.profile, item({ stats: { atk: 20 } })).uid;
    const atk = s.stats.atk;
    expect(s.applyCommand(equipInRun(uid)).ok).toBe(true);
    expect(s.stats.atk).toBeCloseTo(atk + 30);
    const other = addEquipment(s.profile, item()).uid;
    const r = s.applyCommand(dismantleInRun(other));
    expect(r.ok).toBe(true);
    expect(s.profile.essence).toBe(r.gained);
  });
});

// ── 차원 포탈과 히든 보스 ─────────────────────────────

describe('차원 포탈', () => {
  const portalsIn = (map, chunks = 14) => {
    const out = [];
    for (let i = 0; i < chunks; i++) out.push(...map.objectsIn(i).filter((o) => o.kind === 'portal'));
    return out;
  };

  it('환생 0회면 생기지 않고, 1회 이상이면 25m 이후 청크당 최대 1기', () => {
    let none = 0;
    let some = 0;
    for (let seed = 1; seed < 20; seed++) {
      none += portalsIn(new AbyssMap(seed, { portals: false, portalRateMul: 5 })).length;
      const map = new AbyssMap(seed, { portals: true, portalRateMul: 2 });
      const list = portalsIn(map);
      some += list.length;
      for (const p of list) {
        expect(p.y).toBeGreaterThanOrEqual(ABYSS_PORTAL.fromDepth);
        expect(map.isSolid(p.x, p.y)).toBe(false);
      }
      for (let i = 0; i < 14; i++) expect(map.objectsIn(i).filter((o) => o.kind === 'portal').length).toBeLessThanOrEqual(1);
    }
    expect(none).toBe(0);
    expect(some).toBeGreaterThan(5);
    // AbyssState는 프로필의 환생 횟수로 켠다
    expect(new AbyssState({ profile: defaultAbyss(), seed: 1 }).map.opts.portals).toBe(false);
    expect(new AbyssState({ profile: { ...defaultAbyss(), rebirthCount: 1 }, seed: 1 }).map.opts.portals).toBe(true);
  });

  const portalState = (rebirthCount = 1, depth = 60) => {
    const s = freshState({ ...defaultAbyss(), rebirthCount });
    const h = s.hero;
    const o = { id: 'portal-t', kind: 'portal', x: Math.round(h.x) + 1, y: Math.round(h.y), depth, used: false };
    s.map.clearArea(o.x, o.y, 1, 1);
    s.objects.push(o);
    return { s, o };
  };

  it('[F]는 확인만 묻고, 진입하면 돌아올 열린 칸과 사용 완료를 기록한 뒤 아레나로 바뀐다', () => {
    const { s, o } = portalState();
    expect(s.applyCommand(interact())).toMatchObject({ ok: true, kind: 'portal', needConfirm: true });
    expect(s.dimension).toBe(null);
    expect(s.applyCommand(enterPortal()).ok).toBe(true);
    expect(o.used).toBe(true);
    expect(s.map).toBeInstanceOf(DimensionArena);
    expect(s.dimension.mainMap.isSolid(s.dimension.returnX, s.dimension.returnY)).toBe(false);
    expect(s.depth).toBe(60);
    expect(s.boss).toMatchObject({ boss: true, hidden: true });
    expect(s.map.isFloor(Math.round(s.hero.x), Math.round(s.hero.y))).toBe(true);
    expect(eventsOf(s, 'portalEnter')).toHaveLength(1);
  });

  it('후퇴 포탈로 언제든 돌아오고, 쓴 포탈과 1.2초 대기로 다시 빨려 들지 않는다', () => {
    const { s, o } = portalState();
    s.applyCommand(interact());
    s.applyCommand(enterPortal());
    const back = { x: s.dimension.returnX, y: s.dimension.returnY };
    const retreat = s.dimension.objects.find((x) => x.kind === 'retreat');
    s.hero.x = retreat.x;
    s.hero.y = retreat.y + 1;
    expect(s.nearbyInteractable()).toBe(retreat);
    expect(s.applyCommand(interact()).ok).toBe(true);
    expect(s.dimension).toBe(null);
    expect(s.map).toBeInstanceOf(AbyssMap);
    expect({ x: s.hero.x, y: s.hero.y }).toEqual(back);
    expect(s._hitsSolid(s.hero.x, s.hero.y, s.hero.radius)).toBe(false);
    expect(s.portalCdMs).toBe(ABYSS_PORTAL.reenterCooldownMs);
    expect(s.nearbyInteractable()).toBe(null);
    expect(s.applyCommand(enterPortal()).ok).toBe(false);
    for (let i = 0; i < 40; i++) s.tick();
    expect(s.portalCdMs).toBeLessThanOrEqual(0);
    expect(s.nearbyInteractable()).not.toBe(o); // 쓴 포탈은 다시 쓸 수 없다
    expect(s.dimension).toBe(null);
  });

  it('깊이·환생 횟수에 따라 히든 보스 3종이 모두 나온다', () => {
    const seen = new Set();
    for (const rb of [1, 2, 3]) {
      for (const depth of [30, 60, 110]) seen.add(freshState({ ...defaultAbyss(), rebirthCount: rb })._hiddenBossId(depth));
    }
    expect([...seen].sort()).toEqual([...ABYSS_HIDDEN_BOSS_IDS].sort());
  });

  it('환생이 많을수록 히든 보스가 강하다', () => {
    const hp = (rb) => {
      const { s } = portalState(rb);
      s.applyCommand(enterPortal());
      return s.boss.maxHp / s.boss.def.hp;
    };
    expect(hp(3)).toBeGreaterThan(hp(1));
  });

  it.each(ABYSS_HIDDEN_BOSS_IDS)('%s 처치: 정수·원정 보스 재료 확정, 가운데 심연 상자, 복귀 포탈, 원정 재료로 정산', (id) => {
    const { s } = portalState();
    s._hiddenBossId = () => id;
    s.applyCommand(enterPortal());
    expect(s.boss.id).toBe(id);
    // 공격 패턴이 한 번씩 나온다 (6G: 순서는 난수라 넉넉히 돌린다)
    for (const k of Object.keys(s.boss.timers)) s.boss.timers[k] = 0;
    s.hero.hp = s.hero.maxHp = 1e6;
    for (let i = 0; i < 1200; i++) s.tick();
    const types = new Set(s.drainEvents().map((e) => e.type));
    const expected = { voidDevourer: ['bossTelegraph', 'bossVolley'], crystalMirror: ['bossVolley', 'summon'], abyssalSmith: ['chargeTelegraph', 'bossCharge', 'lavaTelegraph', 'lavaZone'] }[id];
    for (const t of expected) expect(types).toContain(t);
    const essence0 = s.loot.essence;
    s.boss.hp = 1;
    s._hitMonster(s.boss, 1e9, s.hero.x, s.hero.y);
    expect(s.boss).toBe(null);
    expect(s.loot.essence).toBeGreaterThan(essence0);
    const mats = s.loot.materials;
    expect((mats.golemCore ?? 0) + (mats.guardianHeart ?? 0)).toBe(1);
    expect(mats.runeExtractor).toBeGreaterThanOrEqual(1);
    expect(mats.runeAbyss).toBeUndefined(); // 6H: 룬은 재료에 섞이지 않는다 (6I: 확률 드롭)
    const chest = s.dimension.objects.find((o) => o.kind === 'chest');
    expect(chest).toMatchObject({ tier: 'abyss', x: s.map.cx, y: s.map.cy });
    expect(s.dimension.objects.find((o) => o.kind === 'exit').active).toBe(true);
    expect(s.monsters).toHaveLength(0);
    // 상자를 열고 복귀 포탈로 나간다
    s.hero.x = chest.x;
    s.hero.y = chest.y;
    s._afterMove();
    expect(chest.opened).toBe(true);
    const exit = s.dimension.objects.find((o) => o.kind === 'exit');
    s.hero.x = exit.x;
    s.hero.y = exit.y;
    s.applyCommand(interact());
    expect(s.dimension).toBe(null);
    expect(s.summary().hiddenBossKills).toBe(1);
    const settled = settleRun(s.profile, { runeExtractor: 2 }, { ...s.summary(), outcome: 'returned' });
    expect(settled.materials.runeExtractor).toBe(2 + s.loot.materials.runeExtractor + (s.loot.banked.runeExtractor ?? 0));
    expect(settled.kept.runes).toEqual(s.loot.runes); // 대장간 가방에는 화면(AbyssScene)이 addForgeLoot로 넣는다
  });

  it('반사 수정이 살아 있으면 수정 거울 군주가 받는 피해가 준다', () => {
    const { s } = portalState();
    s._hiddenBossId = () => 'crystalMirror';
    s.applyCommand(enterPortal());
    const boss = s.boss;
    s._hitMonster(boss, 100, s.hero.x, s.hero.y);
    const plain = boss.maxHp - boss.hp;
    boss.hp = boss.maxHp;
    boss.timers.mirrors = 0;
    stepBoss(s, boss, 5);
    expect(s.monsters.filter((m) => m.def.stationary).length).toBeGreaterThan(0);
    s._hitMonster(boss, 100, s.hero.x, s.hero.y);
    expect(boss.maxHp - boss.hp).toBeLessThan(plain);
  });
});

// ── 몬스터 벽 우회 ─────────────────────────────────────

describe('몬스터 벽 우회 BFS', () => {
  /** ㄱ자 굴: (3,30)→(12,30) 가로, (12,30)→(12,38) 세로. 나머지는 암석 */
  const elbow = () => {
    const s = freshState();
    for (let y = 25; y <= 45; y++) for (let x = 1; x < 28; x++) s.map.set(x, y, T.rock);
    for (let x = 3; x <= 12; x++) s.map.set(x, 30, T.empty);
    for (let y = 30; y <= 38; y++) s.map.set(12, y, T.empty);
    s.hero.x = s.hero.prevX = 12;
    s.hero.y = s.hero.prevY = 38;
    s.hero.hp = s.hero.maxHp = 1e6;
    return s;
  };

  it('꺾인 굴 너머의 영웅에게 길을 찾아 닿는다', () => {
    const s = elbow();
    const m = s._addMonster(ABYSS_MONSTERS.oreSlime, 3, 30, { awake: true, hp: 1e6, maxHp: 1e6 });
    let best = Infinity;
    for (let i = 0; i < 400 && best > 1.3; i++) {
      s.tick();
      best = Math.min(best, Math.hypot(m.x - s.hero.x, m.y - s.hero.y));
    }
    expect(best).toBeLessThanOrEqual(1.3);
    expect(s.findPath(3, 30, 12, 38)).toHaveLength(9 + 8);
  });

  it('직선 추적만 하면 모퉁이에 걸린다 (대조군), 노드 상한을 넘지 않는다', () => {
    const s = elbow();
    const m = s._addMonster(ABYSS_MONSTERS.oreSlime, 3, 30, { awake: true, hp: 1e6, maxHp: 1e6 });
    s._waypoint = () => null;
    for (let i = 0; i < 400; i++) s.tick();
    expect(Math.hypot(m.x - s.hero.x, m.y - s.hero.y)).toBeGreaterThan(3);
    // 막힌 방: 영웅에 닿지 못하면 가장 가까운 칸까지만, 탐색은 80칸 안
    const t = elbow();
    t.map.set(12, 34, T.rock);
    const path = t.findPath(3, 30, 12, 38);
    expect(path.length).toBeGreaterThan(0);
    expect(path.at(-1)).toEqual({ x: 12, y: 33 });
  });
});
