import { describe, it, expect } from 'vitest';
import { GameState } from '../../src/core/GameState.js';
import { MasteryTracker, migrateMasteryV1 } from '../../src/core/MasteryTracker.js';
import { SaveStorage, SAVE_VERSION } from '../../src/core/saveStorage.js';
import { stageInfo } from '../../src/core/stageProgress.js';
import { generateStage } from '../../src/core/stageGenerator.js';
import { calcUnitStats, calcGlobalStats, relicMods, relicStarChances, scaleMods, summonCostAt } from '../../src/core/statCalculator.js';
import { cleanProgress, afterRun, chooseStage, addLoot, cleanMaterials } from '../../src/core/metaProgress.js';
import { createRng } from '../../src/core/rng.js';
import { summon, chooseRelic } from '../../src/core/commands.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { MASTERY, MASTERY_V1_NEEDS } from '../../src/data/mastery.js';
import { RELICS, RELIC_STARS } from '../../src/data/relics.js';
import { MATERIALS, DROPS } from '../../src/data/materials.js';
import { RUNES } from '../../src/data/runes.js';
import { MONSTERS } from '../../src/data/monsters.js';
import { THEMES, STAGES, EXPEDITION_BOSS } from '../../src/data/stages.js';
import { BLOCK_TYPES, SUMMON, PASSIVE_SHARDS_PER_SEC, STAT_LIMITS } from '../../src/data/balance.js';
import { SoundThrottle } from '../../src/view/SoundThrottle.js';
import { gridFrom, tickUntil } from './helpers.js';
import { ELEMENTS } from '../../src/data/elements.js';

// 6B: 무기를 끼지 않은 소인은 물리 속성 → 피해 ×1.08, 외피·중층 블록 채굴 ×1.12 더
const P = ELEMENTS.physical.damageMul;
const ROCK = ELEMENTS.physical.rockMineMul;

const only = (weapon, count = 1) => [{ weapon, count }];
const EMPTY = Array(9).fill('.........');
const backend = (initial = null) => {
  let text = initial;
  return { getItem: () => text, setItem: (_, value) => { text = value; }, peek: () => text };
};

describe('숙련도 지표 (3단계)', () => {
  it('마법사는 블록 1 + 처치 5, 검/방패는 몬스터에게 준 피해만큼 쌓인다', () => {
    const m = new MasteryTracker();
    m.add('mage', 'blocks');
    m.add('mage', 'kills');
    m.add('sword', 'monsterDamage', 37.5);
    m.add('sword', 'blocks');
    m.add('pickaxe', 'kills');
    expect(m.counts).toMatchObject({ mage: 6, sword: 37.5, pickaxe: 0 });
  });

  it('피해가 크면 한 번에 여러 레벨이 오르고 레벨마다 알림이 나온다', () => {
    const state = new GameState({ grid: gridFrom(EMPTY), startUnits: only('sword') });
    state._train('sword', 'monsterDamage', MASTERY.sword.needs[2]);
    const levels = state.drainEvents().filter((e) => e.type === 'masteryUnlocked').map((e) => e.level);
    expect(levels).toEqual([1, 2, 3]);
  });

  it('검/방패 숙련도는 실제로 깎은 체력만큼만 쌓인다 (넘친 피해 제외)', () => {
    const state = new GameState({ grid: gridFrom(EMPTY.map((r, y) => (y === 4 ? '....N....' : r))), startUnits: only('sword') });
    state._damageBlock(4, 4, 9999, { x: 4, y: 4, weapon: WEAPONS.pickaxe, stats: { bonusShardChance: 0 } });
    const [beetle] = state.monsters;
    state._damageMonster(beetle, 99999, state.units[0]);
    expect(state.mastery.counts.sword).toBeCloseTo(MONSTERS.beetle.hp);
  });

  it('세이브 1의 숙련도는 레벨과 레벨 안 진행률을 유지하며 옮겨진다', () => {
    const old = { pickaxe: 1000, sword: 200, mage: 400, hammer: 21000 * 1.5 };
    const moved = migrateMasteryV1(old);
    const p = MASTERY.pickaxe.needs; // 1000 = Lv.3(850)과 Lv.4(1600) 사이 1/5 지점
    expect(moved.pickaxe).toBe(Math.round(p[2] + 0.2 * (p[3] - p[2])));
    for (const id of Object.keys(MASTERY)) {
      const before = new MasteryTracker({});
      before.counts[id] = old[id];
      const levelV1 = MASTERY_V1_NEEDS[id].findIndex((n) => old[id] < n);
      expect(new MasteryTracker(moved).level(id)).toBe(levelV1 === -1 ? 10 : levelV1);
    }
    // 검/방패 200회 = Lv.2(160)와 Lv.3(340) 사이 2/9 지점
    const { needs } = MASTERY.sword;
    expect(moved.sword).toBe(Math.round(needs[1] + (40 / 180) * (needs[2] - needs[1])));
    // 망치 최고 기준을 넘긴 누적치는 비율로 옮긴다 (5C 기준 10,500 × 1.5)
    expect(moved.hammer).toBe(MASTERY.hammer.needs.at(-1) * 1.5);
  });
});

describe('세이브 버전 2', () => {
  it('버전 1 세이브는 읽을 때 옮기고 버전 2로 다시 저장한다', () => {
    const store = backend(JSON.stringify({ version: 1, data: { mastery: { sword: 160, pickaxe: 5 } } }));
    const save = new SaveStorage(store);
    expect(save.get('mastery')).toMatchObject({ sword: MASTERY.sword.needs[1], pickaxe: 4 }); // 7D 곡괭이 기준이 낮아져 5/150 → 4/125
    expect(JSON.parse(store.peek()).version).toBe(SAVE_VERSION);
  });

  it('내보낸 문자열을 다른 기기에서 불러오면 똑같아진다', () => {
    const a = new SaveStorage(backend());
    a.set('mastery', { mage: 300 });
    a.set('materials', { golemCore: 2 });
    const b = new SaveStorage(backend());
    expect(b.importText(a.exportText())).toEqual({ ok: true });
    expect([b.get('mastery'), b.get('materials')]).toEqual([{ mage: 300 }, { golemCore: 2 }]);
  });

  it.each([
    ['', '붙여 넣은'], ['{깨짐', '형식'], ['[1,2]', '이 게임'], ['{"game":"other","version":2,"data":{}}', '이 게임'],
    ['{"version":99,"data":{}}', '버전'], ['{"version":2,"data":[]}', '버전'],
  ])('잘못된 문자열(%s)은 거절하고 지금 세이브를 그대로 둔다', (text, reason) => {
    const save = new SaveStorage(backend());
    save.set('mastery', { pickaxe: 7 });
    const result = save.importText(text);
    expect(result.ok).toBe(false);
    expect(result.reason).toContain(reason);
    expect(save.get('mastery')).toEqual({ pickaxe: 7 });
  });

  it('버전 1로 내보낸 문자열도 불러올 수 있다', () => {
    const save = new SaveStorage(backend());
    expect(save.importText('{"version":1,"data":{"mastery":{"pickaxe":400}}}').ok).toBe(true);
    expect(save.get('mastery').pickaxe).toBe(MASTERY.pickaxe.needs[1]);
  });
});

describe('스테이지 진행', () => {
  it('테마는 암반, 빙결, 기계, 화산 순으로 돌고 체력 배율이 오른다', () => {
    const themes = [1, 2, 3, 4, 5, 6, 10, 12].map((n) => stageInfo(n).theme.id);
    expect(themes).toEqual(['rock', 'ice', 'machine', 'volcano', 'rock', 'ice', 'ice', 'volcano']);
    expect(stageInfo(1)).toMatchObject({ blockHpMul: 1, monsterHpMul: 1, monsterDamageMul: 1 });
    expect(stageInfo(3).blockHpMul).toBeGreaterThan(stageInfo(2).blockHpMul);
    expect(stageInfo(0).number).toBe(1);
  });

  it('보스: 5 골렘, 10 수호자와 골렘, 15부터 심연 보스 셋을 거쳐 되풀이된다', () => {
    expect([1, 4, 5, 9, 10, 15, 20, 25, 30, 35, 40, 45, 50].map((n) => stageInfo(n).bosses)).toEqual([
      [], [], ['golem'], [], ['guardian', 'golem'], ['caveLord'], ['crystalQueen'], ['abyssColossus'], ['guardian', 'golem'],
      ['caveLord'], ['crystalQueen'], ['abyssColossus'], ['guardian', 'golem'],
    ]);
  });

  it('스테이지 체력 배율이 모든 블록에 곱해진다', () => {
    const grid = generateStage(STAGES.lump, createRng(3), 1.5);
    const core = grid.blocks.find((b) => b?.type === 'core');
    expect([core.hp, core.maxHp]).toEqual([BLOCK_TYPES.core.hp * 1.5, BLOCK_TYPES.core.hp * 1.5]);
  });

  it('최고 스테이지는 클리어해야 열리고, 열린 곳까지만 고를 수 있다', () => {
    let p = cleanProgress(null);
    expect(p).toEqual({ best: 1, current: 1 });
    p = afterRun(p, 1, 'defeat');
    expect(p.best).toBe(1);
    p = afterRun(p, 1, 'clear');
    expect(p).toEqual({ best: 2, current: 2 }); // 새로 열린 곳을 고른 채로 로비에 간다
    expect(afterRun(p, 1, 'clear')).toEqual({ best: 2, current: 1 }); // 깬 곳을 다시 돌면 그대로
    expect(afterRun(p, 2, 'defeat')).toEqual({ best: 2, current: 2 });
    expect(chooseStage(p, 2).current).toBe(2);
    expect(chooseStage(p, 9).current).toBe(2);
    expect(cleanProgress({ best: 'x', current: -3 })).toEqual({ best: 1, current: 1 });
  });
});

describe('덩어리 기믹', () => {
  it('[한기] 빙결 수정에서는 근접 소인만 공격·이동이 15% 느려진다', () => {
    const fieldMods = [{ appliesTo: THEMES.ice.gimmick.appliesTo, mods: THEMES.ice.gimmick.mods }];
    for (const weapon of Object.values(WEAPONS)) {
      const cold = calcUnitStats({ weapon, fieldMods });
      const melee = weapon.range === 0;
      expect(cold.speed).toBeCloseTo(weapon.speed * (melee ? 0.85 : 1));
      expect(cold.attackIntervalSec).toBeCloseTo(weapon.attackIntervalSec / (melee ? 0.85 : 1));
    }
    const state = new GameState({ grid: gridFrom(EMPTY), stageNumber: 2, startUnits: only('hammer') });
    expect(state.units[0].stats.speed).toBeCloseTo(WEAPONS.hammer.speed * 0.85);
  });

  it('[자가 수복] 8초마다 상처 난 노출 중층 블록이 최대 체력 10%를 회복한다', () => {
    const grid = gridFrom(['.....', '.rrr.', '.rsr.', '.rrr.', '.....']);
    const state = new GameState({ grid, stageNumber: 3, startUnits: [] , startShards: 999 });
    const hurt = grid.blockAt(1, 1);
    hurt.hp = 10;
    const outer = grid.blockAt(2, 2);
    outer.hp = 1; // 노출되지 않은 블록은 대상이 아니다
    for (let i = 0; i < 159; i++) state.tick();
    expect(hurt.hp).toBe(10);
    state.tick();
    expect(hurt.hp).toBeGreaterThan(10);
    expect(hurt.hp).toBeLessThanOrEqual(10 + hurt.maxHp * 0.1 + 1e-9);
    expect(outer.hp).toBe(1);
    expect(state.drainEvents().some((e) => e.type === 'blocksRepaired')).toBe(true);
  });

  it('[지열 분출] 10초마다 경고하고 1.5초 뒤 주변 소인에게 피해를 준다', () => {
    const grid = gridFrom(['.......', '.......', '..rrr..', '..rrr..', '..rrr..', '.......', '.......']);
    for (const b of grid.blocks) if (b) b.hp = 1e9; // 분출 지점(노출 블록 옆)이 사라지지 않게
    const state = new GameState({ grid, stageNumber: 4, startUnits: only('sword', 6) });
    const events = [];
    tickUntil(state, () => {
      events.push(...state.drainEvents());
      return events.some((e) => e.type === 'ventErupted');
    }, 300);
    const warn = events.findIndex((e) => e.type === 'ventWarning');
    const erupt = events.findIndex((e) => e.type === 'ventErupted');
    expect(warn).toBeGreaterThan(-1);
    expect(erupt).toBeGreaterThan(warn);
    const spot = events[erupt];
    expect(state.grid.isOpen(spot.x, spot.y)).toBe(true);
    expect(state.elapsedMs).toBeGreaterThanOrEqual(11500);
  });
});

describe('보스', () => {
  /** 외피 한 겹, 중층 두 겹, 가운데 3×3 코어. 왼쪽에서 두 칸을 파면 코어 옆 블록(3,5)이 노출된다 */
  const ROWS = [
    '...........', '.sssssssss.', '.srrrrrrrs.', '.srrrrrrrs.', '.srrcccrrs.', '.srrcccrrs.',
    '.srrcccrrs.', '.srrrrrrrs.', '.srrrrrrrs.', '.sssssssss.', '...........',
  ];
  const breakAt = (state, x, y) => state._damageBlock(x, y, 1e6, { x, y, weapon: WEAPONS.pickaxe, stats: { bonusShardChance: 0 } });
  const openRing = (state) => {
    breakAt(state, 1, 5);
    breakAt(state, 2, 5);
  };

  it('코어와 맞닿은 블록이 처음 노출되면 스테이지 보스가 나오고, 한 번만 나온다', () => {
    const state = new GameState({ grid: gridFrom(ROWS), stageNumber: 10, startUnits: [] , startShards: 999 });
    breakAt(state, 1, 5);
    breakAt(state, 1, 2);
    breakAt(state, 2, 2); // 아직 코어 옆이 아니다
    expect(state.monsters).toHaveLength(0);
    breakAt(state, 2, 5); // 이제 코어 옆 (3,5)가 노출된다
    const ids = state.monsters.map((m) => m.def.id);
    expect(ids).toEqual(['guardian', 'golem']);
    expect(state.drainEvents().some((e) => e.type === 'bossSpawned')).toBe(true);
    breakAt(state, 3, 5);
    expect(state.monsters).toHaveLength(2);
  });

  it('보스 체력과 피해에 스테이지 배율이 곱해진다', () => {
    const state = new GameState({ grid: gridFrom(ROWS), stageNumber: 5, startUnits: [], startShards: 999 });
    openRing(state);
    const [golem] = state.bosses;
    expect(golem.maxHp).toBeCloseTo(MONSTERS.golem.hp * EXPEDITION_BOSS.hpMul * stageInfo(5).map.boss.hpMul * stageInfo(5).monsterHpMul);
    expect(golem.damage).toBeCloseTo(MONSTERS.golem.damage * EXPEDITION_BOSS.damageMul * stageInfo(5).map.boss.damageMul * stageInfo(5).monsterDamageMul);
  });

  it('보스를 잡지 않아도 코어를 모두 부수면 클리어', () => {
    const state = new GameState({ grid: gridFrom(ROWS), stageNumber: 5, startUnits: [], startShards: 999 });
    openRing(state);
    expect(state.bosses).toHaveLength(1);
    breakAt(state, 3, 5); // 6O: 코어는 드러난 뒤에만 부서지므로 옆을 파고 여러 번 훑는다
    for (let n = 0; n < 3; n++) for (let y = 4; y <= 6; y++) for (let x = 4; x <= 6; x++) breakAt(state, x, y);
    expect(state.result).toBe('clear');
    expect(state.loot.golemCore).toBeUndefined();
  });

  it('보스를 처치하면 전용 재료를 확정으로 얻고, 심연 룬은 확률이다 (6I)', () => {
    const state = new GameState({ grid: gridFrom(ROWS), stageNumber: 10, startUnits: only('sword'), startShards: 999 });
    openRing(state);
    for (const boss of state.bosses) state._damageMonster(boss, 1e6, state.units[0]);
    expect(state.loot).toMatchObject({ golemCore: 1, guardianHeart: 1 });
    expect(state.runeLoot.every((r) => RUNES[r.id])).toBe(true); // 6H: 룬은 따로 쌓인다
    expect(state.bossesKilled).toBe(2);
  });

  it('골렘의 범위 공격은 노린 소인 주변의 소인도 함께 맞힌다', () => {
    const state = new GameState({ grid: gridFrom(ROWS), stageNumber: 5, startUnits: only('sword', 3), startShards: 999 });
    openRing(state);
    const [golem] = state.bosses;
    state.units.forEach((u, i) => Object.assign(u, { x: 1 + i * 0.4, y: 5, cell: { x: 1, y: 5 } }));
    Object.assign(golem, { x: 2.6, y: 5, cooldown: 0, prey: state.units[1], repathLeft: 99 });
    state._stepMonster(golem, 0.05);
    expect(state.units.filter((u) => u.hp < u.maxHp).length).toBeGreaterThan(1);
  });

  it('거인 사냥꾼은 보스에게만 추가 피해를 준다', () => {
    const state = new GameState({ grid: gridFrom(ROWS), stageNumber: 5, startUnits: only('sword'), startShards: 999 });
    state.relicOffer = [{ id: 'giantSlayer', star: 2 }];
    state.applyCommand(chooseRelic('giantSlayer'));
    openRing(state);
    const [golem] = state.bosses;
    state._damageMonster(golem, 10, state.units[0]);
    expect(golem.maxHp - golem.hp).toBeCloseTo(14);
  });
});

describe('유물 24종과 등급', () => {
  it('병종별 4종씩 16종과 공통 8종', () => {
    const list = Object.values(RELICS);
    expect(list).toHaveLength(24);
    for (const weapon of Object.keys(WEAPONS)) expect(list.filter((r) => r.weapon === weapon)).toHaveLength(4);
    expect(list.filter((r) => !r.weapon)).toHaveLength(8);
    for (const r of list) for (let star = 1; star <= 5; star++) expect(r.desc(relicMods(r.id, star))).not.toMatch(/NaN|undefined/);
  });

  it('등급이 오를수록 효과가 커진다. Add는 배율을 곱하고 Mul은 거듭제곱한다', () => {
    const k = RELIC_STARS.scale;
    expect([1, 2, 3, 4, 5].map((s) => relicMods('diamondEdge', s).blockDamageAdd)).toEqual(k.map((x) => 2 * x));
    expect(relicMods('overloadHammer', 5).attackIntervalMul).toBeCloseTo(0.8 ** k[4]);
    expect(scaleMods({ aAdd: 2, bMul: 0.5, c: 'x' }, 2)).toEqual({ aAdd: 4, bMul: 0.25, c: 'x' });
  });

  it('등급이 다른 같은 유물도 모두 합쳐진다', () => {
    const relics = [{ id: 'diamondEdge', star: 1 }, { id: 'diamondEdge', star: 5 }];
    const { blockDamage } = calcUnitStats({ weapon: WEAPONS.pickaxe, relics });
    expect(blockDamage).toBeCloseTo((WEAPONS.pickaxe.blockDamage + 2 * (RELIC_STARS.scale[0] + RELIC_STARS.scale[4])) * P);
  });

  it('등급 확률은 합이 1이고, 스테이지와 뽑은 수가 늘면 높은 등급이 조금씩 늘어난다', () => {
    const base = relicStarChances(1, 0);
    expect(base).toEqual(RELIC_STARS.chances);
    const later = relicStarChances(10, 8);
    expect(later[0]).toBeLessThan(base[0]);
    expect(later[4]).toBeGreaterThan(base[4]);
    for (const c of [base, later, relicStarChances(999, 999)]) {
      expect(c.reduce((a, b) => a + b)).toBeCloseTo(1);
      expect(c[0]).toBeGreaterThanOrEqual(RELIC_STARS.minCommon - 1e-9);
    }
  });

  it('공통 유물: 코어 피해, 보급 속도, 소환 할인(하한), 이동 속도', () => {
    const own = (id, star = 2, n = 1) => Array(n).fill({ id, star });
    expect(calcGlobalStats({ relics: own('coreDrill') }).coreDamageMul).toBeCloseTo(1.3);
    expect(calcGlobalStats({ relics: own('supplyLine') }).passivePerSec).toBeCloseTo(PASSIVE_SHARDS_PER_SEC * 1.5);
    const cost = (relics) => summonCostAt(0, calcGlobalStats({ relics }).summonDiscount);
    expect(cost(own('recruitBanner'))).toBe(Math.round(SUMMON.cost * 0.9));
    expect(cost(own('recruitBanner', 5, 10))).toBe(SUMMON.minCost);
    expect(calcUnitStats({ weapon: WEAPONS.mage, relics: own('windBoots') }).speed).toBeCloseTo(WEAPONS.mage.speed * 1.12);
  });

  it('폭렬 구슬과 납 추는 숙련도 특성이 없어도 효과가 생기고, 있으면 더해진다', () => {
    const { mage, hammer } = WEAPONS;
    expect(calcUnitStats({ weapon: mage, relics: [{ id: 'blastOrb', star: 2 }] }).blast).toEqual({ radius: 1, ratio: 0.3 });
    expect(calcUnitStats({ weapon: mage, masteryLevel: 5, relics: [{ id: 'blastOrb', star: 2 }] }).blast.ratio).toBeCloseTo(0.7);
    expect(calcUnitStats({ weapon: hammer, relics: [{ id: 'leadWeight', star: 2 }] }).slow).toEqual({ mul: 0.8, sec: 0.5 });
    const heavy = calcUnitStats({ weapon: hammer, masteryLevel: 5, relics: Array(9).fill({ id: 'leadWeight', star: 5 }) });
    expect(heavy.slow.mul).toBe(STAT_LIMITS.minSlowMul);
  });

  it('코어 천공기는 코어 블록 피해만 늘린다', () => {
    const grid = gridFrom(['.....', '.sc..', '.....']);
    const state = new GameState({ grid, startUnits: [] , startShards: 999 });
    state.relicOffer = [{ id: 'coreDrill', star: 2 }];
    state.applyCommand(chooseRelic('coreDrill'));
    const hit = { x: 0, y: 0, weapon: WEAPONS.pickaxe, stats: { bonusShardChance: 0 } };
    state._damageBlock(2, 1, 100, hit);
    state._damageBlock(1, 1, 5, hit);
    expect(grid.blockAt(2, 1).maxHp - grid.blockAt(2, 1).hp).toBeCloseTo(130);
    expect(grid.blockAt(1, 1).maxHp - grid.blockAt(1, 1).hp).toBeCloseTo(5 * ROCK); // 외피는 물리 채굴 보너스만
  });

  it('소환 비용 할인이 실제 소환에 적용된다', () => {
    const state = new GameState({ grid: gridFrom(EMPTY), startUnits: [], startShards: 100 });
    state.relicOffer = [{ id: 'recruitBanner', star: 2 }];
    state.applyCommand(chooseRelic('recruitBanner'));
    state.applyCommand(summon());
    expect(state.shards).toBe(100 - Math.round(SUMMON.cost * 0.9));
    expect(state.summonCost).toBeLessThan(SUMMON.cost);
  });
});

describe('재료와 룬', () => {
  it('드롭 표의 id는 모두 정의된 재료이고, 재료는 지역 4·부산물 4·특수 2종이다 (6H: 룬은 따로)', () => {
    const kinds = Object.values(MATERIALS).reduce((acc, m) => ({ ...acc, [m.kind]: (acc[m.kind] ?? 0) + 1 }), {});
    expect(kinds).toEqual({ region: 4, byproduct: 4, special: 2 });
    const ids = [...DROPS.midBlock, ...DROPS.clear, ...Object.values(DROPS.monsters).flat()].map((d) => d.id);
    for (const id of ids) expect(id.startsWith('theme.') || !!MATERIALS[id] || !!RUNES[id]).toBe(true);
    for (const theme of Object.values(THEMES)) {
      expect(MATERIALS[theme.material].kind).toBe('region');
      expect(theme.runes.every((id) => RUNES[id])).toBe(true);
    }
    for (const id of Object.keys(DROPS.monsters)) expect(MONSTERS[id]).toBeDefined();
  });

  it('클리어하면 그 테마의 주재료를 받고, 중층 블록에서도 가끔 나온다', () => {
    const grid = gridFrom(['.....', '.rc..', '.....']);
    const state = new GameState({ grid, stageNumber: 3, startUnits: [], startShards: 999 });
    state.rng = () => 0; // 모든 확률 드롭 성공
    const hit = { x: 0, y: 0, weapon: WEAPONS.pickaxe, stats: { bonusShardChance: 0 } };
    state._damageBlock(1, 1, 1e6, hit);
    expect(state.loot.ancientGear).toBe(1);
    state._damageBlock(2, 1, 1e6, hit);
    expect(state.result).toBe('clear');
    expect(state.loot).toMatchObject({ ancientGear: 5 });
    expect(state.runeLoot.some((r) => state.stage.theme.runes.includes(r.id))).toBe(true);
  });

  it('판이 끝난 전리품을 보유량에 더하고 이상한 값은 버린다', () => {
    expect(addLoot({ rockShard: 2, junk: 5, miteJaw: -1 }, { rockShard: 1, miteJaw: 3, nope: 9 })).toEqual({ rockShard: 3, miteJaw: 3 });
    expect(cleanMaterials('x')).toEqual({});
  });
});

describe('효과음 동시 재생 제한', () => {
  const limits = { maxVoices: 3, defaultGapMs: 50, gapMs: { hit: 40 } };

  it('같은 소리는 간격 안에 한 번만, 전체는 동시 재생 수까지만', () => {
    const t = new SoundThrottle(limits);
    expect(t.allow('hit', 0, 100)).toBe(true);
    expect(t.allow('hit', 30, 100)).toBe(false);
    expect(t.allow('hit', 40, 100)).toBe(true);
    expect(t.allow('boom', 41, 100)).toBe(true);
    expect(t.allow('ding', 42, 100)).toBe(false); // 3개가 울리는 중
    expect(t.allow('ding', 101, 100)).toBe(true); // 첫 소리가 끝났다
  });

  it('150명이 한 틱에 동시에 때려도 소리는 상한을 넘지 않는다', () => {
    const t = new SoundThrottle({ maxVoices: 14, defaultGapMs: 60, gapMs: { a: 45, b: 60, c: 70, d: 90 } });
    let played = 0;
    for (let ms = 0; ms < 2000; ms += 50) {
      for (let i = 0; i < 150; i++) if (t.allow('abcd'[i % 4], ms + i * 0.01, 200)) played++;
      expect(t.playing).toBeLessThanOrEqual(14);
    }
    expect(played).toBeLessThan(200);
  });
});
