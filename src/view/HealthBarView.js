import { COLORS, toWorld } from './theme.js';

/** 다친 소인과 몬스터 머리 위의 미니 체력 바 */
export class HealthBarView {
  constructor(scene) {
    this.g = scene.add.graphics().setDepth(7);
  }

  /** @param liftOf 소인 id → 머리 위 높이(px). null이면 기본 높이 */
  update(units, monsters, alpha, liftOf = () => null) {
    this.g.clear();
    for (const u of units) if (u.hp < u.maxHp) this._bar(u, alpha, 18 + u.rarity * 4, 0x7be07b, liftOf(u.id));
    // 보스는 화면 상단의 큰 체력 바(HudView)로 보여 준다
    for (const m of monsters) if (!m.isBoss && m.hp < m.maxHp) this._bar(m, alpha, m.def.hp > 100 ? 46 : 26, COLORS.danger);
  }

  _bar(who, alpha, width, color, lift = null) {
    const x = toWorld(who.prevX + (who.x - who.prevX) * alpha) - width / 2;
    const y = toWorld(who.prevY + (who.y - who.prevY) * alpha) - (lift ?? (width > 40 ? 34 : 22));
    this.g.fillStyle(COLORS.outline).fillRect(x - 1, y - 1, width + 2, 6);
    this.g.fillStyle(color).fillRect(x, y, width * Math.max(0, who.hp / who.maxHp), 4);
  }
}
