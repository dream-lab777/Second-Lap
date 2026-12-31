import { describe, it, expect, vi } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { parseManifest } from '../../src/view/assetLoader.js';
import { RUNE_SPRITE, GEM_SPRITE, TRINKET_SPRITE, CHARM_SPRITE, RUNEWORD_SPRITE, abyssGearSprite, gemSlot } from '../../src/view/runeArt.js';
import { dropSpriteName } from '../../src/view/dropArt.js';
import { HANDS, HELD } from '../../src/view/theme.js';
import { DismissStack, isBackdropClick, closeButton } from '../../src/view/overlayDismiss.js';
import { RUNES } from '../../src/data/runes.js';
import { ABYSS_GEMS } from '../../src/data/abyssSkills.js';
import { ABYSS_EQUIPMENT, ABYSS_EQUIPMENT_IDS } from '../../src/data/abyssEquipment.js';
import { RECIPES } from '../../src/data/forge.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { SAVE_VERSION } from '../../src/core/saveStorage.js';

const manifest = parseManifest(JSON.parse(readFileSync(new URL('../../public/assets/manifest.json', import.meta.url), 'utf8')));
const onDisk = (e) => existsSync(new URL(`../../public/assets/${e.url}`, import.meta.url));
const has = (group, name) => !!manifest[group][name] && onDisk(manifest[group][name]);

describe('6N 룬·젬·심연 장비 도트', () => {
  it('원정 룬 12종이 서로 다른 그림을 갖는다', () => {
    expect(Object.keys(RUNE_SPRITE).sort()).toEqual(Object.keys(RUNES).sort());
    expect(new Set(Object.values(RUNE_SPRITE)).size).toBe(12);
    for (const name of Object.values(RUNE_SPRITE)) expect(has('runes', name), name).toBe(true);
  });

  it('액티브 젬 10종은 gem_*, 보조 룬 16종은 sup_*에 1:1로 이어진다', () => {
    expect(Object.keys(GEM_SPRITE).sort()).toEqual(Object.keys(ABYSS_GEMS).sort());
    expect(new Set(Object.values(GEM_SPRITE)).size).toBe(26);
    for (const g of Object.values(ABYSS_GEMS)) {
      expect(GEM_SPRITE[g.id].startsWith(g.kind === 'active' ? 'gem_' : 'sup_'), g.id).toBe(true);
      expect(has('runes', GEM_SPRITE[g.id]), g.id).toBe(true);
    }
    expect(has('runes', RUNEWORD_SPRITE)).toBe(true);
  });

  it('심연 장비 27종: 방어구는 armor_*, 무기는 eq_*, 부적은 charm_*, 인챈트는 ench_*', () => {
    const ids = ABYSS_EQUIPMENT_IDS;
    expect(ids).toHaveLength(27);
    for (const id of ids) {
      const { slot } = ABYSS_EQUIPMENT[id];
      const name = abyssGearSprite(id);
      expect(name.startsWith({ weapon: 'eq_', charm: 'charm_', enchant: 'ench_', armor: 'armor_' }[slot]), id).toBe(true);
      expect(has({ weapon: 'weapons', armor: 'armors' }[slot] ?? 'trinkets', name), id).toBe(true);
      expect(dropSpriteName({ kind: 'equip', base: id, tier: 1 })).toBe(name);
    }
    expect(new Set(Object.values(TRINKET_SPRITE)).size).toBe(14);
  });

  it('원정 부적 10종도 charm_* 그림을 쓴다', () => {
    const charms = Object.values(RECIPES).filter((r) => r.kind === 'charm').map((r) => r.id);
    expect(Object.keys(CHARM_SPRITE).sort()).toEqual(charms.sort());
    for (const name of Object.values(CHARM_SPRITE)) expect(has('trinkets', name), name).toBe(true);
  });

  it('칸에는 등급 테두리 색과 모서리 배지가 붙는다', () => {
    const html = gemSlot('fireball', { tier: 3, level: 7 });
    expect(html).toContain('--tier:');
    expect(html).toContain('>T3<');
    expect(html).toContain('>Lv.7<');
  });

  it('세이브 버전은 그대로 7이다', () => expect(SAVE_VERSION).toBe(7));
});

describe('6N 무기 착용감', () => {
  const bases = Object.values(manifest.sprites).filter((s) => ['unitBase', 'abyssBase'].includes(s.role));

  it('빈손 몸통 9종에 대기·행동 손 자리와 손 크기가 있다', () => {
    expect(bases).toHaveLength(9);
    for (const s of bases) {
      const h = HANDS[s.name];
      for (const [x, y] of [h.idle, h.act]) {
        expect(x > 0 && x < s.frameWidth && y > 0 && y < s.frameHeight, s.name).toBe(true);
      }
      expect([3, 4]).toContain(h.fingers);
    }
  });

  it('무기 4종의 손잡이와 크기가 정해져 있고, 그림 20장은 손잡이 자리를 갖는다', () => {
    const range = { pickaxe: [0.62, 0.68], sword: [0.66, 0.72], hammer: [0.66, 0.74], mage: [0.64, 0.72] };
    for (const kind of Object.keys(WEAPONS)) {
      const [lo, hi] = range[kind];
      expect(HELD[kind].size, kind).toBeGreaterThanOrEqual(lo);
      expect(HELD[kind].size, kind).toBeLessThanOrEqual(hi);
      expect(HELD[kind].grip).toHaveLength(2);
    }
    expect(Object.keys(manifest.weapons).filter((n) => n.startsWith('eq_'))).toHaveLength(20);
    for (const [name, w] of Object.entries(manifest.weapons)) {
      // 손잡이는 그림의 왼쪽 아래에 있다
      expect(w.grip[0], name).toBeLessThan(0.5);
      expect(w.grip[1], name).toBeGreaterThan(0.5);
    }
  });
});

describe('6N 창 닫기', () => {
  const layer = (stack, key, opt = {}) => {
    const it = { open: true, close: vi.fn(() => { it.open = false; }) };
    stack.push({ key, close: it.close, closeOnEsc: true, isOpen: () => it.open, ...opt });
    return it;
  };

  it('ESC 한 번에 맨 위 창 하나만 닫힌다', () => {
    const stack = new DismissStack();
    const panel = layer(stack, 'panel');
    const picker = layer(stack, 'picker');
    expect(stack.escape()).toBe(true);
    expect([panel.open, picker.open]).toEqual([true, false]);
    expect(stack.escape()).toBe(true);
    expect(panel.open).toBe(false);
    expect(stack.escape()).toBe(false);
  });

  it('다른 길로 이미 닫힌 창은 건너뛰고, 같은 창을 다시 열면 맨 위로 온다', () => {
    const stack = new DismissStack();
    const a = layer(stack, 'a');
    const b = layer(stack, 'b');
    b.open = false;
    stack.escape();
    expect(a.open).toBe(false);
    const c = layer(stack, 'c');
    const d = layer(stack, 'd');
    const c2 = layer(stack, 'c');
    stack.escape();
    expect([c2.open, d.open, c.close.mock.calls.length]).toEqual([false, true, 0]);
  });

  it('유물 3택 1과 결과 창은 ESC로 닫히지 않고, 아래 창으로 넘어가지도 않는다', () => {
    const stack = new DismissStack();
    const under = layer(stack, 'under');
    const result = layer(stack, 'result', { closeOnEsc: false });
    expect(stack.escape()).toBe(true);
    expect([under.open, result.open]).toEqual([true, true]);
  });

  it('바깥 클릭은 백드롭에서 시작해 백드롭에서 끝난 누름만 센다', () => {
    const backdrop = {};
    const inside = {};
    expect(isBackdropClick(backdrop, backdrop, backdrop)).toBe(true);
    expect(isBackdropClick(inside, backdrop, inside)).toBe(false);
    expect(isBackdropClick(backdrop, backdrop, inside)).toBe(false); // 안에서 끌고 나옴
    expect(isBackdropClick(backdrop, backdrop, null)).toBe(false); // 창이 열리기 전에 시작한 누름
    expect(closeButton('data-x')).toContain('class="x-close"');
  });
});
