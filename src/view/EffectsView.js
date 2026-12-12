import { BLOCK_TYPES } from '../data/balance.js';
import { TILE, BLOCK_COLORS, COLORS, WEAPON_COLORS, MONSTER_COLORS, toWorld } from './theme.js';

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 파편 파티클, 충격파, 화면 흔들림 */
export class EffectsView {
  constructor(scene) {
    this.scene = scene;
    this.emitters = {};
    const palettes = {
      ...Object.fromEntries(Object.entries(BLOCK_COLORS).map(([type, c]) => [type, [c.base, c.light, c.dark]])),
      ...Object.fromEntries(Object.entries(WEAPON_COLORS).map(([id, c]) => [id, [c, COLORS.body, 0xffffff]])),
      ...Object.fromEntries(Object.entries(MONSTER_COLORS).map(([id, c]) => [id, [c, 0x5a1730, 0xffa08c]])),
      magic: [COLORS.magic, 0xffffff, 0x8f5be0],
      spark: [COLORS.elite, 0xffffff],
    };
    for (const [key, tint] of Object.entries(palettes)) {
      this.emitters[key] = scene.add
        .particles(0, 0, 'chip', {
          emitting: false,
          maxAliveParticles: 500,
          tint,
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
    // 묻힌 블록은 정체가 드러나지 않게 중층 색 부스러기를 쓴다
    const emitter = this.emitters[BLOCK_TYPES[block.type].buried ? 'rock' : block.type];
    emitter.setEmitterAngle({ min: deg - 55, max: deg + 55 });
    const edge = TILE * 0.4;
    const rad = (deg * Math.PI) / 180;
    emitter.explode(3, toWorld(block.x) + Math.cos(rad) * edge, toWorld(block.y) + Math.sin(rad) * edge);
  }

  burst(block) {
    this.pop(block.type, block.x, block.y, block.type === 'core' ? 40 : 12);
    if (block.type === 'core') this.shake(160, 0.006);
  }

  /** 사방으로 터지는 파티클. key는 블록 종류, 무기, 몬스터 id 또는 magic, spark */
  pop(key, x, y, count) {
    this.emitters[key].setEmitterAngle({ min: 0, max: 360 });
    this.emitters[key].explode(count, toWorld(x), toWorld(y));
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
