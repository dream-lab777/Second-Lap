// MVP 6B 상성 없는 5속성의 해석 (순수 JS). 수치는 data/elements.js
// 원정(GameState)과 심연(AbyssState)이 같이 쓴다. 대상 몬스터·테마·보스 종류에 따른 상성 배율은 두지 않는다
import { ELEMENTS, ELEMENT_IDS, DEFAULT_ELEMENT, FORGE_ELEMENT_RULES, LEGACY_ELEMENTS, INHERIT_WEAPON } from '../data/elements.js';
import { FORGE_BYPRODUCTS } from '../data/forge.js';
import { ABYSS_EQUIPMENT } from '../data/abyssEquipment.js';
import { ABYSS_GEMS } from '../data/abyssSkills.js';

export const isElement = (id) => ELEMENT_IDS.includes(id);

/**
 * 어떤 속성 표기든 5속성 id로. 'weapon'이면 weaponElement를 이어받고, 옛 id(neutral·earth·arcane·void)는 바꾼다.
 * 영웅 쪽이 아닌 id(몬스터 탄의 'crystal' 등)는 null
 */
export function normalizeElement(id, weaponElement = DEFAULT_ELEMENT) {
  if (id === INHERIT_WEAPON) return weaponElement ?? DEFAULT_ELEMENT;
  if (isElement(id)) return id;
  return LEGACY_ELEMENTS[id] ?? null;
}

/** 원정 대장간 무기 레시피의 속성: 보스 부산물이면 심연, 아니면 주재료 */
export function forgeWeaponElement(recipe) {
  if (!recipe || recipe.kind !== 'weapon') return null;
  if (FORGE_BYPRODUCTS[recipe.byproduct]?.boss) return FORGE_ELEMENT_RULES.bossByproduct;
  return FORGE_ELEMENT_RULES.byRegion[recipe.region] ?? DEFAULT_ELEMENT;
}

/** 심연 장비의 속성 (베이스 id로 조회하므로 구형 세이브도 그대로 된다) */
export const abyssEquipElement = (base) => ABYSS_EQUIPMENT[base]?.element ?? DEFAULT_ELEMENT;

/** 심연 프로필의 장착 무기 속성 (미장착이면 물리) */
export function abyssWeaponElement(equipment) {
  const item = equipment?.weapon != null ? equipment.inventory?.find((it) => it.uid === equipment.weapon) : null;
  return item ? abyssEquipElement(item.base) : DEFAULT_ELEMENT;
}

/** 심연 스킬 젬의 속성. [무기] 스킬은 장착 무기 속성(미장착이면 물리) */
export const skillElement = (gemId, weaponElement = DEFAULT_ELEMENT) => normalizeElement(ABYSS_GEMS[gemId]?.element, weaponElement) ?? DEFAULT_ELEMENT;

// ── 특징 ───────────────────────────────────────────────

/** 물리: 무조건 피해 배율 (스탯 계산에서 곱한다) */
export const flatDamageMul = (element) => (element === 'physical' ? ELEMENTS.physical.damageMul : 1);

/** 물리: 일반·단단한 암반 채굴 추가 배율 */
export const rockMineMul = (element) => (element === 'physical' ? ELEMENTS.physical.rockMineMul : 1);

/** 번개: 공격 속도 배율 (공격 간격은 이 값으로 나눈다) */
export const attackSpeedMul = (element) => (element === 'lightning' ? ELEMENTS.lightning.attackSpeedMul : 1);

/** 심연: 보스·강적(정예·포탑·히든 보스)에게 주는 피해 배율 */
export const strongTargetMul = (element, strong) => (element === 'abyss' && strong ? ELEMENTS.abyss.strongMul : 1);

/**
 * 심연: 피해 감소 보호막 관통. shieldMul(받는 피해 배율, 예: 동력 수정 0.6)의 감소분을 35% 무시한다
 * 0.6 → 0.74, 0.4 → 0.61
 * extra: 6H 파쇄 관통 룬 같은 추가 관통 (속성과 무관, 합쳐서 90%까지)
 */
export function pierceShield(element, shieldMul, extra = 0) {
  const pierce = Math.min(0.9, (element === 'abyss' ? ELEMENTS.abyss.shieldPierce : 0) + extra);
  if (pierce <= 0 || shieldMul >= 1) return shieldMul;
  return 1 - (1 - shieldMul) * (1 - pierce);
}

/**
 * 적중 횟수를 세고 주기 효과가 터지는지 알려 준다. counters는 공격자마다 하나 ({ fire: n, ice: n, … })
 * @returns {{ explode: boolean, shield: boolean }}
 */
export function countHit(counters, element) {
  const n = (counters[element] = (counters[element] ?? 0) + 1);
  return {
    explode: element === 'fire' && n % ELEMENTS.fire.explode.every === 0,
    shield: element === 'ice' && n % ELEMENTS.ice.shield.every === 0,
  };
}

/** 화염: 원래 타격 피해로 화상 { sec, dps, tickSec } (다시 맞으면 시간·피해를 새로 쓴다). power: 6H 화염 각인 룬 배율 */
export function burnOf(baseHit, power = 1) {
  const B = ELEMENTS.fire.burn;
  return { sec: B.sec, dps: baseHit * B.ratioPerSec * power, tickSec: B.tickSec };
}

/** 빙결: 감속 { sec, moveMul, attackSpeedMul }. 보스는 효과가 절반. power: 6H 빙결 서리 룬 배율 (감속은 최대 60%) */
export function chillOf(isBoss, power = 1) {
  const C = ELEMENTS.ice.chill;
  const f = (isBoss ? C.bossFactor : 1) * power;
  const slow = (mul) => 1 - Math.min(0.6, (1 - mul) * f);
  return { sec: C.sec, moveMul: slow(C.moveMul), attackSpeedMul: slow(C.attackSpeedMul) };
}

/** 빙결 보호막 크기 */
export const iceShieldOf = (maxHp) => maxHp * ELEMENTS.ice.shield.hpPct;

export const FIRE_BURST = ELEMENTS.fire.explode;
export const ICE_SHIELD = ELEMENTS.ice.shield;
export const LIGHTNING_ARC = ELEMENTS.lightning.arc;
