import { HIT_FLASH } from './theme.js';

/**
 * 6V 몬스터 피격 하이라이트. 흰색으로 칠하지 않고 같은 그림을 한 장 더 옅게 겹쳐 밝힌다 (도트가 그대로 보인다).
 * 연달아 맞아도 gapMs 안에는 다시 켜지 않아 계속 하얗게 남지 않는다
 */
export class HitFlash {
  constructor(scene) {
    this.scene = scene;
    this.left = 0;
    this.wait = 0;
    this.glow = null;
  }

  hit() {
    if (this.wait > 0) return;
    this.left = HIT_FLASH.ms;
    this.wait = HIT_FLASH.gapMs;
  }

  /** 본 그림을 다 놓은 뒤 부른다. 밝히는 그림을 그 위에 똑같이 맞춘다 */
  update(sprite, deltaMs) {
    this.wait = Math.max(0, this.wait - deltaMs);
    if (this.left <= 0) return;
    this.left -= deltaMs;
    if (this.left <= 0) {
      this.hide();
      return;
    }
    this.glow ??= this.scene.add.image(0, 0, sprite.texture.key).setBlendMode('ADD');
    this.glow.setTexture(sprite.texture.key, sprite.frame.name).setOrigin(sprite.originX, sprite.originY)
      .setPosition(sprite.x, sprite.y).setScale(sprite.scaleX, sprite.scaleY).setRotation(sprite.rotation)
      .setFlipX(sprite.flipX).setDepth(sprite.depth + 0.01).setAlpha(HIT_FLASH.alpha).setVisible(sprite.visible);
  }

  hide() {
    this.left = 0;
    this.glow?.setVisible(false);
  }

  destroy() {
    this.glow?.destroy();
    this.glow = null;
  }
}
