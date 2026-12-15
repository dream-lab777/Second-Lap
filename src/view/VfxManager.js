import { TILE, MAGIC_VFX, VFX_TIERS, VFX_TIER_EXTRAS, VFX_LIMITS, vfxColor, toWorld } from './theme.js';
import { ImpactThrottle } from './ImpactThrottle.js';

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
    this.clockMs = 0;
    this.magicThrottle = new ImpactThrottle(MAGIC_VFX.merge);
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
    // 마법 착탄용. 빛을 더하지 않아 겹쳐도 하얗게 타지 않는다
    this.motes = particles('chip', {
      speed: { min: 50, max: 130 }, lifespan: { min: 140, max: 280 }, scale: { start: 0.7, end: 0.1 }, alpha: { start: 0.7, end: 0 },
    });
    this.debris = particles('chip', {
      speed: { min: 60, max: 210 }, lifespan: { min: 260, max: 560 }, scale: { start: 1.3, end: 0.2 },
      rotate: { start: 0, end: 360 }, gravityY: 320, tint: [0x9b95b3, 0x76708f, 0xcfc6b4],
    });
  }

  /** 소인이 무기를 휘두른 순간 */
  strike(e) {
    const tier = tierOf(e.vfxTier);
    const color = vfxColor(e.weaponId, e.vfxElement);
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

  update(deltaMs) {
    this.clockMs += deltaMs;
    this.shakeWaitMs = Math.max(0, this.shakeWaitMs - deltaMs);
    for (const pool of Object.values(this.pools)) pool.update(deltaMs);
  }

  _play(key, x, y, options) {
    this.pools[key].play(toWorld(x), toWorld(y), options);
  }

  _rings(x, y, size, ms, count, color, alpha = 1) {
    for (let i = 0; i < count; i++) this._play('ring', x, y, { size: size * (1 - i * 0.18), ms, delay: i * 80, color, alpha });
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
