import { iconHtml } from './assetLoader.js';
import { STATUS_VIEW } from './theme.js';

/** 7H 상태 이상 배지 줄의 HTML. 글자 없이 그림만 보이고 이름은 title로 붙인다 */
export const statusBadges = (ids) => ids.map((id) => {
  const { name, color } = STATUS_VIEW[id];
  return `<i class="fx-badge" title="${name}" role="img" aria-label="${name}">${iconHtml(`status_${id}`, `<i class="st-dot" style="background:${color}"></i>`)}</i>`;
}).join('');
