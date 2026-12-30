// 6Z 순위표. 화면은 fetchLeaderboard와 submitScore만 부르고, 뒤에서 어디에 저장하는지는 어댑터가 맡는다.
// Supabase 키가 있으면 온라인, 없거나 연결이 안 되면 기기 안의 기준표로 동작한다. iOS Game Center도 같은 모양의 어댑터로 꽂는다:
//   { id, available(), fetch({ mode, scope, mine }) → { entries, total, myRank }, submit(score) }
import { DPS_MODES, DPS_RULES, LEADERBOARD } from '../data/dpsChallenge.js';
import { TITLES } from '../data/trialShop.js';
import { cleanMeta, cleanNickname, isValidDamage } from '../core/dpsChallenge.js';

const SCOPES = ['all', 'weekly'];
const cleanTitle = (id) => (typeof id === 'string' && Object.hasOwn(TITLES, id) ? id : null);
const byTotal = (a, b) => b.totalDamage - a.totalDamage;

/** 순위 등록 전 검사. 이상하면 { ok: false, reason } */
export function validateScore({ mode, nickname, titleId = null, totalDamage, dps, meta, playerId = null } = {}) {
  if (!DPS_MODES[mode]) return { ok: false, reason: '없는 부문입니다' };
  const name = cleanNickname(nickname);
  if (!name) return { ok: false, reason: '이름은 2~12자로 적어 주세요' };
  if (!isValidDamage(totalDamage) || totalDamage === 0) return { ok: false, reason: '기록이 올바르지 않습니다' };
  const expected = totalDamage / (DPS_RULES.durationMs / 1000);
  if (!Number.isFinite(dps) || Math.abs(dps - expected) > 1) return { ok: false, reason: '기록이 올바르지 않습니다' };
  return { ok: true, score: { mode, nickname: name, titleId: cleanTitle(titleId), totalDamage: Math.round(totalDamage), dps: Math.round(dps), meta: cleanMeta(meta), playerId } };
}

/** 기기 안의 기준표: 탐사대 기준 기록 15개와 내 기록 */
export const localAdapter = {
  id: 'local',
  available: () => true,
  async fetch({ mode, mine }) {
    const entries = LEADERBOARD.npcs.map((n) => ({ nickname: n.name, totalDamage: n.total[mode], who: n.who[mode], titleId: null, npc: true, mine: false }));
    if (mine) entries.push({ nickname: mine.nickname, totalDamage: mine.totalDamage, who: mine.meta?.who ?? null, titleId: cleanTitle(mine.titleId), npc: false, mine: true });
    // 같은 피해량이면 내가 위
    entries.sort((a, b) => byTotal(a, b) || Number(b.mine) - Number(a.mine));
    return { entries, total: entries.length, myRank: mine ? entries.findIndex((e) => e.mine) + 1 : null };
  },
  async submit() {},
};

/**
 * Supabase REST 어댑터. 표와 권한은 docs/leaderboard_setup.sql
 * 읽기는 한 사람의 최고 기록만 모은 뷰(dps_best, dps_best_weekly), 쓰기는 dps_scores에 넣기만 한다
 */
export function supabaseAdapter({ url, key, fetchImpl = globalThis.fetch }) {
  const base = `${String(url).replace(/\/+$/, '')}/rest/v1`;
  const call = async (path, options = {}) => {
    const res = await fetchImpl(`${base}/${path}`, {
      ...options, headers: { apikey: key, Authorization: `Bearer ${key}`, ...options.headers }, signal: AbortSignal.timeout(LEADERBOARD.timeoutMs),
    });
    if (!res.ok) throw new Error(`순위표 응답 ${res.status}`);
    return res;
  };
  /** 'Content-Range: 0-0/123'에서 전체 줄 수 */
  const count = async (view, filter) => {
    const res = await call(`${view}?select=mode&${filter}`, { method: 'HEAD', headers: { Prefer: 'count=exact', Range: '0-0' } });
    const n = Number(res.headers.get('content-range')?.split('/')[1]);
    if (!Number.isInteger(n)) throw new Error('순위표 줄 수를 읽지 못했습니다');
    return n;
  };
  return {
    id: 'supabase',
    available: () => /^https:\/\/\S+$/.test(url ?? '') && !!key,
    async fetch({ mode, scope, mine }) {
      const view = scope === 'weekly' ? 'dps_best_weekly' : 'dps_best';
      const at = `mode=eq.${encodeURIComponent(mode)}`;
      const [rows, total, above] = await Promise.all([
        call(`${view}?select=nickname,total_damage,who,level,title&${at}&order=total_damage.desc&limit=${LEADERBOARD.limit}`).then((r) => r.json()),
        count(view, at),
        mine ? count(view, `${at}&total_damage=gt.${mine.totalDamage}`) : null,
      ]);
      if (!Array.isArray(rows)) throw new Error('순위표 모양이 다릅니다');
      // 남이 넣은 값이므로 하나씩 다시 검사한다
      const entries = rows.flatMap((r) => {
        const nickname = cleanNickname(r?.nickname);
        const totalDamage = Number(r?.total_damage);
        return nickname && isValidDamage(totalDamage) ? [{ nickname, totalDamage, who: cleanMeta({ who: r.who }).who, titleId: cleanTitle(r.title), npc: false, mine: false }] : [];
      });
      const me = mine && entries.find((e) => e.totalDamage === mine.totalDamage && e.nickname === mine.nickname);
      if (me) me.mine = true;
      return { entries, total, myRank: mine ? above + 1 : null };
    },
    async submit({ mode, nickname, titleId, totalDamage, dps, meta, playerId }) {
      await call('dps_scores', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ mode, player_id: playerId, nickname, total_damage: totalDamage, dps, who: meta.who, level: meta.level, title: titleId }),
      });
    },
  };
}

/**
 * @param adapters 온라인 어댑터 후보. 쓸 수 있는 첫 번째를 쓰고, 실패하면 기준표로 되돌아간다
 */
export function createLeaderboardService({ adapters = [] } = {}) {
  const online = adapters.find((a) => a.available()) ?? null;

  /**
   * @param mine 내 최고 기록 { nickname, totalDamage, meta }. 없으면 순위 없이 표만
   * @returns {{ source, online, badge, entries, myRank, total, topPercent, toNext }} toNext: 바로 위 순위까지 필요한 피해량 (1위면 null)
   */
  async function fetchLeaderboard({ mode, scope = 'all', mine = null }) {
    if (!DPS_MODES[mode]) throw new Error(`없는 부문: ${mode}`);
    const ask = { mode, scope: SCOPES.includes(scope) ? scope : 'all', mine: mine && isValidDamage(mine.totalDamage) && mine.totalDamage > 0 ? mine : null };
    let from = online ?? localAdapter;
    let table;
    let failed = false;
    try {
      table = await from.fetch(ask);
    } catch {
      failed = from !== localAdapter;
      from = localAdapter;
      table = await from.fetch(ask);
    }
    const { entries, total, myRank } = table;
    const above = ask.mine ? entries.filter((e) => !e.mine && e.totalDamage > ask.mine.totalDamage).at(-1) : null;
    // 온라인에서 50위 밖이면 표의 마지막 사람이 목표가 된다
    return {
      source: from.id, online: from !== localAdapter, entries, total, myRank,
      badge: from !== localAdapter ? '온라인 랭킹' : failed ? '연결 실패 · 로컬 기준표' : LEADERBOARD.localBadge,
      topPercent: myRank ? Math.max(1, Math.ceil((myRank / Math.max(total, myRank)) * 100)) : null,
      toNext: above ? above.totalDamage - ask.mine.totalDamage + 1 : null,
    };
  }

  /** 기록 등록. 온라인이 아니면 검사만 하고 stored: 'local' */
  async function submitScore(raw) {
    const checked = validateScore(raw);
    if (!checked.ok) return checked;
    if (!online) return { ok: true, stored: 'local' };
    try {
      await online.submit(checked.score);
      return { ok: true, stored: online.id };
    } catch {
      return { ok: true, stored: 'local', failed: true };
    }
  }

  return { fetchLeaderboard, submitScore, isOnline: !!online };
}

const env = import.meta.env ?? {};
export const leaderboard = createLeaderboardService({ adapters: [supabaseAdapter({ url: env.VITE_SUPABASE_URL, key: env.VITE_SUPABASE_ANON_KEY })] });
export const { fetchLeaderboard, submitScore } = leaderboard;
