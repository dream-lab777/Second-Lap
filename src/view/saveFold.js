/** 6V 문자열 백업 칸을 펴고 접는다. 로비 설정과 숙련도 창이 같이 쓴다. 펴는 단추는 aria-controls로 칸을 가리킨다 */
export function foldSave(id, open) {
  document.getElementById(id).hidden = !open;
  document.querySelector(`[aria-controls="${id}"]`).setAttribute('aria-expanded', String(open));
}
