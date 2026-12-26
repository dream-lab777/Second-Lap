// 6B 5속성 배지 (HTML 문자열). 색·이름·설명은 data/elements.js 그대로
import { ELEMENTS } from '../data/elements.js';
import { iconHtml } from './assetLoader.js';

/** 6D 속성 도트 엠블럼. 그림이 없으면 글자 기호 */
export const elementIcon = (id, cls = '') => iconHtml(`icon_elem_${id}`, ELEMENTS[id]?.icon ?? '', cls);

/**
 * 작은 속성 배지. withDesc면 한 줄 특징 설명을 옆에 붙인다 (상성 없음: 특징만)
 * @param id 5속성 id (없거나 모르는 id면 빈 문자열)
 */
export function elementBadge(id, { withDesc = false } = {}) {
  const el = ELEMENTS[id];
  if (!el) return '';
  const badge = `<span class="el-badge el-${el.id}" style="--el:${el.color}" title="${el.name}·${el.theme}: ${el.desc}">${elementIcon(id)} ${el.name}</span>`;
  return withDesc ? `<span class="el-line">${badge}<small>${el.desc}</small></span>` : badge;
}
