// 6R 손잡이를 쥔 손: 몸 그림에 이미 있는 손을 둥글게 오려 무기 위에 다시 얹는다. 따로 그린 주먹(6N·6Q)은 떠 있는 점처럼 보여 없앴다
// 무기를 몸 뒤에 그리는 컷은 몸의 손이 이미 손잡이를 덮으므로 얹지 않는다
import { handsOf } from './heldPose.js';

/** 오려 낸 손 그림 한 변 (도트) */
export const HAND_SIZE = 13;

/** 손 그림의 왼쪽 위가 놓이는 시트 안 도트 자리 */
export function handOrigin(name, frame) {
  const [hx, hy] = handsOf(name)[frame ? 'act' : 'idle'];
  return [Math.floor(hx) - (HAND_SIZE >> 1), Math.floor(hy) - (HAND_SIZE >> 1)];
}

/** 손으로 볼 도트인지 (dx, dy는 손 가운데에서 떨어진 도트) */
export const inHand = (name, frame, dx, dy) => Math.hypot(dx, dy) <= handsOf(name).grab[frame] + 0.3;

/** ctx에 손만 그린다. body: 두 프레임이 나란한 몸 그림 */
function cutHand(ctx, body, sheet, frame) {
  const [ox, oy] = handOrigin(sheet.name, frame);
  const mid = HAND_SIZE >> 1;
  for (let y = 0; y < HAND_SIZE; y++) for (let x = 0; x < HAND_SIZE; x++) {
    if (inHand(sheet.name, frame, x - mid, y - mid)) ctx.drawImage(body, frame * sheet.frameWidth + ox + x, oy + y, 1, 1, x, y, 1, 1);
  }
}

/** 페이퍼돌용: 두 프레임의 손 캔버스 */
export const handCanvases = (body, sheet) => [0, 1].map((frame) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = HAND_SIZE;
  cutHand(canvas.getContext('2d'), body, sheet, frame);
  return canvas;
});

/** 전투용 텍스처 이름 (장면마다 한 번만 굽는다) */
export function handTexture(scene, sheet, frame) {
  const key = `hand-${sheet.name}-${frame}`;
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, HAND_SIZE, HAND_SIZE);
    cutHand(texture.context, scene.textures.get(sheet.key).getSourceImage(), sheet, frame);
    texture.refresh();
  }
  return key;
}
