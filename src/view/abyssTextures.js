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
  createAbyss5bArt(bake);
}

/** 5B 도트: Act 보스 3종, 히든 보스 3종과 반사 수정, 상자 3등급(닫힘/열림), 상인, 포탈 */
function createAbyss5bArt(bake) {
  const B = ABYSS_VIEW.bosses;
  // Act 1 동굴 군주: 바위 갑옷 거구, 금광석 왕관, 큰 주먹
  bake('abyss-boss-caveLord', 34, 34, (a) => {
    const c = B.caveLord;
    a.ellipse(16, 20, 12, 11, c.body).shadeEdge(c.body, c.dark);
    a.rect(8, 12, 16, 3, c.light).line(10, 22, 15, 25, c.dark).line(18, 17, 21, 21, c.dark);
    a.poly([[9, 10], [11, 3], [13, 9], [16, 2], [19, 9], [21, 3], [23, 10]], c.ore).line(11, 4, 11, 8, WHITE).set(16, 3, WHITE);
    a.rect(19, 14, 3, 2, c.eye).rect(24, 14, 3, 2, c.eye).set(20, 14, WHITE).set(25, 14, WHITE);
    a.rect(25, 21, 8, 8, c.light).rect(25, 28, 8, 1, c.dark).rect(32, 21, 1, 8, c.dark); // 주먹
    a.rect(1, 20, 6, 7, c.dark).rect(1, 20, 6, 1, c.body);
    a.rect(10, 30, 5, 3, c.dark).rect(18, 30, 5, 3, c.dark);
    for (const [x, y] of [[12, 19], [16, 27], [9, 25]]) a.rect(x, y, 2, 2, c.ore);
    a.outline(O);
  });
  // Act 2 수정 여왕: 수정 왕관과 펼친 결정 날개, 드레스
  bake('abyss-boss-crystalQueen', 34, 34, (a) => {
    const c = B.crystalQueen;
    a.poly([[2, 8], [12, 16], [4, 22]], c.light, 0.85).poly([[32, 8], [22, 16], [30, 22]], c.light, 0.85);
    a.poly([[17, 13], [6, 32], [28, 32]], c.body).shadeEdge(c.body, c.dark);
    a.line(17, 15, 12, 31, c.light).line(17, 15, 22, 31, c.dark);
    a.disc(17, 10, 5.2, 0xdfe8ff).set(19, 9, c.eye).set(15, 9, c.eye).rect(16, 12, 3, 1, c.dark);
    a.poly([[11, 6], [12, 0], [14, 4], [17, 0], [20, 4], [22, 0], [23, 6]], c.light).set(17, 2, c.eye);
    a.poly([[10, 20], [8, 15], [12, 18]], c.ore).poly([[24, 20], [26, 15], [22, 18]], c.ore);
    a.outline(O);
  });
  // Act 3 심연의 거신: 검은 돌 거인, 갈라진 틈에서 용암 빛
  bake('abyss-boss-abyssColossus', 34, 34, (a) => {
    const c = B.abyssColossus;
    a.rect(6, 6, 22, 24, c.body).set(6, 6, null).set(27, 6, null).shadeEdge(c.body, c.dark);
    a.rect(2, 8, 6, 10, c.light).rect(26, 8, 6, 10, c.light).rect(2, 8, 6, 1, shade(c.light, 1.2)).rect(26, 8, 6, 1, shade(c.light, 1.2));
    a.line(10, 12, 14, 20, c.eye).line(14, 20, 12, 27, c.eye).line(20, 22, 25, 27, c.eye).line(19, 10, 22, 14, c.ore);
    a.rect(18, 9, 9, 4, c.dark).rect(20, 10, 2, 2, c.ore).rect(24, 10, 2, 2, c.ore).set(21, 10, WHITE).set(25, 10, WHITE);
    a.rect(8, 30, 7, 3, c.dark).rect(19, 30, 7, 3, c.dark);
    a.poly([[10, 6], [12, 1], [14, 6]], c.light).poly([[20, 6], [22, 1], [24, 6]], c.light);
    a.outline(O);
  });
  // 히든 1 공허의 포식자: 이빨 달린 거대한 아가리와 촉수
  bake('abyss-boss-voidDevourer', 36, 36, (a) => {
    const c = B.voidDevourer;
    for (const [x, y] of [[5, 30], [12, 33], [24, 33], [31, 30]]) a.line(18, 22, x, y, c.dark, 1, 3).set(x, y, c.light);
    a.disc(18, 17, 14, c.body).shadeEdge(c.body, c.dark);
    a.ring(18, 17, 12, 1, c.light, 0.55);
    a.ellipse(22, 20, 8, 5, 0x0a0414);
    for (let i = 0; i < 6; i++) a.poly([[15 + i * 2.5, 15], [16.2 + i * 2.5, 18], [17.4 + i * 2.5, 15]], WHITE).poly([[15 + i * 2.5, 25], [16.2 + i * 2.5, 22], [17.4 + i * 2.5, 25]], c.ore);
    a.disc(14, 9, 2.4, c.eye).disc(22, 8, 2.8, c.eye).set(14, 9, WHITE).set(23, 7, WHITE).disc(9, 14, 1.4, c.eye);
    a.outline(O);
  });
  // 히든 2 수정 거울 군주: 마름모 거울 몸통, 가운데 눈, 떠 있는 조각
  bake('abyss-boss-crystalMirror', 36, 36, (a) => {
    const c = B.crystalMirror;
    a.poly([[18, 1], [32, 18], [18, 35], [4, 18]], c.body).shadeEdge(c.body, c.dark);
    a.poly([[18, 5], [28, 18], [18, 31], [8, 18]], c.light, 0.55);
    a.line(18, 1, 18, 35, c.dark).line(4, 18, 32, 18, c.dark).line(11, 9, 25, 27, c.light, 0.6);
    a.ellipse(20, 18, 5, 3.2, c.ore).disc(21, 18, 1.8, 0x1c0d38).set(22, 17, c.eye);
    a.poly([[1, 6], [4, 2], [6, 7]], c.light).poly([[30, 29], [34, 27], [33, 33]], c.light);
    a.outline(O);
  });
  // 히든 3 심연의 대장장이: 모루 머리띠, 큰 망치, 가죽 앞치마와 불씨
  bake('abyss-boss-abyssalSmith', 36, 36, (a) => {
    const c = B.abyssalSmith;
    a.ellipse(15, 21, 10, 11, c.body).shadeEdge(c.body, c.dark);
    a.rect(9, 20, 12, 12, 0x6b3d24).rect(9, 20, 12, 1, 0x8a5a32).set(14, 26, c.eye).set(15, 27, c.ore);
    a.disc(16, 10, 6, 0xc49a7a).rect(18, 8, 2, 2, c.eye).set(18, 8, WHITE);
    a.poly([[9, 11], [16, 19], [23, 11], [21, 16], [16, 22], [11, 16]], 0x2a1a14); // 수염
    a.rect(9, 3, 14, 3, c.light).rect(11, 2, 10, 1, shade(c.light, 1.3)); // 모루 머리띠
    a.line(24, 28, 29, 8, 0x5a3a22, 1, 2); // 망치 자루
    a.rect(25, 2, 10, 7, c.light).rect(25, 2, 10, 1, shade(c.light, 1.3)).rect(34, 2, 1, 7, c.dark).rect(25, 5, 10, 1, c.eye, 0.8);
    a.rect(8, 31, 5, 3, c.dark).rect(17, 31, 5, 3, c.dark);
    a.set(5, 14, c.ore).set(3, 9, c.eye).set(7, 6, c.ore);
    a.outline(O);
  });
  // 반사 수정 (거울 군주가 세운다)
  bake('abyss-mirrorCrystal', 12, 16, (a) => {
    const c = B.crystalMirror;
    a.poly([[6, 0], [11, 8], [6, 15], [1, 8]], c.body).shadeEdge(c.body, c.dark);
    a.poly([[6, 2], [9, 8], [6, 13]], c.light, 0.8).line(6, 0, 6, 15, c.dark);
    a.outline(O);
  });

  // 상자: 닫힘 / 열림 (16×14)
  for (const [tier, c] of Object.entries(ABYSS_VIEW.chests)) {
    bake(`abyss-chest-${tier}`, 16, 14, (a) => {
      a.rect(1, 6, 14, 7, c.wood).rect(1, 6, 14, 1, c.light);
      a.rect(1, 2, 14, 4, c.wood).rect(2, 1, 12, 1, c.light).rect(1, 2, 14, 1, c.light);
      a.rect(3, 1, 2, 12, c.band).rect(11, 1, 2, 12, c.band).rect(1, 5, 14, 1, c.band);
      a.rect(7, 4, 2, 4, c.lock).set(7, 6, O);
      if (tier === 'abyss') a.set(4, 8, c.lock).set(12, 10, c.lock);
      a.outline(O);
    });
    bake(`abyss-chest-${tier}-open`, 16, 14, (a) => {
      a.rect(1, 0, 14, 3, shade(c.wood, 0.7)).rect(3, 0, 2, 3, c.band).rect(11, 0, 2, 3, c.band); // 젖힌 뚜껑
      a.rect(2, 4, 12, 3, 0x1a1410);
      a.rect(1, 6, 14, 7, c.wood).rect(1, 6, 14, 1, c.light).rect(3, 6, 2, 7, c.band).rect(11, 6, 2, 7, c.band);
      a.outline(O);
    });
  }
  // 떠돌이 상인: 두건, 등짐, 손에 든 등불 (14×18)
  bake('abyss-merchant', 16, 18, (a) => {
    const m = ABYSS_VIEW.merchant;
    a.rect(0, 5, 6, 9, m.pack).rect(0, 5, 6, 1, shade(m.pack, 1.3)).rect(1, 8, 4, 1, shade(m.pack, 0.7));
    a.poly([[8, 3], [3, 17], [14, 17]], m.robe).line(8, 5, 5, 16, m.robeLight);
    a.disc(8, 5, 3.6, m.hood).ellipse(9, 6, 2, 1.8, m.skin).set(10, 6, O);
    a.line(11, 10, 14, 10, m.skin).line(14, 10, 14, 12, O).rect(13, 12, 3, 3, m.lamp).set(14, 13, WHITE);
    a.outline(O);
  });
  // 포탈: 회전시킬 소용돌이 고리 (흰색으로 그리고 색을 입힌다)
  bake('abyss-portal', 24, 24, (a) => {
    a.disc(12, 12, 11, WHITE, 0.25).ring(12, 12, 10, 2, WHITE).ring(12, 12, 6.5, 1.2, WHITE, 0.8);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      a.line(12 + Math.cos(ang) * 3, 12 + Math.sin(ang) * 3, 12 + Math.cos(ang + 0.9) * 9, 12 + Math.sin(ang + 0.9) * 9, WHITE, 0.9);
    }
    a.disc(12, 12, 2.2, WHITE);
  });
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
