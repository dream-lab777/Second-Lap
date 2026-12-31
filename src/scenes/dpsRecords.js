// 6Z 딜 측정의 저장과 순위표 등록. 로비와 두 전투 장면이 함께 쓴다 (판정은 core/dpsChallenge.js, 순위표는 services/leaderboardService.js)
import { claimWeekly, cleanNickname, finishChallenge, localDate, myScore, withIdentity } from '../core/dpsChallenge.js';
import { addLoot, cleanMaterials } from '../core/metaProgress.js';
import { cleanAbyss } from '../core/abyss/abyssProfile.js';
import { createRng } from '../core/rng.js';
import { cleanForge } from '../core/forgeLogic.js';
import { buyTrialItem, wearTitle } from '../core/trialShopLogic.js';
import { DPS_MODE_IDS, DPS_RULES } from '../data/dpsChallenge.js';
import { withEssenceBonus } from '../core/codexProgress.js';
import { codexOf, noteDaily } from './missionRecords.js';
import { leaderboard } from '../services/leaderboardService.js';

const KEY = 'dpsChallenge';

/** 이름과 순위표 id까지 갖춘 기록. 처음이면 만들어 저장한다 (새 판 시드와 같은 난수 예외) */
export function dpsIdentity(save) {
  const raw = save.get(KEY);
  const saved = withIdentity(raw, createRng(Math.floor(Math.random() * 2 ** 32)));
  if (raw?.nickname !== saved.nickname || raw?.playerId !== saved.playerId) save.set(KEY, saved);
  return saved;
}

/** 순위표 이름을 정한다. 이때부터 기록이 저절로 등록된다 */
export function renameDps(save, name) {
  const nickname = cleanNickname(name);
  if (!nickname) return { ok: false, reason: '이름은 2~12자로 적어 주세요 (< > & 따옴표 제외)' };
  const saved = { ...dpsIdentity(save), nickname, registered: true };
  save.set(KEY, saved);
  return { ok: true, saved };
}

/** 6Z-2 이번 주 보상을 받는다 */
export function claimDpsWeekly(save) {
  const r = claimWeekly(dpsIdentity(save), localDate(new Date()));
  if (r.ok) save.set(KEY, r.saved);
  return r;
}

/** 6Z-2 시련 교환소에서 하나를 산다. 조각·대장간·재료·심연 기록을 함께 저장한다 */
export function buyTrial(save, id, pick, rng) {
  const meta = { dps: dpsIdentity(save), forge: cleanForge(save.get('forge')), materials: cleanMaterials(save.get('materials')), abyss: cleanAbyss(save.get('abyss')) };
  const r = buyTrialItem(meta, id, { date: localDate(new Date()), pick }, rng);
  if (!r.ok) return r;
  save.set(KEY, r.meta.dps);
  for (const key of ['forge', 'materials', 'abyss']) if (r.meta[key] !== meta[key]) save.set(key, r.meta[key]);
  return r;
}

export function wearDpsTitle(save, titleId) {
  const r = wearTitle(dpsIdentity(save), titleId);
  if (r.ok) save.set(KEY, r.saved);
  return r;
}

async function submit(save, mode, score) {
  const saved = dpsIdentity(save);
  const r = await leaderboard.submitScore({ mode, nickname: saved.nickname, titleId: saved.titleId, playerId: saved.playerId, totalDamage: score.totalDamage, dps: Math.round(score.totalDamage / (DPS_RULES.durationMs / 1000)), meta: score.meta });
  const now = dpsIdentity(save);
  if (r.ok && r.stored !== 'local' && score.totalDamage >= (now.synced[mode] ?? 0)) {
    now.synced[mode] = score.totalDamage;
    save.set(KEY, now);
  }
  return r;
}

/** 이름을 정한 뒤, 아직 온라인에 올리지 못한 최고 기록을 올린다 */
export async function syncRecords(save) {
  const saved = dpsIdentity(save);
  if (!leaderboard.isOnline || !saved.registered) return;
  for (const mode of DPS_MODE_IDS) {
    const best = myScore(saved, mode);
    if (best && best.totalDamage > (saved.synced[mode] ?? 0)) await submit(save, mode, best);
  }
}

export async function loadBoard(save, mode, scope = 'all') {
  await syncRecords(save);
  return leaderboard.fetchLeaderboard({ mode, scope, mine: myScore(dpsIdentity(save), mode, scope, localDate(new Date())) });
}

/** 측정이 끝났다: 기록과 일일 보상을 저장한다 */
export function storeResult(save, result, meta) {
  const done = finishChallenge(dpsIdentity(save), result, { date: localDate(new Date()), meta });
  if (!done.ok) return done;
  save.set(KEY, done.saved);
  noteDaily(save, 'dps');
  if (done.reward) {
    done.reward = { ...done.reward, essence: withEssenceBonus(done.reward.essence, codexOf(save)) }; // 7E-2 심연의 기록자
    save.set('materials', addLoot(save.get('materials'), done.reward.materials));
    const abyss = cleanAbyss(save.get('abyss'));
    save.set('abyss', { ...abyss, essence: abyss.essence + done.reward.essence });
  }
  // 이번 주 순위를 위해 최고 기록이 아니어도 올린다 (최고 기록은 순위표를 열 때도 다시 맞춘다)
  if (done.saved.registered && leaderboard.isOnline && result.totalDamage > 0) submit(save, result.mode, { ...result, meta });
  return done;
}
