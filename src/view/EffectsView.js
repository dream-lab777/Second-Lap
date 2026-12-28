import { BLOCK_TYPES } from '../data/balance.js';
import { TILE, BLOCK_COLORS, COLORS, WEAPON_COLORS, MONSTER_COLORS, VENT_VIEW, toWorld } from './theme.js';
import { quality } from './quality.js';

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 블록·유닛·몬스터 파편, 사건용 충격파, 화면 흔들림. 무기 타격 연출은 VfxManager가 맡는다 */
export class EffectsView {
  /** @param palettesOver 파편 색을 바꿀 종류 { 종류: [색…] } (6D 지형 타일 색에 맞춤) */
  constructor(scene, palettesOver = {}) {
    this.scene = scene;
    this.emitters = {};
    const palettes = {
      ...Object.fromEntries(Object.entries(BLOCK_COLORS).map(([type, c]) => [type, [c.base, c.light, c.dark]])),
      ...Object.fromEntries(Object.entries(WEAPON_COLORS).map(([id, c]) => [id, [c, COLORS.body, 0xffffff]])),
      ...Object.fromEntries(Object.entries(MONSTER_COLORS).map(([id, c]) => [id, [c, 0x5a1730, 0xffa08c]])),
      spark: [COLORS.elite, 0xffffff],
      vent: [VENT_VIEW.erupt, VENT_VIEW.warn, 0xffe08a],
      repair: [0x7fe3b0, 0xd9fff0],
      ...palettesOver,
    };
    for (const [key, tint] of Object.entries(palettes)) {
      this.emitters[key] = scene.add
        .particles(0, 0, 'chip', {
          emitting: false,
          maxAliveParticles: Math.ceil(500 * quality.particles),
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
    // 묻힌 블록과 드러나지 않은 코어는 정체가 드러나지 않게 중층 색 부스러기를 쓴다
    const hidden = BLOCK_TYPES[block.type].buried || (block.type === 'core' && !this.scene.state?.cores.find((c) => c.block === block)?.revealed);
    const emitter = this.emitters[hidden ? 'rock' : block.type];
    emitter.setEmitterAngle({ min: deg - 55, max: deg + 55 });
    const edge = TILE * 0.4;
    const rad = (deg * Math.PI) / 180;
    this._explode(emitter, 3, toWorld(block.x) + Math.cos(rad) * edge, toWorld(block.y) + Math.sin(rad) * edge);
  }

  burst(block) {
    this.pop(block.type, block.x, block.y, block.type === 'core' ? 40 : 12);
    if (block.type === 'core') this.shake(160, 0.006);
  }

  /** 사방으로 터지는 파티클. key는 블록 종류, 무기, 몬스터 id 또는 magic, spark */
  pop(key, x, y, count) {
    this.emitters[key].setEmitterAngle({ min: 0, max: 360 });
    this._explode(this.emitters[key], count, toWorld(x), toWorld(y));
  }

  /** 그래픽 품질만큼 줄여 터뜨린다 */
  _explode(emitter, count, x, y) {
    const n = quality.budget.take(count);
    if (n > 0) emitter.explode(n, x, y);
  }

  shockwave(x, y, size = TILE * 3.2, ms = 260, tint = 0xffffff) {
    const ring = this.scene.add.image(toWorld(x), toWorld(y), 'ring').setDepth(6).setTint(tint).setAlpha(0.7).setScale(0.1);
    this.scene.tweens.add({
      targets: ring, scale: size / 128, alpha: 0, duration: ms, ease: 'Cubic.Out', onComplete: () => ring.destroy(),
    });
  }

  /** [지열 분출] 경고: 붉은 표시가 깜빡이다 사라진다 */
  ventWarning(x, y, sec) {
    const mark = this.scene.add.image(toWorld(x), toWorld(y), 'vent').setDepth(1.8).setTint(VENT_VIEW.warn).setAlpha(0.3);
    this.scene.tweens.add({ targets: mark, alpha: 0.95, scale: 1.25, duration: 180, yoyo: true, repeat: Math.max(0, Math.round((sec * 1000) / 360) - 1), onComplete: () => mark.destroy() });
  }

  /** [지열 분출] 솟구치는 불기둥 */
  ventErupt(x, y, radius) {
    this.pop('vent', x, y, 26);
    this.shockwave(x, y, TILE * radius * 2.4, 380, VENT_VIEW.erupt);
  }

  /** [자가 수복] 회복한 블록에서 초록 빛 */
  repairGlow(block) {
    this.emitters.repair.setEmitterAngle({ min: 240, max: 300 });
    this._explode(this.emitters.repair, 4, toWorld(block.x), toWorld(block.y));
  }

  shake(ms, intensity) {
    if (!calm) this.scene.cameras.main.shake(ms, intensity);
  }
}
