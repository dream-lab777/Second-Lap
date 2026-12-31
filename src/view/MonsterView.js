import { HitFlash } from './hitFlash.js';
import { toWorld, MOB_FX, MONSTER_VIEW, MOTION, SPRITE_VIEW, MIMIC_WAKE } from './theme.js';
import { monsterHeight, monsterPose, monsterTexture } from './monsterArt.js';

const STRIKE_MS = 220;
const SLOW_TINT = 0x8fc7ff;

/**
 * 몬스터를 그린다. MVP 4.5C: 회전하지 않고 좌우 반전(flipX)으로 방향을 바꾸며,
 * 걸을 때 통통 튀고 공격할 때 먹잇감 쪽으로 짧게 찔러 들어간다
 */
export class MonsterView {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map(); // monster id → { image, aura, look, facing, lx, ly, strikeLeft, flash }
  }

  add(monster) {
    const { id } = monster.def;
    const look = MONSTER_VIEW[id];
    // 2프레임 그림 (없으면 코드 도트). 7F 심연에서 올라온 종도 같은 길로 찾는다
    const shown = monster.disguiseLeft > 0 ? `${id}Closed` : id; // 7G 상자로 위장한 미믹
    const pose = monsterPose(this.scene, shown, monsterHeight(shown, look.radius));
    const image = this.scene.add.image(0, 0, pose ? pose.sheet.key : monsterTexture(this.scene, shown)).setDepth(3.5).setScale(0.1);
    const grow = { k: 0.1 }; // 등장할 때 커지는 정도
    this.scene.tweens.add({ targets: grow, k: 1, duration: monster.isBoss ? 600 : 260, ease: 'Back.Out' });
    // 보스는 발밑에 맥동하는 오라. 6I 준보스는 작게, 붉은 오라로 구분한다
    const size = monster.def.sizeMul ?? 1;
    const auraColor = monster.def.sizeMul ? MOB_FX.subAura : look.aura;
    const aura = look.aura ? this.scene.add.image(0, 0, 'aura').setTint(auraColor).setDepth(3.4).setScale(look.scale * 1.8 * size) : null;
    this.items.set(monster.id, {
      image, pose, grow, aura, look, size, baseScale: look.scale, actLeft: 0, wakeLeft: 0, motion: monster.isBoss ? MOTION.boss : MOTION.monster,
      facing: 1, lx: 1, ly: 0, strikeLeft: 0, flash: new HitFlash(this.scene),
    });
  }

  strike(id) {
    const item = this.items.get(id);
    if (!item) return;
    item.strikeLeft = 1;
    item.actLeft = SPRITE_VIEW.bossActMs;
  }

  /** 7G 위장이 풀린다: 이빨을 드러낸 그림을 거쳐 덮치는 그림으로 (7H MIMIC_WAKE) */
  wake({ id: uid, def }) {
    const item = this.items.get(uid);
    if (!item) return;
    item.pose = monsterPose(this.scene, def.id, monsterHeight(def.id));
    item.image.setTexture(item.pose ? item.pose.sheet.key : monsterTexture(this.scene, def.id));
    item.strikeLeft = 1;
    item.wakeLeft = MIMIC_WAKE.bareMs;
    item.actLeft = MIMIC_WAKE.bareMs + MIMIC_WAKE.actMs;
  }

  hit(id) {
    this.items.get(id)?.flash.hit();
  }

  remove(id) {
    const item = this.items.get(id);
    item?.image.destroy();
    item?.aura?.destroy();
    item?.flash.destroy();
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
      item.actLeft = Math.max(0, item.actLeft - deltaMs);
      item.wakeLeft = Math.max(0, item.wakeLeft - deltaMs);

      const lunge = Math.sin(item.strikeLeft * Math.PI) * item.look.lungePx;
      const { bouncePx, stepMs, squash } = item.motion;
      const step = moving ? Math.abs(Math.sin(time / stepMs + m.id * 1.3)) : 1;
      const groundX = toWorld(m.prevX + (m.x - m.prevX) * alpha) + item.lx * lunge;
      const groundY = toWorld(m.prevY + (m.y - m.prevY) * alpha) + item.ly * lunge;
      const float = item.look.hover ? 4 + Math.sin(time / 260 + m.id) * MOB_FX.hoverPx : 0; // 7G 떠다니는 종
      const y = groundY - (moving && !float ? step * bouncePx : 0) - float;
      const land = moving ? (1 - step) * squash : 0;
      const k = item.grow.k * item.size;
      if (item.pose) {
        const breath = moving ? 0 : Math.sin(time / SPRITE_VIEW.breatheMs + m.id) * SPRITE_VIEW.breathe;
        item.pose.apply(item.image, groundX, y, item.facing, item.actLeft > 0 && !item.wakeLeft, k * (1 + land), k * (1 - land + breath));
      } else {
        item.image.setPosition(groundX, y).setFlipX(item.facing < 0).setScale(item.baseScale * k * (1 + land), item.baseScale * k * (1 - land));
      }
      item.aura?.setPosition(groundX, groundY).setAlpha(0.45 + Math.sin(time / 260) * 0.25);
      item.flash.update(item.image, deltaMs);
      if (m.slowLeft > 0) item.image.setTint(SLOW_TINT);
      else item.image.clearTint();
    }
  }
}
