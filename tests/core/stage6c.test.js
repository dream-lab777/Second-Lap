import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { SaveStorage, SAVE_VERSION, graphicsQualityOf } from '../../src/core/saveStorage.js';
import { GRAPHICS_QUALITIES } from '../../src/data/balance.js';
import { GRAPHICS, SPRITE_VIEW } from '../../src/view/theme.js';
import { ParticleBudget, quality, setQuality } from '../../src/view/quality.js';
import { parseManifest, findSprite, SheetPose } from '../../src/view/assetLoader.js';
import { ABYSS_CLASSES } from '../../src/data/abyssClasses.js';
import { ABYSS_BOSSES } from '../../src/data/abyssMonsters.js';
import { ABYSS_HIDDEN_BOSSES } from '../../src/data/abyssMonsters.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { alignFrames, clearWhiteBackground, crop, findCuts } from '../../scripts/build-assets.mjs';
import { ksx1001Hangul } from '../../scripts/subset-font.mjs';

const fakeBackend = (initial = null) => {
  let text = initial;
  return { getItem: () => text, setItem: (_, value) => { text = value; } };
};
const PUBLIC = new URL('../../public/', import.meta.url);

describe('6C 그래픽 품질 설정', () => {
  it('기본은 높음이고, 없거나 이상한 값도 높음', () => {
    for (const bad of [undefined, null, {}, { graphicsQuality: 'ultra' }, { graphicsQuality: 1 }]) expect(graphicsQualityOf(bad)).toBe('high');
    for (const id of GRAPHICS_QUALITIES) expect(graphicsQualityOf({ graphicsQuality: id })).toBe(id);
  });

  it('세이브 버전은 그대로이고 내보내기·불러오기에서 품질과 다른 설정이 남는다', () => {
    expect(SAVE_VERSION).toBe(7);
    const save = new SaveStorage(fakeBackend());
    save.set('settings', { muted: true, gameSpeed: 2, showDamageNumbers: false, graphicsQuality: 'low' });
    const other = new SaveStorage(fakeBackend());
    expect(other.importText(save.exportText()).ok).toBe(true);
    expect(other.get('settings')).toEqual({ muted: true, gameSpeed: 2, showDamageNumbers: false, graphicsQuality: 'low' });
  });

  it('프리셋: 파티클 1 / 0.55 / 0.2, 피해 숫자 60 / 35 / 18, 낮음은 배경 움직임 없음', () => {
    expect(Object.keys(GRAPHICS)).toEqual(GRAPHICS_QUALITIES);
    expect(GRAPHICS_QUALITIES.map((q) => GRAPHICS[q].particles)).toEqual([1, 0.55, 0.2]);
    expect(GRAPHICS_QUALITIES.map((q) => GRAPHICS[q].damagePool)).toEqual([60, 35, 18]);
    expect(GRAPHICS.low.ambient).toBe(0);
  });

  it('파티클 수는 작은 묶음이 자주 와도 합계가 배율을 따른다', () => {
    for (const mul of [1, 0.55, 0.2]) {
      const budget = new ParticleBudget(mul);
      let total = 0;
      for (let i = 0; i < 1000; i++) total += budget.take(3);
      expect(Math.abs(total - 3000 * mul)).toBeLessThanOrEqual(1);
    }
  });

  it('품질을 바꾸면 바로 적용되고 모르는 값은 높음', () => {
    setQuality('low');
    expect(quality).toMatchObject({ id: 'low', damagePool: 18, glow: false });
    setQuality('이상한 값');
    expect(quality).toMatchObject({ id: 'high', damagePool: 60, glow: true });
  });
});

describe('6C 에셋 목록 읽기', () => {
  const sprite = { url: 'sprites/a.webp?v=12ab', role: 'unit', id: 'sword', frameWidth: 64, frameHeight: 64, frames: 2, anchor: [0.4, 0.98], bodyHeight: 50 };
  const make = (over) => parseManifest({ version: 1, ui: {}, sprites: { a: { ...sprite, ...over } } });

  it('목록이 없거나 깨졌으면 비어 있다 (코드 도트로 시작)', () => {
    for (const bad of [null, 'x', [], {}, { version: 2 }, { version: 1, ui: 3, sprites: null }]) expect(parseManifest(bad)).toEqual({ ui: {}, icons: {}, sprites: {}, tiles: {}, drops: {}, weapons: {}, armors: {}, village: {}, runes: {}, trinkets: {}, variants: {} });
    expect(findSprite(parseManifest(null), 'unit', 'sword')).toBeNull();
  });

  it('바른 항목은 역할과 id로 찾고, 등록되지 않은 개체는 null', () => {
    const list = make({});
    expect(findSprite(list, 'unit', 'sword')).toMatchObject({ key: 'sheet-a', frameWidth: 64, anchor: [0.4, 0.98] });
    expect(findSprite(list, 'abyssClass', 'sword')).toBeNull();
    expect(findSprite(list, 'unit', 'mage')).toBeNull();
  });

  it('이상한 항목만 하나씩 버린다', () => {
    for (const over of [{ url: 'https://example.com/a.webp' }, { url: '../a.webp' }, { url: null }, { role: 'x' }, { frames: 3 }, { frameWidth: 0 }, { bodyHeight: 'a' }]) {
      expect(make(over).sprites).toEqual({});
    }
    expect(make({ anchor: [5, 5] }).sprites.a.anchor).toEqual([0.5, 1]);
  });

  it('좌우를 뒤집어도, 배율이 달라져도 발 위치는 같다', () => {
    const pose = new SheetPose(findSprite(make({}), 'unit', 'sword'), 40);
    const calls = {};
    const image = new Proxy({}, { get: (_, name) => (...args) => { calls[name] = args; return image; } });
    pose.apply(image, 100, 200, 1, false);
    expect(calls).toMatchObject({ setFrame: [0], setOrigin: [0.4, 0.98], setPosition: [100, 200 + pose.foot], setScale: [0.8, 0.8] });
    pose.apply(image, 100, 200, -1, true, 1.1, 0.9);
    expect(calls).toMatchObject({ setFrame: [1], setFlipX: [true], setOrigin: [0.6, 0.98], setPosition: [100, 200 + pose.foot] });
  });
});

describe('6C 커밋한 에셋', () => {
  const list = parseManifest(JSON.parse(readFileSync(new URL('assets/manifest.json', PUBLIC), 'utf8')));

  it('목록의 모든 파일이 실제로 있다 (404 없음)', () => {
    const urls = [...Object.values(list.ui), ...Object.values(list.tiles), ...Object.values(list.icons), ...Object.values(list.sprites)].map((a) => a.url.split('?')[0]);
    expect(urls).toHaveLength(218); // 7H 상태 배지 8, 보스 펫 초상화 8, 보스 인장 8, 강화 모루 2, 8A 석문 열쇠 (마을 그림은 따로 센다)
    for (const url of urls) expect(existsSync(new URL(`assets/${url}`, PUBLIC)), url).toBe(true);
  });

  it('소인 4종·직업 5종·보스 8종이 게임 id와 이어진다', () => {
    for (const id of Object.keys(WEAPONS)) {
      expect(findSprite(list, 'unit', id), id).not.toBeNull();
      expect(SPRITE_VIEW.unit[id]).toBeGreaterThan(0);
    }
    for (const id of Object.keys(ABYSS_CLASSES)) expect(findSprite(list, 'abyssClass', id), id).not.toBeNull();
    for (const id of ['golem', 'guardian']) expect(findSprite(list, 'boss', id), id).not.toBeNull();
    for (const id of [...Object.keys(ABYSS_BOSSES), ...Object.keys(ABYSS_HIDDEN_BOSSES)]) expect(findSprite(list, 'abyssBoss', id), id).not.toBeNull();
  });

  it('서브셋 글꼴은 굵기마다 80KB보다 작다', () => {
    for (const f of ['Galmuri11', 'Galmuri11-Bold']) expect(statSync(new URL(`fonts/${f}.woff2`, PUBLIC)).size).toBeLessThan(80 * 1024);
    expect([...ksx1001Hangul()]).toHaveLength(2350);
  });
});

describe('6C 시트 자르기', () => {
  const image = (w, h, fill) => {
    const data = Buffer.alloc(w * h * 4);
    for (let i = 0; i < w * h; i++) data.set(fill, i * 4);
    return { data, w, h };
  };
  const rect = (img, x0, y0, x1, y1, color) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) img.data.set(color, (y * img.w + x) * 4);
  };
  const alpha = (img, x, y) => img.data[(y * img.w + x) * 4 + 3];

  it('흰 배경은 바깥에서 이어진 곳만 지우고 외곽선 안의 흰색은 남긴다', () => {
    const img = image(20, 20, [255, 255, 255, 255]);
    rect(img, 5, 5, 15, 15, [20, 20, 20, 255]);
    rect(img, 8, 8, 12, 12, [255, 255, 255, 255]);
    expect(clearWhiteBackground(img)).toBe(true);
    expect([alpha(img, 0, 0), alpha(img, 5, 5), alpha(img, 10, 10)]).toEqual([0, 255, 255]);
    expect(clearWhiteBackground(image(8, 8, [0, 0, 0, 0]))).toBe(false); // 이미 투명한 시트는 그대로
  });

  it('행 경계는 가운데 근처의 빈 줄에서 고른다', () => {
    const w = new Array(100).fill(9);
    for (let i = 54; i < 58; i++) w[i] = 0;
    expect(findCuts(w, 2)).toEqual([0, 56, 100]);
  });

  it('두 프레임은 위치가 달라도 같은 발 기준점과 같은 배율로 놓인다', () => {
    const a = image(60, 60, [0, 0, 0, 0]);
    const b = image(60, 60, [0, 0, 0, 0]);
    rect(a, 10, 10, 30, 50, [200, 50, 50, 255]);
    rect(b, 25, 5, 45, 45, [200, 50, 50, 255]);
    const { cells, side, anchor } = alignFrames([a, b]);
    expect(Buffer.compare(cells[0].data, cells[1].data)).toBe(0);
    expect(alpha(cells[0], Math.round(anchor[0] * side), Math.round(anchor[1] * side) - 1)).toBe(255);
  });

  it('뒤집어 자르면 좌우가 바뀐다', () => {
    const img = image(4, 1, [0, 0, 0, 0]);
    rect(img, 0, 0, 1, 1, [9, 9, 9, 255]);
    expect(alpha(crop(img, [0, 4, 0, 1], true), 3, 0)).toBe(255);
  });
});
