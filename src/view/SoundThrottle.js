/**
 * 효과음 동시 재생 제한. 소인 150명이 한꺼번에 때려도 소리가 찢어지지 않도록
 * 1) 같은 종류는 gapMs 안에 한 번만, 2) 전체 동시 재생은 maxVoices까지만 허용한다.
 * 시간은 밖에서 받아 Web Audio 없이도 시험할 수 있다
 */
export class SoundThrottle {
  /** @param {{ maxVoices: number, gapMs: Record<string, number>, defaultGapMs: number }} limits */
  constructor(limits) {
    this.limits = limits;
    this.lastAt = new Map();
    this.endsAt = []; // 재생 중인 소리가 끝나는 시각
  }

  /** 지금(nowMs) 이 소리를 durationMs 동안 내도 되는지. 허용하면 자리를 잡아 둔다 */
  allow(kind, nowMs, durationMs) {
    this.endsAt = this.endsAt.filter((t) => t > nowMs);
    const gap = this.limits.gapMs[kind] ?? this.limits.defaultGapMs;
    const last = this.lastAt.get(kind);
    if (last !== undefined && nowMs - last < gap) return false;
    if (this.endsAt.length >= this.limits.maxVoices) return false;
    this.lastAt.set(kind, nowMs);
    this.endsAt.push(nowMs + durationMs);
    return true;
  }

  get playing() {
    return this.endsAt.length;
  }
}
