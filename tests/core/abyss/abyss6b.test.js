// MVP 6B: 모바일 멀티터치 보조 로직 · 상성 없는 5속성 (배정 · 특징 · 상성 0 · 세이브 v5 호환)
// 자유 이동·코너 슬립·±10° 채굴 히스테리시스·마우스 붓질 채굴은 abyssHotfix.test.js
import { describe, it, expect } from 'vitest';
import { PointerOwner, ActionGate, acceptsClick } from '../../../src/core/inputGate.js';
import {
  forgeWeaponElement, abyssEquipElement, skillElement, normalizeElement, pierceShield, countHit, chillOf, burnOf,
} from '../../../src/core/elementEffects.js';
import { buildEquipment, itemElement } from '../../../src/core/forgeLogic.js';
import { calcUnitStats } from '../../../src/core/statCalculator.js';
import { GameState } from '../../../src/core/GameState.js';
import { defaultAbyss, cleanAbyss, addGem, heroStats } from '../../../src/core/abyss/abyssProfile.js';
import { buildSkills } from '../../../src/core/abyss/abyssSkillEngine.js';
import { AbyssState } from '../../../src/core/abyss/AbyssState.js';
import { TILE_CODES as T, FOG } from '../../../src/core/abyss/AbyssMap.js';
import { buildAbyssHero } from '../../../src/core/abyssHero.js';
import { SaveStorage, SAVE_VERSION } from '../../../src/core/saveStorage.js';
import { ELEMENTS, ELEMENT_IDS, FORGE_ELEMENT_RULES } from '../../../src/data/elements.js';
import { WEAPON_RECIPES, CHARM_RECIPES, FORGE_BYPRODUCTS } from '../../../src/data/forge.js';
import { ABYSS_EQUIPMENT, ABYSS_EQUIPMENT_IDS } from '../../../src/data/abyssEquipment.js';
import { ABYSS_GEMS, SKILL_RUNEWORDS } from '../../../src/data/abyssSkills.js';
import { ABYSS_CLASSES } from '../../../src/data/abyssClasses.js';
import { ABYSS_MONSTERS } from '../../../src/data/abyssMonsters.js';
import { WEAPONS } from '../../../src/data/weapons.js';
import { MONSTERS } from '../../../src/data/monsters.js';
import { RAID_PHASES, THEME_CYCLE } from '../../../src/data/stages.js';
import { TICK_MS } from '../../../src/data/balance.js';
import { gridFrom } from '../helpers.js';

const { pickaxe, sword } = WEAPONS;
const E = ELEMENTS;

// ── 1. 모바일 멀티터치 보조 로직 ─────────────────────────

describe('6B 멀티터치: 손가락(pointerId) 독점', () => {
  it('조이스틱을 쥔 손가락만 따르고, 다른 손가락의 이동·해제는 무시한다', () => {
    const stick = new PointerOwner();
    expect(stick.claim(7)).toBe(true);
    expect(stick.claim(9)).toBe(false); // 두 번째 손가락은 빼앗지 못한다
    expect(stick.owns(7)).toBe(true);
    expect(stick.owns(9)).toBe(false);
    expect(stick.release(9)).toBe(false); // [공격] 손가락을 떼도 조이스틱은 그대로
    expect(stick.owns(7)).toBe(true);
    expect(stick.release(7)).toBe(true);
    expect(stick.claim(9)).toBe(true); // 비면 다음 손가락이 잡는다
  });

  it('조이스틱과 [공격]은 서로 다른 소유자라 동시에 쥘 수 있다', () => {
    const stick = new PointerOwner();
    const attack = new PointerOwner();
    expect(stick.claim(1)).toBe(true);
    expect(attack.claim(2)).toBe(true);
    expect(attack.release(1)).toBe(false);
    expect(stick.owns(1) && attack.owns(2)).toBe(true);
    expect(stick.claim(undefined)).toBe(false);
  });

  it('같은 동작이 다른 경로(키보드·버튼 click)로 짧은 시간 안에 또 오면 한 번만 나간다', () => {
    const gate = new ActionGate(180);
    expect(gate.fire('dash', 'key', 1000)).toBe(true);
    expect(gate.fire('dash', 'click', 1050)).toBe(false); // 초점 맞은 버튼의 Space click
    expect(gate.fire('dash', 'key', 1060)).toBe(true); // 같은 경로 연타(키 반복)는 막지 않는다
    expect(gate.fire('q', 'pointer', 1070)).toBe(true); // 다른 동작은 따로
    expect(gate.fire('dash', 'pointer', 1300)).toBe(true); // 시간이 지나면 다시
  });

  it('pointerdown으로 이미 발동한 버튼의 뒤따르는 click(detail ≥ 1)은 버리고, 키보드 click(detail 0)만 받는다', () => {
    expect(acceptsClick(1)).toBe(false);
    expect(acceptsClick(2)).toBe(false);
    expect(acceptsClick(0)).toBe(true);
    expect(acceptsClick(undefined)).toBe(true);
  });
});

// ── 2. 속성 배정 ────────────────────────────────────────

describe('6B 5속성 배정', () => {
  it('속성은 5종이고 상성 표(유불리 배율)는 없다', () => {
    expect(ELEMENT_IDS).toEqual(['physical', 'fire', 'ice', 'lightning', 'abyss']);
    for (const id of ELEMENT_IDS) {
      expect(E[id].color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(Object.keys(E[id]).some((k) => /advantage|weak|counter|matchup/i.test(k))).toBe(false);
    }
  });

  it('원정 무기 64종: 보스 부산물이면 심연, 아니면 주재료 (암석 물리 · 빙결 빙결 · 고대 번개 · 흑요석 화염)', () => {
    const recipes = Object.values(WEAPON_RECIPES);
    expect(recipes).toHaveLength(64);
    const count = Object.fromEntries(ELEMENT_IDS.map((id) => [id, 0]));
    for (const r of recipes) {
      const el = forgeWeaponElement(r);
      const want = FORGE_BYPRODUCTS[r.byproduct].boss ? 'abyss' : FORGE_ELEMENT_RULES.byRegion[r.region];
      expect(el, r.id).toBe(want);
      expect(itemElement({ recipe: r.id })).toBe(el);
      count[el]++;
    }
    expect(count).toEqual({ physical: 8, fire: 8, ice: 8, lightning: 8, abyss: 32 });
    for (const c of Object.values(CHARM_RECIPES)) expect(forgeWeaponElement(c)).toBeNull(); // 부적은 속성 없음
  });

  it('장착 무기 속성은 그 병종에만, 미장착 병종은 물리', () => {
    const forge = {
      items: [{ id: 1, recipe: 'w_sword_iceCrystal_miteJaw', level: 0, sockets: [null], spent: {} }, { id: 2, recipe: 'charmFrost', level: 0, sockets: null, spent: {} }],
      equipped: { sword: { weapon: 1 }, pickaxe: { charm: 2 } }, nextItemId: 3, codex: {},
    };
    const equipment = buildEquipment(forge);
    expect(calcUnitStats({ weapon: sword, equipment }).element).toBe('ice');
    expect(calcUnitStats({ weapon: pickaxe, equipment }).element).toBe('physical'); // 부적만 낀 곡괭이
    expect(calcUnitStats({ weapon: sword, equipment }).vfxElement).toBe('ice');
  });

  it('심연 장비 베이스 21종 모두 속성이 있고, 공허·심연 계열은 심연', () => {
    expect(ABYSS_EQUIPMENT_IDS).toHaveLength(21);
    for (const id of ABYSS_EQUIPMENT_IDS) expect(ELEMENT_IDS, id).toContain(ABYSS_EQUIPMENT[id].element);
    for (const id of ['voidEdge', 'voidEmber', 'abyssPearl', 'deepAmber']) expect(abyssEquipElement(id)).toBe('abyss');
    const used = new Set(ABYSS_EQUIPMENT_IDS.map(abyssEquipElement));
    expect(used.size).toBe(5); // 5속성이 모두 쓰인다
    expect(abyssEquipElement('없는베이스')).toBe('physical');
  });

  it('스킬: 화염구·운석 화염, 연쇄 번개 번개, 강타·대지 강타·회전 베기 물리, 룬워드는 액티브 속성을 따른다', () => {
    expect(skillElement('fireball')).toBe('fire');
    expect(skillElement('meteorDrop')).toBe('fire');
    expect(skillElement('chainLightning')).toBe('lightning');
    for (const id of ['heavyStrike', 'earthSlam', 'spinSlash']) expect(skillElement(id)).toBe('physical');
    for (const rw of Object.values(SKILL_RUNEWORDS)) expect(rw.element).toBeUndefined();
    for (const def of Object.values(ABYSS_GEMS).filter((g) => g.kind === 'active')) {
      expect(ELEMENT_IDS).toContain(skillElement(def.id, 'ice'));
    }
  });

  it('[무기] 스킬 4종은 장착 심연 무기 속성을 잇는다 (미장착이면 물리), 공허파괴자 기본 공격은 심연 고정', () => {
    const weaponIds = Object.values(ABYSS_GEMS).filter((g) => g.weapon).map((g) => g.id);
    expect(weaponIds.sort()).toEqual(['flickerStrike', 'orbitSaw', 'weaponClone', 'weaponThrow']);
    const profile = (base) => {
      const p = cleanAbyss(defaultAbyss());
      p.gems = [];
      p.nextGemId = 1;
      p.skillBoard.sockets = ['weaponThrow', null, null, 'orbitSaw', null, null].map((id) => (id ? addGem(p, id) : null));
      if (base) {
        p.equipment.inventory = [{ uid: 1, base, slot: 'weapon', tier: 2, depth: 0, stats: { atk: 3 }, affixes: {}, locked: false }];
        p.equipment.weapon = 1;
        p.nextEquipId = 2;
      }
      return cleanAbyss(p);
    };
    for (const [base, want] of [[null, 'physical'], ['crystalSpear', 'ice'], ['emberStaff', 'fire'], ['minerDrill', 'lightning'], ['voidEdge', 'abyss']]) {
      const p = profile(base);
      const stats = heroStats(p);
      expect(stats.weaponElement).toBe(want);
      const built = buildSkills(p.skillBoard.sockets, p.gems, ABYSS_CLASSES.novice, stats);
      expect([built.q.element, built.e.element]).toEqual([want, want]);
      expect(stats.basicElement).toBe(want);
      p.currentClass = 'voidbreaker';
      expect(heroStats(p).basicElement).toBe('abyss');
    }
    expect(normalizeElement('weapon', 'fire')).toBe('fire');
    expect(normalizeElement('neutral')).toBe('physical');
    expect(normalizeElement('crystal')).toBeNull(); // 몬스터 탄 색 id는 영웅 속성이 아니다
  });

  it('원정에 부른 심연 영웅도 무기·스킬 속성을 가져간다', () => {
    const p = cleanAbyss(defaultAbyss());
    p.gems = [];
    p.nextGemId = 1;
    p.skillBoard.sockets = ['fireball', null, null, 'weaponThrow', null, null].map((id) => (id ? addGem(p, id) : null));
    p.equipment.inventory = [{ uid: 1, base: 'crystalSpear', slot: 'weapon', tier: 2, depth: 0, stats: { atk: 3 }, affixes: {}, locked: false }];
    p.equipment.weapon = 1;
    const hero = buildAbyssHero(cleanAbyss(p));
    expect(hero.element).toBe('ice');
    expect(hero.skills.map((s) => s.element)).toEqual(['fire', 'ice']);
    const state = new GameState({ grid: gridFrom(Array(7).fill('.......')), startUnits: [], startShards: 999, abyssHero: hero, summonCharges: 1 });
    state._summonAbyssHero();
    expect(state.abyssHero.stats.element).toBe('ice');
  });
});

// ── 3. 상성 없음 ────────────────────────────────────────

/** 원정: 속성 하나를 낀 소인이 같은 원래 피해로 대상에게 넣은 실제 피해 */
function expeditionHit(element, monsterId, stageNumber = 1) {
  const equipment = { 'sword:weapon': { weapon: 'sword', mods: { element } } };
  const state = new GameState({ grid: gridFrom(Array(9).fill('.........')), startUnits: [], startShards: 999, equipment, stageNumber });
  const unit = state._spawn(sword, 1, 1, 1);
  const [m] = state._spawnMonsters([monsterId], 6, 6);
  m.hp = 1e9;
  m.def = { ...m.def, damageTakenMul: 1 }; // 6I 단단한 껍질은 속성과 무관한 몬스터 특성이라 뺀다
  state.drainEvents();
  state._damageMonster(m, 100, unit);
  return state.drainEvents().find((e) => e.type === 'damage').amount;
}

describe('6B 상성 없음: 대상·테마에 따라 배율이 달라지지 않는다', () => {
  it.each(ELEMENT_IDS)('%s: 일반 몬스터 종류와 테마가 달라도 같은 피해', (el) => {
    const normal = Object.keys(MONSTERS).filter((id) => !MONSTERS[id].boss);
    const base = expeditionHit(el, normal[0]);
    for (const id of normal) {
      for (let st = 1; st <= THEME_CYCLE.length; st++) expect(expeditionHit(el, id, st), `${id}@${st}`).toBeCloseTo(base);
    }
    const bosses = Object.keys(MONSTERS).filter((id) => MONSTERS[id].boss);
    const b0 = expeditionHit(el, bosses[0]);
    for (const id of bosses) expect(expeditionHit(el, id)).toBeCloseTo(b0);
  });

  it('보스·강적 추가 피해는 심연 속성의 특징일 뿐 다른 속성은 일반 몬스터와 보스에 같은 배율', () => {
    for (const el of ['physical', 'fire', 'ice', 'lightning']) {
      expect(expeditionHit(el, 'golem') / expeditionHit(el, 'mite')).toBeCloseTo(1);
    }
    expect(expeditionHit('abyss', 'golem') / expeditionHit('abyss', 'mite')).toBeCloseTo(E.abyss.strongMul);
  });

  it('심연(탐사)에서도 몬스터 종류가 달라도 같은 피해', () => {
    for (const el of ELEMENT_IDS) {
      const dealt = Object.keys(ABYSS_MONSTERS).map((id) => {
        const s = room();
        const m = s._addMonster({ ...ABYSS_MONSTERS[id], speed: 0, damage: 0, baseCaptureRate: 0 }, CX + 2, CY, { hp: 1e7, maxHp: 1e7 });
        s._hitMonster(m, 100, CX, CY, { element: el, proc: true });
        return 1e7 - m.hp;
      });
      expect(new Set(dealt).size, el).toBe(1);
    }
  });
});

// ── 4. 속성 특징 ────────────────────────────────────────

const CX = 14;
const CY = 12;
const DUMMY = { ...ABYSS_MONSTERS.oreSlime, speed: 0, damage: 0, baseCaptureRate: 0 };

/** 영웅 둘레를 비운 심연 방 */
function room({ rx = 6, ry = 5 } = {}) {
  const p = cleanAbyss(defaultAbyss());
  const s = new AbyssState({ profile: p, seed: 7 });
  for (let i = 0; i < 12; i++) s.spawnedChunks.add(i);
  s.monsters = [];
  s.objects = [];
  for (let y = CY - ry - 1; y <= CY + ry + 1; y++) {
    for (let x = CX - rx - 1; x <= CX + rx + 1; x++) s.map.set(x, y, Math.abs(x - CX) > rx || Math.abs(y - CY) > ry ? T.rock : T.empty);
  }
  Object.assign(s.hero, { x: CX, y: CY, prevX: CX, prevY: CY });
  s.map.fogAt = () => FOG.VISIBLE;
  s.drainEvents();
  return s;
}
const mon = (s, x, y, hp = 5000, def = DUMMY) => s._addMonster(def, x, y, { hp, maxHp: hp });
const ticks = (s, n) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    s.tick();
    out.push(...s.drainEvents());
  }
  return out;
};

describe('6B 특징: 물리', () => {
  it('원정: 무조건 피해 +8%, 외피·중층 블록 채굴 +12% 더 (코어에는 없음)', () => {
    const fire = calcUnitStats({ weapon: pickaxe, element: 'fire' });
    const phys = calcUnitStats({ weapon: pickaxe, element: 'physical' });
    expect(phys.blockDamage / fire.blockDamage).toBeCloseTo(E.physical.damageMul);
    expect(phys.monsterDamage / fire.monsterDamage).toBeCloseTo(E.physical.damageMul);
    const grid = gridFrom(['.....', '.src.', '.....', '.....', '.....']); // 격자는 줄 수만큼의 정사각형
    const state = new GameState({ grid, startUnits: [], startShards: 999 });
    const hit = { x: 0, y: 0, weapon: pickaxe, stats: { bonusShardChance: 0, element: 'physical' } };
    for (const x of [1, 2, 3]) state._damageBlock(x, 1, 10, hit);
    expect(grid.blockAt(1, 1).maxHp - grid.blockAt(1, 1).hp).toBeCloseTo(10 * E.physical.rockMineMul);
    expect(grid.blockAt(2, 1).maxHp - grid.blockAt(2, 1).hp).toBeCloseTo(10 * E.physical.rockMineMul);
    expect(grid.blockAt(3, 1).maxHp - grid.blockAt(3, 1).hp).toBeCloseTo(10); // 코어는 그대로
  });

  it('심연: 암석·단단한 암석 채굴 ×1.08×1.12, 광맥은 ×1.08만', () => {
    const s = room();
    s.map.set(CX + 1, CY, T.hard);
    s.map.set(CX + 2, CY, T.goldVein);
    const before = [s.map.hpAt(CX + 1, CY), s.map.hpAt(CX + 2, CY)];
    s._hitTile(CX + 1, CY, 10, null, 'physical');
    s._hitTile(CX + 2, CY, 10, null, 'physical');
    expect(before[0] - s.map.hpAt(CX + 1, CY)).toBeCloseTo(10 * E.physical.damageMul * E.physical.rockMineMul);
    expect(before[1] - s.map.hpAt(CX + 2, CY)).toBeCloseTo(10 * E.physical.damageMul);
  });
});

describe('6B 특징: 화염', () => {
  it('원정: 적중하면 3초 화상(원래 타격의 12%/초, 다시 맞으면 갱신), 4번째 공격마다 반경 1.1칸 소폭발 35%', () => {
    const equipment = { 'sword:weapon': { weapon: 'sword', mods: { element: 'fire' } } };
    const state = new GameState({ grid: gridFrom(['.......', '.......', '...r...', '.......', '.......']), startUnits: [], startShards: 999, equipment });
    const unit = state._spawn(sword, 1, 3, 2);
    const [m] = state._spawnMonsters(['beetle'], 5, 2);
    m.def = { ...m.def, speed: 0, attackIntervalSec: 999 };
    m.hp = m.maxHp = 1e6;
    state._damageMonster(m, 100, unit);
    expect(m.burn).toMatchObject({ left: 3, dps: 12 });
    const hp = m.hp;
    const n = Math.round(1000 / TICK_MS);
    for (let i = 0; i < n; i++) state._stepMonster(m, TICK_MS / 1000);
    expect(hp - m.hp).toBeCloseTo(12, 0); // 1초에 12
    state._damageMonster(m, 50, unit);
    expect(m.burn).toMatchObject({ left: 3, dps: 12 }); // 시간만 갱신, 더 약한 타격이 화상을 깎지 않는다
    state.drainEvents();
    const block = state.grid.blockAt(3, 2);
    for (let i = 0; i < 3; i++) state._attack(unit, block);
    expect(state.drainEvents().some((e) => e.type === 'elementBurst')).toBe(false);
    state._attack(unit, block);
    const burst = state.drainEvents().find((e) => e.type === 'elementBurst');
    expect(burst).toMatchObject({ element: 'fire', radius: E.fire.explode.radius });
  });

  it('심연: 화상 피해, 4번째 적중마다 소폭발 (소폭발·화상은 다시 세지 않는다)', () => {
    const s = room();
    const a = mon(s, CX + 2, CY);
    const b = mon(s, CX + 2.6, CY + 0.5);
    for (let i = 0; i < 3; i++) s._hitMonster(a, 100, CX, CY, { element: 'fire' });
    expect(s.drainEvents().filter((e) => e.type === 'elementBurst')).toHaveLength(0);
    const bHp = b.hp;
    s._hitMonster(a, 100, CX, CY, { element: 'fire' });
    const ev = s.drainEvents();
    expect(ev.filter((e) => e.type === 'elementBurst')).toHaveLength(1);
    expect(bHp - b.hp).toBe(Math.round(100 * E.fire.explode.ratio));
    expect(s.elementHits.fire).toBe(4);
    const hp = a.hp;
    const out = ticks(s, Math.round(1000 / TICK_MS));
    expect(hp - a.hp).toBe(2 * Math.round(100 * 0.12 * 0.5)); // 약한 소폭발이 화상을 깎지 않는다
    expect(out.filter((e) => e.type === 'monsterHit' && e.dot).length).toBeGreaterThan(0);
    expect(s.elementHits.fire).toBe(4);
    expect(burnOf(100)).toMatchObject({ sec: 3, dps: 12 });
  });
});

describe('6B 특징: 빙결', () => {
  it('감속: 이동 -20%, 공격 간격 ÷0.85, 보스는 절반', () => {
    expect(chillOf(false)).toEqual({ sec: 2.5, moveMul: 0.8, attackSpeedMul: 0.85 });
    const boss = chillOf(true);
    expect(boss.moveMul).toBeCloseTo(0.9);
    expect(boss.attackSpeedMul).toBeCloseTo(0.925);
    const s = room();
    const m = mon(s, CX + 3, CY, 5000, { ...DUMMY, speed: 2 });
    s._hitMonster(m, 10, CX, CY, { element: 'ice' });
    expect(s._moveMul(m)).toBeCloseTo(0.8);
    expect(s._attackMs(m)).toBeCloseTo(DUMMY.attackMs / 0.85);
    ticks(s, Math.round(2600 / TICK_MS));
    expect(s._moveMul(m)).toBe(1);
  });

  it('원정 감속: 이동 속도와 공격 간격', () => {
    const equipment = { 'sword:weapon': { weapon: 'sword', mods: { element: 'ice' } } };
    const state = new GameState({ grid: gridFrom(Array(7).fill('.......')), startUnits: [], startShards: 999, equipment });
    const unit = state._spawn(sword, 1, 1, 1);
    const [m] = state._spawnMonsters(['mite'], 4, 4);
    const speed = m.speed;
    state._damageMonster(m, 1, unit);
    expect(m.speed).toBeCloseTo(speed * 0.8);
    expect(m.chillLeft).toBe(2.5);
  });

  it('5번째 적중마다 최대 체력 5% 보호막, 4초에 한 번', () => {
    const s = room();
    const m = mon(s, CX + 2, CY, 1e6);
    for (let i = 0; i < 5; i++) s._hitMonster(m, 1, CX, CY, { element: 'ice' });
    expect(s.hero.shield).toBe(Math.round(s.hero.maxHp * E.ice.shield.hpPct));
    s.hero.shield = 0;
    for (let i = 0; i < 5; i++) s._hitMonster(m, 1, CX, CY, { element: 'ice' });
    expect(s.hero.shield).toBe(0); // 4초 대기
    s.timeMs += 4000;
    for (let i = 0; i < 5; i++) s._hitMonster(m, 1, CX, CY, { element: 'ice' });
    expect(s.hero.shield).toBeGreaterThan(0);
    const c = {};
    expect([1, 2, 3, 4, 5].map(() => countHit(c, 'ice').shield)).toEqual([false, false, false, false, true]);
  });
});

describe('6B 특징: 번개', () => {
  it('공격 속도 +8% (원정 공격 간격 ÷1.08, 심연 기본 공격 간격 ÷1.08)', () => {
    const fire = calcUnitStats({ weapon: sword, element: 'fire' });
    const bolt = calcUnitStats({ weapon: sword, element: 'lightning' });
    expect(fire.attackIntervalSec / bolt.attackIntervalSec).toBeCloseTo(E.lightning.attackSpeedMul);
    const p = cleanAbyss(defaultAbyss());
    const plain = heroStats(p).attackIntervalMs;
    p.equipment.inventory = [{ uid: 1, base: 'minerDrill', slot: 'weapon', tier: 1, depth: 0, stats: {}, affixes: {}, locked: false }];
    p.equipment.weapon = 1;
    expect(plain / heroStats(cleanAbyss(p)).attackIntervalMs).toBeCloseTo(E.lightning.attackSpeedMul, 1);
  });

  it('적중하면 2.5칸 안 다른 적 하나(가장 가까운)에게 30% 전격', () => {
    const s = room();
    const a = mon(s, CX + 2, CY);
    const near = mon(s, CX + 3.5, CY);
    const far = mon(s, CX + 2, CY + 4);
    s._hitMonster(a, 100, CX, CY, { element: 'lightning' });
    expect(5000 - near.hp).toBe(Math.round(100 * E.lightning.arc.ratio));
    expect(far.hp).toBe(5000);
    expect(s.drainEvents().filter((e) => e.type === 'elementArc')).toHaveLength(1);
    // 원정
    const equipment = { 'sword:weapon': { weapon: 'sword', mods: { element: 'lightning' } } };
    const state = new GameState({ grid: gridFrom(Array(9).fill('.........')), startUnits: [], startShards: 999, equipment });
    const unit = state._spawn(sword, 1, 3, 3);
    const [m1, m2] = state._spawnMonsters(['beetle', 'beetle'], 4, 3);
    m2.x = m1.x + 2;
    for (const m of [m1, m2]) m.hp = m.maxHp = 1e6;
    state._attack(unit, m1);
    expect(1e6 - m2.hp).toBeCloseTo(unit.stats.monsterDamage * E.lightning.arc.ratio);
  });
});

describe('6B 특징: 심연', () => {
  it('보호막 35% 관통: 토벌전 동력 수정 -40% → -26%, 거울 군주 반사 수정 -60% → -39%', () => {
    expect(pierceShield('abyss', RAID_PHASES.shieldMul)).toBeCloseTo(0.74);
    expect(pierceShield('abyss', 0.4)).toBeCloseTo(0.61);
    expect(pierceShield('fire', 0.4)).toBe(0.4);
    const raidHit = (element) => {
      const equipment = { 'pickaxe:weapon': { weapon: 'pickaxe', mods: { element } } };
      const state = new GameState({ raid: 'golem', seed: 3, equipment });
      const boss = state.bosses[0];
      const unit = state._spawn(pickaxe, 1, 1, 1);
      state.crystals = [{}];
      const hp = boss.hp;
      state._damageMonster(boss, 100, unit);
      return hp - boss.hp;
    };
    expect(raidHit('abyss') / raidHit('fire')).toBeCloseTo((0.74 / RAID_PHASES.shieldMul) * E.abyss.strongMul);
    // 심연 거울 군주
    const s = room();
    const lord = mon(s, CX + 2, CY, 1e6, { ...DUMMY, mirrors: { shieldMul: 0.4 } });
    lord.hidden = true;
    mon(s, CX - 3, CY, 100, { ...DUMMY, stationary: true });
    s._hitMonster(lord, 1000, CX, CY, { element: 'fire', proc: true });
    const fireDmg = 1e6 - lord.hp;
    lord.hp = 1e6;
    s._hitMonster(lord, 1000, CX, CY, { element: 'abyss', proc: true });
    expect(1e6 - lord.hp).toBeCloseTo(1000 * 0.61 * E.abyss.strongMul, -1);
    expect(fireDmg).toBe(400);
  });

  it('보스·강적(정예·포탑·히든 보스) 피해 +12%, 일반 몬스터는 그대로', () => {
    const equipment = { 'sword:weapon': { weapon: 'sword', mods: { element: 'abyss' } } };
    const state = new GameState({ grid: gridFrom(['.......', '..rT...', '.......', '.......', '.......', '.......', '.......']), startUnits: [], startShards: 999, equipment });
    const unit = state._spawn(sword, 1, 0, 0);
    const [a, b] = state._spawnMonsters(['beetle', 'beetle'], 5, 2);
    b.elite = true;
    for (const m of [a, b]) m.hp = m.maxHp = 1e6;
    state._damageMonster(a, 100, unit);
    state._damageMonster(b, 100, unit);
    expect((1e6 - b.hp) / (1e6 - a.hp)).toBeCloseTo(E.abyss.strongMul);
    const turret = state.grid.blockAt(3, 1);
    const hp = turret.hp;
    state._damageBlock(3, 1, 10, unit);
    expect(hp - turret.hp).toBeCloseTo(10 * E.abyss.strongMul);
    const s = room();
    const plain = mon(s, CX + 2, CY);
    const hidden = mon(s, CX - 2, CY);
    hidden.hidden = true;
    s._hitMonster(plain, 1000, CX, CY, { element: 'abyss' });
    s._hitMonster(hidden, 1000, CX, CY, { element: 'abyss' });
    expect(5000 - plain.hp).toBe(1000);
    expect(5000 - hidden.hp).toBe(1120);
  });
});

// ── 5. 세이브 v5 호환 ──────────────────────────────────

describe('6B 세이브: v5 그대로, 속성은 저장하지 않는다', () => {
  it('SAVE_VERSION은 6(6H)이고 장비·대장간 세이브 모양에 속성 키가 생기지 않는다', () => {
    expect(SAVE_VERSION).toBe(6);
    const p = cleanAbyss(defaultAbyss());
    p.equipment.inventory = [{ uid: 1, base: 'voidEdge', slot: 'weapon', tier: 4, depth: 30, stats: { atk: 9 }, affixes: {}, locked: false }];
    p.equipment.weapon = 1;
    const cleaned = cleanAbyss(p);
    expect(JSON.stringify(cleaned)).not.toMatch(/"element"/);
    expect(heroStats(cleaned).weaponElement).toBe('abyss'); // 베이스 id로 다시 찾는다
  });

  it('5단계 세이브를 그대로 불러와 다시 저장해도 같다 (무손실)', () => {
    const map = new Map();
    const backend = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
    const save = new SaveStorage(backend);
    const forge = { items: [{ id: 1, recipe: 'w_mage_obsidian_golemCore', level: 3, sockets: [null, 'runeFire'], spent: {} }], equipped: { mage: { weapon: 1 } }, nextItemId: 2, codex: {} };
    const abyss = cleanAbyss(defaultAbyss());
    abyss.equipment.inventory = [{ uid: 1, base: 'stormSigil', slot: 'enchant', tier: 2, depth: 12, stats: { atkSpeed: 3 }, affixes: { visionAdd: 0.6 }, locked: true }];
    save.set('forge', forge);
    save.set('abyss', abyss);
    const raw = [...map.values()].join('');
    const again = new SaveStorage(backend);
    expect(again.get('forge')).toEqual(forge);
    expect(again.get('abyss')).toEqual(abyss);
    expect(raw).not.toMatch(/"element"/);
    expect(itemElement(forge.items[0])).toBe('abyss');
    expect(abyssEquipElement(abyss.equipment.inventory[0].base)).toBe('lightning');
  });
});
