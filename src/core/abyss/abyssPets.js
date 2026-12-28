// MVP 5C 포획 기록 · 동행 칸 · 펫 유틸 · 원정 아티팩트 · 소환권. 순수 함수만 둔다
import { ABYSS_PET_RULES, ABYSS_PETS, ABYSS_ARTIFACTS, ABYSS_SUMMON_CHARGES } from '../../data/abyssPets.js';
import { ABYSS_MONSTERS } from '../../data/abyssMonsters.js';
import { ABYSS_MILESTONES } from '../../data/abyssBalance.js';

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const R = ABYSS_PET_RULES;
const PET_LEVEL = ABYSS_MILESTONES.find((m) => m.pet).level;

/** 포획할 수 있는 몬스터(펫이 되는 종) id 목록 */
export const PET_IDS = Object.keys(ABYSS_PETS).filter((id) => ABYSS_MONSTERS[id]);

/** 누적 포획 수 → 펫 레벨 (0이면 미포획, 최대 Lv.5) */
export function petLevelFor(count) {
  let level = 0;
  for (const need of R.levels) if (count >= need) level += 1;
  return level;
}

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
 * - activeSlots: 3칸, 포획한 종만, 같은 종 두 칸 금지, 열린 칸 수를 넘는 칸은 비운다
 */
export function cleanPets(saved, slotCount = R.maxSlots) {
  const captured = {};
  const raw = isRecord(saved?.captured) ? saved.captured : {};
  for (const id of PET_IDS) {
    const count = Math.floor(Number(raw[id]?.count));
    if (Number.isFinite(count) && count >= 1) captured[id] = { count, level: petLevelFor(count) };
  }
  const slots = Array.isArray(saved?.activeSlots) ? saved.activeSlots : [];
  const used = new Set();
  const activeSlots = Array.from({ length: R.maxSlots }, (_, i) => {
    const id = slots[i];
    if (i >= slotCount || !captured[id] || used.has(id)) return null;
    used.add(id);
    return id;
  });
  return { captured, activeSlots };
}

/**
 * 한 마리 포획을 기록한다 (profile을 바꾼다).
 * 이미 Lv.5인 종이면 count만 늘리고 정수(maxLevelEssence)를 준다
 * @returns {{ id, first, count, level, levelUp, essence }}
 */
export function recordCapture(profile, id) {
  const pets = profile.pets;
  const before = pets.captured[id];
  const wasMax = before && before.level >= R.levels.length;
  const count = (before?.count || 0) + 1;
  const level = petLevelFor(count);
  pets.captured[id] = { count, level };
  const essence = wasMax ? R.maxLevelEssence : 0;
  if (essence) profile.essence += essence;
  return { id, first: !before, count, level, levelUp: !!before && level > before.level, essence };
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
    .filter((p, i) => i < n && p.id && p.level > 0 && ABYSS_PETS[p.id]);
}

/**
 * 데려가는 펫들의 유틸 합계 (영웅 스탯에 붙는다). Mul은 곱하고 visionAdd는 더한다. pulse는 박쥐가 있으면
 * @returns {{ miningMul, atkMul, visionAdd, damageTakenMul, skillCooldownMul, lootMul, gemDropMul, rareDropMul, pulse }}
 */
export function petUtilBonus(profile) {
  const out = {
    miningMul: 1, atkMul: 1, visionAdd: 0, damageTakenMul: 1, skillCooldownMul: 1, lootMul: 1, gemDropMul: 1, rareDropMul: 1, pulse: null,
  };
  if (!profile?.pets) return out;
  for (const { id } of activePets(profile)) {
    for (const [key, v] of Object.entries(ABYSS_PETS[id].util)) {
      if (key === 'pulse') out.pulse = v;
      else if (key.endsWith('Mul')) out[key] *= v;
      else out[key] += v;
    }
  }
  return out;
}

/** 효과의 크기(1에서 벗어난 몫, Add는 값 자체)를 k배 한다 */
function scaleValue(key, v, k) {
  if (key.endsWith('Mul') || key === 'monsterSpeedMul' || key === 'ventDamageMul') return 1 + (v - 1) * k;
  return v * k;
}

const scaleAll = (obj, k) => Object.fromEntries(Object.entries(obj).map(([key, v]) => [key, scaleValue(key, v, k)]));

/**
 * 포획한 펫 8종의 원정 영구 아티팩트 (MVP 5C). 장착하지 않아도 포획만 하면 적용된다
 * @param captured abyss.pets.captured ({ id: { count, level } })
 * @returns {{ list: [{ id, level, name, desc }], sources: [{ weapon?, mods }], field: {} }}
 *   sources는 statCalculator의 artifacts 인자로, field는 GameState의 판 규칙 보정으로 넘긴다
 */
export function artifactBonus(captured) {
  const list = [];
  const sources = [];
  const field = { coreHintRadiusAdd: 0, buriedHintRadius: 0, monsterSpeedMul: 1, runeChanceMul: 1, chillRelief: 0, ventDamageMul: 1 };
  for (const id of PET_IDS) {
    const level = petLevelFor(Math.floor(Number(captured?.[id]?.count)) || 0);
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
  field.chillRelief = Math.min(1, field.chillRelief);
  return { list, sources, field };
}

/** 소환권을 더한다 (상한 5. 이미 더 가졌으면 그대로 두고 더하지 않는다). 실제로 늘어난 수를 돌려준다 */
export function addSummonCharge(profile, n = 1) {
  const before = profile.expeditionSummonCharges || 0;
  profile.expeditionSummonCharges = Math.max(before, Math.min(ABYSS_SUMMON_CHARGES.max, before + n));
  return profile.expeditionSummonCharges - before;
}
