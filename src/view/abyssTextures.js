import { TILE, COLORS, PIXEL, ABYSS_VIEW, CAMP_VIEW } from './theme.js';
import { PixelArt, bakeArt, shade } from './pixelArt.js';

const P = PIXEL.scale;
const O = COLORS.outline;
const WHITE = 0xffffff;
export const ABYSS_TILE_VARIANTS = 3;

/** 7F 원정 둥지에서도 나오는 심연 몬스터의 코드 도트 (정식 그림을 못 읽었을 때) */
export function createAbyssMobTextures(scene) {
  if (scene.textures.exists('abyss-oreSlime')) return;
  createMonsterArt((key, w, h, draw) => {
    const art = new PixelArt(w, h);
    draw(art);
    bakeArt(scene, key, art, P);
  });
}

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

  // 몬스터 8종: 오른쪽을 바라보는 16×16 도트 (5C). 펫과 도감 아이콘도 같은 그림을 쓴다
  createAbyssMobTextures(scene);
  // 원거리 탄
  bake('abyss-shot', 6, 6, (a) => a.disc(3, 3, 2.8, WHITE).disc(3, 3, 1.4, WHITE));
  createAbyss5bArt(bake);
  // 6F 바라보는 방향 화살표: 오른쪽을 가리키는 갈매기 (어두운 테두리, 금색 끝, 청록 날개)
  const A = ABYSS_VIEW.aimMarker;
  bake('aim-chevron', 8, 9, (a) => a.grid(['xx......', 'xcxx....', 'xcccxx..', '.xcccgx.', '..xcgggx', '.xcccgx.', 'xcccxx..', 'xcxx....', 'xx......'],
    { x: A.shadow, c: A.wing, g: A.tip }));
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
  // 6Y 캠프 횃불 2컷 (10×20)
  const TC = CAMP_VIEW.torch;
  for (const f of [0, 1]) {
    bake(`abyss-torch-${f}`, 10, 20, (a) => {
      a.rect(4, 8, 2, 11, TC.post).rect(4, 8, 1, 11, shade(TC.post, 1.3)).rect(3, 18, 4, 1, TC.band).rect(3, 8, 4, 2, TC.band);
      a.outline(O);
      const [red, orange, core] = TC.flame;
      if (f) a.rect(3, 3, 4, 5, red).rect(5, 1, 1, 2, red).rect(4, 4, 2, 4, orange).rect(4, 6, 2, 2, core);
      else a.rect(3, 4, 4, 4, red).rect(4, 2, 2, 2, red).rect(4, 4, 2, 3, orange).rect(4, 6, 2, 2, core);
    });
  }
  // 6Y 캠프 돌길 (16×16): 크기가 다른 납작한 돌
  bake('abyss-camp-path', 16, 16, (a) => {
    const c = CAMP_VIEW.path;
    a.rect(0, 0, 16, 16, c.gap);
    for (const [x, y, w, h] of [[1, 1, 6, 5], [8, 0, 7, 6], [0, 7, 5, 4], [6, 7, 5, 5], [12, 7, 4, 4], [1, 12, 7, 4], [9, 13, 6, 3]]) {
      a.rect(x, y, w, h, c.stone).rect(x, y, w - 1, 1, c.light).rect(x, y, 1, h - 1, c.light).rect(x + 1, y + h - 1, w - 1, 1, c.dark);
    }
  });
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

/**
 * 5C 일반 몬스터 8종과 7G 6종 16×16 도트. 몸통 → 음영 → 무늬 → 눈 → 외곽선 순으로 그린다
 * (오른쪽을 본다. 화면에서 flipX로 뒤집고, 걸음마다 바운스)
 */
export function createMonsterArt(bake) {
  const M = ABYSS_VIEW.monsters;
  const G = ABYSS_VIEW.gold;
  const eye = (a, x, y) => a.set(x, y, WHITE).set(x + 1, y, O).set(x, y + 1, O);
  // 광석 슬라임: 물방울 몸, 등에 박힌 금광석, 반짝이는 하이라이트
  bake('abyss-oreSlime', 16, 16, (a) => {
    const c = M.oreSlime;
    a.ellipse(8, 10.5, 7, 5, c).poly([[5, 7], [8, 2], [11, 7]], c);
    a.shadeEdge(c, shade(c, 0.65));
    a.ellipse(7, 13, 5, 1.6, shade(c, 0.8));
    a.rect(4, 7, 2, 2, G.base).set(4, 7, G.light).rect(8, 4, 2, 2, G.base).set(8, 4, G.light).rect(6, 11, 2, 1, G.dark);
    a.set(6, 5, shade(c, 1.5)).set(5, 6, shade(c, 1.5));
    eye(a, 11, 8);
    a.set(13, 11, O).set(12, 11, O);
    a.outline(O);
  });
  // 초음파 박쥐: 뾰족 귀, 펼친 막 날개(뼈대 선), 송곳니
  bake('abyss-sonicBat', 16, 16, (a) => {
    const c = M.sonicBat;
    const d = shade(c, 0.7);
    a.poly([[0, 5], [6, 7], [5, 12], [3, 10], [1, 11]], d).poly([[16, 5], [10, 7], [11, 12], [13, 10], [15, 11]], d);
    a.line(1, 5, 5, 11, shade(c, 0.5)).line(15, 5, 11, 11, shade(c, 0.5));
    a.ellipse(8, 9, 3.4, 4, c).shadeEdge(c, d);
    a.poly([[5, 6], [5, 2], [7, 5]], c).poly([[11, 6], [11, 2], [9, 5]], c).set(5, 4, 0xf5a3c8).set(11, 4, 0xf5a3c8);
    a.set(7, 8, 0xff4f6a).set(10, 8, 0xff4f6a);
    a.set(8, 11, WHITE).set(10, 11, WHITE);
    a.outline(O);
  });
  // 동굴 두더지: 둥근 몸, 분홍 코, 큰 삽 발톱, 작은 눈
  bake('abyss-caveMole', 16, 16, (a) => {
    const c = M.caveMole;
    a.ellipse(7, 9.5, 6.5, 5, c).shadeEdge(c, shade(c, 0.65));
    a.ellipse(6, 11, 4, 2.4, shade(c, 1.25));
    a.disc(14, 9, 1.8, 0xf5a3a3).set(14, 8, 0xffd0d0);
    a.set(11, 7, O).set(12, 7, O);
    a.rect(9, 13, 4, 2, 0xe8d8c0).set(9, 15, 0xc8b8a0).set(11, 15, 0xc8b8a0).rect(2, 13, 3, 2, 0xe8d8c0);
    a.line(3, 5, 5, 4, shade(c, 1.3)).line(7, 4, 9, 4, shade(c, 1.3));
    a.outline(O);
  });
  // 수정 거미: 다리 8개, 등에 솟은 수정 결정, 붉은 눈 여럿
  bake('abyss-crystalSpider', 16, 16, (a) => {
    const c = M.crystalSpider;
    const d = shade(c, 0.55);
    for (const [x, k] of [[4, -1], [6, 0], [8, 1], [10, 2]]) a.line(x, 9, x - 3 + k, 4, d).line(x - 3 + k, 4, x - 4 + k, 6, d).line(x, 10, x - 3 + k, 15, d);
    a.ellipse(7, 9.5, 4.5, 3.4, shade(c, 0.85)).shadeEdge(shade(c, 0.85), d);
    a.disc(12.5, 9.5, 2.6, c).shadeEdge(c, d);
    a.poly([[5, 7], [6, 1], [8, 7]], ABYSS_VIEW.crystal.light).poly([[8, 7], [10, 3], [10, 7]], ABYSS_VIEW.crystal.base);
    a.set(13, 8, 0xff3b5a).set(14, 9, 0xff3b5a).set(12, 8, 0xff8a9a);
    a.line(15, 10, 15, 11, WHITE);
    a.outline(O);
  });
  // 서리 정령: 흔들리는 반투명 불꽃 몸, 얼음 왕관, 눈송이 반짝임
  bake('abyss-frostSpirit', 16, 16, (a) => {
    const c = M.frostSpirit;
    a.disc(8, 7.5, 5, c, 0.9).poly([[3, 9], [5, 15], [7, 11], [9, 15], [11, 11], [13, 9]], c, 0.65);
    a.disc(8, 7, 3, WHITE, 0.55);
    a.poly([[4, 4], [5, 0], [7, 3], [8, 0], [9, 3], [11, 0], [12, 4]], 0x8fe8ff).set(8, 1, WHITE);
    a.rect(6, 6, 1, 2, 0x2a6a9a).rect(10, 6, 1, 2, 0x2a6a9a).set(8, 9, 0x2a6a9a);
    a.set(1, 7, WHITE).set(14, 12, WHITE).set(15, 5, 0x8fe8ff);
    a.outline(O);
  });
  // 용암 임프: 뿔, 박쥐 날개, 갈라진 용암 무늬 배, 갈고리 꼬리
  bake('abyss-lavaImp', 16, 16, (a) => {
    const c = M.lavaImp;
    const d = shade(c, 0.6);
    a.poly([[1, 5], [5, 7], [4, 11]], d).poly([[15, 5], [11, 7], [12, 11]], d);
    a.ellipse(8, 9.5, 4, 5, c).shadeEdge(c, d);
    a.poly([[5, 6], [3, 1], [7, 5]], shade(c, 0.45)).poly([[11, 6], [13, 1], [9, 5]], shade(c, 0.45));
    a.line(7, 10, 8, 13, 0xffd23f).line(9, 9, 8, 11, 0xffe08a);
    a.set(9, 7, 0xffe08a).set(11, 7, 0xffe08a).set(10, 9, O);
    a.line(4, 13, 1, 14, d).set(1, 13, d);
    a.outline(O);
  });
  // 화석 골렘: 바위 몸에 박힌 갈비뼈 화석, 이끼, 빛나는 눈, 넓은 어깨
  bake('abyss-fossilGolem', 16, 16, (a) => {
    const c = M.fossilGolem;
    a.rect(3, 4, 10, 10, c).set(3, 4, null).set(12, 4, null).shadeEdge(c, shade(c, 0.65));
    a.rect(1, 5, 3, 6, shade(c, 0.85)).rect(12, 5, 4, 6, shade(c, 0.85)).rect(12, 10, 4, 2, shade(c, 0.7));
    a.line(5, 7, 10, 7, 0xf2ead6).line(5, 9, 10, 9, 0xf2ead6).line(5, 11, 9, 11, 0xf2ead6).line(7, 6, 7, 12, 0xd8ccb0);
    a.rect(4, 4, 3, 1, 0x6fa85a).set(10, 13, 0x6fa85a);
    a.rect(9, 2, 4, 3, shade(c, 1.1)).set(11, 3, 0xff8a3d).set(12, 3, 0xffd23f);
    a.rect(4, 14, 3, 2, shade(c, 0.6)).rect(9, 14, 3, 2, shade(c, 0.6));
    a.outline(O);
  });
  // 심연 망령: 두건 쓴 유령, 너덜한 옷자락, 빈 눈의 보랏빛, 떠도는 영혼 불꽃
  bake('abyss-abyssWraith', 16, 16, (a) => {
    const c = M.abyssWraith;
    const d = shade(c, 0.55);
    a.disc(8, 6, 5, d, 0.95).poly([[3, 7], [3, 15], [6, 12], [8, 15], [10, 12], [13, 15], [13, 7]], c, 0.7);
    a.ellipse(9, 7, 3, 2.6, 0x140a24);
    a.rect(8, 6, 1, 2, 0xff4fd8).rect(10, 6, 1, 2, 0xff4fd8).set(8, 6, WHITE);
    a.line(4, 4, 6, 2, shade(c, 1.4));
    a.disc(14, 3, 1.2, 0xe8d8ff, 0.8).set(1, 11, 0xe8d8ff);
    a.outline(O);
  });
  // 7G 미믹: 이빨이 돋은 열린 상자와 혀. 닫힌 모습은 평범한 상자
  bake('abyss-mimic', 16, 16, (a) => {
    const c = M.mimic;
    a.rect(2, 9, 12, 6, c).rect(2, 2, 12, 4, shade(c, 1.2)).rect(2, 6, 12, 3, 0x2a1014);
    a.rect(2, 11, 12, 1, 0x767f80).rect(2, 3, 12, 1, 0x767f80);
    for (const x of [3, 6, 9, 12]) a.set(x, 6, WHITE).set(x + 1, 8, WHITE);
    a.rect(8, 8, 3, 4, 0xe2557a).set(5, 4, 0xffd23f).set(10, 4, 0xffd23f);
    a.outline(O);
  });
  bake('abyss-mimicClosed', 16, 16, (a) => {
    const c = ABYSS_VIEW.chests.normal;
    a.rect(2, 4, 12, 11, c.wood).rect(2, 4, 12, 2, c.light).rect(2, 8, 12, 1, c.band).rect(7, 7, 2, 3, c.lock);
    a.outline(O);
  });
  // 형광 해파리: 빛나는 갓과 늘어진 촉수
  bake('abyss-glowJelly', 16, 16, (a) => {
    const c = M.glowJelly;
    for (const x of [4, 7, 10, 12]) a.line(x, 8, x - 1 + (x % 3), 14, shade(c, 0.75));
    a.ellipse(8, 6, 6, 4.6, c, 0.9).shadeEdge(c, shade(c, 0.6)).ellipse(7, 4.5, 3, 1.6, WHITE, 0.7);
    a.set(10, 7, O).set(12, 7, O).set(5, 7, 0xffb3f0);
    a.outline(O);
  });
  // 서리 늑대: 낮은 몸, 뾰족 귀, 북슬 꼬리
  bake('abyss-frostWolf', 16, 16, (a) => {
    const c = M.frostWolf;
    a.poly([[0, 5], [4, 8], [2, 11]], shade(c, 1.25)).ellipse(7, 9, 5, 3.2, c).ellipse(12, 7, 3, 2.6, c);
    a.shadeEdge(c, shade(c, 0.65)).poly([[10, 5], [10, 1], [12, 4]], c).rect(14, 8, 2, 1, WHITE);
    for (const x of [3, 6, 9, 11]) a.rect(x, 11, 1, 4, shade(c, 0.75));
    a.set(12, 6, 0x2a6a9a).set(15, 7, O);
    a.outline(O);
  });
  // 고대 감시안: 놋쇠 테를 두른 큰 외눈
  bake('abyss-ancientEye', 16, 16, (a) => {
    a.disc(8, 8, 6.4, 0xa87f45).shadeEdge(0xa87f45, shade(0xa87f45, 0.6)).disc(8.5, 8, 4.2, WHITE).disc(9.5, 8, 2.4, M.ancientEye).set(10, 8, O).set(9, 7, WHITE);
    a.rect(7, 0, 2, 2, 0xe0b060).rect(7, 14, 2, 2, 0xe0b060);
    a.outline(O);
  });
  // 불꽃 전갈: 집게와 말아 올린 꼬리 끝의 불꽃
  bake('abyss-flameScorpion', 16, 16, (a) => {
    const c = M.flameScorpion;
    for (const x of [5, 8, 10]) a.line(x, 11, x - 2, 15, shade(c, 0.5));
    a.ellipse(8, 10.5, 5, 2.8, c).shadeEdge(c, shade(c, 0.6)).line(4, 9, 1, 5, c, 1, 2).line(1, 5, 4, 2, c, 1, 2);
    a.disc(5, 2, 1.4, 0xffd23f).disc(14, 8, 1.8, shade(c, 1.2)).disc(14, 12, 1.6, shade(c, 1.2)).set(11, 9, WHITE);
    a.outline(O);
  });
  // 공허 나방: 눈 무늬가 있는 보랏빛 날개
  bake('abyss-voidMoth', 16, 16, (a) => {
    const c = M.voidMoth;
    a.poly([[7, 7], [0, 1], [1, 9]], c).poly([[9, 7], [16, 1], [15, 9]], c).poly([[7, 9], [2, 15], [6, 13]], shade(c, 0.7)).poly([[9, 9], [14, 15], [10, 13]], shade(c, 0.7));
    a.disc(3.5, 6, 1.4, 0xff4fd8).disc(12.5, 6, 1.4, 0xff4fd8).ellipse(8, 9, 1.6, 4.4, 0x2a1a4a).set(7, 6, WHITE).set(9, 6, WHITE);
    a.outline(O);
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
