import Phaser from 'phaser';
import { toWorld, MONSTER_VIEW } from './theme.js';

const STRIKE_MS = 220;
const FLASH_MS = 90;
const SLOW_TINT = 0x8fc7ff;

/** 몬스터를 그린다 */
export class MonsterView {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map(); // monster id → { image, angle, strikeLeft, flashLeft }
  }

  add(monster) {
    const { id } = monster.def;
    const look = MONSTER_VIEW[id];
    const image = this.scene.add.image(0, 0, id).setDepth(3.5).setScale(0.1);
    this.scene.tweens.add({ targets: image, scale: look.scale, duration: monster.isBoss ? 600 : 260, ease: 'Back.Out' });
    // 보스는 발밑에 맥동하는 오라
    const aura = look.aura ? this.scene.add.image(0, 0, 'aura').setTint(look.aura).setDepth(3.4).setScale(look.scale * 1.8) : null;
    this.items.set(monster.id, { image, aura, look, angle: 0, strikeLeft: 0, flashLeft: 0 });
  }

  strike(id) {
    const item = this.items.get(id);
    if (item) item.strikeLeft = 1;
  }

  hit(id) {
    const item = this.items.get(id);
    if (item) item.flashLeft = FLASH_MS;
  }

  remove(id) {
    const item = this.items.get(id);
    item?.image.destroy();
    item?.aura?.destroy();
    this.items.delete(id);
  }

  update(monsters, alpha, time, deltaMs) {
    for (const m of monsters) {
      const item = this.items.get(m.id);
      if (!item) continue;
      const moving = m.x !== m.prevX || m.y !== m.prevY;
      const goal = m.prey ? Math.atan2(m.prey.y - m.y, m.prey.x - m.x) : item.angle;
      item.angle = Phaser.Math.Angle.RotateTo(item.angle, goal, deltaMs * 0.01);
      item.strikeLeft = Math.max(0, item.strikeLeft - deltaMs / STRIKE_MS);
      item.flashLeft = Math.max(0, item.flashLeft - deltaMs);

      const lunge = Math.sin(item.strikeLeft * Math.PI) * item.look.lungePx;
      const x = toWorld(m.prevX + (m.x - m.prevX) * alpha) + Math.cos(item.angle) * lunge;
      const y = toWorld(m.prevY + (m.y - m.prevY) * alpha) + Math.sin(item.angle) * lunge;
      item.image.setPosition(x, y).setRotation(item.angle + (moving ? Math.sin(time / 45 + m.id) * 0.13 : 0));
      item.aura?.setPosition(x, y).setAlpha(0.45 + Math.sin(time / 260) * 0.25);
      if (item.flashLeft > 0) item.image.setTintFill(0xffffff);
      else if (m.slowLeft > 0) item.image.setTint(SLOW_TINT);
      else item.image.clearTint();
    }
  }
}
