// 6H 원정 장비·룬 드롭 굴리기 (제작을 대신한다). 수치는 data/gearDrops.js. 순수 함수
import { GEAR_RARITIES, DROP_BANDS, STAGE_BANDS, GEAR_DROPS } from '../data/gearDrops.js';
import { WEAPON_RECIPES, CHARM_RECIPES, FORGE_FRAMES, FORGE_REGIONS, FORGE_BYPRODUCTS, weaponRecipeId } from '../data/forge.js';
import { ARMORS, ARMOR_RULES } from '../data/armors.js';
import { pickWeighted } from './rng.js';

const FRAMES = Object.keys(FORGE_FRAMES);
const REGIONS = Object.keys(FORGE_REGIONS);
const NORMAL_BY = Object.values(FORGE_BYPRODUCTS).filter((b) => !b.boss).map((b) => b.id);
const NORMAL_CHARMS = Object.values(CHARM_RECIPES).filter((c) => !c.boss);
const pick = (list, rng) => list[Math.floor(rng() * list.length)];

export const clampBand = (n) => Math.min(DROP_BANDS.length - 1, Math.max(0, n));
/** 원정 스테이지의 드롭 구간 번호 */
export const stageBand = (stageNumber) => STAGE_BANDS.filter((b) => stageNumber >= b.from).at(-1)?.band ?? 0;

export const rollRarity = (rng, band) => pickWeighted(DROP_BANDS[clampBand(band)].gear, rng) + 1;
export const rollRuneTier = (rng, band) => pickWeighted(DROP_BANDS[clampBand(band)].rune, rng) + 1;
export const rollSockets = (rng, rarity) => pickWeighted(GEAR_RARITIES[rarity].sockets, rng) + 1;

/**
 * 장비 하나를 굴린다
 * @param opts band 드롭 구간, region 지역 주재료(없으면 무작위), bossByproduct 보스 부산물 id(있으면 bossShare 확률로 그 보스 장비),
 *   charmShare 부적 비율, bossShare 보스 장비 비율
 * @returns {{ recipe, rarity, sockets: number }} sockets는 무기만 1~3, 부적은 0
 */
export function rollGear(rng, { band = 0, region = null, bossByproduct = null, charmShare = 0.25, bossShare = 0 } = {}) {
  const rarity = rollRarity(rng, band);
  const boss = !!bossByproduct && rng() < bossShare;
  if (rng() < charmShare) {
    const pool = boss ? Object.values(CHARM_RECIPES).filter((c) => c.byproduct === bossByproduct) : NORMAL_CHARMS;
    return { recipe: pick(pool, rng).id, rarity, sockets: 0 };
  }
  const by = boss ? bossByproduct : pick(NORMAL_BY, rng);
  const at = region && FORGE_REGIONS[region] ? region : pick(REGIONS, rng);
  const recipe = weaponRecipeId(pick(FRAMES, rng), at, by);
  return { recipe: WEAPON_RECIPES[recipe].id, rarity, sockets: rollSockets(rng, rarity) };
}

/**
 * 6L 방어구 하나를 굴린다 (소켓 없음)
 * @param opts region 지역 주재료의 방어구, bossByproduct 보스 부산물(있으면 bossShare로 그 보스 방어구), abyss 심연이면 abyssShare로 심연 로브
 */
export function rollArmor(rng, { band = 0, region = null, bossByproduct = null, abyss = false } = {}) {
  const rarity = rollRarity(rng, band);
  const all = Object.values(ARMORS);
  const R = ARMOR_RULES;
  const special = bossByproduct && rng() < R.bossShare ? all.filter((a) => a.byproduct === bossByproduct)
    : abyss && rng() < R.abyssShare ? all.filter((a) => a.abyss) : [];
  const normal = all.filter((a) => !a.boss && !a.abyss);
  const local = normal.filter((a) => a.region === region);
  return { recipe: pick(special.length ? special : local.length ? local : normal, rng).id, rarity, sockets: 0 };
}

/** 드롭 자리(GEAR_DROPS의 키) 하나를 굴려 나온 장비 목록. bonus는 드롭 확률 배율 */
export function rollGearDrops(rng, place, { band, region, bossByproduct = null, bonus = 1 }) {
  const def = GEAR_DROPS[place];
  let count = def.guaranteed ?? 0;
  if (rng() < Math.min(1, def.chance * bonus)) count += 1;
  const out = Array.from({ length: count }, () => rollGear(rng, { band, region, bossByproduct, charmShare: def.charm, bossShare: def.boss }));
  if (rng() < Math.min(1, def.armor * bonus)) out.push(rollArmor(rng, { band, region, bossByproduct }));
  return out;
}
