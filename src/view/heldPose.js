// 손에 든 무기의 자세 계산 (순수 함수). 전투(HeldGear)와 로비 페이퍼돌(paperDoll)이 같은 손 자리·크기·컷을 쓰게 한곳에 둔다
// 6Q: 자세는 정해진 컷(대기·걸음 2·준비·타격) 가운데 하나다. 컷 사이를 잇지 않고 딱딱 바꿔 도트 애니메이션처럼 보이게 한다
import { ARMS, ARM_SNAP, ARM_SNAP_MAGE, BODY_SNAP, HANDS, HELD, SWING } from './theme.js';

const DEFAULT_HAND = { idle: [44, 48], act: [55, 34], fingers: 3 };

/** 빈손 시트의 손 자리와 손 크기 */
export const handsOf = (name) => HANDS[name] ?? DEFAULT_HAND;

const DEFAULT_ARM = { idle: { shoulder: [42, 38], bend: 0.5, wide: [5, 2] }, act: { shoulder: [43, 38], bend: 0.45, wide: [4, 5] } };

/** 그림 속 팔의 관절 (프레임 도트 좌표): { shoulder, elbow, hand, wide } */
export function armOf(name, frame) {
  const pick = frame ? 'act' : 'idle';
  const { shoulder, bend, wide } = (ARMS[name] ?? DEFAULT_ARM)[pick];
  const hand = handsOf(name)[pick];
  return { shoulder, elbow: shoulder.map((v, i) => v + (hand[i] - v) * bend), hand, wide };
}

const turn = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

/**
 * 어깨와 팔꿈치를 돌린 뒤의 관절 자리 (발 기준점에서의 도트 거리). 팔·주먹·무기가 모두 이 값을 쓰므로 떨어질 수 없다
 * arm: [어깨 회전, 팔꿈치 회전]. fore는 아래팔이 받는 회전 합
 */
export function armPose(sheet, frame, [up, bend]) {
  const joint = armOf(sheet.name, frame);
  const foot = [sheet.anchor[0] * sheet.frameWidth, sheet.anchor[1] * sheet.frameHeight];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const shoulder = sub(joint.shoulder, foot);
  const elbow = add(shoulder, turn(sub(joint.elbow, joint.shoulder), up));
  const fore = up + bend;
  return { shoulder, elbow, hand: add(elbow, turn(sub(joint.hand, joint.elbow), fore)), up, fore };
}

/** 발 기준점에서 그림 속 손까지의 도트 거리 (오른쪽을 볼 때). frame 0 대기, 1 행동 */
export function handDot(sheet, frame) {
  const [hx, hy] = handsOf(sheet.name)[frame ? 'act' : 'idle'];
  return [hx - sheet.anchor[0] * sheet.frameWidth, hy - sheet.anchor[1] * sheet.frameHeight];
}

/** 무기 그림 한 변의 길이 (몸 도트) */
export const heldDots = (kind, sheet) => HELD[kind].size * sheet.bodyHeight;

/** 두 컷짜리 박자 (0 또는 1) */
export const beatOf = (time, ms, phase = 0) => Math.floor(time / ms + phase) & 1;

/**
 * 지금 보일 컷
 * @param s 1 맞는 순간 → 0 동작 끝
 * @param ready 다음 타격 직전 0 → 1 (원정)
 * @param cast 준비 시간 없이 곧바로 때리는 심연 영웅: s 안에서 준비 컷 → 타격 컷
 * @param beat 걸음 박자 0/1
 */
export function stepOf({ s = 0, ready = 0, cast = false, moving = false, beat = 0 } = {}) {
  if (s > 0) {
    const t = 1 - s;
    if (cast && t < SWING.castReady) return 'ready';
    if (cast && t < SWING.castSwing) return 'swing';
    if (t < (cast ? SWING.castStrike : SWING.strikeUntil)) return 'strike';
    if (t < (cast ? SWING.castFollow : SWING.followUntil)) return 'follow';
  } else if (ready > 0) return ready < SWING.liftUntil ? 'lift' : ready < SWING.readyUntil ? 'ready' : 'swing';
  return moving ? `walk${beat}` : 'idle';
}

/** 컷 하나의 자세: { step, rot 손목 각도, arm [어깨, 팔꿈치] 회전, front 무기를 몸 앞에 그릴지, frame, tilt, push, lift, sx, sy } */
export function snapPose(kind, step) {
  const H = HELD[kind];
  const rot = step === 'walk0' ? H.walk[0] : step === 'walk1' ? H.walk[1] : H[step];
  const arm = (kind === 'mage' && ARM_SNAP_MAGE[step]) || ARM_SNAP[step];
  return { step, rot, arm, front: H.front.includes(step), ...BODY_SNAP[step] };
}

/** stepOf + snapPose. arc: 베기 잔상을 보일 때인지 */
export function swingPose(kind, opt = {}) {
  const pose = snapPose(kind, stepOf(opt));
  pose.arc = pose.step === 'strike' && 1 - opt.s < (opt.cast ? SWING.castArc : SWING.arcUntil);
  return pose;
}

/** 베기 잔상: 무기 끝이 지나간 자리의 도트 목록 [x, y, 투명도]. 손이 원점이고 몸 도트 단위 */
export function arcCells(kind, sheet) {
  const { head, strike } = HELD[kind];
  const reach = heldDots(kind, sheet) * head * 1.2;
  const cells = new Map();
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 꼬리 → 1 무기 끝
    const a = strike - SWING.arcSpan * (1 - t) - Math.PI / 4;
    for (let w = 0; w < 1 + (SWING.arcDots - 1) * t; w++) {
      const x = Math.round(Math.cos(a) * (reach - w));
      const y = Math.round(Math.sin(a) * (reach - w));
      cells.set(`${x},${y}`, [x, y, SWING.arcAlpha * (0.25 + 0.75 * Math.ceil(t * 3) / 3)]);
    }
  }
  return [...cells.values()];
}
