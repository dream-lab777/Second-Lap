import { COLORS, toWorld } from './theme.js';

/** 다친 소인과 몬스터 머리 위의 미니 체력 바 */
export class HealthBarView {
  constructor(scene) {
    this.g = scene.add.graphics().setDepth(7);
  }

  update(units, monsters, alpha) {
    this.g.clear();
    for (const u of units) if (u.hp < u.maxHp) this._bar(u, alpha, u.isElite ? 30 : 22, 0x7be07b);
    for (const m of monsters) if (m.hp < m.maxHp) this._bar(m, alpha, m.maxHp > 100 ? 46 : 26, COLORS.danger);
  }

  _bar(who, alpha, width, color) {
    const x = toWorld(who.prevX + (who.x - who.prevX) * alpha) - width / 2;
    const y = toWorld(who.prevY + (who.y - who.prevY) * alpha) - (width > 40 ? 34 : 22);
    this.g.fillStyle(COLORS.outline).fillRect(x - 1, y - 1, width + 2, 6);
    this.g.fillStyle(color).fillRect(x, y, width * Math.max(0, who.hp / who.maxHp), 4);
  }
}
