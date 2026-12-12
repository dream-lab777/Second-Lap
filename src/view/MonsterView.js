import Phaser from 'phaser';
import { toWorld } from './theme.js';

const SCALE = { mite: 1.05, beetle: 1.15 };
const LUNGE_PX = { mite: 7, beetle: 11 };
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
    const image = this.scene.add.image(0, 0, id).setDepth(3.5).setScale(0.1);
    this.scene.tweens.add({ targets: image, scale: SCALE[id], duration: 260, ease: 'Back.Out' });
    this.items.set(monster.id, { image, angle: 0, strikeLeft: 0, flashLeft: 0 });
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
    this.items.get(id)?.image.destroy();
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

      const lunge = Math.sin(item.strikeLeft * Math.PI) * LUNGE_PX[m.def.id];
      const x = toWorld(m.prevX + (m.x - m.prevX) * alpha) + Math.cos(item.angle) * lunge;
      const y = toWorld(m.prevY + (m.y - m.prevY) * alpha) + Math.sin(item.angle) * lunge;
      item.image.setPosition(x, y).setRotation(item.angle + (moving ? Math.sin(time / 45 + m.id) * 0.13 : 0));
      if (item.flashLeft > 0) item.image.setTintFill(0xffffff);
      else if (m.slowLeft > 0) item.image.setTint(SLOW_TINT);
      else item.image.clearTint();
    }
  }
}
