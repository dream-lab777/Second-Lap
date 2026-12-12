import { COLORS, toWorld } from './theme.js';

/** 집결 깃발 */
export class RallyView {
  constructor(scene) {
    this.scene = scene;
    this.shown = null;
    this.ring = scene.add.image(0, 0, 'ring').setTint(COLORS.rally).setDepth(7).setVisible(false);
    this.flag = scene.add.image(0, 0, 'flag').setOrigin(0.15, 1).setDepth(8).setVisible(false);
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
        this.scene.tweens.add({ targets: this.flag, y, duration: 320, ease: 'Bounce.Out' });
      }
    }
    if (rally) {
      const k = (time % 1100) / 1100;
      this.ring.setScale(0.15 + k * 0.4).setAlpha(0.8 * (1 - k));
    }
  }
}
