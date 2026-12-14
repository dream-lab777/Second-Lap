/** 짧은 시간 안에 가까운 곳에서 겹치는 폭발을 하나로 합친다. 거리는 칸, 시간은 ms */
export class ImpactThrottle {
  constructor({ windowMs, radius }) {
    this.windowMs = windowMs;
    this.radius = radius;
    this.recent = []; // 온전히 보여 준 폭발만 기억한다
  }

  /** 이 폭발을 온전히 보여 줘도 되면 true, 겹치면 false */
  allow(x, y, now) {
    this.recent = this.recent.filter((r) => now - r.at < this.windowMs);
    if (this.recent.some((r) => Math.hypot(r.x - x, r.y - y) <= this.radius)) return false;
    this.recent.push({ x, y, at: now });
    return true;
  }
}
