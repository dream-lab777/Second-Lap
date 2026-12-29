import { COLORS, RALLY_VIEW, SPRITE_VIEW, toWorld } from './theme.js';
import { sheetPose } from './assetLoader.js';

/** 6W 일회성 집결 핑: 깃발이 꽂히고 원형 파동이 퍼진 뒤 RALLY_VIEW.fadeMs 동안 옅어져 사라진다. 새로 찍으면 앞의 것은 바로 지운다 */
export class RallyView {
  constructor(scene) {
    this.scene = scene;
    this.leftMs = 0;
    this.spot = { x: 0, y: 0 };
    this.rings = RALLY_VIEW.ringDelaysMs.map(() => scene.add.image(0, 0, 'ring').setTint(COLORS.rally).setDepth(7).setVisible(false));
    this.flag = scene.add.image(0, 0, 'flag').setOrigin(0.15, 1).setDepth(8).setVisible(false);
    this.pose = sheetPose(scene, 'expObject', 'rallyFlag', SPRITE_VIEW.expObject.rallyFlag);
    this.drop = { y: 0 }; // 꽂히는 순간 위에서 떨어지는 높이
    if (this.pose) this.flag.setTexture(this.pose.sheet.key);
  }

  get visible() {
    return this.leftMs > 0;
  }

  ping(x, y) {
    this.spot = { x: toWorld(x), y: toWorld(y) };
    this.leftMs = RALLY_VIEW.fadeMs;
    this.drop.y = -RALLY_VIEW.dropPx;
    this.scene.tweens.killTweensOf(this.drop);
    this.scene.tweens.add({ targets: this.drop, y: 0, duration: RALLY_VIEW.dropMs, ease: 'Bounce.Out' });
  }

  clear() {
    this.leftMs = 0;
    this._hide();
  }

  update(time, delta) {
    if (!this.visible) return;
    this.leftMs -= delta;
    if (!this.visible) {
      this._hide();
      return;
    }
    const { x, y } = this.spot;
    const age = RALLY_VIEW.fadeMs - this.leftMs;
    const alpha = Math.min(1, this.leftMs / (RALLY_VIEW.fadeMs - RALLY_VIEW.holdMs));
    if (this.pose) this.pose.apply(this.flag, x, y - this.pose.foot + this.drop.y, 1, Math.floor(time / SPRITE_VIEW.flagFrameMs) % 2 === 1);
    else this.flag.setPosition(x, y + this.drop.y);
    this.flag.setVisible(true).setAlpha(alpha);
    this.rings.forEach((ring, i) => {
      const k = (age - RALLY_VIEW.ringDelaysMs[i]) / RALLY_VIEW.ringMs;
      const on = k >= 0 && k < 1;
      ring.setVisible(on);
      if (on) ring.setPosition(x, y).setScale(RALLY_VIEW.ringScale[0] + k * (RALLY_VIEW.ringScale[1] - RALLY_VIEW.ringScale[0])).setAlpha(0.9 * (1 - k));
    });
  }

  _hide() {
    for (const image of [this.flag, ...this.rings]) image.setVisible(false);
  }
}
