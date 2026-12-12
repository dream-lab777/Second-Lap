import Phaser from 'phaser';
import { COLORS, toWorld } from './theme.js';

/** 마법탄과 꼬리 입자 */
export class ProjectileView {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map(); // projectile id → image
    this.trail = scene.add
      .particles(0, 0, 'orb', {
        emitting: false, maxAliveParticles: 300, lifespan: 220, speed: 0, tint: COLORS.magic,
        scale: { start: 0.55, end: 0 }, alpha: { start: 0.6, end: 0 },
      })
      .setDepth(5);
  }

  update(projectiles, alpha) {
    const flying = new Set();
    for (const p of projectiles) {
      flying.add(p.id);
      let image = this.items.get(p.id);
      if (!image) {
        image = this.scene.add.image(0, 0, 'orb').setDepth(6).setBlendMode(Phaser.BlendModes.ADD).setScale(p.isElite ? 1.6 : 1.1);
        this.items.set(p.id, image);
      }
      image.setPosition(toWorld(p.prevX + (p.x - p.prevX) * alpha), toWorld(p.prevY + (p.y - p.prevY) * alpha));
      this.trail.emitParticleAt(image.x, image.y, 1);
    }
    for (const [id, image] of this.items) {
      if (flying.has(id)) continue;
      image.destroy();
      this.items.delete(id);
    }
  }
}
