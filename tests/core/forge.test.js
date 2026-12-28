import { describe, it, expect } from 'vitest';
import {
  WEAPON_RECIPES, CHARM_RECIPES, RECIPES, ENHANCE, weaponRecipeId,
} from '../../src/data/forge.js';
import { RUNES } from '../../src/data/runes.js';
import { GEAR_RARITIES } from '../../src/data/gearDrops.js';
import { rollGear } from '../../src/core/gearDrops.js';
import { MATERIALS, DROPS } from '../../src/data/materials.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { STAGES, DEFAULT_STAGE } from '../../src/data/stages.js';
import {
  defaultForge, cleanForge, applyForgeCommand, enhanceChance, enhanceCost, dismantleRefund,
  dismantleRunes, itemVfxTier, itemMods, runeMods, formatRuneEffect, buildEquipment, findItem, addGear, addRune,
} from '../../src/core/forgeLogic.js';
import {
  enhanceItem, socketRune, extractRune, dismantleItem, equipItem, unequipItem,
} from '../../src/core/commands.js';
import { calcUnitStats } from '../../src/core/statCalculator.js';
import { SaveStorage, SAVE_VERSION } from '../../src/core/saveStorage.js';
import { GameState } from '../../src/core/GameState.js';
import { createRng } from '../../src/core/rng.js';
import { ELEMENTS } from '../../src/data/elements.js';

const P = ELEMENTS.physical.damageMul; // 6B: 무기 미장착 = 물리

/** 정해 둔 값을 차례로 돌려주는 가짜 난수 (끝나면 0.5) */
const seq = (...values) => () => (values.length ? values.shift() : 0.5);
const rich = () => Object.fromEntries(Object.keys(MATERIALS).map((id) => [id, 500]));
const fakeBackend = (initial = null) => {
  let text = initial;
  return { getItem: () => text, setItem: (_, value) => { text = value; } };
};

/** 명령을 적용하고 성공해야 한다 */
function run(meta, command, rng = seq()) {
  const result = applyForgeCommand(meta, command, rng);
  expect(result.ok, result.reason).toBe(true);
  return result;
}

const NORMAL = weaponRecipeId('pickaxe', 'iceCrystal', 'beetleShell');
const BOSS = weaponRecipeId('hammer', 'obsidian', 'guardianHeart');

/** 무기 하나와 룬 12종(1등급 하나씩)을 가진 상태 */
function withItem(recipe = NORMAL, sockets = 3, rarity = 1) {
  const forge = defaultForge();
  const { item } = addGear(forge, { recipe, rarity, sockets });
  for (const id of Object.keys(RUNES)) addRune(forge, id);
  return { meta: { forge, materials: rich() }, item };
}
const next = (r) => ({ forge: r.forge, materials: r.materials });
const uidOf = (meta, id) => meta.forge.runes.find((r) => r.id === id).uid;
const rune = (id, tier = 1, level = 1) => ({ uid: 1, id, tier, level, exp: 0 });

describe('대장간 데이터', () => {
  it('무기는 틀 4 × 주재료 4 × 부산물 4 = 64종이고 이름·id가 겹치지 않는다', () => {
    const list = Object.values(WEAPON_RECIPES);
    expect(list).toHaveLength(64);
    expect(new Set(list.map((r) => r.name)).size).toBe(64);
    expect(WEAPON_RECIPES[NORMAL].name).toBe('빙결 갑각 곡괭이');
    expect(WEAPON_RECIPES[BOSS].name).toBe('흑요석 수호자의 망치');
    for (const r of list) {
      expect(WEAPONS[r.frame]).toBeDefined();
      expect(r.hint.length).toBeGreaterThan(10);
    }
  });

  it('장비 기준 재료(분해·강화 계산용): 일반 부산물은 주재료 6 + 부산물 3, 보스 부산물은 주재료 10 + 1', () => {
    expect(WEAPON_RECIPES[NORMAL].cost).toEqual({ iceCrystal: 6, beetleShell: 3 });
    expect(WEAPON_RECIPES[BOSS].cost).toEqual({ obsidian: 10, guardianHeart: 1 });
  });

  it('부적·인챈트는 10종이고 비용 재료는 모두 실제 재료다', () => {
    expect(Object.keys(CHARM_RECIPES)).toHaveLength(10);
    for (const c of Object.values(CHARM_RECIPES)) {
      for (const id of Object.keys(c.cost)) expect(MATERIALS[id]).toBeDefined();
      expect(c.slot).toBe('charm');
    }
  });

  it('룬 12종 모두 장착 효과가 있고, 룬은 더 이상 재료가 아니다 (6H)', () => {
    expect(Object.keys(RUNES)).toHaveLength(12);
    for (const [id, def] of Object.entries(RUNES)) {
      expect(Object.keys(def.mods).length, id).toBeGreaterThan(0);
      expect(MATERIALS[id]).toBeUndefined();
    }
  });
});

describe('재료 드롭 보정 (4단계)', () => {
  it('룬 추출석: 보스 처치 확정, 보스 없는 스테이지 클리어 15%', () => {
    for (const boss of ['golem', 'guardian']) {
      expect(DROPS.monsters[boss]).toContainEqual({ id: 'runeExtractor', chance: 1 });
    }
    expect(DROPS.clearNoBoss).toEqual([{ id: 'runeExtractor', chance: 0.15 }]);
  });

  it('테마 룬: 클리어 25%, 유물 블록 6% (6I 하향)', () => {
    expect(DROPS.clear).toContainEqual({ id: 'theme.rune', chance: 0.25 });
    expect(DROPS.relicBlock).toContainEqual({ id: 'theme.rune', chance: 0.06 });
  });
});

describe('드롭 장비 굴리기 (6H: 제작 대신)', () => {
  it('소켓 수 확률이 희귀도 표를 따른다', () => {
    const rng = createRng(42);
    const counts = { 1: [0, 0, 0], 3: [0, 0, 0] };
    for (let i = 0; i < 12000; i++) {
      const g = rollGear(rng, { band: 2, charmShare: 0 });
      if (counts[g.rarity]) counts[g.rarity][g.sockets - 1] += 1;
    }
    for (const r of [1, 3]) {
      const n = counts[r].reduce((a, b) => a + b, 0);
      counts[r].forEach((c, i) => expect(Math.abs(c / n - GEAR_RARITIES[r].sockets[i])).toBeLessThan(0.05));
    }
  });

  it('부적은 소켓이 없고, 처음 얻으면 도감에 적힌다', () => {
    const { meta, item } = withItem('charmFrost');
    expect(item.sockets).toBeUndefined();
    expect(meta.forge.codex.charmFrost).toBe(true);
    expect(addGear(meta.forge, { recipe: 'charmFrost', rarity: 2, sockets: 0 }).discovered).toBe(false);
  });
});

describe('강화', () => {
  it('+0~+4는 항상 성공하고, 15% 대성공이면 +2 오른다', () => {
    const { meta, item } = withItem();
    const ok = run(meta, enhanceItem(item.id), seq(0.99, 0.5));
    expect(ok.event).toMatchObject({ result: 'success', from: 0, to: 1 });
    const great = run({ forge: ok.forge, materials: ok.materials }, enhanceItem(item.id), seq(0.99, 0.1));
    expect(great.event).toMatchObject({ result: 'great', from: 1, to: 3 });
  });

  it('실패하면 부서지지 않고 보정 +10%p가 쌓이며, 성공하면 초기화된다', () => {
    const { meta, item } = withItem();
    meta.forge.items[0].level = 5;
    expect(enhanceChance(findItem(meta.forge, item.id))).toBeCloseTo(0.65);
    let r = run(meta, enhanceItem(item.id), seq(0.9));
    expect(r.event).toMatchObject({ result: 'fail', from: 5, to: 5 });
    r = run({ forge: r.forge, materials: r.materials }, enhanceItem(item.id), seq(0.9));
    const after = findItem(r.forge, item.id);
    expect(after.failBonus).toBeCloseTo(0.2);
    expect(enhanceChance(after)).toBeCloseTo(0.85);
    r = run({ forge: r.forge, materials: r.materials }, enhanceItem(item.id), seq(0.8, 0.9));
    expect(r.event.result).toBe('success');
    expect(findItem(r.forge, item.id)).toMatchObject({ level: 6, failBonus: 0 });
  });

  it('+8 대성공은 +10으로 가고, 최대 단계는 넘지 않는다', () => {
    const { meta, item } = withItem();
    meta.forge.items[0].level = 8;
    const r = run(meta, enhanceItem(item.id), seq(0.1, 0.05));
    expect(r.event).toMatchObject({ result: 'great', to: 10 });
    expect(applyForgeCommand({ forge: r.forge, materials: r.materials }, enhanceItem(item.id), seq()).ok).toBe(false);
    meta.forge.items[0].level = 9;
    expect(ENHANCE.steps[9].great).toBe(0);
  });

  it('비용은 단계에 따라 늘고, 보스 장비는 보스 부산물 대신 일반 부산물을 쓴다', () => {
    const normal = { recipe: NORMAL, level: 0, failBonus: 0, spent: {} };
    expect(enhanceCost(normal)).toEqual({ iceCrystal: 2, beetleShell: 1 });
    expect(enhanceCost({ ...normal, level: 6 })).toEqual({ iceCrystal: 8, beetleShell: 3 });
    expect(enhanceCost({ ...normal, recipe: BOSS })).toEqual({ obsidian: 2, miteJaw: 1 });
  });

  it('강화 1단계마다 장비 기본 스탯이 15% 커진다', () => {
    const base = itemMods({ recipe: NORMAL, level: 0, sockets: [], spent: {} });
    const plus2 = itemMods({ recipe: NORMAL, level: 2, sockets: [], spent: {} });
    expect(plus2.hpPctAdd).toBeCloseTo(base.hpPctAdd * 1.3);
    expect(plus2.attackIntervalMul).toBeCloseTo(base.attackIntervalMul ** 1.3);
  });
});

describe('룬 장착과 추출', () => {
  it('빈 소켓에는 무료로 박고, 꺼낼 때는 추출석 1개를 쓰고 룬을 그대로 돌려받는다', () => {
    const { meta, item } = withItem();
    expect(item.sockets).toEqual([null, null, null]);
    const flame = uidOf(meta, 'runeFlame');
    let r = run(meta, socketRune(item.id, 1, flame));
    expect(r.forge.runes).toHaveLength(11);
    r = run(next(r), socketRune(item.id, 0, uidOf(r, 'runeStone')));
    expect(findItem(r.forge, item.id).sockets.map((x) => x?.id ?? null)).toEqual(['runeStone', 'runeFlame', null]); // 순서 유지
    expect(applyForgeCommand(next(r), socketRune(item.id, 0, uidOf(r, 'runeWind')), seq()).ok).toBe(false);
    expect(applyForgeCommand(next(r), socketRune(item.id, 2, flame), seq()).ok).toBe(false); // 이미 박힌 룬
    r = run(next(r), extractRune(item.id, 1));
    expect(r.materials.runeExtractor).toBe(499);
    expect(r.forge.runes.at(-1)).toEqual({ uid: flame, id: 'runeFlame', tier: 1, level: 1, exp: 0 });
    expect(findItem(r.forge, item.id).sockets.map((x) => x?.id ?? null)).toEqual(['runeStone', null, null]);
  });

  it('추출석이 없으면 꺼낼 수 없다', () => {
    const { meta, item } = withItem();
    const r = run(meta, socketRune(item.id, 0, uidOf(meta, 'runeIron')));
    delete r.materials.runeExtractor;
    expect(applyForgeCommand(next(r), extractRune(item.id, 0), seq()).ok).toBe(false);
  });

  it('박힌 룬의 효과가 장비 보정에 더해지고, 무기 강화는 룬을 키우지 않는다 (6H)', () => {
    for (const level of [0, 4, 10]) {
      const plain = itemMods({ recipe: NORMAL, level, sockets: [null], spent: {} });
      const runed = itemMods({ recipe: NORMAL, level, sockets: [rune('runeStone'), rune('runeStone')], spent: {} });
      expect(runed.blockDamageMul / (plain.blockDamageMul ?? 1)).toBeCloseTo(1.12 ** 2);
    }
  });

  it('룬 효과는 등급과 사용 레벨로만 커지고, 설명은 1등급 Lv.1에서 기본 문장과 같다', () => {
    expect(runeMods(rune('runeStone'))).toEqual({ blockDamageMul: expect.closeTo(1.12) });
    expect(runeMods(rune('runeStone', 1, 10)).blockDamageMul).toBeCloseTo(1 + 0.12 * 1.45);
    expect(runeMods(rune('runeFang', 3)).healOnKillAdd).toBeCloseTo(7);
    for (const id of Object.keys(RUNES)) {
      expect(formatRuneEffect(rune(id))).toBe(RUNES[id].desc);
      expect(new Set([1, 2, 3, 4, 5].map((t) => formatRuneEffect(rune(id, t)))).size, id).toBe(5);
    }
  });
});

describe('분해', () => {
  it('제작 재료 55% + 강화 재료 30%를 내림해서 돌려준다', () => {
    const refund = dismantleRefund({ recipe: NORMAL, level: 3, spent: { iceCrystal: 10, beetleShell: 3 } });
    expect(refund).toEqual({ iceCrystal: 3 + 3, beetleShell: 1 + 0 });
  });

  it('보스 부산물은 돌려주지 않고 심연 룬으로 바꿔 준다', () => {
    const item = { recipe: BOSS, rarity: 1, level: 0, spent: {} };
    expect(dismantleRefund(item)).toEqual({ obsidian: 5 });
    expect(dismantleRunes(item)).toEqual(['runeAbyss']);
  });

  it('장착 중이면 거절하고, 룬이 박혀 있으면 확인(destroyRunes) 없이는 거절한다', () => {
    const { meta, item } = withItem();
    let r = run(meta, equipItem('pickaxe', item.id));
    expect(applyForgeCommand(next(r), dismantleItem(item.id), seq())).toMatchObject({ ok: false, code: 'equipped' });
    r = run(next(r), unequipItem('pickaxe', 'weapon'));
    r = run(next(r), socketRune(item.id, 0, uidOf(r, 'runeWind')));
    expect(applyForgeCommand(next(r), dismantleItem(item.id), seq())).toMatchObject({ ok: false, code: 'hasRunes' });
    r = run(next(r), dismantleItem(item.id, true));
    expect(r.forge.items).toHaveLength(0);
    expect(r.event.lostRunes.map((x) => x.id)).toEqual(['runeWind']);
    expect(r.forge.runes.some((x) => x.id === 'runeWind')).toBe(false); // 룬은 함께 사라진다
  });
});

describe('장착과 스탯·이펙트 연동', () => {
  it('무기는 같은 병종에만, 부적은 어느 병종에나 낀다. 다른 칸으로 옮기면 원래 칸은 빈다', () => {
    const { meta, item } = withItem();
    expect(applyForgeCommand(meta, equipItem('sword', item.id), seq()).ok).toBe(false);
    const { item: charm } = addGear(meta.forge, { recipe: 'charmEmber', rarity: 1, sockets: 0 });
    let r = run(meta, equipItem('mage', charm.id));
    r = run({ forge: r.forge, materials: r.materials }, equipItem('sword', charm.id));
    expect(r.forge.equipped.mage.charm).toBeNull();
    expect(r.forge.equipped.sword.charm).toBe(charm.id);
  });

  it('장착 장비가 해당 병종의 최종 스탯에만 더해진다', () => {
    const { meta, item } = withItem(weaponRecipeId('sword', 'obsidian', 'miteJaw'));
    const r = run(meta, equipItem('sword', item.id));
    const equipment = buildEquipment(r.forge);
    const plain = calcUnitStats({ weapon: WEAPONS.sword });
    const geared = calcUnitStats({ weapon: WEAPONS.sword, equipment });
    expect(geared.monsterDamage).toBeCloseTo((plain.monsterDamage / P) * 1.14); // 흑요석 무기는 화염 (물리 +8% 없음)
    expect(geared.attackIntervalSec).toBeCloseTo(plain.attackIntervalSec * 0.94);
    expect(calcUnitStats({ weapon: WEAPONS.pickaxe, equipment })).toEqual(calcUnitStats({ weapon: WEAPONS.pickaxe }));
  });

  it('보스 피해 옵션은 보스에게만 더 들어간다', () => {
    const geared = calcUnitStats({ weapon: WEAPONS.hammer, equipment: { x: { weapon: 'hammer', mods: itemMods({ recipe: BOSS, level: 0, sockets: [], spent: {} }) } } });
    expect(geared.bossDamageMul).toBeCloseTo(1.3);
  });

  it.each([
    [NORMAL, 0, 2], [NORMAL, 4, 2], [NORMAL, 5, 3], [NORMAL, 7, 3], [NORMAL, 8, 4], [NORMAL, 10, 4],
    [BOSS, 0, 3], [BOSS, 4, 3], [BOSS, 5, 4],
  ])('이펙트 등급: %s +%i → Tier %i', (recipe, level, tier) => {
    const item = { recipe, level, sockets: [], spent: {} };
    expect(itemVfxTier(item)).toBe(tier);
    const frame = RECIPES[recipe].frame;
    const stats = calcUnitStats({ weapon: WEAPONS[frame], equipment: { a: { weapon: frame, mods: itemMods(item) } } });
    expect(stats.vfxTier).toBe(tier);
  });

  it('부적은 이펙트 등급을 바꾸지 않는다', () => {
    expect(itemVfxTier({ recipe: 'charmWarden', level: 10, spent: {} })).toBe(0);
  });

  it('GameState에 장비를 넘기면 소인 스탯에 반영된다', () => {
    const { meta, item } = withItem(weaponRecipeId('pickaxe', 'obsidian', 'golemCore'));
    const r = run(meta, equipItem('pickaxe', item.id));
    const state = new GameState({ stage: STAGES[DEFAULT_STAGE], seed: 3, equipment: buildEquipment(r.forge) });
    expect(state.units[0].stats.vfxTier).toBe(3);
    expect(state.units[0].stats.breakChainChance).toBeGreaterThan(0.1);
  });
});

describe('세이브 버전 3 → 4', () => {
  it('버전 2 세이브를 잃지 않고 옮기며 빈 대장간(v3)과 피해 숫자 설정·토벌전 기록(v4)을 더한다', () => {
    const v2 = {
      version: 2,
      data: {
        mastery: { pickaxe: 300 }, progress: { best: 7, current: 4 }, materials: { rockShard: 9, runeFang: 2 }, settings: { muted: true },
      },
    };
    const save = new SaveStorage(fakeBackend(JSON.stringify(v2)));
    expect(SAVE_VERSION).toBe(7);
    expect(save.get('mastery')).toEqual({ pickaxe: 300 });
    expect(save.get('progress')).toEqual({ best: 7, current: 4 });
    expect(save.get('materials')).toEqual({ rockShard: 9 });
    expect(save.get('settings')).toEqual({ muted: true, showDamageNumbers: true });
    // 6H: 재료였던 룬은 1등급 Lv.1 룬으로 옮겨진다
    expect(save.get('forge').runes.map((r) => [r.id, r.tier, r.level])).toEqual([['runeFang', 1, 1], ['runeFang', 1, 1]]);
    expect(save.get('raids')).toEqual({ cleared: {} });
  });

  it('장비·소켓·강화·장착·도감까지 내보내고 그대로 불러온다', () => {
    const { meta, item } = withItem();
    let r = run(meta, socketRune(item.id, 2, uidOf(meta, 'runeAbyss')));
    r = run({ forge: r.forge, materials: r.materials }, enhanceItem(item.id), seq(0.5, 0.9));
    r = run({ forge: r.forge, materials: r.materials }, equipItem('pickaxe', item.id));
    const a = new SaveStorage(fakeBackend());
    a.set('forge', r.forge);
    a.set('materials', r.materials);
    const b = new SaveStorage(fakeBackend());
    expect(b.importText(a.exportText()).ok).toBe(true);
    expect(b.get('forge')).toEqual(r.forge);
    expect(b.get('materials')).toEqual(r.materials);
  });

  it('불러온 대장간의 잘못된 장비·장착은 버린다', () => {
    const text = JSON.stringify({
      game: 'tiny-breakers', version: 3,
      data: {
        forge: {
          items: [
            { id: 1, recipe: 'w_nope', level: 3 },
            { id: 2, recipe: NORMAL, level: 99, sockets: ['runeStone', 'fake', null, null, null], spent: { iceCrystal: -3 } },
          ],
          equipped: { sword: { weapon: 2 }, pickaxe: { weapon: 2 } },
          codex: { [NORMAL]: true, junk: true },
        },
      },
    });
    const save = new SaveStorage(fakeBackend());
    expect(save.importText(text).ok).toBe(true);
    const forge = save.get('forge');
    expect(forge.items).toEqual([{ id: 2, recipe: NORMAL, rarity: 1, level: 10, failBonus: 0, spent: {}, sockets: [{ uid: 1, id: 'runeStone', tier: 1, level: 1, exp: 0 }, null, null] }]);
    expect(forge.equipped.sword.weapon).toBeNull();
    expect(forge.equipped.pickaxe.weapon).toBe(2);
    expect(forge.codex).toEqual({ [NORMAL]: true, runeStone: true });
    expect(forge.nextItemId).toBe(3);
    expect(cleanForge(null)).toEqual(defaultForge());
  });

  it('항목 모양이 틀린 세이브는 거절한다', () => {
    const save = new SaveStorage(fakeBackend());
    const text = JSON.stringify({ game: 'tiny-breakers', version: 3, data: { forge: [1, 2] } });
    expect(save.importText(text).ok).toBe(false);
  });
});
