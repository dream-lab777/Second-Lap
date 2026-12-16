import { TILE, COLORS, BLOCK_COLORS, WEAPON_COLORS, MONSTER_COLORS } from './theme.js';

export const BLOCK_VARIANTS = 3;
export const CRACK_STAGES = 3;

/** 이미지 파일 없이 도형으로 텍스처를 만든다. 나중에 같은 이름의 이미지로 교체 가능 */
export function createTextures(scene) {
  if (scene.textures.exists('chip')) return;
  const g = scene.make.graphics({}, false);
  const bake = (key, w, h, draw) => {
    g.clear();
    draw(g);
    g.generateTexture(key, w, h);
  };

  for (const [type, c] of Object.entries(BLOCK_COLORS)) {
    for (let v = 0; v < BLOCK_VARIANTS; v++) bake(`block-${type}-${v}`, TILE, TILE, () => drawBlock(g, c, v));
  }

  const cracks = [
    [[16, 3, 14, 11], [14, 11, 19, 16]],
    [[19, 16, 15, 23], [14, 11, 5, 13], [19, 16, 28, 14]],
    [[15, 23, 18, 30], [15, 23, 5, 25], [28, 14, 25, 5], [19, 16, 27, 26], [5, 13, 4, 6]],
  ];
  for (let s = 1; s <= CRACK_STAGES; s++) {
    bake(`crack-${s}`, TILE, TILE, () => {
      g.lineStyle(1.5 + s * 0.5, COLORS.outline, 0.75);
      for (const [x1, y1, x2, y2] of cracks.slice(0, s).flat()) g.lineBetween(x1, y1, x2, y2);
    });
  }

  for (const [id, color] of Object.entries(WEAPON_COLORS)) {
    bake(`body-${id}`, 20, 20, () => {
      g.fillStyle(COLORS.outline).fillCircle(10, 10, 9);
      g.fillStyle(COLORS.body).fillCircle(10, 10, 7.5);
      g.fillStyle(color).fillCircle(8, 10, 5.8); // 위에서 본 모자
      g.fillStyle(0xffffff, 0.45).fillCircle(7, 8, 2);
    });
  }
  // 도구: 왼쪽 끝이 손잡이, 오른쪽 끝이 머리
  bake('tool-pickaxe', 22, 18, () => {
    g.lineStyle(3, 0x8a5a33).lineBetween(0, 9, 17, 9);
    g.lineStyle(3.5, 0xe8eef0).lineBetween(17, 9, 13, 1).lineBetween(17, 9, 13, 17);
  });
  bake('tool-hammer', 26, 20, () => {
    g.lineStyle(3.5, 0x8a5a33).lineBetween(0, 10, 17, 10);
    g.fillStyle(COLORS.outline).fillRect(14, 0, 12, 20);
    g.fillStyle(0xb9c7cf).fillRect(15.5, 1.5, 9, 17);
  });

  bake('tool-sword', 26, 24, () => {
    g.lineStyle(4, 0xeef4f7).lineBetween(5, 5, 25, 5);
    g.lineStyle(3, 0x8a5a33).lineBetween(0, 5, 6, 5).lineBetween(7, 1, 7, 9);
    g.fillStyle(COLORS.outline).fillRoundedRect(10, 10, 9, 14, 4); // 방패
    g.fillStyle(0x4f86c6).fillRoundedRect(11.5, 11.5, 6, 11, 3);
  });
  bake('tool-mage', 26, 12, () => {
    g.lineStyle(3, 0x8a5a33).lineBetween(0, 6, 18, 6);
    g.fillStyle(COLORS.outline).fillCircle(20, 6, 6);
    g.fillStyle(COLORS.magic).fillCircle(20, 6, 4.5);
    g.fillStyle(0xffffff, 0.8).fillCircle(19, 5, 1.6);
  });
  bake('orb', 16, 16, () => {
    g.fillStyle(COLORS.magic, 0.4).fillCircle(8, 8, 8);
    g.fillStyle(0xe9d4ff).fillCircle(8, 8, 5);
    g.fillStyle(0xffffff).fillCircle(8, 8, 2.5);
  });
  // 희귀도 표시 (흰색으로 그리고 theme.js의 RARITY_VIEW 색을 입힌다)
  bake('aura', 40, 40, () => {
    g.fillStyle(0xffffff, 0.28).fillCircle(20, 20, 19);
    g.lineStyle(3, 0xffffff).strokeCircle(20, 20, 14);
  });
  bake('outline', 40, 40, () => g.lineStyle(3.5, 0xffffff).strokeCircle(20, 20, 13));

  // 몬스터: 오른쪽을 바라보는 모습
  bake('mite', 30, 26, () => {
    g.lineStyle(2, COLORS.outline);
    for (const x of [9, 14, 19]) g.lineBetween(x, 13, x - 3, 1).lineBetween(x, 13, x - 3, 25);
    g.fillStyle(COLORS.outline).fillEllipse(13, 13, 24, 18);
    g.fillStyle(MONSTER_COLORS.mite).fillEllipse(13, 13, 21, 15);
    g.fillStyle(0xffffff).fillCircle(21, 9, 2.8).fillCircle(21, 17, 2.8);
    g.fillStyle(COLORS.outline).fillCircle(22, 9, 1.4).fillCircle(22, 17, 1.4);
  });
  bake('beetle', 56, 48, () => {
    g.lineStyle(4, COLORS.outline);
    for (const x of [14, 24, 34]) g.lineBetween(x, 24, x - 5, 2).lineBetween(x, 24, x - 5, 46);
    g.fillStyle(COLORS.outline).fillEllipse(23, 24, 44, 38).fillCircle(43, 24, 11);
    g.lineBetween(46, 18, 55, 14).lineBetween(46, 30, 55, 34); // 집게
    g.fillStyle(MONSTER_COLORS.beetle).fillEllipse(23, 24, 39, 33);
    g.fillStyle(0xc9634a).fillEllipse(21, 16, 26, 9);
    g.lineStyle(2.5, COLORS.outline).lineBetween(3, 24, 40, 24);
    g.fillStyle(0xffd23f).fillCircle(46, 20, 2.6).fillCircle(46, 28, 2.6);
  });

  // 보스: 오른쪽을 바라보는 모습
  bake('golem', 64, 64, () => {
    g.fillStyle(COLORS.outline).fillRoundedRect(6, 8, 50, 48, 12);
    g.fillStyle(MONSTER_COLORS.golem).fillRoundedRect(9, 11, 44, 42, 10);
    g.fillStyle(0x6b707d).fillRoundedRect(13, 15, 16, 14, 4).fillRoundedRect(15, 34, 18, 14, 4);
    g.fillStyle(COLORS.outline).fillRoundedRect(44, 2, 16, 18, 5).fillRoundedRect(44, 44, 16, 18, 5); // 주먹
    g.fillStyle(0xa3a8b5).fillRoundedRect(46, 4, 12, 14, 4).fillRoundedRect(46, 46, 12, 14, 4);
    g.fillStyle(0xffb347).fillCircle(44, 25, 3.5).fillCircle(44, 39, 3.5); // 빛나는 눈
  });
  bake('guardian', 72, 72, () => {
    g.fillStyle(COLORS.outline).fillCircle(36, 36, 33);
    g.fillStyle(MONSTER_COLORS.guardian).fillCircle(36, 36, 30);
    g.fillStyle(0x3a1658).fillCircle(32, 36, 20);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.fillStyle(COLORS.outline).fillTriangle(36 + Math.cos(a) * 27, 36 + Math.sin(a) * 27,
        36 + Math.cos(a + 0.25) * 36, 36 + Math.sin(a + 0.25) * 36, 36 + Math.cos(a - 0.12) * 34, 36 + Math.sin(a - 0.12) * 34);
    }
    g.fillStyle(0xff4fd8).fillCircle(44, 36, 9);
    g.fillStyle(0xffffff).fillCircle(46, 34, 3.5);
  });
  bake('vent', TILE, TILE, () => {
    g.fillStyle(0xffffff, 0.35).fillCircle(16, 16, 15);
    g.lineStyle(3, 0xffffff).strokeCircle(16, 16, 13);
    g.lineStyle(2.5, 0xffffff).lineBetween(16, 8, 16, 18);
    g.fillStyle(0xffffff).fillCircle(16, 23, 2);
  });

  // 묻힌 블록의 힌트 무늬
  bake('hint-relic', TILE, TILE, () => {
    g.lineStyle(3, 0xffcf4a).lineBetween(4, 9, 13, 15).lineBetween(13, 15, 11, 27).lineBetween(13, 15, 27, 19).lineBetween(22, 18, 26, 6);
    g.fillStyle(0xfff6cf).fillCircle(13, 15, 2.8).fillCircle(24, 10, 2);
  });
  bake('hint-turret', TILE, TILE, () => {
    g.lineStyle(2, COLORS.danger, 0.8).strokeCircle(16, 16, 9);
    g.fillStyle(COLORS.danger, 0.9).fillCircle(16, 16, 3.2);
    g.lineStyle(1.5, COLORS.danger, 0.6).lineBetween(16, 3, 16, 9).lineBetween(16, 23, 16, 29).lineBetween(3, 16, 9, 16).lineBetween(23, 16, 29, 16);
  });
  // 깨어난 포탑 머리 (흰색 렌즈는 theme.js의 TURRET_VIEW 색을 입힌다)
  bake('turret-head', TILE, TILE, () => {
    g.fillStyle(COLORS.outline).fillCircle(16, 16, 11);
    g.fillStyle(0x3a4152).fillCircle(16, 16, 9.5);
    g.fillStyle(0xffffff).fillCircle(16, 16, 5.5);
    g.fillStyle(COLORS.outline).fillRect(22, 13, 9, 6);
  });
  // 코어 탐지 신호 화살표 (오른쪽을 가리킨다)
  bake('compass', 40, 24, () => {
    g.fillStyle(0xffffff, 0.35).fillTriangle(4, 2, 38, 12, 4, 22);
    g.fillStyle(0xffffff).fillTriangle(10, 6, 34, 12, 10, 18);
  });
  bake('hint-nest', TILE, TILE, () => {
    g.fillStyle(COLORS.danger, 0.35).fillRoundedRect(1, 1, TILE - 2, TILE - 3, 5);
    g.fillStyle(0x3d0d1b).fillCircle(16, 15, 8);
    g.fillStyle(COLORS.danger).fillCircle(13, 14, 2.4).fillCircle(19, 14, 2.4);
  });

  // 타격 이펙트 (흰색으로 그리고 쓸 때 색을 입힌다). 이름은 theme.js의 VFX_LIMITS.sprites와 맞춘다
  bake('vfx-ring', 128, 128, () => g.lineStyle(7, 0xffffff).strokeCircle(64, 64, 59));
  bake('vfx-puff', 64, 64, () => {
    g.fillStyle(0xffffff, 0.5).fillCircle(32, 32, 32);
    g.fillStyle(0xffffff, 0.75).fillCircle(32, 32, 26);
  });
  bake('vfx-star', 32, 32, () => {
    g.fillStyle(0xffffff).fillTriangle(0, 16, 16, 12, 16, 20).fillTriangle(32, 16, 16, 12, 16, 20);
    g.fillTriangle(16, 0, 12, 16, 20, 16).fillTriangle(16, 32, 12, 16, 20, 16);
  });
  bake('vfx-slash', 64, 64, () => {
    // 바깥 호와 안쪽 호 사이를 채운 반달. 오른쪽이 날
    const arc = (cx, r, a) => ({ x: cx + Math.cos(a) * r, y: 32 + Math.sin(a) * r });
    const steps = Array.from({ length: 17 }, (_, i) => -1.35 + (i / 16) * 2.7);
    const inner = steps.map((a) => ({ x: arc(32, 30, a).x - Math.cos((a / 1.35) * (Math.PI / 2)) * 11, y: arc(32, 30, a).y }));
    g.fillStyle(0xffffff).fillPoints([...steps.map((a) => arc(32, 30, a)), ...inner.reverse()], true);
  });
  bake('vfx-bolt', 64, 20, () => {
    const points = [[0, 10], [13, 3], [24, 14], [38, 5], [50, 16], [64, 10]];
    for (const [width, alpha] of [[8, 0.35], [3, 1]]) {
      g.lineStyle(width, 0xffffff, alpha);
      for (let i = 1; i < points.length; i++) g.lineBetween(...points[i - 1], ...points[i]);
    }
  });
  bake('vfx-streak', 12, 3, () => g.fillStyle(0xffffff).fillRect(0, 0, 12, 3));
  // 3~4등급 망치의 바닥 균열 장판: 가운데서 뻗는 갈라진 금
  bake('vfx-crack', 96, 96, () => {
    const branches = [[0.2, 44], [1.3, 38], [2.2, 46], [3.3, 40], [4.3, 45], [5.3, 37]];
    for (const [width, alpha] of [[6, 0.3], [2.5, 1]]) {
      g.lineStyle(width, 0xffffff, alpha);
      for (const [a, len] of branches) {
        const mid = { x: 48 + Math.cos(a + 0.25) * len * 0.5, y: 48 + Math.sin(a + 0.25) * len * 0.5 };
        g.lineBetween(48, 48, mid.x, mid.y);
        g.lineBetween(mid.x, mid.y, 48 + Math.cos(a) * len, 48 + Math.sin(a) * len);
        g.lineBetween(mid.x, mid.y, mid.x + Math.cos(a + 0.9) * len * 0.3, mid.y + Math.sin(a + 0.9) * len * 0.3);
      }
    }
  });

  bake('chip', 8, 8, () => g.fillStyle(0xffffff).fillTriangle(0, 7, 4, 0, 8, 6));
  bake('ring', 128, 128, () => g.lineStyle(7, 0xffffff).strokeCircle(64, 64, 59));
  bake('glow', 256, 256, () => {
    for (let r = 128; r > 0; r -= 8) g.fillStyle(0xffffff, 0.035).fillCircle(128, 128, r);
  });
  bake('flag', 30, 40, () => {
    g.fillStyle(COLORS.outline).fillRect(2, 0, 5, 40);
    g.fillStyle(0xfff4df).fillRect(3, 1, 3, 38);
    g.fillStyle(COLORS.rally).fillTriangle(6, 2, 29, 10, 6, 19);
  });
  g.destroy();
}

function drawBlock(g, c, variant) {
  g.fillStyle(c.dark).fillRoundedRect(0, 0, TILE, TILE, 5);
  g.fillStyle(c.light).fillRoundedRect(1, 1, TILE - 2, TILE - 6, 5);
  g.fillStyle(c.base).fillRoundedRect(1, 4, TILE - 2, TILE - 9, 4);
  const specks = [
    [[7, 10, 4], [20, 18, 5]],
    [[19, 8, 5], [8, 19, 3]],
    [[12, 14, 5], [24, 21, 3]],
  ][variant];
  specks.forEach(([x, y, s], i) => g.fillStyle(i ? c.dark : c.light, 0.5).fillRect(x, y, s, s * 0.7));
}
