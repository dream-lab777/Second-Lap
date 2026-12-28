// 6L 방식 A: 빈손 몸통에 겹쳐 그리는 손 무기 + 강화 광채 + 방어구 보호 링. UnitView(원정)와 AbyssWorldView(심연)가 같이 쓴다
// 6N: 무기는 손잡이를 축으로 돌고, 그 위에 주먹을 덧그려 손에 쥔 것처럼 보인다. 서 있을 때는 몸 뒤에 기대고 때릴 때만 앞으로 나온다
import { GEAR_GLOW, HELD, ELEMENT_COLORS, SWING } from './theme.js';
import { quality } from './quality.js';
import { weaponGrip } from './assetLoader.js';
import { handPoint, heldScale, swingPose } from './heldPose.js';
import { fistTexture, FIST_SIZE } from './fistArt.js';

export class HeldGear {
  /** @param look { weapon: { key, kind, element, glow }, armor: { color, glow } | null } (weaponSpriteMapper), body: 빈손 시트 이름, depth: 몸통 깊이 */
  constructor(scene, look, body, depth) {
    this.scene = scene;
    this.look = look;
    this.depth = depth;
    this.front = false;
    this.grip = weaponGrip(look.weapon.key) ?? HELD[look.weapon.kind].grip;
    const color = ELEMENT_COLORS[look.weapon.element] ?? 0xffffff;
    this.weapon = scene.add.image(0, 0, look.weapon.key).setDepth(depth + SWING.backDepth);
    this.fist = scene.add.image(0, 0, fistTexture(scene, body)).setDepth(depth + SWING.frontDepth + 0.02);
    this.trail = scene.add.graphics().setDepth(depth + SWING.frontDepth - 0.01);
    this.trailColor = look.weapon.element === 'physical' ? 0xffffff : color;
    this.shine = look.weapon.glow ? scene.add.image(0, 0, 'orb').setBlendMode('ADD').setDepth(depth + SWING.frontDepth + 0.01).setTint(color) : null;
    this.gold = look.weapon.glow > 1 ? scene.add.image(0, 0, 'orb').setBlendMode('ADD').setDepth(depth + SWING.backDepth - 0.02).setTint(GEAR_GLOW.gold) : null;
    this.ring = look.armor ? scene.add.image(0, 0, 'aura').setBlendMode('ADD').setDepth(depth - 1.5).setTint(look.armor.color) : null;
  }

  get parts() {
    return [this.weapon, this.fist, this.trail, this.shine, this.gold, this.ring].filter(Boolean);
  }

  setVisible(show) {
    for (const p of this.parts) p.setVisible(show);
  }

  setAlpha(alpha) {
    this.weapon.setAlpha(alpha);
    this.fist.setAlpha(alpha);
  }

  destroy() {
    for (const p of this.parts) p.destroy();
  }

  /** 몸을 그린 값 그대로 받아 손·무기 끝·발밑에 맞춘다. swing은 heldPose.swingPose의 결과 */
  update(pose, { x, y, dir, swing, sx = 1, sy = 1, time = 0, phase = 0 }) {
    const { kind, glow } = this.look.weapon;
    const H = HELD[kind];
    const { rot, acting, front } = swing;
    const hand = handPoint(pose, x, y, dir, acting, sx, sy);
    const size = heldScale(kind, pose.height, this.weapon.width);
    const [gx, gy] = this.grip;
    // 좌우로 뒤집으면 손잡이 자리도 거울처럼 뒤집힌다. 원점이 손잡이라 어떻게 돌려도 주먹에서 떨어지지 않는다
    this.weapon.setPosition(hand.x, hand.y).setFlipX(dir < 0).setOrigin(dir < 0 ? 1 - gx : gx, gy).setRotation(dir * rot).setScale(size);
    if (front !== this.front) {
      this.front = front;
      this.weapon.setDepth(this.depth + (front ? SWING.frontDepth : SWING.backDepth));
    }
    this.fist.setPosition(hand.x, hand.y).setFlipX(dir < 0).setScale((pose.scale * SWING.fistDots) / FIST_SIZE);
    const reach = this.weapon.width * size * H.head;
    this._arc(hand, dir, swing, reach, H.raise, pose.scale);
    if (this.shine) {
      // 그림 속 무기는 45도로 기울어 있다: 손에서 무기 머리까지
      const angle = rot - Math.PI / 4;
      const tx = hand.x + dir * Math.cos(angle) * reach;
      const ty = hand.y + Math.sin(angle) * reach;
      const beat = quality.glow ? Math.sin(time / GEAR_GLOW.beatMs + phase) : 0;
      const px = pose.height / this.shine.width;
      this.shine.setPosition(tx, ty).setScale(px * (glow > 1 ? 0.5 : 0.32) * (1 + beat * 0.2)).setAlpha(glow > 1 ? 0.55 : 0.3 + beat * 0.2);
      this.gold?.setPosition(tx, ty).setScale(px * (0.72 - beat * 0.1)).setAlpha(0.4);
    }
    if (this.ring) {
      const pulse = quality.glow ? Math.sin(time / GEAR_GLOW.ringMs + phase) : 0;
      const wide = (pose.height * GEAR_GLOW.ringWidth) / this.ring.width;
      this.ring.setPosition(x, y + pose.foot - 2).setScale(wide * (1 + pulse * 0.05), wide * GEAR_GLOW.ringSquash * (1 + pulse * 0.05))
        .setAlpha(GEAR_GLOW.ringAlpha + this.look.armor.glow * 0.1 + pulse * 0.06);
    }
  }

  /** 내려치는 동안 무기 끝이 지나간 자리를 얇은 호로 남긴다 */
  _arc(hand, dir, { rot, sweep }, reach, raise, dot) {
    if (!sweep && !this.traced) return;
    this.trail.clear();
    this.traced = sweep > 0 && quality.glow;
    if (!this.traced) return;
    const steps = 6;
    const from = Math.max(raise, rot - 1.5);
    for (let i = 0; i < steps; i++) {
      const a = from + ((rot - from) * i) / steps - Math.PI / 4;
      const b = from + ((rot - from) * (i + 1)) / steps - Math.PI / 4;
      const r = reach * 1.12;
      this.trail.lineStyle(Math.max(1, dot * SWING.trailDots * ((i + 1) / steps)), this.trailColor, SWING.trailAlpha * ((i + 1) / steps))
        .lineBetween(hand.x + dir * Math.cos(a) * r, hand.y + Math.sin(a) * r, hand.x + dir * Math.cos(b) * r, hand.y + Math.sin(b) * r);
    }
  }
}
