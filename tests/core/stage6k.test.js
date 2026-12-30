import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { dropSpriteName, dropTier, dropColor, dropLabel, skillIconName, relicIconName, perkIconName, emphasize } from '../../src/view/dropArt.js';
import { CHARM_SPRITE, GEM_SPRITE, RUNE_SPRITE } from '../../src/view/runeArt.js';
import { MYTHIC_SPRITE } from '../../src/view/weaponSpriteMapper.js';
import { DROP_FX, DROP_VIEW, GRAPHICS } from '../../src/view/theme.js';
import { parseManifest } from '../../src/view/assetLoader.js';
import { MATERIALS } from '../../src/data/materials.js';
import { RUNES } from '../../src/data/runes.js';
import { RECIPES } from '../../src/data/forge.js';
import { RELICS } from '../../src/data/relics.js';
import { ABYSS_GEMS } from '../../src/data/abyssSkills.js';
import { ABYSS_EQUIPMENT } from '../../src/data/abyssEquipment.js';
import { ABYSS_PERKS } from '../../src/data/abyssBalance.js';
import { SAVE_VERSION } from '../../src/core/saveStorage.js';

const manifest = parseManifest(JSON.parse(readFileSync(new URL('../../public/assets/manifest.json', import.meta.url), 'utf8')));
const ICONS = ['shard', 'summon', 'relic', 'merge', 'rally', 'dash', 'attack', 'map', 'bag', 'portal', 'speed', 'settings', 'hero_summon', 'exit'].map((n) => `hud_${n}`)
  .concat(['heavy_mine', 'fireball', 'earth_slam', 'whirlwind', 'weapon_clone', 'blink_strike', 'weapon_throw', 'sawblade', 'chain_lightning', 'meteor'].map((n) => `skill_${n}`));
const DROPS = ['rock_ore', 'iron_ingot', 'ice_crystal', 'gear_part', 'lava_core', 'abyss_crystal', 'gold_coin', 'boss_trophy', 'weapon_pickaxe', 'weapon_hammer',
  'weapon_sword', 'weapon_staff', 'charm', 'rune_stone', 'skill_gem', 'summon_ticket'].map((n) => `drop_${n}`);
/** 6R 코드로 그린 재료 그림 */
const MATS = ['mite_jaw', 'beetle_shell', 'golem_core', 'guardian_heart', 'rune_extractor', 'mythic_core'].map((n) => `mat_${n}`);

describe('6K 그림 등록', () => {
  it('HUD·스킬 아이콘 24종과 드롭 16종이 목록과 폴더에 있다', () => {
    expect(ICONS.length + DROPS.length).toBeGreaterThanOrEqual(36);
    for (const name of ICONS) expect(manifest.icons[name], name).toBeTruthy();
    for (const name of DROPS) expect(manifest.drops[name], name).toBeTruthy();
    for (const e of [...ICONS.map((n) => manifest.icons[n]), ...DROPS.map((n) => manifest.drops[n])]) {
      expect(existsSync(new URL(`../../public/assets/${e.url}`, import.meta.url)), e.url).toBe(true);
    }
  });

  it('세이브 버전은 7이다 (6L)', () => expect(SAVE_VERSION).toBe(7));
});

describe('아이템 → 드롭 그림', () => {
  it('재료마다 그림이 있고 지역·보스 재료가 구분된다', () => {
    for (const id of Object.keys(MATERIALS)) expect([...DROPS, ...MATS]).toContain(dropSpriteName({ id }));
    expect(dropSpriteName({ id: 'rockShard' })).toBe('drop_rock_ore');
    expect(dropSpriteName({ id: 'iceCrystal' })).toBe('drop_ice_crystal');
    expect(dropSpriteName({ id: 'golemCore' })).toBe('mat_golem_core');
  });

  it('원정 장비는 병종별 무기, 부적은 테마 그림(6N), 방어구는 제 그림', () => {
    const want = { pickaxe: 'drop_weapon_pickaxe', hammer: 'drop_weapon_hammer', sword: 'drop_weapon_sword', mage: 'drop_weapon_staff' };
    for (const r of Object.values(RECIPES)) {
      expect(dropSpriteName({ kind: 'gear', id: r.id, rarity: 1 })).toBe({ charm: CHARM_SPRITE[r.id], armor: r.id }[r.kind] ?? (r.mythic ? MYTHIC_SPRITE[r.id] : want[r.frame]));
    }
  });

  it('심연 장비·젬·룬·소환권·정수', () => {
    for (const [base, e] of Object.entries(ABYSS_EQUIPMENT)) {
      expect(dropSpriteName({ kind: 'equip', base, tier: 1 }).startsWith('eq_')).toBe(e.slot === 'weapon' && !e.mythic);
    }
    for (const g of Object.values(ABYSS_GEMS)) expect(dropSpriteName({ kind: 'gem', id: g.id, tier: 1 })).toBe(GEM_SPRITE[g.id]);
    for (const id of Object.keys(RUNES)) expect(dropSpriteName({ kind: 'rune', id, tier: 1 })).toBe(RUNE_SPRITE[id]);
    expect(dropSpriteName({ kind: 'rune' })).toBe('drop_rune_stone');
    expect(dropSpriteName({ kind: 'ticket' })).toBe('drop_summon_ticket');
    expect(dropSpriteName({ kind: 'essence' })).toBe('drop_abyss_crystal');
  });

  it('액티브 스킬·유물·특성마다 등록된 아이콘이 있다', () => {
    const has = (n) => !!(manifest.icons[n] ?? manifest.drops[n]);
    const actives = Object.values(ABYSS_GEMS).filter((g) => g.kind === 'active').map((g) => skillIconName(g.id));
    expect(actives.every((n) => n && has(n))).toBe(true);
    expect(new Set(actives).size).toBe(actives.length);
    for (const id of Object.keys(RELICS)) expect(has(relicIconName(id)), id).toBe(true);
    for (const p of Object.values(ABYSS_PERKS).flat()) expect(has(perkIconName(p.id)), p.id).toBe(true);
  });
});

describe('드롭 이펙트 등급', () => {
  const active = Object.values(ABYSS_GEMS).find((g) => g.kind === 'active').id;
  const rune = Object.keys(RUNES)[0];
  const weapon = Object.values(RECIPES).find((r) => r.kind === 'weapon' && !r.boss).id;
  const bossWeapon = Object.values(RECIPES).find((r) => r.boss).id;

  it('룬 T1~T5는 일반·고급·희귀·에픽·에픽', () => {
    expect([1, 2, 3, 4, 5].map((tier) => dropTier({ kind: 'rune', id: rune, tier }))).toEqual(['common', 'uncommon', 'rare', 'epic', 'epic']);
  });

  it('액티브 젬은 희귀부터, 장비는 희귀도, 보스 장비와 소환권은 에픽', () => {
    expect(dropTier({ kind: 'gem', id: active, tier: 1 })).toBe('rare');
    expect(dropTier({ kind: 'gem', id: active, tier: 4 })).toBe('epic');
    expect([1, 2, 3, 4].map((rarity) => dropTier({ kind: 'gear', id: weapon, rarity }))).toEqual(['common', 'uncommon', 'epic', 'epic']);
    expect([1, 2, 3, 4].map((tier) => dropTier({ kind: 'equip', base: 'rustyPick', tier }))).toEqual(['common', 'uncommon', 'epic', 'epic']);
    expect(dropTier({ kind: 'gear', id: bossWeapon, rarity: 1 })).toBe('epic');
    expect(dropTier({ kind: 'ticket' })).toBe('epic');
    expect(dropTier({ id: 'rockShard' })).toBe('common');
    expect(dropTier({ id: 'golemCore' })).toBe('rare');
  });

  it('등급이 오를수록 오래 머물고 연출이 는다', () => {
    const order = ['common', 'uncommon', 'rare', 'epic'];
    const rest = order.map((t) => DROP_VIEW.restMs[t]);
    expect(rest).toEqual([...rest].sort((a, b) => a - b));
    expect(order.map((t) => !!DROP_FX[t].ring)).toEqual([false, true, true, true]);
    expect(order.map((t) => !!DROP_FX[t].beam)).toEqual([false, false, true, true]);
    expect(order.map((t) => !!DROP_FX[t].aura)).toEqual([false, false, false, true]);
    expect(DROP_FX.epic.beam.h).toBeGreaterThan(DROP_FX.rare.beam.h);
    expect(['high', 'medium', 'low'].map((q) => GRAPHICS[q].beamLayers)).toEqual([3, 2, 1]);
    expect(DROP_VIEW.bannerMs).toBe(2200);
  });

  it('에픽은 보라, 전설은 금색이고 이름에 등급이 붙는다', () => {
    expect(dropColor({ kind: 'gear', id: weapon, rarity: 3 })).not.toBe(dropColor({ kind: 'gear', id: weapon, rarity: 4 }));
    expect(dropLabel({ kind: 'gear', id: weapon, rarity: 4 })).toMatch(/^\[전설\]/);
    expect(emphasize('공격력 +20%')).toBe('공격력 <strong>+20%</strong>');
  });
});
