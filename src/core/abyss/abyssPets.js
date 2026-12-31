// MVP 5C 포획 기록 · 동행 칸 · 펫 유틸 · 원정 아티팩트 · 소환권, 7F 보스 포획과 보스 인장. 순수 함수만 둔다
import {
  ABYSS_ARTIFACTS, ABYSS_BOSS_CAPTURE, ABYSS_BOSS_PETS, ABYSS_BOSS_SEALS, ABYSS_PET_RULES, ABYSS_PETS, ABYSS_SUMMON_CHARGES,
} from '../../data/abyssPets.js';
import { BOSS_POOL, BOSS_POOL_IDS, MONSTER_POOL_IDS } from '../../data/monsterPool.js';
import { ABYSS_MILESTONES } from '../../data/abyssBalance.js';

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const R = ABYSS_PET_RULES;
const PET_LEVEL = ABYSS_MILESTONES.find((m) => m.pet).level;

/** 포획할 수 있는 일반·정예 몬스터 id 목록 (24종) */
export const PET_IDS = Object.keys(ABYSS_PETS).filter((id) => MONSTER_POOL_IDS.includes(id));
/** 7F 포획할 수 있는 보스 id 목록 (8종) */
export const BOSS_PET_IDS = BOSS_POOL_IDS.filter((id) => ABYSS_BOSS_PETS[id]);
const ALL_PET_IDS = [...PET_IDS, ...BOSS_PET_IDS];

export const isBossPet = (id) => !!ABYSS_BOSS_PETS[id];
/** 동행 정의 (일반·보스). 모르는 id면 undefined */
export const petDef = (id) => ABYSS_PETS[id] ?? ABYSS_BOSS_PETS[id];
/** 그 종의 레벨표와 최대 레벨 보상 정수 */
export const captureRules = (id) => (isBossPet(id) ? ABYSS_BOSS_CAPTURE : R);

const levelOn = (levels, count) => levels.filter((need) => count >= need).length;
/** 일반 펫의 누적 포획 수 → 레벨 (0이면 미포획, 최대 Lv.5) */
export const petLevelFor = (count) => levelOn(R.levels, count);
/** 그 종의 레벨표로 본 레벨 (보스는 1·2·4·6·9마리) */
export const captureLevel = (id, count) => levelOn(captureRules(id).levels, count);

/** 동행 펫 칸 수: 마일스톤 레벨에 열리는 기본 1칸 + 윤회 트리 petSlots 단계 (최대 3칸) */
export const petSlotCount = (profile) => ((profile?.bestLevel ?? 1) < PET_LEVEL ? 0
  : Math.min(R.maxSlots, R.baseSlots + (profile?.upgrades?.petSlots || 0)));

/** 펫 레벨에 따른 동행 공격력·채굴력 배율 (Lv.1 = 1, 레벨마다 +15%) */
export const petPower = (level) => 1 + R.powerPerLevel * Math.max(0, level - 1);

/** 펫 레벨에 따른 원정 아티팩트 효과 크기 (Lv.1 = 1, 레벨마다 +10%) */
export const artifactScale = (level) => 1 + R.artifactPerLevel * Math.max(0, level - 1);

/**
 * 세이브의 pets를 고친다 (cleanAbyss에서 부른다)
 * - captured: 아는 몬스터만, count는 1 이상 정수, level은 count에서 다시 계산
 * - bossCapturePity: 7F 선택 항목 { 보스 id: 못 잡은 처치 수 }. 셀 것이 없으면 만들지 않는다
 * - activeSlots: 3칸, 포획한 종만, 같은 종 두 칸 금지, 열린 칸 수를 넘는 칸은 비운다
 */
export function cleanPets(saved, slotCount = R.maxSlots) {
  const captured = {};
  const raw = isRecord(saved?.captured) ? saved.captured : {};
  for (const id of ALL_PET_IDS) {
    const count = Math.floor(Number(raw[id]?.count));
    if (Number.isFinite(count) && count >= 1) captured[id] = { count, level: captureLevel(id, count) };
  }
  const bossCapturePity = {};
  for (const id of BOSS_PET_IDS) {
    const n = Math.floor(Number(saved?.bossCapturePity?.[id]));
    if (n >= 1) bossCapturePity[id] = Math.min(n, ABYSS_BOSS_CAPTURE.pity - 1);
  }
  const slots = Array.isArray(saved?.activeSlots) ? saved.activeSlots : [];
  const used = new Set();
  const activeSlots = Array.from({ length: R.maxSlots }, (_, i) => {
    const id = slots[i];
    if (i >= slotCount || !captured[id] || used.has(id)) return null;
    used.add(id);
    return id;
  });
  return { captured, activeSlots, ...(Object.keys(bossCapturePity).length ? { bossCapturePity } : {}) };
}

/**
 * 한 마리 포획을 기록한다 (profile을 바꾼다).
 * 이미 Lv.5인 종이면 count만 늘리고 정수(일반 12, 보스 40)를 준다
 * @returns {{ id, first, count, level, levelUp, essence }}
 */
export function recordCapture(profile, id) {
  const pets = profile.pets;
  const before = pets.captured[id];
  const { levels, maxLevelEssence } = captureRules(id);
  const wasMax = before && before.level >= levels.length;
  const count = (before?.count || 0) + 1;
  const level = captureLevel(id, count);
  pets.captured[id] = { count, level };
  const essence = wasMax ? maxLevelEssence : 0;
  if (essence) profile.essence += essence;
  return { id, first: !before, count, level, levelUp: !!before && level > before.level, essence };
}

/** 못 잡은 채 쓰러뜨린 수 (0 ~ 14) */
export const bossPity = (pets, id) => pets?.bossCapturePity?.[id] ?? 0;

/** 7F 이 보스를 지금 쓰러뜨리면 잡힐 확률. 천장(15번째)이면 1 */
export function bossCaptureChance(id, captureStat = 0, pity = 0) {
  const B = ABYSS_BOSS_CAPTURE;
  if (pity + 1 >= B.pity) return 1;
  return Math.min(B.maxRate, (BOSS_POOL[id].home === 'hidden' ? B.hiddenRate : B.rate) * (1 + Math.max(0, captureStat) / 100));
}

/**
 * 7F 보스 처치 한 번을 기록한다 (profile을 바꾼다). 잡았으면 포획 기록을 남기고 천장을 0부터, 못 잡았으면 천장 +1
 * @returns 잡았으면 recordCapture의 결과, 못 잡았으면 null
 */
export function recordBossKill(profile, id, caught) {
  const pity = { ...profile.pets.bossCapturePity };
  if (caught) delete pity[id];
  else pity[id] = Math.min(ABYSS_BOSS_CAPTURE.pity - 1, (pity[id] ?? 0) + 1);
  if (Object.keys(pity).length) profile.pets.bossCapturePity = pity;
  else delete profile.pets.bossCapturePity;
  return caught ? recordCapture(profile, id) : null;
}

/** 동행 칸에 넣을 수 있는지 */
export function canEquipPet(profile, slotIndex, id) {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= R.maxSlots) return { ok: false, reason: '없는 펫 칸입니다' };
  if (slotIndex >= petSlotCount(profile)) return { ok: false, reason: petSlotCount(profile) === 0 ? `Lv.${PET_LEVEL}에 열리는 펫 칸입니다` : '잠긴 펫 칸입니다 ([윤회 트리] 동행 펫 슬롯)' };
  if (!profile.pets.captured[id]) return { ok: false, reason: '포획하지 않은 몬스터입니다' };
  const at = profile.pets.activeSlots.indexOf(id);
  if (at === slotIndex) return { ok: false, reason: '이미 이 칸에 있습니다' };
  if (at >= 0) return { ok: false, reason: '같은 종은 함께 데려갈 수 없습니다' };
  return { ok: true };
}

/** 지금 데려가는 펫 [{ slot, id, level }] (열린 칸만) */
export function activePets(profile) {
  const n = petSlotCount(profile);
  return profile.pets.activeSlots
    .map((id, slot) => ({ slot, id, level: profile.pets.captured[id]?.level || 0 }))
    .filter((p, i) => i < n && p.id && p.level > 0 && petDef(p.id));
}

const addUtil = (out, util) => {
  for (const [key, v] of Object.entries(util)) {
    if (key === 'pulse' || key === 'regen') out[key] = v;
    else if (key.endsWith('Mul')) out[key] *= v;
    else out[key] += v;
  }
};

/**
 * 데려가는 펫들의 유틸과 보스 인장(7F)의 합계 (영웅 스탯에 붙는다). Mul은 곱하고 Add는 더한다. pulse는 박쥐가 있으면
 * @returns {{ miningMul, atkMul, visionAdd, … pulse }} 이름은 data/abyssPets.js의 util 설명
 */
export function petUtilBonus(profile) {
  const out = {
    miningMul: 1, atkMul: 1, visionAdd: 0, damageTakenMul: 1, skillCooldownMul: 1, lootMul: 1, gemDropMul: 1, rareDropMul: 1, pulse: null, regen: null,
    hpMul: 1, moveSpeedMul: 1, attackSpeedMul: 1, bossDamageMul: 1, skillDamageMul: 1, critAdd: 0, damageMul: 1, burnBlastMul: 1, essenceMul: 1,
  };
  if (!profile?.pets) return out;
  for (const { id } of activePets(profile)) {
    addUtil(out, petDef(id).util);
  }
  // 7F 보스 인장은 데려가지 않아도 붙는다
  for (const { hero } of bossSeals(profile.pets.captured)) addUtil(out, hero);
  return out;
}

/** 효과의 크기(1에서 벗어난 몫, Add는 값 자체)를 k배 한다 */
function scaleValue(key, v, k) {
  if (key.endsWith('Mul') || key === 'monsterSpeedMul' || key === 'ventDamageMul') return 1 + (v - 1) * k;
  return v * k;
}

const scaleAll = (obj, k) => Object.fromEntries(Object.entries(obj).map(([key, v]) => [key, scaleValue(key, v, k)]));

const levelIn = (captured, id) => captureLevel(id, Math.floor(Number(captured?.[id]?.count)) || 0);

/** 7F 가진 보스 인장 [{ id, level, name, desc, mods 원정, hero 심연 }]. 레벨만큼 세진 값이다 */
export function bossSeals(captured) {
  return BOSS_PET_IDS.map((id) => ({ id, level: levelIn(captured, id) })).filter((s) => s.level).map(({ id, level }) => {
    const { name, desc, mods, hero } = ABYSS_BOSS_SEALS[id];
    const k = artifactScale(level);
    return { id, level, name, desc, mods: scaleAll(mods, k), hero: scaleAll(hero, k) };
  });
}

/** 7F 원정에서 듣는 아티팩트와 인장의 전체 수 */
export const ARTIFACT_TOTAL = Object.keys(ABYSS_ARTIFACTS).length + BOSS_PET_IDS.length;

/**
 * 포획한 펫 8종의 원정 영구 아티팩트 (MVP 5C)와 보스 인장 8종(7F). 장착하지 않아도 포획만 하면 적용된다
 * @param captured abyss.pets.captured ({ id: { count, level } })
 * @returns {{ list: [{ id, level, name, desc }], sources: [{ weapon?, mods }], field: {} }}
 *   sources는 statCalculator의 artifacts 인자로, field는 GameState의 판 규칙 보정으로 넘긴다
 */
export function artifactBonus(captured) {
  const list = [];
  const sources = [];
  const field = { coreHintRadiusAdd: 0, buriedHintRadius: 0, monsterSpeedMul: 1, runeChanceMul: 1, chillRelief: 0, ventDamageMul: 1 };
  for (const id of PET_IDS) {
    const level = levelIn(captured, id);
    const def = ABYSS_ARTIFACTS[id];
    if (!level || !def) continue;
    const k = artifactScale(level);
    list.push({ id, level, name: def.name, desc: def.desc });
    for (const src of def.sources ?? []) sources.push({ ...(src.weapon ? { weapon: src.weapon } : {}), mods: scaleAll(src.mods, k), artifact: id });
    for (const [key, v] of Object.entries(def.field ?? {})) {
      const s = scaleValue(key, v, k);
      if (key.endsWith('Mul')) field[key] *= s;
      else field[key] += s;
    }
  }
  for (const { id, level, name, desc, mods } of bossSeals(captured)) {
    list.push({ id, level, name, desc, seal: true });
    sources.push({ mods, artifact: id });
  }
  field.chillRelief = Math.min(1, field.chillRelief);
  return { list, sources, field };
}

/** 소환권을 더한다 (상한 5. 이미 더 가졌으면 그대로 두고 더하지 않는다). 실제로 늘어난 수를 돌려준다 */
export function addSummonCharge(profile, n = 1) {
  const before = profile.expeditionSummonCharges || 0;
  profile.expeditionSummonCharges = Math.max(before, Math.min(ABYSS_SUMMON_CHARGES.max, before + n));
  return profile.expeditionSummonCharges - before;
}
