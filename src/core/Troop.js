/** 두 도시 사이를 직선 이동 중인 부대 */
export class Troop {
  constructor({ id, owner, count, from, to }) {
    this.id = id;
    this.owner = owner;
    this.count = count;
    this.fromId = from.id;
    this.toId = to.id;
    this.startX = from.x;
    this.startY = from.y;
    this.targetX = to.x;
    this.targetY = to.y;
    this.distance = Math.hypot(to.x - from.x, to.y - from.y);
    this.traveled = 0;
  }

  get progress() { return this.distance === 0 ? 1 : Math.min(1, this.traveled / this.distance); }
  get x() { return this.startX + (this.targetX - this.startX) * this.progress; }
  get y() { return this.startY + (this.targetY - this.startY) * this.progress; }
  get arrived() { return this.traveled >= this.distance; }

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
}
