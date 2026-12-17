import Phaser from 'phaser';
import { RAID_VIEW, TILE, toWorld } from './theme.js';

/**
 * 보스 토벌전 연출 (MVP 4.5C).
 * - 동력 수정에서 보스로 흐르는 도트 에너지 선, 수정이 살아 있는 동안 보스를 감싸는 막
 * - 그로기: 보스 머리 위를 도는 별과 금빛 균열 고리
 * core 상태(crystals, bosses)를 읽기만 한다
 */
export class RaidView {
  constructor(scene) {
    this.scene = scene;
    this.links = scene.add.graphics().setDepth(3.3).setBlendMode(Phaser.BlendModes.ADD);
    this.shield = scene.add.image(0, 0, 'vfx-ring').setDepth(3.6).setTint(RAID_VIEW.shieldColor)
      .setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.stars = Array.from({ length: RAID_VIEW.groggyStars }, () => scene.add.image(0, 0, 'vfx-star')
      .setDepth(6).setTint(RAID_VIEW.groggyColor).setVisible(false));
    this.groggyRing = scene.add.image(0, 0, 'vfx-crack').setDepth(3.2).setTint(RAID_VIEW.groggyColor)
      .setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
  }

  /** @param state core GameState, alpha 틱 보간값 */
  update(state, alpha, time) {
    this.links.clear();
    const boss = state.isOver ? null : state.bosses[0];
    if (!boss) {
      this._hide();
      return;
    }
    const bx = toWorld(boss.prevX + (boss.x - boss.prevX) * alpha);
    const by = toWorld(boss.prevY + (boss.y - boss.prevY) * alpha);
    const radius = (boss.def.bodyRadius ?? 0.5) * TILE;

    // 수정 → 보스 에너지 선: 정사각 도트가 보스 쪽으로 흘러간다 (도트 격자에 맞춰 반올림)
    const { dotPx, gapPx, flowPxPerSec, link } = RAID_VIEW;
    const step = dotPx + gapPx;
    const flow = ((time / 1000) * flowPxPerSec) % step;
    for (const c of state.crystals) {
      const cx = toWorld(c.x);
      const cy = toWorld(c.y);
      const len = Math.hypot(bx - cx, by - cy);
      const ux = (bx - cx) / len;
      const uy = (by - cy) / len;
      for (let d = TILE * 0.4 + flow; d < len - radius; d += step) {
        const fade = 0.45 + 0.4 * Math.sin(d / 18 - time / 140);
        this.links.fillStyle(link, fade).fillRect(Math.round(cx + ux * d - dotPx / 2), Math.round(cy + uy * d - dotPx / 2), dotPx, dotPx);
      }
    }
    const shielded = state.crystals.length > 0;
    this.shield.setVisible(shielded);
    if (shielded) {
      const pulse = 1 + Math.sin(time / 200) * 0.05;
      this.shield.setPosition(bx, by).setScale(((radius + TILE * 0.5) / 30) * pulse).setAlpha(0.55);
    }

    // 그로기: 머리 위로 도는 별
    const groggy = boss.groggyLeft > 0;
    this.groggyRing.setVisible(groggy);
    this.stars.forEach((star, i) => {
      star.setVisible(groggy);
      if (!groggy) return;
      const a = time / 260 + (i / this.stars.length) * Math.PI * 2;
      star.setPosition(Math.round(bx + Math.cos(a) * radius * 1.1), Math.round(by - radius * 1.2 + Math.sin(a) * radius * 0.35))
        .setScale(0.9 + Math.sin(time / 90 + i) * 0.25);
    });
    if (groggy) this.groggyRing.setPosition(bx, by).setScale((radius * 2.4) / 48).setAlpha(0.5 + Math.sin(time / 120) * 0.2);
  }

  _hide() {
    this.shield.setVisible(false);
    this.groggyRing.setVisible(false);
    for (const s of this.stars) s.setVisible(false);
  }
}
