// 연락장 21번: [무기] 스킬과 전투 화면이 손에 든 무기와 같은 그림을 쓴다
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { ABYSS_EQUIPMENT } from '../../src/data/abyssEquipment.js';
import { ABYSS_CLASSES } from '../../src/data/abyssClasses.js';
import { RECIPES } from '../../src/data/forge.js';
import { abyssWeaponLook, forgeWeaponLook, weaponPicture, weaponSkin } from '../../src/view/weaponSpriteMapper.js';

const manifest = JSON.parse(readFileSync(new URL('../../public/assets/manifest.json', import.meta.url), 'utf8'));
const has = (name) => !!(manifest.weapons[name] ?? manifest.variants[name]);
const weapons = Object.keys(ABYSS_EQUIPMENT).filter((id) => ABYSS_EQUIPMENT[id].slot === 'weapon');

describe('무기 그림', () => {
  it.each(weapons)('심연 무기 %s: 분신·톱날·투척 그림이 손에 든 그림과 같고 정식 그림이다', (base) => {
    const skin = weaponSkin('miner', { base, tier: 3 }, has);
    expect(skin.key).toBe(abyssWeaponLook('miner', { base, tier: 3 }).key);
    expect(skin.drawn).toBe(true);
  });

  it('적월의 대지팡이는 신화 전용 그림', () => expect(weaponSkin('miner', { base: 'crimsonStaff', tier: 4 }, has).key).toBe('myth_moonstaff'));

  it('맨손이면 곡괭이로 고정하지 않고 직업 기본 무기를 쓴다', () => {
    for (const id of Object.keys(ABYSS_CLASSES)) {
      expect(weaponSkin(id, { base: null, tier: 0 }, has)).toMatchObject({ key: abyssWeaponLook(id, null).key, drawn: true });
      expect(weaponSkin(id, null, has).key).toBe(abyssWeaponLook(id, null).key);
    }
  });

  it('그림을 못 읽었을 때만 같은 종류의 코드 도트로 물러난다', () => {
    expect(weaponSkin('miner', { base: 'quakeMaul', tier: 1 }, () => false)).toMatchObject({ key: 'tool-hammer', drawn: false });
  });

  it('원정 무기는 전투에서도 무기마다 다른 그림을 쓰고, 못 읽으면 종류·속성 그림을 쓴다', () => {
    const list = Object.values(RECIPES).filter((r) => r.kind === 'weapon' && !r.mythic);
    const keys = list.map((r) => weaponPicture(forgeWeaponLook(r.frame, { recipe: r.id, level: 0 }), has));
    expect(new Set(keys).size).toBe(64);
    const look = forgeWeaponLook(list[0].frame, { recipe: list[0].id, level: 0 });
    expect(weaponPicture(look, () => false)).toBe(look.key);
  });

  it('코드 도트(tool-*)는 예비 그림을 정하는 세 파일에서만 부른다', () => {
    const dir = new URL('../../src/view/', import.meta.url);
    const users = readdirSync(dir).filter((f) => f.endsWith('.js') && /`tool-\$/.test(readFileSync(new URL(f, dir), 'utf8')));
    expect(users.sort()).toEqual(['AbyssWorldView.js', 'UnitView.js', 'weaponSpriteMapper.js']);
  });
});
