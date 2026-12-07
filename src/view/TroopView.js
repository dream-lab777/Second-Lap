import { OWNER_COLORS, TROOP_RADIUS } from '../config/gameConfig.js';
import { TROOP_SPEED_PX } from '../data/balance.js';

/** 이동 중인 부대 전체를 그리는 뷰. 부대 id별로 오브젝트를 생성/제거 */
export class TroopView {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map(); // troopId -> { circle, label }
  }

  sync(troops, pendingSec) {
    const alive = new Set();

    for (const troop of troops) {
      alive.add(troop.id);
      let item = this.items.get(troop.id);
      if (!item) {
        item = {
          circle: this.scene.add.circle(0, 0, TROOP_RADIUS, OWNER_COLORS[troop.owner]),
          label: this.scene.add
            .text(0, 0, String(troop.count), {
              fontFamily: 'Arial, sans-serif',
              fontSize: '13px',
              fontStyle: 'bold',
              color: '#ffffff',
            })
            .setOrigin(0.5),
        };
        this.items.set(troop.id, item);
      }
      // 회군 중인 부대는 흐리게
      item.circle.setStrokeStyle(2, 0xffffff, troop.retreating ? 0.3 : 0.8);
      item.circle.setAlpha(troop.retreating ? 0.6 : 1);

      const { x, y } = troop.positionAhead(pendingSec, TROOP_SPEED_PX);
      item.circle.setPosition(x, y);
      item.label.setPosition(x, y);
    }

    for (const [id, item] of this.items) {
      if (alive.has(id)) continue;
      item.circle.destroy();
      item.label.destroy();
      this.items.delete(id);
    }
  }
}
