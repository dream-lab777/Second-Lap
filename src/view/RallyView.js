import { COLORS, SPRITE_VIEW, toWorld } from './theme.js';
import { sheetPose } from './assetLoader.js';

/** 집결 깃발. 6D: 2프레임으로 펄럭인다 (그림이 없으면 코드 도트) */
export class RallyView {
  constructor(scene) {
    this.scene = scene;
    this.shown = null;
    this.ring = scene.add.image(0, 0, 'ring').setTint(COLORS.rally).setDepth(7).setVisible(false);
    this.flag = scene.add.image(0, 0, 'flag').setOrigin(0.15, 1).setDepth(8).setVisible(false);
    this.pose = sheetPose(scene, 'expObject', 'rallyFlag', SPRITE_VIEW.expObject.rallyFlag);
    this.drop = { y: 0 }; // 꽂히는 순간 위에서 떨어지는 높이
    if (this.pose) this.flag.setTexture(this.pose.sheet.key);
  }

  update(rally, time) {
    if (rally !== this.shown) {
      this.shown = rally;
      this.flag.setVisible(!!rally);
      this.ring.setVisible(!!rally);
      if (rally) {
        const x = toWorld(rally.x);
        const y = toWorld(rally.y);
        this.ring.setPosition(x, y);
        this.flag.setPosition(x, y - 46);
        this.drop.y = -46;
        this.scene.tweens.killTweensOf([this.flag, this.drop]);
        this.scene.tweens.add(this.pose
          ? { targets: this.drop, y: 0, duration: 320, ease: 'Bounce.Out' }
          : { targets: this.flag, y, duration: 320, ease: 'Bounce.Out' });
      }
    }
    if (rally) {
      if (this.pose) this.pose.apply(this.flag, toWorld(rally.x), toWorld(rally.y) - this.pose.foot + this.drop.y, 1, Math.floor(time / SPRITE_VIEW.flagFrameMs) % 2 === 1);
      const k = (time % 1100) / 1100;
      this.ring.setScale(0.15 + k * 0.4).setAlpha(0.8 * (1 - k));
    }
  }
}
