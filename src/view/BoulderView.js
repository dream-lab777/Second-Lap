// 6Z 딜 측정용 고대 거암 한 덩어리: 등급이 오를수록 금이 깊어지고, 맞을 때마다 반대쪽으로 움찔한다
import { DPS_GRADES } from '../data/dpsChallenge.js';
import { iconUrl } from './assetLoader.js';
import { DPS_VIEW, TILE, toWorld } from './theme.js';

const keyOf = (stage) => `dps_boulder_${stage}`;

export function preloadBoulder(scene) {
  DPS_GRADES.forEach((_, i) => {
    if (iconUrl(keyOf(i)) && !scene.textures.exists(keyOf(i))) scene.load.image(keyOf(i), iconUrl(keyOf(i)));
  });
}

export class BoulderView {
  /** @param center 가운데 칸 좌표 (반 칸일 수 있다) */
  constructor(scene, center) {
    const { cells, shadow } = DPS_VIEW.boulder;
    this.x = toWorld(center.x);
    this.y = toWorld(center.y);
    scene.add.ellipse(this.x, this.y + cells * TILE * 0.42, cells * TILE * 1.06, cells * TILE * 0.36, 0x000000, shadow).setDepth(1.2);
    this.image = scene.add.image(this.x, this.y, keyOf(0)).setDepth(1.6);
    this.image.setScale((cells * TILE) / this.image.width);
    this.hitAt = -Infinity;
    this.now = 0;
    this.dir = [0, 0];
  }

  setStage(stage) {
    this.image.setTexture(keyOf(stage));
  }

  hit(fromX, fromY) {
    const dx = this.x - toWorld(fromX);
    const dy = this.y - toWorld(fromY);
    const l = Math.hypot(dx, dy) || 1;
    this.dir = [dx / l, dy / l];
    this.hitAt = this.now;
  }

  update(time) {
    this.now = time;
    const { shakePx, shakeMs } = DPS_VIEW.boulder;
    const k = time - this.hitAt < shakeMs ? shakePx : 0;
    this.image.setPosition(this.x + Math.round(this.dir[0] * k), this.y + Math.round(this.dir[1] * k));
  }
}
