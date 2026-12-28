import { PixelArt, artToDataUrl, shade } from './pixelArt.js';
import { COLORS, FORGE_VIEW } from './theme.js';

const O = COLORS.outline;
const STEEL = 0x8d98b0;
const WOOD = 0x8a5a33;
let cache = null;

/** 로비 대장간 그림 (모루, 망치)을 한 번만 그려 이미지 주소로 돌려준다 */
export function forgeArt() {
  if (cache) return cache;
  const s = FORGE_VIEW.artScale;
  const url = (w, h, draw) => {
    const art = new PixelArt(w, h);
    draw(art);
    return artToDataUrl(art, s);
  };
  cache = {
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
