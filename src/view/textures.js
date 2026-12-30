import { TILE, COLORS, BLOCK_COLORS, WEAPON_COLORS, MONSTER_COLORS, PIXEL } from './theme.js';
import { PixelArt, bakeArt, shade } from './pixelArt.js';

export const BLOCK_VARIANTS = 3;
export const CRACK_STAGES = 3;

const P = PIXEL.scale; // 도트 1칸 = 월드 P픽셀
const WOOD = 0x8a5a33;
const STEEL = 0xd5dde2;
const WHITE = 0xffffff;
const O = COLORS.outline;

/**
 * 이미지 파일 없이 도트 그림으로 텍스처를 만든다 (MVP 4.5B).
 * 텍스처 이름과 화면 크기는 도형 시절과 같아서 view 코드를 바꾸지 않아도 된다.
 * 블록 16×16 도트, 소인 몸통 10×10 + 도구 (화면에서 약 16×16 도트), 보스 32×32~36×36 도트, 모두 2배로 굽는다
 */
export function createTextures(scene) {
  if (scene.textures.exists('chip')) return;
  const bake = (key, w, h, draw, scale = P) => {
    const art = new PixelArt(w, h);
    draw(art);
    bakeArt(scene, key, art, scale);
  };
  const T = TILE / P; // 블록 한 칸의 도트 수 (16)

  for (const [type, c] of Object.entries(BLOCK_COLORS)) {
    if (type === 'powerCrystal') continue; // 아래에서 따로 그린다
    for (let v = 0; v < BLOCK_VARIANTS; v++) bake(`block-${type}-${v}`, T, T, (a) => drawBlock(a, c, v));
  }
  // 토벌전 동력 수정 (MVP 4.5C): 돌 받침 위에 솟은 청록 수정 세 갈래. 무늬마다 기울기가 조금 다르다
  for (let v = 0; v < BLOCK_VARIANTS; v++) bake(`block-powerCrystal-${v}`, T, T, (a) => drawCrystal(a, v));

  const cracks = [
    [[8, 1, 7, 5], [7, 5, 9, 8]],
    [[9, 8, 7, 11], [7, 5, 2, 6], [9, 8, 14, 7]],
    [[7, 11, 9, 15], [7, 11, 2, 12], [14, 7, 12, 2], [9, 8, 13, 13], [2, 6, 2, 3]],
  ];
  for (let s = 1; s <= CRACK_STAGES; s++) {
    bake(`crack-${s}`, T, T, (a) => {
      for (const [x1, y1, x2, y2] of cracks.slice(0, s).flat()) a.line(x1, y1, x2, y2, O, 0.8);
    });
    // 6D 그림 타일용: 어두운 화산암 위에서도 보이게 금 아래에 밝은 단면을 붙인다
    bake(`crack-lit-${s}`, T, T, (a) => {
      const lines = cracks.slice(0, s).flat();
      for (const [x1, y1, x2, y2] of lines) a.line(x1 + 1, y1 + 1, x2 + 1, y2 + 1, 0xd8dce6, 0.5);
      for (const [x1, y1, x2, y2] of lines) a.line(x1, y1, x2, y2, 0x0a080e, 1);
    });
  }

  // 소인 몸통: 위에서 본 머리 12×12. 모자는 병종 색, 오른쪽에 눈 두 개 (바라보는 쪽, 왼쪽은 flipX)
  // MVP 4.5C: 멀리서도 병종이 구분되도록 모자 실루엣을 다르게 한다
  //   곡괭이 = 앞쪽 광부 등불, 검 = 뒤로 뻗은 붉은 깃털, 마법 = 뒤로 꺾인 뾰족 모자, 망치 = 위아래 뿔
  const HAT_EXTRA = {
    pickaxe: (a) => a.set(10, 6, 0xfff6b0).set(9, 6, WHITE),
    sword: (a) => a.line(1, 6, 6, 6, 0xd84a4a).set(1, 5, 0xd84a4a).set(3, 6, 0xff7b6b),
    mage: (a, c) => a.poly([[1, 4], [1, 8], [5, 6]], shade(c, 0.85)).set(1, 3, 0xffe27a),
    hammer: (a) => a.rect(5, 1, 2, 2, 0xf1e6cf).rect(5, 9, 2, 2, 0xf1e6cf).set(5, 1, WHITE),
  };
  for (const [id, color] of Object.entries(WEAPON_COLORS)) {
    bake(`body-${id}`, 12, 12, (a) => {
      a.disc(6, 6, 4, COLORS.body);
      a.disc(5, 6, 3.2, color).shadeEdge(color, shade(color, 0.68));
      HAT_EXTRA[id]?.(a, color);
      a.set(4, 4, WHITE, 0.75).set(5, 4, WHITE, 0.45);
      a.set(9, 4, O).set(9, 8, O);
      a.outline(O);
    });
  }
  // 희귀도 배지 (MVP 4.5C): 머리 위의 마름모 1~3개. 흰색으로 그리고 RARITY_VIEW 색을 입힌다
  for (let n = 1; n <= 3; n++) {
    bake(`rank-${n + 1}`, 4 * n + 1, 5, (a) => {
      for (let i = 0; i < n; i++) {
        const x = 2 + i * 4;
        a.set(x, 1, WHITE).rect(x - 1, 2, 3, 1, WHITE).set(x, 3, shade(WHITE, 0.7));
      }
      a.outline(O);
    });
  }
  // 도구: 왼쪽 끝이 손잡이, 오른쪽 끝이 머리
  bake('tool-pickaxe', 11, 9, (a) => {
    a.line(0, 4, 7, 4, WOOD);
    a.line(8, 4, 6, 1, STEEL).line(8, 4, 6, 7, STEEL).set(8, 4, STEEL);
    a.set(5, 1, WHITE).set(5, 7, shade(STEEL, 0.7));
    a.outline(O);
  });
  bake('tool-hammer', 13, 10, (a) => {
    a.line(0, 5, 7, 5, WOOD);
    a.rect(8, 1, 4, 8, 0xb9c7cf).rect(8, 1, 1, 8, WHITE, 0.6).rect(11, 1, 1, 8, shade(0xb9c7cf, 0.7));
    a.outline(O);
  });
  bake('tool-sword', 13, 12, (a) => {
    a.rect(4, 2, 8, 1, 0xeef4f7).rect(4, 3, 8, 1, shade(0xeef4f7, 0.75)).set(12, 2, 0xeef4f7);
    a.rect(0, 2, 3, 2, WOOD).rect(3, 0, 1, 6, 0xc9a66b);
    a.rect(6, 6, 4, 5, 0x4f86c6).rect(6, 6, 4, 1, shade(0x4f86c6, 1.3)).set(7, 8, 0xffd23f).set(8, 8, 0xffd23f); // 방패
    a.outline(O);
  });
  bake('tool-mage', 13, 6, (a) => {
    a.line(0, 3, 7, 3, WOOD);
    a.disc(10, 3, 2.3, COLORS.magic).set(9, 2, WHITE);
    a.outline(O);
  });
  bake('orb', 8, 8, (a) => {
    a.disc(4, 4, 4, COLORS.magic, 0.4).disc(4, 4, 2.6, 0xe9d4ff).disc(4, 4, 1.2, WHITE);
  });
  // 희귀도 표시 (흰색으로 그리고 theme.js의 RARITY_VIEW 색을 입힌다)
  bake('aura', 20, 20, (a) => a.disc(10, 10, 9.6, WHITE, 0.28).ring(10, 10, 7.8, 1.6, WHITE));
  bake('outline', 20, 20, (a) => a.ring(10, 10, 7.4, 1.8, WHITE));

  // 몬스터: 오른쪽을 바라보는 모습
  bake('mite', 15, 13, (a) => {
    for (const x of [4, 7, 10]) a.line(x, 6, x - 2, 1, O).line(x, 6, x - 2, 11, O);
    const c = MONSTER_COLORS.mite;
    a.ellipse(6.5, 6.5, 5.3, 4, c).shadeEdge(c, shade(c, 0.7));
    a.rect(4, 4, 2, 1, shade(c, 1.35));
    a.set(10, 4, WHITE).set(10, 8, WHITE).set(11, 4, O).set(11, 8, O);
    a.outline(O);
  });
  bake('beetle', 28, 24, (a) => {
    for (const x of [7, 12, 17]) a.line(x, 12, x - 3, 2, O, 1, 2).line(x, 12, x - 3, 21, O, 1, 2);
    a.line(23, 9, 27, 7, O, 1, 2).line(23, 14, 27, 16, O, 1, 2); // 집게
    const c = MONSTER_COLORS.beetle;
    a.ellipse(11.5, 12, 9.6, 8.2, c).disc(21.5, 12, 4.2, shade(c, 0.8));
    a.shadeEdge(c, shade(c, 0.7));
    a.ellipse(10.5, 8, 6, 2.2, 0xc9634a).rect(8, 7, 3, 1, 0xe48a6a);
    a.line(2, 12, 19, 12, O);
    a.set(23, 10, 0xffd23f).set(23, 13, 0xffd23f);
    a.outline(O);
  });

  // 6I 원정 전용 몬스터 (정식 그림이 없을 때): 오른쪽을 바라보는 모습
  const crab = (id, spiky) => bake(id, 24, 20, (a) => {
    const c = MONSTER_COLORS[id];
    for (const x of [6, 10, 14]) a.line(x, 13, x - 2, 18, O);
    a.ellipse(10, 10, 8, 6.5, c).shadeEdge(c, shade(c, 0.7));
    if (spiky) for (const x of [5, 9, 13]) a.line(x, 5, x + 1, 1, shade(c, 1.4), 1, 2);
    else a.rect(6, 6, 4, 3, shade(c, 1.2)).rect(11, 8, 4, 3, shade(c, 0.8));
    a.disc(20, 13, 3, shade(c, 1.15)).set(15, 11, WHITE).set(17, 11, O);
    a.outline(O);
  });
  crab('gravelCrab', false);
  crab('frostCrab', true);
  bake('caveShroom', 18, 20, (a) => {
    const c = MONSTER_COLORS.caveShroom;
    a.rect(5, 10, 8, 8, 0xe8d3b8).ellipse(9, 7, 8, 5.5, c).shadeEdge(c, shade(c, 0.7));
    a.rect(4, 5, 2, 2, 0xc77bff).rect(10, 3, 2, 2, 0xc77bff).set(9, 13, O).set(12, 13, O);
    a.outline(O);
  });
  bake('icicleHare', 18, 20, (a) => {
    const c = MONSTER_COLORS.icicleHare;
    a.line(10, 7, 8, 1, c, 1, 2).line(13, 7, 14, 1, c, 1, 2);
    a.ellipse(7, 14, 6, 4.5, c).disc(12, 9, 3.6, c).shadeEdge(c, shade(c, 0.75));
    a.set(14, 8, O);
    a.outline(O);
  });
  bake('gearBug', 20, 16, (a) => {
    const c = MONSTER_COLORS.gearBug;
    for (const x of [6, 10, 14]) a.line(x, 10, x - 1, 14, O);
    a.ellipse(9, 8, 7, 5, c).shadeEdge(c, shade(c, 0.7)).disc(8, 7, 2.6, shade(c, 1.4)).set(8, 7, O);
    a.disc(16, 9, 2.6, shade(c, 0.85)).set(17, 8, WHITE);
    a.outline(O);
  });
  bake('shieldDrone', 22, 20, (a) => {
    const c = MONSTER_COLORS.shieldDrone;
    a.disc(10, 10, 7, c).shadeEdge(c, shade(c, 0.7)).disc(13, 10, 3, 0x1f4a58).disc(13, 10, 1.6, 0x7fe8ff);
    a.rect(18, 5, 2, 10, shade(c, 1.25));
    a.outline(O);
  });
  bake('emberLizard', 24, 16, (a) => {
    const c = MONSTER_COLORS.emberLizard;
    a.line(7, 10, 2, 5, c, 1, 2).disc(2, 4, 2, 0xffc13d);
    for (const x of [8, 14]) a.line(x, 11, x, 14, O, 1, 2);
    a.ellipse(11, 9, 6, 3.4, c).disc(18, 7, 3.4, c).shadeEdge(c, shade(c, 0.7)).set(19, 6, O);
    a.outline(O);
  });
  bake('magmaSnail', 26, 20, (a) => {
    const c = MONSTER_COLORS.magmaSnail;
    a.rect(3, 15, 19, 3, shade(c, 0.8)).line(20, 14, 23, 7, shade(c, 0.8), 1, 2);
    a.disc(11, 9, 7, c).shadeEdge(c, shade(c, 0.7)).ring(11, 9, 5, 1.2, 0xff7a2d).disc(11, 9, 1.6, 0xffc13d);
    a.outline(O);
  });

  // 보스: 오른쪽을 바라보는 모습 (32×32 도트 이상)
  bake('golem', 32, 32, (a) => {
    const c = MONSTER_COLORS.golem;
    a.rect(4, 5, 23, 22, c).set(4, 5, null).set(26, 5, null).set(4, 26, null).set(26, 26, null);
    a.shadeEdge(c, shade(c, 0.7));
    a.rect(6, 7, 8, 7, 0x6b707d).rect(7, 17, 9, 7, 0x6b707d).rect(6, 7, 8, 1, shade(c, 1.2));
    a.line(17, 9, 20, 13, shade(c, 0.6)).line(12, 15, 16, 16, shade(c, 0.6)); // 금
    for (const y of [1, 23]) {
      a.rect(22, y, 7, 8, 0xa3a8b5).rect(22, y, 7, 1, 0xc7ccd8).rect(28, y, 1, 8, shade(0xa3a8b5, 0.7)); // 주먹
    }
    a.rect(21, 12, 2, 2, 0xffb347).rect(21, 18, 2, 2, 0xffb347).set(21, 12, 0xfff1c9).set(21, 18, 0xfff1c9); // 빛나는 눈
    a.outline(O);
  });
  bake('guardian', 36, 36, (a) => {
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const at = (r, d) => [18 + Math.cos(ang + d) * r, 18 + Math.sin(ang + d) * r];
      a.poly([at(13, 0), at(17.5, 0.25), at(17, -0.12)], shade(MONSTER_COLORS.guardian, 0.8));
    }
    const c = MONSTER_COLORS.guardian;
    a.disc(18, 18, 14.6, c).shadeEdge(c, shade(c, 0.7));
    a.disc(16, 18, 9.8, 0x3a1658);
    a.disc(22, 18, 4.4, 0xff4fd8).disc(23, 17, 1.6, WHITE);
    a.ring(18, 18, 13, 1, shade(c, 1.35), 0.6);
    a.outline(O);
  });
  bake('vent', T, T, (a) => {
    a.disc(8, 8, 7.6, WHITE, 0.35).ring(8, 8, 6.8, 1.4, WHITE);
    a.rect(7, 4, 2, 5, WHITE).rect(7, 11, 2, 2, WHITE);
  });

  // 묻힌 블록의 힌트 무늬
  bake('hint-relic', T, T, (a) => {
    for (const [x1, y1, x2, y2] of [[2, 4, 6, 7], [6, 7, 5, 13], [6, 7, 13, 9], [11, 9, 13, 3]]) a.line(x1, y1, x2, y2, 0xffcf4a, 1, 2);
    a.rect(6, 7, 2, 2, 0xfff6cf).set(12, 5, 0xfff6cf);
  });
  bake('hint-turret', T, T, (a) => {
    a.ring(8, 8, 4.8, 1, COLORS.danger, 0.8).rect(7, 7, 2, 2, COLORS.danger, 0.9);
    a.rect(8, 1, 1, 3, COLORS.danger, 0.6).rect(8, 12, 1, 3, COLORS.danger, 0.6).rect(1, 8, 3, 1, COLORS.danger, 0.6).rect(12, 8, 3, 1, COLORS.danger, 0.6);
  });
  // 깨어난 포탑 머리 (흰색 렌즈는 theme.js의 TURRET_VIEW 색을 입힌다)
  bake('turret-head', T, T, (a) => {
    a.rect(11, 7, 5, 3, O);
    a.disc(8, 8, 5.6, O).disc(8, 8, 4.7, 0x3a4152).disc(8, 8, 2.8, WHITE);
    a.set(5, 5, shade(0x3a4152, 1.6)).set(6, 4, shade(0x3a4152, 1.6));
  });
  // 코어 탐지 신호 화살표 (오른쪽을 가리킨다)
  bake('compass', 20, 12, (a) => {
    a.poly([[2, 1], [19, 6], [2, 11]], WHITE, 0.35).poly([[5, 3], [17, 6], [5, 9]], WHITE);
  });
  bake('hint-nest', T, T, (a) => {
    a.rect(0, 0, 16, 15, COLORS.danger, 0.35).set(0, 0, null).set(15, 0, null).set(0, 14, null).set(15, 14, null);
    a.disc(8, 7.5, 4.2, 0x3d0d1b).rect(6, 7, 1, 1, COLORS.danger).rect(9, 7, 1, 1, COLORS.danger);
  });

  // 타격 이펙트 (흰색으로 그리고 쓸 때 색을 입힌다). 이름은 theme.js의 VFX_LIMITS.sprites와 맞춘다
  bake('vfx-ring', 64, 64, (a) => a.ring(32, 32, 30, 3.5, WHITE));
  bake('vfx-puff', 32, 32, (a) => a.disc(16, 16, 16, WHITE, 0.5).disc(16, 16, 13, WHITE, 0.75));
  bake('vfx-star', 16, 16, (a) => {
    a.poly([[0, 8], [8, 6], [8, 10]], WHITE).poly([[16, 8], [8, 6], [8, 10]], WHITE);
    a.poly([[8, 0], [6, 8], [10, 8]], WHITE).poly([[8, 16], [6, 8], [10, 8]], WHITE);
  });
  bake('vfx-slash', 32, 32, (a) => {
    // 바깥 호와 안쪽 호 사이를 채운 반달. 오른쪽이 날
    const steps = Array.from({ length: 17 }, (_, i) => -1.35 + (i / 16) * 2.7);
    const outer = steps.map((t) => [16 + Math.cos(t) * 15, 16 + Math.sin(t) * 15]);
    const inner = steps.map((t) => [16 + Math.cos(t) * 15 - Math.cos((t / 1.35) * (Math.PI / 2)) * 5.5, 16 + Math.sin(t) * 15]);
    a.poly([...outer, ...inner.reverse()], WHITE);
  });
  bake('vfx-bolt', 32, 10, (a) => {
    const pts = [[0, 5], [6, 1], [12, 7], [19, 2], [25, 8], [31, 5]];
    for (const [t, alpha] of [[3, 0.35], [1, 1]]) {
      for (let i = 1; i < pts.length; i++) a.line(...pts[i - 1], ...pts[i], WHITE, alpha, t);
    }
  });
  bake('vfx-streak', 6, 2, (a) => a.rect(0, 0, 6, 2, WHITE));
  // 3~4등급 망치의 바닥 균열 장판: 가운데서 뻗는 갈라진 금
  bake('vfx-crack', 48, 48, (a) => {
    const branches = [[0.2, 22], [1.3, 19], [2.2, 23], [3.3, 20], [4.3, 22.5], [5.3, 18.5]];
    for (const [t, alpha] of [[3, 0.3], [1, 1]]) {
      for (const [ang, len] of branches) {
        const mid = [24 + Math.cos(ang + 0.25) * len * 0.5, 24 + Math.sin(ang + 0.25) * len * 0.5];
        a.line(24, 24, ...mid, WHITE, alpha, t);
        a.line(...mid, 24 + Math.cos(ang) * len, 24 + Math.sin(ang) * len, WHITE, alpha, t);
        a.line(...mid, mid[0] + Math.cos(ang + 0.9) * len * 0.3, mid[1] + Math.sin(ang + 0.9) * len * 0.3, WHITE, alpha, t);
      }
    }
  });

  bake('chip', 4, 4, (a) => a.poly([[0, 4], [2, 0], [4, 3]], WHITE));
  // 7B 파편 조각 세 모양: 왼쪽 위가 밝고 오른쪽 아래가 어두운 돌조각, 먼지, 부서지는 순간의 번쩍임
  const CHUNKS = [[[1, 2], [5, 0], [7, 4], [4, 8], [0, 6]], [[0, 3], [3, 0], [8, 2], [6, 7], [2, 7]], [[2, 0], [7, 1], [8, 5], [3, 8], [0, 4]]];
  CHUNKS.forEach((pts, i) => bake(`chunk-${i}`, 8, 8, (a) => {
    a.poly(pts, 0x6c6c74);
    a.poly(pts.map(([x, y]) => [x * 0.8, y * 0.76]), 0xd6d6dc);
    a.line(2, 2, 4, 1, WHITE);
  }));
  bake('puff', 12, 12, (a) => a.disc(6, 6, 5.6, WHITE, 0.45).disc(5, 7, 3.8, WHITE, 0.8));
  bake('flash-round', 32, 32, (a) => a.disc(16, 16, 15.5, WHITE, 0.25).disc(16, 16, 12, WHITE, 0.45).disc(16, 16, 8, WHITE));
  bake('block-flash', T, T, (a) => a.rect(0, 0, T, T, WHITE, 0.55).rect(2, 2, T - 4, T - 4, WHITE));
  bake('ring', 64, 64, (a) => a.ring(32, 32, 30, 3.5, WHITE));
  bake('glow', 128, 128, (a) => {
    for (let r = 64; r > 0; r -= 4) a.disc(64, 64, r, WHITE, Math.min(1, 0.035 * ((64 - r) / 4 + 1)));
  });
  bake('flag', 15, 20, (a) => {
    a.rect(1, 0, 3, 20, O).rect(2, 0, 1, 19, 0xfff4df);
    a.poly([[3, 1], [14.5, 5], [3, 9.5]], COLORS.rally).line(4, 2, 4, 8, shade(COLORS.rally, 1.25));
  });
}

/** 동력 수정: 어두운 받침 + 가운데 큰 결정과 양옆 작은 결정. 밝은 면(왼쪽)과 어두운 면(오른쪽)으로 나눈다 */
function drawCrystal(a, variant) {
  const C = 0x5fe8ff;
  a.rect(2, 12, 12, 3, 0x2d3340).rect(3, 11, 10, 1, 0x3e4656);
  const lean = [0, 1, -1][variant];
  const shard = (cx, top, half, bottom) => {
    a.poly([[cx + lean, top], [cx - half, bottom - 2], [cx, bottom], [cx + half, bottom - 2]], C);
    a.poly([[cx + lean, top], [cx, bottom], [cx + half, bottom - 2]], shade(C, 0.7));
    a.line(cx + lean, top + 1, cx - 1, bottom - 3, 0xe8ffff);
  };
  shard(4, 6, 2, 12);
  shard(12, 5, 2, 12);
  shard(8, 1, 3, 13);
  a.outline(O);
}

/** 블록: 위가 밝고 아래가 어두운 돌덩이. 무늬 3가지로 같은 블록이 반복돼 보이지 않게 한다 */
function drawBlock(a, c, variant) {
  a.rect(0, 0, 16, 16, c.dark);
  a.rect(0, 0, 16, 13, c.light);
  a.rect(0, 2, 16, 10, c.base);
  a.rect(0, 1, 1, 12, c.light).rect(15, 2, 1, 11, shade(c.base, 0.82)); // 왼쪽 밝은 면, 오른쪽 그늘 (칸이 하나씩 보이게)
  a.rect(1, 1, 3, 1, shade(c.light, 1.12));
  for (const [x, y] of [[0, 0], [15, 0], [0, 15], [15, 15]]) a.set(x, y, null); // 둥근 모서리
  a.set(1, 15, shade(c.dark, 0.8)).set(14, 15, shade(c.dark, 0.8));
  const specks = [
    [[3, 5, 2], [10, 9, 3]],
    [[9, 4, 3], [4, 9, 2]],
    [[6, 7, 3], [12, 10, 2]],
  ][variant];
  specks.forEach(([x, y, s], i) => {
    a.rect(x, y, s, 1, i ? c.dark : c.light, 0.7);
    if (s > 2) a.rect(x + 1, y + 1, s - 1, 1, i ? c.dark : c.light, 0.45);
  });
}
