// 무기를 든 팔. 6T: 손잡이를 감싸 쥔 주먹을 몸과 같은 도트·같은 살빛으로 그린다
// 6U: 몸 그림에서 팔을 떼어 위팔과 아래팔로 나눈다. 어깨 → 팔꿈치 → 주먹 → 무기가 관절로 이어져 함께 휘둘린다
import { armOf, handsOf } from './heldPose.js';

/** 주먹 그림 한 변 (도트). 가운데가 손 자리에 온다 */
export const HAND_SIZE = 13;

/**
 * 세로 손잡이를 감싸 쥔 주먹. o 어두운 외곽선, s 그늘, m 손등, l 밝은 곳. 손가락 하나가 두 줄이고, 왼쪽 위는 엄지다
 * 6X: 손바닥처럼 밝던 면을 손등 톤으로 낮추고 밝은 도트는 마디에만 남겼다. 가로 손잡이는 이 그림을 눕혀 쓴다 (손가락은 늘 손잡이와 직각)
 */
const FISTS = {
  3: [
    '..oooo..',
    '.olmmmo.',
    'olmmmmso',
    'omssolmo',
    'ommmosso',
    'osmmolmo',
    'ossmosso',
    '.oosommo',
    '...oooo.',
  ],
  4: [
    '..ooooo..',
    '.olmmmmo.',
    'olmmmmmso',
    'omsssolmo',
    'ommmmosso',
    'ommmmolmo',
    'osmmmosso',
    'osmmmolmo',
    'osssmosso',
    '.ooosommo',
    '....oooo.',
  ],
};

/** 주먹의 도트 목록 [x, y, 빛깔 글자]. 손 자리가 (0, 0)이고 손잡이는 세로 */
export function fistDots(name) {
  const rows = FISTS[handsOf(name).fingers];
  const cx = rows[0].length >> 1;
  const cy = rows.length >> 1;
  return rows.flatMap((row, y) => [...row].map((c, x) => [x - cx, y - cy, c])).filter(([, , c]) => c !== '.');
}

/** 주먹의 회전. 그림 속 무기는 45도로 기울어 있어, 이만큼 돌리면 손가락이 늘 손잡이와 직각이다 */
export const fistTurn = (rot) => rot + Math.PI / 4;

const LAP = 1.5; // 관절에서 두 조각이 겹치는 도트. 돌려도 틈이 벌어지지 않는다

/**
 * 도트 하나가 몸·위팔·아래팔 가운데 어디에 들어가는지 (겹치는 곳은 둘 다)
 * @returns {{ body: boolean, upper: boolean, fore: boolean }}
 */
export function partOf({ shoulder, elbow, hand, wide }, x, y) {
  const len = Math.hypot(hand[0] - shoulder[0], hand[1] - shoulder[1]);
  const ax = (hand[0] - shoulder[0]) / len;
  const ay = (hand[1] - shoulder[1]) / len;
  const [dx, dy] = [x - shoulder[0], y - shoulder[1]];
  const along = dx * ax + dy * ay;
  const side = ax * dy - ay * dx;
  const joint = Math.hypot(elbow[0] - shoulder[0], elbow[1] - shoulder[1]);
  const arm = side >= -wide[0] && side <= wide[1];
  return { body: !arm || along < LAP, upper: arm && along >= -LAP && along <= joint + LAP, fore: arm && along >= joint - LAP };
}

/**
 * 그림에 그려져 있던 빈손(펼친 손바닥)의 도트인지. 주먹이 대신하므로 지운다 (팔목은 남긴다)
 * @param dx·dy 손 자리에서의 도트 거리, frame 0 늘어뜨린 팔(손끝이 아래), 1 앞으로 뻗은 팔(손끝이 앞)
 */
export const isOldHand = (dx, dy, frame) => (frame === 1 ? dx >= -1 && Math.abs(dy) <= 7 : dx >= -2 && dy >= -1 && Math.hypot(dx, dy) <= 10);

/** 떼어 낸 뒤 가장 큰 덩어리에서 떨어져 나온 부스러기 도트를 지운다 (8방향으로 이어진 것이 한 덩어리) */
export function dropCrumbs(data, width, height) {
  const seen = new Uint8Array(width * height);
  const groups = [];
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || !data[start * 4 + 3]) continue;
    const group = [start];
    seen[start] = 1;
    for (let k = 0; k < group.length; k++) {
      const x = group[k] % width;
      const y = Math.floor(group[k] / width);
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
        const n = ny * width + nx;
        if (!seen[n] && data[n * 4 + 3]) {
          seen[n] = 1;
          group.push(n);
        }
      }
    }
    groups.push(group);
  }
  groups.sort((a, b) => b.length - a.length);
  for (const group of groups.slice(1)) for (const n of group) data[n * 4 + 3] = 0;
}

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
  // 6X 손등 톤: 밝은 손바닥 빛깔은 쓰지 않고, 외곽선은 가장 어두운 색을 한 번 더 눌러 또렷하게 한다
  const line = list[Math.floor(0.03 * (list.length - 1))].map((v) => Math.round(v * 0.55));
  return { o: `rgb(${line.join(',')})`, s: at(0.3), m: at(0.56), l: at(0.78) };
}

function newCanvas(width, height) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  canvas.getContext('2d', { willReadFrequently: true }); // 색을 읽고 Phaser도 다시 읽는다
  return canvas;
}

const baked = new Map(); // 몸 그림 이름 → 구운 것. 전투와 로비가 같이 쓴다

/** 팔을 떼어 낸 몸(두 프레임), 프레임마다의 위팔·아래팔 [대기, 행동], 주먹 */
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
  const uppers = [];
  const fores = [];
  for (const frame of [0, 1]) {
    const joint = armOf(name, frame);
    const image = ctx.getImageData(frame * fw, 0, fw, fh);
    const layers = { body: image, upper: new ImageData(fw, fh), fore: new ImageData(fw, fh) };
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      const i = (y * fw + x) * 4;
      const part = partOf(joint, x, y);
      const gone = isOldHand(x - joint.hand[0], y - joint.hand[1], frame); // 펴진 손은 주먹이 대신한다
      for (const key of ['upper', 'fore']) if (part[key] && !gone) for (let k = 0; k < 4; k++) layers[key].data[i + k] = image.data[i + k];
      if (!part.body || gone) image.data[i + 3] = 0;
    }
    for (const layer of Object.values(layers)) dropCrumbs(layer.data, fw, fh);
    ctx.putImageData(image, frame * fw, 0);
    for (const [key, list] of [['upper', uppers], ['fore', fores]]) {
      const canvas = newCanvas(fw, fh);
      canvas.getContext('2d').putImageData(layers[key], 0, 0);
      list.push(canvas);
    }
  }
  const fist = newCanvas(HAND_SIZE, HAND_SIZE);
  const pen = fist.getContext('2d');
  for (const [x, y, c] of fistDots(name)) {
    pen.fillStyle = colors[c];
    pen.fillRect(x + (HAND_SIZE >> 1), y + (HAND_SIZE >> 1), 1, 1);
  }
  return { body, uppers, fores, fist };
}

/** 전투용 텍스처 이름들 { body, uppers, fores, fist }. 장면이 달라도 한 번만 굽는다 */
export function gripTextures(scene, sheet) {
  const { textures } = scene;
  const name = (part) => `${sheet.key}-${part}`;
  const keys = { body: name('grip'), uppers: [name('upper0'), name('upper1')], fores: [name('fore0'), name('fore1')], fist: name('fist') };
  if (!textures.exists(keys.body)) {
    const parts = gripParts(textures.get(sheet.key).getSourceImage(), sheet);
    const texture = textures.addCanvas(keys.body, parts.body);
    for (const f of [0, 1]) texture.add(f, 0, f * sheet.frameWidth, 0, sheet.frameWidth, sheet.frameHeight);
    for (const f of [0, 1]) {
      textures.addCanvas(keys.uppers[f], parts.uppers[f]);
      textures.addCanvas(keys.fores[f], parts.fores[f]);
    }
    textures.addCanvas(keys.fist, parts.fist);
  }
  return keys;
}
