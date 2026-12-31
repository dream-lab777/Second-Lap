// 7E-2 일일 미션과 업적의 순수 로직: 진행 기록, 날짜 넘기기, 달성 판정, 보상 받기. 수치는 data/missions.js
// 세이브 'missions'(선택 항목): { day, progress: { kind: n }, claimed: [일일 id], achievements: [받은 업적 id], blocks }
import { SKILL_RUNEWORDS } from '../data/abyssSkills.js';
import { DPS_MODE_IDS } from '../data/dpsChallenge.js';
import { ACHIEVEMENTS, DAILY_ALL, DAILY_MISSIONS } from '../data/missions.js';
import { MYTHIC_IDS } from '../data/mythic.js';
import { FORGE_RUNEWORDS } from '../data/runes.js';
import { deepest, hasGear, withEssenceBonus } from './codexProgress.js';
import { gradeOf } from './dpsChallenge.js';
import { addLoot } from './metaProgress.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAILY_IDS = [...DAILY_MISSIONS.map((m) => m.id), DAILY_ALL.id];
const amount = (n) => (Number.isFinite(n) && n > 0 ? n : 0);
const known = (list, ids) => ids.filter((id) => Array.isArray(list) && list.includes(id));

/** blocks: 원정에서 부순 블록 누적. 없으면(예전 세이브) 곡괭이 숙련 점수(곡괭이가 부순 블록)에서 이어 센다 */
export const defaultMissions = () => ({ day: null, progress: {}, claimed: [], achievements: [], blocks: null });

export function cleanMissions(saved) {
  const out = defaultMissions();
  if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) return out;
  if (DATE.test(saved.day)) {
    out.day = saved.day;
    for (const { kind, goal } of DAILY_MISSIONS) {
      const n = Math.min(goal, amount(saved.progress?.[kind]));
      if (n) out.progress[kind] = n;
    }
    out.claimed = known(saved.claimed, DAILY_IDS);
  }
  out.achievements = known(saved.achievements, ACHIEVEMENTS.map((a) => a.id));
  if (Number.isFinite(saved.blocks) && saved.blocks >= 0) out.blocks = Math.floor(saved.blocks);
  return out;
}

/** 자정(기기 날짜)이 지났으면 일일 칸을 비운다. 시계를 되돌려도 비우지 않아 같은 날 보상을 두 번 받지 못한다 */
export function rollDay(saved, today) {
  const m = cleanMissions(saved);
  return m.day !== null && m.day >= today ? m : { ...m, day: today, progress: {}, claimed: [] };
}

/** 오늘 한 일을 더한다. 원본은 바꾸지 않는다 @param kind DAILY_MISSIONS의 kind */
export function recordDaily(saved, today, kind, n = 1) {
  const m = rollDay(saved, today);
  const mission = DAILY_MISSIONS.find((x) => x.kind === kind);
  if (!mission || !(n > 0)) return m;
  return { ...m, progress: { ...m.progress, [kind]: Math.min(mission.goal, (m.progress[kind] ?? 0) + n) } };
}

/** 원정에서 부순 블록을 더한다. @param pickaxeBlocks 이번 판을 뺀 곡괭이 숙련 점수 (처음 한 번만 쓴다) */
export function recordBlocks(saved, n, pickaxeBlocks = 0) {
  const m = cleanMissions(saved);
  return { ...m, blocks: (m.blocks ?? Math.floor(amount(pickaxeBlocks))) + Math.floor(amount(n)) };
}

/** 오늘의 미션 상태 { list: [{ mission, have, done, claimed }], all: { mission, have, done, claimed } } */
export function dailyState(saved, today) {
  const m = rollDay(saved, today);
  const list = DAILY_MISSIONS.map((mission) => {
    const have = Math.floor(m.progress[mission.kind] ?? 0);
    return { mission, have, done: have >= mission.goal, claimed: m.claimed.includes(mission.id) };
  });
  const have = list.filter((x) => x.done).length;
  return { list, all: { mission: { ...DAILY_ALL, goal: list.length }, have, done: have === list.length, claimed: m.claimed.includes(DAILY_ALL.id) } };
}

/**
 * 업적이 보는 누적 기록. 이미 있던 세이브 기록에서 바로 센다
 * @param model { progress, abyss, forge, dps, mastery: MasteryTracker 또는 { counts }, missions }
 */
export function achievementStats(model) {
  const { progress, abyss, forge, dps, mastery } = model;
  const blocks = cleanMissions(model.missions).blocks ?? Math.floor(amount(mastery?.counts?.pickaxe));
  const got = (list, record) => Object.keys(list).filter((id) => record[id]).length;
  return {
    stage: progress.best - 1, // best는 열린 스테이지라 깬 것은 하나 적다
    depth: deepest(abyss),
    runewords: got(FORGE_RUNEWORDS, forge.runewords) + got(SKILL_RUNEWORDS, abyss.runewords),
    mythics: MYTHIC_IDS.filter((id) => hasGear(model, id)).length,
    rebirths: abyss.classProgress.rebirths,
    dpsGrade: Math.max(...DPS_MODE_IDS.map((mode) => (dps.records[mode] ? gradeOf(mode, dps.records[mode].totalDamage).index : 0))),
    blocks: blocks + abyss.classProgress.blocks,
  };
}

/** 업적 상태 [{ mission, have, done, claimed }]. 이미 받은 것은 기록이 줄어도 받은 것으로 남는다 */
export function achievementState(model) {
  const stats = achievementStats(model);
  const { achievements } = cleanMissions(model.missions);
  return ACHIEVEMENTS.map((a) => {
    const claimed = achievements.includes(a.id);
    const have = claimed ? a.need : Math.min(a.need, stats[a.stat]);
    return { mission: { ...a, goal: a.need }, have, done: have >= a.need, claimed };
  });
}

/** 지금 받을 수 있는 것 { daily: [id], achievement: [id] } */
export function readyMissions(model, today) {
  const { list, all } = dailyState(model.missions, today);
  const ids = (rows) => rows.filter((x) => x.done && !x.claimed).map((x) => x.mission.id);
  return { daily: ids([...list, all]), achievement: ids(achievementState(model)) };
}

/** 보상을 하나로 합친다 */
export function sumRewards(list) {
  const out = { essence: 0, trialShards: 0, rebirthEssence: 0, materials: {} };
  for (const r of list) {
    for (const key of ['essence', 'trialShards', 'rebirthEssence']) out[key] += r[key] ?? 0;
    for (const [id, n] of Object.entries(r.materials ?? {})) out.materials[id] = (out.materials[id] ?? 0) + n;
  }
  return out;
}

/** 실제로 받는 보상: 정수에 [심연의 기록자]를 더한다 (화면에도 이 값을 보인다) */
export const realReward = (reward, bonus) => (reward.essence ? { ...reward, essence: withEssenceBonus(reward.essence, bonus) } : reward);

/**
 * 보상을 받는다. 원본은 바꾸지 않는다
 * @param model { missions, progress, abyss, forge, dps, mastery, materials }
 * @param pick { kind: 'daily' | 'achievement', id } 하나만, 없으면 모두 받기
 * @param bonus core/codexProgress.js codexBonus()
 * @returns {{ ok: true, missions, abyss, dps, materials, got: 합친 보상, count } | { ok: false, reason }}
 */
export function claimMissions(model, today, pick = null, bonus = null) {
  const ready = readyMissions(model, today);
  const take = (kind) => (pick ? ready[kind].filter((id) => pick.kind === kind && pick.id === id) : ready[kind]);
  const daily = take('daily');
  const achievement = take('achievement');
  const count = daily.length + achievement.length;
  if (!count) return { ok: false, reason: '받을 수 있는 보상이 없습니다' };
  const rewards = [...[...DAILY_MISSIONS, DAILY_ALL].filter((m) => daily.includes(m.id)), ...ACHIEVEMENTS.filter((a) => achievement.includes(a.id))].map((m) => realReward(m.reward, bonus));
  const got = sumRewards(rewards);
  const m = rollDay(model.missions, today);
  return {
    ok: true, got, count,
    missions: { ...m, claimed: [...m.claimed, ...daily], achievements: [...m.achievements, ...achievement] },
    abyss: { ...model.abyss, essence: model.abyss.essence + got.essence, rebirthEssence: model.abyss.rebirthEssence + got.rebirthEssence },
    dps: { ...model.dps, trialShards: model.dps.trialShards + got.trialShards },
    materials: addLoot(model.materials, got.materials),
  };
}
