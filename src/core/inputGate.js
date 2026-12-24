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
 * 예: 버튼에 초점이 있을 때 Space를 누르면 키보드 대시와 버튼의 접근성 click이 함께 온다.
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
