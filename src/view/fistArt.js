// 6N 주먹 덮개: 손잡이 위에 덧그리는 작은 주먹. 전투는 텍스처로, 페이퍼돌은 이미지 주소로 굽는다
import { PixelArt, bakeArt, artToDataUrl } from './pixelArt.js';
import { handsOf } from './heldPose.js';

export const FIST_SIZE = 6; // 도트 수 (테두리 1도트 포함)
const SHAPE = ['.####.', '#hhms#', '#hmms#', '#mssm#', '#smms#', '.####.'];

const mid = (a, b) => [16, 8, 0].reduce((c, k) => c | ((((a >> k) & 255) + ((b >> k) & 255)) >> 1) << k, 0);

function fistArt(name) {
  const [light, dark, line] = handsOf(name).fist;
  return new PixelArt(FIST_SIZE, FIST_SIZE).grid(SHAPE, { h: light, m: mid(light, dark), s: dark, '#': line });
}

const urls = new Map();
/** 페이퍼돌용 이미지 주소 */
export function fistUrl(name) {
  if (!urls.has(name)) urls.set(name, artToDataUrl(fistArt(name), 1));
  return urls.get(name);
}

/** 전투용 텍스처 이름 (장면마다 한 번만 굽는다) */
export function fistTexture(scene, name) {
  const key = `fist-${name}`;
  if (!scene.textures.exists(key)) bakeArt(scene, key, fistArt(name), 1);
  return key;
}
