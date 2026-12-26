import { describe, it, expect } from 'vitest';
import {
  WEAPON_RECIPES, CHARM_RECIPES, RECIPES, SOCKET_CHANCES, ENHANCE, weaponRecipeId,
} from '../../src/data/forge.js';
import { RUNES } from '../../src/data/runes.js';
import { MATERIALS, DROPS } from '../../src/data/materials.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { STAGES, DEFAULT_STAGE } from '../../src/data/stages.js';
import {
  defaultForge, cleanForge, applyForgeCommand, enhanceChance, enhanceCost, dismantleRefund,
  itemVfxTier, itemMods, runeMods, formatRuneEffect, buildEquipment, hintUnlocked, findItem,
} from '../../src/core/forgeLogic.js';
import {
  craftItem, enhanceItem, socketRune, extractRune, dismantleItem, equipItem, unequipItem,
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

/** 무기 하나를 만든 상태. rng 첫 값이 소켓 수를 정한다 */
function withItem(recipeId = NORMAL, socketRoll = 0.99) {
  const meta = { forge: defaultForge(), materials: rich() };
  const r = run(meta, craftItem(recipeId), seq(socketRoll));
  return { meta: { forge: r.forge, materials: r.materials }, item: r.event.item };
}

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

  it('제작 비용: 일반 부산물은 주재료 6 + 부산물 3, 보스 부산물은 주재료 10 + 1', () => {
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

  it('룬 6종 모두 장착 효과가 있다', () => {
    const runeIds = Object.values(MATERIALS).filter((m) => m.kind === 'rune').map((m) => m.id);
    expect(Object.keys(RUNES).sort()).toEqual(runeIds.sort());
  });
});

describe('재료 드롭 보정 (4단계)', () => {
  it('룬 추출석: 보스 처치 확정, 보스 없는 스테이지 클리어 15%', () => {
    for (const boss of ['golem', 'guardian']) {
      expect(DROPS.monsters[boss]).toContainEqual({ id: 'runeExtractor', chance: 1 });
    }
    expect(DROPS.clearNoBoss).toEqual([{ id: 'runeExtractor', chance: 0.15 }]);
  });

  it('테마 룬: 클리어 60%, 유물 블록 15%', () => {
    expect(DROPS.clear).toContainEqual({ id: 'theme.rune', chance: 0.6 });
    expect(DROPS.relicBlock).toEqual([{ id: 'theme.rune', chance: 0.15 }]);
  });
});

describe('제작과 소켓 뽑기', () => {
  it('재료를 쓰고 장비·도감이 생긴다. 재료가 모자라면 거절', () => {
    const meta = { forge: defaultForge(), materials: { iceCrystal: 6, beetleShell: 3 } };
    const r = run(meta, craftItem(NORMAL));
    expect(r.materials).toEqual({});
    expect(r.forge.items).toHaveLength(1);
    expect(r.forge.codex[NORMAL]).toBe(true);
    expect(r.event.discovered).toBe(true);
    expect(meta.forge.items).toHaveLength(0); // 원본은 그대로
    expect(applyForgeCommand({ forge: r.forge, materials: r.materials }, craftItem(NORMAL), seq()).ok).toBe(false);
  });

  it('소켓 수 확률이 일반 55/33/12%, 보스 20/45/35%에 맞는다', () => {
    for (const [recipe, expected] of [[NORMAL, SOCKET_CHANCES.normal], [BOSS, SOCKET_CHANCES.boss]]) {
      const rng = createRng(42);
      const counts = [0, 0, 0];
      let meta = { forge: defaultForge(), materials: { iceCrystal: 1e6, beetleShell: 1e6, obsidian: 1e6, guardianHeart: 1e6 } };
      const N = 3000;
      for (let i = 0; i < N; i++) {
        const r = applyForgeCommand(meta, craftItem(recipe), rng);
        counts[r.event.item.sockets.length - 1]++;
        meta = { forge: { ...r.forge, items: [] }, materials: r.materials };
      }
      counts.forEach((c, i) => expect(c / N).toBeCloseTo(expected[i], 1));
    }
  });

  it('부적은 소켓이 없다', () => {
    const { item } = withItem('charmFrost');
    expect(item.sockets).toBeUndefined();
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
  it('빈 소켓에는 무료로 박고, 꺼낼 때는 추출석 1개를 쓰고 룬을 돌려받는다', () => {
    const { meta, item } = withItem(NORMAL, 0.99); // 3소켓
    expect(item.sockets).toEqual([null, null, null]);
    let r = run(meta, socketRune(item.id, 1, 'runeFlame'));
    expect(r.materials.runeFlame).toBe(499);
    r = run({ forge: r.forge, materials: r.materials }, socketRune(item.id, 0, 'runeStone'));
    expect(findItem(r.forge, item.id).sockets).toEqual(['runeStone', 'runeFlame', null]); // 순서 유지
    expect(applyForgeCommand({ forge: r.forge, materials: r.materials }, socketRune(item.id, 0, 'runeWind'), seq()).ok).toBe(false);
    r = run({ forge: r.forge, materials: r.materials }, extractRune(item.id, 1));
    expect(r.materials.runeExtractor).toBe(499);
    expect(r.materials.runeFlame).toBe(500);
    expect(findItem(r.forge, item.id).sockets).toEqual(['runeStone', null, null]);
  });

  it('추출석이 없으면 꺼낼 수 없다', () => {
    const { meta, item } = withItem();
    const r = run(meta, socketRune(item.id, 0, 'runeIron'));
    delete r.materials.runeExtractor;
    expect(applyForgeCommand({ forge: r.forge, materials: r.materials }, extractRune(item.id, 0), seq()).ok).toBe(false);
  });

  it('박힌 룬의 효과가 장비 보정에 더해진다', () => {
    const plain = itemMods({ recipe: NORMAL, level: 0, sockets: [null], spent: {} });
    const withRune = itemMods({ recipe: NORMAL, level: 0, sockets: ['runeStone', 'runeStone'], spent: {} });
    expect(withRune.blockDamageMul / (plain.blockDamageMul ?? 1)).toBeCloseTo(1.12 ** 2);
  });

  it('무기 강화 1단계마다 룬 효과가 5%씩 커진다 (+10이면 1.5배)', () => {
    expect(runeMods('runeStone', 0)).toEqual(RUNES.runeStone.mods);
    expect(runeMods('runeStone', 10).blockDamageMul).toBeCloseTo(1.18);
    expect(runeMods('runeIron', 10)).toEqual({ hpPctAdd: expect.closeTo(0.18), damageTakenMul: expect.closeTo(0.925) });
    expect(runeMods('runeFang', 5).healOnKillAdd).toBeCloseTo(5);
    for (const level of [0, 4, 10]) {
      const plain = itemMods({ recipe: NORMAL, level, sockets: [null], spent: {} });
      const runed = itemMods({ recipe: NORMAL, level, sockets: ['runeStone', 'runeAbyss'], spent: {} });
      expect(runed.blockDamageMul / (plain.blockDamageMul ?? 1)).toBeCloseTo(1 + 0.12 * (1 + 0.05 * level));
      expect(runed.bossHitPctAdd - (plain.bossHitPctAdd ?? 0)).toBeCloseTo(0.15 * (1 + 0.05 * level));
    }
  });

  it('룬 설명은 +0에서 기본 문장과 같고, 강화할 때마다 실제 수치로 바뀐다', () => {
    for (const id of Object.keys(RUNES)) {
      expect(formatRuneEffect(id, 0)).toBe(RUNES[id].desc);
      const texts = Array.from({ length: 11 }, (_, level) => formatRuneEffect(id, level));
      expect(new Set(texts).size).toBe(11);
    }
    expect(formatRuneEffect('runeStone', 10)).toBe('블록 피해 +18%');
    expect(formatRuneEffect('runeIron', 10)).toBe('최대 체력 +18%, 받는 피해 7.5% 감소');
  });
});

describe('분해', () => {
  it('제작 재료 55% + 강화 재료 30%를 내림해서 돌려준다', () => {
    const refund = dismantleRefund({ recipe: NORMAL, level: 3, spent: { iceCrystal: 10, beetleShell: 3 } });
    expect(refund).toEqual({ iceCrystal: 3 + 3, beetleShell: 1 + 0 });
  });

  it('보스 부산물은 돌려주지 않고 심연 룬으로 바꿔 준다', () => {
    const refund = dismantleRefund({ recipe: BOSS, level: 0, spent: {} });
    expect(refund).toEqual({ obsidian: 5, runeAbyss: 1 });
    expect(refund.guardianHeart).toBeUndefined();
  });

  it('장착 중이면 거절하고, 룬이 박혀 있으면 확인(destroyRunes) 없이는 거절한다', () => {
    const { meta, item } = withItem();
    let r = run(meta, equipItem('pickaxe', item.id));
    expect(applyForgeCommand({ forge: r.forge, materials: r.materials }, dismantleItem(item.id), seq())).toMatchObject({ ok: false, code: 'equipped' });
    r = run({ forge: r.forge, materials: r.materials }, unequipItem('pickaxe', 'weapon'));
    r = run({ forge: r.forge, materials: r.materials }, socketRune(item.id, 0, 'runeWind'));
    expect(applyForgeCommand({ forge: r.forge, materials: r.materials }, dismantleItem(item.id), seq())).toMatchObject({ ok: false, code: 'hasRunes' });
    const before = r.materials.runeWind;
    r = run({ forge: r.forge, materials: r.materials }, dismantleItem(item.id, true));
    expect(r.forge.items).toHaveLength(0);
    expect(r.event.lostRunes).toEqual(['runeWind']);
    expect(r.materials.runeWind).toBe(before); // 룬은 함께 사라진다
  });
});

describe('장착과 스탯·이펙트 연동', () => {
  it('무기는 같은 병종에만, 부적은 어느 병종에나 낀다. 다른 칸으로 옮기면 원래 칸은 빈다', () => {
    const { meta, item } = withItem();
    expect(applyForgeCommand(meta, equipItem('sword', item.id), seq()).ok).toBe(false);
    let r = run(meta, craftItem('charmEmber'));
    const charm = r.event.item;
    r = run({ forge: r.forge, materials: r.materials }, equipItem('mage', charm.id));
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

  it('도감 힌트는 관련 재료를 하나라도 가지고 있으면 열린다', () => {
    expect(hintUnlocked(WEAPON_RECIPES[NORMAL], {})).toBe(false);
    expect(hintUnlocked(WEAPON_RECIPES[NORMAL], { beetleShell: 1 })).toBe(true);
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
    expect(SAVE_VERSION).toBe(5);
    expect(save.get('mastery')).toEqual({ pickaxe: 300 });
    expect(save.get('progress')).toEqual({ best: 7, current: 4 });
    expect(save.get('materials')).toEqual({ rockShard: 9, runeFang: 2 });
    expect(save.get('settings')).toEqual({ muted: true, showDamageNumbers: true });
    expect(save.get('forge')).toEqual(defaultForge());
    expect(save.get('raids')).toEqual({ cleared: {} });
  });

  it('장비·소켓·강화·장착·도감까지 내보내고 그대로 불러온다', () => {
    const { meta, item } = withItem();
    let r = run(meta, socketRune(item.id, 2, 'runeAbyss'));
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
    expect(forge.items).toEqual([{ id: 2, recipe: NORMAL, level: 10, failBonus: 0, spent: {}, sockets: ['runeStone', null, null] }]);
    expect(forge.equipped.sword.weapon).toBeNull();
    expect(forge.equipped.pickaxe.weapon).toBe(2);
    expect(forge.codex).toEqual({ [NORMAL]: true });
    expect(forge.nextItemId).toBe(3);
    expect(cleanForge(null)).toEqual(defaultForge());
  });

  it('항목 모양이 틀린 세이브는 거절한다', () => {
    const save = new SaveStorage(fakeBackend());
    const text = JSON.stringify({ game: 'tiny-breakers', version: 3, data: { forge: [1, 2] } });
    expect(save.importText(text).ok).toBe(false);
  });
});
