import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { ABYSS_BOSSES, ABYSS_MONSTERS } from '../../src/data/abyssMonsters.js';
import { ABYSS_GEMS } from '../../src/data/abyssSkills.js';
import { ABYSS_GEM_LEVEL } from '../../src/data/abyssBalance.js';
import { ELEMENT_IDS } from '../../src/data/elements.js';
import { ENHANCE } from '../../src/data/forge.js';
import { RUNES } from '../../src/data/runes.js';
import { formatRuneEffect, runeScale } from '../../src/core/forgeLogic.js';
import { formatGemEffect } from '../../src/core/abyss/abyssSkillEngine.js';
import { SAVE_VERSION } from '../../src/core/saveStorage.js';
import { ABYSS_VIEW, SPRITE_VIEW } from '../../src/view/theme.js';
import { poolEntry } from '../../src/data/monsterPool.js';
import { monsterHeight } from '../../src/view/monsterArt.js';
import { findSprite, iconHtml, parseManifest, sheetPose, spriteIcon } from '../../src/view/assetLoader.js';
import { elementBadge, elementIcon } from '../../src/view/elementBadge.js';
import { petsHtml } from '../../src/view/abyssBoardHtml.js';
import { defaultAbyss } from '../../src/core/abyss/abyssProfile.js';
import { clearEnclosedWhite, clearPaleRim, shrinkDots } from '../../scripts/build-assets.mjs';

const PUBLIC = new URL('../../public/', import.meta.url);
const list = parseManifest(JSON.parse(readFileSync(new URL('assets/manifest.json', PUBLIC), 'utf8')));
const fileOf = (a) => fileURLToPath(new URL(`assets/${a.url.split('?')[0]}`, PUBLIC));
const NAV = ['expedition', 'forge', 'gear', 'codex', 'abyss'];

describe('6D 커밋한 에셋', () => {
  it('일반 몬스터 24종·상자 3등급·상인·포탈이 게임 id와 이어지고 표시 높이가 있다', () => {
    const monsters = Object.keys(ABYSS_MONSTERS);
    expect(monsters).toHaveLength(24); // 7F 원정 10종 + 심연 8종 + 7G 6종
    for (const id of monsters) {
      expect(findSprite(list, poolEntry(id).sheet, id), id).toMatchObject({ frameWidth: 64, frameHeight: 64 });
      expect(monsterHeight(id), id).toBeGreaterThan(0);
    }
    for (const id of [...Object.values(ABYSS_VIEW.chestArt), 'merchant', 'portal']) {
      expect(findSprite(list, 'abyssObject', id), id).not.toBeNull();
      expect(SPRITE_VIEW.abyssObject[id], id).toBeGreaterThan(0);
    }
  });

  it('메뉴 5종·속성 5종 아이콘은 48×48 투명 WebP다', async () => {
    const names = [...NAV.map((n) => `icon_nav_${n}`), ...ELEMENT_IDS.map((e) => `icon_elem_${e}`)];
    expect(Object.keys(list.icons).filter((n) => n.startsWith('icon_')).sort()).toEqual([...names].sort()); // 6K의 hud_·skill_은 stage6k에서 본다
    for (const name of names) {
      expect(existsSync(fileOf(list.icons[name])), name).toBe(true);
      const { data, info } = await sharp(fileOf(list.icons[name])).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      expect([info.width, info.height], name).toEqual([48, 48]);
      expect(data[3], name).toBe(0);
    }
  });

  it('모든 스프라이트의 네 모서리는 투명하고 흰 배경이 남지 않았다', async () => {
    for (const s of Object.values(list.sprites)) {
      const { data, info } = await sharp(fileOf(s)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      expect([info.width, info.height], s.key).toEqual([s.frameWidth * 2, s.frameHeight]);
      expect([data[3], data[(info.width - 1) * 4 + 3]], s.key).toEqual([0, 0]);
      let white = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] && Math.min(data[i], data[i + 1], data[i + 2]) >= 252) white++;
      expect(white / (data.length / 4), s.key).toBeLessThan(0.01);
    }
  });
});

describe('6D 그림이 없을 때', () => {
  it('목록에 없는 아이콘·초상화는 글자나 빈 문자열로 대신하고 장면 그림은 null이다', () => {
    expect(iconHtml('icon_nav_forge', '⚒')).toBe('⚒');
    for (const id of ELEMENT_IDS) expect(elementIcon(id).length, id).toBeGreaterThan(0);
    expect(elementBadge('fire')).toContain('▲');
    expect(spriteIcon('abyssMonster', 'oreSlime')).toBe('');
    const scene = { textures: { exists: () => false } };
    for (const id of Object.keys(ABYSS_MONSTERS)) expect(sheetPose(scene, 'abyssMonster', id, 30)).toBeNull();
    for (const id of ['chest_normal', 'merchant', 'portal']) expect(sheetPose(scene, 'abyssObject', id, 30)).toBeNull();
  });

  it('펫 도감은 그림이 없으면 이름 첫 글자로 돌아간다', () => {
    const profile = defaultAbyss();
    profile.pets.captured.oreSlime = { count: 1, level: 1 };
    expect(petsHtml(profile)).toContain('<i>광</i>');
  });

  it('이상한 아이콘 주소는 버린다', () => {
    const icons = { a: { url: 'icons/a.webp?v=1', width: 48, height: 48 }, b: { url: 'https://example.com/b.webp' }, c: 3 };
    expect(Object.keys(parseManifest({ version: 1, icons }).icons)).toEqual(['a']);
  });
});

describe('6D 룬·젬 설명', () => {
  it('젬 설명은 Lv 1→5까지 단계마다 바뀐다', () => {
    for (const g of Object.values(ABYSS_GEMS)) {
      const texts = Array.from({ length: ABYSS_GEM_LEVEL.max }, (_, i) => formatGemEffect(g.id, i + 1));
      expect(new Set(texts).size, g.id).toBe(ABYSS_GEM_LEVEL.max);
      expect(texts.join(''), g.id).not.toMatch(/undefined|NaN/);
    }
  });

  it('룬 설명은 등급과 사용 레벨을 따라간다 (6H: 강화와 무관)', () => {
    const at = (id, tier, level) => formatRuneEffect({ id, tier, level });
    for (const id of Object.keys(RUNES)) {
      expect(at(id, 1, 10), id).not.toBe(at(id, 1, 1));
      expect(at(id, 5, 1), id).not.toBe(at(id, 1, 1));
    }
  });

  it('세이브 버전은 6이다 (6H)', () => {
    expect(SAVE_VERSION).toBe(7);
    expect(Object.keys(ABYSS_BOSSES)).toHaveLength(3);
  });
});

describe('6D 시트 다듬기', () => {
  const image = (w, h, fill) => ({ data: Buffer.from(Array.from({ length: w * h }, () => fill).flat()), w, h });
  const rect = (img, x0, y0, x1, y1, c) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) img.data.set(c, (y * img.w + x) * 4);
  };
  const alpha = (img, x, y) => img.data[(y * img.w + x) * 4 + 3];

  it('갇힌 넓은 순백만 지우고, 작은 눈과 회백색 수염은 남긴다', () => {
    const img = image(40, 40, [40, 30, 30, 255]);
    rect(img, 2, 2, 14, 14, [255, 255, 255, 255]);
    rect(img, 20, 20, 23, 23, [255, 255, 255, 255]);
    rect(img, 25, 2, 38, 14, [238, 236, 230, 255]);
    clearEnclosedWhite(img, 90);
    expect([alpha(img, 5, 5), alpha(img, 21, 21), alpha(img, 30, 5)]).toEqual([0, 255, 255]);
  });

  it('옅은 테두리는 지우고 색이 있는 테두리와 안쪽은 남긴다', () => {
    const img = image(9, 9, [0, 0, 0, 0]);
    rect(img, 1, 1, 8, 8, [220, 220, 222, 255]);
    rect(img, 2, 2, 7, 7, [60, 40, 90, 255]);
    rect(img, 4, 4, 5, 5, [240, 240, 240, 255]);
    clearPaleRim(img);
    expect([alpha(img, 1, 1), alpha(img, 2, 2), alpha(img, 4, 4)]).toEqual([0, 255, 255]);
  });

  it('도트 격자로 줄이면 도트 한 칸이 한 픽셀이 된다', () => {
    const img = image(16, 8, [10, 20, 30, 255]);
    rect(img, 8, 0, 16, 8, [200, 100, 50, 255]);
    const s = shrinkDots(img, 2, 1);
    expect([...s.data]).toEqual([10, 20, 30, 255, 200, 100, 50, 255]);
  });
});
