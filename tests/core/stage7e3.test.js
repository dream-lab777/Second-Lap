// 7E-3 가방 정렬 4종, 팝업 넘김 위치, 자동 장착, 유물·회차 특성 짧은 글, 고르는 창의 오입력 방지
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { autoEquipPlan, bagItems, gearSortOf, navAt, navStep, navWorn, nextGearSort, sortedBag, sortGear } from '../../src/core/gearSort.js';
import { UNIT_SLOTS, gearScore } from '../../src/core/gearScore.js';
import { PICK_GUARD_MS, PickGuard, swipeDir } from '../../src/core/inputGate.js';
import { addGear, applyForgeCommand, defaultForge } from '../../src/core/forgeLogic.js';
import { autoEquipItems } from '../../src/core/commands.js';
import { HERO, applyAbyssHubCommand, autoEquipAbyss, defaultAbyss } from '../../src/core/abyss/abyssProfile.js';
import { addEquipment, rollAbyssEquipment } from '../../src/core/abyss/abyssEquipment.js';
import { MasteryTracker } from '../../src/core/MasteryTracker.js';
import { relicMods } from '../../src/core/statCalculator.js';
import { createRng } from '../../src/core/rng.js';
import { GEAR_SORTS } from '../../src/data/gearScore.js';
import { ABYSS_EQUIP_SLOT_IDS } from '../../src/data/abyssEquipment.js';
import { ABYSS_PERKS } from '../../src/data/abyssBalance.js';
import { RELICS } from '../../src/data/relics.js';
import { WEAPON_RECIPES } from '../../src/data/forge.js';

const PICK = Object.keys(WEAPON_RECIPES).find((id) => WEAPON_RECIPES[id].weapon === 'pickaxe') ?? Object.keys(WEAPON_RECIPES)[0];
const modelWith = (specs) => {
  const forge = defaultForge();
  for (const [rarity, level] of specs) {
    addGear(forge, { recipe: PICK, rarity });
    forge.items.at(-1).level = level;
  }
  return { forge, abyss: defaultAbyss(), materials: {}, mastery: new MasteryTracker({}), settings: {} };
};
const who = WEAPON_RECIPES[PICK].weapon ?? 'pickaxe';
const heroModel = (n = 30) => {
  const m = modelWith([]);
  const rng = createRng(11);
  for (let i = 0; i < n; i++) addEquipment(m.abyss, rollAbyssEquipment(rng, 40 + i * 5));
  return m;
};

describe('7E-3 정렬', () => {
  it('추천순 → 등급순 → 강화순 → 최신순 → 추천순으로 돌고, 모르는 값은 추천순', () => {
    let s = gearSortOf({ gearSort: '?' });
    const seen = [s];
    for (let i = 0; i < 4; i++) seen.push(s = nextGearSort(s));
    expect(seen).toEqual(['score', 'rank', 'level', 'recent', 'score']);
    expect(Object.values(GEAR_SORTS)).toEqual(['추천순', '등급순', '강화순', '최신순']);
    expect(gearSortOf(undefined)).toBe('score');
  });

  it('네 기준의 순서. 원본 배열은 바꾸지 않는다', () => {
    const items = [{ id: 1, rarity: 2, level: 9 }, { id: 2, rarity: 4, level: 0 }, { id: 3, rarity: 1, level: 5 }, { id: 4, rarity: 4, level: 3 }];
    const score = (it) => ({ 1: 40, 2: 30, 3: 50, 4: 20 })[it.id];
    const ids = (sort, up) => sortGear(items, sort, { score, up }).map((it) => it.id);
    expect(ids('score')).toEqual([3, 1, 2, 4]);
    expect(ids('score', new Set([items[1]]))).toEqual([2, 3, 1, 4]); // 지금보다 좋은 것이 먼저
    expect(ids('rank')).toEqual([2, 4, 1, 3]);
    expect(ids('level')).toEqual([1, 3, 4, 2]);
    expect(ids('recent')).toEqual([4, 3, 2, 1]);
    expect(items.map((it) => it.id)).toEqual([1, 2, 3, 4]);
  });

  it('장착한 장비는 가방 목록에 없다', () => {
    const m = modelWith([[1, 0], [3, 2], [2, 0]]);
    const slot = UNIT_SLOTS.find((s) => bagItems(m, who, s).length);
    expect(bagItems(m, who, slot)).toHaveLength(3);
    m.forge.equipped[who][slot] = m.forge.items[1].id;
    expect(sortedBag(m, who, slot).map((it) => it.id)).not.toContain(m.forge.items[1].id);
    expect(sortedBag(m, who, slot)).toHaveLength(2);
  });
});

describe('7E-3 팝업 좌우 넘김', () => {
  it('끝에서 반대쪽으로 돌고, 항목이 사라지면 보던 자리에 가까운 것을 본다', () => {
    const keys = ['a', 'b', 'c'];
    expect(navAt(keys, 'b')).toEqual({ key: 'b', index: 1, count: 3 });
    expect(navStep(keys, 2, 1).key).toBe('a');
    expect(navStep(keys, 0, -1).key).toBe('c');
    expect(navAt(['a', 'b'], 'c', 2)).toEqual({ key: 'b', index: 1, count: 2 }); // 마지막을 분해
    expect(navAt(['a', 'c'], 'b', 1).key).toBe('c');
    expect(navAt([], 'a')).toBeNull();
    expect(navStep(['a'], 0, 1)).toEqual({ key: 'a', index: 0, count: 1 });
  });

  it('방금 낀 것은 계속 보이고, 넘기면 빠진 자리에서 이어진다', () => {
    const left = ['a', 'c']; // 'b'(1번 자리)를 껴서 빠졌다
    expect(navWorn(left, 'b', 1)).toEqual({ key: 'b', index: 1, count: 3, worn: true });
    expect(navWorn(['a', 'b'], 'b', 1)).toBeNull(); // 끼지 못했다
    expect(navStep(left, 1, 1, true).key).toBe('c');
    expect(navStep(left, 1, -1, true).key).toBe('a');
    expect(navStep(left, 2, 1, true).key).toBe('a'); // 마지막 것을 꼈으면 처음으로
    expect(navStep([], 0, 1, true)).toBeNull();
  });

  it('가로로 확실히 밀었을 때만 넘긴다', () => {
    expect([swipeDir(-60, 5), swipeDir(60, 5), swipeDir(-30, 0), swipeDir(-60, 55)]).toEqual([1, -1, 0, 0]);
  });
});

describe('7E-3 자동 장착', () => {
  it('원정: 가장 좋은 것을 한 번에 입고, 다시 누르면 바꿀 것이 없다', () => {
    const m = modelWith([[1, 0], [4, 5], [2, 1]]);
    const plan = autoEquipPlan(m, who);
    expect(plan).toHaveLength(1);
    const { slot, item } = plan[0];
    const best = Math.max(...bagItems(m, who, slot).map((it) => gearScore(m, who, slot, it)));
    expect(gearScore(m, who, slot, item)).toBe(best);
    const r = applyForgeCommand(m, autoEquipItems(who, plan.map((p) => p.item.id)));
    expect(r.ok).toBe(true);
    m.forge = r.forge;
    expect(m.forge.equipped[who][slot]).toBe(item.id);
    expect(autoEquipPlan(m, who)).toEqual([]);
    expect(applyForgeCommand(m, autoEquipItems(who, [])).ok).toBe(false);
  });

  it('심연: 네 칸을 모두 채우고, 다시 누르면 바꿀 것이 없다', () => {
    const m = heroModel();
    const have = ABYSS_EQUIP_SLOT_IDS.filter((s) => bagItems(m, HERO, s).length);
    expect(have).toContain('armor');
    const plan = autoEquipPlan(m, HERO);
    expect(plan.map((p) => p.slot)).toEqual(expect.arrayContaining(have));
    const r = applyAbyssHubCommand(m.abyss, autoEquipAbyss(plan.map((p) => p.item.uid)));
    expect(r.ok).toBe(true);
    m.abyss = r.profile;
    for (const { slot, item } of plan) expect(m.abyss.equipment[slot]).toBe(item.uid);
    expect(autoEquipPlan(m, HERO)).toEqual([]);
    expect(applyAbyssHubCommand(m.abyss, autoEquipAbyss([])).ok).toBe(false);
  });
});

describe('7E-3 세 장 중 하나 고르기', () => {
  const lines = (text) => text.split('\n');
  const width = (line) => [...line].reduce((n, ch) => n + (/[가-힣]/.test(ch) ? 1 : 0.6), 0);

  it('유물 24종 모두 별마다 한두 줄 짧은 글이 있고, 숫자가 배율을 따른다', () => {
    expect(Object.keys(RELICS)).toHaveLength(24);
    for (const id of Object.keys(RELICS)) for (let star = 1; star <= 5; star++) {
      const text = RELICS[id].shortText(relicMods(id, star));
      expect(text).not.toMatch(/NaN|undefined|Infinity/);
      expect(lines(text).length).toBeLessThanOrEqual(2);
      for (const line of lines(text)) expect(width(line), `${id} ★${star} ${line}`).toBeLessThanOrEqual(9.6);
    }
    const { shortText } = RELICS.shardHunter;
    expect(shortText(relicMods('shardHunter', 1))).not.toBe(shortText(relicMods('shardHunter', 5)));
  });

  it('회차 특성도 모두 한두 줄이고, 설명에 있는 숫자만 쓴다', () => {
    const perks = Object.values(ABYSS_PERKS).flat();
    expect(perks).toHaveLength(15);
    for (const { id, desc, shortText } of perks) {
      expect(lines(shortText).length).toBeLessThanOrEqual(2);
      for (const line of lines(shortText)) expect(width(line), `${id} ${line}`).toBeLessThanOrEqual(9.6);
      for (const n of shortText.match(/\d+(\.\d+)?/g) ?? []) expect(desc, id).toContain(n);
    }
  });

  it('450ms 안의 누름, 창이 뜨기 전부터 누르고 있던 손가락은 버린다', () => {
    expect(PICK_GUARD_MS).toBe(450);
    const g = new PickGuard();
    g.press(900);
    g.open(1000);
    expect(g.accepts(1500)).toBe(false); // 뜨기 전에 누른 손가락을 뗀 것
    g.press(1000);
    expect(g.accepts(1010)).toBe(false);
    g.press(1449);
    expect([g.accepts(1449), g.accepts(1600)]).toEqual([false, false]);
    g.press(1450);
    expect(g.accepts(1451)).toBe(true);
    expect(g.ready(1449)).toBe(false);
    g.open(2000); // 다음 후보가 이어서 뜨면 다시 기다린다
    expect([g.accepts(2100, 0), g.accepts(2450, 0)]).toEqual([false, true]); // 키보드
    g.close();
    expect(g.accepts(9000, 0)).toBe(false);
  });

  it('카드는 휴대폰·PC 모두 가로 3열', () => {
    const css = ['src/style.css', 'src/hud.css', 'src/lobby.css'].map((f) => readFileSync(f, 'utf8')).join('\n');
    const rules = [...css.matchAll(/#relic-cards \{[^}]*\}/g)].map((m) => m[0]).filter((r) => r.includes('grid-template-columns'));
    expect(rules).toHaveLength(1);
    expect(rules[0]).toContain('repeat(3, minmax(0, 1fr))');
    expect(css.match(/\.perk-cards \{[^}]*\}/)[0]).toContain('repeat(3, minmax(0, 1fr))');
  });
});
