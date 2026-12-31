// 로비 메뉴의 단계별 열림: 새 게임만 잠기고, 하던 세이브는 그대로다
import { describe, expect, it } from 'vitest';
import { cleanAbyss } from '../../src/core/abyss/abyssProfile.js';
import { cleanForge } from '../../src/core/forgeLogic.js';
import { isFreshSave, menuNews, menuState, readMenus, tabHasNews } from '../../src/core/unlocks.js';
import { SaveStorage } from '../../src/core/saveStorage.js';
import { LOBBY_TABS, MENU_UNLOCKS } from '../../src/data/unlocks.js';

const ALL = MENU_UNLOCKS.map((m) => m.id);
const model = ({ best = 1, abyss = {}, forge = {}, counts = {} } = {}) => ({
  progress: { best, current: best }, abyss: { ...cleanAbyss(null), ...abyss }, forge: { ...cleanForge(null), ...forge }, mastery: { counts },
});
const openAt = (m) => menuState(readMenus({ seen: [] }, m), m).open;

describe('메뉴 단계별 열림', () => {
  it('새 게임은 원정만 열려 있고 다음에 열릴 메뉴를 알려 준다', () => {
    const m = model();
    expect(isFreshSave(m)).toBe(true);
    const s = menuState(readMenus(undefined, m), m);
    expect(s.open).toEqual([]);
    expect(s.next).toMatchObject({ id: 'party', clear: 1 });
  });

  it('스테이지를 깰 때마다 하나둘씩 열리고 한꺼번에 셋 넘게 열리지 않는다', () => {
    let before = [];
    for (let best = 2; best <= 11; best++) {
      const open = openAt(model({ best }));
      expect(before.every((id) => open.includes(id))).toBe(true);
      expect(open.length - before.length).toBeLessThanOrEqual(2);
      before = open;
    }
    expect(before).toEqual(MENU_UNLOCKS.filter((x) => x.clear).map((x) => x.id));
    expect(menuState({ seen: [] }, model({ best: 11 })).next).toBeNull();
  });

  it('하던 세이브는 기록이 하나라도 있으면 모두 열려 있다', () => {
    for (const m of [model({ best: 2 }), model({ counts: { sword: 5 } }), model({ abyss: { bestDepth: 3 } }), model({ forge: { items: [{ id: 1 }] } })]) {
      expect(isFreshSave(m)).toBe(false);
      const s = menuState(readMenus(undefined, m), m);
      expect(s.open).toEqual(ALL);
      expect(s.fresh).toEqual([]);
    }
  });

  it('가진 것이 있으면 스테이지보다 먼저 열린다', () => {
    expect(openAt(model({ forge: { items: [{ id: 1 }] } }))).toContain('party');
    expect(openAt(model({ forge: { runes: [1, 2, 3] } }))).toContain('runes');
    expect(openAt(model({ abyss: { equipment: { inventory: [{ uid: 1 }] } } }))).toContain('abyssEquip');
    expect(openAt(model({ abyss: { level: 5 } }))).toContain('abyssClass');
    expect(openAt(model({ abyss: { level: 4 } }))).not.toContain('abyssClass');
  });

  it('새로 열린 것은 한 번만 알리고, 한 번 열린 메뉴는 기록이 줄어도 잠기지 않는다', () => {
    const rich = model({ best: 3, forge: { items: [{ id: 1 }] }, abyss: { level: 9 } });
    const first = menuState({ seen: ['party'] }, rich);
    expect(first.fresh).toEqual(['missions', 'abyss', 'abyssClass']);
    const again = menuState(first.menus, model());
    expect(again.fresh).toEqual([]);
    expect(again.open).toEqual(first.open);
  });

  it('깨진 기록은 버리고 세이브로 옮길 수 있다', () => {
    expect(readMenus({ seen: ['party', 'nope', 3] }, model()).seen).toEqual(['party']);
    const store = {};
    const save = new SaveStorage({ getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } });
    save.set('menus', { seen: 'x' });
    save.importText(save.exportText());
    expect(save.get('menus')).toBeNull();
  });
});

describe('새 메뉴 안내', () => {
  it('탭 안에 생긴 메뉴는 어느 탭인지 알린다', () => {
    expect(menuNews([])).toBeNull();
    expect(menuNews(['party', 'missions'])).toBe('새 메뉴: 부대 · 장비, 미션 / 업적');
    expect(menuNews(['codex'])).toBe('새 메뉴: 부대 · 장비 → 도감');
    expect(menuNews(['codex', 'dps', 'raid'])).toBe('새 메뉴 3개가 열렸습니다');
  });

  it('메뉴가 들어 있는 탭에 점을 단다', () => {
    expect(tabHasNews('party', ['codex'])).toBe(true);
    expect(tabHasNews('abyss', ['abyss'])).toBe(true);
    expect(tabHasNews('sortie', ['codex'])).toBe(false);
    for (const m of MENU_UNLOCKS) if (m.tab) expect(LOBBY_TABS[m.tab]).toBeTruthy();
  });
});
