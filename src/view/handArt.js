// 6T 손잡이를 감싸 쥔 주먹. 몸 그림의 손은 펴져 있거나 손등이 보여 무기를 얹은 것처럼 보였다.
// 그 손을 지우고, 손가락이 손잡이를 가로질러 감은 주먹을 몸과 같은 도트 크기·같은 살빛(장갑 빛)으로 그린다
import { handsOf } from './heldPose.js';

/** 주먹 그림 한 변 (도트). 가운데가 손 자리에 온다 */
export const HAND_SIZE = 13;

/**
 * 세로 손잡이를 쥔 주먹. o 외곽선, s 그늘, m 살빛, l 밝은 곳. 손가락 하나가 두 줄이고, 왼쪽 위는 엄지다
 * 가로 손잡이는 이 그림을 눕혀 쓴다 (손가락은 늘 손잡이와 직각)
 */
const FISTS = {
  3: [
    '.ooooo..',
    'olllmmo.',
    'olmmmsoo',
    'ossollmo',
    'ommossso',
    'osmollmo',
    '.osossso',
    '..ooooo.',
  ],
  4: [
    '..ooooo..',
    '.olllmmo.',
    'ollmmmsoo',
    'omssollmo',
    'ommmossso',
    'ommmollmo',
    'osmmossso',
    '.osmollmo',
    '..ososso.',
    '...ooooo.',
  ],
};

/** 주먹의 도트 목록 [x, y, 빛깔 글자]. 손 자리가 (0, 0) */
export function fistDots(name, lying) {
  const rows = FISTS[handsOf(name).fingers];
  const cx = rows[0].length >> 1;
  const cy = rows.length >> 1;
  return rows.flatMap((row, y) => [...row].map((c, x) => (lying ? [y - cy, cx - x, c] : [x - cx, y - cy, c]))).filter(([, , c]) => c !== '.');
}

/** 손잡이가 세로보다 가로에 가까운 자세인지 (그림 속 무기는 45도로 기울어 있다) */
export const isLying = (rot) => Math.abs(Math.cos(rot - Math.PI / 4)) > Math.SQRT1_2;

/** 행동 프레임에서 지울 도트인지: 손 자리부터 바깥쪽 (팔목은 남긴다) */
export const isOldHand = (dx, dy) => dx >= -1 && Math.abs(dy) <= 7;

/** 몸 그림의 손에서 외곽선·그늘·살빛·밝은 곳 네 가지 색을 고른다 */
function handColors(pixels, width, [hx, hy], reach) {
  const list = [];
  for (let y = hy - reach; y <= hy + reach; y++) for (let x = hx - reach; x <= hx + reach; x++) {
    const i = (y * width + x) * 4;
    if (Math.hypot(x - hx, y - hy) <= reach && pixels[i + 3] > 200) list.push([pixels[i], pixels[i + 1], pixels[i + 2]]);
  }
  const light = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;
  list.sort((a, b) => light(a) - light(b));
  const at = (t) => `rgb(${list[Math.floor(t * (list.length - 1))].join(',')})`;
  return { o: at(0.03), s: at(0.36), m: at(0.66), l: at(0.92) };
}

function newCanvas(width, height) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  canvas.getContext('2d', { willReadFrequently: true }); // 색을 읽고 Phaser도 다시 읽는다
  return canvas;
}

const baked = new Map(); // 몸 그림 이름 → 구운 것. 전투와 로비가 같이 쓴다

/** 손을 지운 몸(두 프레임)과 주먹 두 장 [세로 손잡이, 가로 손잡이] */
export function gripParts(source, sheet) {
  if (!baked.has(sheet.name)) baked.set(sheet.name, bake(source, sheet));
  return baked.get(sheet.name);
}

function bake(source, { frameWidth: fw, frameHeight: fh, name }) {
  const { act } = handsOf(name);
  const body = newCanvas(source.width, source.height);
  const ctx = body.getContext('2d');
  ctx.drawImage(source, 0, 0);
  const colors = handColors(ctx.getImageData(0, 0, body.width, body.height).data, body.width, [fw + act[0], act[1]], 4);
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) if (isOldHand(x - act[0], y - act[1])) ctx.clearRect(fw + x, y, 1, 1);
  const fists = [false, true].map((lying) => {
    const canvas = newCanvas(HAND_SIZE, HAND_SIZE);
    const pen = canvas.getContext('2d');
    for (const [x, y, c] of fistDots(name, lying)) {
      pen.fillStyle = colors[c];
      pen.fillRect(x + (HAND_SIZE >> 1), y + (HAND_SIZE >> 1), 1, 1);
    }
    return canvas;
  });
  return { body, fists };
}

/** 전투용 텍스처 이름들 { body, fists }. 장면이 달라도 한 번만 굽는다 */
export function gripTextures(scene, sheet) {
  const { textures } = scene;
  const keys = { body: `${sheet.key}-grip`, fists: [0, 1].map((i) => `fist-${sheet.name}-${i}`) };
  if (!textures.exists(keys.body)) {
    const { body, fists } = gripParts(textures.get(sheet.key).getSourceImage(), sheet);
    const texture = textures.addCanvas(keys.body, body);
    for (const f of [0, 1]) texture.add(f, 0, f * sheet.frameWidth, 0, sheet.frameWidth, sheet.frameHeight);
    fists.forEach((canvas, i) => textures.addCanvas(keys.fists[i], canvas));
  }
  return keys;
}
