import { SaveStorage } from '../core/saveStorage.js';

let save = null; // 장면을 오가도 같은 세이브를 쓴다 (저장소가 막혀 있어도 접속 중에는 유지)

/** 로비와 전투가 함께 쓰는 영구 저장 */
export function getSave() {
  save ??= new SaveStorage(browserStorage());
  return save;
}

/** 브라우저 설정에 따라 접근만 해도 오류가 날 수 있다 */
function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
