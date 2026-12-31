/**
 * 6O 획득 알림 줄 관리 (순수 로직. tests/core/stage6o.test.js).
 * 같은 아이템은 한 줄로 합치며 시간을 다시 재고, 줄 수가 넘치면 가장 오래 가만히 있던 줄부터 뺀다
 */
export class ToastStack {
  /** @param ttlMs 마지막으로 얻은 뒤 보이는 시간 @param max 한 번에 보이는 최대 줄 수 */
  constructor({ ttlMs, max }) {
    this.ttlMs = ttlMs;
    this.max = max;
    this.rows = []; // { id, count, at }. 오래된 것이 앞
  }

  /** 획득을 더한다. @returns { row, fresh: 새 줄인지, dropped: 넘쳐서 밀려난 id들 } */
  add(id, count, now) {
    const old = this.rows.find((r) => r.id === id);
    const row = { id, count: (old?.count ?? 0) + count, at: now };
    this.rows = [...this.rows.filter((r) => r !== old), row];
    const dropped = this.rows.splice(0, Math.max(0, this.rows.length - this.max)).map((r) => r.id);
    return { row, fresh: !old, dropped };
  }

  /** 모두 비우고 그 id들을 돌려준다 */
  clear() {
    return this.rows.splice(0).map((r) => r.id);
  }

  /** 시간이 다 된 줄을 빼고 그 id들을 돌려준다 */
  expire(now) {
    const gone = this.rows.filter((r) => now - r.at >= this.ttlMs).map((r) => r.id);
    if (gone.length) this.rows = this.rows.filter((r) => !gone.includes(r.id));
    return gone;
  }

  /** 다음에 사라질 줄까지 남은 시간(ms). 줄이 없으면 null */
  nextIn(now) {
    return this.rows.length ? Math.max(0, Math.min(...this.rows.map((r) => r.at)) + this.ttlMs - now) : null;
  }
}
