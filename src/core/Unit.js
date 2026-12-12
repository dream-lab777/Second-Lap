/** 소인 한 명. 좌표 단위는 칸이며 정수 좌표가 칸의 중심이다 */
export class Unit {
  constructor({ id, weapon, x, y, rng }) {
    this.id = id;
    this.weapon = weapon; // weapons.js의 정의 객체
    this.hp = weapon.hp;
    this.x = x;
    this.y = y;
    this.prevX = x; // 직전 틱 위치 (view 보간용)
    this.prevY = y;
    this.cell = { x: Math.round(x), y: Math.round(y) }; // 마지막으로 밟은 열린 칸
    // 같은 칸에 여러 명이 서도 겹쳐 보이지 않게 하는 개인별 위치 차이
    this.spread = { side: (rng() - 0.5) * 0.7, depth: rng() * 0.25 };
    this.cooldown = rng() * weapon.attackIntervalSec;
    this.target = null; // 노리는 블록
    this.path = [];
    this.attacking = false;
  }

  /** 목표와 이동 경로 지정. 마지막 지점은 블록에 바짝 붙은 자리로 바꾼다 */
  assign({ block, stand, path }) {
    this.target = block;
    this.attacking = false;
    const dx = block.x - stand.x;
    const dy = block.y - stand.y;
    const depth = 0.32 - this.spread.depth;
    this.path = path.slice(0, -1).map((p) => ({ x: p.x + this.spread.side * 0.4, y: p.y + this.spread.side * 0.4 }));
    this.path.push({
      x: stand.x + dx * depth - dy * this.spread.side,
      y: stand.y + dy * depth + dx * this.spread.side,
    });
  }

  clearTarget() {
    this.target = null;
    this.path = [];
    this.attacking = false;
  }

  /** 경로를 따라 이동. 도착했으면 true */
  move(dtSec, grid) {
    let budget = this.weapon.speed * dtSec;
    while (this.path.length && budget > 0) {
      const next = this.path[0];
      const dx = next.x - this.x;
      const dy = next.y - this.y;
      const len = Math.hypot(dx, dy);
      if (len <= budget) {
        this.x = next.x;
        this.y = next.y;
        budget -= len;
        this.path.shift();
      } else {
        this.x += (dx / len) * budget;
        this.y += (dy / len) * budget;
        budget = 0;
      }
    }
    const cx = Math.round(this.x);
    const cy = Math.round(this.y);
    if (grid.isOpen(cx, cy)) this.cell = { x: cx, y: cy };
    return this.path.length === 0;
  }
}
