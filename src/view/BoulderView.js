// 6Z 딜 측정용 고대 거암 한 덩어리: 등급이 오를수록 금이 깊어지고, 맞을 때마다 반대쪽으로 움찔한다
import { DPS_GRADES } from '../data/dpsChallenge.js';
import { iconUrl } from './assetLoader.js';
import { quality } from './quality.js';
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
    const size = cells * TILE;
    this.x = toWorld(center.x);
    this.y = toWorld(center.y);
    // 바닥 그림자 두 겹: 넓고 옅은 것 위에 좁고 진한 것
    this.shadows = [];
    for (const [w, h, a] of [[1.3, 0.62, shadow * 0.6], [1.1, 0.46, shadow]]) {
      this.shadows.push(scene.add.ellipse(this.x, this.y + size * 0.38, size * w, size * h, 0x000000, a).setDepth(1.2));
    }
    this.image = scene.add.image(this.x, this.y, keyOf(0)).setDepth(1.6);
    this.image.setScale(size / this.image.width);
    // 큰 타격에 번쩍이는 흰 겹, 금 속에서 맥동하는 빛
    this.flash = scene.add.image(this.x, this.y, keyOf(0)).setScale(this.image.scale).setDepth(1.62).setBlendMode('ADD').setVisible(false);
    this.energy = scene.add.image(this.x, this.y, 'glow').setScale(size / 110).setDepth(1.61).setBlendMode('ADD').setVisible(false);
    this.stage = 0;
    this.hitAt = -Infinity;
    this.bigAt = -Infinity;
    this.now = 0;
    this.dir = [0, 0];
  }

  setStage(stage) {
    this.stage = stage;
    this.image.setTexture(keyOf(stage));
    this.flash.setTexture(keyOf(stage));
    this.bigAt = this.now;
    this.energy.setVisible(quality.glow && stage >= DPS_VIEW.boulder.energy.from).setTint(DPS_VIEW.boulder.energy.colors[stage]);
  }

  /** @param big 최고 한 방에 가까운 큰 타격 */
  hit(fromX, fromY, big = false) {
    const dx = this.x - toWorld(fromX);
    const dy = this.y - toWorld(fromY);
    const l = Math.hypot(dx, dy) || 1;
    this.dir = [dx / l, dy / l];
    this.hitAt = this.now;
    this.bornAt ??= this.now;
    const { gapMs, warmupMs } = DPS_VIEW.boulder.bigHit;
    if (big && this.now - this.bornAt > warmupMs && this.now - this.bigAt > gapMs) this.bigAt = this.now;
  }

  /** 측정 끝: 0 → 1로 갈수록 하얗게 달아오르고 크게 떤다 */
  overheat(k) {
    this.heat = k;
    this.stage = Math.max(this.stage, DPS_GRADES.length - 1);
    this.image.setTexture(keyOf(this.stage));
    this.flash.setTexture(keyOf(this.stage));
    this.energy.setVisible(true).setTint(DPS_VIEW.boulder.energy.colors.at(-1));
  }

  /** 산산조각 난 뒤: 그림자만 옅게 남는다 */
  shatter() {
    this.broken = true;
    for (const img of [this.image, this.flash, this.energy]) img.setVisible(false);
    for (const s of this.shadows) s.setAlpha(0.35);
  }

  update(time) {
    this.now = time;
    if (this.broken) return;
    if (this.heat !== undefined) {
      const amp = 2 + this.heat * 5;
      const x = this.x + Math.round(Math.sin(time / 11) * amp);
      const y = this.y + Math.round(Math.cos(time / 13) * amp);
      this.image.setPosition(x, y);
      this.flash.setPosition(x, y).setVisible(true).setAlpha(0.15 + this.heat * 0.75);
      this.energy.setAlpha(0.6 + this.heat * 0.4);
      return;
    }
    const { shakePx, bigShakePx, shakeMs, bigHit, energy } = DPS_VIEW.boulder;
    const big = time - this.bigAt;
    const k = big < shakeMs ? bigShakePx : time - this.hitAt < shakeMs ? shakePx : 0;
    const x = this.x + Math.round(this.dir[0] * k);
    const y = this.y + Math.round(this.dir[1] * k);
    this.image.setPosition(x, y);
    this.flash.setPosition(x, y).setVisible(big < bigHit.flashMs);
    if (this.energy.visible) this.energy.setAlpha(energy.alpha * this.stage * (0.75 + Math.sin((time / energy.ms) * Math.PI * 2) * 0.25));
  }
}
