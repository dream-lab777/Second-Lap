import { TILE, COLORS, PIXEL, ABYSS_VIEW } from './theme.js';
import { PixelArt, bakeArt, shade } from './pixelArt.js';

const P = PIXEL.scale;
const O = COLORS.outline;
const WHITE = 0xffffff;
export const ABYSS_TILE_VARIANTS = 3;

/** 심연 타일과 몬스터 도트 그림 (MVP 5A). 원정 텍스처(textures.js)를 만든 뒤 부른다 */
export function createAbyssTextures(scene) {
  if (scene.textures.exists('abyss-wall')) return;
  const bake = (key, w, h, draw, scale = P) => {
    const art = new PixelArt(w, h);
    draw(art);
    bakeArt(scene, key, art, scale);
  };
  const T = TILE / P;
  for (const [b, look] of Object.entries(ABYSS_VIEW.biomes)) {
    for (let v = 0; v < ABYSS_TILE_VARIANTS; v++) {
      bake(`abyss-rock-${b}-${v}`, T, T, (a) => stone(a, look.rock, v, false));
      bake(`abyss-hard-${b}-${v}`, T, T, (a) => stone(a, look.hard, v, true));
    }
    bake(`abyss-floor-${b}`, T, T, (a) => {
      a.rect(0, 0, T, T, look.floor);
      for (let i = 0; i < 5; i++) a.set((i * 7 + 3) % T, (i * 11 + 5) % T, shade(look.floor, 1.25));
    });
  }
  for (let v = 0; v < ABYSS_TILE_VARIANTS; v++) {
    bake(`abyss-gold-${v}`, T, T, (a) => {
      stone(a, ABYSS_VIEW.biomes[1].rock, v, false);
      const g = ABYSS_VIEW.gold;
      for (const [x, y, r] of [[5, 5, 2.2], [11, 9, 2.6], [6, 12, 1.6], [12, 3, 1.4]]) a.disc(x + v, y, r, g.base).set(x + v - 1, y - 1, g.light);
    });
    bake(`abyss-crystal-${v}`, T, T, (a) => {
      stone(a, ABYSS_VIEW.biomes[2].hard, v, true);
      const c = ABYSS_VIEW.crystal;
      a.poly([[4 + v, 14], [7 + v, 3], [9 + v, 14]], c.base).poly([[9, 14], [12, 6], [14, 14]], c.dark).line(7 + v, 4, 7 + v, 12, c.light);
    });
  }
  bake('abyss-gate', T, T, (a) => {
    const g = ABYSS_VIEW.gate;
    a.rect(0, 0, T, T, g.dark);
    for (let x = 1; x < T; x += 4) a.rect(x, 0, 2, T, g.base).rect(x, 0, 1, T, g.light);
    a.rect(0, 7, T, 2, g.light, 0.8);
  });
  bake('abyss-wall', T, T, (a) => stone(a, ABYSS_VIEW.wall, 0, true));
  bake('abyss-arena', T, T, (a) => {
    a.rect(0, 0, T, T, ABYSS_VIEW.arena);
    a.rect(0, 0, T, 1, shade(ABYSS_VIEW.arena, 1.3)).rect(0, 0, 1, T, shade(ABYSS_VIEW.arena, 1.3));
  });

  // 몬스터: 오른쪽을 바라보는 모습 (14×14 도트)
  const M = ABYSS_VIEW.monsters;
  bake('abyss-oreSlime', 14, 14, (a) => {
    a.ellipse(7, 9, 6, 4.5, M.oreSlime).shadeEdge(M.oreSlime, shade(M.oreSlime, 0.7));
    a.rect(4, 7, 2, 2, ABYSS_VIEW.gold.base).rect(8, 10, 2, 1, ABYSS_VIEW.gold.light);
    a.set(10, 7, WHITE).set(11, 7, O);
    a.outline(O);
  });
  bake('abyss-sonicBat', 16, 12, (a) => {
    const c = M.sonicBat;
    a.poly([[1, 3], [7, 6], [3, 10]], shade(c, 0.8)).poly([[15, 3], [9, 6], [13, 10]], shade(c, 0.8));
    a.disc(8, 6.5, 3, c).set(9, 5, WHITE).set(7, 5, WHITE);
    a.outline(O);
  });
  bake('abyss-caveMole', 14, 12, (a) => {
    const c = M.caveMole;
    a.ellipse(6.5, 7, 6, 4.5, c).shadeEdge(c, shade(c, 0.7));
    a.disc(12, 7, 1.6, 0xf5a3a3).set(10, 5, O).rect(1, 10, 3, 1, 0xe8d8c0).rect(8, 10, 3, 1, 0xe8d8c0);
    a.outline(O);
  });
  bake('abyss-crystalSpider', 16, 12, (a) => {
    const c = M.crystalSpider;
    for (const x of [4, 7, 10]) a.line(x, 6, x - 3, 1, O).line(x, 6, x - 3, 11, O);
    a.ellipse(7, 6, 4.5, 3.5, c).disc(12, 6, 2.2, shade(c, 0.8)).set(13, 5, WHITE);
    a.poly([[5, 3], [7, 0], [8, 3]], ABYSS_VIEW.crystal.light);
    a.outline(O);
  });
  bake('abyss-frostSpirit', 12, 14, (a) => {
    const c = M.frostSpirit;
    a.disc(6, 6, 4.5, c, 0.85).poly([[2, 8], [6, 13], [10, 8]], c, 0.6);
    a.set(5, 5, 0x2a6a9a).set(8, 5, 0x2a6a9a);
    a.outline(O);
  });
  bake('abyss-lavaImp', 12, 14, (a) => {
    const c = M.lavaImp;
    a.ellipse(6, 8, 4, 5, c).shadeEdge(c, shade(c, 0.65));
    a.poly([[3, 4], [2, 0], [5, 3]], shade(c, 0.6)).poly([[9, 4], [10, 0], [7, 3]], shade(c, 0.6));
    a.set(8, 7, 0xffe08a).rect(4, 11, 4, 1, 0xffd23f);
    a.outline(O);
  });
  bake('abyss-fossilGolem', 16, 16, (a) => {
    const c = M.fossilGolem;
    a.rect(3, 3, 10, 11, c).shadeEdge(c, shade(c, 0.7));
    a.line(5, 6, 10, 6, 0xf2ead6).line(5, 9, 10, 9, 0xf2ead6).line(7, 5, 7, 11, 0xf2ead6);
    a.rect(12, 5, 3, 3, shade(c, 0.85)).set(11, 4, 0xff8a3d);
    a.outline(O);
  });
  bake('abyss-abyssWraith', 14, 16, (a) => {
    const c = M.abyssWraith;
    a.disc(7, 6, 5, c, 0.8).poly([[2, 7], [4, 15], [7, 11], [10, 15], [12, 7]], c, 0.55);
    a.rect(5, 5, 1, 2, WHITE).rect(9, 5, 1, 2, WHITE);
    a.outline(O);
  });
  // 원거리 탄
  bake('abyss-shot', 6, 6, (a) => a.disc(3, 3, 2.8, WHITE).disc(3, 3, 1.4, WHITE));
}

/** 돌 타일: 밝은 윗면, 어두운 아랫면, 변형마다 다른 금과 점 */
function stone(a, c, v, hard) {
  const n = a.w;
  a.rect(0, 0, n, n, c.base);
  a.rect(0, 0, n, 1, c.light).rect(0, 0, 1, n, c.light).rect(0, n - 1, n, 1, c.dark).rect(n - 1, 0, 1, n, c.dark);
  const spots = [[3, 4], [10, 3], [6, 10], [12, 12], [2, 13], [9, 7]];
  spots.forEach(([x, y], i) => {
    if ((i + v) % 3 === 0) return;
    a.set(x, y, c.dark).set(x + 1, y, c.light);
  });
  if (hard) a.line(2 + v, 2, 7 + v, 7, c.dark).line(7 + v, 7, 6 + v, 13, c.dark).line(10, 9 - v, 14, 11, c.dark);
}
