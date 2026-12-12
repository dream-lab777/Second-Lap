import { TILE, BLOCK_COLORS, toWorld } from './theme.js';

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 파편 파티클, 충격파, 화면 흔들림 */
export class EffectsView {
  constructor(scene) {
    this.scene = scene;
    this.emitters = {};
    for (const [type, c] of Object.entries(BLOCK_COLORS)) {
      this.emitters[type] = scene.add
        .particles(0, 0, 'chip', {
          emitting: false,
          maxAliveParticles: 500,
          tint: [c.base, c.light, c.dark],
          speed: { min: 50, max: 190 },
          lifespan: { min: 220, max: 520 },
          scale: { start: 1, end: 0.1 },
          rotate: { start: 0, end: 300 },
        })
        .setDepth(6);
    }
  }

  /** 맞은 쪽(소인 방향)으로 부스러기가 튄다 */
  chip(block, fromX, fromY) {
    const deg = (Math.atan2(fromY - block.y, fromX - block.x) * 180) / Math.PI;
    const emitter = this.emitters[block.type];
    emitter.setEmitterAngle({ min: deg - 55, max: deg + 55 });
    const edge = TILE * 0.4;
    const rad = (deg * Math.PI) / 180;
    emitter.explode(3, toWorld(block.x) + Math.cos(rad) * edge, toWorld(block.y) + Math.sin(rad) * edge);
  }

  burst(block) {
    const emitter = this.emitters[block.type];
    emitter.setEmitterAngle({ min: 0, max: 360 });
    emitter.explode(block.type === 'core' ? 40 : 12, toWorld(block.x), toWorld(block.y));
    if (block.type === 'core') this.shake(160, 0.006);
  }

  shockwave(x, y, size = TILE * 3.2, ms = 260, tint = 0xffffff) {
    const ring = this.scene.add.image(toWorld(x), toWorld(y), 'ring').setDepth(6).setTint(tint).setAlpha(0.7).setScale(0.1);
    this.scene.tweens.add({
      targets: ring, scale: size / 128, alpha: 0, duration: ms, ease: 'Cubic.Out', onComplete: () => ring.destroy(),
    });
  }

  shake(ms, intensity) {
    if (!calm) this.scene.cameras.main.shake(ms, intensity);
  }
}
