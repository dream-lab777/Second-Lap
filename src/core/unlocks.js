// 로비 메뉴의 단계별 열림. 세이브의 선택 항목 menus = { seen: [연 적 있는 메뉴 id] }. 순수 로직
// 한 번 열린 메뉴는 기록이 줄어도(환생, 장비 분해) 다시 잠기지 않는다
import { GROWTH } from '../data/growth.js';
import { START_GEMS } from '../data/abyssSkills.js';
import { CLASS_MENU_LEAD, LOBBY_TABS, MENU_UNLOCKS } from '../data/unlocks.js';
import { milestoneLevel } from './abyss/abyssProfile.js';

const ALL = MENU_UNLOCKS.map((m) => m.id);
const depthOf = (abyss) => Math.max(abyss.bestDepth, abyss.classProgress.maxDepth);

/** 스테이지 말고 메뉴를 여는 기록. model: 로비가 읽는 상태 */
const FACTS = {
  gear: ({ forge }) => forge.items.length > 0,
  runes: ({ forge }) => forge.runes.length >= GROWTH.mergeCount,
  abyss: ({ abyss }) => depthOf(abyss) > 0,
  abyssGear: ({ abyss }) => abyss.equipment.inventory.length > 0,
  gem: ({ abyss }) => abyss.gems.length > START_GEMS.length,
  pet: ({ abyss }) => Object.keys(abyss.pets.captured).length > 0 || abyss.rebirthEssence > 0,
  class: ({ abyss }) => abyss.level >= milestoneLevel('classChange') - CLASS_MENU_LEAD,
};

/** 아직 아무 기록이 없는 새 게임인지 */
export const isFreshSave = ({ progress, abyss, forge, mastery }) => progress.best <= 1 && !depthOf(abyss) && !forge.items.length
  && Object.values(mastery.counts).every((n) => !n);

/**
 * 저장된 메뉴 기록을 읽는다. 항목이 없으면 새 게임은 모두 잠긴 채로, 이미 하던 세이브는 모두 열린 채로 시작한다
 * @param saved 세이브의 menus
 */
export function readMenus(saved, model) {
  if (Array.isArray(saved?.seen)) return { seen: ALL.filter((id) => saved.seen.includes(id)) };
  return { seen: isFreshSave(model) ? [] : [...ALL] };
}

/**
 * 지금 열린 메뉴. 심연 안쪽 메뉴는 심연이 열린 뒤에만 열린다
 * @returns {{ open: string[], fresh: string[], next: { id, name, clear }|null, menus }} fresh: 이번에 새로 열린 것, next: 다음에 열릴 메뉴, menus: 저장할 값
 */
export function menuState(menus, model) {
  const met = (m) => menus.seen.includes(m.id) || (m.clear && model.progress.best > m.clear) || (m.or && FACTS[m.or](model));
  const open = MENU_UNLOCKS.filter(met).map((m) => m.id);
  return {
    open,
    fresh: open.filter((id) => !menus.seen.includes(id)),
    next: MENU_UNLOCKS.find((m) => m.clear && !open.includes(m.id)) ?? null,
    menus: { seen: open },
  };
}

/** 새 메뉴 안내 문구. 탭 안에 생긴 메뉴는 어느 탭인지도 알린다. 없으면 null */
export function menuNews(fresh) {
  const list = MENU_UNLOCKS.filter((m) => fresh.includes(m.id));
  if (!list.length) return null;
  if (list.length > 2) return `새 메뉴 ${list.length}개가 열렸습니다`;
  return `새 메뉴: ${list.map((m) => (m.tab ? `${LOBBY_TABS[m.tab]} → ${m.name}` : m.name)).join(', ')}`;
}

/** 새 메뉴 점을 달 아래쪽 탭인지: 탭 자신이 새로 열렸거나, 그 안에 새 메뉴가 있다 */
export const tabHasNews = (tab, fresh) => MENU_UNLOCKS.some((m) => fresh.includes(m.id) && (m.id === tab || m.tab === tab));
