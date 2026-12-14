import { MAGIC_VFX, VFX_TIERS, toWorld, vfxColor } from './theme.js';

/** 마법탄과 옅은 빛 꼬리. 착탄 폭발은 VfxManager가 맡는다 */
export class ProjectileView {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map(); // projectile id → { image, trailWait }
    this.trail = scene.add
      .particles(0, 0, 'orb', {
        emitting: false, maxAliveParticles: 160, lifespan: 180, speed: 0,
        scale: { start: 0.5, end: 0 }, alpha: { start: MAGIC_VFX.trailAlpha, end: 0 },
      })
      .setDepth(5);
  }

  update(projectiles, alpha, deltaMs) {
    const flying = new Set();
    for (const p of projectiles) {
      flying.add(p.id);
      let item = this.items.get(p.id);
      if (!item) {
        const scale = 0.75 * Math.sqrt(VFX_TIERS[p.stats.vfxTier - 1].size);
        item = { image: this.scene.add.image(0, 0, 'orb').setDepth(6).setAlpha(0.85).setScale(scale), trailWait: 0 };
        this.items.set(p.id, item);
      }
      const { image } = item;
      image.setPosition(toWorld(p.prevX + (p.x - p.prevX) * alpha), toWorld(p.prevY + (p.y - p.prevY) * alpha));
      item.trailWait -= deltaMs;
      if (item.trailWait > 0) continue;
      item.trailWait = MAGIC_VFX.trailGapMs;
      this.trail.setParticleTint(vfxColor(p.weapon.id, p.stats.vfxElement));
      this.trail.emitParticleAt(image.x, image.y, 1);
    }
    for (const [id, { image }] of this.items) {
      if (flying.has(id)) continue;
      image.destroy();
      this.items.delete(id);
    }
  }
}
