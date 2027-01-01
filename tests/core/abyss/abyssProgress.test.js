import { describe, it, expect } from 'vitest';
import {
  defaultAbyss, calculateCaptureChance, expRequired, addExp, heroStats, applyAbyssHubCommand, choosePerk,
  buyUpgrade, changeClass, rebirth, rebirthGain, settleRun, deathLootLoss, canRebirth,
} from '../../../src/core/abyss/abyssProfile.js';
import { AbyssState, depthScale } from '../../../src/core/abyss/AbyssState.js';
import { AbyssMap, FOG, TILE_CODES as T } from '../../../src/core/abyss/AbyssMap.js';
import { moveHero, returnToHub, castSkill, aimHero, choosePerkInRun, warpTo } from '../../../src/core/abyss/abyssCommands.js';
import { ABYSS_MONSTERS, ABYSS_BOSSES } from '../../../src/data/abyssMonsters.js';
import { ABYSS_MAP, ABYSS_TILES, ABYSS_SCALING, ABYSS_LEVEL, ABYSS_STATS } from '../../../src/data/abyssBalance.js';

const CX = ABYSS_MAP.startX; // 지도 가운데 열
const freshState = (profile = defaultAbyss(), extra = {}) => {
  const s = new AbyssState({ profile, seed: 42, ...extra });
  s.monsters = []; // 테스트는 직접 배치한다
  s.drainEvents();
  return s;
};
const eventsOf = (s, type) => s.drainEvents().filter((e) => e.type === type);

describe('포획 확률 공식', () => {
  it('min(0.95, 기본 × (1 + 포획 스탯/100))', () => {
    expect(calculateCaptureChance(0.16, 0)).toBeCloseTo(0.16);
    expect(calculateCaptureChance(0.16, 50)).toBeCloseTo(0.24);
    expect(calculateCaptureChance(0.04, 100)).toBeCloseTo(0.08);
    expect(calculateCaptureChance(0.5, 200)).toBe(0.95); // 상한
    expect(calculateCaptureChance(0.16, -20)).toBeCloseTo(0.16);
  });

  it('장비의 포획 포인트 하나당 +4%', () => {
    expect(heroStats(defaultAbyss()).captureStat).toBe(0);
    expect(ABYSS_STATS.captureRate.per).toBe(4);
  });
});

describe('경험치와 레벨업', () => {
  it('요구치를 넘으면 자동으로 레벨업하고 기초 체급이 저절로 오른다 (6H: 스탯 포인트 없음)', () => {
    const p = defaultAbyss();
    const need = expRequired(1) + expRequired(2) + 5;
    expect(addExp(p, need)).toBe(2);
    expect(p).toMatchObject({ level: 3, exp: 5, bestLevel: 3 });
    expect(p.statPoints).toBeUndefined();
    const [a, b] = [heroStats(defaultAbyss()), heroStats(p)];
    expect(b.atk - a.atk).toBeCloseTo(2 * ABYSS_LEVEL.growth.atk);
    expect(b.maxHp - a.maxHp).toBe(2 * ABYSS_LEVEL.growth.hp);
  });

  it('암석·특수 광맥·몬스터·보스가 깊이 비례 경험치를 준다 (광맥은 암석의 6~8배)', () => {
    const s = freshState();
    const y = 10;
    const gain = (code) => {
      s.map.set(3, y, code);
      s._hitTile(3, y, 9999);
      return eventsOf(s, 'expGain')[0].amount;
    };
    const rock = gain(T.rock);
    expect(rock).toBe(Math.round(ABYSS_TILES.rock.exp * depthScale(ABYSS_SCALING.monsterExpPerMeter, y)));
    const scale = depthScale(ABYSS_SCALING.monsterExpPerMeter, y);
    expect(gain(T.goldVein)).toBe(Math.round(ABYSS_TILES.goldVein.exp * scale));
    expect(gain(T.crystalVein)).toBe(Math.round(ABYSS_TILES.crystalVein.exp * scale));
    for (const vein of ['goldVein', 'crystalVein']) {
      const ratio = ABYSS_TILES[vein].exp / ABYSS_TILES.rock.exp;
      expect(ratio).toBeGreaterThanOrEqual(6);
      expect(ratio).toBeLessThanOrEqual(8);
    }

    const slime = s._addMonster(ABYSS_MONSTERS.oreSlime, 5, y);
    s._hitMonster(slime, 99999, 4, y);
    expect(eventsOf(s, 'expGain')[0].amount).toBe(Math.round(ABYSS_MONSTERS.oreSlime.exp * depthScale(ABYSS_SCALING.monsterExpPerMeter, y)));

    const boss = s._addMonster(ABYSS_BOSSES.caveLord, CX, 46, { boss: true, act: 1, gateY: 50, radius: 0.9, exp: ABYSS_BOSSES.caveLord.exp });
    boss.hp = 1; // 6J 몰아치기 저항: 보스는 한 방에 쓰러지지 않는다
    s._hitMonster(boss, 99999, CX, 44);
    const events = s.drainEvents();
    expect(events.find((e) => e.type === 'expGain').amount).toBe(ABYSS_BOSSES.caveLord.exp);
    expect(events.some((e) => e.type === 'bossDown')).toBe(true);
  });

  it('경험치 획득 특성은 모든 경험치에 곱해진다', () => {
    const p = { ...defaultAbyss(), upgrades: { ...defaultAbyss().upgrades, expGainLevel: 5 } };
    const s = freshState(p);
    s.map.set(3, 10, T.rock);
    s._hitTile(3, 10, 9999);
    expect(eventsOf(s, 'expGain')[0].amount).toBe(Math.round(3 * depthScale(ABYSS_SCALING.monsterExpPerMeter, 10) * 1.4));
  });

  it('탐사 중에도 회차 특성을 고르면 바로 강해진다', () => {
    const p = { ...defaultAbyss(), level: 30, bestLevel: 30 };
    const s = freshState(p);
    const before = s.stats.maxHp;
    expect(s.applyCommand(choosePerkInRun(30, 'ironBody')).ok).toBe(true);
    expect(s.stats.maxHp / before).toBeCloseTo(1.25, 2);
    expect(s.hero.maxHp).toBe(s.stats.maxHp);
    expect(s.applyCommand(choosePerkInRun(30, 'battleRage')).ok).toBe(false); // 한 회차에 하나
    expect(applyAbyssHubCommand(p, choosePerk(40, 'giantBane')).ok).toBe(false); // 아직 Lv.40이 아니다
  });
});

describe('보스 처치와 체크포인트', () => {
  it('Act 1 보스를 잡으면 관문이 열리고 Act 2 체크포인트·희귀 룬·대장간 재료·정수', () => {
    const s = freshState();
    expect(s.map.get(CX, 50)).toBe(T.gate);
    const boss = s._addMonster(ABYSS_BOSSES.caveLord, CX, 46, { boss: true, act: 1, gateY: 50, radius: 0.9 });
    boss.hp = 1; // 6J 몰아치기 저항: 보스는 한 방에 쓰러지지 않는다
    s._hitMonster(boss, 99999, CX, 44);
    expect(s.map.get(CX, 50)).toBe(T.empty);
    expect(s.profile).toMatchObject({ bestAct: 1, checkpointAct: 2 });
    expect(canRebirth(s.profile)).toBe(false); // 6H: 이번 회차 Lv.20도 필요
    expect(canRebirth({ ...s.profile, level: 20 })).toBe(true);
    expect(s.loot.gems.map((g) => g.id)).toContain('multiProjectile');
    expect(s.loot.materials.rockShard).toBe(6);
    expect(s.loot.essence).toBeGreaterThanOrEqual(ABYSS_BOSSES.caveLord.essence);
  });

  it('보스방에 들어가면 보스가 한 번만 나온다', () => {
    const s = freshState();
    s.hero.y = 44;
    s.hero.x = CX;
    s._checkArena();
    s._checkArena();
    expect(s.monsters.filter((m) => m.boss)).toHaveLength(1);
    expect(eventsOf(s, 'bossSpawn')).toHaveLength(1);
  });

  it('6Y: 차원문으로 50m에 가면 관문 아래에서 시작한다', () => {
    const p = { ...defaultAbyss(), checkpointAct: 2 };
    const s = freshState(p);
    expect(s.applyCommand(warpTo(50)).ok).toBe(true);
    expect(s.hero.y).toBe(52);
    expect(s.map.get(CX, 50)).toBe(T.empty);
    expect(s.map.isSolid(CX, 52)).toBe(false);
  });
});

describe('죽음과 귀환', () => {
  const run = (outcome) => ({ outcome, loot: { materials: { rockShard: 19, obsidian: 5 }, essence: 31, gems: [{ id: 'echo', tier: 1 }, { id: 'fireball', tier: 2 }] }, maxDepth: 40 });

  it('죽으면 쌓이는 재료·정수 35% 손실(내림), 젬은 보호, 경험치는 요구치의 30% 손실', () => {
    const p = { ...defaultAbyss(), level: 4, exp: 50 };
    const out = settleRun(p, { rockShard: 1 }, run('dead'));
    expect(out.kept.materials).toEqual({ rockShard: 13, obsidian: 4 }); // 19 - floor(6.65), 5 - floor(1.75)
    expect(out.kept.essence).toBe(21); // 31 - floor(10.85)
    expect(out.materials.rockShard).toBe(14);
    expect(out.profile.essence).toBe(21);
    expect(out.profile.gems.map((g) => g.id)).toEqual(['heavyStrike', 'echo', 'fireball']);
    expect(out.expLost).toBe(Math.floor(expRequired(4) * 0.3));
    expect(out.profile.exp).toBe(50 - out.expLost);
    expect(out.profile.level).toBe(4);
  });

  it('깊이 간 판일수록 더 잃는다: 100m부터 45%, 200m부터 50%. 장비·룬·강화 재료는 어디서든 지킨다', () => {
    expect([0, 99, 100, 199, 200, 480].map(deathLootLoss)).toEqual([0.35, 0.35, 0.45, 0.45, 0.5, 0.5]);
    const deep = run('dead');
    deep.maxDepth = 230;
    Object.assign(deep.loot, { essence: 100, equipment: [7], runes: ['r'], gear: [{ recipe: 'x' }], banked: { runeExtractor: 3 } });
    const { kept } = settleRun(defaultAbyss(), {}, deep);
    expect(kept.essence).toBe(50);
    expect(kept).toMatchObject({ gems: deep.loot.gems, equipment: [7], runes: ['r'], gear: [{ recipe: 'x' }], banked: { runeExtractor: 3 } });
  });

  it('경험치는 0 아래로 내려가지 않고 레벨도 내려가지 않는다', () => {
    const p = { ...defaultAbyss(), level: 7, exp: 3 };
    const out = settleRun(p, {}, run('dead'));
    expect(out.profile).toMatchObject({ level: 7, exp: 0 });
  });

  it('귀환하면 전리품을 모두 가져간다', () => {
    const out = settleRun(defaultAbyss(), {}, run('returned'));
    expect(out.kept.essence).toBe(31);
    expect(out.materials).toEqual({ rockShard: 19, obsidian: 5 });
    expect(out.expLost).toBe(0);
  });

  it('체력이 0이 되면 판이 끝나고, [귀환] 명령도 판을 끝낸다', () => {
    const s = freshState();
    s.hero.y = 12; // 6Y 입구 캠프는 안전하다
    s.hero.hp = 1;
    s._hurtHero(50, 0, 0);
    s.tick();
    expect(s.outcome).toBe('dead');
    const t = freshState();
    t.applyCommand(returnToHub());
    expect(t.outcome).toBe('returned');
    expect(t.applyCommand(moveHero(1, 0)).ok).toBe(false);
  });

  it('대시 중에는 무적이고 보호막이 먼저 깎인다', () => {
    const s = freshState();
    s.applyCommand({ type: 'DASH' });
    s.tick();
    expect(s._hurtHero(30, 0, 0)).toBe(false);
    const t = freshState();
    t.hero.y = 12;
    t.hero.shield = 20;
    const hp = t.hero.hp;
    t._hurtHero(30, 0, 0);
    expect(t.hero.hp).toBe(hp - 10);
  });
});

describe('환생', () => {
  const ready = () => {
    const p = defaultAbyss();
    return {
      ...p, level: 25, bestLevel: 25, perks: { 10: 'swiftStep' }, cycleBossKills: 1, bestDepth: 72, bestAct: 1, checkpointAct: 2, currentClass: 'knight', unlockedClasses: ['novice', 'knight'],
      classProgress: { ...p.classProgress, bossKills: 1, actsCleared: 1, kills: 40, maxDepth: 72 },
    };
  };

  it('첫 Act 1 보스 전에는 환생할 수 없다', () => {
    expect(applyAbyssHubCommand(defaultAbyss(), rebirth(true)).ok).toBe(false);
  });

  it('윤회의 정수 = 레벨·깊이·보스 비례. 레벨 1·회차 특성 초기화, 깊이·체크포인트 초기화', () => {
    const p = ready();
    const expected = Math.floor(25 * 1.5 + 72 * 0.8 + 25);
    expect(rebirthGain(p).total).toBe(expected);
    const r = applyAbyssHubCommand(p, rebirth(true));
    expect(r.gained).toBe(expected);
    expect(r.profile).toMatchObject({
      level: 1, exp: 0, bestLevel: 25, perks: {}, cycleBossKills: 0, essence: 0, rebirthEssence: expected, rebirthCount: 1,
      bestDepth: 0, bestAct: 0, checkpointAct: 1, currentClass: 'knight',
    });
    expect(r.profile.classProgress.rebirths).toBe(1);
    expect(r.profile.classProgress.maxDepth).toBe(72); // 평생 기록은 남는다
    const bonus = { ...p, upgrades: { ...p.upgrades, essenceGainLevel: 5 } };
    expect(rebirthGain(bonus).total).toBe(Math.floor((25 * 1.5 + 72 * 0.8 + 25) * 1.4));
    const cap = { ...p, level: 50 };
    expect(rebirthGain(cap).total).toBe(Math.floor((50 * 1.5 + 72 * 0.8 + 25) * 1.25)); // 만렙 +25%
  });

  it('[전직 초기화]: 초보로 돌아가고 다시 고를 수 있다', () => {
    const r = applyAbyssHubCommand(ready(), rebirth(false));
    expect(r.profile.currentClass).toBe('novice');
    // 다시 다른 1차 직업을 고를 수 있다
    const swap = { ...r.profile, classProgress: { ...r.profile.classProgress, blocks: 300, maxDepth: 72 } };
    expect(applyAbyssHubCommand(swap, changeClass('earthshaker')).ok).toBe(true);
  });

  it('1차 직업끼리는 환생 없이 바꿀 수 없고, 조건이 모자라면 전직할 수 없다', () => {
    expect(applyAbyssHubCommand(ready(), changeClass('archmage')).ok).toBe(false);
    expect(applyAbyssHubCommand(defaultAbyss(), changeClass('knight')).ok).toBe(false);
    const p = { ...defaultAbyss(), level: 8, bestLevel: 8 };
    p.classProgress.kills = 30;
    p.classProgress.maxDepth = 25;
    expect(applyAbyssHubCommand(p, changeClass('knight')).ok).toBe(true);
    // 숨은 직업: 환생 1회 + Act 2
    const hidden = { ...ready(), classProgress: { ...ready().classProgress, rebirths: 1, actsCleared: 2 } };
    expect(applyAbyssHubCommand(hidden, changeClass('voidbreaker')).ok).toBe(true);
  });

  it('윤회 트리 구매: 윤회의 정수만 쓰고 심연의 정수로는 살 수 없다 (5C부터 동행 펫 슬롯도 열림)', () => {
    const p = { ...defaultAbyss(), essence: 9999, rebirthEssence: 100 };
    expect(applyAbyssHubCommand({ ...p, rebirthEssence: 0 }, buyUpgrade('visionLevel')).ok).toBe(false);
    const r = applyAbyssHubCommand(p, buyUpgrade('visionLevel'));
    expect(r.profile).toMatchObject({ essence: 9999, rebirthEssence: 70 });
    expect(heroStats(r.profile).vision).toBe(6);
    expect(applyAbyssHubCommand(p, buyUpgrade('petSlots')).ok).toBe(true); // 5C에서 열림
  });
});

describe('지도와 안개', () => {
  it('같은 시드면 청크를 만드는 순서와 관계없이 같은 지형', () => {
    const a = new AbyssMap(7);
    const b = new AbyssMap(7);
    a.chunk(0);
    a.chunk(3);
    b.chunk(3);
    expect([...a.chunk(3).tiles]).toEqual([...b.chunk(3).tiles]);
    expect([...new AbyssMap(8).chunk(3).tiles]).not.toEqual([...a.chunk(3).tiles]);
  });

  it('폭은 Act마다 다르고(6M) 바깥은 벽, 50m마다 관문 줄과 그 위 보스방', () => {
    const m = new AbyssMap(1);
    expect(m.width).toBe(ABYSS_MAP.width);
    expect(m.isSolid(-1, 5)).toBe(true);
    expect(m.isSolid(m.boundsOf(5).right + 1, 5)).toBe(true);
    expect(m.get(m.boundsOf(1).left, 1)).toBe(T.empty);
    for (const gate of [50, 100, 150, 200]) {
      expect(m.get(m.boundsOf(gate).left, gate)).toBe(T.gate);
      expect(m.isBreakable(CX, gate)).toBe(false);
      expect(m.get(CX, gate - 3)).toBe(T.arena);
    }
  });

  it('시야 3단계: 지금 보이는 칸 2, 지나온 칸 1, 못 본 칸 0', () => {
    const m = new AbyssMap(3);
    m.updateVision(CX, 5, 5.5);
    expect(m.fogAt(CX, 10)).toBe(FOG.VISIBLE);
    expect(m.fogAt(CX, 20)).toBe(FOG.UNSEEN);
    m.updateVision(CX, 20, 5.5);
    expect(m.fogAt(CX, 5)).toBe(FOG.EXPLORED);
    expect(m.fogAt(CX, 20)).toBe(FOG.VISIBLE);
    expect(m.fogAt(CX, 40)).toBe(FOG.UNSEEN);
  });

  it('영웅이 움직이면 안개가 따라 갱신되고 깊이 기록이 오른다', () => {
    const s = freshState();
    for (let y = 1; y <= 12; y++) for (let x = CX - 1; x <= CX + 1; x++) s.map.set(x, y, T.empty);
    s.applyCommand(moveHero(0, 1));
    for (let i = 0; i < 40; i++) s.tick();
    expect(s.hero.y).toBeGreaterThan(8);
    expect(s.map.fogAt(CX, 1)).toBe(FOG.EXPLORED);
    expect(s.profile.bestDepth).toBe(s.depth);
  });
});

describe('기본 공격과 스킬', () => {
  it('벽을 밀고 있으면 그 타일을 캔다', () => {
    const s = freshState();
    s.map.set(CX, 2, T.rock);
    s.applyCommand(moveHero(0, 1));
    for (let i = 0; i < 30; i++) s.tick();
    expect(s.map.get(CX, 2)).toBe(T.empty);
    expect(s.profile.classProgress.blocks).toBeGreaterThan(0);
  });

  it('Q 스킬은 재사용 대기가 있고 시전 횟수가 전직 조건에 쌓인다', () => {
    const s = freshState();
    s.applyCommand(aimHero(1, 0));
    s.applyCommand(castSkill('q'));
    s.tick();
    s.applyCommand(castSkill('q'));
    s.tick();
    expect(s.profile.classProgress.skillCasts).toBe(1);
    expect(s.hero.skillCd.q).toBeGreaterThan(0);
    s.applyCommand(castSkill('e'));
    s.tick();
    expect(eventsOf(s, 'skillEmpty')).toHaveLength(1);
  });

  it('메아리는 두 번째 시전을 65% 위력으로 한 번 더', () => {
    const p = defaultAbyss();
    p.gems.push({ uid: 2, id: 'echo', level: 1 });
    p.skillBoard.sockets[1] = 2;
    p.nextGemId = 3;
    const s = freshState(p);
    s.applyCommand(castSkill('q'));
    for (let i = 0; i < 10; i++) s.tick();
    const casts = s.drainEvents().filter((e) => e.type === 'skillCast');
    expect(casts.map((c) => c.echo)).toEqual([false, true]);
  });
});
