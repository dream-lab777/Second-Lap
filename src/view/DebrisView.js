// 7B 파편 그리기: DebrisPool의 파편마다 그림 하나를 돌려 쓴다 (새로 만들지 않는다). 수의 상한은 그래픽 품질의 debris
import Phaser from 'phaser';
import { DebrisPool } from './debrisPool.js';
import { DEBRIS_VIEW } from './theme.js';
import { quality } from './quality.js';

export class DebrisView {
  constructor(scene) {
    this.cam = scene.cameras.main;
    this.pool = new DebrisPool(quality.debris, () => Phaser.Math.RND.frac());
    this.images = Array.from({ length: quality.debris }, () => scene.add.image(0, 0, 'chunk-0').setDepth(6).setVisible(false));
    this.shown = 0;
  }

  update(ms) {
    const { pool, images } = this;
    if (!pool.live.length && !this.shown) return;
    pool.step(Math.min(ms, 50));
    const { at, max } = DEBRIS_VIEW.zoomBoost; // 멀리서 볼 때는 조각을 키워 부서지는 것이 보이게 한다
    const boost = Math.min(max, Math.max(1, at / this.cam.zoom));
    pool.live.forEach((p, i) => {
      const img = images[i];
      const t = p.age / p.lifeMs;
      const key = p.kind === 'puff' ? 'puff' : p.kind === 'flash' ? (p.round ? 'flash-round' : 'block-flash') : `chunk-${p.shape}`;
      if (img.texture.key !== key) img.setTexture(key);
      const size = p.kind === 'puff' ? p.size * (0.6 + t * 0.9) : p.kind === 'flash' ? p.size : p.size * boost;
      const alpha = p.kind === 'puff' ? 0.5 * (1 - t) : p.kind === 'flash' ? 0.85 : Math.min(1, (1 - t) * 3);
      img.setVisible(true).setPosition(p.x, p.y - p.z).setRotation(p.rot).setScale(size / img.width).setTint(p.color).setAlpha(alpha)
        .setBlendMode(p.kind === 'flash' || p.glow ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    });
    for (let i = pool.live.length; i < this.shown; i++) images[i].setVisible(false);
    this.shown = pool.live.length;
  }
}
