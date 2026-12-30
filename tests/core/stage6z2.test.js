// 6Z-2 시련의 조각(일일·차액·주간), 시련 교환소, 칭호 보너스, 시작 유물, 순위표 칭호
import { describe, expect, it, vi } from 'vitest';
import { GameState } from '../../src/core/GameState.js';
import { cleanAbyss, defaultAbyss, heroStats, withDamageBonus } from '../../src/core/abyss/abyssProfile.js';
import { chooseRelic } from '../../src/core/commands.js';
import { DpsMeter, claimWeekly, cleanDpsChallenge, defaultDpsChallenge, expeditionSetup, finishChallenge, isoWeek, myScore, weeklyReward } from '../../src/core/dpsChallenge.js';
import { cleanForge } from '../../src/core/forgeLogic.js';
import { cleanMaterials } from '../../src/core/metaProgress.js';
import { createRng } from '../../src/core/rng.js';
import { buyTrialItem, canBuyAny, purchasesLeft, titleDamageBonus, titleMods, wearTitle } from '../../src/core/trialShopLogic.js';
import { SAVE_VERSION } from '../../src/core/saveStorage.js';
import { DPS_EXPEDITION, DPS_GRADES, DPS_RULES, DPS_SHARDS } from '../../src/data/dpsChallenge.js';
import { MYTHIC_ABYSS, MYTHIC_IDS } from '../../src/data/mythic.js';
import { TITLES, TRIAL_SHOP } from '../../src/data/trialShop.js';
import { createLeaderboardService, supabaseAdapter } from '../../src/services/leaderboardService.js';

const DAY = '2026-12-30';
const min = (id, mode) => DPS_GRADES.find((g) => g.id === id).min[mode];
const play = (saved, grade, { date = DAY, mode = 'abyss' } = {}) => finishChallenge(saved, { mode, totalDamage: Math.max(1, min(grade, mode)), dps: Math.round(Math.max(1, min(grade, mode)) / 30), maxHit: 1 }, { date, meta: { who: null, level: null } });

describe('시작 유물', () => {
  it('두 번 고를 때까지 시간이 흐르지 않고, 고른 뒤 정확히 30초를 잰다', () => {
    const s = new GameState({ seed: 3, ...expeditionSetup() });
    const shards = s.shards;
    for (let i = 1; i <= DPS_EXPEDITION.relicPicks; i++) {
      expect(s.opening.now).toBe(i);
      expect(s.relicOffer).toHaveLength(3);
      for (const r of s.relicOffer) expect(DPS_EXPEDITION.relicSkip).not.toContain(r.id);
      s.update(5000);
      expect(s.challenge.leftMs).toBe(DPS_RULES.durationMs);
      expect(s.applyCommand(chooseRelic(s.relicOffer[0].id))).toBe(true);
    }
    expect(s.opening).toBeNull();
    expect(s.isPaused).toBe(false);
    expect(s.relics).toHaveLength(2);
    expect(s.shards).toBe(shards);
    let ticks = 0;
    while (!s.isOver && ticks < 700) { s.tick(); ticks++; }
    expect(ticks).toBe(600);
  });

  it('일반 원정은 바로 시작한다', () => {
    const s = new GameState({ seed: 3 });
    expect(s.isPaused).toBe(false);
    expect(s.opening).toBeNull();
  });
});

describe('일일·주간 조각', () => {
  it('하루 한 번 등급만큼 받고, 같은 날 등급을 올리면 차액만 더 받는다', () => {
    const a = play(null, 'C');
    expect(a.shards).toBe(8);
    const b = play(a.saved, 'C');
    expect(b.shards).toBe(0);
    const c = play(b.saved, 'S');
    expect(c.shards).toBe(12);
    expect(c.reward).toBeNull(); // 보조 재료는 하루 한 번
    expect(c.saved.trialShards).toBe(DPS_SHARDS.daily.S);
    expect(play(c.saved, 'D').shards).toBe(0);
    const d = play(c.saved, 'D', { date: '2026-12-31' });
    expect(d.shards).toBe(20); // 내 최고 등급으로 받는다
    expect(play(c.saved, 'SSS', { date: '2026-12-29' }).shards).toBe(0); // 시계 되돌리기
    expect(play(c.saved, 'D', { mode: 'expedition' }).shards).toBe(5); // 부문은 따로
  });

  it('모든 등급의 일일 조각은 5/8/12/16/20/25/30', () => {
    expect(DPS_GRADES.map((g) => play(null, g.id).shards)).toEqual([5, 8, 12, 16, 20, 25, 30]);
  });

  it('ISO 주차', () => {
    expect(isoWeek('2026-12-30')).toBe('2026-W53');
    expect(isoWeek('2027-01-03')).toBe('2026-W53');
    expect(isoWeek('2027-01-04')).toBe('2027-W01');
    expect(isoWeek('2025-12-29')).toBe('2026-W01');
    expect(isoWeek('2024-06-10')).toBe('2024-W24');
  });

  it('주간 보상은 이번 주 최고 등급으로 주마다 한 번', () => {
    expect(claimWeekly(null, DAY)).toMatchObject({ ok: false });
    const saved = play(play(null, 'B').saved, 'A', { mode: 'expedition' }).saved;
    const r = claimWeekly(saved, DAY);
    expect(r).toMatchObject({ ok: true, shards: DPS_SHARDS.weekly.A, grade: 'A' });
    expect(r.saved.trialShards).toBe(saved.trialShards + DPS_SHARDS.weekly.A);
    expect(claimWeekly(r.saved, DAY).ok).toBe(false);
    expect(claimWeekly(r.saved, '2026-12-22').ok).toBe(false);
    expect(weeklyReward(r.saved, '2027-01-05').state).toBe('none');
    const next = play(r.saved, 'C', { date: '2027-01-05' }).saved;
    expect(claimWeekly(next, '2027-01-05')).toMatchObject({ ok: true, shards: DPS_SHARDS.weekly.C });
    expect([DPS_SHARDS.weekly.D, DPS_SHARDS.weekly.SSS]).toEqual([15, 60]);
  });
});

describe('시련 교환소', () => {
  const meta = (trialShards = 1000) => ({ dps: { ...defaultDpsChallenge(), trialShards }, forge: cleanForge(null), materials: cleanMaterials(null), abyss: defaultAbyss() });
  const buy = (m, id, extra = {}) => buyTrialItem(m, id, { date: DAY, ...extra }, createRng(4));

  it('조각을 빼고 재료를 주며, 주 2회가 지나면 매진, 다음 주에 다시 열린다', () => {
    const m = meta();
    const a = buy(m, 'mythicCore');
    expect(a.meta.dps.trialShards).toBe(955);
    expect(a.meta.materials.mythicCore).toBe(1);
    expect(m.dps.trialShards).toBe(1000);
    const b = buy(a.meta, 'mythicCore');
    expect(b.meta.materials.mythicCore).toBe(2);
    expect(buy(b.meta, 'mythicCore')).toMatchObject({ ok: false, reason: '매진되었습니다' });
    expect(purchasesLeft(b.meta.dps, 'mythicCore', '2027-01-04')).toBe(2);
    expect(purchasesLeft(b.meta.dps, 'mythicCore', '2026-12-20')).toBe(0);
    expect(cleanDpsChallenge(b.meta.dps)).toEqual(b.meta.dps);
  });

  it('조각이 모자라면 아무것도 바뀌지 않는다', () => {
    const m = meta(29);
    for (const id of Object.keys(TRIAL_SHOP)) expect(buy(m, id, { pick: MYTHIC_IDS[0] }).ok, id).toBe(false);
    expect(canBuyAny(m.dps, DAY)).toBe(false);
    expect(canBuyAny({ ...m.dps, trialShards: 30 }, DAY)).toBe(true);
    expect(buy(meta(), 'nothing').ok).toBe(false);
    expect(buy(meta(), '__proto__').ok).toBe(false);
  });

  it('T4 룬·젬 상자와 촉매', () => {
    const r = buy(meta(), 'runeBox');
    expect(r.meta.forge.runes.at(-1)).toMatchObject({ id: r.got[0].id, tier: 4 });
    expect(cleanForge(r.meta.forge).runes).toEqual(r.meta.forge.runes);
    const m = meta();
    const g = buy(m, 'gemBox');
    expect(g.meta.abyss.gems.length).toBe(m.abyss.gems.length + 1);
    expect(g.meta.abyss.gems.at(-1).tier).toBe(4);
    const c = buy(m, 'catalyst');
    expect(c.meta.abyss.essence).toBe(m.abyss.essence + 300);
    expect(c.meta.materials.rockShard).toBe(30);
  });

  it('신화 상자는 고른 신화를 주고 한 달에 한 번이다', () => {
    expect(buy(meta(), 'mythicBox').ok).toBe(false);
    for (const id of MYTHIC_IDS) {
      const r = buy(meta(), 'mythicBox', { pick: id });
      expect(r.ok).toBe(true);
      const has = MYTHIC_ABYSS[id] ? r.meta.abyss.equipment.inventory.some((i) => i.base === id) : r.meta.forge.items.some((i) => i.recipe === id);
      expect(has, id).toBe(true);
      expect(r.meta.dps.trialShards).toBe(780);
      expect(buy(r.meta, 'mythicBox', { pick: id }).ok).toBe(false);
      expect(purchasesLeft(r.meta.dps, 'mythicBox', '2027-01-01')).toBe(1);
    }
  });

  it('칭호는 영구 한 번이고, 하나마다 모든 피해 +3%', () => {
    const a = buy(meta(), 'boulderCrusher');
    expect(a.meta.dps).toMatchObject({ unlockedTitles: ['boulderCrusher'], titleId: 'boulderCrusher' });
    expect(buy(a.meta, 'boulderCrusher', { date: '2030-01-01' }).ok).toBe(false);
    const both = buy(a.meta, 'abyssOverlord').meta.dps;
    expect(titleDamageBonus(both)).toBeCloseTo(0.06);
    expect(titleMods(defaultDpsChallenge())).toBeNull();
    expect(wearTitle(a.meta.dps, 'abyssOverlord').ok).toBe(false);
    expect(wearTitle(both, 'boulderCrusher').saved.titleId).toBe('boulderCrusher');
    expect(wearTitle(both, null).saved.titleId).toBeNull();

    const base = new GameState({ seed: 1 });
    const plus = new GameState({ seed: 1, bonusMods: titleMods(a.meta.dps) });
    expect(plus.units[0].stats.blockDamage / base.units[0].stats.blockDamage).toBeCloseTo(1.03);
    expect(plus.units[0].stats.monsterDamage / base.units[0].stats.monsterDamage).toBeCloseTo(1.03);
    const hero = defaultAbyss();
    expect(heroStats(withDamageBonus(hero, 0.03)).atk / heroStats(hero).atk).toBeCloseTo(1.03);
    expect(cleanAbyss(withDamageBonus(hero, 0.03)).damageBonus).toBeUndefined();
  });
});

describe('세이브 v7 호환', () => {
  it('6Z 세이브에는 새 항목만 기본값으로 더해지고, 깨진 값은 버린다', () => {
    expect(SAVE_VERSION).toBe(7);
    const { trialShards, dailyShards, weeklyClaim, trialShopPurchases, unlockedTitles, titleId, ...old } = play(null, 'A').saved;
    const c = cleanDpsChallenge(old);
    expect(c).toMatchObject({ trialShards: 0, weeklyClaim: null, trialShopPurchases: {}, unlockedTitles: [], titleId: null });
    expect(c.records).toEqual(old.records);
    expect(play(old, 'A').shards).toBe(16); // 예전 판에서 오늘 보상을 받았어도 조각은 받는다
    const bad = cleanDpsChallenge({ trialShards: -5, weeklyClaim: 'x', trialShopPurchases: { runeBox: { period: '<b>', n: 1 }, zzz: { period: 'once', n: 1 }, gemBox: { period: '2026-W53', n: 1.5 } }, unlockedTitles: ['x', 'abyssOverlord'], titleId: 'boulderCrusher' });
    expect(bad).toMatchObject({ trialShards: 0, weeklyClaim: null, trialShopPurchases: {}, unlockedTitles: ['abyssOverlord'], titleId: null });
  });
});

describe('순위표 칭호', () => {
  it('내 줄에 칭호가 붙고, 온라인에는 아는 칭호 id만 오간다', async () => {
    const saved = { ...play(null, 'B').saved, nickname: '나야나', unlockedTitles: ['abyssOverlord'], titleId: 'abyssOverlord' };
    const local = createLeaderboardService({ adapters: [supabaseAdapter({ url: undefined, key: undefined })] });
    const board = await local.fetchLeaderboard({ mode: 'abyss', mine: myScore(saved, 'abyss') });
    expect(board.entries.find((e) => e.mine).titleId).toBe('abyssOverlord');
    expect(board.entries).toHaveLength(16);

    const f = vi.fn(async (url, o) => (o.method === 'POST' ? { ok: true, status: 201 } : {
      ok: true, status: 200, headers: new Headers({ 'content-range': '0-0/2' }), json: async () => [{ nickname: '일등', total_damage: 900, title: 'boulderCrusher' }, { nickname: '이등', total_damage: 800, title: '"><img>' }],
    }));
    const online = createLeaderboardService({ adapters: [supabaseAdapter({ url: 'https://example.supabase.co', key: 'k', fetchImpl: f })] });
    expect((await online.fetchLeaderboard({ mode: 'abyss' })).entries.map((e) => e.titleId)).toEqual(['boulderCrusher', null]);
    const score = { mode: 'abyss', nickname: '나야나', totalDamage: 3000, dps: 100, meta: {}, playerId: 'p' };
    await online.submitScore({ ...score, titleId: 'abyssOverlord' });
    await online.submitScore({ ...score, titleId: 'hacker' });
    expect(f.mock.calls.filter(([, o]) => o.method === 'POST').map(([, o]) => JSON.parse(o.body).title)).toEqual(['abyssOverlord', null]);
    for (const id of Object.keys(TITLES)) expect(id).toMatch(/^[a-zA-Z]{1,24}$/); // docs/leaderboard_setup.sql의 제약
  });

  it('측정기는 30초 뒤 더 세지 않는다', () => {
    const m = new DpsMeter('abyss');
    m.hit(10);
    m.step(DPS_RULES.durationMs);
    m.hit(10);
    expect(m.result().totalDamage).toBe(10);
  });
});
