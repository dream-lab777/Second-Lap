import { MATERIALS } from '../data/materials.js';
import { RESOURCE_INFO, RUNE_INFO, RUNE_SOURCES } from '../data/resourceInfo.js';
import { RUNES } from '../data/runes.js';
import { THEMES } from '../data/stages.js';

/**
 * 6X 자원 하나의 이름·사용처 태그·주요 획득처(한두 줄). 모르는 id면 null
 * @returns {{ id, name, uses: string[], from: string[] } | null}
 */
export function resourceInfo(id) {
  const rune = Object.hasOwn(RUNES, id) ? RUNES[id] : null;
  if (rune) {
    const themes = Object.values(THEMES).filter((t) => t.runes.includes(id)).map((t) => t.name);
    const from = [...(themes.length ? [`${themes.join(' · ')} 테마 ${RUNE_INFO.from}`] : []), ...(RUNE_SOURCES[id] ?? [])];
    return { id, name: rune.name, uses: RUNE_INFO.uses, from: [...from, RUNE_INFO.extra].slice(0, 2) };
  }
  const info = Object.hasOwn(RESOURCE_INFO, id) ? RESOURCE_INFO[id] : null;
  return info && { id, name: info.name ?? MATERIALS[id].name, uses: info.uses, from: info.from };
}
