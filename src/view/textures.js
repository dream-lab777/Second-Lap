import { TILE, COLORS, BLOCK_COLORS, WEAPON_COLORS } from './theme.js';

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
