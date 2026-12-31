// 6N 룬·젬·부적·인챈트 그림 짝짓기: 게임 id → 그림 이름(public/assets/runes, trinkets)과 정사각 칸 HTML. 상태는 읽지 않는다
import { ABYSS_EQUIPMENT } from '../data/abyssEquipment.js';
import { TIER_COLORS } from '../data/growth.js';
import { abyssEquipElement } from '../core/elementEffects.js';
import { MYTHIC_SPRITE, weaponSpriteKey, abyssWeaponKind } from './weaponSpriteMapper.js';
import { dropUrl } from './assetLoader.js';

/** 원정 룬 12종 */
export const RUNE_SPRITE = {
  runeStone: 'rune_stone', runeIron: 'rune_iron', runeWind: 'rune_wind', runeFlame: 'rune_flame',
  runeFang: 'rune_fang', runeAbyss: 'rune_abyss', runeEmber: 'rune_ember', runeFrost: 'rune_frost',
  runeBolt: 'rune_bolt', runeLeech: 'rune_leech', runePierce: 'rune_pierce', runeLuck: 'rune_luck',
};
/** 심연 액티브 젬 10종 + 보조 룬 16종 */
export const GEM_SPRITE = {
  heavyStrike: 'gem_heavy_mine', fireball: 'gem_fireball', earthSlam: 'gem_earth_slam', spinSlash: 'gem_whirlwind',
  weaponClone: 'gem_weapon_clone', flickerStrike: 'gem_blink_strike', weaponThrow: 'gem_weapon_throw', orbitSaw: 'gem_sawblade',
  chainLightning: 'gem_chain_lightning', meteorDrop: 'gem_meteor',
  miningFocus: 'sup_mine', widerArea: 'sup_area', quickCast: 'sup_haste', heavyPower: 'sup_power',
  novaCast: 'sup_nova', vortexPull: 'sup_vortex', multiProjectile: 'sup_multishot', blastWave: 'sup_blast',
  chainBounce: 'sup_chain', echo: 'sup_echo', forkSplit: 'sup_fork', returnBoomerang: 'sup_return',
  extraSummon: 'sup_summon', chainHop: 'sup_blink_leap', autoTrigger: 'sup_auto_cast', shatterBlast: 'sup_shatter',
};
/** 심연 부적 7종·인챈트 7종 (1:1). 무기 7종은 손에 드는 그림 eq_*를 그대로 쓴다 */
export const TRINKET_SPRITE = {
  lanternCharm: 'charm_magma_heart', ironWard: 'charm_iron_shield', swiftFeather: 'charm_clockwork_spark', hunterFang: 'charm_abyss_eye',
  luckyCoin: 'charm_lucky_clover', stoneHeart: 'charm_miner_stone', echoBell: 'charm_ancient_rune',
  goldLump: 'ench_iron_ring', crystalCore: 'ench_frost_seal', obsidianShard: 'ench_flame_seal', abyssPearl: 'ench_void_crystal',
  stormSigil: 'ench_volt_seal', voidEmber: 'ench_berserk_fang', deepAmber: 'ench_guardian_crown',
};
/** 원정 부적 10종. 6R부터 하나씩 다른 그림을 쓴다 */
export const CHARM_SPRITE = {
  charmQuarry: 'charm_miner_stone', charmFrost: 'charm_ice_drop', charmCog: 'charm_clockwork_spark', charmEmber: 'charm_magma_heart',
  charmGale: 'charm_gale_feather', charmLeech: 'charm_blood_fang', charmBulwark: 'charm_iron_shield', charmShatter: 'charm_ancient_rune',
  charmGolem: 'charm_golem_heart', charmWarden: 'charm_warden_seal',
};
/** 룬워드가 깨어났을 때의 그림 */
export const RUNEWORD_SPRITE = 'gem_runeword_core';

/** 룬·젬 id → 그림 이름. 모르면 null */
export const gemSpriteName = (id) => RUNE_SPRITE[id] ?? GEM_SPRITE[id] ?? null;

/** 심연 장비 베이스 → 그림 이름 */
export const abyssGearSprite = (base) => MYTHIC_SPRITE[base] ?? ABYSS_EQUIPMENT[base]?.look ?? (ABYSS_EQUIPMENT[base]?.slot === 'weapon'
  ? weaponSpriteKey(abyssWeaponKind(base), abyssEquipElement(base)) : TRINKET_SPRITE[base] ?? null);

/** 룬·젬 그림 하나 (글자나 단색 칸으로 대신하지 않는다) */
export const gemPic = (id, cls = '') => {
  const url = dropUrl(gemSpriteName(id));
  return url ? `<img class="slot-art gem-pic ${cls}" src="${url}" alt="" draggable="false" />` : `<i class="slot-art gem-pic ${cls}"></i>`;
};

export const tierColorOf = (tier) => TIER_COLORS[tier - 1];

/** 정사각 칸: 어두운 바탕 + 등급 색 테두리 2px + 모서리에 작은 T등급·레벨 */
export const gemSlot = (id, { tier = null, level = null, cls = '' } = {}) => `<span class="gem-slot ${cls}"${tier ? ` style="--tier:${tierColorOf(tier)}"` : ''}>${gemPic(id)}${tier ? `<em class="gs-tier">T${tier}</em>` : ''}${level ? `<em class="gs-lv">Lv.${level}</em>` : ''}</span>`;
