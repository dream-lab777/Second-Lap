/** 소인과 몬스터의 공통 이동. 좌표 단위는 칸이며 정수 좌표가 칸의 중심이다 */
export class Mover {
  constructor({ id, x, y, hp }) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.prevX = x; // 직전 틱 위치 (view 보간용)
    this.prevY = y;
    this.cell = { x: Math.round(x), y: Math.round(y) }; // 마지막으로 밟은 열린 칸
    this.hp = hp;
    this.maxHp = hp;
    this.path = [];
    this.cooldown = 0;
    this.repathLeft = 0;
    this.attacking = false;
  }

  get alive() {
    return this.hp > 0;
  }

  distanceTo(point) {
    return Math.hypot(point.x - this.x, point.y - this.y);
  }

  /** 경로를 따라 이동. 도착했으면 true */
  walk(distance, grid) {
    let budget = distance;
    while (this.path.length && budget > 0) {
      const next = this.path[0];
      const len = this.distanceTo(next);
      if (len <= budget) {
        this.x = next.x;
        this.y = next.y;
        budget -= len;
        this.path.shift();
      } else {
        this.x += ((next.x - this.x) / len) * budget;
        this.y += ((next.y - this.y) / len) * budget;
        budget = 0;
      }
    }
    const cx = Math.round(this.x);
    const cy = Math.round(this.y);
    if (grid.isOpen(cx, cy)) this.cell = { x: cx, y: cy };
    return this.path.length === 0;
  }
}
