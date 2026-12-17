import { toWorld, MONSTER_VIEW, MOTION } from './theme.js';

const STRIKE_MS = 220;
const FLASH_MS = 90;
const SLOW_TINT = 0x8fc7ff;

/**
 * 몬스터를 그린다. MVP 4.5C: 회전하지 않고 좌우 반전(flipX)으로 방향을 바꾸며,
 * 걸을 때 통통 튀고 공격할 때 먹잇감 쪽으로 짧게 찔러 들어간다
 */
export class MonsterView {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map(); // monster id → { image, aura, look, facing, lx, ly, strikeLeft, flashLeft }
  }

  add(monster) {
    const { id } = monster.def;
    const look = MONSTER_VIEW[id];
    const image = this.scene.add.image(0, 0, id).setDepth(3.5).setScale(0.1);
    this.scene.tweens.add({ targets: image, scale: look.scale, duration: monster.isBoss ? 600 : 260, ease: 'Back.Out' });
    // 보스는 발밑에 맥동하는 오라
    const aura = look.aura ? this.scene.add.image(0, 0, 'aura').setTint(look.aura).setDepth(3.4).setScale(look.scale * 1.8) : null;
    this.items.set(monster.id, {
      image, aura, look, baseScale: look.scale, motion: monster.isBoss ? MOTION.boss : MOTION.monster,
      facing: 1, lx: 1, ly: 0, strikeLeft: 0, flashLeft: 0,
    });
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
      // 좌우 방향: 먹잇감이 있으면 그쪽, 없으면 걷는 쪽
      const dx = m.prey ? m.prey.x - m.x : moving ? m.x - m.prevX : 0;
      if (Math.abs(dx) > MOTION.faceDeadzone) item.facing = Math.sign(dx);
      if (m.prey) {
        const len = Math.hypot(m.prey.x - m.x, m.prey.y - m.y) || 1;
        item.lx = (m.prey.x - m.x) / len;
        item.ly = (m.prey.y - m.y) / len;
      }
      item.strikeLeft = Math.max(0, item.strikeLeft - deltaMs / STRIKE_MS);
      item.flashLeft = Math.max(0, item.flashLeft - deltaMs);

      const lunge = Math.sin(item.strikeLeft * Math.PI) * item.look.lungePx;
      const { bouncePx, stepMs, squash } = item.motion;
      const step = moving ? Math.abs(Math.sin(time / stepMs + m.id * 1.3)) : 1;
      const groundX = toWorld(m.prevX + (m.x - m.prevX) * alpha) + item.lx * lunge;
      const groundY = toWorld(m.prevY + (m.y - m.prevY) * alpha) + item.ly * lunge;
      const y = groundY - (moving ? step * bouncePx : 0);
      item.image.setPosition(groundX, y).setFlipX(item.facing < 0);
      // 등장 트윈이 끝난 뒤에만 착지 찌그러짐을 준다
      if (!this.scene.tweens.isTweening(item.image)) {
        const land = moving ? (1 - step) * squash : 0;
        item.image.setScale(item.baseScale * (1 + land), item.baseScale * (1 - land));
      }
      item.aura?.setPosition(groundX, groundY).setAlpha(0.45 + Math.sin(time / 260) * 0.25);
      if (item.flashLeft > 0) item.image.setTintFill(0xffffff);
      else if (m.slowLeft > 0) item.image.setTint(SLOW_TINT);
      else item.image.clearTint();
    }
  }
}
