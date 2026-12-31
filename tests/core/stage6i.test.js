// MVP 6I: 원정 전용 몬스터 8종, 맵 크기별 마릿수, 준보스, 양방향 드롭, 소환권 극희귀화
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { GameState } from '../../src/core/GameState.js';
import { stageInfo } from '../../src/core/stageProgress.js';
import { rollExpeditionGem, rollAbyssToExpedition } from '../../src/core/crossDrops.js';
import { createRng } from '../../src/core/rng.js';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { TILE_CODES } from '../../src/core/abyss/AbyssMap.js';
import { defaultAbyss, cleanAbyss, settleRun } from '../../src/core/abyss/abyssProfile.js';
import { addSummonCharge, artifactBonus } from '../../src/core/abyss/abyssPets.js';
import { buildAbyssHero } from '../../src/core/abyssHero.js';
import { SAVE_VERSION } from '../../src/core/saveStorage.js';
import { MONSTERS, NEST_POOLS, SUB_BOSSES } from '../../src/data/monsters.js';
import { ABYSS_MONSTERS } from '../../src/data/abyssMonsters.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { THEME_CYCLE } from '../../src/data/stages.js';
import { MATERIALS, DROPS } from '../../src/data/materials.js';
import { RUNES } from '../../src/data/runes.js';
import { ABYSS_GEMS } from '../../src/data/abyssSkills.js';
import { ABYSS_SUMMON_CHARGES, ABYSS_HERO_SUMMON } from '../../src/data/abyssPets.js';
import { MONSTER_VIEW, SPRITE_VIEW } from '../../src/view/theme.js';
import { gridFrom } from './helpers.js';

const NEW = ['gravelCrab', 'caveShroom', 'icicleHare', 'frostCrab', 'gearBug', 'shieldDrone', 'emberLizard', 'magmaSnail'];
const OPEN = Array(11).fill('...........');
const field = (opts = {}) => new GameState({ grid: gridFrom(OPEN), startUnits: [], startShards: 999, ...opts });
const both = { cleared: { golem: 1, guardian: 1 } };
/** 지도 안의 둥지를 모두 열어 나온 몬스터 */
function hatchAll(stageNumber, seed, raids = null) {
  const s = new GameState({ stageNumber, seed, startUnits: [], raids });
  for (const b of s.grid.blocks.filter((x) => x && NEST_POOLS[x.type])) s._hatch(b);
  return s;
}

describe('6I 원정 전용 몬스터', () => {
  it('세이브 버전은 7 (6L)', () => expect(SAVE_VERSION).toBe(7));

  it('8종 모두 그림 목록·표시 설정·드롭이 있고 심연과 한 풀을 쓴다', () => {
    const { sprites } = JSON.parse(readFileSync(new URL('../../public/assets/manifest.json', import.meta.url), 'utf8'));
    for (const id of NEW) {
      const sheet = Object.values(sprites).find((x) => x.role === 'mob' && x.id === id);
      expect(sheet, id).toMatchObject({ frames: 2, frameWidth: 64, frameHeight: 64 });
      expect(existsSync(new URL(`../../public/assets/${sheet.url.split('?')[0]}`, import.meta.url))).toBe(true);
      expect(MONSTER_VIEW[id]).toBeTruthy();
      expect(SPRITE_VIEW.mob[id]).toBeGreaterThan(0);
      expect(DROPS.monsters[id].length).toBeGreaterThan(0);
    }
    // 7F 원정과 심연이 같은 24종을 쓴다 (7G)
    expect(Object.keys(MONSTERS).filter((id) => ABYSS_MONSTERS[id])).toHaveLength(24);
  });

  it('테마마다 자기 둥지 풀만 쓰고, 두 스테이지 묶음에서 8종이 모두 나온다', () => {
    const seen = new Set();
    for (const theme of THEME_CYCLE) {
      const allowed = [...Object.keys(NEST_POOLS.nest[theme]), ...Object.keys(NEST_POOLS.eliteNest[theme])];
      for (const id of allowed) expect(MONSTERS[id] && !MONSTERS[id].boss).toBe(true);
      const stage = THEME_CYCLE.indexOf(theme) + 1;
      for (let seed = 1; seed <= 6; seed++) for (const m of hatchAll(stage, seed).monsters) {
        expect(allowed).toContain(m.def.id);
        seen.add(m.def.id);
      }
    }
    for (const id of NEW) expect(seen).toContain(id);
  });

  it('맵이 클수록 많이 나온다: 32칸 17, 40칸 24, 46칸 35~38, 52칸 44~56 (실루엣 전부 배치 성공)', () => {
    for (let n = 1; n <= 30; n++) {
      const size = stageInfo(n).map.gridSize;
      const [min, max] = { 32: [15, 17], 40: [22, 24], 46: [33, 38], 52: [42, 56] }[size];
      for (let seed = 1; seed <= 4; seed++) for (const raids of [null, both]) {
        const count = hatchAll(n, seed * 97 + n, raids).monsters.length;
        expect(count, `${n}스테이지`).toBeGreaterThanOrEqual(min);
        expect(count, `${n}스테이지`).toBeLessThanOrEqual(max);
      }
    }
  }, 20000); // 120판을 돌려 다른 테스트와 겹치면 5초를 넘는다
});

describe('6I 몬스터 특성', () => {
  const duel = (id, ux = 5, weapon = 'sword') => {
    const s = field();
    const [m] = s._spawnMonsters([id], 2, 5);
    const u = s._spawn(WEAPONS[weapon], 1, ux, 5);
    u.hp = u.maxHp = 1e6;
    return { s, m, u };
  };

  it('단단한 껍질은 피해를 줄인다', () => {
    const { s, m, u } = duel('gravelCrab');
    s._damageMonster(m, 40, u);
    const rock = duel('mite');
    rock.m.hp = rock.m.maxHp = MONSTERS.gravelCrab.hp;
    rock.s._damageMonster(rock.m, 40, rock.u);
    expect(m.maxHp - m.hp).toBeCloseTo((rock.m.maxHp - rock.m.hp) * MONSTERS.gravelCrab.damageTakenMul);
  });

  it('동굴 버섯은 사거리에서 멈춰 쏘고 독을 남긴다. 벽 너머로는 쏘지 않는다', () => {
    const { s, m, u } = duel('caveShroom');
    u.stats = { ...u.stats, speed: 0 };
    for (let i = 0; i < 120 && !u.poison; i++) s.tick();
    expect(u.poison).toBeTruthy();
    expect(m.distanceTo(u)).toBeGreaterThan(1.5);
    const wall = new GameState({ grid: gridFrom(OPEN.map((r) => `${r.slice(0, 4)}s${r.slice(5)}`)), startUnits: [], startShards: 999 });
    const [shroom] = wall._spawnMonsters(['caveShroom'], 2, 5);
    wall._spawn(WEAPONS.sword, 1, 6, 5);
    wall.tick();
    wall._stepMonster(shroom, 5);
    expect(wall.enemyShots).toHaveLength(0);
  });

  it('고드름 토끼는 돌진해서 빠르게 붙는다', () => {
    const { s, m } = duel('icicleHare', 6);
    for (let i = 0; i < 120 && !(m.dashLeft > 0); i++) s.tick();
    expect(m.speed).toBeCloseTo(MONSTERS.icicleHare.speed * MONSTERS.icicleHare.dash.speedMul);
  });

  it('서리 집게게를 근접으로 때리면 느려진다', () => {
    const { s, m, u } = duel('frostCrab', 3);
    const before = u.moveSpeed;
    s._damageMonster(m, 1, u);
    expect(u.moveSpeed).toBeCloseTo(before * MONSTERS.frostCrab.chillTouch.moveMul);
    m.hp = 0;
    for (let i = 0; i < 60; i++) s._stepUnit(u, 0.05);
    expect(u.chillLeft).toBe(0);
  });

  it('방패 드론의 보호막이 먼저 닳고, 톱니벌레는 가장 빠르게 때린다', () => {
    const { s, m, u } = duel('shieldDrone');
    for (let i = 0; i < 200 && !m.barrier; i++) s.tick();
    expect(m.barrier).toBeGreaterThan(0);
    m.hp = m.maxHp;
    s._damageMonster(m, 5, u);
    expect(m.hp).toBe(m.maxHp);
    const normal = Object.values(MONSTERS).filter((x) => !x.boss);
    expect(Math.min(...normal.map((x) => x.attackIntervalSec))).toBe(MONSTERS.gearBug.attackIntervalSec);
  });

  it('용암 달팽이는 죽을 때 둘레의 소인에게 폭발 피해를 준다', () => {
    const { s, m, u } = duel('magmaSnail', 3);
    s._damageMonster(m, 1e6, u);
    expect(u.hp).toBeLessThan(u.maxHp);
    expect(s.drainEvents().some((e) => e.type === 'monsterBurst')).toBe(true);
  });
});

describe('6I 준보스', () => {
  const subs = (stage, raids) => hatchAll(stage, 7, raids).monsters.filter((m) => m.sub).map((m) => m.def.id).sort();

  it('토벌전을 깨야 나오고, 정식 보스가 나오는 스테이지와 이른 스테이지는 뺀다', () => {
    expect(subs(7, null)).toEqual([]);
    expect(subs(7, { cleared: {} })).toEqual([]);
    expect(subs(3, both)).toEqual([]);
    expect(subs(7, both)).toEqual(['golem']);
    expect(subs(12, both)).toEqual(['golem', 'guardian']);
    expect(subs(12, { cleared: { guardian: 2 } })).toEqual(['guardian']);
    expect(subs(15, both)).toEqual(['guardian']); // 골렘 정식 보스
    expect(subs(20, both)).toEqual([]);
  });

  it('약해진 체력·피해·크기, 패턴 하나, 처치하면 준보스 드롭 (정식 보스 처치로 세지 않는다)', () => {
    const s = hatchAll(12, 7, both);
    const g = s.monsters.find((m) => m.sub && m.def.id === 'golem');
    const S = SUB_BOSSES.golem;
    const mul = s.stage.monsterHpMul;
    expect(g.maxHp).toBeCloseTo(MONSTERS.golem.hp * S.hpMul * mul);
    expect(g.damage).toBeCloseTo(MONSTERS.golem.damage * S.damageMul * s.stage.monsterDamageMul);
    expect(g.def.sizeMul).toBe(0.8);
    expect(g.def.skills.order).toEqual(['quake']);
    expect(g.def.shell).toBeUndefined();
    expect(MONSTERS.golem.skills.order).toEqual(['quake', 'shell']); // 원본은 그대로
    const u = s._spawn(WEAPONS.sword, 1, 1, 1);
    s._damageMonster(g, 1e9, u);
    expect(s.bossesKilled).toBe(0);
    expect(s.loot[s.stage.theme.material]).toBeGreaterThanOrEqual(3);
    expect(s.loot.golemCore).toBeUndefined();
  });
});

describe('6I 양방향 드롭', () => {
  const N = 6000;
  const gems = (place, opts) => {
    const rng = createRng(11);
    return Array.from({ length: N }, () => rollExpeditionGem(rng, place, opts)).filter(Boolean);
  };
  const toExp = (place, depth) => {
    const rng = createRng(12);
    const out = { runes: [], gear: [], materials: [] };
    for (let i = 0; i < N; i++) {
      const r = rollAbyssToExpedition(rng, place, { depth, region: 'rockShard' });
      for (const k of Object.keys(out)) out[k].push(...r[k]);
    }
    return out;
  };
  const avg = (list, key) => list.reduce((n, x) => n + x[key], 0) / list.length;

  it('원정: 초반에도 심연 젬이 조금 나오고, 11·21스테이지와 토벌전에서 훨씬 많이·높은 등급으로 나온다', () => {
    const [a, b, c] = [1, 11, 21].map((stageNumber) => gems('clear', { stageNumber }));
    expect(a.length).toBeGreaterThan(0);
    expect(a.every((g) => g.tier === 1 && ABYSS_GEMS[g.id])).toBe(true);
    expect(b.length).toBeGreaterThan(a.length * 2);
    expect(c.length).toBeGreaterThan(b.length);
    expect(avg(c, 'tier')).toBeGreaterThan(avg(b, 'tier'));
    expect(b.some((g) => g.tier === 3)).toBe(true);
    for (const raidId of ['golem', 'guardian']) expect(gems('raid', { raidId }).length).toBeGreaterThan(b.length);
  });

  it('심연: Act 1에서도 원정 룬·장비가 나오고, 깊을수록·좋은 자리일수록 많고 좋다', () => {
    const near = toExp('golden', 10);
    const deep = toExp('golden', 160);
    expect(near.runes.length * near.gear.length).toBeGreaterThan(0);
    expect(near.runes.every((r) => RUNES[r.id])).toBe(true);
    expect(near.materials.every((m) => MATERIALS[m.id])).toBe(true);
    expect(deep.runes.length).toBeGreaterThan(near.runes.length * 2);
    expect(avg(deep.gear, 'rarity')).toBeGreaterThan(avg(near.gear, 'rarity') + 0.5);
    expect(avg(deep.gear.filter((g) => g.sockets), 'sockets')).toBeGreaterThan(avg(near.gear.filter((g) => g.sockets), 'sockets'));
    expect(deep.runes.some((r) => r.tier >= 3)).toBe(true);
    for (const place of ['abyss', 'actBoss', 'hiddenBoss']) expect(toExp(place, 160).gear.length).toBeGreaterThan(deep.gear.length);
  });

  it('심연에서 얻은 강화 재료·룬·장비는 쓰러져도 그대로 정산된다', () => {
    const s = new AbyssState({ profile: cleanAbyss(defaultAbyss()), seed: 3 });
    for (let i = 0; i < 400; i++) s._expeditionDrops('abyss', 160, 0, 0);
    expect(s.loot.gear.length * s.loot.runes.length).toBeGreaterThan(0);
    const r = settleRun(s.profile, {}, { ...s.summary(), outcome: 'dead' });
    expect(r.kept.gear).toHaveLength(s.loot.gear.length);
    expect(r.kept.runes).toHaveLength(s.loot.runes.length);
    expect(r.materials).toEqual(s.loot.banked);
  });

  it('원정 판에서 얻은 젬은 gemLoot에 쌓이고 이벤트가 난다', () => {
    const s = field({ stageNumber: 21 });
    for (let i = 0; i < 60; i++) s._rollGem('boss', null);
    expect(s.gemLoot.length).toBeGreaterThan(20);
    expect(s.drainEvents().filter((e) => e.kind === 'gem')).toHaveLength(s.gemLoot.length);
  });

  it('[수정 그물]은 룬 드롭 확률을 배율로 올린다', () => {
    expect(artifactBonus({ crystalSpider: { count: 1 } }).field.runeChanceMul).toBeGreaterThan(1);
    expect(artifactBonus({}).field.runeChanceMul).toBe(1);
  });
});

describe('6I 심연 영웅 소환권', () => {
  const tickets = (fn) => {
    const s = new AbyssState({ profile: cleanAbyss(defaultAbyss()), seed: 5 });
    let n = 0;
    s._gainSummonCharge = () => { n += 1; };
    fn(s);
    return n;
  };

  it('일반 광맥과 100m 위에서는 나오지 않고, 100m 아래 수정 광맥에서 약 0.15%', () => {
    expect(tickets((s) => { for (let i = 0; i < 20000; i++) s._veinDrops(5, 120, TILE_CODES.goldVein); })).toBe(0);
    expect(tickets((s) => { for (let i = 0; i < 20000; i++) s._veinDrops(5, 80, TILE_CODES.crystalVein); })).toBe(0);
    const n = tickets((s) => { for (let i = 0; i < 40000; i++) s._veinDrops(5, 120, TILE_CODES.crystalVein); });
    expect(n / 40000).toBeGreaterThan(0.0008);
    expect(n / 40000).toBeLessThan(0.0023);
    expect(ABYSS_SUMMON_CHARGES).toMatchObject({ actBossChance: 0.03, bossFromAct: 3, hiddenBossChance: 0.08 });
  });

  it('새로 얻는 것은 5장까지. 전부터 더 가진 소환권은 그대로', () => {
    const p = cleanAbyss({ ...defaultAbyss(), expeditionSummonCharges: 3 });
    expect(addSummonCharge(p, 9)).toBe(2);
    expect(p.expeditionSummonCharges).toBe(5);
    const old = cleanAbyss({ ...defaultAbyss(), expeditionSummonCharges: 40 });
    expect(addSummonCharge(old, 1)).toBe(0);
    expect(old.expeditionSummonCharges).toBe(40);
  });

  it('체급은 1.2~2.0배, 스킬 환산 상한은 4배', () => {
    expect(ABYSS_HERO_SUMMON.power).toMatchObject({ min: 1.2, max: 2 });
    expect(ABYSS_HERO_SUMMON.skillDamageCap).toBe(4);
    const p = cleanAbyss(defaultAbyss());
    expect(buildAbyssHero(p).power).toBe(1.2);
    p.level = 50;
    p.stats = Object.fromEntries(Object.keys(p.stats ?? {}).map((k) => [k, 500]));
    expect(buildAbyssHero(p).power).toBeLessThanOrEqual(2);
  });
});
