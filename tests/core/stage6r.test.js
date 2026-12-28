// 6R 아이템 그림: 빌려 쓰던 그림을 모두 제 그림으로 바꾼다
import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WEAPON_RECIPES, RECIPES } from '../../src/data/forge.js';
import { RELICS } from '../../src/data/relics.js';
import { MATERIALS } from '../../src/data/materials.js';
import { ABYSS_PERKS } from '../../src/data/abyssBalance.js';
import { dropSpriteName, perkIconName, relicIconName } from '../../src/view/dropArt.js';
import { CHARM_SPRITE } from '../../src/view/runeArt.js';
import { forgeWeaponLook } from '../../src/view/weaponSpriteMapper.js';

const PUBLIC = new URL('../../public/assets/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', PUBLIC), 'utf8'));
const hashOf = (group, name) => manifest[group]?.[name]?.url.split('?v=')[1];
/** 그림이 다 있고 서로 다른 그림인지 (이름만 다르고 내용이 같은 것도 걸러 낸다) */
const allDistinct = (list) => {
  const hashes = list.map(([group, name]) => {
    expect(hashOf(group, name), `${group}/${name}`).toBeTruthy();
    expect(existsSync(new URL(manifest[group][name].url.split('?')[0], PUBLIC)), name).toBe(true);
    return hashOf(group, name);
  });
  expect(new Set(hashes).size).toBe(list.length);
};

describe('6R 하나씩 다른 그림', () => {
  it('원정 무기 64종', () => {
    const ids = Object.keys(WEAPON_RECIPES);
    expect(ids).toHaveLength(64);
    allDistinct(ids.map((id) => ['variants', id]));
    for (const id of ids) expect(manifest.variants[id].grip, id).toHaveLength(2); // 페이퍼돌이 손잡이를 쥔다
  });

  it('유물 20종 · 영웅 특성 15종', () => {
    expect(Object.keys(RELICS)).toHaveLength(20);
    allDistinct(Object.keys(RELICS).map((id) => ['icons', relicIconName(id)]));
    const perks = Object.values(ABYSS_PERKS).flat();
    expect(perks).toHaveLength(15);
    allDistinct(perks.map((p) => ['icons', perkIconName(p.id)]));
  });

  it('원정 부적 10종 · 재료', () => {
    const charms = Object.values(RECIPES).filter((r) => r.kind === 'charm').map((r) => r.id);
    allDistinct(charms.map((id) => ['trinkets', CHARM_SPRITE[id]]));
    allDistinct(Object.keys(MATERIALS).map((id) => ['drops', dropSpriteName({ kind: 'material', id })]));
  });

  it('장착 무기의 모습에 그 무기만의 그림 이름이 담기고, 전투용 속성 그림도 남는다', () => {
    const look = forgeWeaponLook('mage', { recipe: 'w_mage_iceCrystal_miteJaw', level: 3 });
    expect(look.art).toBe('w_mage_iceCrystal_miteJaw');
    expect(manifest.weapons[look.key]).toBeTruthy();
    expect(forgeWeaponLook('mage', null).art).toBeUndefined();
  });
});
