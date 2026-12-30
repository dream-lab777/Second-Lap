// 6Z 30초 딜 측정: 측정기, 부서지지 않는 거암, 기록·일일 보상, 순위표(기준표·온라인 어댑터)
import { describe, expect, it, vi } from 'vitest';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { castSkill, holdAttack } from '../../src/core/abyss/abyssCommands.js';
import { defaultAbyss } from '../../src/core/abyss/abyssProfile.js';
import { GameState } from '../../src/core/GameState.js';
import {
  DpsMeter, boulderGrid, cleanDpsChallenge, cleanNickname, defaultDpsChallenge, expeditionSetup, finishChallenge, gradeOf, localDate, myScore, randomNickname, weekStart, withIdentity,
} from '../../src/core/dpsChallenge.js';
import { chooseRelic } from '../../src/core/commands.js';
import { createRng } from '../../src/core/rng.js';
import { SAVE_VERSION, SaveStorage } from '../../src/core/saveStorage.js';
import { DPS_GRADES, DPS_MODE_IDS, DPS_REWARDS, DPS_RULES, LEADERBOARD } from '../../src/data/dpsChallenge.js';
import { createLeaderboardService, localAdapter, supabaseAdapter, validateScore } from '../../src/services/leaderboardService.js';

/** 6Z-2 시작 유물 2개를 앞에서부터 고른다 */
const pickOpening = (s) => { while (s.isPaused) s.applyCommand(chooseRelic(s.relicOffer[0].id)); return s; };
const TICKS = DPS_RULES.durationMs / 50;
const result = (mode, totalDamage, maxHit = 10) => ({ mode, totalDamage, dps: Math.round(totalDamage / 30), maxHit });

describe('측정기', () => {
  it('누적·초당 피해·최고 한 방이 맞고, 30초가 지나면 더 세지 않는다', () => {
    const m = new DpsMeter('expedition');
    m.hit(100);
    m.hit(250.4);
    m.hit(50);
    for (const bad of [NaN, Infinity, -5, 0]) m.hit(bad);
    expect(m.step(29950)).toBe(false);
    m.hit(200);
    expect(m.step(50)).toBe(true);
    m.hit(99999);
    expect(m.step(50)).toBe(false);
    expect(m.result()).toEqual({ mode: 'expedition', totalDamage: 600, dps: 20, maxHit: 250, grade: 'D' });
  });

  it('등급은 문턱에 닿는 순간 오르고, 오를 때만 알린다', () => {
    for (const mode of DPS_MODE_IDS) {
      DPS_GRADES.forEach((g, i) => {
        expect(gradeOf(mode, g.min[mode]).id).toBe(g.id);
        if (i) expect(gradeOf(mode, g.min[mode] - 1).id).toBe(DPS_GRADES[i - 1].id);
      });
      const m = new DpsMeter(mode);
      expect(m.hit(DPS_GRADES[1].min[mode] - 1)).toBeNull();
      expect(m.hit(1).id).toBe(DPS_GRADES[1].id);
      expect(m.hit(1)).toBeNull();
    }
    expect(gradeOf('abyss', 1e10).next).toBeNull();
  });
});

describe('원정 경기장', () => {
  it('거암은 부서지지 않고, 정확히 600틱 뒤에 측정이 끝난다. 이벤트의 피해 합이 누적과 같다', () => {
    const s = pickOpening(new GameState({ seed: 7, ...expeditionSetup() }));
    const count = () => s.grid.blocks.filter((b) => b?.type === 'boulder').length;
    const before = count();
    let sum = 0;
    const kinds = new Set();
    for (let i = 0; i < TICKS; i++) {
      expect(s.isOver).toBe(false);
      s.tick();
      for (const e of s.drainEvents()) {
        kinds.add(e.type);
        if (e.type === 'damage') sum += e.amount;
      }
    }
    expect(s.result).toBe('measured');
    expect(kinds.has('challengeEnd')).toBe(true);
    expect(kinds.has('blockDestroyed')).toBe(false);
    expect(count()).toBe(before);
    expect(s.challenge.totalDamage).toBeGreaterThan(0);
    expect(Math.abs(sum - s.challenge.totalDamage)).toBeLessThan(Math.max(5, s.challenge.hits)); // 이벤트는 반올림한 값
    const total = s.challenge.totalDamage;
    for (let i = 0; i < 20; i++) s.tick();
    expect(s.challenge.totalDamage).toBe(total);
  });

  it('같은 시드면 결과가 같다', () => {
    const run = () => {
      const s = pickOpening(new GameState({ seed: 11, ...expeditionSetup() }));
      while (!s.isOver) s.tick();
      return s.challenge.result();
    };
    expect(run()).toEqual(run());
  });

  it('거암은 4×4이고 가운데에 있다', () => {
    const g = boulderGrid();
    expect(g.blocks.filter(Boolean)).toHaveLength(16);
    expect(g.arenaCenter).toEqual({ x: 6.5, y: 6.5 });
  });
});

describe('심연 경기장', () => {
  it('영웅이 거암을 30초 때린다. 거암은 체력이 줄지 않고 움직이지도 공격하지도 않는다', () => {
    const s = new AbyssState({ profile: defaultAbyss(), seed: 5, challenge: new DpsMeter('abyss') });
    const rock = s.monsters[0];
    const hp = s.hero.hp;
    s.applyCommand(holdAttack(true));
    let ticks = 0;
    while (!s.outcome && ticks < TICKS + 5) {
      s.applyCommand(castSkill('q'));
      s.tick();
      ticks++;
    }
    expect(ticks).toBe(TICKS);
    expect(s.outcome).toBe('measured');
    expect(s.challenge.totalDamage).toBeGreaterThan(0);
    expect(rock.hp).toBe(rock.maxHp);
    expect(s.hero.hp).toBe(hp);
    expect(s.monsters).toHaveLength(1);
  });
});

describe('기록과 일일 보상', () => {
  const done = (saved, r, date = '2026-12-29') => finishChallenge(saved, r, { date, meta: { who: 'miner', level: null } });

  it('최고 기록만 남기고 이전 최고와의 비율을 돌려준다', () => {
    const a = done(null, result('abyss', 1000));
    expect(a).toMatchObject({ ok: true, isNew: true, previous: null, gain: null });
    const b = done(a.saved, result('abyss', 1500));
    expect(b.isNew).toBe(true);
    expect(b.gain).toBeCloseTo(0.5);
    const c = done(b.saved, result('abyss', 900));
    expect(c.isNew).toBe(false);
    expect(c.gain).toBeCloseTo(-0.4);
    expect(c.saved.records.abyss.totalDamage).toBe(1500);
    expect(c.saved.records.expedition).toBeNull();
  });

  it('보상은 부문마다 하루 한 번, 최고 등급으로 준다. 시계를 되돌려도 다시 받지 못한다', () => {
    const a = done(null, result('expedition', DPS_GRADES[3].min.expedition));
    expect(a.rewardGrade).toBe('A');
    expect(a.reward).toEqual(DPS_REWARDS.A);
    expect(done(a.saved, result('expedition', 1e6)).reward).toBeNull();
    expect(done(a.saved, result('abyss', 10)).rewardGrade).toBe('D');
    expect(done(a.saved, result('expedition', 10), '2026-12-28').reward).toBeNull();
    expect(done(a.saved, result('expedition', 10), '2026-12-30').rewardGrade).toBe('A');
    expect(done(null, result('expedition', 0, 0)).reward).toBeNull();
  });

  it('이상한 피해량은 저장하지 않는다', () => {
    for (const bad of [NaN, -1, Infinity, DPS_RULES.maxTotal * 10, '100']) {
      const r = done(null, result('abyss', bad));
      expect(r.ok).toBe(false);
      expect(r.saved).toEqual(defaultDpsChallenge());
    }
  });

  it('주간 기록은 월요일마다 새로 시작한다', () => {
    expect(weekStart('2026-12-29')).toBe('2026-12-28');
    expect(weekStart('2027-01-03')).toBe('2026-12-28');
    expect(weekStart('2027-01-04')).toBe('2027-01-04');
    const a = done(null, result('abyss', 1000));
    const b = done(a.saved, result('abyss', 400), '2027-01-05');
    expect(myScore(b.saved, 'abyss').totalDamage).toBe(1000);
    expect(myScore(b.saved, 'abyss', 'weekly', '2027-01-05').totalDamage).toBe(400);
    expect(myScore(b.saved, 'abyss', 'weekly', '2027-01-12')).toBeNull();
  });

  it('날짜는 사용자 시간대로 센다', () => {
    expect(localDate(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
  });
});

describe('세이브 v7 호환', () => {
  const memory = () => {
    const map = new Map();
    return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
  };

  it('버전은 7 그대로이고, 항목이 없는 예전 세이브도 기본값으로 열린다', () => {
    expect(SAVE_VERSION).toBe(7);
    const save = new SaveStorage(memory());
    expect(cleanDpsChallenge(save.get('dpsChallenge'))).toEqual(defaultDpsChallenge());
    const { saved } = finishChallenge(null, result('abyss', 5000), { date: '2026-12-29', meta: { who: 'novice', level: 3 } });
    save.set('dpsChallenge', saved);
    expect(cleanDpsChallenge(save.get('dpsChallenge'))).toEqual(saved);
  });

  it('손상된 항목은 버린다', () => {
    const c = cleanDpsChallenge({ records: { abyss: { totalDamage: -3 }, expedition: 'x' }, daily: { abyss: 1 }, nickname: '<b>', registered: true, playerId: 'a', week: { abyss: { start: 3 } }, synced: { abyss: NaN } });
    expect(c).toEqual(defaultDpsChallenge());
  });

  it('이름과 id는 한 번 정해지면 그대로다', () => {
    const a = withIdentity(null, createRng(1));
    expect(a.playerId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(cleanNickname(a.nickname)).toBe(a.nickname);
    expect(withIdentity(a, createRng(2))).toEqual(a);
    for (let i = 0; i < 200; i++) expect(cleanNickname(randomNickname(createRng(i)))).not.toBeNull();
  });
});

describe('순위표: 로컬 기준표', () => {
  const service = createLeaderboardService({ adapters: [supabaseAdapter({ url: undefined, key: undefined })] });

  it('키가 없으면 15단계 기준표로 예상 순위와 다음 순위까지 필요한 피해를 센다', async () => {
    expect(service.isOnline).toBe(false);
    for (const mode of DPS_MODE_IDS) {
      const totals = LEADERBOARD.npcs.map((n) => n.total[mode]).sort((a, b) => b - a);
      expect(totals).toHaveLength(15);
      const none = await service.fetchLeaderboard({ mode });
      expect(none).toMatchObject({ source: 'local', online: false, badge: '로컬 기준표 · 온라인 연동 준비됨', myRank: null, toNext: null });
      const mine = (totalDamage) => ({ nickname: '나야나', totalDamage, meta: { who: 'miner' } });
      const mid = await service.fetchLeaderboard({ mode, mine: mine(totals[4] - 100) });
      expect(mid.myRank).toBe(6);
      expect(mid.toNext).toBe(101);
      expect(mid.total).toBe(16);
      expect(mid.entries[5]).toMatchObject({ mine: true, nickname: '나야나' });
      expect((await service.fetchLeaderboard({ mode, mine: mine(totals[4]) })).myRank).toBe(5); // 같으면 내가 위
      expect(await service.fetchLeaderboard({ mode, mine: mine(totals[0] + 1) })).toMatchObject({ myRank: 1, toNext: null });
      expect((await service.fetchLeaderboard({ mode, mine: mine(1) })).myRank).toBe(16);
      expect((await service.fetchLeaderboard({ mode, mine: mine(NaN) })).myRank).toBeNull();
    }
  });

  it('이름과 기록을 검사한다', () => {
    const ok = { mode: 'abyss', nickname: ' 날쌘 광부 ', totalDamage: 3000, dps: 100, meta: { who: 'novice', level: 4 } };
    expect(validateScore(ok)).toMatchObject({ ok: true, score: { nickname: '날쌘 광부', totalDamage: 3000 } });
    for (const nickname of ['', '가', ' 가 ', '가'.repeat(13), '<img>', 'a\u0000b', 'a\u202eb', null, 12]) expect(validateScore({ ...ok, nickname }).ok, String(nickname)).toBe(false);
    for (const totalDamage of [NaN, -1, 0, Infinity, 1e12, '3000']) expect(validateScore({ ...ok, totalDamage }).ok, String(totalDamage)).toBe(false);
    expect(validateScore({ ...ok, dps: 5000 }).ok).toBe(false);
    expect(validateScore({ ...ok, mode: 'raid' }).ok).toBe(false);
    expect(validateScore().ok).toBe(false);
    expect(cleanNickname('가나다라마바사아자차카타')).not.toBeNull();
  });
});

describe('순위표: Supabase 어댑터', () => {
  const reply = (rows, total) => ({ ok: true, status: 200, json: async () => rows, headers: new Headers({ 'content-range': `0-0/${total}` }) });
  const make = (fetchImpl) => createLeaderboardService({ adapters: [supabaseAdapter({ url: 'https://example.supabase.co/', key: 'anon', fetchImpl })] });
  const mine = { nickname: '나야나', totalDamage: 500, meta: { who: 'miner' } };

  it('상위 50명과 내 순위를 읽는다', async () => {
    const calls = [];
    const s = make(vi.fn(async (url, o) => {
      calls.push([url, o]);
      if (o.method === 'HEAD') return reply(null, url.includes('gt.500') ? 71 : 200);
      return reply([{ nickname: '일등', total_damage: 9000, who: 'knight' }, { nickname: '<script>', total_damage: 8000 }, { nickname: '이등', total_damage: '700', who: '../x' }], 200);
    }));
    const r = await s.fetchLeaderboard({ mode: 'abyss', scope: 'weekly', mine });
    expect(r).toMatchObject({ source: 'supabase', online: true, myRank: 72, total: 200, topPercent: 36, toNext: 201 });
    expect(r.entries.map((e) => [e.nickname, e.totalDamage, e.who])).toEqual([['일등', 9000, 'knight'], ['이등', 700, null]]);
    expect(calls[0][0]).toBe('https://example.supabase.co/rest/v1/dps_best_weekly?select=nickname,total_damage,who,level,title&mode=eq.abyss&order=total_damage.desc&limit=50');
    for (const [, o] of calls) expect(o.headers).toMatchObject({ apikey: 'anon', Authorization: 'Bearer anon' });
  });

  it('기록을 올릴 때 검사를 통과한 값만 보낸다', async () => {
    const f = vi.fn(async () => reply(null, 0));
    const s = make(f);
    const score = { mode: 'abyss', nickname: '나야나', totalDamage: 3000, dps: 100, meta: { who: 'novice', level: 4 }, playerId: 'id-1' };
    expect(await s.submitScore({ ...score, totalDamage: NaN })).toMatchObject({ ok: false });
    expect(f).not.toHaveBeenCalled();
    expect(await s.submitScore(score)).toEqual({ ok: true, stored: 'supabase' });
    const [url, o] = f.mock.calls[0];
    expect(url).toBe('https://example.supabase.co/rest/v1/dps_scores');
    expect(o.method).toBe('POST');
    expect(JSON.parse(o.body)).toEqual({ mode: 'abyss', player_id: 'id-1', nickname: '나야나', total_damage: 3000, dps: 100, who: 'novice', level: 4, title: null });
  });

  it('연결이 안 되거나 응답이 이상하면 기준표로 되돌아간다', async () => {
    const broken = [async () => { throw new TypeError('offline'); }, async () => ({ ok: false, status: 500 }), async () => ({ ...reply({ message: 'x' }, 3) }), async () => ({ ok: true, json: async () => [], headers: new Headers() })];
    for (const f of broken) {
      const s = make(f);
      const r = await s.fetchLeaderboard({ mode: 'expedition', mine: { ...mine, totalDamage: 60000 } });
      expect(r).toMatchObject({ source: 'local', online: false, badge: '연결 실패 · 로컬 기준표' });
      expect(r.myRank).toBeGreaterThan(0);
    }
    expect(await make(broken[0]).submitScore({ mode: 'abyss', nickname: '나야나', totalDamage: 3000, dps: 100 })).toEqual({ ok: true, stored: 'local', failed: true });
  });

  it('로컬 어댑터도 같은 모양이다', () => {
    const remote = supabaseAdapter({ url: 'https://a.b', key: 'k' });
    for (const k of Object.keys(remote)) expect(typeof localAdapter[k]).toBe(typeof remote[k]);
  });
});
