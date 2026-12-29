// MVP 6Y: 0m 캠프 출발, 고대 차원문, 보물 상자 두 종류
import { describe, it, expect } from 'vitest';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { AbyssMap, campAt, CAMP_GATE, onCampPath, rollChestTier, TILE_CODES as T } from '../../src/core/abyss/AbyssMap.js';
import { warpTo, interact, moveHero } from '../../src/core/abyss/abyssCommands.js';
import { defaultAbyss, cleanAbyss, warpDepths, preferredWarp, applyAbyssHubCommand, AbyssHubCommandType, settleRun } from '../../src/core/abyss/abyssProfile.js';
import { SAVE_VERSION } from '../../src/core/saveStorage.js';
import { createRng } from '../../src/core/rng.js';
import { ABYSS_CHESTS, ABYSS_MAP } from '../../src/data/abyssBalance.js';
import { ABYSS_TO_EXPEDITION } from '../../src/data/crossDrops.js';

const deep = (act, extra = {}) => ({ ...defaultAbyss(), checkpointAct: act, bestAct: act - 1, bestDepth: (act - 1) * 50 + 12, ...extra });
const start = (profile = defaultAbyss(), seed = 7) => {
  const s = new AbyssState({ profile, seed });
  s.drainEvents();
  return s;
};
const types = (s) => s.drainEvents().map((e) => e.type);

describe('6Y 0m 입구 캠프', () => {
  it('얼마나 깊이 갔든 언제나 0m 캠프에서 시작한다', () => {
    for (const p of [defaultAbyss(), deep(2), deep(6, { lastWarpDepth: 200 })]) {
      const s = start(p);
      expect([s.hero.x, s.hero.y, s.depth, s.act]).toEqual([ABYSS_MAP.startX, 1, 1, 1]);
      expect(s.inCamp).toBe(true);
    }
  });

  it('차원문은 출발하자마자 보이는 2~3칸 거리에 있고 안내인·모닥불·횃불과 돌길이 있다', () => {
    const s = start();
    const kinds = s.objects.filter((o) => o.camp).map((o) => o.kind);
    for (const k of ['warpgate', 'guide', 'campfire', 'torch']) expect(kinds).toContain(k);
    const d = Math.hypot(CAMP_GATE.x - s.hero.x, CAMP_GATE.y - s.hero.y);
    expect(d).toBeGreaterThanOrEqual(2);
    expect(d).toBeLessThanOrEqual(3.2);
    expect(s.map.fogAt(CAMP_GATE.x, CAMP_GATE.y)).toBe(2);
    expect(onCampPath(s.hero.x, s.hero.y)).toBe(true);
    for (const o of s.objects.filter((k) => k.camp)) expect(s.map.isSolid(o.x, o.y), o.id).toBe(false);
  });

  it('캠프는 안전하다: 몬스터가 태어나지도 들어오지도 못하고, 피해를 받지 않는다', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = start(defaultAbyss(), seed);
      expect(s.monsters.some((m) => campAt(m.x, m.y))).toBe(false);
      expect(s.objects.some((o) => !o.camp && campAt(o.x, o.y))).toBe(false);
    }
    const s = start();
    expect(s._hurtHero(50, 0, 0)).toBe(false);
    s.hero.y = 12;
    expect(s._hurtHero(50, 0, 0)).not.toBe(false);
  });

  it('차원문을 쓰지 않고 파고 내려가면 0m부터 이어진다', () => {
    const s = start(deep(4));
    expect(s.map.get(ABYSS_MAP.startX, 50)).toBe(T.gate); // 관문은 닫혀 있다
    // 바로 아래가 동굴인 시드도 있으므로 몇 줄 안에 캘 암반이 있는지 본다
    expect(Array.from({ length: 14 }, (_, i) => s.map.isBreakable(ABYSS_MAP.startX, 7 + i))).toContain(true);
  });
});

describe('6Y 고대 차원문', () => {
  it('열린 체크포인트만 갈 수 있고, 닫힌 깊이는 막는다', () => {
    expect(warpDepths(defaultAbyss())).toEqual([]);
    expect(warpDepths(deep(6))).toEqual([50, 100, 150, 200, 250]);
    const s = start(deep(3));
    for (const d of [150, 0, 75, -50, undefined, '50']) expect(s.applyCommand(warpTo(d)).ok, String(d)).toBe(false);
    expect(s.hero.y).toBe(1);
    expect(s.applyCommand(warpTo(100))).toMatchObject({ ok: true, depth: 100 });
    expect(s.hero.y).toBe(102);
    expect(s.act).toBe(3);
    expect(s.map.isSolid(s.hero.x, s.hero.y)).toBe(false);
    for (const g of [50, 100]) expect(s.map.get(ABYSS_MAP.startX, g)).toBe(T.empty);
    expect(s.map.get(ABYSS_MAP.startX, 150)).toBe(T.gate);
    const ev = s.drainEvents();
    expect(ev.filter((e) => e.type === 'warped')).toHaveLength(1);
    expect(ev.some((e) => e.type === 'actChanged')).toBe(false); // 도착 알림 하나로 충분하다
  });

  it('캠프 밖에서는 쓸 수 없다', () => {
    const s = start(deep(3));
    s.applyCommand(warpTo(50));
    expect(s.applyCommand(warpTo(100)).ok).toBe(false);
    s.hero.y = 20;
    expect(s.applyCommand(warpTo(100)).ok).toBe(false);
  });

  it('다가서면 창 알림이 한 번 오고, 멀어졌다가 와야 다시 온다', () => {
    const s = start(deep(2));
    s.monsters = [];
    const go = (dx, n) => { s.applyCommand(moveHero(dx, 0)); for (let i = 0; i < n; i++) s.tick(); s.applyCommand(moveHero(0, 0)); };
    go(1, 14);
    expect(types(s).filter((t) => t === 'warpGateNear')).toHaveLength(1);
    for (let i = 0; i < 40; i++) s.tick();
    expect(types(s)).not.toContain('warpGateNear');
    go(-1, 20);
    go(1, 20);
    expect(types(s)).toContain('warpGateNear');
  });

  it('[F]는 차원문과 안내인 모두 같은 창을 연다', () => {
    const s = start();
    for (const kind of ['warpgate', 'guide']) {
      const o = s.objects.find((k) => k.kind === kind);
      Object.assign(s.hero, { x: o.x, y: o.y });
      expect(s.applyCommand(interact())).toMatchObject({ ok: true, warp: true, kind });
    }
  });

  it('마지막에 쓴 깊이를 기억하고, 없거나 틀리면 가장 깊은 곳을 고른다 (세이브 v7 그대로)', () => {
    expect(SAVE_VERSION).toBe(7);
    expect('lastWarpDepth' in defaultAbyss()).toBe(false);
    expect(preferredWarp(defaultAbyss())).toBe(null);
    expect(preferredWarp(deep(5))).toBe(200);
    expect(preferredWarp(cleanAbyss(deep(5, { lastWarpDepth: 100 })))).toBe(100);
    for (const bad of [250, 77, '100', null, NaN]) {
      const p = cleanAbyss(deep(5, { lastWarpDepth: bad }));
      expect('lastWarpDepth' in p, String(bad)).toBe(false);
      expect(preferredWarp(p)).toBe(200);
    }
    const s = start(deep(5));
    s.applyCommand(warpTo(50));
    const { profile } = settleRun(s.profile, {}, { ...s.summary(), outcome: 'dead' });
    expect(preferredWarp(cleanAbyss(profile))).toBe(50);
  });

  it('환생하면 열린 깊이와 함께 기억도 지운다', () => {
    const p = deep(5, { level: 50, bestLevel: 50, lastWarpDepth: 100 });
    p.classProgress = { ...p.classProgress, bossKills: 5 };
    const r = applyAbyssHubCommand(p, { type: AbyssHubCommandType.REBIRTH });
    expect(r.ok).toBe(true);
    expect(preferredWarp(r.profile)).toBe(null);
    expect('lastWarpDepth' in r.profile).toBe(false);
  });
});

describe('6Y 보물 상자', () => {
  const OLD_PER_300M = 20.7; // 6X까지 300m마다 나오던 상자 수 (같은 시드 150판 평균)
  const chestsOf = (seed) => {
    const map = new AbyssMap(seed);
    return Array.from({ length: 12 }, (_, i) => map.objectsIn(i)).flat().filter((o) => o.kind === 'chest');
  };

  it('빈도가 45%쯤 줄고, 상자끼리 8칸 이상 떨어진다', () => {
    let n = 0;
    for (let i = 1; i <= 150; i++) {
      const list = chestsOf(i * 977);
      n += list.length;
      list.forEach((a, k) => list.slice(k + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(ABYSS_CHESTS.minGap)));
      expect(list.every((c) => ['normal', 'golden'].includes(c.tier))).toBe(true);
    }
    const cut = 1 - n / 150 / OLD_PER_300M;
    expect(cut).toBeGreaterThan(0.4);
    expect(cut).toBeLessThan(0.5);
  });

  it('금색은 20%쯤이고 깊을수록 조금 오른다', () => {
    const rate = (y) => {
      const rng = createRng(3);
      let n = 0;
      for (let i = 0; i < 8000; i++) if (rollChestTier(rng, y) === 'golden') n++;
      return n / 8000;
    };
    expect(rate(0)).toBeCloseTo(0.18, 1);
    expect(rate(250)).toBeGreaterThan(rate(0) + 0.03);
    expect(rate(250)).toBeLessThan(0.3);
  });

  const open = (tier, seed, depth) => {
    const s = start(defaultAbyss(), seed);
    s._openChest({ id: 'c', kind: 'chest', tier, x: 39, y: depth, opened: false });
    return s;
  };

  it('일반 상자는 재료만 준다. 양은 전보다 25~35% 많다', () => {
    let essence = 0;
    let material = 0;
    for (let i = 0; i < 600; i++) {
      const s = open('normal', i, 0);
      const { loot } = s;
      expect(loot.equipment.length + loot.gems.length + loot.gear.length + loot.runes.length).toBe(0);
      expect(loot.essence).toBeGreaterThan(0);
      essence += loot.essence;
      material += Object.values(loot.materials).reduce((a, b) => a + b, 0);
    }
    const { essence: [a, b], material: [c, d] } = ABYSS_CHESTS.tiers.normal;
    for (const mul of [essence / 600 / ((a + b) / 2), material / 600 / ((c + d) / 2)]) {
      expect(mul).toBeGreaterThan(1.25);
      expect(mul).toBeLessThan(1.35);
    }
    expect(ABYSS_TO_EXPEDITION.places.normal).toMatchObject({ rune: 0, gear: 0, armor: 0 });
  });

  it('금색 상자는 심연 장비나 T3 이상 젬이 반드시 나온다', () => {
    const got = { equip: 0, gem: 0 };
    for (let i = 0; i < 300; i++) {
      const { loot } = open('golden', i, 8);
      expect(loot.equipment.length + loot.gems.filter((g) => g.tier >= 3).length).toBeGreaterThan(0);
      got[loot.equipment.length ? 'equip' : 'gem'] += 1;
    }
    expect(got.equip).toBeGreaterThan(got.gem);
    expect(got.gem).toBeGreaterThan(30);
  });
});
