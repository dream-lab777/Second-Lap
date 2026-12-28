import { describe, it, expect } from 'vitest';
import { createRng } from '../../src/core/rng.js';
import { GameState } from '../../src/core/GameState.js';
import { inCast } from '../../src/core/bossSkills.js';
import { rallyAt } from '../../src/core/commands.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { MONSTERS } from '../../src/data/monsters.js';
import { TICK_MS } from '../../src/data/balance.js';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { DimensionArena } from '../../src/core/abyss/DimensionArena.js';
import { defaultAbyss } from '../../src/core/abyss/abyssProfile.js';
import {
  PATTERNS, bossFields, inRing, pickPattern, patternWeight, segmentDistance, startPattern, stepBoss,
} from '../../src/core/abyss/abyssBosses.js';
import { ABYSS_BOSSES, ABYSS_HIDDEN_BOSSES, ABYSS_BOSS_RULES, ABYSS_MIRROR_CRYSTAL } from '../../src/data/abyssMonsters.js';

const ALL = { ...ABYSS_BOSSES, ...ABYSS_HIDDEN_BOSSES };

/** 19×19 석실 한가운데에 보스, 그 왼쪽 dist칸에 튼튼한 영웅. 보스가 스스로 패턴을 고르지는 않게 해 둔다 */
function duel(id, { dist = 4, phase2 = false } = {}) {
  const s = new AbyssState({ profile: defaultAbyss(), seed: 11 });
  s.map = new DimensionArena();
  s.dimension = { objects: [], bossId: id };
  s.monsters = [];
  s.objects = [];
  s.pets = [];
  const def = ALL[id];
  const boss = s._addMonster(def, s.map.cx, s.map.cy, { boss: true, hidden: true, radius: def.radius, awake: true, damage: 10, ...bossFields(def) });
  s.boss = boss;
  boss.phase2 = phase2;
  boss.patternMs = 1e9;
  boss.attackCdMs = 1e9;
  for (const k of Object.keys(boss.timers)) boss.timers[k] = 1e9;
  Object.assign(s.hero, { x: s.map.cx - dist, y: s.map.cy, hp: 1e6, maxHp: 1e6 });
  s.drainEvents();
  const run = (ms) => {
    for (let t = 0; t < ms; t += TICK_MS) s.tick();
    return s.drainEvents();
  };
  const cast = (p) => {
    startPattern(s, boss, p);
    boss.patternMs = 1e9;
    return s.drainEvents();
  };
  return { s, boss, run, cast };
}
const of = (events, type) => events.filter((e) => e.type === type);
const lost = (s) => 1e6 - s.hero.hp;

// ── 패턴 선택기 ───────────────────────────────────────

describe('6G 보스 패턴 선택기', () => {
  it('모든 심연 보스: 패턴마다 수치와 구현이 있고, 1페이즈에 쓸 패턴이 3종 이상이다', () => {
    for (const def of Object.values(ALL)) {
      const ids = Object.keys(def.patterns);
      for (const id of ids) {
        expect(def[id], `${def.id}.${id}`).toBeTruthy();
        expect(PATTERNS[id], id).toBeTruthy();
      }
      expect(ids.filter((id) => !def.patterns[id].phase2Only).length).toBeGreaterThanOrEqual(3);
      expect(def.attackMs).toBeGreaterThan(0);
    }
  });

  it('같은 패턴이 연달아 나오지 않고, 모든 패턴이 나온다', () => {
    for (const def of Object.values(ALL)) {
      const rng = createRng(3);
      const seen = new Set();
      let last = null;
      for (let i = 0; i < 400; i++) {
        const id = pickPattern(def.patterns, { last, dist: 4, phase2: true, rng });
        expect(id).not.toBe(last);
        seen.add(id);
        last = id;
      }
      expect(seen.size).toBe(Object.keys(def.patterns).length);
    }
  });

  it('가까우면 강타·도넛, 멀면 레이저·유도탄이 더 자주 나온다', () => {
    const count = (dist) => {
      const rng = createRng(5);
      const n = {};
      for (let i = 0; i < 2000; i++) {
        const id = pickPattern(ABYSS_BOSSES.crystalQueen.patterns, { dist, rng });
        n[id] = (n[id] ?? 0) + 1;
      }
      return n;
    };
    const near = count(1);
    const far = count(9);
    expect(near.frostRing + near.slam).toBeGreaterThan(2 * (near.crystalCross + near.homingShards));
    expect(far.crystalCross + far.homingShards).toBeGreaterThan(2 * (far.frostRing + far.slam));
    expect(patternWeight({ near: 3, far: 1 }, (ABYSS_BOSS_RULES.nearDist + ABYSS_BOSS_RULES.farDist) / 2)).toBeCloseTo(2);
  });

  it('2페이즈 전용 패턴은 1페이즈에 나오지 않고, 쓸 수 없는 패턴은 건너뛴다', () => {
    const rng = createRng(1);
    const { patterns } = ABYSS_HIDDEN_BOSSES.crystalMirror;
    for (let i = 0; i < 200; i++) expect(pickPattern(patterns, { dist: 3, rng })).not.toBe('linkBeam');
    for (let i = 0; i < 200; i++) expect(pickPattern(patterns, { dist: 3, phase2: true, rng, can: (id) => id !== 'linkBeam' })).not.toBe('linkBeam');
    expect(pickPattern({ a: { near: 1, far: 1 } }, { last: 'a', dist: 1, rng })).toBe('a');
  });

  it('같은 시드면 같은 순서로 싸운다', () => {
    const order = () => {
      const { s, boss, run } = duel('abyssColossus');
      boss.patternMs = 0;
      return of(run(40000), 'bossPattern').map((e) => e.id).concat(s.hero.hp);
    };
    const a = order();
    expect(a).toEqual(order());
    expect(a.length).toBeGreaterThan(8);
  });
});

// ── 2페이즈 ───────────────────────────────────────────

describe('6G 2페이즈', () => {
  it('체력 50% 이하로 처음 내려갈 때 한 번만 bossPhase2, 0.6초 멈춘 뒤 쿨타임 -15%', () => {
    const { s, boss, run } = duel('caveLord', { dist: 6 });
    boss.hp = boss.maxHp * 0.51;
    expect(of(run(100), 'bossPhase2')).toHaveLength(0);
    boss.hp = boss.maxHp * 0.5;
    const x = boss.x;
    const events = run(500);
    expect(of(events, 'bossPhase2')).toHaveLength(1);
    expect(boss.x).toBe(x); // 포효 중에는 움직이지 않는다
    boss.hp = boss.maxHp;
    run(200);
    boss.hp = boss.maxHp * 0.4;
    expect(of(run(500), 'bossPhase2')).toHaveLength(0);
    expect(boss.x).not.toBe(x);
    startPattern(s, boss, 'slam');
    expect(boss.patternMs).toBeCloseTo(boss.def.patternGapMs * 0.85);
    expect(s._attackMs(boss)).toBeCloseTo(boss.def.attackMs * 0.85);
  });

  it('포효하는 동안에는 새 패턴이 나오지 않는다', () => {
    const { boss, run } = duel('crystalQueen');
    boss.hp = boss.maxHp * 0.3;
    boss.patternMs = 0;
    expect(of(run(550), 'bossPattern')).toHaveLength(0);
    expect(of(run(1500), 'bossPattern').length).toBeGreaterThan(0);
  });

  it('잡몹 소환은 패턴과 별도로 유지된다', () => {
    const { boss, run } = duel('caveLord');
    boss.timers.summon = 0;
    expect(of(run(100), 'summon').length).toBeGreaterThan(0);
  });
});

// ── Act 보스 ──────────────────────────────────────────

describe('6G Act 1 동굴 군주', () => {
  it('도약 강타: 0.85초 예고 뒤 그 자리에 내려앉고, 2페이즈는 두 번 뛴다', () => {
    const { s, boss, run, cast } = duel('caveLord', { dist: 5 });
    const target = { x: s.hero.x, y: s.hero.y };
    expect(of(cast('leapSlam'), 'bossTelegraph')[0]).toMatchObject({ ...target, ms: 850 });
    expect(of(run(800), 'bossSlam')).toHaveLength(0);
    expect(of(run(150), 'bossSlam')).toHaveLength(1);
    expect(boss.x).toBeCloseTo(target.x);
    expect(lost(s)).toBeGreaterThan(0);
    expect(of(run(1500), 'bossSlam')).toHaveLength(0);
    const two = duel('caveLord', { dist: 5, phase2: true });
    two.cast('leapSlam');
    expect(of(two.run(2000), 'bossSlam')).toHaveLength(2);
  });

  it('도약 착지는 벽 속이 아니다', () => {
    const { s, boss, run, cast } = duel('caveLord');
    s.hero.x = s.map.left;
    s.hero.y = s.map.cy - 5;
    cast('leapSlam');
    run(1000);
    expect(s._hitsSolid(boss.x, boss.y, boss.radius)).toBe(false);
  });

  it('거미줄: 두 곳에 4.5초, 안에서는 이동 속도 -35%, 나오면 풀린다', () => {
    const { s, run, cast } = duel('caveLord');
    expect(of(cast('webField'), 'bossWarn')).toHaveLength(2);
    run(550);
    expect(s.hazards).toHaveLength(2);
    Object.assign(s.hero, { x: s.hazards[0].x, y: s.hazards[0].y });
    run(100);
    expect(s.hero.slowMul).toBeCloseTo(0.65);
    expect(lost(s)).toBe(0);
    Object.assign(s.hero, { x: s.map.cx, y: s.map.bottom });
    run(300);
    expect(s.hero.slowMul).toBe(1);
    run(4300);
    expect(s.hazards).toHaveLength(0);
  });

  it('독탄: 3발, 2페이즈 5발', () => {
    for (const [phase2, n] of [[false, 3], [true, 5]]) {
      const { s, run, cast } = duel('caveLord', { dist: 8, phase2 });
      cast('venomFan');
      run(500);
      expect(s.projectiles.filter((p) => p.owner === 'monster')).toHaveLength(n);
    }
  });
});

describe('6G Act 2 수정 여왕', () => {
  it('십자 레이저는 대각선이 안전하고, 2페이즈는 0.5초 뒤 X자가 대각선을 친다', () => {
    const at = (phase2, dx, dy) => {
      const { s, run, cast } = duel('crystalQueen', { phase2 });
      Object.assign(s.hero, { x: s.map.cx + dx, y: s.map.cy + dy });
      cast('crystalCross');
      const events = run(1500);
      return { hits: of(events, 'heroHit').length, lasers: of(events, 'bossLaser').length };
    };
    expect(at(false, 4, 0)).toEqual({ hits: 1, lasers: 1 });
    expect(at(false, 3, 3)).toEqual({ hits: 0, lasers: 1 });
    expect(at(true, 3, 3)).toEqual({ hits: 1, lasers: 2 });
    expect(at(true, 4, 0)).toEqual({ hits: 1, lasers: 2 });
    expect(at(true, 5, 2)).toEqual({ hits: 0, lasers: 2 }); // 두 번 모두 피하는 자리도 있다
  });

  it('유도 수정 창 3발은 영웅 쪽으로 휘지만 초당 정해진 각도까지만', () => {
    const { s, run, cast } = duel('crystalQueen', { dist: 8 });
    cast('homingShards');
    run(400);
    const shots = s.projectiles.filter((p) => p.owner === 'monster');
    expect(shots).toHaveLength(3);
    s.hero.y += 6;
    const p = shots[1];
    const before = Math.atan2(p.vy, p.vx);
    s.tick();
    const after = Math.atan2(p.vy, p.vx);
    const turned = Math.abs(Math.atan2(Math.sin(after - before), Math.cos(after - before)));
    expect(turned).toBeGreaterThan(0);
    expect(turned).toBeLessThanOrEqual((ABYSS_BOSSES.crystalQueen.homingShards.turnDegPerSec * Math.PI / 180) * (TICK_MS / 1000) + 1e-9);
    expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(ABYSS_BOSSES.crystalQueen.homingShards.speed);
  });

  it('서리 고리: 1.8칸 안쪽은 안전, 1.8~4.6칸은 피해와 둔화, 바깥은 안전', () => {
    const at = (dist) => {
      const { s, run, cast } = duel('crystalQueen', { dist });
      cast('frostRing');
      run(1000);
      return { hurt: lost(s) > 0, slow: s.hero.slowMul };
    };
    expect(at(1.5)).toEqual({ hurt: false, slow: 1 });
    expect(at(3)).toEqual({ hurt: true, slow: 0.6 });
    expect(at(4.5).hurt).toBe(true);
    expect(at(5)).toEqual({ hurt: false, slow: 1 });
    expect(inRing(1.79, 0, { x: 0, y: 0, inner: 1.8, outer: 4.6 })).toBe(false);
  });
});

describe('6G Act 3 심연의 거신', () => {
  it('지진파: 영웅 방향으로 가까운 곳부터 차례로 3번', () => {
    const { s, boss, run, cast } = duel('abyssColossus', { dist: 6 });
    cast('quakeWave');
    const hits = [];
    for (let i = 0; i < 40; i++) {
      s.tick();
      for (const e of of(s.drainEvents(), 'bossSlam')) hits.push({ tick: i, d: boss.x - e.x, y: e.y });
    }
    expect(hits).toHaveLength(3);
    expect(hits[1].tick).toBeGreaterThan(hits[0].tick);
    expect(hits[2].tick).toBeGreaterThan(hits[1].tick);
    expect(hits[1].d).toBeGreaterThan(hits[0].d);
    expect(hits[2].d).toBeGreaterThan(hits[1].d);
    run(0);
  });

  it('중력 흡인: 1초 동안 끌려가고, 2페이즈는 1.3배. 끝나면 2.6칸 폭발', () => {
    const pulled = (phase2) => {
      const { s, run, cast } = duel('abyssColossus', { dist: 7, phase2 });
      const x = s.hero.x;
      cast('gravityPull');
      const events = run(1000);
      expect(of(events, 'bossSlam')[0]).toMatchObject({ radius: 2.6 });
      return s.hero.x - x;
    };
    const one = pulled(false);
    expect(one).toBeGreaterThan(1.5);
    expect(pulled(true) / one).toBeCloseTo(1.3, 1);
  });

  it('흡인보다 빨리 걸으면 폭발을 벗어날 수 있다', () => {
    const { s, cast, run } = duel('abyssColossus', { dist: 3 });
    expect(s.stats.moveSpeed).toBeGreaterThan(ABYSS_BOSSES.abyssColossus.gravityPull.phase2.speed);
    cast('gravityPull');
    s.input.mx = -1;
    run(1000);
    expect(lost(s)).toBe(0);
  });

  it('낙석: 5~6곳, 2페이즈는 두 차례. 바닥 칸에만 떨어진다', () => {
    for (const [phase2, lo, hi] of [[false, 5, 6], [true, 10, 12]]) {
      const { s, run, cast } = duel('abyssColossus', { phase2 });
      const events = [...cast('rockfall'), ...run(2000)];
      const warns = of(events, 'bossTelegraph');
      expect(warns.length).toBeGreaterThanOrEqual(lo);
      expect(warns.length).toBeLessThanOrEqual(hi);
      for (const w of warns) {
        expect(w.ms).toBe(900);
        expect(s.map.isSolid(w.x, w.y)).toBe(false);
      }
      expect(of(events, 'bossSlam')).toHaveLength(warns.length);
    }
  });
});

// ── 히든 보스 ─────────────────────────────────────────

describe('6G 히든 보스 2페이즈', () => {
  it('공허의 포식자: 영웅 등 뒤로 순간이동, 0.65초 뒤 강타, 탄막 3 → 5갈래', () => {
    const { s, boss, run, cast } = duel('voidDevourer', { phase2: true });
    s.aimMode = 'facing';
    s.facingDir = [1, 0];
    const events = cast('shadowBlink');
    expect(of(events, 'bossBlink')).toHaveLength(1);
    expect(of(events, 'bossTelegraph')[0].ms).toBe(650);
    expect(boss.x).toBeLessThan(s.hero.x); // 오른쪽을 보고 있으니 왼쪽이 등 뒤
    expect(s._hitsSolid(boss.x, boss.y, boss.radius)).toBe(false);
    expect(of(run(700), 'bossSlam')).toHaveLength(1);
    for (const [phase2, n] of [[false, 3], [true, 5]]) {
      const d = duel('voidDevourer', { dist: 8, phase2 });
      d.cast('volley');
      expect(d.s.projectiles).toHaveLength(n);
    }
  });

  it('벽을 등지고 있어도 순간이동 자리는 빈칸이다', () => {
    const { s, boss, cast } = duel('voidDevourer', { phase2: true });
    Object.assign(s.hero, { x: s.map.left, y: s.map.top });
    s.aimMode = 'facing';
    s.facingDir = [1, 1];
    cast('shadowBlink');
    expect(s._hitsSolid(boss.x, boss.y, boss.radius)).toBe(false);
  });

  const withMirrors = () => {
    const d = duel('crystalMirror', { phase2: true });
    const { s } = d;
    const at = (dx) => s._addMonster(ABYSS_MIRROR_CRYSTAL, s.map.cx + dx, s.map.cy + 4, { awake: true, hp: 100, maxHp: 100, attackCdMs: 1e9 });
    return { ...d, a: at(-5), b: at(5) };
  };

  it('수정 거울 군주: 수정 2개를 잇는 빔 위에 있으면 맞고, 수정이 깨지면 끊긴다', () => {
    const { s, run, cast, a } = withMirrors();
    Object.assign(s.hero, { x: s.map.cx, y: s.map.cy + 4 });
    cast('linkBeam');
    run(700);
    expect(lost(s)).toBe(0);
    run(300);
    expect(lost(s)).toBeGreaterThan(0);
    expect(s.hazards).toHaveLength(1);
    a.dead = true;
    s.monsters = s.monsters.filter((m) => m !== a);
    const hp = s.hero.hp;
    run(600);
    expect(s.hazards).toHaveLength(0);
    expect(s.hero.hp).toBe(hp);
    expect(PATTERNS.linkBeam.can(s)).toBe(false);
  });

  it('수정 거울 군주: 2페이즈 탄막은 쓸 때마다 도는 방향이 바뀐다', () => {
    const { boss, run, cast } = duel('crystalMirror', { phase2: true });
    const turn = () => {
      const from = boss.barrageAngle;
      cast('barrage');
      run(1000);
      return boss.barrageAngle - from;
    };
    const one = turn();
    const two = turn();
    expect(one).toBeGreaterThan(0);
    expect(two).toBeCloseTo(-one);
  });

  it('심연의 대장장이: 1페이즈 돌진 1번, 2페이즈 2번에 2.5초 불길', () => {
    const one = duel('abyssalSmith', { dist: 3 });
    one.cast('charge');
    expect(of(one.run(2500), 'bossCharge')).toHaveLength(1);
    expect(one.s.hazards).toHaveLength(0);
    const { s, run, cast } = duel('abyssalSmith', { dist: 3, phase2: true });
    cast('charge');
    const events = run(1700);
    expect(of(events, 'bossCharge')).toHaveLength(2);
    expect(of(events, 'fireTrail')[0].ms).toBe(2500);
    expect(s.hazards).toHaveLength(2);
    const z = s.hazards[1];
    Object.assign(s.hero, { x: (z.x + z.tx) / 2, y: (z.y + z.ty) / 2 });
    const hp = s.hero.hp;
    run(600);
    expect(s.hero.hp).toBeLessThan(hp);
    run(2500);
    expect(s.hazards).toHaveLength(0);
  });

  it('보스가 쓰러지면 예고해 둔 강타는 취소된다', () => {
    const { s, boss, run, cast } = duel('voidDevourer');
    cast('slam');
    boss.dead = true;
    s.monsters = [];
    s.boss = null;
    expect(of(run(1200), 'bossSlam')).toHaveLength(0);
  });

  it('segmentDistance: 선분 옆과 끝 너머', () => {
    const l = { x: 0, y: 0, tx: 4, ty: 0 };
    expect(segmentDistance(2, 1, l)).toBeCloseTo(1);
    expect(segmentDistance(7, 4, l)).toBeCloseTo(5);
  });

  it('여섯 보스 모두 3분 동안 싸워도 오류 없이 모든 패턴을 쓴다', () => {
    for (const id of Object.keys(ALL)) {
      const { s, boss, run } = duel(id, { phase2: true });
      boss.patternMs = 0;
      boss.hp = boss.maxHp = 1e9;
      for (const k of Object.keys(boss.timers)) boss.timers[k] = 0;
      // 레벨 업 때 체력이 원래 값으로 돌아가므로 1초마다 다시 채워 3분을 꼭 버티게 한다
      const events = [];
      for (let t = 0; t < 180; t++) {
        s.hero.hp = s.hero.maxHp = 1e6;
        events.push(...run(1000));
      }
      expect(s.outcome, id).toBeNull();
      const used = new Set(of(events, 'bossPattern').map((e) => e.id));
      expect([...used].sort(), id).toEqual(Object.keys(boss.def.patterns).sort());
      expect(s._hitsSolid(boss.x, boss.y, boss.radius)).toBe(false);
      expect(Number.isFinite(s.hero.x + s.hero.hp)).toBe(true);
    }
  });

  it('stepBoss는 패턴 상태가 없는 보스에게는 불리지 않는다 (옛 방식으로 놓은 보스 호환)', () => {
    const { s, boss } = duel('caveLord');
    delete boss.timers;
    expect(() => s.tick()).not.toThrow();
    expect(typeof stepBoss).toBe('function');
  });
});

// ── 원정 보스 ─────────────────────────────────────────

describe('6G 원정 보스', () => {
  const raid = (id, units = []) => {
    const state = new GameState({ raid: id, seed: 5, startUnits: [], startShards: 99999 });
    const boss = state.bosses[0];
    state.turrets = [];
    boss.cooldown = 1e9;
    boss.hp = boss.maxHp *= 1000; // 시험 동안 페이즈가 넘어가지 않게
    const list = units.map(([w, dx, dy]) => {
      const u = state._spawn(WEAPONS[w], 1, Math.round(boss.x + dx), Math.round(boss.y + dy));
      u.hp = u.maxHp = 1e6;
      return u;
    });
    state.drainEvents();
    return { state, boss, list };
  };
  const until = (state, type, max = 400) => {
    const out = [];
    for (let i = 0; i < max; i++) {
      state.tick();
      out.push(...state.drainEvents());
      if (out.some((e) => e.type === type)) return out;
    }
    throw new Error(`${type} 없음`);
  };

  it('골렘: 지진 강타와 암석 껍질을 번갈아 쓴다', () => {
    const { state } = raid('golem', [['sword', 1, 0]]);
    const events = [];
    for (let i = 0; i < 20 * 30; i++) {
      state.tick();
      events.push(...state.drainEvents());
    }
    const order = events.filter((e) => ['bossQuake', 'bossShell'].includes(e.type)).map((e) => e.type);
    expect(order.slice(0, 3)).toEqual(['bossQuake', 'bossShell', 'bossQuake']);
  });

  it('지진 강타: 예고 원 안의 소인만 피해·넉백·0.5초 경직', () => {
    const { state, boss, list: [near, far] } = raid('golem', [['sword', 1, 0], ['mage', 6, 0]]);
    until(state, 'bossCast');
    const { cast } = boss;
    expect(cast.sec).toBe(MONSTERS.golem.quake.telegraphSec);
    Object.assign(near, { x: boss.x + 1, y: boss.y });
    Object.assign(far, { x: boss.x + 6, y: boss.y });
    while (boss.cast === cast) {
      expect(boss.attacking).toBe(false);
      near.x = boss.x + 1;
      state.tick();
    }
    expect(near.hp).toBeLessThan(1e6);
    expect(near.stunLeft).toBeGreaterThan(0.4);
    expect(near.distanceTo(boss)).toBeGreaterThan(1.2);
    expect(far.hp).toBe(1e6);
    const at = near.x;
    for (let i = 0; i < 8; i++) state.tick();
    expect(near.x).toBe(at);
    for (let i = 0; i < 4; i++) state.tick();
    expect(near.stunLeft).toBe(0);
  });

  it('암석 껍질: 최대 체력 12%, 곡괭이·망치 1.8배, 깨면 파편과 남은 피해', () => {
    const { state, boss, list: [pick, hammer, sword] } = raid('golem', [['pickaxe', 6, 0], ['hammer', 6, 1], ['sword', 6, 2]]);
    const cover = () => { boss.shell = boss.shellMax = 180; boss.hp = boss.maxHp; };
    expect(MONSTERS.golem.shell.hpRatio).toBe(0.12);
    const wear = (u) => {
      cover();
      state._damageMonster(boss, 50, u);
      expect(boss.hp).toBe(boss.maxHp);
      return 180 - boss.shell;
    };
    expect(wear(pick) / wear(sword)).toBeCloseTo(1.8);
    expect(wear(hammer)).toBeCloseTo(90);
    cover();
    const shards = state.shards;
    state.drainEvents();
    state._damageMonster(boss, 150, pick); // 껍질 180 = 100 × 1.8, 남은 50은 체력으로
    expect(boss.shell).toBe(0);
    expect(boss.maxHp - boss.hp).toBeCloseTo(50);
    expect(state.shards).toBeGreaterThanOrEqual(shards + MONSTERS.golem.shell.breakShards);
    expect(of(state.drainEvents(), 'bossShellBroken')).toHaveLength(1);
  });

  it('수호자: 60° 부채꼴 레이저는 앞의 소인만 맞힌다', () => {
    const { state, boss, list: [front, back] } = raid('guardian', [['sword', 1, 0], ['sword', -2, 0]]);
    until(state, 'bossCast');
    const { cast } = boss;
    expect(cast).toMatchObject({ shape: 'cone', sec: MONSTERS.guardian.sweep.telegraphSec });
    expect(cast.halfRad * 2).toBeCloseTo(Math.PI / 3);
    const place = (u, a, d) => Object.assign(u, { x: cast.x + Math.cos(a) * d, y: cast.y + Math.sin(a) * d });
    while (boss.cast === cast) {
      place(front, cast.angle, 2);
      place(back, cast.angle + Math.PI, 2);
      state.tick();
    }
    expect(front.hp).toBeLessThan(1e6);
    expect(back.hp).toBe(1e6);
  });

  it('집결 핑을 부채꼴 밖에 찍으면 소인이 대피하고, 핑이 없으면 그대로 싸운다', () => {
    const run = (ping) => {
      const { state, boss, list: [u] } = raid('guardian', [['sword', 2, 0]]);
      u.stats = { ...u.stats, speed: 3.2 };
      until(state, 'bossCast');
      const { cast } = boss;
      expect(inCast(cast, u)).toBe(true);
      if (ping) state.applyCommand(rallyAt(Math.round(cast.x + Math.cos(cast.angle + 2) * 4), Math.round(cast.y + Math.sin(cast.angle + 2) * 4)));
      while (boss.cast === cast) state.tick();
      return u.hp;
    };
    expect(run(false)).toBeLessThan(1e6);
    expect(run(true)).toBe(1e6);
  });

  it('수호자 증원: 진드기 2마리씩, 최대 4마리, 재료를 떨어뜨리지 않는다', () => {
    const { state, boss, list: [u] } = raid('guardian', [['sword', 1, 0]]);
    u.stats = { ...u.stats, monsterDamage: 0 };
    const events = until(state, 'bossReinforce');
    expect(of(events, 'bossReinforce')[0].count).toBe(2);
    const adds = () => state.monsters.filter((m) => m.reinforcement);
    expect(adds()).toHaveLength(2);
    for (let i = 0; i < 20 * 60; i++) state.tick();
    expect(adds()).toHaveLength(4);
    const loot = { ...state.loot };
    const killer = state._spawn(WEAPONS.sword, 1, 1, 1);
    for (const a of adds()) state._damageMonster(a, 1e9, killer);
    expect(state.loot).toEqual(loot);
    expect(boss.alive).toBe(true);
  });

  it('동력 수정이 서 있으면 고유 패턴을 쉬고, 그로기에 빠지면 예고가 취소된다', () => {
    const { state, boss } = raid('golem', [['sword', 1, 0]]);
    until(state, 'bossCast');
    state.crystals = [];
    state._spawnCrystals(boss);
    for (const c of [...state.crystals]) state._damageBlock(c.x, c.y, 1e9, state.units[0]);
    expect(boss.groggyLeft).toBeGreaterThan(0);
    expect(boss.cast).toBe(null);
    boss.groggyLeft = 0;
    state._spawnCrystals(boss);
    for (const c of state.crystals) c.hp = c.maxHp = 1e9;
    boss.skillLeft = 0;
    state.drainEvents();
    for (let i = 0; i < 100; i++) state.tick();
    expect(of(state.drainEvents(), 'bossCast')).toHaveLength(0);
  });
});
