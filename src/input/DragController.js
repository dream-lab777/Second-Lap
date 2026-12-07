import {
  CITY_RADIUS, CITY_HIT_PADDING, TROOP_HIT_RADIUS, FULL_SEND_COLOR,
} from '../config/gameConfig.js';
import { SEND_RATIO_DEFAULT, SEND_RATIO_FULL, TROOP_SPEED_PX } from '../data/balance.js';
import { sendCommand, retreatCommand } from '../core/commands.js';

/**
 * 입력 → 명령 변환 (마우스·터치 공통, Phaser pointer 이벤트)
 * - 내 도시에서 연결된 도시로 드래그: 출병 (기본 50%)
 * - 우클릭 드래그 / Shift+드래그 / 100% 모드: 100% 출병
 * - 이동 중인 내 부대 클릭: 회군
 */
export class DragController {
  constructor(scene, state, cityViews, owner, onCommand) {
    this.scene = scene;
    this.state = state;
    this.cityViews = cityViews;
    this.owner = owner;
    this.onCommand = onCommand;
    this.fullSendMode = false; // HUD 토글 (모바일용)
    this.source = null;
    this.hoverTarget = null;
    this.fullSendDrag = false;
    this.line = scene.add.graphics();

    scene.input.mouse?.disableContextMenu(); // 우클릭 드래그용
    scene.input.on('pointerdown', this._onDown, this);
    scene.input.on('pointermove', this._onMove, this);
    scene.input.on('pointerup', this._onUp, this);
    scene.input.on('pointerupoutside', this.cancel, this);
  }

  setFullSendMode(on) {
    this.fullSendMode = on;
  }

  /** 좌표에 있는 도시 (겹치면 가장 가까운 도시) */
  cityAt(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (const city of this.state.cities) {
      const d = Math.hypot(city.x - x, city.y - y);
      if (d <= CITY_RADIUS[city.tier] + CITY_HIT_PADDING && d < bestDist) {
        best = city;
        bestDist = d;
      }
    }
    return best;
  }

  /** 좌표에 있는 회군 가능한 내 부대 (화면에 보이는 보간 위치 기준) */
  troopAt(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (const troop of this.state.troops) {
      if (troop.owner !== this.owner || !troop.canRetreat) continue;
      const p = troop.positionAhead(this.state.pendingSec, TROOP_SPEED_PX);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= TROOP_HIT_RADIUS && d < bestDist) {
        best = troop;
        bestDist = d;
      }
    }
    return best;
  }

  _viewOf(city) {
    return this.cityViews.find((v) => v.city === city);
  }

  _isFullSend(pointer) {
    return this.fullSendMode || this.fullSendDrag || !!pointer.event?.shiftKey;
  }

  _onDown(pointer) {
    if (this.state.isOver) return;
    const { worldX: x, worldY: y } = pointer;

    // 도시 위면 출병 드래그 시작 (부대가 막 출발해 도시와 겹칠 때 도시 우선)
    const city = this.cityAt(x, y);
    if (city && city.owner === this.owner) {
      this.source = city;
      this.fullSendDrag = pointer.rightButtonDown() || !!pointer.event?.shiftKey;
      this._refreshHighlights();
      return;
    }

    const troop = this.troopAt(x, y);
    if (troop) this.onCommand(retreatCommand(this.owner, troop.id));
  }

  _onMove(pointer) {
    if (!this.source) return;
    const target = this.cityAt(pointer.worldX, pointer.worldY);
    const valid = target && this._canSendTo(target) ? target : null;
    if (valid !== this.hoverTarget) {
      this.hoverTarget = valid;
      this._refreshHighlights();
    }

    const endX = valid ? valid.x : pointer.worldX;
    const endY = valid ? valid.y : pointer.worldY;
    const color = this._isFullSend(pointer) ? FULL_SEND_COLOR : 0xffffff;
    this.line.clear();
    this.line.lineStyle(valid ? 5 : 3, color, valid ? 0.9 : 0.35);
    this.line.lineBetween(this.source.x, this.source.y, endX, endY);
  }

  _onUp(pointer) {
    if (!this.source) return;
    const target = this.cityAt(pointer.worldX, pointer.worldY);
    if (target && this._canSendTo(target)) {
      const ratio = this._isFullSend(pointer) ? SEND_RATIO_FULL : SEND_RATIO_DEFAULT;
      this.onCommand(sendCommand(this.owner, this.source.id, target.id, ratio));
    }
    this.cancel();
  }

  _canSendTo(target) {
    return target !== this.source && this.state.areConnected(this.source.id, target.id);
  }

  /** 출발 도시 / 놓을 곳 / 연결된 도시 강조 갱신 */
  _refreshHighlights() {
    for (const view of this.cityViews) {
      const { city } = view;
      let mode = null;
      if (this.source) {
        if (city === this.source) mode = 'source';
        else if (city === this.hoverTarget) mode = 'target';
        else if (this._canSendTo(city)) mode = 'option';
      }
      view.setHighlight(mode);
    }
  }

  cancel() {
    this.source = null;
    this.hoverTarget = null;
    this.fullSendDrag = false;
    this.line.clear();
    this._refreshHighlights();
  }
}
