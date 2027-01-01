// 모바일 브라우저가 연속 탭과 손가락 벌리기를 화면 확대로 받아들이지 않게 막는다 (게임 카메라 확대는 CameraControl이 따로 한다)
// index.html의 viewport와 style.css의 touch-action으로 대부분 막히고, 이것을 무시하는 iOS Safari를 위한 세 번째 방어다

/** 이 시간(ms) 안에 이어진 두 번째 탭은 더블탭으로 본다 */
export const DOUBLE_TAP_MS = 300;

/** 누를 수 있는 것 위의 탭은 막지 않는다. 막으면 click이 사라져 빠르게 연속으로 누르는 단추가 씹힌다 */
const PRESSABLE = 'button, a, input, select, textarea, label, summary, [role="button"], [data-action], [data-tip], [tabindex]';

/** 이번 탭의 기본 동작(더블탭 확대)을 막아야 하는지 */
export const blocksTap = (now, last, pressable) => !pressable && now - last <= DOUBLE_TAP_MS;

export function installZoomGuard(doc = document) {
  const stop = (e) => e.preventDefault();
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) doc.addEventListener(type, stop, { passive: false });
  let last = -Infinity;
  doc.addEventListener('touchend', (e) => {
    const pressable = !!e.target?.closest?.(PRESSABLE);
    if (e.cancelable && blocksTap(e.timeStamp, last, pressable)) e.preventDefault();
    last = e.timeStamp;
  }, { passive: false });
}
