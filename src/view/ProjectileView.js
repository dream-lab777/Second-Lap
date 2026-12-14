import Phaser from 'phaser';
import { VFX_TIERS, toWorld, vfxColor } from './theme.js';

/** 마법탄과 빛 꼬리. 착탄 폭발은 VfxManager가 맡는다 */
export class ProjectileView {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map(); // projectile id → image
    this.trail = scene.add
      .particles(0, 0, 'orb', {
        emitting: false, maxAliveParticles: 400, lifespan: 300, speed: 0, blendMode: 'ADD',
        scale: { start: 0.8, end: 0 }, alpha: { start: 0.6, end: 0 },
      })
      .setDepth(5);
  }

  update(projectiles, alpha) {
    const flying = new Set();
    for (const p of projectiles) {
      flying.add(p.id);
      let image = this.items.get(p.id);
      if (!image) {
        image = this.scene.add.image(0, 0, 'orb').setDepth(6).setBlendMode(Phaser.BlendModes.ADD).setScale(1.1 * VFX_TIERS[p.stats.vfxTier - 1].size);
        this.items.set(p.id, image);
      }
      image.setPosition(toWorld(p.prevX + (p.x - p.prevX) * alpha), toWorld(p.prevY + (p.y - p.prevY) * alpha));
      this.trail.setParticleTint(vfxColor(p.weapon.id, p.stats.vfxElement));
      this.trail.emitParticleAt(image.x, image.y, 1);
    }
    for (const [id, image] of this.items) {
      if (flying.has(id)) continue;
      image.destroy();
      this.items.delete(id);
    }
  }
}
