// MVP 6P단계: 룬·젬 일괄 합성, 공통 아이템 팝업, 칸 → 가방 필터
import { describe, it, expect, vi } from 'vitest';
import { groupMade, planBulkMerge } from '../../src/core/growth.js';
import { applyForgeCommand, addGear, addRune, defaultForge } from '../../src/core/forgeLogic.js';
import { bulkMergeRunes } from '../../src/core/commands.js';
import { applyAbyssHubCommand, bulkMergeGems, defaultAbyss, gemMergePlan } from '../../src/core/abyss/abyssProfile.js';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { bulkMergeGemsInRun } from '../../src/core/abyss/abyssCommands.js';
import { SaveStorage, SAVE_VERSION } from '../../src/core/saveStorage.js';
import { MasteryTracker } from '../../src/core/MasteryTracker.js';
import { GROWTH } from '../../src/data/growth.js';
import { ABYSS_GEMS } from '../../src/data/abyssSkills.js';
import { DismissStack, isBackdropClick } from '../../src/view/overlayDismiss.js';
import { ItemModal, gridCell, itemModalHtml, mergeResultHtml, statChips } from '../../src/view/itemModal.js';
import { bagPane, gearModal, slotItems } from '../../src/view/partyHtml.js';
import { HELP, helpHtml } from '../../src/view/helpText.js';

// 화면 조각 시험: 그림 목록이 없으면 코드 도트를 그리려 하므로 캔버스만 흉내 낸다
globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }), toDataURL: () => 'data:,' }) };
const memory = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
};
let uid = 1;
const pile = (n, id = 'a', tier = 1, level = 1, exp = 0) => Array.from({ length: n }, () => ({ uid: uid++, id, tier, level, exp }));
const count = (items, tier) => items.filter((x) => x.tier === tier).length;

describe('6P planBulkMerge', () => {
  it('T1×9 → T3×1, T1×5 → T2×1 + T1×2로 이어 합친다', () => {
    const nine = planBulkMerge(pile(9));
    expect(nine).toMatchObject({ merges: 4, made: [{ id: 'a', tier: 3 }] });
    expect(new Set(nine.used).size).toBe(9);
    const five = planBulkMerge(pile(5));
    expect(five).toMatchObject({ merges: 1, made: [{ id: 'a', tier: 2 }] });
    expect(five.used).toHaveLength(3);
  });

  it('새로 생긴 것과 원래 있던 다음 등급이 함께 합쳐지고, 다른 종류끼리는 섞이지 않는다', () => {
    const plan = planBulkMerge([...pile(3), ...pile(2, 'a', 2), ...pile(2, 'b'), ...pile(2, 'a', 3)]);
    expect(plan.made).toEqual([expect.objectContaining({ id: 'a', tier: 4 })]);
    expect(plan.used).toHaveLength(7);
    expect(planBulkMerge([...pile(2, 'a'), ...pile(2, 'b')]).merges).toBe(0);
  });

  it('장착 중(잠긴) 것은 재료로 쓰지 않는다', () => {
    const items = pile(4);
    const locked = new Set([items[0].uid, items[1].uid]);
    expect(planBulkMerge(items, { isLocked: (u) => locked.has(u) })).toEqual({ merges: 0, used: [], made: [] });
    const plan = planBulkMerge([...items, ...pile(1)], { isLocked: (u) => locked.has(u) });
    expect(plan.merges).toBe(1);
    expect(plan.used.some((u) => locked.has(u))).toBe(false);
  });

  it('묶음의 최고 레벨, 레벨이 같으면 최고 경험치를 끝까지 이어받는다', () => {
    const items = [...pile(7), ...pile(1, 'a', 1, 6, 10), ...pile(1, 'a', 1, 6, 40)];
    expect(planBulkMerge(items).made).toEqual([{ id: 'a', tier: 3, level: 6, exp: 40 }]);
  });

  it('T5는 더 합치지 않고, 원본 배열은 그대로다', () => {
    const top = pile(9, 'a', GROWTH.maxTier);
    expect(planBulkMerge(top).merges).toBe(0);
    const items = pile(9, 'a', GROWTH.maxTier - 1);
    const before = structuredClone(items);
    const plan = planBulkMerge(items);
    expect(plan.made.map((m) => m.tier)).toEqual([5, 5, 5]);
    expect(items).toEqual(before);
    expect(groupMade(plan.made)).toEqual([{ id: 'a', tier: 5, level: 1, count: 3 }]);
  });
});

describe('6P 일괄 합성 명령', () => {
  it('BULK_MERGE_RUNES: 가방 룬만 합치고 소켓의 룬은 남으며, 저장했다 불러와도 같다', () => {
    const forge = defaultForge();
    const { item } = addGear(forge, { recipe: 'w_pickaxe_iceCrystal_beetleShell', rarity: 3, sockets: 2 });
    const { rune } = addRune(forge, 'runeStone', 1, 9);
    forge.runes = forge.runes.filter((r) => r.uid !== rune.uid);
    item.sockets[0] = rune;
    for (let i = 0; i < 9; i++) addRune(forge, 'runeStone', 1, 1 + (i % 3));
    for (let i = 0; i < 2; i++) addRune(forge, 'runeLuck');
    const r = applyForgeCommand({ materials: {}, forge }, bulkMergeRunes(), () => 0);
    expect(r.ok).toBe(true);
    const event = r.events?.[0] ?? r.event;
    expect(event).toMatchObject({ type: 'runesBulkMerged', merges: 4, used: 9, made: [{ id: 'runeStone', tier: 3, level: 3, count: 1 }] });
    expect(r.forge.runes.filter((x) => x.id === 'runeStone')).toHaveLength(1);
    expect(r.forge.runes.filter((x) => x.id === 'runeLuck')).toHaveLength(2);
    expect(r.forge.items[0].sockets[0]).toEqual(rune);
    const uids = r.forge.runes.map((x) => x.uid);
    expect(new Set([...uids, rune.uid]).size).toBe(uids.length + 1);
    const backend = memory();
    new SaveStorage(backend).set('forge', r.forge);
    expect(new SaveStorage(backend).get('forge')).toEqual(r.forge);
    expect(SAVE_VERSION).toBe(7);
    expect(applyForgeCommand({ materials: {}, forge: r.forge }, bulkMergeRunes(), () => 0).ok).toBe(false);
  });

  const withGems = () => {
    const p = defaultAbyss();
    const id = Object.values(ABYSS_GEMS).find((g) => g.kind === 'support').id;
    p.gems = p.gems.filter((g) => p.skillBoard.sockets.includes(g.uid));
    const base = p.gems.length;
    for (let i = 0; i < 6; i++) p.gems.push({ uid: p.nextGemId + i, id, tier: 1, level: 1 + i, exp: 0 });
    p.nextGemId += 6;
    p.skillBoard.sockets[5] = p.gems.at(-1).uid;
    return { p, id, base };
  };

  it('BULK_MERGE_GEMS (거점): 보드에 낀 젬은 남고 보관함만 합친다', () => {
    const { p, id, base } = withGems();
    expect(gemMergePlan(p).merges).toBe(1);
    const r = applyAbyssHubCommand(p, bulkMergeGems());
    expect(r.ok).toBe(true);
    expect(r.merged).toEqual({ merges: 1, used: 3, made: [{ id, tier: 2, level: 5, count: 1 }] });
    expect(r.profile.gems).toHaveLength(base + 4);
    expect(r.profile.gems.some((g) => g.uid === p.skillBoard.sockets[5])).toBe(true);
    expect(new Set(r.profile.gems.map((g) => g.uid)).size).toBe(r.profile.gems.length);
    expect(p.gems).toHaveLength(base + 6); // 원본은 그대로
    expect(applyAbyssHubCommand(r.profile, bulkMergeGems()).ok).toBe(false);
  });

  it('BULK_MERGE_GEMS (탐사 중)도 같은 결과를 돌려준다', () => {
    const { p, id, base } = withGems();
    const s = new AbyssState({ profile: p, seed: 7 });
    const r = s.applyCommand(bulkMergeGemsInRun());
    expect(r.ok).toBe(true);
    expect(r.merged.made).toEqual([{ id, tier: 2, level: 5, count: 1 }]);
    expect(s.profile.gems).toHaveLength(base + 4);
    expect(count(s.profile.gems, 2)).toBe(1);
  });
});

describe('6P 아이템 팝업과 창 겹치기', () => {
  it('ESC는 위에 뜬 룬 선택 창부터 닫고, 장비 팝업은 그다음에 닫는다', () => {
    const stack = new DismissStack();
    const open = { modal: true, rune: true };
    for (const key of ['modal', 'rune']) stack.push({ key, closeOnEsc: true, isOpen: () => open[key], close: () => { open[key] = false; } });
    stack.escape();
    expect(open).toEqual({ modal: true, rune: false });
    stack.escape();
    expect(open.modal).toBe(false);
    expect(stack.escape()).toBe(false);
  });

  it('어두운 바깥을 눌러야 닫히고, 안에서 누르기 시작했거나 안을 누르면 닫히지 않는다', () => {
    const back = {};
    const inside = {};
    expect(isBackdropClick(back, back, back)).toBe(true);
    expect(isBackdropClick(inside, back, inside)).toBe(false);
    expect(isBackdropClick(back, back, inside)).toBe(false);
  });

  it('닫으면 DOM에서 떼고 onClose를 한 번만 부른다', () => {
    const onClose = vi.fn();
    const modal = new ItemModal({}, { onClose });
    modal.close();
    expect(onClose).not.toHaveBeenCalled();
    const remove = vi.fn();
    modal.el = { remove, isConnected: true };
    expect(modal.isOpen).toBe(true);
    modal.close();
    modal.close();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(modal.isOpen).toBe(false);
  });

  it('장착 대비 칩: 좋아지면 ▲, 나빠지면 ▼ (낮을수록 좋은 수치는 내려가면 ▲)', () => {
    const from = { rows: [['체력', 10, 0, ''], ['공격 간격', 1, 2, '초', true]] };
    const to = { rows: [['체력', 8, 0, ''], ['공격 간격', 0.8, 2, '초', true]] };
    const html = statChips(from, to);
    expect(html).toMatch(/class="down" title="체력".*▼2/);
    expect(html).toMatch(/class="up" title="공격 간격".*▲0\.2/);
  });
});

describe('6P 가방 격자', () => {
  const model = () => {
    const forge = defaultForge();
    addGear(forge, { recipe: 'w_pickaxe_iceCrystal_beetleShell', rarity: 2, sockets: 2 });
    addGear(forge, { recipe: 'w_sword_iceCrystal_golemCore', rarity: 1, sockets: 1 });
    addGear(forge, { recipe: 'armor_golem_fortress', rarity: 4 });
    for (let i = 0; i < 3; i++) addRune(forge, 'runeStone');
    return { forge, abyss: defaultAbyss(), mastery: new MasteryTracker({}), materials: {} };
  };

  it('고른 칸의 장비만 가방에 보이고, 칸에는 설명 글이 없다', () => {
    const m = model();
    for (const [slot, n] of [['weapon', 1], ['armor', 1], ['charm', 0]]) {
      const items = slotItems(m, 'pickaxe', slot);
      expect(items, slot).toHaveLength(n);
      const html = bagPane(m, 'pickaxe', slot, items);
      expect(html.match(/data-action="party-pick"/g) ?? []).toHaveLength(n);
      expect(html).toContain('일괄 합성 (1)');
    }
    const cell = gridCell({ data: { action: 'x' }, picture: '<i></i>', label: '이름', plus: 3, sockets: ['#fff', null] });
    expect(cell.replace(/<[^>]*>/g, '')).toBe('+3');
  });

  it('장비 팝업에 장착·강화·소켓 룬·분해가 있고, 방어구에는 소켓이 없다', () => {
    const m = model();
    const [weapon] = slotItems(m, 'pickaxe', 'weapon');
    const html = gearModal(m, 'pickaxe', 'weapon', weapon);
    for (const label of ['장착', '강화', '소켓 룬', '분해']) expect(html).toContain(label);
    const [armor] = slotItems(m, 'pickaxe', 'armor');
    expect(gearModal(m, 'pickaxe', 'armor', armor)).not.toContain('소켓 룬');
    expect(html).not.toMatch(/undefined|NaN/);
  });

  it('도움말은 모두 비어 있지 않고, 합성 결과는 종류마다 ×개수를 보인다', () => {
    for (const key of Object.keys(HELP)) expect(helpHtml(key).replace(/<[^>]*>/g, '').length, key).toBeGreaterThan(10);
    const html = mergeResultHtml('룬', { used: 9, merges: 4, made: [{ id: 'a', tier: 3, level: 6, count: 2 }] }, (g) => `[${g.id}]`);
    expect(html).toContain('[a]');
    expect(html).toContain('×2');
    expect(itemModalHtml({ rank: 'T1', name: '이름', tier: '#fff', art: '' })).not.toMatch(/undefined|null/);
  });
});
