// 6N 손에 든 무기의 자세 계산 (순수 함수). 전투(HeldGear)와 로비 페이퍼돌(paperDoll)이 같은 손 자리·크기·각도를 쓰게 한곳에 둔다
import { HANDS, HELD, SWING, SPRITE_VIEW } from './theme.js';

const DEFAULT_HAND = { idle: [44, 48], act: [55, 34], fist: [0xf1b08b, 0xc97a5a, 0x5e2c20] };

/** 빈손 시트의 손 자리와 주먹 색 */
export const handsOf = (name) => HANDS[name] ?? DEFAULT_HAND;

/** 프레임 안의 도트 → 월드 좌표. (x, y)는 몸 중심(SheetPose.apply와 같은 값) */
export function handPoint(pose, x, y, dir, acting, sx = 1, sy = 1) {
  const { sheet, scale, foot } = pose;
  const [hx, hy] = handsOf(sheet.name)[acting ? 'act' : 'idle'];
  const [ax, ay] = sheet.anchor;
  return {
    x: x + dir * (hx - ax * sheet.frameWidth) * scale * sx,
    y: y + foot + (hy - ay * sheet.frameHeight) * scale * sy,
  };
}

/** 무기 그림의 월드 배율. size가 1이면 그림 한 변이 몸 높이와 같다 */
export const heldScale = (kind, bodyPx, weaponPx) => (bodyPx * HELD[kind].size) / weaponPx;

const mix = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - (1 - t) ** 3;
const smooth = (t) => t * t * (3 - 2 * t);

/**
 * 손목 회전(오른쪽을 볼 때, 라디안)과 자세 단계
 * @param s 1 맞는 순간 → 0 동작 끝
 * @param ready 다음 타격 직전 0 → 1 (원정: 젖혔다가 1에서 딱 맞는다)
 * @param cast 준비 시간 없이 곧바로 때리는 영웅: s 안에서 짧게 젖혔다가 휘두른다
 * @param sway 서 있거나 걸을 때의 흔들림
 * @returns { rot, front: 몸 앞에 그릴지, acting: 행동 프레임인지, sweep: 내려치는 중이면 0~1 }
 */
export function swingPose(kind, { s = 0, ready = 0, cast = false, sway = 0 } = {}) {
  const H = HELD[kind];
  const rest = H.idle + sway;
  if (s > 0) {
    const t = 1 - s;
    const [wind, hit] = cast ? [SWING.castWind, SWING.castHit] : [0, 0];
    if (t < wind) return { rot: mix(H.idle, H.raise, easeOut(t / wind)), front: false, acting: false, sweep: 0 };
    if (t < hit) {
      const k = easeOut((t - wind) / (hit - wind));
      return { rot: mix(H.raise, H.strike, k), front: true, acting: true, sweep: k };
    }
    const hold = hit + (1 - hit) * SWING.holdUntil;
    const back = t < hold ? 0 : smooth((t - hold) / (1 - hold));
    const acting = s > SPRITE_VIEW.actUntil;
    return { rot: mix(H.strike, rest, back), front: acting, acting, sweep: t < hold ? 1 : 0 };
  }
  if (ready > 0) {
    if (ready < SWING.windShare) return { rot: mix(rest, H.raise, easeOut(ready / SWING.windShare)), front: false, acting: false, sweep: 0 };
    const k = ((ready - SWING.windShare) / (1 - SWING.windShare)) ** 2;
    return { rot: mix(H.raise, H.strike, k), front: true, acting: true, sweep: k };
  }
  return { rot: rest, front: false, acting: false, sweep: 0 };
}

/** 서 있을 때와 걸을 때의 무기 흔들림(라디안) */
export const swayOf = (time, phase, moving, stepMs) => (moving ? Math.sin(time / stepMs + phase) * SWING.walkSway : Math.sin(time / SWING.breatheMs + phase) * SWING.idleSway);

/** 서 있을 때 숨 쉬기: 키 배율에 더하는 값. 발이 기준이라 손과 무기도 같이 오르내린다 */
export const breatheOf = (time, phase) => Math.sin(time / SWING.breatheMs + phase) * SWING.breathe;
