// 6S 아이템 창: 종합 비교 ▲, 약한 장비 분해, 48도트 그림
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { WEAPONS } from '../../src/data/weapons.js';
import { RECIPES } from '../../src/data/forge.js';
import { MasteryTracker } from '../../src/core/MasteryTracker.js';
import { HERO, addGear, addRune, applyForgeCommand, defaultForge, findItem } from '../../src/core/forgeLogic.js';
import { dismantleItems } from '../../src/core/commands.js';
import { betterAbyss, betterGear, gearScore, weakAbyssGear, weakGear } from '../../src/core/gearScore.js';
import { applyAbyssHubCommand, cleanAbyss, dismantleAbyssItems } from '../../src/core/abyss/abyssProfile.js';
import { dismantleValue } from '../../src/core/abyss/abyssEquipment.js';

const SWORD = 'w_sword_rockShard_miteJaw';
const modelOf = (forge = defaultForge(), abyss = cleanAbyss(null)) => ({ forge, abyss, mastery: new MasteryTracker({}) });
const add = (model, recipe, rarity = 1, level = 0, sockets = 1) => Object.assign(addGear(model.forge, { recipe, rarity, sockets }).item, { level });

describe('6S 종합 비교 ▲', () => {
  it('같은 장비면 희귀도나 강화가 높은 쪽만 좋다고 본다. 똑같은 장비에는 뜨지 않는다', () => {
    const m = modelOf();
    const worn = add(m, SWORD, 2);
    m.forge.equipped.sword.weapon = worn.id;
    const [same, low, high, strong] = [add(m, SWORD, 2), add(m, SWORD, 1), add(m, SWORD, 3), add(m, SWORD, 2, 3)];
    const up = betterGear(m, 'sword', 'weapon');
    expect([same, low, high, strong].map((it) => up.has(it))).toEqual([false, false, true, true]);
    expect(up.has(worn)).toBe(false);
  });

  it('박힌 룬도 비교에 들어간다', () => {
    const m = modelOf();
    m.forge.equipped.sword.weapon = add(m, SWORD).id;
    const runed = add(m, SWORD);
    expect(betterGear(m, 'sword', 'weapon').has(runed)).toBe(false);
    runed.sockets[0] = addRune(m.forge, 'runeIron', 5, 10).rune;
    expect(betterGear(m, 'sword', 'weapon').has(runed)).toBe(true);
  });

  it('빈 칸에는 가장 좋은 하나만, 다른 병종이 낀 장비에는 뜨지 않는다', () => {
    const m = modelOf();
    add(m, 'charmEmber', 1);
    const top = add(m, 'charmEmber', 3);
    expect([...betterGear(m, 'sword', 'charm')]).toEqual([top]);
    m.forge.equipped.mage.charm = top.id;
    expect(betterGear(m, 'sword', 'charm').has(top)).toBe(false);
  });

  it('모든 원정 장비는 빈 칸보다 점수가 높고, 희귀도가 오르면 점수도 오른다', () => {
    for (const r of Object.values(RECIPES)) {
      const m = modelOf();
      const who = r.frame ?? 'sword';
      const scores = [null, 1, 2, 3, 4].map((rarity) => gearScore(m, who, r.slot ?? r.kind, rarity && add(m, r.id, rarity)));
      for (let i = 1; i < scores.length; i++) expect(scores[i], `${r.id} ${i}`).toBeGreaterThan(scores[i - 1]);
    }
  });
});

describe('6S 약한 장비 분해', () => {
  it('더 약한 것만 고른다: 장착·강화·룬·▲·키우면 더 좋은 것은 남긴다', () => {
    const m = modelOf();
    m.forge.equipped.sword.weapon = add(m, SWORD, 2, 6).id;
    const weak = add(m, SWORD, 1);
    const later = add(m, SWORD, 4); // 지금은 +6 고급보다 약해도 같은 강화면 낫다
    const raised = add(m, SWORD, 1, 1);
    const runed = add(m, SWORD, 1);
    runed.sockets[0] = addRune(m.forge, 'runeIron').rune;
    expect(weakGear(m).map((it) => it.id)).toEqual([weak.id]);
    expect([later, raised, runed].every((it) => findItem(m.forge, it.id))).toBe(true);
  });

  it('부적·방어구는 넷(방어구는 영웅까지 다섯) 모두에게 견주고, 빈 칸 수만큼 좋은 것을 남긴다', () => {
    const m = modelOf();
    for (let i = 0; i < 7; i++) add(m, 'charmEmber', 1);
    expect(weakGear(m)).toHaveLength(3);
    for (let i = 0; i < 7; i++) add(m, 'armor_quarry_plate', 1);
    expect(weakGear(m)).toHaveLength(3 + 2);
    for (const id of Object.keys(WEAPONS)) m.forge.equipped[id].charm = add(m, 'charmEmber', 2).id;
    expect(weakGear(m).filter((it) => it.recipe === 'charmEmber')).toHaveLength(7);
    expect(m.forge.equipped[HERO].armor).toBeNull();
  });

  it('고른 것만 분해하고 재료를 돌려준다. 장착·강화한 장비는 목록에 섞여 있어도 남는다', () => {
    const m = modelOf();
    const worn = add(m, SWORD);
    m.forge.equipped.sword.weapon = worn.id;
    const [a, b, raised] = [add(m, SWORD), add(m, SWORD), add(m, SWORD, 1, 2)];
    const r = applyForgeCommand({ forge: m.forge, materials: {} }, dismantleItems([worn.id, a.id, raised.id]), () => 0);
    expect(r.ok).toBe(true);
    expect(r.event.count).toBe(1);
    expect(r.forge.items.map((it) => it.id)).toEqual([worn.id, b.id, raised.id]);
    expect(Object.values(r.materials).reduce((x, y) => x + y, 0)).toBeGreaterThan(0);
    expect(applyForgeCommand({ forge: m.forge, materials: {} }, dismantleItems([]), () => 0).ok).toBe(false);
  });

  it('심연 장비: 장착·잠금·▲·더 높은 등급은 남기고 나머지를 정수로 바꾼다', () => {
    const gear = (uid, tier, atk, extra = {}) => ({ uid, base: 'voidEdge', slot: 'weapon', tier, depth: 10, stats: { atk }, affixes: {}, ...extra });
    const abyss = cleanAbyss(null);
    abyss.equipment.inventory = [gear(1, 2, 8), gear(2, 1, 5), gear(3, 1, 5, { locked: true }), gear(4, 2, 12), gear(5, 3, 6)];
    abyss.equipment.weapon = 1;
    expect([...betterAbyss(abyss, 'weapon')].map((it) => it.uid)).toEqual([4]);
    expect(weakAbyssGear(abyss).map((it) => it.uid)).toEqual([2]);
    const r = applyAbyssHubCommand(abyss, dismantleAbyssItems([1, 2, 3]));
    expect(r).toMatchObject({ ok: true, count: 1, gained: dismantleValue(gear(2, 1, 5)) });
    expect(r.profile.equipment.inventory.map((it) => it.uid)).toEqual([1, 3, 4, 5]);
    expect(applyAbyssHubCommand(abyss, dismantleAbyssItems([1, 3])).ok).toBe(false);
  });
});

describe('6S 아이템 그림', () => {
  const PUBLIC = new URL('../../public/assets/', import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', PUBLIC), 'utf8'));

  it('무기·방어구·부적·룬·드롭은 모두 48×48이고 반투명 도트가 없고 색이 많지 않다', async () => {
    const list = ['weapons', 'variants', 'armors', 'trinkets', 'runes', 'drops'].flatMap((g) => Object.values(manifest[g]));
    await Promise.all(list.map(async ({ url }) => {
      const { data, info } = await sharp(readFileSync(new URL(url.split('?')[0], PUBLIC))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      expect([info.width, info.height], url).toEqual([48, 48]);
      const colors = new Set();
      let soft = 0; // 반투명 도트 수. 도트마다 expect를 부르면 느린 CI에서 시간 제한을 넘는다
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] % 255) soft++;
        if (data[i + 3]) colors.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
      }
      expect(soft, url).toBe(0);
      expect(colors.size, url).toBeLessThanOrEqual(80); // 24색 + 눌러 만든 외곽선 + 장식
    }));
  });
});
