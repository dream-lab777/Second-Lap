import {
  TILE, MAGIC_VFX, VFX_TIERS, VFX_TIER_EXTRAS, VFX_LIMITS, TURRET_VIEW, RARITY_VIEW, vfxColor, toWorld,
  ELEMENT_HEX, ELEMENT_FX, DROP_FX, MYTHIC_VIEW,
} from './theme.js';
import { ImpactThrottle } from './ImpactThrottle.js';
import { quality } from './quality.js';

/**
 * 무기 타격 연출 전담.
 * 모든 연출은 vfxTier(1~4)와 vfxElement를 받는다. 둘 다 core의 statCalculator가 정하므로
 * 장비가 생겨도 여기는 고칠 필요가 없다. 등급별 크기는 theme.js의 VFX_TIERS, 속성 색은 ELEMENT_COLORS.
 *
 * 성능: 이미지는 정해진 수만 만들어 돌려 쓰고, 모두 사용 중이면 그 연출은 생략한다.
 */
export class VfxManager {
  /** @param lumpView bounce(x, y, radius, px)를 가진 지형 그림 (원정 LumpView, 심연 AbyssWorldView) */
  constructor(scene, { lumpView, effects }) {
    this.lumpView = lumpView;
    this.effects = effects;
    this.shakeWaitMs = 0;
    this.clockMs = 0;
    this.magicThrottle = new ImpactThrottle(MAGIC_VFX.merge);
    this.pools = Object.fromEntries(
      Object.entries(VFX_LIMITS.sprites).map(([key, max]) => [key, new SpritePool(scene, `vfx-${key}`, Math.ceil(max * quality.sprites))]),
    );
    const particles = (texture, config) => scene.add
      .particles(0, 0, texture, { emitting: false, maxAliveParticles: Math.ceil(VFX_LIMITS.particles * quality.particles), ...config })
      .setDepth(6.5);
    this.sparks = particles('vfx-streak', {
      speed: { min: 120, max: 300 }, lifespan: { min: 110, max: 260 }, scale: { start: 1.3, end: 0.2 },
      blendMode: 'ADD',
      // 튀는 방향으로 눕힌다. Phaser는 속도를 회전보다 나중에 정하므로 rotate 옵션으로는 할 수 없다
      emitCallback: (particle) => {
        particle.rotation = Math.atan2(particle.velocityY, particle.velocityX);
        particle.angle = (particle.rotation * 180) / Math.PI;
      },
    });
    // 마법 착탄용. 빛을 더하지 않아 겹쳐도 하얗게 타지 않는다
    this.motes = particles('chip', {
      speed: { min: 50, max: 130 }, lifespan: { min: 140, max: 280 }, scale: { start: 0.7, end: 0.1 }, alpha: { start: 0.7, end: 0 },
    });
    // 레이저 포탑의 조준선과 광선. 매 프레임 다시 그린다
    this.lines = scene.add.graphics().setDepth(6.6).setBlendMode('ADD');
    this.aims = []; // { turret, unit, leftMs, ms }
    // 6B 속성 상태(화상 불씨·빙결 서리 고리). 매 프레임 다시 그린다
    this.status = scene.add.graphics().setDepth(6.4);
    this.beams = []; // { x1, y1, x2, y2, leftMs }
    this.debris = particles('chip', {
      speed: { min: 60, max: 210 }, lifespan: { min: 260, max: 560 }, scale: { start: 1.3, end: 0.2 },
      rotate: { start: 0, end: 360 }, gravityY: 320, tint: [0x9b95b3, 0x76708f, 0xcfc6b4],
    });
    // 6K 드롭 착지: 별 파티클과, 매 프레임 다시 그리는 십자 섬광·빛기둥·도는 별
    this.stars = particles('vfx-star', {
      speed: { min: 40, max: 120 }, lifespan: { min: 320, max: 640 }, scale: { start: 0.6, end: 0.1 }, gravityY: 70, blendMode: 'ADD',
    });
    this.dropGfx = scene.add.graphics().setDepth(5.5).setBlendMode('ADD');
    this.waveGfx = scene.add.graphics().setDepth(6.3);
    this.waves = []; // 6Z-1 신화 충격파
    this.dropGlows = []; // { x, y, fx, color, age, ms, k }
  }

  // ── 6K 드롭 등급별 연출 ───────────────────────────────

  /** 드롭이 바닥에 닿은 순간. x·y는 월드 px, holdMs는 바닥에 머무는 시간, k는 그림 크기 배율 */
  dropLanded({ x, y, tier, color, holdMs, k = 1 }) {
    const fx = DROP_FX[tier];
    const cx = x / TILE - 0.5;
    const cy = y / TILE - 0.5;
    if (fx.sparkle) this._burst(this.stars, cx, cy, fx.sparkle, color);
    if (fx.stars) this._burst(this.stars, cx, cy, fx.stars, color);
    if (fx.ring) this._play('ring', cx, cy, { size: fx.ring * k, ms: 420, color, alpha: 0.85 });
    if (fx.beam || fx.cross) this.dropGlows.push({ x, y, fx, color, k, age: 0, ms: holdMs });
  }

  /** 십자 섬광 → 세로 빛기둥, 에픽은 도는 별까지. 겹 수와 별 수는 그래픽 품질을 따른다 */
  _drawDrops(deltaMs) {
    const g = this.dropGfx.clear();
    this.dropGlows = this.dropGlows.filter((d) => (d.age += deltaMs) < d.ms);
    for (const { x, y, fx, color, k, age, ms } of this.dropGlows) {
      const fade = Math.min(1, age / 140) * Math.min(1, (ms - age) / 320);
      const pulse = quality.glow ? 0.86 + Math.sin(age / 110) * 0.14 : 1;
      const steps = 7;
      for (let l = 0; l < quality.beamLayers; l++) {
        const w = Math.max(3, fx.beam.w * k * (1 - l * 0.33));
        const h = fx.beam.h * k * Math.min(1, age / 220) * (1 - l * 0.1);
        for (let s = 0; s < steps; s++) {
          g.fillStyle(l === 2 ? 0xffffff : color, (fx.beam.alpha / quality.beamLayers) * (1 - s / steps) * fade * pulse * (l + 1) * 0.6);
          g.fillRect(x - w / 2, y - (h * (s + 1)) / steps, w, h / steps);
        }
      }
      if (age < fx.cross.ms) {
        const t = age / fx.cross.ms;
        const len = fx.cross.px * k * (0.4 + 0.6 * Math.min(1, t * 4));
        const thick = 5 * k * (1 - t);
        g.fillStyle(color, 0.9 * (1 - t)).fillRect(x - len, y - thick / 2, len * 2, thick).fillRect(x - thick / 2, y - len, thick, len * 2);
        g.fillStyle(0xffffff, 1 - t).fillRect(x - len * 0.6, y - thick / 4, len * 1.2, thick / 2).fillRect(x - thick / 4, y - len * 0.6, thick / 2, len * 1.2);
      }
      const stars = fx.aura ? Math.ceil(fx.aura * quality.sprites) : 0;
      for (let i = 0; i < stars; i++) {
        const a = age / 520 + (i / stars) * Math.PI * 2;
        const sx = x + Math.cos(a) * 24 * k;
        const sy = y + Math.sin(a) * 11 * k;
        const r = (i % 2 ? 2 : 3) * k;
        g.fillStyle(i % 2 ? 0xffffff : color, fade).fillRect(sx - r, sy - r / 3, r * 2, (r * 2) / 3).fillRect(sx - r / 3, sy - r, (r * 2) / 3, r * 2);
      }
    }
  }

  /** 소인이 무기를 휘두른 순간 */
  strike(e) {
    const tier = tierOf(e.vfxTier);
    const color = vfxColor(e.weaponId, e.vfxElement);
    if (e.vfxElement === 'abyss' && e.weaponId !== 'mage') this._abyssGhost(e, tier);
    switch (e.weaponId) {
      case 'hammer': return this._hammer(e, tier, color);
      case 'mage': return; // 발사는 마법탄(ProjectileView)만 보여 준다
      case 'sword': return e.onMonster ? this._slash(e, tier, color) : this._spark(e, tier, color, 2);
      default: return this._spark(e, tier, color, 4);
    }
  }

  /**
   * 충격파 링, 주변 블록 바운스, 암석 파편. 등급이 오르면 겹 링과 화면 흔들림.
   * 3~4등급(장비): 3·4중 충격파(layers), 바닥 균열 장판, 가운데 강한 팝업 섬광
   */
  _hammer(e, tier, color) {
    this._rings(e.x, e.y, TILE * 3.4 * tier.size, 280, tier.layers, color);
    this._burst(this.debris, e.x, e.y, 7 * tier.particles);
    this.lumpView.bounce(e.x, e.y, e.splash, tier.bouncePx);
    const extra = extrasOf('hammer', e.vfxTier);
    if (extra) {
      this._play('crack', e.x, e.y, { size: TILE * extra.crack, from: 0.85, ms: extra.crackMs, color, alpha: 0.85 });
      this._play('star', e.x, e.y, { size: TILE * extra.pop, from: 0.4, ms: 160, color: 0xffffff });
    }
    this._shake(tier);
  }

  /**
   * 마법탄이 떨어진 곳: 옅은 원형 폭발. 2등급 이상이거나 범위 폭발이면 한 번 더 번진다.
   * 방금 가까운 곳에서 터졌으면 폭발은 생략하고 작은 불티만 낸다.
   */
  magicImpact(e) {
    const tier = tierOf(e.vfxTier);
    const color = vfxColor(e.weaponId, e.vfxElement);
    if (!this.magicThrottle.allow(e.x, e.y, this.clockMs)) {
      this._burst(this.motes, e.x, e.y, 1, color);
      return;
    }
    const blasts = e.blast ? Math.max(2, tier.layers) : tier.layers;
    const size = TILE * (e.blast ? 2.2 : 1.2) * Math.sqrt(tier.size);
    for (let i = 0; i < blasts; i++) {
      const grow = 1 + i * 0.3;
      const angle = i * 2.4;
      const off = i === 0 ? 0 : 0.28;
      this._play('puff', e.x + Math.cos(angle) * off, e.y + Math.sin(angle) * off, {
        size: size * grow, ms: 220, delay: i * 90, color, alpha: MAGIC_VFX.puffAlpha,
      });
    }
    this._rings(e.x, e.y, size * 1.3, 240, 1, color, MAGIC_VFX.ringAlpha);
    this._burst(this.motes, e.x, e.y, 3 * tier.particles, color);
    // 3~4등급: 주변으로 번지는 연쇄 폭발. 합치기 판정을 통과한 착탄에만 붙어 눈부심 제한은 그대로다
    const extra = extrasOf('mage', e.vfxTier);
    if (!extra) return;
    for (let i = 0; i < extra.chain; i++) {
      const angle = i * ((Math.PI * 2) / extra.chain) + 0.6;
      this._play('puff', e.x + Math.cos(angle) * extra.spread, e.y + Math.sin(angle) * extra.spread, {
        size: size * 0.6, ms: 200, delay: blasts * 90 + i * extra.gapMs, color, alpha: MAGIC_VFX.puffAlpha,
      });
    }
  }

  /** 맞은 자리의 번쩍임과, 때린 쪽으로 튀는 스파크·돌가루 */
  _spark(e, tier, color, count) {
    const { x, y, back } = contact(e, 0.42);
    this._play('star', x, y, { size: TILE * 0.75 * tier.size, ms: 110, color, angle: back });
    this._burst(this.sparks, x, y, count * tier.particles, color, back, 50);
    if (!e.onMonster) this._burst(this.debris, x, y, 2 * tier.particles, null, back, 60);
    // 3~4등급 곡괭이: 강한 파쇄 섬광과 사방으로 튀는 파편
    const extra = e.weaponId === 'pickaxe' ? extrasOf('pickaxe', e.vfxTier) : null;
    if (extra) {
      this._play('star', x, y, { size: TILE * extra.flash, ms: 150, color: 0xffffff, angle: back + Math.PI / 4 });
      this._burst(this.debris, x, y, extra.debris);
    }
  }

  /** 반달 모양 베기. 등급이 오르면 반대 방향으로 한 번 더 */
  _slash(e, tier, color) {
    const angle = Math.atan2(e.y - e.fromY, e.x - e.fromX);
    for (let i = 0; i < tier.layers; i++) {
      const dir = i % 2 ? -1 : 1;
      this._play('slash', e.x, e.y, {
        size: TILE * 1.9 * tier.size, from: 0.75, ms: 170, delay: i * 60, color, angle: angle - dir * 0.6, spin: dir * 1.2,
      });
    }
    this._burst(this.sparks, e.x, e.y, 3 * tier.particles, color, angle, 50);
    // 3~4등급: 앞쪽으로 크게 뻗는 넓은 검기 호
    const extra = extrasOf('sword', e.vfxTier);
    if (extra) {
      this._play('slash', e.x, e.y, {
        size: TILE * 1.9 * tier.size * extra.arc, from: 0.6, ms: 220, delay: 40, color, alpha: extra.alpha, angle, spin: 0.5,
      });
    }
  }

  /** 연쇄 파쇄: 맞은 블록에서 옆 블록으로 번지는 번개 */
  chain(e) {
    const tier = tierOf(e.vfxTier);
    const color = vfxColor('chain', e.vfxElement);
    const angle = Math.atan2(e.y - e.fromY, e.x - e.fromX);
    this._play('bolt', (e.fromX + e.x) / 2, (e.fromY + e.y) / 2, {
      size: TILE * 1.6, from: 1, ms: 220, color, angle,
    });
    this._play('star', e.x, e.y, { size: TILE * tier.size, ms: 160, color });
    this._burst(this.sparks, e.x, e.y, 4 * tier.particles, color);
  }

  // ── 희귀도 특수 능력 (MVP 4.5A) ─────────────────────────

  /** [회전 베기] 소인 둘레를 한 바퀴 도는 검기 */
  cleave(e) {
    const tier = tierOf(e.vfxTier);
    const color = vfxColor('sword', e.vfxElement);
    for (let i = 0; i < 3; i++) {
      this._play('slash', e.x, e.y, { size: TILE * e.reach * 2.2, from: 0.7, ms: 220, delay: i * 40, color, angle: (i * Math.PI * 2) / 3, spin: 2 });
    }
    this._rings(e.x, e.y, TILE * e.reach * 2.4, 220, 1, color, 0.5 * tier.size);
  }

  /** [균열 파쇄] 부순 자리에서 옆 블록으로 번지는 균열 */
  shatter(e) {
    const color = vfxColor('pickaxe', e.vfxElement);
    for (const t of e.targets) {
      const angle = Math.atan2(t.y - e.y, t.x - e.x);
      this._play('bolt', (e.x + t.x) / 2, (e.y + t.y) / 2, { size: TILE * 1.3, from: 1, ms: 200, color, angle });
    }
    this._play('crack', e.x, e.y, { size: TILE * 2, from: 0.8, ms: 380, color, alpha: 0.7 });
  }

  /** [지휘관 오라] 검기 반격: 소인에서 공격한 적까지 날아가는 베기 */
  counterWave(e) {
    const color = vfxColor('sword', e.vfxElement);
    const angle = Math.atan2(e.y - e.fromY, e.x - e.fromX);
    this._play('bolt', (e.fromX + e.x) / 2, (e.fromY + e.y) / 2, { size: TILE * Math.max(1, Math.hypot(e.x - e.fromX, e.y - e.fromY)), from: 1, ms: 200, color, angle });
    this._play('slash', e.x, e.y, { size: TILE * 2.4, from: 0.6, ms: 200, color: 0xffd75e, angle, spin: 1 });
  }

  /** [충격파 강화] 기절한 몬스터 머리 위 별 */
  stunned(monster) {
    this._play('star', monster.x, monster.y - 0.6, { size: TILE * 0.9, ms: 420, color: 0xfff3a0, spin: 3 });
  }

  /** 3합체: 가운데서 빛 기둥과 등급 색 고리 */
  merge(e) {
    const color = RARITY_VIEW[e.rarity - 1].color;
    this._rings(e.x, e.y, TILE * (2.5 + e.rarity * 0.6), 420, 2, color);
    this._play('star', e.x, e.y, { size: TILE * (1.6 + e.rarity * 0.3), from: 0.2, ms: 380, delay: 260, color: 0xffffff });
    this._burst(this.sparks, e.x, e.y, 10 + e.rarity * 4, color);
  }

  // ── 6B 상성 없는 5속성 ────────────────────────────────

  /** 심연: 휘두른 자리에 늦게 따라오는 보라 잔상 */
  _abyssGhost(e, tier) {
    const angle = Math.atan2(e.y - e.fromY, e.x - e.fromX);
    this._play('slash', e.x, e.y, {
      size: TILE * 1.6 * tier.size, from: 0.8, ms: ELEMENT_FX.afterimageMs, delay: 50, color: ELEMENT_HEX.abyss, alpha: ELEMENT_FX.afterimageAlpha, angle,
    });
  }

  /** 화염 4번째 적중 소폭발 */
  elementBurst(e) {
    const color = ELEMENT_HEX.fire;
    this._rings(e.x, e.y, TILE * e.radius * 2.2, ELEMENT_FX.burstMs, 2, color, 0.8);
    this._play('star', e.x, e.y, { size: TILE * 1.2, ms: ELEMENT_FX.burstMs * 0.7, color: 0xfff0c0 });
    this._burst(this.sparks, e.x, e.y, 8, color);
  }

  /**
   * 6Z-1 신화 고유 효과: 붉은 도트가 단계마다 끊기며 퍼지는 충격파. 지진파는 부채꼴, 십자 폭발은 네 방향
   * @param e mythicEffect 이벤트 { effect, x, y, radius, angle?, arcDeg? }
   */
  mythicEffect(e) {
    const V = MYTHIC_VIEW;
    if (this.waves.length >= V.wave.max * quality.sprites) return;
    this.waves.push({ ...e, age: 0 });
    this._play('star', e.x, e.y, { size: TILE * 1.4, ms: V.wave.ms, color: V.color });
    if (e.effect === 'bloodMeteor') this._play('slash', e.x, e.y - 0.8, { size: TILE * 2, ms: V.wave.ms * 0.6, color: V.color, angle: Math.PI / 2 });
    this._burst(this.sparks, e.x, e.y, 6, V.color, e.effect === 'quakeFan' ? e.angle : null, e.effect === 'quakeFan' ? e.arcDeg / 2 : 180);
  }

  _drawWaves(deltaMs) {
    const g = this.waveGfx.clear();
    const { wave: V, color, dark, gold } = MYTHIC_VIEW;
    this.waves = this.waves.filter((w) => (w.age += deltaMs) < V.ms);
    for (const w of this.waves) {
      const t = Math.floor((w.age / V.ms) * V.steps + 1) / V.steps; // 도트 느낌: 단계로 끊는다
      const reach = Math.max(1, w.radius) * TILE * t;
      const fan = w.effect === 'quakeFan';
      const span = fan ? (w.arcDeg * Math.PI) / 180 : Math.PI * 2;
      const from = fan ? w.angle - span / 2 : 0;
      const cross = w.effect === 'crossBlast';
      const n = cross ? 4 : V.dots;
      const size = V.px * (1.5 - t * 0.7);
      for (let i = 0; i < n; i++) {
        const a = from + (span * i) / (fan ? n - 1 : n);
        for (const [k, tint] of [[1, color], [0.8, dark], ...(cross ? [[0.55, color]] : []), ...(i % 4 ? [] : [[0.62, gold]])]) {
          g.fillStyle(tint, 1 - t * 0.6);
          const x = Math.round((toWorld(w.x) + Math.cos(a) * reach * k) / 2) * 2;
          const y = Math.round((toWorld(w.y) + Math.sin(a) * reach * k) / 2) * 2;
          g.fillRect(x - size / 2, y - size / 2, size, size);
        }
      }
    }
  }

  /** 번개 전격: 맞은 적에서 옆 적으로 짧게 튀는 선 */
  elementArc(e) {
    const angle = Math.atan2(e.y - e.fromY, e.x - e.fromX);
    const dist = Math.hypot(e.x - e.fromX, e.y - e.fromY);
    this._play('bolt', (e.fromX + e.x) / 2, (e.fromY + e.y) / 2, {
      size: TILE * Math.max(0.8, dist), from: 1, ms: ELEMENT_FX.arcMs, color: ELEMENT_HEX.lightning, angle,
    });
    this._play('star', e.x, e.y, { size: TILE * 0.8, ms: ELEMENT_FX.arcMs, color: ELEMENT_HEX.lightning2 });
  }

  /** 빙결 보호막 */
  elementShield(e) {
    this._rings(e.x, e.y, TILE * 1.7, ELEMENT_FX.shieldMs, 2, ELEMENT_HEX.ice, 0.75);
  }

  /**
   * 화상 불씨와 빙결 서리 고리. list: [{ x, y, burning, chilled, size }] (칸 좌표, size는 몸 반지름 칸)
   * 불씨는 시간으로만 움직여 입자를 만들지 않는다
   */
  drawStatus(list) {
    const g = this.status.clear();
    const F = ELEMENT_FX;
    for (const m of list) {
      const x = toWorld(m.x);
      const y = toWorld(m.y);
      const r = TILE * Math.max(0.35, m.size ?? 0.4);
      if (m.chilled) {
        g.lineStyle(1, ELEMENT_HEX.ice, F.frostAlpha).strokeEllipse(x, y + r * 0.8, r * 2.2, r * 0.8);
        g.fillStyle(ELEMENT_HEX.ice, F.frostAlpha).fillRect(Math.round(x - r), Math.round(y + r * 0.8), 2, 2).fillRect(Math.round(x + r - 2), Math.round(y + r * 0.8), 2, 2);
      }
      if (m.burning) {
        for (let i = 0; i < 3; i++) {
          const t = ((this.clockMs + i * F.emberEveryMs * 1.7 + m.x * 97) % (F.emberEveryMs * 3)) / (F.emberEveryMs * 3);
          const ex = x + (i - 1) * r * 0.6 + Math.sin(t * 6 + i) * 2;
          const ey = y - r * 0.2 - t * F.emberRisePx;
          g.fillStyle(i === 1 ? 0xffd27a : ELEMENT_HEX.fire, F.emberAlpha * (1 - t)).fillRect(Math.round(ex), Math.round(ey), 2, 2);
        }
      }
    }
  }

  // ── 레이저 포탑 ────────────────────────────────────────

  /** 조준 시작: 포탑에서 목표 소인까지 붉은 조준선 (경고) */
  turretAim(e) {
    this.aims = this.aims.filter((a) => a.turret !== e.turret);
    this.aims.push({ turret: e.turret, unit: e.unit, leftMs: e.sec * 1000, ms: e.sec * 1000 });
  }

  turretCancel(turret) {
    this.aims = this.aims.filter((a) => a.turret !== turret);
  }

  /** 광선 발사: 굵은 빛줄기와 맞은 자리 불꽃 */
  turretBeam(e) {
    this.turretCancel(e.turret);
    this.beams.push({ x1: e.turret.x, y1: e.turret.y, x2: e.x, y2: e.y, leftMs: TURRET_VIEW.beamMs });
    this._play('star', e.x, e.y, { size: TILE * 1.2, ms: 160, color: TURRET_VIEW.beam });
    this._burst(this.sparks, e.x, e.y, 6, TURRET_VIEW.beam);
  }

  /** 포탑 파괴: 금속 파편과 주변 연쇄 충격 */
  turretDestroyed(e) {
    this._rings(e.x, e.y, TILE * (e.radius * 2 + 1.5), 320, 2, TURRET_VIEW.beam);
    this._burst(this.debris, e.x, e.y, 16);
    this._burst(this.sparks, e.x, e.y, 12, TURRET_VIEW.beam);
  }

  _drawLines(deltaMs) {
    const g = this.lines.clear();
    for (const a of this.aims) {
      a.leftMs -= deltaMs;
      if (!a.unit.alive || !a.turret.alive) a.leftMs = 0;
      if (a.leftMs <= 0) continue;
      const t = 1 - a.leftMs / a.ms;
      const blink = 0.35 + 0.45 * Math.abs(Math.sin(t * Math.PI * (2 + t * 6)));
      g.lineStyle(TURRET_VIEW.aimWidth, TURRET_VIEW.aim, blink);
      g.lineBetween(toWorld(a.turret.x), toWorld(a.turret.y), toWorld(a.unit.x), toWorld(a.unit.y));
      g.strokeCircle(toWorld(a.unit.x), toWorld(a.unit.y), TILE * (0.6 - t * 0.25));
    }
    this.aims = this.aims.filter((a) => a.leftMs > 0);
    for (const b of this.beams) {
      b.leftMs -= deltaMs;
      const k = Math.max(0, b.leftMs / TURRET_VIEW.beamMs);
      g.lineStyle(TURRET_VIEW.beamWidth * k, TURRET_VIEW.beam, k);
      g.lineBetween(toWorld(b.x1), toWorld(b.y1), toWorld(b.x2), toWorld(b.y2));
      g.lineStyle(TURRET_VIEW.beamWidth * 0.35 * k, TURRET_VIEW.core, k);
      g.lineBetween(toWorld(b.x1), toWorld(b.y1), toWorld(b.x2), toWorld(b.y2));
    }
    this.beams = this.beams.filter((b) => b.leftMs > 0);
  }

  update(deltaMs) {
    this.clockMs += deltaMs;
    this.shakeWaitMs = Math.max(0, this.shakeWaitMs - deltaMs);
    for (const pool of Object.values(this.pools)) pool.update(deltaMs);
    this._drawLines(deltaMs);
    this._drawDrops(deltaMs);
    this._drawWaves(deltaMs);
  }

  _play(key, x, y, options) {
    this.pools[key].play(toWorld(x), toWorld(y), options);
  }

  _rings(x, y, size, ms, count, color, alpha = 1) {
    for (let i = 0; i < count; i++) this._play('ring', x, y, { size: size * (1 - i * 0.18), ms, delay: i * 80, color, alpha });
  }

  /** angle(라디안)을 주면 그쪽으로 spread도만큼 퍼지고, 없으면 사방으로 튄다 */
  _burst(emitter, x, y, count, color = null, angle = null, spread = 180) {
    const n = quality.budget.take(count);
    if (n <= 0) return;
    const deg = angle === null ? 0 : (angle * 180) / Math.PI;
    emitter.setEmitterAngle({ min: deg - spread, max: deg + spread });
    if (color !== null) emitter.setParticleTint(color);
    emitter.explode(n, toWorld(x), toWorld(y));
  }

  /** 망치가 많아도 화면이 계속 떨리지 않게 간격을 둔다 */
  _shake(tier) {
    if (tier.shake === 0 || this.shakeWaitMs > 0) return;
    this.shakeWaitMs = VFX_LIMITS.shakeGapMs;
    this.effects.shake(90, tier.shake);
  }
}

/** 같은 그림을 돌려 쓰는 이미지 묶음. 커지면서 사라지는 연출을 프레임마다 직접 갱신한다 */
class SpritePool {
  constructor(scene, texture, max) {
    this.free = Array.from({ length: max }, () => ({
      image: scene.add.image(0, 0, texture).setDepth(6).setBlendMode(texture === 'vfx-puff' ? 'NORMAL' : 'ADD').setVisible(false),
    }));
    this.busy = [];
  }

  play(x, y, { size, ms, color, alpha = 1, from = 0.25, delay = 0, angle = 0, spin = 0 }) {
    const item = this.free.pop();
    if (!item) return;
    item.image.setPosition(x, y).setTint(color);
    Object.assign(item, { age: -delay, ms, alpha, from, angle, spin, scale: size / item.image.width });
    this.busy.push(item);
  }

  update(deltaMs) {
    for (let i = this.busy.length - 1; i >= 0; i--) {
      const item = this.busy[i];
      item.age += deltaMs;
      if (item.age < 0) continue;
      const t = item.age / item.ms;
      if (t >= 1) {
        item.image.setVisible(false);
        this.busy[i] = this.busy[this.busy.length - 1];
        this.busy.pop();
        this.free.push(item);
        continue;
      }
      const eased = 1 - (1 - t) ** 3;
      item.image.setVisible(true).setAlpha(item.alpha * (1 - t * t))
        .setScale(item.scale * (item.from + (1 - item.from) * eased))
        .setRotation(item.angle + item.spin * eased);
    }
  }
}

const tierOf = (n = 1) => VFX_TIERS[Math.min(VFX_TIERS.length, Math.max(1, n)) - 1];

/** 3~4등급 추가 연출 설정. 2등급 이하면 null */
const extrasOf = (weaponId, n = 1) => (n >= 3 ? VFX_TIER_EXTRAS[weaponId][Math.min(n, 4) - 3] : null);

/** 때린 쪽으로 gap칸 나온 접점과, 맞은 곳에서 때린 쪽을 보는 각도 */
function contact({ x, y, fromX, fromY }, gap) {
  const back = Math.atan2(fromY - y, fromX - x);
  return { x: x + Math.cos(back) * gap, y: y + Math.sin(back) * gap, back };
}
