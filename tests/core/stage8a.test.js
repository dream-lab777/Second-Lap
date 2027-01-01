// MVP 8A: 320m 이후 안식처의 미니 이벤트 (모루·나침반·화로·대장장이·보급 상자)와 봉인된 석문
import { describe, expect, it } from 'vitest';
import { buyItem, chooseRefugeEvent, interact } from '../../src/core/abyss/abyssCommands.js';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { AbyssSecrets, secretObjects } from '../../src/core/abyss/abyssSecrets.js';
import { addEquipment, rollAbyssEquipment } from '../../src/core/abyss/abyssEquipment.js';
import { addGem, defaultAbyss, rerollCost } from '../../src/core/abyss/abyssProfile.js';
import { createRng } from '../../src/core/rng.js';
import { ABYSS_BOSSES } from '../../src/data/abyssMonsters.js';
import { ABYSS_INTERACT } from '../../src/data/abyssBalance.js';
import { TICK_MS } from '../../src/data/balance.js';
import { GATE_KEY, REFUGE, REFUGE_SUPPLY, RUNE_FURNACE } from '../../src/data/abyssRefuge.js';
import { TRIAL_SHOP } from '../../src/data/trialShop.js';
import { NPC_NAMES } from '../../src/data/abyssStory.js';
import { drain, goTo, inVillage, place } from './secretHelper.js';

/** 320m 안식처 한가운데에 kind 이벤트를 놓은 판 */
const refuge = (kind, profile = defaultAbyss()) => {
  const { s, v } = inVillage(3, profile);
  s.objects = s.objects.filter((o) => !REFUGE.events.includes(o.kind));
  if (kind && kind !== 'gate') s._placeObject({ id: `${kind}-t`, kind, village: v.id, secret: v.key, secretNo: v.no, x: v.x, y: v.y + 3, depth: v.y + 3, side: v.side });
  if (kind) goTo(s, kind);
  s.drainEvents();
  return { s, v };
};
const talk = (s) => {
  expect(s.applyCommand(interact()).ok).toBe(true);
  return drain(s, 'dialogue')[0];
};
const geared = (essence = 9999) => {
  const p = { ...defaultAbyss(), essence };
  const { uid } = addEquipment(p, rollAbyssEquipment(createRng(5), { depth: 100, tier: 4, slot: 'weapon' }));
  p.equipment.weapon = uid;
  return { p, item: p.equipment.inventory.find((it) => it.uid === uid) };
};

describe('8A 안식처 배치', () => {
  it('이름 있는 마을에는 없고, 320m부터는 서로 다른 이벤트 두 가지와 석문이 선다', () => {
    const seen = new Set();
    for (let seed = 1; seed <= 60; seed++) {
      const secrets = new AbyssSecrets(seed);
      for (const n of [0, 1, 2]) expect(secretObjects(secrets.at(n)).some((o) => o.kind === 'gate' || REFUGE.events.includes(o.kind))).toBe(false);
      const s = secrets.at(3 + (seed % 4));
      expect(new Set(s.events).size).toBe(REFUGE.perVillage);
      s.events.forEach((k) => seen.add(k));
      const list = secretObjects(s);
      expect(list.filter((o) => o.kind === 'gate')).toHaveLength(1);
      // 물건끼리 [F]가 헷갈리지 않게 떨어져 있고 모두 마을 안이다
      for (const a of list) {
        expect(a.x >= s.x0 && a.x <= s.x1 && a.y >= s.top && a.y <= s.top + 8, a.id).toBe(true);
        for (const b of list) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id} ${b.id}`).toBeGreaterThan(ABYSS_INTERACT.reach);
      }
    }
    expect([...seen].sort()).toEqual([...REFUGE.events].sort());
    for (const k of [...REFUGE.events, ...REFUGE.resting, 'gate']) expect(NPC_NAMES[k], k).toBeTruthy();
  });
});

describe('8A 미니 이벤트', () => {
  it('고대 룬 모루: 거점의 절반 값으로 장착 장비 접사를 다시 굴리고 한 번만 쓴다', () => {
    const { p, item } = geared();
    const { s } = refuge('anvil', p);
    const cost = Math.ceil(rerollCost(item) / 2);
    const e = talk(s);
    expect(e.choices).toEqual([{ id: String(item.uid), cost, off: false }]);
    const before = JSON.stringify(item.affixes);
    const have = s.availableEssence;
    expect(s.applyCommand(chooseRefugeEvent(item.uid)).ok).toBe(true);
    expect(s.availableEssence).toBe(have - cost);
    const live = s.profile.equipment.inventory.find((it) => it.uid === item.uid);
    expect(JSON.stringify(live.affixes)).not.toBe(before);
    const events = s.drainEvents();
    expect(events.map((x) => x.type)).toEqual(expect.arrayContaining(['refugeForged', 'secretBanked', 'dialogue']));
    expect(JSON.stringify(events.find((x) => x.rerolled).rerolled.before)).toBe(before);
    expect(s.applyCommand(chooseRefugeEvent(item.uid)).ok).toBe(false);
  });

  it('모루: 정수가 모자라거나 올릴 장비가 없으면 바뀌지 않고 모루도 남는다', () => {
    const { p, item } = geared(0);
    const { s } = refuge('anvil', p);
    expect(talk(s).choices[0].off).toBe(true);
    expect(s.applyCommand(chooseRefugeEvent(item.uid)).ok).toBe(false);
    expect(s.nearbyInteractable().kind).toBe('anvil');
    const off = geared().p;
    off.equipment.weapon = null; // 가방에만 있는 장비는 올릴 수 없다
    const bare = refuge('anvil', off).s;
    expect(talk(bare).choices).toBeUndefined();
    expect(bare.nearbyInteractable().kind).toBe('anvil');
  });

  it('나침반 제단: 다음 깨진 틈의 깊이와 좌우를 바르게 알려 준다', () => {
    const { s, v } = refuge('compass');
    const next = s.map.secrets.at(v.no + 1);
    const e = talk(s);
    expect(s.needle).toEqual({ key: 'beyond-420', no: 4, from: 400, to: 450, side: next.side });
    expect(e.pages[0][1]).toBe(`다음 깨진 틈은 400~450m 사이, ${next.side < 0 ? '왼쪽' : '오른쪽'} 벽에 있다.`);
    expect(s.nearbyInteractable()?.kind).not.toBe('compass');
  });

  it('룬 화로: 낀 젬 가운데 가장 어린 하나만 자란다. 낀 젬이 없으면 쓰이지 않는다', () => {
    const p = defaultAbyss();
    p.gems = [];
    addGem(p, 'cleave', 1, 5);
    addGem(p, 'cleave', 1, 1);
    p.skillBoard.sockets = [p.gems[0].uid, p.gems[1].uid, null, null, null, null];
    const { s } = refuge('furnace', p);
    expect(talk(s).tempered.exp).toBe(RUNE_FURNACE.exp);
    s.update(TICK_MS);
    const [old, young] = s.profile.gems;
    expect(old.level).toBe(5);
    expect(old.exp).toBeLessThan(RUNE_FURNACE.exp / 10); // 틈을 캐며 얻은 몫뿐
    expect(young.level).toBeGreaterThan(1);
    const q = defaultAbyss();
    q.skillBoard.sockets = Array(6).fill(null);
    const none = refuge('furnace', q).s;
    expect(talk(none).tempered).toBeUndefined();
    expect(none.nearbyInteractable().kind).toBe('furnace');
  });

  it('보급 상자: 체력 60%와 이번 탐사 시야 +1.5칸, 한 번만', () => {
    const { s } = refuge('supply');
    s.hero.hp = 1;
    const { vision } = s.stats;
    talk(s);
    expect(s.hero.hp).toBe(1 + Math.round(s.hero.maxHp * REFUGE_SUPPLY.heal));
    expect(s.stats.vision).toBeCloseTo(vision + REFUGE_SUPPLY.visionAdd);
    expect(s.nearbyInteractable()?.kind).not.toBe('supply');
  });

  it('떠돌이 대장장이: 강화 촉매는 바로 적립되고 열쇠는 이번 탐사에 쓴다', () => {
    const { s } = refuge('smith', { ...defaultAbyss(), essence: 99999 });
    expect(s.applyCommand(interact())).toMatchObject({ ok: true, kind: 'smith' });
    const stock = s.shopStock;
    expect(stock.map((e) => e.kind)).toEqual(['bundle', 'material', 'material', 'gateKey']);
    expect(stock[1].id).not.toBe(stock[2].id);
    expect(s.applyCommand(buyItem(0)).ok).toBe(true);
    expect(s.loot.banked).toMatchObject(TRIAL_SHOP.catalyst.give.materials);
    expect(s.applyCommand(buyItem(3)).ok).toBe(true);
    expect(s.gateKeys).toBe(1);
    expect(s.applyCommand(buyItem(3)).ok).toBe(false);
  });
});

describe('8A 봉인된 석문', () => {
  it('열쇠가 없으면 단서만 말하고 열리지 않는다', () => {
    const { s } = refuge('gate');
    expect(talk(s).choices).toBeUndefined();
    expect(s.applyCommand(chooseRefugeEvent('chest')).ok).toBe(false);
    expect(s.nearbyInteractable().kind).toBe('gate');
  });

  it('심연 상자를 고르면 열쇠를 쓰고 상자 보상을 받는다', () => {
    const { s } = refuge('gate');
    s.gateKeys = 1;
    expect(talk(s).choices).toEqual([{ id: 'boss', off: true }, { id: 'chest', off: false }]);
    expect(s.applyCommand(chooseRefugeEvent('boss')).ok).toBe(false); // 환생 전
    const bag = s.profile.equipment.inventory.length;
    expect(s.applyCommand(chooseRefugeEvent('chest')).ok).toBe(true);
    expect(s.gateKeys).toBe(0);
    expect(drain(s, 'chestOpened')).toMatchObject([{ tier: 'abyss' }]);
    expect(s.profile.equipment.inventory.length).toBe(bag + 1);
    expect(s.nearbyInteractable()?.kind).not.toBe('gate');
  });

  it('환생했으면 히든 보스 석실로 들어가고, 나오면 석문 앞 마을로 돌아온다', () => {
    const { s, v } = refuge('gate', { ...defaultAbyss(), rebirthCount: 2 });
    s.gateKeys = 1;
    talk(s);
    expect(s.applyCommand(chooseRefugeEvent('boss')).ok).toBe(true);
    expect(s.dimension.bossId).toBeTruthy();
    expect(s.boss.hidden).toBe(true);
    s._leaveDimension();
    s.update(TICK_MS);
    expect(s.dimension).toBeNull();
    expect(s.village).toBe(v.key);
  });

  it('열쇠는 300m부터의 문지기만 절반쯤 떨어뜨리고 세이브에는 남지 않는다', () => {
    const def = Object.values(ABYSS_BOSSES)[0];
    const keys = (gateY) => {
      let n = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const s = new AbyssState({ profile: defaultAbyss(), seed });
        place(s, 0, 5);
        s.map.secrets.chosen = 3; // 320m 안식처가 있는 탐사
        s.map.openGate = () => {};
        s._bossDown(s._addMonster(def, 5, 5, { boss: true, act: 1, gateY }));
        expect(s.profile).not.toHaveProperty('gateKeys');
        n += s.gateKeys;
      }
      return n;
    };
    expect(keys(GATE_KEY.fromDepth - 50)).toBe(0);
    const got = keys(GATE_KEY.fromDepth);
    expect(got).toBeGreaterThan(15);
    expect(got).toBeLessThan(45);
  });
});
