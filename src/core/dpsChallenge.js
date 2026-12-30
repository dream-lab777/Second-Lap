// 6Z 30초 거대 암석 딜 측정. 원정(GameState)과 심연(AbyssState)이 같은 측정기를 받아 맞은 피해와 남은 시간을 알린다. 순수 로직
import { DPS_BOULDER, DPS_EXPEDITION, DPS_GRADES, DPS_MODES, DPS_MODE_IDS, DPS_REWARDS, DPS_RULES, DPS_SHARDS, NICKNAME } from '../data/dpsChallenge.js';
import { TITLES, TRIAL_SHOP } from '../data/trialShop.js';
import { BlockGrid } from './BlockGrid.js';
import { seedOf } from './rng.js';

/** 받아들일 수 있는 피해량인지: 유한한 0 이상, 상한 이하 */
export const isValidDamage = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= DPS_RULES.maxTotal;

/** 부문의 누적 피해량이 드는 등급 { id, index, next } next: 다음 등급까지 남은 피해량 (최고 등급이면 null) */
export function gradeOf(mode, total) {
  let index = 0;
  DPS_GRADES.forEach((g, i) => { if (total >= g.min[mode]) index = i; });
  const up = DPS_GRADES[index + 1];
  return { id: DPS_GRADES[index].id, index, next: up ? up.min[mode] - total : null };
}

/** 30초 동안의 누적 피해·최고 한 방·남은 시간. 시간이 끝난 뒤의 피해는 세지 않는다 */
export class DpsMeter {
  constructor(mode) {
    if (!DPS_MODES[mode]) throw new Error(`없는 부문: ${mode}`);
    this.mode = mode;
    this.totalDamage = 0;
    this.maxHit = 0;
    this.hits = 0;
    this.leftMs = DPS_RULES.durationMs;
    this.grade = gradeOf(mode, 0);
  }

  get done() {
    return this.leftMs <= 0;
  }

  /** 확정 기록의 초당 피해 (전체 시간 기준) */
  get dps() {
    return this.totalDamage / (DPS_RULES.durationMs / 1000);
  }

  /** @returns 등급이 올랐으면 새 등급, 아니면 null */
  hit(amount) {
    if (this.done || !Number.isFinite(amount) || amount <= 0) return null;
    this.totalDamage += amount;
    this.maxHit = Math.max(this.maxHit, amount);
    this.hits += 1;
    const before = this.grade.index;
    this.grade = gradeOf(this.mode, this.totalDamage);
    return this.grade.index > before ? this.grade : null;
  }

  /** 시간을 보낸다. 이번에 끝났으면 true */
  step(ms) {
    if (this.done) return false;
    this.leftMs = Math.max(0, this.leftMs - ms);
    return this.done;
  }

  result() {
    return { mode: this.mode, totalDamage: Math.round(this.totalDamage), dps: Math.round(this.dps), maxHit: Math.round(this.maxHit), grade: this.grade.id };
  }
}

/**
 * 7B 거암의 칸 가운데 공격이 겹쳐 맞는 칸: at에서 가까운 순서로 limit칸까지
 * @param cells [{ x, y }]
 */
export function stackCells(cells, at, limit) {
  const far = (c) => Math.hypot(c.x - at.x, c.y - at.y);
  return cells.map((c) => [far(c), c]).sort((a, b) => a[0] - b[0]).slice(0, limit).map(([, c]) => c);
}

/** 거암(가운데 x, y)의 모든 칸 */
export function boulderCells({ x, y }, size = DPS_BOULDER.cells) {
  const r = (size - 1) / 2;
  return Array.from({ length: size * size }, (_, i) => ({ x: x - r + (i % size), y: y - r + Math.floor(i / size) }));
}

/** 원정 경기장: 빈 땅 가운데에 부서지지 않는 거암 */
export function boulderGrid({ arena, size } = DPS_EXPEDITION) {
  const grid = new BlockGrid(arena);
  const from = Math.floor((arena - size) / 2);
  for (let y = from; y < from + size; y++) for (let x = from; x < from + size; x++) grid.setBlock(x, y, 'boulder');
  grid.arenaCenter = { x: from + (size - 1) / 2, y: from + (size - 1) / 2 };
  grid.refreshOpen();
  return grid;
}

/**
 * 원정 부문을 시작할 때 GameState에 넘길 것 (장비·숙련도 같은 내 세팅은 장면이 더한다)
 * @param date 'YYYY-MM-DD'. 시작 유물 후보는 그 주(ISO)에 고정된다: 같은 주에는 몇 번을 해도 같은 후보가 나온다. 없으면 판마다 다르다 (시험용)
 */
export function expeditionSetup(date = undefined) {
  const { stageNumber, startShards, startUnits, relicPicks, relicSkip } = DPS_EXPEDITION;
  return { challenge: new DpsMeter('expedition'), grid: boulderGrid(), stageNumber, startShards, startUnits, openingRelics: { picks: relicPicks, skip: relicSkip, seed: date && seedOf(`dps-relics-${isoWeek(date)}`) } };
}

// ── 영구 기록 (세이브 'dpsChallenge', 선택 항목이라 없으면 기본값) ──

export const defaultDpsChallenge = () => ({
  records: { expedition: null, abyss: null }, // { totalDamage, dps, maxHit, date, meta }
  daily: { expedition: null, abyss: null }, // 마지막으로 일일 보상을 받은 날 'YYYY-MM-DD'
  nickname: null,
  registered: false, // 순위표에 올리기로 하고 이름을 정했는지. 그 뒤로는 저절로 올린다
  playerId: null, // 온라인 순위표에서 한 사람의 기록을 묶는 무작위 id
  week: { expedition: null, abyss: null }, // 이번 주 최고 기록 { start: 월요일 날짜, totalDamage }
  // 6Z-2 (모두 선택 항목)
  trialShards: 0, // 시련의 조각
  dailyShards: { expedition: 0, abyss: 0 }, // daily에 적힌 날에 이미 받은 조각. 등급이 오르면 차액을 더 준다
  weeklyClaim: null, // 마지막으로 주간 보상을 받은 ISO 주 'YYYY-Www'
  trialShopPurchases: {}, // { 상품 id: { period: 'YYYY-Www' | 'YYYY-MM' | 'once', n } }
  unlockedTitles: [],
  titleId: null, // 순위표 이름 옆에 붙는 칭호
  synced: { expedition: null, abyss: null }, // 온라인에 올린 최고 기록 (키를 나중에 꽂아도 예전 기록이 올라가게)
});

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const WEEK = /^\d{4}-W\d{2}$/;
const PERIOD = /^(\d{4}-(W\d{2}|\d{2})|once)$/;
const count = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0);

export function cleanDpsChallenge(saved) {
  const out = defaultDpsChallenge();
  if (!isRecord(saved)) return out;
  for (const mode of DPS_MODE_IDS) {
    const r = saved.records?.[mode];
    if (isRecord(r) && isValidDamage(r.totalDamage) && r.totalDamage > 0) {
      const total = Math.round(r.totalDamage);
      out.records[mode] = {
        totalDamage: total, dps: Math.round(total / (DPS_RULES.durationMs / 1000)), maxHit: isValidDamage(r.maxHit) ? Math.round(Math.min(r.maxHit, total)) : 0,
        date: DATE.test(r.date) ? r.date : null, meta: cleanMeta(r.meta),
      };
    }
    if (DATE.test(saved.daily?.[mode])) {
      out.daily[mode] = saved.daily[mode];
      out.dailyShards[mode] = Math.min(DPS_SHARDS.daily.SSS, count(saved.dailyShards?.[mode]));
    }
    const w = saved.week?.[mode];
    if (isRecord(w) && DATE.test(w.start) && isValidDamage(w.totalDamage) && w.totalDamage > 0) out.week[mode] = { start: w.start, totalDamage: Math.round(w.totalDamage) };
    if (isValidDamage(saved.synced?.[mode])) out.synced[mode] = saved.synced[mode];
  }
  out.trialShards = count(saved.trialShards);
  if (WEEK.test(saved.weeklyClaim)) out.weeklyClaim = saved.weeklyClaim;
  for (const id of Object.keys(TRIAL_SHOP)) {
    const p = isRecord(saved.trialShopPurchases) ? saved.trialShopPurchases[id] : null;
    if (isRecord(p) && typeof p.period === 'string' && PERIOD.test(p.period) && count(p.n) > 0) out.trialShopPurchases[id] = { period: p.period, n: count(p.n) };
  }
  out.unlockedTitles = Object.keys(TITLES).filter((id) => Array.isArray(saved.unlockedTitles) && saved.unlockedTitles.includes(id));
  out.titleId = out.unlockedTitles.includes(saved.titleId) ? saved.titleId : null;
  out.nickname = cleanNickname(saved.nickname);
  out.registered = saved.registered === true && !!out.nickname;
  if (typeof saved.playerId === 'string' && /^[0-9a-f-]{36}$/i.test(saved.playerId)) out.playerId = saved.playerId;
  return out;
}

/** 순위표에 함께 보이는 것: 주력 병종 또는 직업 id와 레벨 */
export function cleanMeta(meta) {
  const who = typeof meta?.who === 'string' && /^[a-zA-Z]{1,20}$/.test(meta.who) ? meta.who : null;
  const level = Number.isInteger(meta?.level) && meta.level > 0 && meta.level <= 999 ? meta.level : null;
  return { who, level };
}

/** 앞뒤 공백을 떼고 2~12자면 그대로, 아니면 null. 제어 문자와 꺾쇠는 받지 않는다 */
export function cleanNickname(name) {
  if (typeof name !== 'string') return null;
  const text = name.normalize('NFC').trim().replace(/\s+/g, ' ');
  const { length } = [...text];
  return length >= NICKNAME.min && length <= NICKNAME.max && !/[\p{C}<>&"'`]/u.test(text) ? text : null;
}

/** 기본 이름: '날쌘 광부 27' */
export function randomNickname(rng) {
  const pick = (list) => list[Math.floor(rng() * list.length)];
  return `${pick(NICKNAME.adjectives)} ${pick(NICKNAME.nouns)}${10 + Math.floor(rng() * 90)}`;
}

/** 사용자 시간대의 날짜 'YYYY-MM-DD' */
export function localDate(now) {
  const two = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** 그 날짜가 든 주의 월요일 'YYYY-MM-DD' */
export function weekStart(date) {
  const [y, m, d] = date.split('-').map(Number);
  const at = new Date(Date.UTC(y, m - 1, d));
  at.setUTCDate(at.getUTCDate() - ((at.getUTCDay() + 6) % 7));
  return at.toISOString().slice(0, 10);
}

/** ISO 8601 주 'YYYY-Www' (월요일 시작, 그해 첫 목요일이 든 주가 1주) */
export function isoWeek(date) {
  const thursday = new Date(`${weekStart(date)}T00:00:00Z`);
  thursday.setUTCDate(thursday.getUTCDate() + 3);
  const year = thursday.getUTCFullYear();
  const week = 1 + Math.floor((thursday - Date.UTC(year, 0, 1)) / 86_400_000 / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** 이번 주 두 부문의 최고 등급 { id, index }. 기록이 없으면 null */
export function weeklyGrade(saved, date) {
  const start = weekStart(date);
  return DPS_MODE_IDS.filter((mode) => saved.week[mode]?.start === start).map((mode) => gradeOf(mode, saved.week[mode].totalDamage))
    .reduce((best, g) => (!best || g.index > best.index ? g : best), null);
}

/** 주간 보상의 상태 { state: 'none' 기록 없음 | 'ready' | 'claimed', grade, shards }. 시계를 되돌리면 받은 것으로 본다 */
export function weeklyReward(saved, date) {
  const grade = weeklyGrade(saved, date);
  const claimed = !!saved.weeklyClaim && saved.weeklyClaim >= isoWeek(date);
  return { state: claimed ? 'claimed' : grade ? 'ready' : 'none', grade: grade?.id ?? null, shards: grade ? DPS_SHARDS.weekly[grade.id] : 0 };
}

/** 주간 보상을 받는다. @returns {{ ok: true, saved, shards, grade } | { ok: false, reason }} */
export function claimWeekly(raw, date) {
  const saved = cleanDpsChallenge(raw);
  const { state, shards, grade } = weeklyReward(saved, date);
  if (state !== 'ready') return { ok: false, reason: state === 'claimed' ? '이번 주 보상을 이미 받았습니다' : '이번 주 측정 기록이 없습니다' };
  saved.trialShards += shards;
  saved.weeklyClaim = isoWeek(date);
  return { ok: true, saved, shards, grade };
}

/** 이름과 순위표용 id가 없으면 만들어 채운다 */
export function withIdentity(raw, rng) {
  const saved = cleanDpsChallenge(raw);
  saved.nickname ??= randomNickname(rng);
  saved.playerId ??= 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(rng() * 16).toString(16));
  return saved;
}

/** 순위표에 견줄 내 기록 { nickname, totalDamage, meta }. 없으면 null */
export function myScore(saved, mode, scope = 'all', date = null) {
  const best = saved.records[mode];
  if (!best) return null;
  const w = saved.week[mode];
  if (scope === 'weekly' && !(w && date && w.start === weekStart(date))) return null;
  return { nickname: saved.nickname, titleId: saved.titleId, totalDamage: scope === 'weekly' ? w.totalDamage : best.totalDamage, meta: best.meta };
}

/** 오늘 이 부문의 일일 보상을 아직 받지 않았는지. 시계를 되돌려 다시 받을 수 없게 지난 날짜는 막는다 */
export const dailyReady = (saved, mode, date) => !saved.daily[mode] || saved.daily[mode] < date;

/**
 * 측정이 끝난 뒤 기록과 일일 보상을 정한다. 보상은 이번까지의 최고 등급으로 준다
 * 시련의 조각은 같은 날 등급을 올리면 이미 받은 만큼을 뺀 차액을 더 준다 (6Z-2)
 * @returns {{ ok, saved, isNew, previous, gain, reward, rewardGrade, shards }} gain: 이전 최고 기록 대비 비율 (0.2 = +20%), 처음이면 null
 */
export function finishChallenge(raw, result, { date, meta } = {}) {
  const saved = cleanDpsChallenge(raw);
  const { mode, totalDamage } = result;
  const previous = saved.records[mode]?.totalDamage ?? null;
  if (!DPS_MODES[mode] || !isValidDamage(totalDamage) || !isValidDamage(result.maxHit)) {
    return { ok: false, saved, isNew: false, previous, gain: null, reward: null, rewardGrade: null, shards: 0 };
  }
  const isNew = totalDamage > (previous ?? 0);
  if (isNew) saved.records[mode] = { totalDamage, dps: result.dps, maxHit: result.maxHit, date, meta: cleanMeta(meta) };
  if (totalDamage > 0) {
    const start = weekStart(date);
    const w = saved.week[mode];
    if (w?.start !== start || totalDamage > w.totalDamage) saved.week[mode] = { start, totalDamage };
  }
  let reward = null;
  let rewardGrade = null;
  if (totalDamage > 0 && dailyReady(saved, mode, date)) {
    rewardGrade = gradeOf(mode, saved.records[mode].totalDamage).id;
    reward = structuredClone(DPS_REWARDS[rewardGrade]);
    saved.daily[mode] = date;
    saved.dailyShards[mode] = 0;
  }
  let shards = 0;
  if (totalDamage > 0 && saved.daily[mode] === date) {
    const due = DPS_SHARDS.daily[gradeOf(mode, saved.records[mode].totalDamage).id];
    shards = Math.max(0, due - saved.dailyShards[mode]);
    saved.dailyShards[mode] += shards;
    saved.trialShards += shards;
  }
  return { ok: true, saved, isNew, previous, gain: previous ? totalDamage / previous - 1 : null, reward, rewardGrade, shards };
}
