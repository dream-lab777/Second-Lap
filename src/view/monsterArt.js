// 7F 원정·심연 공용 몬스터 그림: 어느 화면이든 id만으로 도트 시트, 코드 도트, HTML 아이콘을 찾는다 (data/monsterPool.js의 sheet)
import { poolEntry } from '../data/monsterPool.js';
import { isBossPet } from '../core/abyss/abyssPets.js';
import { iconUrl, sheetPose, spriteIcon } from './assetLoader.js';
import { petIcons } from './petArt.js';
import { SPRITE_VIEW } from './theme.js';

/** 반사 수정처럼 목록에 없는 소환물은 심연 시트, 7G 위장한 미믹(mimicClosed)은 원정 시트에 있다 */
const sheetOf = (id) => poolEntry(id)?.sheet ?? (id.endsWith('Closed') ? 'mob' : 'abyssMonster');

/** 화면에 그리는 몸 높이(px). radius: 심연 보스의 몸집 반지름 */
export function monsterHeight(id, radius = 1) {
  const sheet = sheetOf(id);
  return sheet === 'abyssBoss' ? SPRITE_VIEW.abyssBoss * radius : SPRITE_VIEW[sheet][id];
}

/** 동행 펫 높이(px). 보스는 몸집이 제각각이라 모두 가장 큰 일반 몬스터 크기로 줄인 뒤 bossPetMul을 곱한다 */
export const petHeight = (id, boss = false) => (boss ? SPRITE_VIEW.bossPetBase * SPRITE_VIEW.bossPetMul : monsterHeight(id) * SPRITE_VIEW.petMul);

/** 이 장면에서 쓸 도트 시트 자세. 못 읽었으면 null */
export const monsterPose = (scene, id, height) => sheetPose(scene, sheetOf(id), id, height);

/** 시트가 없을 때 쓰는 코드 도트의 텍스처 이름. 원정 몬스터는 id 그대로, 심연 것은 abyss- 접두어 */
export const monsterTexture = (scene, id) => [`abyss-${id}`, `abyss-boss-${id}`, id].find((key) => scene.textures.exists(key)) ?? 'abyss-mirrorCrystal';

/** 7H 보스 펫 초상화와 원정 인장 그림. 없으면 '' */
const bossArt = (kind, id) => {
  const url = isBossPet(id) ? iconUrl(`${kind}_${id}`) : null;
  return url ? `<img class="pet-icon" src="${url}" alt="" draggable="false" />` : '';
};
/** 동행 펫 아이콘: 보스는 초상화, 나머지는 몬스터 그림 */
export const petIcon = (id, cls = 'pet') => bossArt('pet', id) || monsterIcon(id, cls);
/** 원정 아티팩트 아이콘: 보스는 인장, 나머지는 몬스터 그림 */
export const artifactIcon = (id) => bossArt('seal', id) || monsterIcon(id, 'pet');

/** HTML 아이콘. 시트가 없으면 코드 도트, 그것도 없으면 이름 첫 글자 */
export function monsterIcon(id, cls = '') {
  const e = poolEntry(id);
  const art = spriteIcon(e.sheet, id, cls);
  if (art) return art;
  const url = petIcons()[id];
  return url ? `<img class="pet-icon" src="${url}" alt="" draggable="false" />` : `<i>${e.name.slice(0, 1)}</i>`;
}
