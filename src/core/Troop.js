/** 두 지점 사이를 직선 이동 중인 부대 */
export class Troop {
  constructor({ id, owner, count, from, to }) {
    this.id = id;
    this.owner = owner;
    this.count = count;
    this.originId = from.id; // 출발 도시 (회군 목적지)
    this.toId = to.id;       // 현재 목적지
    this.retreating = false;
    this._setPath(from.x, from.y, to.x, to.y);
  }

  _setPath(sx, sy, tx, ty) {
    this.startX = sx;
    this.startY = sy;
    this.targetX = tx;
    this.targetY = ty;
    this.distance = Math.hypot(tx - sx, ty - sy);
    this.traveled = 0;
  }

  get progress() { return this.distance === 0 ? 1 : Math.min(1, this.traveled / this.distance); }
  get x() { return this.startX + (this.targetX - this.startX) * this.progress; }
  get y() { return this.startY + (this.targetY - this.startY) * this.progress; }
  get arrived() { return this.traveled >= this.distance; }
  get canRetreat() { return !this.retreating; }

  /** 렌더 보간용: 마지막 틱 이후 extraSec만큼 더 간 위치 */
  positionAhead(extraSec, speed) {
    const t = this.distance === 0 ? 1 : Math.min(1, (this.traveled + speed * extraSec) / this.distance);
    return {
      x: this.startX + (this.targetX - this.startX) * t,
      y: this.startY + (this.targetY - this.startY) * t,
    };
  }

  move(dtSec, speed) {
    this.traveled = Math.min(this.distance, this.traveled + speed * dtSec);
  }

  /** 현재 위치에서 출발 도시로 방향 전환. 이미 회군 중이면 false */
  retreatTo(originCity) {
    if (!this.canRetreat) return false;
    const { x, y } = this;
    this.retreating = true;
    this.toId = originCity.id;
    this._setPath(x, y, originCity.x, originCity.y);
    return true;
  }
}
