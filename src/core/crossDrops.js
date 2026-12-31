// 6I 원정 ↔ 심연 양방향 드롭 굴리기. 수치는 data/crossDrops.js. 순수 함수
import { EXPEDITION_GEMS, ABYSS_TO_EXPEDITION } from '../data/crossDrops.js';
import { ABYSS_ARMORS } from '../data/abyssEquipment.js';
import { ALL_ACTIVE_IDS, ALL_COMMON_SUPPORT_IDS, ALL_RARE_SUPPORT_IDS } from '../data/abyssSkills.js';
import { RUNES } from '../data/runes.js';
import { pickWeighted } from './rng.js';
import { rollGear, rollRarity, rollRuneTier, clampBand } from './gearDrops.js';

const pick = (list, rng) => list[Math.floor(rng() * list.length)];
const POOLS = { active: ALL_ACTIVE_IDS, common: ALL_COMMON_SUPPORT_IDS, rare: ALL_RARE_SUPPORT_IDS };
const RUNE_IDS = Object.keys(RUNES);

/** 스테이지의 젬 드롭 구간 */
export const gemBand = (stageNumber) => EXPEDITION_GEMS.bands.filter((b) => stageNumber >= b.from).at(-1) ?? EXPEDITION_GEMS.bands[0];

/**
 * 원정 드롭 자리 하나에서 심연 젬을 굴린다
 * @param place 'relicBlock' | 'elite' | 'subBoss' | 'boss' | 'clear' | 'raid'
 * @returns {{ id, tier } | null}
 */
export function rollExpeditionGem(rng, place, { stageNumber = 1, raidId = null, bonus = 1 } = {}) {
  const band = raidId ? EXPEDITION_GEMS.raids[raidId] : gemBand(stageNumber);
  const chance = raidId ? (place === 'raid' ? band?.chance : 0) : band.chance[place];
  if (!chance || rng() >= Math.min(1, chance * bonus)) return null;
  const kinds = Object.keys(POOLS);
  const kind = kinds[pickWeighted(kinds.map((k) => band.pool[k]), rng)];
  return { id: pick(POOLS[kind], rng), tier: pickWeighted(band.tiers, rng) + 1 };
}

/** 깊이의 원정 드롭 구간 { band, mul } */
export const depthBand = (depth) => ABYSS_TO_EXPEDITION.bands.filter((b) => depth >= b.from).at(-1) ?? ABYSS_TO_EXPEDITION.bands[0];

/**
 * 7E-1 심연 전용 방어구의 종류와 등급. 보스 방어구 → 심연의 로브 → 그 Act 지역 → 아무거나 순서로 고른다
 * @param opts band 드롭 구간, region 그 Act의 지역 재료, boss 보스 방어구가 나올 수 있는 자리인지
 * @returns {{ base, tier }}
 */
export function rollAbyssArmor(rng, { band = 0, region = null, boss = false } = {}) {
  const X = ABYSS_TO_EXPEDITION;
  const ids = Object.keys(ABYSS_ARMORS);
  const of = (test) => ids.filter((id) => test(ABYSS_ARMORS[id]));
  const tier = rollRarity(rng, band);
  if (boss && rng() < X.armorBossShare) return { base: pick(of((a) => a.boss), rng), tier };
  if (rng() < X.armorDeepShare) return { base: pick(of((a) => a.deep), rng), tier };
  const local = of((a) => !a.boss && !a.deep && a.region === region);
  return { base: pick(local.length ? local : of((a) => !a.boss && !a.deep), rng), tier };
}

/**
 * 심연 드롭 자리 하나에서 원정 룬·장비·강화 재료를 굴린다
 * @param place ABYSS_TO_EXPEDITION.places의 키, region 그 Act의 지역 재료
 * @returns {{ runes: [{ id, tier }], gear: [{ recipe, rarity, sockets }], materials: [{ id, count }], armor: [{ base, tier }] 심연 방어구 }}
 */
export function rollAbyssToExpedition(rng, place, { depth, region, bonus = 1 }) {
  const X = ABYSS_TO_EXPEDITION;
  const P = X.places[place];
  const at = depthBand(depth);
  const band = clampBand(at.band + P.bandBonus);
  const hit = (chance) => rng() < Math.min(1, chance * at.mul * bonus);
  const out = { runes: [], gear: [], materials: [], armor: [] };
  if (hit(P.rune)) out.runes.push({ id: pick(RUNE_IDS, rng), tier: rollRuneTier(rng, band) });
  if (hit(P.gear)) {
    out.gear.push(rollGear(rng, {
      band, charmShare: X.charmShare, bossByproduct: P.bandBonus ? pick(X.bossByproducts, rng) : null, bossShare: X.bossShare,
    }));
  }
  if (P.armor && hit(P.armor)) out.armor.push(rollAbyssArmor(rng, { band, region, boss: P.bandBonus > 0 }));
  if (hit(P.material)) {
    out.materials.push({ id: region, count: X.material.count[band] });
    if (band >= X.material.specialFrom && rng() < X.material.specialChance) out.materials.push({ id: pick(X.material.special, rng), count: 1 });
  }
  return out;
}
