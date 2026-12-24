// 심연 탐사 영구 기록(세이브의 'abyss' 항목)과 거점 계산. 순수 함수만 둔다
import {
  ABYSS_LEVEL, ABYSS_STATS, ABYSS_STAT_IDS, ABYSS_CAPTURE, ABYSS_UPGRADES, ABYSS_GEM_LEVEL,
  ABYSS_REBIRTH, ABYSS_DEATH, ABYSS_VISION, ABYSS_MAP,
} from '../../data/abyssBalance.js';
import { ABYSS_CLASSES, START_CLASS } from '../../data/abyssClasses.js';
import { ABYSS_GEMS, START_GEMS, SKILL_BOARD } from '../../data/abyssSkills.js';
import { ABYSS_ACTS, ABYSS_ENDLESS_NAME } from '../../data/abyssStages.js';
import { canSocketGem, swapSockets } from './abyssSkillEngine.js';
import { cleanAbyssEquipment, equipmentBonus, dismantleValue } from './abyssEquipment.js';
import { ABYSS_EQUIP_SLOTS } from '../../data/abyssEquipment.js';
import { ABYSS_PET_RULES, ABYSS_SUMMON_CHARGES } from '../../data/abyssPets.js';
import { abyssWeaponElement, normalizeElement, attackSpeedMul } from '../elementEffects.js';
import { cleanPets, canEquipPet, petSlotCount, petUtilBonus } from './abyssPets.js';

const STAT_KEYS = ABYSS_STAT_IDS;
const UPGRADE_KEYS = Object.keys(ABYSS_UPGRADES);
const PROGRESS_KEYS = ['kills', 'blocks', 'skillCasts', 'maxDepth', 'rebirths', 'actsCleared', 'bossKills'];

const zeroStats = () => Object.fromEntries(STAT_KEYS.map((k) => [k, 0]));

/** 세이브 v5에서 처음 만드는 심연 기록 */
export function defaultAbyss() {
  const gems = START_GEMS.map((id, i) => ({ uid: i + 1, id, level: 1 }));
  const sockets = Array(SKILL_BOARD.sockets).fill(null);
  gems.forEach((g, i) => { sockets[i] = g.uid; });
  return {
    level: 1, exp: 0, statPoints: 0, stats: zeroStats(),
    essence: 0, rebirthCount: 0, bestDepth: 0, bestAct: 0, checkpointAct: 1,
    upgrades: Object.fromEntries(UPGRADE_KEYS.map((k) => [k, 0])),
    currentClass: START_CLASS, unlockedClasses: [START_CLASS],
    classProgress: Object.fromEntries(PROGRESS_KEYS.map((k) => [k, 0])),
    skillBoard: { sockets },
    gems, nextGemId: gems.length + 1,
    // 5B: 장비 3칸. 칸에는 inventory 장비의 uid가 들어간다
    equipment: { weapon: null, charm: null, enchant: null, inventory: [] },
    nextEquipId: 1,
    // 5C 펫: captured { 몬스터 id: { count, level } }, activeSlots 동행 3칸 (열린 칸 수는 정수 특성 petSlots)
    pets: { captured: {}, activeSlots: [null, null, null] },
    // 5C 원정 [심연 영웅 소환]권 (상한 99, 죽어도 잃지 않는다)
    expeditionSummonCharges: 0,
  };
}

const int = (v, min = 0, max = Number.MAX_SAFE_INTEGER) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : min);
const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 저장된 심연 기록을 읽을 수 있는 값만 남겨 고친다. 없거나 깨졌으면 기본값 */
export function cleanAbyss(saved) {
  const base = defaultAbyss();
  if (!isRecord(saved)) return base;
  const out = { ...base, ...saved };
  out.level = int(saved.level, 1, ABYSS_LEVEL.maxLevel);
  out.exp = int(saved.exp);
  out.statPoints = int(saved.statPoints);
  out.stats = Object.fromEntries(STAT_KEYS.map((k) => [k, int(saved.stats?.[k])]));
  for (const k of ['essence', 'rebirthCount', 'bestDepth', 'bestAct']) out[k] = int(saved[k]);
  out.checkpointAct = int(saved.checkpointAct, 1);
  out.upgrades = Object.fromEntries(UPGRADE_KEYS.map((k) => [k, int(saved.upgrades?.[k], 0, ABYSS_UPGRADES[k].max)]));
  out.currentClass = ABYSS_CLASSES[saved.currentClass] ? saved.currentClass : START_CLASS;
  const unlocked = Array.isArray(saved.unlockedClasses) ? saved.unlockedClasses.filter((id) => ABYSS_CLASSES[id]) : [];
  out.unlockedClasses = [...new Set([START_CLASS, ...unlocked, out.currentClass])];
  out.classProgress = Object.fromEntries(PROGRESS_KEYS.map((k) => [k, int(saved.classProgress?.[k])]));
  const gems = (Array.isArray(saved.gems) ? saved.gems : [])
    .filter((g) => isRecord(g) && ABYSS_GEMS[g.id] && Number.isInteger(g.uid))
    .map((g) => ({ uid: g.uid, id: g.id, level: int(g.level, 1, ABYSS_GEM_LEVEL.max) }));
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
  out.equipment = cleanAbyssEquipment(saved.equipment);
  // 5A 세이브에는 nextEquipId가 없다: 가방의 가장 큰 uid 다음으로 맞춘다
  out.nextEquipId = Math.max(int(saved.nextEquipId, 1), ...out.equipment.inventory.map((it) => it.uid + 1), 1);
  // 5C: 모르는 종·같은 종 두 칸·잠긴 칸을 정리하고 레벨은 포획 수로 다시 계산한다
  out.pets = cleanPets(saved.pets, petSlotCount(out));
  out.expeditionSummonCharges = int(saved.expeditionSummonCharges, 0, ABYSS_SUMMON_CHARGES.max);
  return out;
}

// ── 성장 ───────────────────────────────────────────────

/** 이 레벨에서 다음 레벨까지 필요한 경험치 */
export const expRequired = (level) => Math.floor(ABYSS_LEVEL.base * level ** ABYSS_LEVEL.power);

/** 경험치 획득 보너스 배율 (정수 특성) */
export const expGainMul = (profile) => 1 + (profile.upgrades.expGainLevel || 0) * ABYSS_UPGRADES.expGainLevel.per;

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
    profile.statPoints += ABYSS_LEVEL.pointsPerLevel;
    gained += 1;
  }
  return gained;
}

/** 죽음의 경험치 손실: 현재 레벨 요구치의 15%. 0 아래로 내려가지 않고 레벨은 그대로 */
export function applyExpPenalty(profile) {
  const lost = Math.min(profile.exp, Math.floor(expRequired(profile.level) * ABYSS_DEATH.expLoss));
  profile.exp -= lost;
  return lost;
}

/**
 * 죽음의 전리품 손실: 쌓이는 재료와 정수는 10%(내림)를 잃고, 한 개씩 나오는 젬과 심연 장비(5B)는 지킨다
 * 장비는 얻는 순간 영구 기록의 가방에 들어가므로 equipment는 표시용 목록이다
 */
export function applyLootPenalty(loot) {
  const lose = (n) => n - Math.floor(n * ABYSS_DEATH.lootLoss);
  return {
    materials: Object.fromEntries(Object.entries(loot.materials).map(([id, n]) => [id, lose(n)]).filter(([, n]) => n > 0)),
    essence: lose(Math.max(0, loot.essence)),
    gems: [...loot.gems],
    equipment: [...(loot.equipment ?? [])],
  };
}

/** 포획 확률: min(0.95, 기본 확률 × (1 + 포획 스탯/100)) */
export function calculateCaptureChance(baseRate, captureStat) {
  const rate = Math.max(0, baseRate) * (1 + Math.max(0, captureStat) / 100);
  return Math.min(ABYSS_CAPTURE.cap, rate);
}

/**
 * 스탯 포인트·장착 장비(5B)·동행 펫 유틸(5C)을 반영한 영웅 최종 수치. 심연 영웅 스탯은 여기서만 계산한다
 * @param buffs 탐사 중 소모품 효과 { visionAdd, miningMul } (없으면 생략)
 */
export function heroStats(profile, buffs = null) {
  const gear = equipmentBonus(profile.equipment);
  const pet = petUtilBonus(profile);
  const p = Object.fromEntries(STAT_KEYS.map((k) => [k, (profile.stats[k] || 0) + gear.points[k]]));
  const cls = ABYSS_CLASSES[profile.currentClass] ?? ABYSS_CLASSES[START_CLASS];
  const S = ABYSS_STATS;
  // 6B 5속성: 장착 무기 속성(미장착이면 물리)과 기본 공격 속성(직업이 'weapon'이면 무기 속성)
  const weaponElement = abyssWeaponElement(profile.equipment);
  const basicElement = normalizeElement(cls.basic.element, weaponElement) ?? weaponElement;
  const base = {
    weaponElement,
    basicElement,
    atk: (S.atk.base + S.atk.per * p.atk) * pet.atkMul,
    mining: (S.mining.base + S.mining.per * p.mining) * pet.miningMul,
    moveSpeed: S.moveSpeed.base * (1 + S.moveSpeed.per * p.moveSpeed),
    attackIntervalMs: Math.round((1000 * S.atkSpeed.base * cls.basic.intervalMul) / (1 + S.atkSpeed.per * p.atkSpeed) / attackSpeedMul(basicElement)),
    maxHp: Math.round(S.hp.base + S.hp.per * p.hp),
    captureStat: S.captureRate.base + S.captureRate.per * p.captureRate,
    vision: ABYSS_VISION.base + ABYSS_VISION.perLevel * (profile.upgrades.visionLevel || 0) + gear.visionAdd + pet.visionAdd,
    expGainMul: expGainMul(profile) * gear.expGainMul,
    // 5B 장비 접사
    skillDamageMul: gear.skillDamageMul,
    bossDamageMul: gear.bossDamageMul,
    essenceGainMul: gear.essenceGainMul,
    damageReduction: gear.damageReduction,
    gearPoints: gear.points,
    // 5C 동행 펫 유틸
    damageTakenMul: pet.damageTakenMul,
    skillCooldownMul: pet.skillCooldownMul,
    lootMul: pet.lootMul,
    gemDropMul: pet.gemDropMul,
    rareDropMul: pet.rareDropMul,
    pulse: pet.pulse,
  };
  if (buffs) {
    base.vision += buffs.visionAdd || 0;
    base.mining *= buffs.miningMul || 1;
  }
  return base;
}

/** 상자·상인 등장 배율 (정수 특성) */
export const chestNpcRateMul = (profile) => 1 + (profile.upgrades.chestNpcRateLevel || 0) * ABYSS_UPGRADES.chestNpcRateLevel.per;
/** 차원 포탈 등장 배율 (정수 특성) */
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
    name: ABYSS_ACTS[act - 1] ? base.name : `${ABYSS_ENDLESS_NAME} ${act - ABYSS_ACTS.length}`,
    from: (act - 1) * ABYSS_MAP.bossEvery, to: act * ABYSS_MAP.bossEvery,
    biome: Math.min(act, ABYSS_ACTS.length),
  };
}

/** Act 시작 깊이 (출격 체크포인트) */
export const actStartDepth = (act) => (act - 1) * ABYSS_MAP.bossEvery;

// ── 거점 명령 ──────────────────────────────────────────

export const AbyssHubCommandType = {
  ALLOCATE: 'ALLOCATE', BUY_UPGRADE: 'BUY_UPGRADE', LEVEL_GEM: 'LEVEL_GEM', SOCKET: 'SOCKET', UNSOCKET: 'UNSOCKET',
  CHANGE_CLASS: 'CHANGE_CLASS', REBIRTH: 'REBIRTH',
  EQUIP_ABYSS_ITEM: 'EQUIP_ABYSS_ITEM', UNEQUIP_ABYSS_ITEM: 'UNEQUIP_ABYSS_ITEM', DISMANTLE_ABYSS_ITEM: 'DISMANTLE_ABYSS_ITEM',
  // 5C
  TOGGLE_LOCK_ABYSS_ITEM: 'TOGGLE_LOCK_ABYSS_ITEM', EQUIP_ABYSS_PET: 'EQUIP_ABYSS_PET', UNEQUIP_ABYSS_PET: 'UNEQUIP_ABYSS_PET',
  // 5B 핫픽스
  SWAP_ABYSS_SOCKETS: 'SWAP_ABYSS_SOCKETS',
};
export const allocateStat = (stat, amount = 1) => ({ type: AbyssHubCommandType.ALLOCATE, stat, amount });
export const buyUpgrade = (key) => ({ type: AbyssHubCommandType.BUY_UPGRADE, key });
export const levelGem = (uid) => ({ type: AbyssHubCommandType.LEVEL_GEM, uid });
export const socketGem = (index, uid) => ({ type: AbyssHubCommandType.SOCKET, index, uid });
export const unsocketGem = (index) => ({ type: AbyssHubCommandType.UNSOCKET, index });
/** 5B 핫픽스: 소켓 a와 b의 젬 자리를 맞바꾼다 (빈 소켓이면 옮기기) */
export const swapAbyssSockets = (a, b) => ({ type: AbyssHubCommandType.SWAP_ABYSS_SOCKETS, a, b });
export const changeClass = (classId) => ({ type: AbyssHubCommandType.CHANGE_CLASS, classId });
/** keepClass: true면 [전직 유지], false면 [전직 초기화 + 무료 스탯 리셋] */
export const rebirth = (keepClass) => ({ type: AbyssHubCommandType.REBIRTH, keepClass });
/** 심연 장비: 가방의 uid를 그 칸에 장착 (있던 장비는 가방으로) */
export const equipAbyssItem = (uid) => ({ type: AbyssHubCommandType.EQUIP_ABYSS_ITEM, uid });
export const unequipAbyssItem = (slot) => ({ type: AbyssHubCommandType.UNEQUIP_ABYSS_ITEM, slot });
/** 장착하지 않은 장비를 정수로 분해 */
export const dismantleAbyssItem = (uid) => ({ type: AbyssHubCommandType.DISMANTLE_ABYSS_ITEM, uid });
/** 5C [잠금/해제]: 잠긴 장비는 손으로도, 가방 초과 자동 분해로도 분해되지 않는다 */
export const toggleLockAbyssItem = (uid) => ({ type: AbyssHubCommandType.TOGGLE_LOCK_ABYSS_ITEM, uid });
/** 5C 동행 펫: 포획한 몬스터를 slotIndex(0~2) 칸에 데려간다. 같은 종은 두 칸에 둘 수 없다 */
export const equipAbyssPet = (slotIndex, monsterId) => ({ type: AbyssHubCommandType.EQUIP_ABYSS_PET, slotIndex, monsterId });
export const unequipAbyssPet = (slotIndex) => ({ type: AbyssHubCommandType.UNEQUIP_ABYSS_PET, slotIndex });

/**
 * 거점 명령을 적용한다. profile은 바꾸지 않고 새 기록을 돌려준다
 * @returns {{ ok: true, profile, gained? } | { ok: false, reason: string }}
 */
export function applyAbyssHubCommand(profile, command) {
  const next = structuredClone(profile);
  const fail = (reason) => ({ ok: false, reason });
  switch (command.type) {
    case AbyssHubCommandType.ALLOCATE: {
      const amount = int(command.amount, 1);
      if (!ABYSS_STATS[command.stat]) return fail('없는 스탯입니다');
      if (next.statPoints < amount) return fail('스탯 포인트가 부족합니다');
      next.statPoints -= amount;
      next.stats[command.stat] += amount;
      return { ok: true, profile: next };
    }
    case AbyssHubCommandType.BUY_UPGRADE: {
      const def = ABYSS_UPGRADES[command.key];
      if (!def) return fail('없는 특성입니다');
      if (def.locked) return fail(`${def.name}: ${def.desc}`);
      const lv = next.upgrades[command.key];
      if (lv >= def.max) return fail('최대 단계입니다');
      const cost = upgradeCost(command.key, lv);
      if (next.essence < cost) return fail('심연의 정수가 부족합니다');
      next.essence -= cost;
      next.upgrades[command.key] = lv + 1;
      return { ok: true, profile: next };
    }
    case AbyssHubCommandType.LEVEL_GEM: {
      const gem = next.gems.find((g) => g.uid === command.uid);
      if (!gem) return fail('없는 젬입니다');
      if (gem.level >= ABYSS_GEM_LEVEL.max) return fail('최대 레벨입니다');
      const cost = gemLevelCost(gem.level);
      if (next.essence < cost) return fail('심연의 정수가 부족합니다');
      next.essence -= cost;
      gem.level += 1;
      return { ok: true, profile: next };
    }
    case AbyssHubCommandType.SOCKET: {
      const gem = next.gems.find((g) => g.uid === command.uid);
      if (!gem) return fail('없는 젬입니다');
      const sockets = next.skillBoard.sockets.map((uid) => (uid === command.uid ? null : uid));
      const check = canSocketGem(sockets, next.gems, command.index, gem);
      if (!check.ok) return fail(check.reason);
      sockets[command.index] = gem.uid;
      next.skillBoard.sockets = sockets;
      return { ok: true, profile: next };
    }
    case AbyssHubCommandType.UNSOCKET: {
      if (!Number.isInteger(command.index) || command.index < 0 || command.index >= SKILL_BOARD.sockets) return fail('없는 소켓입니다');
      next.skillBoard.sockets[command.index] = null;
      return { ok: true, profile: next };
    }
    case AbyssHubCommandType.SWAP_ABYSS_SOCKETS: {
      const r = swapSockets(next.skillBoard.sockets, next.gems, command.a, command.b);
      if (!r.ok) return r;
      next.skillBoard.sockets = r.sockets;
      return { ok: true, profile: next };
    }
    case AbyssHubCommandType.CHANGE_CLASS: {
      const check = canChangeClass(next, command.classId);
      if (!check.ok) return check;
      next.currentClass = command.classId;
      if (!next.unlockedClasses.includes(command.classId)) next.unlockedClasses.push(command.classId);
      return { ok: true, profile: next };
    }
    case AbyssHubCommandType.REBIRTH: {
      if (!canRebirth(next)) return fail('첫 Act 1 보스를 잡으면 환생할 수 있습니다');
      const gained = rebirthEssence(next);
      next.essence += gained;
      next.rebirthCount += 1;
      next.classProgress.rebirths += 1;
      next.bestDepth = 0;
      next.bestAct = 0;
      next.checkpointAct = 1;
      if (!command.keepClass) {
        // 전직 초기화 + 무료 스탯 리셋: 다시 1차 전직을 고를 수 있다
        next.currentClass = START_CLASS;
        next.statPoints += Object.values(next.stats).reduce((a, b) => a + b, 0);
        next.stats = zeroStats();
      }
      return { ok: true, profile: next, gained };
    }
    case AbyssHubCommandType.EQUIP_ABYSS_ITEM: {
      const item = next.equipment.inventory.find((it) => it.uid === command.uid);
      if (!item) return fail('없는 장비입니다');
      if (next.equipment[item.slot] === item.uid) return fail('이미 장착 중입니다');
      next.equipment[item.slot] = item.uid;
      return { ok: true, profile: next };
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
    default:
      return fail('알 수 없는 명령');
  }
}

export const upgradeCost = (key, level) => ABYSS_UPGRADES[key].costBase * (level + 1);
export const gemLevelCost = (level) => ABYSS_GEM_LEVEL.costPerLevel * level;

/** 첫 Act 1 보스를 잡았으면 환생할 수 있다 (평생 기록) */
export const canRebirth = (profile) => (profile.classProgress.bossKills || 0) > 0;

/** 환생으로 받을 정수 = floor((최고 깊이 + 깬 Act × 50) × 정수 보너스) */
export function rebirthEssence(profile) {
  const raw = profile.bestDepth * ABYSS_REBIRTH.perMeter + profile.bestAct * ABYSS_REBIRTH.perAct;
  const mul = 1 + (profile.upgrades.essenceGainLevel || 0) * ABYSS_UPGRADES.essenceGainLevel.per;
  return Math.floor(raw * mul);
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
  const kept = dead ? applyLootPenalty(run.loot) : run.loot;
  const expLost = dead ? applyExpPenalty(next) : 0;
  next.essence += Math.max(0, kept.essence);
  for (const id of kept.gems) addGem(next, id);
  const mats = { ...materials };
  for (const [id, n] of Object.entries(kept.materials)) mats[id] = (mats[id] || 0) + n;
  return { profile: next, materials: mats, kept, expLost };
}

/** 젬 하나를 가방에 넣고 uid를 돌려준다 */
export function addGem(profile, id, level = 1) {
  const uid = profile.nextGemId++;
  profile.gems.push({ uid, id, level });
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
