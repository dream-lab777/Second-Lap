import { PixelArt, artToDataUrl } from './pixelArt.js';
import { createMonsterArt } from './abyssTextures.js';

let cache = null;

/** 심연 몬스터 8종 도트를 도감·펫 칸 아이콘용 이미지 주소로 (한 번만 그린다, 5C) */
export function petIcons() {
  if (cache) return cache;
  if (typeof document === 'undefined') return {}; // 테스트처럼 캔버스가 없는 곳
  cache = {};
  createMonsterArt((key, w, h, draw) => {
    const art = new PixelArt(w, h);
    draw(art);
    cache[key.replace('abyss-', '')] = artToDataUrl(art, 3);
  });
  return cache;
}
