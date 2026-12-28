// 6L 방식 A: 빈손 몸통에 겹쳐 그리는 손 무기 + 강화 광채 + 방어구 보호 링. UnitView(원정)와 AbyssWorldView(심연)가 같이 쓴다
import { GEAR_GLOW, HANDS, HELD, ELEMENT_COLORS } from './theme.js';
import { quality } from './quality.js';

/** 빈손 시트의 프레임(0 대기, 1 행동)에서 손의 자리. (x, y)는 몸 중심(SheetPose.apply와 같은 값) → 월드 좌표 */
export function handPoint(pose, x, y, dir, acting, sx = 1, sy = 1) {
  const { sheet, scale, foot } = pose;
  const [hx, hy] = HANDS[sheet.name]?.[acting ? 1 : 0] ?? [44, 48];
  const [ax, ay] = sheet.anchor;
  return {
    x: x + dir * (hx - ax * sheet.frameWidth) * scale * sx,
    y: y + foot + (hy - ay * sheet.frameHeight) * scale * sy,
  };
}

/** 손목 회전(라디안, 오른쪽을 볼 때). s: 1 맞는 순간 → 0 동작 끝, ready: 다음 타격 직전 0 → 1 */
export function wristAngle(kind, s, ready = 0) {
  const H = HELD[kind];
  return s > 0 ? H.idle + (H.strike - H.idle) * s : H.idle + (H.raise - H.idle) * ready;
}

export class HeldGear {
  /** @param look { weapon: { key, kind, element, glow }, armor: { color, glow } | null } (weaponSpriteMapper) */
  constructor(scene, look, depth) {
    this.look = look;
    this.weapon = scene.add.image(0, 0, look.weapon.key).setDepth(depth);
    this.shine = look.weapon.glow ? scene.add.image(0, 0, 'orb').setBlendMode('ADD').setDepth(depth + 0.01).setTint(ELEMENT_COLORS[look.weapon.element] ?? 0xffffff) : null;
    this.gold = look.weapon.glow > 1 ? scene.add.image(0, 0, 'orb').setBlendMode('ADD').setDepth(depth - 0.05).setTint(GEAR_GLOW.gold) : null;
    this.ring = look.armor ? scene.add.image(0, 0, 'aura').setBlendMode('ADD').setDepth(depth - 1.6).setTint(look.armor.color) : null;
  }

  get parts() {
    return [this.weapon, this.shine, this.gold, this.ring].filter(Boolean);
  }

  setVisible(show) {
    for (const p of this.parts) p.setVisible(show);
  }

  setAlpha(alpha) {
    this.weapon.setAlpha(alpha);
  }

  destroy() {
    for (const p of this.parts) p.destroy();
  }

  /** 몸을 그린 값 그대로 받아 손·무기 끝·발밑에 맞춘다 */
  update(pose, { x, y, dir, acting, sx = 1, sy = 1, s = 0, ready = 0, time = 0, phase = 0 }) {
    const { kind, glow } = this.look.weapon;
    const H = HELD[kind];
    const hand = handPoint(pose, x, y, dir, acting, sx, sy);
    const size = (pose.height / pose.sheet.bodyHeight) * H.size * (pose.sheet.frameWidth / this.weapon.width);
    const rot = wristAngle(kind, s, ready);
    const [gx, gy] = HELD.grip;
    this.weapon.setPosition(hand.x, hand.y).setFlipX(dir < 0).setOrigin(dir < 0 ? 1 - gx : gx, gy).setRotation(dir * rot).setScale(size);
    if (this.shine) {
      // 그림 속 무기는 45도로 기울어 있다: 손에서 무기 머리까지
      const angle = rot - Math.PI / 4;
      const reach = this.weapon.width * size * H.head;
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
}
