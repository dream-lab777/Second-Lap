// 심연 탐사 영구 기록(세이브의 'abyss' 항목)과 거점 계산. 순수 함수만 둔다
import {
  ABYSS_LEVEL, ABYSS_STATS, ABYSS_STAT_IDS, ABYSS_CAPTURE, ABYSS_UPGRADES, ABYSS_GEM_LEVEL,
  ABYSS_REBIRTH, ABYSS_DEATH, ABYSS_VISION, ABYSS_MAP, ABYSS_MILESTONES, ABYSS_PERKS, ABYSS_PERK_LEVELS, ABYSS_CRIT,
  ABYSS_REROLL, ABYSS_V6_REFUND, REBIRTH_LEVEL_CAP, ABYSS_REBIRTH_PASSIVE, ABYSS_PRESET_SLOTS,
} from '../../data/abyssBalance.js';
import { ABYSS_CLASSES, START_CLASS } from '../../data/abyssClasses.js';
import { ABYSS_GEMS, START_GEMS, SKILL_BOARD, SKILL_RUNEWORDS } from '../../data/abyssSkills.js';
import { ABYSS_ACTS, ABYSS_ENDLESS_NAME } from '../../data/abyssStages.js';
import { GEM_GROWTH, GROWTH } from '../../data/growth.js';
import { clampTier, addUseExp, pickMergeSet, planBulkMerge, groupMade, mergeResult } from '../growth.js';
import { canSocketGem, swapSockets, resolveLinks, findRuneword } from './abyssSkillEngine.js';
import { ABYSS_HERO as HERO_RULES } from '../../data/abyssBalance.js';
import { cleanAbyssEquipment, equipmentBonus, dismantleValue, rerollAffixes } from './abyssEquipment.js';
import { ABYSS_EQUIP_SLOTS } from '../../data/abyssEquipment.js';
import { ABYSS_PET_RULES, ABYSS_SUMMON_CHARGES } from '../../data/abyssPets.js';
import { abyssWeaponElement, normalizeElement, attackSpeedMul } from '../elementEffects.js';
import { ARMOR_RULES } from '../../data/armors.js';
import { MYTHIC_ABYSS } from '../../data/mythic.js';
import { harmMulOf } from '../statCalculator.js';
import { createRng } from '../rng.js';
import { cleanPets, canEquipPet, petSlotCount, petUtilBonus } from './abyssPets.js';

const STAT_KEYS = ABYSS_STAT_IDS;
const UPGRADE_KEYS = Object.keys(ABYSS_UPGRADES);
const PROGRESS_KEYS = ['kills', 'blocks', 'skillCasts', 'maxDepth', 'rebirths', 'actsCleared', 'bossKills'];

/** 화면과 점수 계산에서 심연 영웅을 가리키는 이름 (원정 병종 id 자리에 쓴다) */
export const HERO = 'hero';

/** 새 심연 기록 (세이브 v7 모양) */
export function defaultAbyss() {
  const gems = START_GEMS.map((id, i) => ({ uid: i + 1, id, tier: 1, level: 1, exp: 0 }));
  const sockets = Array(SKILL_BOARD.sockets).fill(null);
  gems.forEach((g, i) => { sockets[i] = g.uid; });
  return {
    level: 1, exp: 0,
    bestLevel: 1, // 도달한 최고 레벨: 마일스톤 해금 기준 (환생해도 남는다)
    perks: {}, // 6H 회차 특성 { [레벨]: 퍽 id } (환생하면 비운다)
    cycleBossKills: 0, // 이번 회차에 잡은 보스 (환생 정산용)
    essence: 0, rebirthEssence: 0, rebirthCount: 0, bestDepth: 0, bestAct: 0, checkpointAct: 1,
    upgrades: Object.fromEntries(UPGRADE_KEYS.map((k) => [k, 0])),
    currentClass: START_CLASS, unlockedClasses: [START_CLASS],
    classProgress: Object.fromEntries(PROGRESS_KEYS.map((k) => [k, 0])),
    skillBoard: { sockets },
    gems, nextGemId: gems.length + 1,
    runewords: {}, // 6H 직접 맞춰 발견한 히든 룬워드 { id: true }
    // 5B: 장비 4칸 (7E-1 방어구). 칸에는 inventory 장비의 uid가 들어간다
    equipment: { weapon: null, charm: null, enchant: null, armor: null, inventory: [] },
    nextEquipId: 1,
    // 5C 펫: captured { 몬스터 id: { count, level } }, activeSlots 동행 3칸 (열린 칸 수는 윤회 트리 petSlots)
    pets: { captured: {}, activeSlots: [null, null, null] },
    // 5C 원정 [심연 영웅 소환]권 (상한 99, 죽어도 잃지 않는다)
    expeditionSummonCharges: 0,
    storyLogs: [], // 6L/6M 읽은 고대 석판 id
    discoveredVillages: [], // 6L/6M 찾은 숨겨진 마을 id
  };
}

const int = (v, min = 0, max = Number.MAX_SAFE_INTEGER) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : min);
const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

const idList = (list) => [...new Set((Array.isArray(list) ? list : []).filter((id) => typeof id === 'string' && /^[\w-]{1,40}$/.test(id)))];

/** 6Z-2 칭호의 '모든 피해' 보너스 비율(0.03 = +3%)을 계산용으로 붙인다 */
export const withDamageBonus = (profile, damageBonus) => ({ ...profile, damageBonus });

/** 7E-2 도감 수집 보너스(core/codexProgress.js codexBonus)를 계산용으로 붙인다 */
export const withCodexBonus = (profile, codexBonus) => ({ ...profile, codexBonus });

/** 저장하기 전에 계산용으로 붙인 것(칭호·도감)을 떼어 낸다. 각각 딜 측정·도감 기록에서 다시 만든다 */
export function bareProfile(profile) {
  const { damageBonus, codexBonus, ...bare } = profile;
  return bare;
}

/** 저장된 심연 기록을 읽을 수 있는 값만 남겨 고친다. 없거나 깨졌으면 기본값 */
export function cleanAbyss(saved) {
  const base = defaultAbyss();
  if (!isRecord(saved)) return base;
  const out = { ...base, ...saved };
  out.level = int(saved.level, 1, ABYSS_LEVEL.maxLevel);
  out.exp = int(saved.exp);
  delete out.damageBonus;
  delete out.codexBonus;
  delete out.armor; // 6L 때 계산용으로 붙이던 자리. 7E-1부터 방어구는 equipment.armor에 있다
  out.checkpointAct = int(saved.checkpointAct, 1);
  // 6Y 마지막으로 쓴 차원문 깊이: 있어도 없어도 된다. 열려 있지 않은 깊이면 버린다
  if (!warpDepths(out).includes(saved.lastWarpDepth)) delete out.lastWarpDepth;
  delete out.statPoints;
  delete out.stats;
  out.bestLevel = Math.max(out.level, int(saved.bestLevel, 1, ABYSS_LEVEL.maxLevel));
  out.perks = {};
  for (const lv of ABYSS_PERK_LEVELS) {
    const id = saved.perks?.[lv];
    if (lv <= out.level && ABYSS_PERKS[lv].some((p) => p.id === id)) out.perks[lv] = id;
  }
  for (const k of ['essence', 'rebirthEssence', 'cycleBossKills', 'rebirthCount', 'bestDepth', 'bestAct']) out[k] = int(saved[k]);
  out.upgrades = Object.fromEntries(UPGRADE_KEYS.map((k) => [k, int(saved.upgrades?.[k], 0, ABYSS_UPGRADES[k].max)]));
  out.currentClass = ABYSS_CLASSES[saved.currentClass] ? saved.currentClass : START_CLASS;
  const unlocked = Array.isArray(saved.unlockedClasses) ? saved.unlockedClasses.filter((id) => ABYSS_CLASSES[id]) : [];
  out.unlockedClasses = [...new Set([START_CLASS, ...unlocked, out.currentClass])];
  out.classProgress = Object.fromEntries(PROGRESS_KEYS.map((k) => [k, int(saved.classProgress?.[k])]));
  const gems = (Array.isArray(saved.gems) ? saved.gems : [])
    .filter((g) => isRecord(g) && ABYSS_GEMS[g.id] && Number.isInteger(g.uid))
    .map((g) => ({
      uid: g.uid, id: g.id, tier: clampTier(g.tier), level: int(g.level, 1, ABYSS_GEM_LEVEL.max),
      exp: Number.isFinite(g.exp) && g.exp > 0 ? g.exp : 0,
    }));
  const uids = new Set(gems.map((g) => g.uid));
  out.gems = gems;
  out.nextGemId = Math.max(int(saved.nextGemId, 1), ...gems.map((g) => g.uid + 1), 1);
  const sockets = Array.isArray(saved.skillBoard?.sockets) ? saved.skillBoard.sockets : [];
  const used = new Set();
  out.skillBoard = {
    sockets: Array.from({ length: SKILL_BOARD.sockets }, (_, i) => {
      const uid = sockets[i];
      if (!uids.has(uid) || used.has(uid)) return null;
      used.add(uid);
      return uid;
    }),
  };
  out.runewords = {};
  for (const id of Object.keys(isRecord(saved.runewords) ? saved.runewords : {})) if (SKILL_RUNEWORDS[id]) out.runewords[id] = true;
  noteRunewords(out);
  out.equipment = cleanAbyssEquipment(saved.equipment);
  // 7E-2 선택 항목: 얻은 적 있는 심연 신화. 분해해도 도감에 남는다
  const mythicSeen = Object.keys(MYTHIC_ABYSS).filter((id) => (Array.isArray(saved.mythicSeen) && saved.mythicSeen.includes(id)) || out.equipment.inventory.some((it) => it.base === id));
  if (mythicSeen.length) out.mythicSeen = mythicSeen;
  else delete out.mythicSeen;
  // 5A 세이브에는 nextEquipId가 없다: 가방의 가장 큰 uid 다음으로 맞춘다
  out.nextEquipId = Math.max(int(saved.nextEquipId, 1), ...out.equipment.inventory.map((it) => it.uid + 1), 1);
  // 5C: 모르는 종·같은 종 두 칸·잠긴 칸을 정리하고 레벨은 포획 수로 다시 계산한다
  out.pets = cleanPets(saved.pets, petSlotCount(out));
  out.expeditionSummonCharges = int(saved.expeditionSummonCharges, 0, ABYSS_SUMMON_CHARGES.legacyMax);
  out.storyLogs = idList(saved.storyLogs);
  out.discoveredVillages = idList(saved.discoveredVillages);
  // 7E-1 선택 항목: 자동 영창 끔, 프리셋. 없거나 깨졌으면 지워서 기본값(켬·빈 칸)으로 읽는다
  const off = AUTO_SLOTS.filter((slot) => saved.autoCast?.[slot] === false);
  if (off.length) out.autoCast = Object.fromEntries(off.map((slot) => [slot, false]));
  else delete out.autoCast;
  if (Array.isArray(saved.presets)) {
    out.presets = presetsOf(saved);
    out.presetIndex = presetIndexOf(saved);
  } else {
    delete out.presets;
    delete out.presetIndex;
  }
  return out;
}

// ── 7E-1 자동 영창 켬·끔과 프리셋 ───────────────────────

const AUTO_SLOTS = ['q', 'e'];

/** 이 스킬 칸(q·e)의 자동 영창을 켜 두었는지 (기본 켬) */
export const autoCastOn = (profile, slot) => profile.autoCast?.[slot] !== false;

const uidOrNull = (v) => (Number.isInteger(v) ? v : null);

/** 저장된 프리셋 [{ sockets: [젬 uid|null ×6], pets: [몬스터 id|null ×3] } | null] */
export const presetsOf = (profile) => Array.from({ length: ABYSS_PRESET_SLOTS }, (_, i) => {
  const p = Array.isArray(profile.presets) ? profile.presets[i] : null;
  if (!isRecord(p) || !Array.isArray(p.sockets)) return null;
  return {
    sockets: Array.from({ length: SKILL_BOARD.sockets }, (__, k) => uidOrNull(p.sockets[k])),
    pets: Array.from({ length: ABYSS_PET_RULES.maxSlots }, (__, k) => (typeof p.pets?.[k] === 'string' ? p.pets[k] : null)),
  };
});

/** 지금 쓰는 프리셋 번호 (0부터) */
export const presetIndexOf = (profile) => (Number.isInteger(profile.presetIndex) && profile.presetIndex >= 0 && profile.presetIndex < ABYSS_PRESET_SLOTS ? profile.presetIndex : 0);

const currentSetup = (profile) => ({ sockets: [...profile.skillBoard.sockets], pets: [...profile.pets.activeSlots] });

/**
 * 프리셋 index번으로 바꾼다 (profile을 바꾼다). 지금 배치는 쓰던 번호에 저절로 저장된다
 * 처음 여는 번호는 지금 배치를 그대로 이어받는다. 없어진 젬·펫과 잠긴 칸은 그 칸만 비운다
 * @returns 비운 칸 수
 */
function selectPreset(profile, index) {
  const presets = presetsOf(profile);
  presets[presetIndexOf(profile)] = currentSetup(profile);
  const want = presets[index] ?? currentSetup(profile);
  const gems = new Set(profile.gems.map((g) => g.uid));
  const open = openSockets(profile);
  profile.skillBoard.sockets = want.sockets.map((uid, i) => (i < open && gems.has(uid) ? uid : null));
  profile.pets.activeSlots = cleanPets({ ...profile.pets, activeSlots: want.pets }, petSlotCount(profile)).activeSlots;
  const now = currentSetup(profile);
  const missing = ['sockets', 'pets'].reduce((n, key) => n + want[key].filter((v, i) => v !== null && now[key][i] === null).length, 0);
  presets[index] = now;
  profile.presets = presets;
  profile.presetIndex = index;
  return missing;
}

/** 쓰지 않는 프리셋에 적힌 젬 uid. 일괄 합성이 재료로 써 버리지 않게 지킨다 */
const presetGems = (profile) => presetsOf(profile).flatMap((p, i) => (p && i !== presetIndexOf(profile) ? p.sockets : []));

/**
 * 세이브 v5 → v6 (6H). 잃는 것이 없게 옮긴다
 * - 영구 특성(upgrades)은 윤회의 정수 트리로 단계 그대로 승계, 심연의 정수·젬 레벨·장비·펫·기록은 그대로
 * - 손으로 찍은 스탯과 남은 포인트는 1포인트마다 윤회의 정수 1개로 환급 (만렙 50을 넘던 레벨도 그 포인트로 환급된다)
 * - 이미 쓰던 6소켓·펫 칸·전직·환생이 다시 잠기지 않도록 최고 레벨을 legacyBestLevel 이상으로 인정
 */
export function migrateAbyssV5(saved) {
  if (!isRecord(saved)) return defaultAbyss();
  const points = int(saved.statPoints) + STAT_KEYS.reduce((sum, k) => sum + int(saved.stats?.[k]), 0);
  const level = int(saved.level, 1);
  const played = level > 1 || int(saved.classProgress?.blocks) + int(saved.classProgress?.kills) > 0;
  return cleanAbyss({
    ...saved,
    rebirthEssence: int(saved.rebirthEssence) + points * ABYSS_V6_REFUND.essencePerStatPoint,
    bestLevel: Math.max(level, played ? ABYSS_V6_REFUND.legacyBestLevel : 1),
    cycleBossKills: int(saved.bestAct),
  });
}

// ── 성장 ───────────────────────────────────────────────

/** 이 레벨에서 다음 레벨까지 필요한 경험치 */
export const expRequired = (level) => Math.floor(ABYSS_LEVEL.base * level ** ABYSS_LEVEL.power);

/**
 * 7E-1 환생 누적 패시브 { stat, exp } (0.6 = +60%). stat은 공격력·채굴력·최대 체력에 함께 붙는다
 */
export function rebirthPassive({ rebirthCount = 0 }) {
  const { early, latePer, max, expPer, expMax } = ABYSS_REBIRTH_PASSIVE;
  const first = Math.min(rebirthCount, early.count);
  const cut = (v) => Math.round(v * 1000) / 1000; // 0.06 × 3 같은 소수 오차를 없앤다
  return { stat: cut(Math.min(max, first * early.per + (rebirthCount - first) * latePer)), exp: cut(Math.min(expMax, rebirthCount * expPer)) };
}

/** 경험치 획득 보너스 배율 (윤회 트리 × 환생 패시브) */
export const expGainMul = (profile) => (1 + (profile.upgrades.expGainLevel || 0) * ABYSS_UPGRADES.expGainLevel.per) * (1 + rebirthPassive(profile).exp);

/**
 * 경험치를 더하고 넘치면 자동으로 레벨업한다 (profile을 바꾼다). 보너스는 이미 곱해서 넘긴다
 * @returns 오른 레벨 수
 */
export function addExp(profile, amount) {
  if (!(amount > 0)) return 0;
  profile.exp += Math.floor(amount);
  let gained = 0;
  while (profile.level < ABYSS_LEVEL.maxLevel && profile.exp >= expRequired(profile.level)) {
    profile.exp -= expRequired(profile.level);
    profile.level += 1;
    gained += 1;
  }
  if (profile.level >= ABYSS_LEVEL.maxLevel) profile.exp = 0;
  if (profile.level > profile.bestLevel) profile.bestLevel = profile.level;
  return gained;
}

/** 죽음의 경험치 손실: 현재 레벨 요구치의 30%. 0 아래로 내려가지 않고 레벨은 그대로 */
export function applyExpPenalty(profile) {
  const lost = Math.min(profile.exp, Math.floor(expRequired(profile.level) * ABYSS_DEATH.expLoss));
  profile.exp -= lost;
  return lost;
}

/** 이 깊이까지 간 판에서 쓰러지면 잃는 재료·정수 비율 */
export function deathLootLoss(maxDepth = 0) {
  return ABYSS_DEATH.lootLoss.reduce((rate, b) => (maxDepth >= b.from ? b.rate : rate), 0);
}

/**
 * 죽음의 전리품 손실: 쌓이는 재료와 정수는 깊이에 따른 비율(내림)을 잃고, 한 개씩 나오는 젬과 심연 장비(5B)는 지킨다
 * 장비는 얻는 순간 영구 기록의 가방에 들어가므로 equipment는 표시용 목록이다
 */
export function applyLootPenalty(loot, maxDepth) {
  const rate = deathLootLoss(maxDepth);
  const lose = (n) => n - Math.floor(n * rate);
  return {
    banked: { ...(loot.banked ?? {}) }, // 6I 원정 강화 재료: 얻는 순간 적립
    materials: Object.fromEntries(Object.entries(loot.materials).map(([id, n]) => [id, lose(n)]).filter(([, n]) => n > 0)),
    essence: lose(Math.max(0, loot.essence)),
    gems: [...loot.gems],
    equipment: [...(loot.equipment ?? [])],
    runes: [...(loot.runes ?? [])],
    gear: [...(loot.gear ?? [])],
  };
}

/** 포획 확률: min(0.95, 기본 확률 × (1 + 포획 스탯/100)) */
export function calculateCaptureChance(baseRate, captureStat) {
  const rate = Math.max(0, baseRate) * (1 + Math.max(0, captureStat) / 100);
  return Math.min(ABYSS_CAPTURE.cap, rate);
}

// ── 6H 마일스톤 · 회차 특성 · 사용 레벨 ─────────────────

const reached = (profile) => ABYSS_MILESTONES.filter((m) => m.level <= profile.bestLevel);
/** 열린 6소켓 수 (1번부터) */
export const openSockets = (profile) => Math.max(...reached(profile).map((m) => m.sockets ?? 0));
/** 최고 레벨이 from에서 to로 오르며 새로 열린 마일스톤 문장 */
export const milestonesBetween = (from, to) => ABYSS_MILESTONES.filter((m) => m.level > from && m.level <= to).map((m) => m.text);
export const milestoneOpen = (profile, key) => reached(profile).some((m) => m[key]);
/** 그 기능이 열리는 레벨 */
export const milestoneLevel = (key) => ABYSS_MILESTONES.find((m) => m[key])?.level ?? 1;
/** i번(0부터) 소켓이 열리는 레벨 */
export const socketOpenLevel = (i) => ABYSS_MILESTONES.find((m) => (m.sockets ?? 0) > i)?.level ?? 1;

/** 아직 고르지 않은 회차 특성 레벨 (낮은 것부터) */
export const pendingPerks = (profile) => ABYSS_PERK_LEVELS.filter((lv) => lv <= profile.level && !profile.perks[lv]);
/** 고른 회차 특성 [{ level, ...퍽 }] */
export const chosenPerks = (profile) => ABYSS_PERK_LEVELS.filter((lv) => profile.perks[lv])
  .map((lv) => ({ level: lv, ...ABYSS_PERKS[lv].find((p) => p.id === profile.perks[lv]) }));

/** 회차 특성 합계: Mul은 곱하고 나머지는 더한다 */
export function perkBonus(profile) {
  const out = {
    dashCooldownMul: 1, useExpMul: 1, dropMul: 1, critChance: 0, critDamage: 0, mineSplash: 0, shieldEveryMs: 0, shieldPct: 0,
    atkMul: 1, hpMul: 1, skillCooldownMul: 1, bossDamageMul: 1, damageTakenMul: 1, miningMul: 1, moveSpeedMul: 1, skillDamageMul: 1, revive: 0,
  };
  for (const { mods } of chosenPerks(profile)) {
    for (const [key, v] of Object.entries(mods)) out[key] = key.endsWith('Mul') ? out[key] * v : out[key] + v;
  }
  return out;
}

/** 젬 목록에 사용 경험치를 준다 (profile.gems를 바꾼다). @returns 레벨이 오른 젬 */
export function useGems(gems, amount) {
  return gems.filter((g) => addUseExp(g, amount, GEM_GROWTH.expBase) > 0);
}

/** 지금 보드에서 발동 중인 히든 룬워드를 발견 기록에 적는다 (profile을 바꾼다). @returns 처음 발견한 id 목록 */
export function noteRunewords(profile) {
  const links = resolveLinks(profile.skillBoard.sockets, profile.gems);
  const found = [];
  for (const link of [links.q, links.e]) {
    const rw = link && findRuneword(link.active.id, link.supports.map((g) => g.id));
    if (rw && !profile.runewords[rw.id]) {
      profile.runewords[rw.id] = true;
      found.push(rw.id);
    }
  }
  return found;
}

/** 합성할 수 있는 젬 묶음 [{ id, tier, count }]. 소켓에 낀 젬은 재료로 쓰지 않는다 */
export function mergeableGems(profile) {
  const on = new Set(profile.skillBoard.sockets);
  const counts = new Map();
  for (const g of profile.gems) {
    if (on.has(g.uid) || g.tier >= GROWTH.maxTier) continue;
    const key = `${g.id}:${g.tier}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].filter(([, n]) => n >= GROWTH.mergeCount).map(([key, count]) => ({ id: key.split(':')[0], tier: Number(key.split(':')[1]), count }));
}

/** 6P 일괄 합성 계획. 소켓과 다른 프리셋에 꽂힌 젬은 쓰지 않는다 */
export function gemMergePlan(profile) {
  const on = new Set([...profile.skillBoard.sockets, ...presetGems(profile)]);
  return planBulkMerge(profile.gems, { isLocked: (uid) => on.has(uid) });
}

/** 윤회 트리 한 항목의 배율 (1 + 단계 × per) */
const treeMul = (profile, key) => 1 + (profile.upgrades[key] || 0) * ABYSS_UPGRADES[key].per;

/**
 * 레벨 기초 체급(6H)·윤회 트리·회차 특성·장착 장비(5B)·동행 펫 유틸(5C)을 반영한 영웅 최종 수치. 심연 영웅 스탯은 여기서만 계산한다
 * @param buffs 탐사 중 소모품 효과 { visionAdd, miningMul } (없으면 생략)
 */
export function heroStats(profile, buffs = null) {
  const gear = equipmentBonus(profile.equipment);
  const pet = petUtilBonus(profile);
  const perk = perkBonus(profile);
  const p = gear.points;
  const lv = profile.level - 1;
  const G = ABYSS_LEVEL.growth;
  const cls = ABYSS_CLASSES[profile.currentClass] ?? ABYSS_CLASSES[START_CLASS];
  const S = ABYSS_STATS;
  // 6B 5속성: 장착 무기 속성(미장착이면 물리)과 기본 공격 속성(직업이 'weapon'이면 무기 속성)
  const weaponElement = abyssWeaponElement(profile.equipment);
  const basicElement = normalizeElement(cls.basic.element, weaponElement) ?? weaponElement;
  const { armor } = gear; // 7E-1 심연 방어구
  const reborn = 1 + rebirthPassive(profile).stat; // 7E-1
  const codex = { damage: 0, hp: 0, mining: 0, exp: 0, essence: 0, ...profile.codexBonus }; // 7E-2
  const allDamage = 1 + (profile.damageBonus ?? 0) + codex.damage; // 6Z-2 칭호와 도감은 더한다
  const base = {
    weaponElement,
    basicElement,
    atk: (S.atk.base + G.atk * lv + S.atk.per * p.atk) * treeMul(profile, 'mightLevel') * perk.atkMul * pet.atkMul * pet.damageMul * reborn * allDamage,
    mining: (S.mining.base + G.mining * lv + S.mining.per * p.mining) * treeMul(profile, 'miningLevel') * perk.miningMul * pet.miningMul * pet.damageMul * reborn * allDamage * (1 + codex.mining),
    moveSpeed: S.moveSpeed.base * (1 + S.moveSpeed.per * p.moveSpeed) * perk.moveSpeedMul * pet.moveSpeedMul,
    attackIntervalMs: Math.round((1000 * S.atkSpeed.base * cls.basic.intervalMul) / (1 + S.atkSpeed.per * p.atkSpeed) / attackSpeedMul(basicElement) / pet.attackSpeedMul),
    maxHp: Math.round((S.hp.base + G.hp * lv + S.hp.per * p.hp) * treeMul(profile, 'vitalityLevel') * perk.hpMul * pet.hpMul * reborn * (1 + (armor.hpPctAdd ?? 0) + codex.hp)),
    captureStat: S.captureRate.base + S.captureRate.per * p.captureRate,
    vision: ABYSS_VISION.base + ABYSS_VISION.perLevel * (profile.upgrades.visionLevel || 0) + gear.visionAdd + pet.visionAdd,
    expGainMul: expGainMul(profile) * gear.expGainMul * (1 + codex.exp),
    // 5B 장비 접사
    skillDamageMul: gear.skillDamageMul * perk.skillDamageMul * pet.skillDamageMul,
    bossDamageMul: gear.bossDamageMul * perk.bossDamageMul * pet.bossDamageMul,
    burnBlastMul: pet.burnBlastMul, // 7F 화상·폭발 피해
    essenceGainMul: gear.essenceGainMul * pet.essenceMul * (1 + codex.essence),
    damageReduction: Math.min(ARMOR_RULES.maxReduction, gear.damageReduction + (1 - (armor.damageTakenMul ?? 1))), // 접사 + 방어구, 합산 40%까지
    harmMul: harmMulOf(armor), // 6L 방어구 저항 (화염·빙결·폭발)
    gearPoints: gear.points,
    // 5C 동행 펫 유틸
    damageTakenMul: pet.damageTakenMul * perk.damageTakenMul,
    skillCooldownMul: pet.skillCooldownMul * perk.skillCooldownMul * (gear.unique.skillCooldownMul ?? 1),
    // 6Z-1 신화 고유 효과
    skillEcho: gear.unique.skillEcho ?? null,
    hitInvulnMs: HERO_RULES.hitInvulnMs + (gear.unique.hitInvulnAddMs ?? 0),
    lootMul: pet.lootMul * perk.dropMul,
    gemDropMul: pet.gemDropMul * perk.dropMul,
    rareDropMul: pet.rareDropMul,
    pulse: pet.pulse,
    regen: pet.regen, // 7G 형광 해파리
    // 6H 회차 특성
    dashCooldownMul: perk.dashCooldownMul,
    useExpMul: perk.useExpMul * (1 + codex.exp),
    veinDropMul: perk.dropMul,
    critChance: perk.critChance + pet.critAdd,
    critMul: ABYSS_CRIT.damage + perk.critDamage,
    mineSplash: perk.mineSplash,
    ward: perk.shieldEveryMs ? { everyMs: perk.shieldEveryMs, pct: perk.shieldPct } : null,
    revive: perk.revive,
  };
  if (buffs) {
    base.vision += buffs.visionAdd || 0;
    base.mining *= buffs.miningMul || 1;
    // 6M 치유의 샘 축복
    base.moveSpeed *= buffs.moveSpeedMul || 1;
    base.dropMul = buffs.dropMul || 1;
    for (const key of ['lootMul', 'gemDropMul', 'veinDropMul']) base[key] *= base.dropMul;
    // 7G 비밀 축복: 모든 피해와 포획 확률
    base.atk *= buffs.damageMul || 1;
    base.captureMul = buffs.captureMul || 1;
  }
  return base;
}

/** 상자·상인 등장 배율 (윤회 트리) */
export const chestNpcRateMul = (profile) => 1 + (profile.upgrades.chestNpcRateLevel || 0) * ABYSS_UPGRADES.chestNpcRateLevel.per;
/** 차원 포탈 등장 배율 (윤회 트리) */
export const portalRateMul = (profile) => 1 + (profile.upgrades.portalRateLevel || 0) * ABYSS_UPGRADES.portalRateLevel.per;

// ── Act·깊이 ───────────────────────────────────────────

/** 깊이(m)가 속한 Act 번호 (1부터, 150m 너머는 4, 5, …) */
export const actOfDepth = (depth) => Math.floor(Math.max(0, depth) / ABYSS_MAP.bossEvery) + 1;

/** Act 번호의 이름과 보스. 마지막 Act 너머는 마지막 Act의 보스·재료를 이어 쓴다 */
export function actInfo(act) {
  const last = ABYSS_ACTS[ABYSS_ACTS.length - 1];
  const base = ABYSS_ACTS[act - 1] ?? last;
  return {
    ...base, act,
    boss: act > ABYSS_ACTS.length ? ABYSS_ACTS[(act - 1) % ABYSS_ACTS.length].boss : base.boss, // Act 4부터는 세 보스가 돌아가며 나온다
    name: ABYSS_ACTS[act - 1] ? base.name : `${ABYSS_ENDLESS_NAME} ${act - ABYSS_ACTS.length}`,
    from: (act - 1) * ABYSS_MAP.bossEvery, to: act * ABYSS_MAP.bossEvery,
    biome: Math.min(act, ABYSS_ACTS.length),
  };
}

/** Act 시작 깊이 (출격 체크포인트) */
/** 6Y 0m 캠프 차원문에서 갈 수 있는 깊이 (보스를 잡아 열린 체크포인트, 얕은 곳부터) */
export const warpDepths = (profile) => Array.from({ length: Math.max(0, int(profile.checkpointAct, 1) - 1) }, (_, i) => actStartDepth(i + 2));
/** 차원문 창에서 먼저 강조할 깊이: 마지막에 쓴 곳, 없으면 가장 깊이 열린 곳. 열린 곳이 없으면 null */
export const preferredWarp = (profile) => {
  const open = warpDepths(profile);
  return open.includes(profile.lastWarpDepth) ? profile.lastWarpDepth : open.at(-1) ?? null;
};

export const actStartDepth = (act) => (act - 1) * ABYSS_MAP.bossEvery;

// ── 거점 명령 ──────────────────────────────────────────

export const AbyssHubCommandType = {
  CHOOSE_PERK: 'CHOOSE_PERK', BUY_UPGRADE: 'BUY_UPGRADE', MERGE_GEM: 'MERGE_GEM', BULK_MERGE_GEMS: 'BULK_MERGE_GEMS', REROLL_ABYSS_ITEM: 'REROLL_ABYSS_ITEM', SOCKET: 'SOCKET', UNSOCKET: 'UNSOCKET', UNSOCKET_ALL: 'UNSOCKET_ALL',
  CHANGE_CLASS: 'CHANGE_CLASS', REBIRTH: 'REBIRTH',
  EQUIP_ABYSS_ITEM: 'EQUIP_ABYSS_ITEM', UNEQUIP_ABYSS_ITEM: 'UNEQUIP_ABYSS_ITEM', DISMANTLE_ABYSS_ITEM: 'DISMANTLE_ABYSS_ITEM',
  BULK_DISMANTLE_ABYSS: 'BULK_DISMANTLE_ABYSS', // 6S
  AUTO_EQUIP_ABYSS: 'AUTO_EQUIP_ABYSS', // 7E-3
  // 5C
  TOGGLE_LOCK_ABYSS_ITEM: 'TOGGLE_LOCK_ABYSS_ITEM', EQUIP_ABYSS_PET: 'EQUIP_ABYSS_PET', UNEQUIP_ABYSS_PET: 'UNEQUIP_ABYSS_PET',
  // 5B 핫픽스
  SWAP_ABYSS_SOCKETS: 'SWAP_ABYSS_SOCKETS',
  // 7E-1
  TOGGLE_AUTO_CAST: 'TOGGLE_AUTO_CAST', SELECT_PRESET: 'SELECT_PRESET',
};
/** 6H 회차 특성: 레벨(10·20·30·40·50)의 셋 중 하나. 한 회차에 바꿀 수 없다 */
export const choosePerk = (level, perkId) => ({ type: AbyssHubCommandType.CHOOSE_PERK, level, perkId });
export const buyUpgrade = (key) => ({ type: AbyssHubCommandType.BUY_UPGRADE, key });
/** 6H 같은 젬·같은 등급 3개 → 다음 등급 1개 */
export const mergeGem = (gemId, tier) => ({ type: AbyssHubCommandType.MERGE_GEM, gemId, tier });
/** 6P 소켓에 꽂지 않은 젬을 낮은 등급부터 되는 만큼 모두 3합성 */
export const bulkMergeGems = () => ({ type: AbyssHubCommandType.BULK_MERGE_GEMS });
/** 6H 특수 재굴림: 심연의 정수로 장비 접사를 다시 굴린다 (seed: 화면이 넘기는 난수 시드) */
export const rerollAbyssItem = (uid, seed) => ({ type: AbyssHubCommandType.REROLL_ABYSS_ITEM, uid, seed });
export const socketGem = (index, uid) => ({ type: AbyssHubCommandType.SOCKET, index, uid });
export const unsocketGem = (index) => ({ type: AbyssHubCommandType.UNSOCKET, index });
/** 모두 빼기: 여섯 소켓의 젬을 보관함으로 (보관함은 칸 제한이 없다) */
export const unsocketAllGems = () => ({ type: AbyssHubCommandType.UNSOCKET_ALL });
/** 5B 핫픽스: 소켓 a와 b의 젬 자리를 맞바꾼다 (빈 소켓이면 옮기기) */
export const swapAbyssSockets = (a, b) => ({ type: AbyssHubCommandType.SWAP_ABYSS_SOCKETS, a, b });
export const changeClass = (classId) => ({ type: AbyssHubCommandType.CHANGE_CLASS, classId });
/** keepClass: true면 [전직 유지], false면 [전직 초기화] */
export const rebirth = (keepClass) => ({ type: AbyssHubCommandType.REBIRTH, keepClass });
/** 심연 장비: 가방의 uid를 그 칸에 장착 (있던 장비는 가방으로) */
export const equipAbyssItem = (uid) => ({ type: AbyssHubCommandType.EQUIP_ABYSS_ITEM, uid });
/** 7E-3 자동 장착: 고른 가방 장비들(core/gearSort.js autoEquipPlan)을 저마다의 칸에 한 번에 낀다 */
export const autoEquipAbyss = (uids) => ({ type: AbyssHubCommandType.AUTO_EQUIP_ABYSS, uids });
export const unequipAbyssItem = (slot) => ({ type: AbyssHubCommandType.UNEQUIP_ABYSS_ITEM, slot });
/** 장착하지 않은 장비를 정수로 분해 */
export const dismantleAbyssItem = (uid) => ({ type: AbyssHubCommandType.DISMANTLE_ABYSS_ITEM, uid });
/** 6S 고른 장비 여러 개를 한 번에 정수로 분해 (core/gearScore.js weakAbyssGear). 장착·잠금은 남는다 */
export const dismantleAbyssItems = (uids) => ({ type: AbyssHubCommandType.BULK_DISMANTLE_ABYSS, uids });
/** 5C [잠금/해제]: 잠긴 장비는 손으로도, 가방 초과 자동 분해로도 분해되지 않는다 */
export const toggleLockAbyssItem = (uid) => ({ type: AbyssHubCommandType.TOGGLE_LOCK_ABYSS_ITEM, uid });
/** 5C 동행 펫: 포획한 몬스터를 slotIndex(0~2) 칸에 데려간다. 같은 종은 두 칸에 둘 수 없다 */
export const equipAbyssPet = (slotIndex, monsterId) => ({ type: AbyssHubCommandType.EQUIP_ABYSS_PET, slotIndex, monsterId });
export const unequipAbyssPet = (slotIndex) => ({ type: AbyssHubCommandType.UNEQUIP_ABYSS_PET, slotIndex });
/** 7E-1 스킬 칸(q·e)의 자동 영창 켬/끔 */
export const toggleAutoCast = (slot) => ({ type: AbyssHubCommandType.TOGGLE_AUTO_CAST, slot });
/** 7E-1 6소켓·동행 펫 프리셋 index번(0~2)으로 바꾼다. 지금 배치는 쓰던 번호에 저장된다 */
export const selectAbyssPreset = (index) => ({ type: AbyssHubCommandType.SELECT_PRESET, index });

/**
 * 거점 명령을 적용한다. profile은 바꾸지 않고 새 기록을 돌려준다
 * @returns {{ ok: true, profile, gained? } | { ok: false, reason: string }}
 */
export function applyAbyssHubCommand(profile, command) {
  const next = structuredClone(profile);
  const fail = (reason) => ({ ok: false, reason });
  switch (command.type) {
    case AbyssHubCommandType.CHOOSE_PERK: {
      const lv = command.level;
      const perk = ABYSS_PERKS[lv]?.find((p) => p.id === command.perkId);
      if (!perk) return fail('없는 특성입니다');
      if (next.level < lv) return fail(`Lv.${lv}에 고를 수 있습니다`);
      if (next.perks[lv]) return fail('이번 회차에 이미 골랐습니다');
      next.perks[lv] = perk.id;
      return { ok: true, profile: next, perk };
    }
    case AbyssHubCommandType.BUY_UPGRADE: {
      const def = ABYSS_UPGRADES[command.key];
      if (!def) return fail('없는 특성입니다');
      if (def.locked) return fail(`${def.name}: ${def.desc}`);
      const lv = next.upgrades[command.key];
      if (lv >= def.max) return fail('최대 단계입니다');
      const cost = upgradeCost(command.key, lv);
      if (next.rebirthEssence < cost) return fail('윤회의 정수가 부족합니다 (환생으로 얻습니다)');
      next.rebirthEssence -= cost;
      next.upgrades[command.key] = lv + 1;
      return { ok: true, profile: next };
    }
    case AbyssHubCommandType.MERGE_GEM: {
      const on = new Set(next.skillBoard.sockets);
      const parts = pickMergeSet(next.gems, command.gemId, command.tier, (uid) => on.has(uid));
      const r = mergeResult(parts);
      if (!r.ok) return fail(r.reason);
      next.gems = next.gems.filter((g) => !parts.includes(g));
      const uid = addGem(next, r.id, r.tier, r.level, r.exp);
      return { ok: true, profile: next, gem: next.gems.find((g) => g.uid === uid) };
    }
    case AbyssHubCommandType.BULK_MERGE_GEMS: {
      const { merges, used, made } = gemMergePlan(next);
      if (!merges) return fail(`같은 젬·같은 등급 ${GROWTH.mergeCount}개가 없습니다`);
      const gone = new Set(used);
      next.gems = next.gems.filter((g) => !gone.has(g.uid));
      for (const g of made) addGem(next, g.id, g.tier, g.level, g.exp);
      return { ok: true, profile: next, merged: { merges, used: used.length, made: groupMade(made) } };
    }
    case AbyssHubCommandType.REROLL_ABYSS_ITEM: {
      const item = next.equipment.inventory.find((it) => it.uid === command.uid);
      if (!item) return fail('없는 장비입니다');
      if (!Object.keys(item.affixes).length) return fail('특수 접사가 없는 장비입니다');
      const cost = rerollCost(item);
      if (next.essence < cost) return fail('심연의 정수가 부족합니다');
      next.essence -= cost;
      item.affixes = rerollAffixes(createRng(command.seed >>> 0), item);
      return { ok: true, profile: next, item };
    }
    case AbyssHubCommandType.SOCKET: {
      const gem = next.gems.find((g) => g.uid === command.uid);
      if (!gem) return fail('없는 젬입니다');
      if (command.index >= openSockets(next)) return fail(`Lv.${socketOpenLevel(command.index)}에 열리는 소켓입니다`);
      const sockets = next.skillBoard.sockets.map((uid) => (uid === command.uid ? null : uid));
      const check = canSocketGem(sockets, next.gems, command.index, gem);
      if (!check.ok) return fail(check.reason);
      sockets[command.index] = gem.uid;
      next.skillBoard.sockets = sockets;
      return { ok: true, profile: next, discovered: noteRunewords(next) };
    }
    case AbyssHubCommandType.UNSOCKET: {
      if (!Number.isInteger(command.index) || command.index < 0 || command.index >= SKILL_BOARD.sockets) return fail('없는 소켓입니다');
      next.skillBoard.sockets[command.index] = null;
      return { ok: true, profile: next };
    }
    case AbyssHubCommandType.UNSOCKET_ALL: {
      if (!next.skillBoard.sockets.some((uid) => uid !== null)) return fail('끼운 젬이 없습니다');
      next.skillBoard.sockets = next.skillBoard.sockets.map(() => null);
      return { ok: true, profile: next };
    }
    case AbyssHubCommandType.SWAP_ABYSS_SOCKETS: {
      const lock = [command.a, command.b].find((i) => i >= openSockets(next));
      if (lock !== undefined) return fail(`Lv.${socketOpenLevel(lock)}에 열리는 소켓입니다`);
      const r = swapSockets(next.skillBoard.sockets, next.gems, command.a, command.b);
      if (!r.ok) return r;
      next.skillBoard.sockets = r.sockets;
      return { ok: true, profile: next, discovered: noteRunewords(next) };
    }
    case AbyssHubCommandType.CHANGE_CLASS: {
      const check = canChangeClass(next, command.classId);
      if (!check.ok) return check;
      next.currentClass = command.classId;
      if (!next.unlockedClasses.includes(command.classId)) next.unlockedClasses.push(command.classId);
      return { ok: true, profile: next };
    }
    case AbyssHubCommandType.REBIRTH: {
      const check = rebirthCheck(next);
      if (!check.ok) return check;
      const gained = rebirthGain(next).total;
      next.rebirthEssence += gained;
      next.rebirthCount += 1;
      next.classProgress.rebirths += 1;
      next.bestDepth = 0;
      next.bestAct = 0;
      next.checkpointAct = 1;
      delete next.lastWarpDepth;
      // 6H: 레벨과 회차 특성은 처음부터. 장비·젬·펫·윤회 트리·마일스톤 해금은 남는다
      next.level = 1;
      next.exp = 0;
      next.perks = {};
      next.cycleBossKills = 0;
      if (!command.keepClass) next.currentClass = START_CLASS; // 전직 초기화: 다시 1차 전직을 고를 수 있다
      return { ok: true, profile: next, gained };
    }
    case AbyssHubCommandType.EQUIP_ABYSS_ITEM: {
      const item = next.equipment.inventory.find((it) => it.uid === command.uid);
      if (!item) return fail('없는 장비입니다');
      if (next.equipment[item.slot] === item.uid) return fail('이미 장착 중입니다');
      next.equipment[item.slot] = item.uid;
      return { ok: true, profile: next };
    }
    case AbyssHubCommandType.AUTO_EQUIP_ABYSS: {
      const items = command.uids.map((uid) => next.equipment.inventory.find((it) => it.uid === uid));
      if (items.some((it) => !it)) return fail('없는 장비입니다');
      const slots = items.filter((it) => next.equipment[it.slot] !== it.uid).map((it) => it.slot);
      if (!slots.length) return { ok: false, reason: '이미 가장 좋은 장비를 착용 중입니다', code: 'best' };
      for (const it of items) next.equipment[it.slot] = it.uid;
      return { ok: true, profile: next, slots };
    }
    case AbyssHubCommandType.UNEQUIP_ABYSS_ITEM: {
      if (!ABYSS_EQUIP_SLOTS[command.slot]) return fail('없는 장비 칸입니다');
      if (next.equipment[command.slot] == null) return fail('비어 있는 칸입니다');
      next.equipment[command.slot] = null;
      return { ok: true, profile: next };
    }
    case AbyssHubCommandType.DISMANTLE_ABYSS_ITEM: {
      const i = next.equipment.inventory.findIndex((it) => it.uid === command.uid);
      if (i < 0) return fail('없는 장비입니다');
      const item = next.equipment.inventory[i];
      if (next.equipment[item.slot] === item.uid) return fail('장착 중인 장비는 분해할 수 없습니다');
      if (item.locked) return fail('잠긴 장비는 분해할 수 없습니다 ([잠금] 해제 뒤 분해)');
      const gained = dismantleValue(item);
      next.equipment.inventory.splice(i, 1);
      next.essence += gained;
      return { ok: true, profile: next, gained };
    }
    case AbyssHubCommandType.BULK_DISMANTLE_ABYSS: {
      const eq = next.equipment;
      const targets = eq.inventory.filter((it) => command.uids.includes(it.uid) && eq[it.slot] !== it.uid && !it.locked);
      if (!targets.length) return fail('분해할 장비가 없습니다');
      const gained = targets.reduce((sum, it) => sum + dismantleValue(it), 0);
      eq.inventory = eq.inventory.filter((it) => !targets.includes(it));
      next.essence += gained;
      return { ok: true, profile: next, gained, count: targets.length };
    }
    case AbyssHubCommandType.TOGGLE_LOCK_ABYSS_ITEM: {
      const item = next.equipment.inventory.find((it) => it.uid === command.uid);
      if (!item) return fail('없는 장비입니다');
      item.locked = !item.locked;
      return { ok: true, profile: next, locked: item.locked };
    }
    case AbyssHubCommandType.EQUIP_ABYSS_PET: {
      const check = canEquipPet(next, command.slotIndex, command.monsterId);
      if (!check.ok) return check;
      next.pets.activeSlots[command.slotIndex] = command.monsterId;
      return { ok: true, profile: next };
    }
    case AbyssHubCommandType.UNEQUIP_ABYSS_PET: {
      const i = command.slotIndex;
      if (!Number.isInteger(i) || i < 0 || i >= ABYSS_PET_RULES.maxSlots) return fail('없는 펫 칸입니다');
      if (next.pets.activeSlots[i] == null) return fail('비어 있는 칸입니다');
      next.pets.activeSlots[i] = null;
      return { ok: true, profile: next };
    }
    case AbyssHubCommandType.TOGGLE_AUTO_CAST: {
      if (!AUTO_SLOTS.includes(command.slot)) return fail('없는 스킬 칸입니다');
      const on = !autoCastOn(next, command.slot);
      next.autoCast = { ...next.autoCast, [command.slot]: on };
      return { ok: true, profile: next, on };
    }
    case AbyssHubCommandType.SELECT_PRESET: {
      if (!Number.isInteger(command.index) || command.index < 0 || command.index >= ABYSS_PRESET_SLOTS) return fail('없는 프리셋입니다');
      const missing = selectPreset(next, command.index);
      return { ok: true, profile: next, missing, discovered: noteRunewords(next) };
    }
    default:
      return fail('알 수 없는 명령');
  }
}

export const upgradeCost = (key, level) => ABYSS_UPGRADES[key].costBase * (level + 1);
/** 접사 재굴림 비용 (심연의 정수) */
export const rerollCost = (item) => Math.ceil(dismantleValue(item) * ABYSS_REROLL.costMul);

/** 환생할 수 있는지: Act 1 보스를 잡은 적이 있고 이번 회차 레벨이 마일스톤 이상 */
export function rebirthCheck(profile) {
  if (!((profile.classProgress.bossKills || 0) > 0)) return { ok: false, reason: '첫 Act 1 보스를 잡으면 환생할 수 있습니다' };
  const need = milestoneLevel('rebirth');
  if (profile.level < need) return { ok: false, reason: `이번 회차에 Lv.${need}까지 올리면 환생할 수 있습니다` };
  return { ok: true };
}
export const canRebirth = (profile) => rebirthCheck(profile).ok;

/**
 * 환생으로 받을 윤회의 정수 내역: 레벨·최고 깊이·처치 보스에 비례, 만렙이면 +25%
 * @returns {{ level, depth, boss, treeMul, capped, total }}
 */
export function rebirthGain(profile) {
  const R = ABYSS_REBIRTH;
  const level = profile.level * R.perLevel;
  const depth = profile.bestDepth * R.perMeter;
  const boss = Math.min(R.maxBosses, profile.cycleBossKills) * R.perBoss;
  const mul = treeMul(profile, 'essenceGainLevel');
  const capped = profile.level >= REBIRTH_LEVEL_CAP;
  return { level, depth, boss, treeMul: mul, capped, total: Math.floor((level + depth + boss) * mul * (capped ? 1 + R.capBonus : 1)) };
}

/** 전직 조건을 채웠는지 (평생 기록 classProgress 기준). 진행도 목록도 함께 */
export function classRequirementStatus(profile, classId) {
  const cls = ABYSS_CLASSES[classId];
  const rows = Object.entries(cls.requires).map(([key, need]) => {
    const have = profile.classProgress[key] || 0;
    return { key, need, have: Math.min(have, need), done: have >= need };
  });
  return { met: rows.every((r) => r.done), rows };
}

/**
 * 6V 평생 기록 말고 전직을 막는 조건: 전직 레벨과 지금 직업의 단계. 전직소 조건 목록에 함께 보여 준다
 * @returns [{ key: 'level' | 'path', need?, have?, done }]
 */
export function classGateStatus(profile, classId) {
  const need = milestoneLevel('classChange');
  return [
    { key: 'level', need, have: Math.min(profile.level, need), done: milestoneOpen(profile, 'classChange') },
    { key: 'path', done: ABYSS_CLASSES[classId].tier > ABYSS_CLASSES[profile.currentClass].tier },
  ];
}

/**
 * 전직 규칙
 * - 초보는 조건을 채운 1차·숨은 직업으로 바꿀 수 있다
 * - 1차 직업끼리는 바꿀 수 없다 (환생의 [전직 초기화]로 다시 고른다)
 * - 1차 직업에서 숨은 직업으로는 조건을 채우면 바꿀 수 있다
 */
export function canChangeClass(profile, classId) {
  const target = ABYSS_CLASSES[classId];
  if (!target) return { ok: false, reason: '없는 직업입니다' };
  if (classId === profile.currentClass) return { ok: false, reason: '이미 그 직업입니다' };
  const current = ABYSS_CLASSES[profile.currentClass];
  if (target.tier <= current.tier) return { ok: false, reason: '환생의 [전직 초기화]로 다시 고를 수 있습니다' };
  if (!milestoneOpen(profile, 'classChange')) return { ok: false, reason: `Lv.${milestoneLevel('classChange')}에 전직할 수 있습니다` };
  if (!classRequirementStatus(profile, classId).met) return { ok: false, reason: '전직 조건이 부족합니다' };
  return { ok: true };
}

// ── 탐사 결과 정산 ─────────────────────────────────────

/**
 * 한 판의 전리품을 영구 기록과 원정 재료에 더한다. 죽었으면 손실을 먼저 적용한다
 * @param run AbyssState.summary(): { outcome, loot, maxDepth }
 * @param materials 원정 재료 기록 ({ id: n })
 * @returns {{ profile, materials, kept, expLost }}
 */
export function settleRun(profile, materials, run) {
  const next = structuredClone(profile);
  const dead = run.outcome === 'dead';
  const kept = dead ? applyLootPenalty(run.loot, run.maxDepth) : run.loot;
  const expLost = dead ? applyExpPenalty(next) : 0;
  next.essence += Math.max(0, kept.essence);
  for (const g of kept.gems) addGem(next, g.id, g.tier);
  const mats = { ...materials };
  for (const [id, n] of [...Object.entries(kept.materials), ...Object.entries(kept.banked ?? {})]) mats[id] = (mats[id] || 0) + n;
  return { profile: next, materials: mats, kept, expLost };
}

/** 젬 하나를 가방에 넣고 uid를 돌려준다 */
export function addGem(profile, id, tier = 1, level = 1, exp = 0) {
  const uid = profile.nextGemId++;
  profile.gems.push({ uid, id, tier, level, exp });
  return uid;
}

/** 탐사 중 깊이·Act 기록 갱신 (profile을 바꾼다) */
export function recordDepth(profile, depth) {
  const d = Math.floor(depth);
  if (d > profile.bestDepth) profile.bestDepth = d;
  if (d > profile.classProgress.maxDepth) profile.classProgress.maxDepth = d;
}

/** Act 보스 처치 기록. 다음 Act 체크포인트가 열린다 */
export function recordActCleared(profile, act) {
  profile.classProgress.bossKills += 1;
  profile.cycleBossKills += 1;
  if (act > profile.bestAct) profile.bestAct = act;
  if (act > profile.classProgress.actsCleared) profile.classProgress.actsCleared = act;
  profile.checkpointAct = Math.max(profile.checkpointAct, act + 1);
}

/** 조건을 채운 직업 목록 갱신 (전직소에서 고를 수 있게) */
export function refreshUnlockedClasses(profile) {
  const newly = [];
  for (const id of Object.keys(ABYSS_CLASSES)) {
    if (profile.unlockedClasses.includes(id)) continue;
    if (classRequirementStatus(profile, id).met) {
      profile.unlockedClasses.push(id);
      newly.push(id);
    }
  }
  return newly;
}
