// 장면을 시작할 때 넘기는 데이터와 로비 탭 이동 규칙. 순수 로직
// Phaser는 scene.start(key)에 데이터를 주지 않으면 그 장면이 지난번에 받은 데이터를 다시 쓴다.
// 그래서 어디로 가든 여기서 만든 완전한 객체를 넘기고, 딜 측정이 아니면 dps: false를 반드시 적는다

/** 일반 원정: { stage } 또는 토벌전 { raid } */
export const expeditionEntry = ({ stage = null, raid = null } = {}) => ({ stage, raid, dps: false });

/** 일반 심연 탐사: 언제나 0m 입구 캠프 */
export const abyssEntry = () => ({ dps: false });

/** 30초 딜 측정 (원정·심연 공통) */
export const dpsEntry = () => ({ stage: null, raid: null, dps: true });

/** 로비로. tab 처음 열 탭, dps 딜 측정 화면을 열 부문, shop 시련 교환소까지 열지 */
export const lobbyEntry = ({ tab = null, dps = null, shop = false } = {}) => ({ tab, dps, shop });

/** 딜 측정으로 시작했는지. 정확히 true일 때만 그렇다 */
export const isDpsEntry = (data) => data?.dps === true;

/** 장면이 끝날 때: 받은 데이터를 비워 다음 시작에 새지 않게 한다 */
export function clearEntry(scene) {
  scene.sys.settings.data = {};
}

/** 로비 아래 탭을 눌렀을 때의 화면 상태. 딜 측정 화면은 탭을 옮기면 닫힌다 */
export function tabState({ sortieView }, tab) {
  return { tab, sortieView: sortieView === 'dps' ? 'stage' : sortieView };
}
