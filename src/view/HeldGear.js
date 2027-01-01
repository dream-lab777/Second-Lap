// 빈손 몸통 + 장착 무기 + 손 + 강화 광채. UnitView(원정)와 AbyssWorldView(심연)가 같이 쓴다
// 6Q: 셋을 부모 Container 하나에 담아 좌우 반전·기울기·눌림·돌진을 함께 받게 했다. 무기가 몸에서 따로 놀지 않는다
import { GEAR_GLOW, HELD, MYTHIC_VIEW, ELEMENT_COLORS } from './theme.js';
import { quality } from './quality.js';
import { weaponGrip } from './assetLoader.js';
import { weaponPicture } from './weaponSpriteMapper.js';
import { arcCells, armOf, armPose, heldDots } from './heldPose.js';
import { fistTurn, gripTextures } from './handArt.js';

export class HeldGear {
  /**
   * @param look { weapon: { key, kind, element, glow }, armor: { color, glow } | null } (weaponSpriteMapper)
   * @param pose 빈손 시트의 SheetPose, body: 몸통 Image (이 안으로 옮긴다), depth: 몸통 깊이
   */
  constructor(scene, look, pose, body, depth) {
    this.scene = scene;
    this.look = look;
    this.pose = pose;
    this.body = body;
    this.step = null;
    const { sheet, scale } = pose;
    const { kind, element, glow } = look.weapon;
    const key = weaponPicture(look.weapon, (name) => scene.textures.exists(name));
    const color = ELEMENT_COLORS[element] ?? 0xffffff;
    const orb = (tint) => scene.make.image({ key: 'orb', add: false }).setBlendMode('ADD').setTint(tint);

    this.weapon = scene.make.image({ key, add: false });
    this.weapon.setOrigin(...(weaponGrip(key) ?? HELD[kind].grip)).setScale((heldDots(kind, sheet) * scale) / this.weapon.width);
    this.reach = heldDots(kind, sheet) * scale * HELD[kind].head;
    this.grip = gripTextures(scene, sheet);
    const part = (name) => scene.make.image({ key: name, add: false }).setScale(scale);
    this.upper = part(this.grip.uppers[0]);
    this.fore = part(this.grip.fores[0]);
    this.hand = part(this.grip.fist);
    this.gold = glow > 1 ? orb(GEAR_GLOW.gold) : null;
    this.shine = glow ? orb(color) : null;
    // 6Z-1 신화: 강화 광채(금색)와 따로, 컷이 바뀔 때마다 앞 컷의 무기가 붉은 잔상으로 남는다
    this.red = look.weapon.mythic ? orb(MYTHIC_VIEW.color) : null;
    this.ghosts = look.weapon.mythic ? [0, 1].map(() => ({ image: scene.make.image({ key, add: false }).setOrigin(this.weapon.originX, this.weapon.originY).setScale(this.weapon.scale).setTintFill(MYTHIC_VIEW.color).setAlpha(0), at: -Infinity })) : [];
    this.trail = this._arc(look.weapon.mythic ? MYTHIC_VIEW.color : element === 'physical' ? 0xffffff : color, scale);
    this.bareKey = body.texture.key;
    body.setTexture(this.grip.body, 0).setOrigin(...sheet.anchor).setFlipX(false).setPosition(0, 0).setScale(scale);
    this.root = scene.add.container(0, 0, [...this.ghosts.map((g) => g.image), this.red, this.gold, this.weapon, body, this.upper, this.fore, this.shine, this.trail, this.hand].filter(Boolean)).setDepth(depth);
    this.ring = look.armor ? scene.add.image(0, 0, 'aura').setBlendMode('ADD').setDepth(depth - 1.5).setTint(look.armor.color) : null;
  }

  setVisible(show) {
    this.root.setVisible(show);
    this.ring?.setVisible(show);
  }

  setAlpha(alpha) {
    this.root.setAlpha(alpha);
  }

  /** @param keepBody 몸통은 남겨 장면에 돌려준다 (심연에서 무기만 바꿀 때) */
  destroy(keepBody = false) {
    if (keepBody) {
      this.root.remove(this.body);
      this.body.setTexture(this.bareKey, 0);
      this.scene.add.existing(this.body);
    }
    this.root.destroy();
    this.ring?.destroy();
  }

  /** (x, y)는 몸 중심, swing은 heldPose.swingPose의 결과. sx·sy는 컷의 눌림에 더 곱하는 값 */
  update({ x, y, dir, swing, sx = 1, sy = 1, time = 0, phase = 0 }) {
    const { pose, root } = this;
    if (swing.step !== this.step) {
      this._ghost(time);
      this._snap(swing);
    }
    for (const g of this.ghosts) g.image.setAlpha(MYTHIC_VIEW.ghost.alpha * Math.max(0, 1 - (time - g.at) / MYTHIC_VIEW.ghost.ms));
    if (this.red) {
      const beat = quality.glow ? Math.sin(time / MYTHIC_VIEW.glow.beatMs + phase) : 0;
      this.red.setScale((pose.height / this.red.width) * MYTHIC_VIEW.glow.size * (1 + beat * 0.25)).setAlpha(MYTHIC_VIEW.glow.alpha + beat * 0.2);
    }
    this.trail.setVisible(swing.arc && quality.glow);
    root.setPosition(x, y + pose.foot - swing.lift * pose.scale).setRotation(dir * swing.tilt).setScale(dir * swing.sx * sx, swing.sy * sy);
    if (this.shine) {
      const strong = this.look.weapon.glow > 1;
      const beat = quality.glow ? Math.sin(time / GEAR_GLOW.beatMs + phase) : 0;
      const px = pose.height / this.shine.width;
      this.shine.setScale(px * (strong ? 0.5 : 0.32) * (1 + beat * 0.2)).setAlpha(strong ? 0.55 : 0.3 + beat * 0.2);
      this.gold?.setScale(px * (0.72 - beat * 0.1)).setAlpha(0.4);
    }
    if (this.ring) {
      const pulse = quality.glow ? Math.sin(time / GEAR_GLOW.ringMs + phase) : 0;
      const wide = (pose.height * GEAR_GLOW.ringWidth) / this.ring.width;
      this.ring.setPosition(x, y + pose.foot - 2).setScale(wide * (1 + pulse * 0.05), wide * GEAR_GLOW.ringSquash * (1 + pulse * 0.05))
        .setAlpha(GEAR_GLOW.ringAlpha + this.look.armor.glow * 0.1 + pulse * 0.06);
    }
  }

  /** 지금 모습(몸·팔·무기·손)을 그대로 본뜬 잔상 Container. 점멸 잔상과 3합체가 쓴다. 지우는 것은 부르는 쪽 몫 */
  snapshot(tint, { fill = false } = {}) {
    const parts = [this.weapon, this.body, this.upper, this.fore, this.hand];
    const copies = this.root.list.filter((o) => parts.includes(o)).map((o) => {
      const c = this.scene.make.image({ key: o.texture.key, frame: o.frame.name, add: false })
        .setOrigin(o.originX, o.originY).setPosition(o.x, o.y).setRotation(o.rotation).setScale(o.scaleX, o.scaleY);
      return fill ? c.setTintFill(tint) : c.setTint(tint);
    });
    const { x, y, rotation, scaleX, scaleY, depth } = this.root;
    return this.scene.add.container(x, y, copies).setRotation(rotation).setScale(scaleX, scaleY).setDepth(depth);
  }

  /** 지금 무기 자리에 붉은 잔상 하나를 남긴다 (오래된 것부터 다시 쓴다) */
  _ghost(time) {
    if (!this.ghosts.length || this.step === null) return;
    const g = this.ghosts.reduce((a, b) => (a.at <= b.at ? a : b));
    g.at = time;
    g.image.setPosition(this.weapon.x, this.weapon.y).setRotation(this.weapon.rotation);
  }

  /** 컷이 바뀔 때만: 몸통 프레임, 어깨·팔꿈치·손목 각도, 무기 앞뒤 순서 */
  _snap({ step, frame, rot, front, arm }) {
    this.step = step;
    const { sheet, scale } = this.pose;
    const pose = armPose(sheet, frame, arm);
    const joint = armOf(sheet.name, frame);
    // 관절을 축으로 돌린다: 조각 그림의 관절 자리를 기준점으로 삼는다
    const hang = (image, key, at, pivot, angle) => image.setTexture(key).setOrigin((pivot[0] + 0.5) / sheet.frameWidth, (pivot[1] + 0.5) / sheet.frameHeight)
      .setPosition((at[0] + 0.5) * scale, (at[1] + 0.5) * scale).setRotation(angle);
    hang(this.upper, this.grip.uppers[frame], pose.shoulder, joint.shoulder, pose.up);
    hang(this.fore, this.grip.fores[frame], pose.elbow, joint.elbow, pose.fore);
    const [hx, hy] = pose.hand.map((v) => v * scale);
    this.body.setFrame(frame);
    for (const p of [this.weapon, this.trail]) p.setPosition(hx, hy);
    this.weapon.setRotation(rot);
    // 주먹은 늘 맨 앞: 손잡이가 손가락 뒤로 지나간다
    this.hand.setPosition(hx, hy).setRotation(fistTurn(rot));
    if (front) this.root.moveAbove(this.weapon, this.body);
    else this.root.moveBelow(this.weapon, this.body);
    // 그림 속 무기는 45도로 기울어 있다: 손에서 무기 머리까지
    const a = rot - Math.PI / 4;
    for (const p of [this.shine, this.gold, this.red]) p?.setPosition(hx + Math.cos(a) * this.reach, hy + Math.sin(a) * this.reach);
  }

  /** 베기 잔상은 타격 컷에서 늘 같은 모양이라 한 번만 그려 두고 켰다 끈다 */
  _arc(color, dot) {
    const g = this.scene.make.graphics({ add: false }).setVisible(false);
    for (const [x, y, alpha] of arcCells(this.look.weapon.kind, this.pose.sheet)) g.fillStyle(color, alpha).fillRect((x - 0.5) * dot, (y - 0.5) * dot, dot, dot);
    return g;
  }
}
