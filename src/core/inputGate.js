// 6B 모바일 멀티터치 보조 로직 (순수 JS). DOM 이벤트 처리는 view(AbyssHudView)가 하고,
// 어느 손가락이 어느 조작을 쥐고 있는지와 같은 동작이 두 번 나가지 않게 막는 판단만 여기서 한다

/**
 * 손가락(pointerId) 하나가 조작 하나를 독점한다.
 * 조이스틱을 잡은 손가락이 움직이는 동안 다른 손가락이 [공격]·Q·E를 눌러도 서로의 이동·해제 이벤트를 가로채지 않는다
 */
export class PointerOwner {
  constructor() {
    this.id = null;
  }

  /** 비어 있을 때만 잡는다. 이미 다른 손가락이 쥐고 있으면 false */
  claim(pointerId) {
    if (this.id !== null || pointerId == null) return false;
    this.id = pointerId;
    return true;
  }

  owns(pointerId) {
    return this.id !== null && pointerId === this.id;
  }

  /** 쥐고 있는 그 손가락일 때만 놓는다. 다른 손가락의 pointerup·cancel은 무시 */
  release(pointerId) {
    if (!this.owns(pointerId)) return false;
    this.id = null;
    return true;
  }

  reset() {
    this.id = null;
  }
}

/**
 * 같은 동작(q·e·dash·interact)이 서로 다른 입력 경로에서 거의 동시에 두 번 나가는 것을 막는다.
 * 예: 초점이 있는 버튼을 Enter로 누르는 것과 단축키가 겹칠 때.
 * 같은 경로의 연타(키 반복)는 막지 않는다 (재사용 대기는 core가 판단)
 */
export class ActionGate {
  constructor(windowMs) {
    this.windowMs = windowMs;
    this.last = new Map(); // key → { source, at }
  }

  /** 지금 발동해도 되면 true를 돌려주고 기록한다 */
  fire(key, source, nowMs) {
    const prev = this.last.get(key);
    if (prev && prev.source !== source && nowMs - prev.at < this.windowMs) return false;
    this.last.set(key, { source, at: nowMs });
    return true;
  }
}

/**
 * 버튼 click 이벤트를 동작으로 받을지. pointerdown에서 이미 발동한 버튼(포인터 click, detail ≥ 1)은 버리고,
 * 키보드·보조 기기의 click(detail 0)만 받는다
 */
export const acceptsClick = (detail) => !detail;

/**
 * 7E-3 가로로 민 방향. 가로로 minPx 넘게, 세로보다 확실히 많이 움직였을 때만 (세로 스크롤과 가른다)
 * @returns {-1 | 0 | 1} 1: 왼쪽으로 밀어 다음, -1: 오른쪽으로 밀어 이전
 */
export const swipeDir = (dx, dy, minPx = 48) => (Math.abs(dx) >= minPx && Math.abs(dx) > Math.abs(dy) * 1.5 ? -Math.sign(dx) : 0);

/** 고르는 창이 뜬 뒤 이만큼은 누름을 받지 않는다 (ms) */
export const PICK_GUARD_MS = 450;

/**
 * 7E-3 갑자기 뜬 고르는 창(유물·회차 특성)의 오입력 방지. 창이 뜬 뒤 PICK_GUARD_MS가 지나 새로 시작한 누름만 고르기로 친다.
 * 창이 뜨기 전부터 누르고 있던 손가락과, 뜨자마자 이어진 연타는 버린다
 */
export class PickGuard {
  constructor(ms = PICK_GUARD_MS) {
    this.ms = ms;
    this.openAt = null;
    this.downAt = null;
  }

  open(nowMs) {
    this.openAt = nowMs;
    this.downAt = null;
  }

  close() {
    this.openAt = null;
    this.downAt = null;
  }

  /** 지금부터 고를 수 있는지 */
  ready(nowMs) {
    return this.openAt !== null && nowMs - this.openAt >= this.ms;
  }

  press(nowMs) {
    this.downAt = nowMs;
  }

  /** click 하나를 고르기로 받을지. detail 0은 키보드·보조 기기의 click이라 누름 없이 시간만 본다 */
  accepts(nowMs, detail = 1) {
    if (!this.ready(nowMs)) return false;
    return detail === 0 || (this.downAt !== null && this.downAt - this.openAt >= this.ms);
  }
}
