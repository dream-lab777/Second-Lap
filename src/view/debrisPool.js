// 7B 파편 물리 (순수 로직. tests/core/stage7b.test.js). 위에서 본 바닥(x, y) 위로 높이 z를 띄워 포물선을 그리고 한 번 튄다.
// 화면에 한꺼번에 cap개까지만 산다: 꽉 차면 더 하찮은 것(부스러기 → 먼지 → 덩어리 차례)의 가장 오래된 것부터 밀어낸다
import { DEBRIS_VIEW } from './theme.js';

/** 종류의 중요도. 낮을수록 먼저 밀려난다 */
export const DEBRIS_RANK = { crumb: 0, puff: 1, chunk: 2, flash: 3 };

export class DebrisPool {
  /** @param cap 동시에 살아 있는 최대 수 @param rnd 0 이상 1 미만 난수 */
  constructor(cap, rnd) {
    this.cap = cap;
    this.rnd = rnd;
    this.live = [];
  }

  /** @returns 새 파편. 자리가 없으면 null */
  add(p) {
    if (this.live.length >= this.cap) {
      let worst = -1;
      this.live.forEach((o, i) => {
        if (worst < 0 || DEBRIS_RANK[o.kind] < DEBRIS_RANK[this.live[worst].kind]) worst = i; // 앞쪽이 오래된 것
      });
      if (worst < 0 || DEBRIS_RANK[this.live[worst].kind] > DEBRIS_RANK[p.kind] || p.kind === 'crumb') return null;
      this.live.splice(worst, 1);
    }
    const it = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rot: 0, spin: 0, size: 1, color: 0xffffff, shape: 0, age: 0, lifeMs: 300, bounced: false, ...p };
    this.live.push(it);
    return it;
  }

  range([a, b]) {
    return a + this.rnd() * (b - a);
  }

  int([a, b]) {
    return Math.floor(this.range([a, b + 1]));
  }

  pick(list) {
    return list[Math.floor(this.rnd() * list.length)];
  }

  /**
   * 덩어리 튀기기: 큰·중간·작은 조각 수를 정해 사방으로 (픽셀 좌표)
   * @param counts { big: [최소, 최대], mid, small } @param power 튀는 세기 배율 @param spread 가운데에서 튀기 시작하는 거리 @param scale 조각 크기 배율
   */
  shatter(x, y, { counts, colors, accents = [], power = 1, spread = [0, 10], scale = 1, lifeMul = 1 }) {
    let n = 0;
    for (const [name, span] of Object.entries(counts)) {
      const d = DEBRIS_VIEW.chunk[name];
      for (let i = this.int(span); i > 0; i--) {
        const a = this.rnd() * Math.PI * 2;
        const v = this.range(d.speed) * power;
        const from = this.range(spread);
        const accent = accents.length && this.rnd() < DEBRIS_VIEW.accentChance[name];
        const made = this.add({
          kind: 'chunk', x: x + Math.cos(a) * from, y: y + Math.sin(a) * from, z: 4,
          vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.75, vz: this.range(d.lift) * Math.sqrt(power),
          rot: this.rnd() * 6.28, spin: (this.rnd() - 0.5) * d.spin, size: this.range(d.size) * scale, shape: this.int([0, 2]),
          color: this.pick(accent ? accents : colors), glow: !!accent, lifeMs: this.range(d.lifeMs) * lifeMul,
        });
        if (made) n += 1;
      }
    }
    return n;
  }

  /** 맞은 쪽으로 튀는 부스러기와 불꽃. angle 라디안 */
  chips(x, y, angle, { colors, accents = [], count = DEBRIS_VIEW.crumb.count }) {
    const d = DEBRIS_VIEW.crumb;
    for (let i = this.int(count); i > 0; i--) {
      const a = angle + (this.rnd() - 0.5) * d.arc;
      const v = this.range(d.speed);
      const accent = accents.length && this.rnd() < DEBRIS_VIEW.accentChance.small;
      this.add({
        kind: 'crumb', x, y, z: 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: this.range(d.lift), rot: this.rnd() * 6.28, spin: (this.rnd() - 0.5) * 20,
        size: this.range(d.size), shape: this.int([0, 2]), color: this.pick(accent ? accents : colors), glow: !!accent, lifeMs: this.range(d.lifeMs),
      });
    }
  }

  /** 바닥에 퍼지는 먼지 구름 */
  puffs(x, y, color, count = DEBRIS_VIEW.puff.count, power = 1) {
    const d = DEBRIS_VIEW.puff;
    const n = this.int(count);
    for (let i = 0; i < n; i++) {
      const a = ((i + this.rnd() * 0.6) / n) * Math.PI * 2;
      const v = this.range(d.speed) * power;
      this.add({ kind: 'puff', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, size: this.range(d.size) * Math.sqrt(power), color, lifeMs: this.range(d.lifeMs) });
    }
  }

  /** @param round 네모난 블록이 아니라 둥근 폭발 빛 */
  flash(x, y, size, color = 0xffffff, round = false) {
    this.add({ kind: 'flash', x, y, size, color, round, lifeMs: DEBRIS_VIEW.flashMs * (round ? 2 : 1) });
  }

  step(ms) {
    const s = ms / 1000;
    const { gravity, bounce, groundDrag } = DEBRIS_VIEW;
    for (const p of this.live) {
      p.age += ms;
      if (p.kind === 'flash') continue;
      p.x += p.vx * s;
      p.y += p.vy * s;
      if (p.kind === 'puff') {
        p.vx *= 0.9;
        p.vy *= 0.9;
        continue;
      }
      p.rot += p.spin * s;
      p.z += p.vz * s;
      p.vz -= gravity * s;
      if (p.z > 0) continue;
      p.z = 0;
      if (p.bounced || p.kind === 'crumb') {
        Object.assign(p, { vx: 0, vy: 0, vz: 0, spin: 0 }); // 두 번째 닿으면 바닥에 놓인 채 사라진다
      } else {
        p.bounced = true;
        p.vz = Math.abs(p.vz) * bounce;
        p.vx *= groundDrag;
        p.vy *= groundDrag;
        p.spin *= groundDrag;
      }
    }
    this.live = this.live.filter((p) => p.age < p.lifeMs);
  }
}
