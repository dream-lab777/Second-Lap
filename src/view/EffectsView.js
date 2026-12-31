import { BLOCK_TYPES } from '../data/balance.js';
import { DebrisView } from './DebrisView.js';
import { TILE, BLOCK_COLORS, COLORS, DEBRIS_VIEW, DPS_VIEW, WEAPON_COLORS, MONSTER_COLORS, VENT_VIEW, toWorld } from './theme.js';
import { quality } from './quality.js';
import { shakeOn } from './feel.js';

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 블록·유닛·몬스터 파편, 사건용 충격파, 화면 흔들림. 무기 타격 연출은 VfxManager가 맡는다 */
export class EffectsView {
  /**
   * @param palettesOver 파편 색을 바꿀 종류 { 종류: [색…] } (6D 지형 타일 색에 맞춤)
   * @param theme 원정 테마 id. 보통 블록 파편에 섞이는 빛나는 조각을 고른다 (7B)
   */
  constructor(scene, palettesOver = {}, theme = 'rock') {
    this.scene = scene;
    this.theme = theme;
    this.debris = new DebrisView(scene);
    this.emitters = {};
    const palettes = {
      ...Object.fromEntries(Object.entries(BLOCK_COLORS).map(([type, c]) => [type, [c.base, c.light, c.dark]])),
      ...Object.fromEntries(Object.entries(WEAPON_COLORS).map(([id, c]) => [id, [c, COLORS.body, 0xffffff]])),
      ...Object.fromEntries(Object.entries(MONSTER_COLORS).map(([id, c]) => [id, [c, 0x5a1730, 0xffa08c]])),
      spark: [COLORS.elite, 0xffffff],
      boulder: DEBRIS_VIEW.boulder,
      vent: [VENT_VIEW.erupt, VENT_VIEW.warn, 0xffe08a],
      repair: [0x7fe3b0, 0xd9fff0],
      ...palettesOver,
    };
    this.palettes = palettes;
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

  update(deltaMs) {
    this.debris.update(deltaMs);
  }

  /** 7B 파편 색 { colors, accents }. 묻힌 블록과 드러나지 않은 코어는 정체가 드러나지 않게 중층 색을 쓴다 */
  _look(type) {
    return { colors: this.palettes[type] ?? this.palettes.rock, accents: DEBRIS_VIEW.accents[type] ?? DEBRIS_VIEW.accents[this.theme] };
  }

  /** 맞은 쪽(소인 방향)으로 부스러기와 불꽃이 튄다 */
  chip(block, fromX, fromY) {
    const hidden = BLOCK_TYPES[block.type]?.buried || (block.type === 'core' && !this.scene.state?.cores.find((c) => c.block === block)?.revealed);
    const a = Math.atan2(fromY - block.y, fromX - block.x);
    const edge = TILE * 0.4;
    this.debris.pool.chips(toWorld(block.x) + Math.cos(a) * edge, toWorld(block.y) + Math.sin(a) * edge, a, this._look(hidden ? 'rock' : block.type));
  }

  /** 블록이 부서진다: 번쩍임, 크기가 다른 덩어리, 먼지. 코어와 정예 둥지는 더 크게 터지고 충격 고리가 퍼진다 */
  burst(block) {
    const big = block.type === 'core' || block.type === 'eliteNest';
    this.breakAt(block.type, block.x, block.y, big);
  }

  breakAt(type, x, y, big = false) {
    const { pool } = this.debris;
    const look = this._look(type);
    const px = toWorld(x);
    const py = toWorld(y);
    pool.flash(px, py, TILE * (big ? 1.5 : 1.05));
    pool.puffs(px, py, look.colors[1], undefined, big ? 1.8 : 1);
    pool.shatter(px, py, { counts: big ? DEBRIS_VIEW.core : DEBRIS_VIEW.break, ...look, power: big ? 1.4 : 1 });
    if (!big) return;
    this.shockwave(x, y, TILE * 3, 260, look.accents[0]);
    this.shake(DEBRIS_VIEW.coreShake.ms, DEBRIS_VIEW.coreShake.power);
  }

  /** 거암 승급: 온몸에서 덩어리가 떨어져 나가고 먼지가 고리로 퍼진다 */
  boulderBurst(x, y) {
    const { counts, power, spread, scale, puffs } = DPS_VIEW.gradeBurst;
    const { pool } = this.debris;
    const look = this._look('boulder');
    pool.puffs(toWorld(x), toWorld(y), look.colors[2], puffs, 3.2);
    pool.shatter(toWorld(x), toWorld(y), { counts, ...look, power, spread, scale });
  }

  /** 측정 끝 연쇄 폭발의 한 발: 거암 표면 한 곳이 터진다 */
  boulderPop(x, y) {
    const { pop, popShake } = DPS_VIEW.finale;
    const { pool } = this.debris;
    const look = this._look('boulder');
    pool.flash(toWorld(x), toWorld(y), TILE * 3, look.accents[0], true);
    pool.puffs(toWorld(x), toWorld(y), look.accents[0], undefined, 1.8);
    pool.shatter(toWorld(x), toWorld(y), { ...pop, ...look, accents: DEBRIS_VIEW.accents.volcano });
    this.shockwave(x, y, TILE * 3, 220, look.accents[0]);
    this.shake(popShake.ms, popShake.power);
  }

  /** 측정 끝 마지막 한 발: 거암이 통째로 산산조각 난다 */
  boulderEnd(x, y) {
    const { burst, puffs, shake, waves, waveGapMs, flashCells } = DPS_VIEW.finale;
    const { pool } = this.debris;
    const look = this._look('boulder');
    pool.live = []; // 앞선 조각을 비워 마지막 폭발이 상한에 잘리지 않게 한다
    pool.flash(toWorld(x), toWorld(y), TILE * flashCells, look.accents[1], true);
    pool.puffs(toWorld(x), toWorld(y), look.colors[2], puffs, 5);
    pool.shatter(toWorld(x), toWorld(y), { ...burst, ...look, accents: [...look.accents, ...DEBRIS_VIEW.accents.volcano] });
    waves.forEach((w, i) => this.scene.time.delayedCall(i * waveGapMs, () => this.shockwave(x, y, TILE * w.size, w.ms, w.color)));
    this.shake(shake.ms, shake.power);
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
    if (!calm && shakeOn()) this.scene.cameras.main.shake(ms, intensity);
  }
}
