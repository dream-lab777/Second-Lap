import { TILE, VFX_TIERS, VFX_LIMITS, vfxColor, toWorld } from './theme.js';

/**
 * 무기 타격 연출 전담.
 * 모든 연출은 vfxTier(1~4)와 vfxElement를 받는다. 둘 다 core의 statCalculator가 정하므로
 * 장비가 생겨도 여기는 고칠 필요가 없다. 등급별 크기는 theme.js의 VFX_TIERS, 속성 색은 ELEMENT_COLORS.
 *
 * 성능: 이미지는 정해진 수만 만들어 돌려 쓰고, 모두 사용 중이면 그 연출은 생략한다.
 */
export class VfxManager {
  constructor(scene, { lumpView, effects }) {
    this.lumpView = lumpView;
    this.effects = effects;
    this.shakeWaitMs = 0;
    this.pools = Object.fromEntries(
      Object.entries(VFX_LIMITS.sprites).map(([key, max]) => [key, new SpritePool(scene, `vfx-${key}`, max)]),
    );
    const particles = (texture, config) => scene.add
      .particles(0, 0, texture, { emitting: false, maxAliveParticles: VFX_LIMITS.particles, ...config })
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
    this.debris = particles('chip', {
      speed: { min: 60, max: 210 }, lifespan: { min: 260, max: 560 }, scale: { start: 1.3, end: 0.2 },
      rotate: { start: 0, end: 360 }, gravityY: 320, tint: [0x9b95b3, 0x76708f, 0xcfc6b4],
    });
  }

  /** 소인이 무기를 휘두른 순간 (마법사는 발사) */
  strike(e) {
    const tier = tierOf(e.vfxTier);
    const color = vfxColor(e.weaponId, e.vfxElement);
    switch (e.weaponId) {
      case 'hammer': return this._hammer(e, tier, color);
      case 'mage': return this._castMagic(e, tier, color);
      case 'sword': return e.onMonster ? this._slash(e, tier, color) : this._spark(e, tier, color, 2);
      default: return this._spark(e, tier, color, 4);
    }
  }

  /** 충격파 링, 주변 블록 바운스, 암석 파편. 등급이 오르면 겹 링과 화면 흔들림 */
  _hammer(e, tier, color) {
    this._rings(e.x, e.y, TILE * 3.4 * tier.size, 280, tier.layers, color);
    this._burst(this.debris, e.x, e.y, 7 * tier.particles);
    this.lumpView.bounce(e.x, e.y, e.splash, tier.bouncePx);
    this._shake(tier);
  }

  _castMagic(e, tier, color) {
    const { x, y } = contact(e, 0.3, 'shooter');
    this._play('blast', x, y, { size: TILE * 0.9 * tier.size, ms: 120, color });
  }

  /** 마법탄이 떨어진 곳: 원형 폭발과 사방 스파크. 2등급 이상이거나 범위 폭발이면 연쇄 폭발 */
  magicImpact(e) {
    const tier = tierOf(e.vfxTier);
    const color = vfxColor(e.weaponId, e.vfxElement);
    const blasts = e.blast ? Math.max(2, tier.layers) : tier.layers;
    const size = TILE * (e.blast ? 2.6 : 1.5) * tier.size;
    for (let i = 0; i < blasts; i++) {
      const grow = 1 + i * 0.4;
      const angle = i * 2.4;
      const off = i === 0 ? 0 : 0.28;
      this._play('blast', e.x + Math.cos(angle) * off, e.y + Math.sin(angle) * off, {
        size: size * grow, ms: 240, delay: i * 90, color,
      });
    }
    this._rings(e.x, e.y, size * 1.35, 260, blasts, color);
    this._burst(this.sparks, e.x, e.y, 6 * tier.particles, color);
  }

  /** 맞은 자리의 번쩍임과, 때린 쪽으로 튀는 스파크·돌가루 */
  _spark(e, tier, color, count) {
    const { x, y, back } = contact(e, 0.42);
    this._play('star', x, y, { size: TILE * 0.75 * tier.size, ms: 110, color, angle: back });
    this._burst(this.sparks, x, y, count * tier.particles, color, back, 50);
    if (!e.onMonster) this._burst(this.debris, x, y, 2 * tier.particles, null, back, 60);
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

  update(deltaMs) {
    this.shakeWaitMs = Math.max(0, this.shakeWaitMs - deltaMs);
    for (const pool of Object.values(this.pools)) pool.update(deltaMs);
  }

  _play(key, x, y, options) {
    this.pools[key].play(toWorld(x), toWorld(y), options);
  }

  _rings(x, y, size, ms, count, color) {
    for (let i = 0; i < count; i++) this._play('ring', x, y, { size: size * (1 - i * 0.18), ms, delay: i * 80, color });
  }

  /** angle(라디안)을 주면 그쪽으로 spread도만큼 퍼지고, 없으면 사방으로 튄다 */
  _burst(emitter, x, y, count, color = null, angle = null, spread = 180) {
    const deg = angle === null ? 0 : (angle * 180) / Math.PI;
    emitter.setEmitterAngle({ min: deg - spread, max: deg + spread });
    if (color !== null) emitter.setParticleTint(color);
    emitter.explode(Math.round(count), toWorld(x), toWorld(y));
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
      image: scene.add.image(0, 0, texture).setDepth(6).setBlendMode('ADD').setVisible(false),
    }));
    this.busy = [];
  }

  play(x, y, { size, ms, color, from = 0.25, delay = 0, angle = 0, spin = 0 }) {
    const item = this.free.pop();
    if (!item) return;
    item.image.setPosition(x, y).setTint(color);
    Object.assign(item, { age: -delay, ms, from, angle, spin, scale: size / item.image.width });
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
      item.image.setVisible(true).setAlpha(1 - t * t)
        .setScale(item.scale * (item.from + (1 - item.from) * eased))
        .setRotation(item.angle + item.spin * eased);
    }
  }
}

const tierOf = (n = 1) => VFX_TIERS[Math.min(VFX_TIERS.length, Math.max(1, n)) - 1];

/** 때린 쪽으로 gap칸 나온 접점(또는 쏜 사람 앞)과, 맞은 곳에서 때린 쪽을 보는 각도 */
function contact({ x, y, fromX, fromY }, gap, at = 'target') {
  const back = Math.atan2(fromY - y, fromX - x);
  const [ox, oy, sign] = at === 'shooter' ? [fromX, fromY, -1] : [x, y, 1];
  return { x: ox + Math.cos(back) * gap * sign, y: oy + Math.sin(back) * gap * sign, back };
}
