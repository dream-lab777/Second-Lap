// MVP 6E: 원정·심연 지형 타일과 원정 잡몹·포탑·수정·깃발 도트
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { coverMark, clearBrightRim, alignFrames, clearEnclosedWhite } from '../../scripts/build-assets.mjs';
import { parseManifest, findSprite, tileKey, smoothShrink } from '../../src/view/assetLoader.js';
import { tileLook } from '../../src/view/AbyssWorldView.js';
import { EXP_TILE_VIEW, SPRITE_VIEW, ABYSS_VIEW, THEME_VIEW } from '../../src/view/theme.js';
import { TILE_CODES as T } from '../../src/core/abyss/AbyssMap.js';
import { THEMES } from '../../src/data/stages.js';

const dir = new URL('../../public/assets/', import.meta.url);
const list = parseManifest(JSON.parse(readFileSync(new URL('manifest.json', dir), 'utf8')));
const fileOf = (a) => new URL(a.url.split('?')[0], dir);
const pixels = (a) => sharp(readFileSync(fileOf(a))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const ABYSS_TILES = ['floor_act1', 'floor_act2', 'floor_act3', 'floor_arena', 'rock', 'hard_rock', 'gold', 'crystal', 'boss_wall', 'gate_closed', 'gate_open', 'arena_wall'];

/** 단색 그림에 사각형을 칠한다 */
const paint = (w, h, rects) => {
  const data = Buffer.alloc(w * h * 4);
  for (const [x0, y0, x1, y1, c] of rects) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.set(c, (y * w + x) * 4);
  return { data, w, h };
};

describe('6E 빌드 스크립트', () => {
  it('별표 자리를 같은 타일의 다른 자리나 좌우 대칭 자리로 덮는다', () => {
    const star = [255, 255, 255, 255];
    const a = paint(10, 10, [[0, 0, 10, 10, [9, 9, 9, 255]], [7, 7, 9, 9, star]]);
    coverMark(a, { box: [0.6, 0.6, 1, 1], from: [0, 0] });
    expect([...a.data].filter((v, i) => i % 4 === 0 && v === 255)).toHaveLength(0);
    const b = paint(10, 10, [[0, 0, 5, 10, [5, 6, 7, 255]], [5, 0, 10, 10, star]]);
    coverMark(b, { box: [0.5, 0, 1, 1], mirror: true });
    expect([...b.data.subarray(9 * 4, 10 * 4)]).toEqual([5, 6, 7, 255]);
  });

  it('여러 조각으로 된 그림(떠 있는 수정과 받침)은 통째로 바닥에 맞춘다', () => {
    const body = [40, 40, 40, 255];
    const make = (gap) => paint(40, 40, [[10, 2, 20, 16, body], [10, 16 + gap, 20, 20 + gap, body]]);
    const { cells, side, anchor } = alignFrames([make(6), make(8)], 0, true);
    // 받침 바닥이 두 프레임 모두 발 기준점에 온다 (수정만 보면 받침이 아래로 밀린다)
    const lowest = cells.map(({ data }) => {
      for (let y = side - 1; y >= 0; y--) for (let x = 0; x < side; x++) if (data[(y * side + x) * 4 + 3]) return y;
      return -1;
    });
    expect(lowest[0]).toBe(lowest[1]);
    expect(Math.abs(lowest[0] - anchor[1] * side)).toBeLessThanOrEqual(1);
  });

  it('블록 테두리의 유난히 밝은 회색 도트만 지운다', () => {
    const img = paint(16, 16, [[0, 0, 16, 16, [50, 48, 55, 255]], [6, 0, 8, 1, [190, 190, 195, 255]], [8, 8, 9, 9, [190, 190, 195, 255]]]);
    clearBrightRim(img);
    expect(img.data[6 * 4 + 3]).toBe(0);
    expect(img.data[(8 * 16 + 8) * 4 + 3]).toBe(255);
    expect(img.data[3]).toBe(255);
  });

  it('fromY 위쪽의 흰 덩어리는 건드리지 않는다 (수정의 반짝임)', () => {
    const img = paint(12, 20, [[0, 0, 12, 20, [20, 20, 20, 255]], [3, 2, 8, 6, [255, 255, 255, 255]], [3, 12, 8, 16, [255, 255, 255, 255]]]);
    clearEnclosedWhite(img, 10, 10);
    expect(img.data[(3 * 12 + 4) * 4 + 3]).toBe(255);
    expect(img.data[(13 * 12 + 4) * 4 + 3]).toBe(0);
  });
});

describe('6E 에셋 목록', () => {
  it('원정 4테마 × 6종 타일이 64×64로 있다', async () => {
    for (const theme of Object.keys(THEMES)) for (const kind of ['outer', 'inner', 'relic', 'nest', 'core', 'floor']) {
      const t = list.tiles[`tile_exp_${theme}_${kind}`];
      expect(t, `${theme} ${kind}`).toBeTruthy();
      expect(existsSync(fileOf(t))).toBe(true);
      const { info } = await pixels(t);
      expect([info.width, info.height]).toEqual([64, 64]);
    }
  });

  it('심연 타일 12종이 있고 타일은 모두 36종이다', () => {
    for (const name of ABYSS_TILES) expect(list.tiles[`tile_abyss_${name}`], name).toBeTruthy();
    expect(Object.keys(list.tiles)).toHaveLength(36);
  });

  it('바닥 타일은 빈 도트와 별표(흰 도트)가 없다', async () => {
    const floors = Object.entries(list.tiles).filter(([name]) => name.includes('floor'));
    expect(floors).toHaveLength(8);
    for (const [name, t] of floors) {
      const { data } = await pixels(t);
      let bad = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 255 || Math.min(data[i], data[i + 1], data[i + 2]) > 235) bad++;
      expect(bad, name).toBe(0);
    }
  });

  it('잡몹·포탑·수정·깃발이 제 역할로 있고 화면 높이가 정해져 있다', () => {
    const wants = [['mob', 'mite'], ['mob', 'beetle'], ['expObject', 'turret'], ['expObject', 'powerCrystal'], ['expObject', 'rallyFlag'], ['abyssMonster', 'mirrorCrystal']];
    for (const [role, id] of wants) {
      expect(findSprite(list, role, id), id).toMatchObject({ frameWidth: 64, frameHeight: 64 });
      expect(SPRITE_VIEW[role][id], id).toBeGreaterThan(0);
    }
  });
});

describe('6E 타일 고르기와 폴백', () => {
  it('목록에 타일이 없거나 틀린 항목이면 빠진다', () => {
    expect(parseManifest({ version: 1 }).tiles).toEqual({});
    expect(parseManifest({ version: 1, tiles: { a: { url: 3 }, b: null } }).tiles).toEqual({});
  });

  it('읽지 못한 텍스처는 null이라 코드 도트를 쓴다', () => {
    const scene = { textures: { exists: (k) => k === 'tile_abyss_rock' } };
    expect(tileKey(scene, 'tile_abyss_rock')).toBe('tile_abyss_rock');
    expect(tileKey(scene, 'tile_abyss_gold')).toBeNull();
  });

  it('Canvas 렌더러면 축소 필터를 건드리지 않는다', () => {
    expect(() => { smoothShrink(null, null); smoothShrink({}, undefined); }).not.toThrow();
  });

  it('심연의 모든 타일 코드와 상황이 있는 그림을 가리킨다', () => {
    for (const code of Object.values(T)) for (const biome of [1, 2, 3]) for (const dim of [false, true]) for (const row of [false, true]) {
      const look = tileLook(code, biome, dim, row);
      expect(list.tiles[look.key], look.key).toBeTruthy();
      if (look.floor) expect(ABYSS_VIEW.tiles.floorTint[look.floor]).toBeGreaterThan(0);
    }
    expect(tileLook(T.gate, 1, false, true).key).toBe('tile_abyss_gate_closed');
    expect(tileLook(T.empty, 1, false, true).key).toBe('tile_abyss_gate_open');
    expect(tileLook(T.arena, 1, true, false).key).toBe('tile_abyss_floor_arena');
    expect(tileLook(T.wall, 1, true, false).key).toBe('tile_abyss_arena_wall');
    expect(tileLook(T.wall, 1, false, false).key).toBe('tile_abyss_boss_wall');
  });

  it('원정 테마마다 바닥 색과 파편 색이 있다', () => {
    for (const theme of Object.keys(THEME_VIEW)) {
      expect(EXP_TILE_VIEW.floorTint[theme], theme).toBeGreaterThan(0);
      expect(EXP_TILE_VIEW.debris[theme].shell, theme).toHaveLength(3);
      for (const kind of Object.values(EXP_TILE_VIEW.kinds)) expect(list.tiles[`tile_exp_${theme}_${kind}`]).toBeTruthy();
    }
  });
});
