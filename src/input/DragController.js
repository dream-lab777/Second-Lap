import { CITY_RADIUS } from '../config/gameConfig.js';
import { sendCommand } from '../core/commands.js';

/**
 * 내 도시에서 드래그 → 다른 도시에 놓으면 SEND 명령 발행.
 * 마우스·터치 공통 (Phaser pointer 이벤트)
 */
export class DragController {
  constructor(scene, state, cityViews, owner, onCommand) {
    this.scene = scene;
    this.state = state;
    this.cityViews = cityViews;
    this.owner = owner;
    this.onCommand = onCommand;
    this.source = null;
    this.hoverTarget = null;
    this.line = scene.add.graphics().setDepth(-1);

    scene.input.on('pointerdown', this._onDown, this);
    scene.input.on('pointermove', this._onMove, this);
    scene.input.on('pointerup', this._onUp, this);
    scene.input.on('pointerupoutside', this._cancel, this);
  }

  cityAt(x, y) {
    // 겹칠 경우 가장 가까운 도시
    let best = null;
    let bestDist = Infinity;
    for (const city of this.state.cities) {
      const d = Math.hypot(city.x - x, city.y - y);
      if (d <= CITY_RADIUS[city.tier] + 8 && d < bestDist) {
        best = city;
        bestDist = d;
      }
    }
    return best;
  }

  _viewOf(city) {
    return this.cityViews.find((v) => v.city === city);
  }

  _onDown(pointer) {
    const city = this.cityAt(pointer.worldX, pointer.worldY);
    if (!city || city.owner !== this.owner) return;
    this.source = city;
    this._viewOf(city).setHighlight(true);
  }

  _onMove(pointer) {
    if (!this.source) return;
    const target = this.cityAt(pointer.worldX, pointer.worldY);
    const validTarget = target && target !== this.source ? target : null;

    if (validTarget !== this.hoverTarget) {
      if (this.hoverTarget) this._viewOf(this.hoverTarget).setHighlight(false);
      if (validTarget) this._viewOf(validTarget).setHighlight(true);
      this.hoverTarget = validTarget;
    }

    const endX = validTarget ? validTarget.x : pointer.worldX;
    const endY = validTarget ? validTarget.y : pointer.worldY;
    this.line.clear();
    this.line.lineStyle(4, 0xffffff, validTarget ? 0.9 : 0.4);
    this.line.lineBetween(this.source.x, this.source.y, endX, endY);
  }

  _onUp(pointer) {
    if (!this.source) return;
    const target = this.cityAt(pointer.worldX, pointer.worldY);
    if (target && target !== this.source) {
      this.onCommand(sendCommand(this.owner, this.source.id, target.id));
    }
    this._cancel();
  }

  _cancel() {
    if (this.source) this._viewOf(this.source).setHighlight(false);
    if (this.hoverTarget) this._viewOf(this.hoverTarget).setHighlight(false);
    this.source = null;
    this.hoverTarget = null;
    this.line.clear();
  }
}
