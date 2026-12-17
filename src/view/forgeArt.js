import { PixelArt, artToDataUrl, shade } from './pixelArt.js';
import { COLORS, FORGE_VIEW } from './theme.js';

const O = COLORS.outline;
const STONE = 0x6b6170;
const STEEL = 0x8d98b0;
const WOOD = 0x8a5a33;
let cache = null;

/** 로비 대장간 그림 (화로, 불꽃 2장, 모루, 망치)을 한 번만 그려 이미지 주소로 돌려준다 */
export function forgeArt() {
  if (cache) return cache;
  const s = FORGE_VIEW.artScale;
  const url = (w, h, draw) => {
    const art = new PixelArt(w, h);
    draw(art);
    return artToDataUrl(art, s);
  };
  cache = {
    furnace: url(32, 32, (a) => {
      a.rect(11, 1, 9, 7, shade(STONE, 0.85)).rect(10, 0, 11, 2, shade(STONE, 1.15)); // 굴뚝
      a.rect(3, 7, 26, 24, STONE).rect(2, 6, 28, 3, shade(STONE, 1.25));
      for (let y = 10; y < 30; y += 4) { // 벽돌 줄눈
        a.rect(3, y, 26, 1, shade(STONE, 0.75));
        for (let x = 4 + ((y / 4) % 2) * 3; x < 29; x += 6) a.rect(x, y - 3, 1, 3, shade(STONE, 0.75));
      }
      a.rect(9, 15, 14, 12, 0x2a1418).disc(16, 15.5, 7, 0x2a1418); // 아궁이
      a.rect(10, 24, 12, 2, 0x5a2a20).set(12, 24, 0xc2452c).set(17, 25, 0xc2452c).set(20, 24, 0x8a3a24); // 식은 숯
      a.rect(3, 30, 26, 1, shade(STONE, 0.6));
      a.outline(O);
    }),
    fireA: url(32, 32, (a) => drawFire(a, 0)),
    fireB: url(32, 32, (a) => drawFire(a, 1)),
    anvil: url(32, 20, (a) => {
      a.poly([[0, 3], [6, 3], [6, 8]], STEEL); // 뿔
      a.rect(6, 2, 22, 5, STEEL).rect(6, 2, 22, 1, shade(STEEL, 1.3)).rect(6, 6, 22, 1, shade(STEEL, 0.7));
      a.rect(12, 7, 10, 5, shade(STEEL, 0.8)).rect(8, 12, 18, 5, shade(STEEL, 0.9)).rect(8, 16, 18, 1, shade(STEEL, 0.6));
      a.outline(O);
    }),
    hammer: url(16, 16, (a) => {
      a.line(2, 14, 9, 7, WOOD, 1, 2);
      a.poly([[6, 5], [11, 0], [15, 4], [10, 9]], 0xb9c7cf).line(7, 5, 11, 1, 0xe8eef0);
      a.outline(O);
    }),
  };
  return cache;
}

/** 아궁이 불꽃. frame마다 혀 모양이 조금 달라 번갈아 보이면 일렁인다 */
function drawFire(a, frame) {
  a.disc(16, 22, 9, 0xff6a3d, 0.25).disc(16, 21, 6.5, 0xff6a3d, 0.35); // 아궁이 안쪽 빛
  const tongues = frame ? [[11, 19], [15, 15], [19, 18], [22, 21]] : [[10, 20], [14, 17], [18, 14], [21, 19]];
  for (const [x, top] of tongues) {
    a.rect(x, top + 2, 2, 26 - top - 2, 0xff6a3d).rect(x, top, 1, 2, 0xff9a3d);
    a.rect(x + (frame ? 1 : 0), top + 4, 1, 26 - top - 5, 0xffd75e);
  }
  a.rect(11, 24, 10, 2, 0xfff1c9);
}
