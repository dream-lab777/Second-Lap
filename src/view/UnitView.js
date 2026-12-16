import Phaser from 'phaser';
import { TILE, COLORS, RARITY_VIEW, toWorld } from './theme.js';

const SWING_MS = { pickaxe: 190, sword: 200, mage: 260, hammer: 330 };
const LUNGE_PX = { pickaxe: 7, sword: 9, mage: -4, hammer: 10 }; // 음수는 발사 반동
const SCALE = { pickaxe: 1.2, sword: 1.35, mage: 1.25, hammer: 1.5 };
const FLASH_MS = 90;

/** 소인들을 그린다: 뒤뚱거리는 걸음, 블록으로 달려들었다 튕겨 나오는 타격 모션 */
export class UnitView {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map(); // unit id → { body, tool, angle, swingLeft, phase }
  }

  add(unit) {
    const tool = this.scene.add.image(0, 0, `tool-${unit.weapon.id}`).setOrigin(0.05, 0.5).setDepth(3);
    const body = this.scene.add.image(0, 0, `body-${unit.weapon.id}`).setDepth(4);
    const look = RARITY_VIEW[unit.rarity - 1];
    const scale = SCALE[unit.weapon.id] * look.scale;
    const aura = look.mark ? this.scene.add.image(0, 0, look.mark).setTint(look.color).setDepth(2.5) : null;
    const mid = this.scene.state.grid.size / 2;
    this.items.set(unit.id, {
      body, tool, aura, scale,
      angle: Math.atan2(mid - unit.y, mid - unit.x),
      swingLeft: 0,
      phase: unit.id * 1.7,
      flashLeft: 0,
      hiddenLeft: 0,
    });
  }

  /**
   * 3합체 연출: 사라진 세 명의 모습이 가운데로 모여 빛나고, 새 소인은 모인 뒤에 나타난다
   * @param e core의 unitsMerged 이벤트
   */
  merge(e) {
    const ms = 320;
    for (const from of e.from) {
      this.remove(from.id);
      const ghost = this.scene.add.image(toWorld(from.x), toWorld(from.y), `body-${e.weaponId}`)
        .setDepth(4.5).setScale(SCALE[e.weaponId]).setTintFill(RARITY_VIEW[e.rarity - 1].color);
      this.scene.tweens.add({
        targets: ghost, x: toWorld(e.x), y: toWorld(e.y), scale: SCALE[e.weaponId] * 0.6, alpha: 0.4,
        duration: ms, ease: 'Cubic.In', onComplete: () => ghost.destroy(),
      });
    }
    const item = this.items.get(e.unit.id);
    if (item) item.hiddenLeft = ms;
  }

  strike(unitId) {
    const item = this.items.get(unitId);
    if (item) item.swingLeft = 1;
  }

  hit(unitId) {
    const item = this.items.get(unitId);
    if (!item) return;
    item.flashLeft = FLASH_MS;
    item.body.setTintFill(COLORS.danger);
  }

  remove(unitId) {
    const item = this.items.get(unitId);
    if (!item) return;
    item.body.destroy();
    item.tool.destroy();
    item.aura?.destroy();
    this.items.delete(unitId);
  }

  update(units, alpha, time, deltaMs, celebrating) {
    for (const unit of units) {
      const item = this.items.get(unit.id);
      if (!item) continue;
      if (item.hiddenLeft > 0) {
        item.hiddenLeft -= deltaMs;
        const show = item.hiddenLeft <= 0;
        item.body.setVisible(show);
        item.tool.setVisible(show);
        item.aura?.setVisible(show);
      }
      if (item.flashLeft > 0 && (item.flashLeft -= deltaMs) <= 0) item.body.clearTint();
      const kind = unit.weapon.id;
      const x = toWorld(unit.prevX + (unit.x - unit.prevX) * alpha);
      const y = toWorld(unit.prevY + (unit.y - unit.prevY) * alpha);

      const moving = unit.x !== unit.prevX || unit.y !== unit.prevY;
      let goal = item.angle;
      const aim = unit.foe ?? unit.target;
      if (unit.attacking && aim) goal = Math.atan2(aim.y - unit.y, aim.x - unit.x);
      else if (moving) goal = Math.atan2(unit.y - unit.prevY, unit.x - unit.prevX);
      item.angle = Phaser.Math.Angle.RotateTo(item.angle, goal, deltaMs * 0.014);

      item.swingLeft = Math.max(0, item.swingLeft - deltaMs / SWING_MS[kind]);
      const s = item.swingLeft; // 1 = 맞는 순간, 0 = 동작 끝
      // 맞는 순간 앞으로 파고들고, 그 반동으로 뒤로 튕긴 뒤 제자리로
      const lunge = s > 0 ? Math.cos((1 - s) * Math.PI * 1.5) * s * LUNGE_PX[kind] : 0;
      // 다음 타격 직전에는 도구를 들어 올린다
      const ready = unit.attacking ? 1 - Math.min(1, unit.cooldown / 0.18) : 0;
      const swing = s > 0 ? 0.5 - (1 - s) * 0.9 : -0.4 - ready * 0.8;

      const hop = celebrating ? Math.abs(Math.sin(time / 130 + item.phase)) * TILE * 0.35 : 0;
      const waddle = moving && !celebrating ? Math.sin(time / 55 + item.phase) * 0.22 : 0;
      const bx = x + Math.cos(item.angle) * lunge;
      const by = y + Math.sin(item.angle) * lunge - hop;

      item.body.setPosition(bx, by).setRotation(item.angle + waddle);
      item.body.setScale(item.scale * (1 + s * 0.18), item.scale * (1 - s * 0.14));
      const pulse = unit.rarity > 2 ? Math.sin(time / 180 + item.phase) * 0.07 : 0;
      item.aura?.setPosition(bx, by).setScale(item.scale * (0.78 + pulse));
      const side = item.angle + 1.2;
      item.tool.setPosition(bx + Math.cos(side) * 5, by + Math.sin(side) * 5);
      item.tool.setRotation(item.angle + swing + waddle).setScale(item.scale);
    }
  }
}
