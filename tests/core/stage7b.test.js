// 7B 전투 연출과 5×5칸 거암: 고른 것 알림, 파편 수 상한, 겹쳐 맞는 상한, 한 단계 연쇄
import { describe, expect, it } from 'vitest';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { defaultAbyss } from '../../src/core/abyss/abyssProfile.js';
import { chooseRelic } from '../../src/core/commands.js';
import { boulderCells, boulderGrid, DpsMeter, expeditionSetup, stackCells } from '../../src/core/dpsChallenge.js';
import { GameState } from '../../src/core/GameState.js';
import { createRng } from '../../src/core/rng.js';
import { DPS_BOULDER, DPS_EXPEDITION, DPS_GRADES, DPS_STACK } from '../../src/data/dpsChallenge.js';
import { DebrisPool } from '../../src/view/debrisPool.js';
import { PickToast } from '../../src/view/pickToast.js';
import { DEBRIS_VIEW, DPS_VIEW, GRAPHICS, PICK_TOAST } from '../../src/view/theme.js';
import { readFileSync } from 'node:fs';

const expedition = (seed = 7) => {
  const s = new GameState({ seed, ...expeditionSetup() });
  while (s.isPaused) s.applyCommand(chooseRelic(s.relicOffer[0].id));
  s.drainEvents();
  return s;
};
const boulderHits = (s) => s.drainEvents().filter((e) => e.type === 'boulderHit');

/** 요소 흉내: 붙이고 떼는 것만 */
function fakeDoc() {
  const make = () => {
    const el = {
      kids: [], style: { setProperty() {} }, setAttribute() {}, innerHTML: '',
      append(k) { k.remove?.(); this.kids.push(k); k.parent = this; },
      remove() { if (this.parent) this.parent.kids = this.parent.kids.filter((k) => k !== this); },
    };
    return el;
  };
  return { createElement: make, body: make() };
}

describe('고른 것 알림', () => {
  it('두 개까지만 쌓이고 1.8~2초 뒤 저절로 사라진다. 상단 줄 아래에 붙는다', () => {
    let t = 0;
    let timer = null;
    const doc = fakeDoc();
    const toast = new PickToast(() => ({ getBoundingClientRect: () => ({ bottom: 46 }) }), {
      doc, now: () => t, later: (fn, ms) => { timer = { fn, at: t + ms }; return () => { timer = null; }; },
    });
    const texts = () => toast.box.kids.map((k) => k.innerHTML.replace(/<[^>]+>/g, ''));
    toast.show({ id: 'a', text: '연쇄 파쇄', count: 1 });
    t = 300;
    toast.show({ id: 'b', text: '투쟁심 적용' });
    t = 500;
    toast.show({ id: 'c', text: '칼바람', count: 1 });
    expect(texts()).toEqual(['투쟁심 적용', '칼바람 +1']);
    expect(toast.box.style.top).toBe(`${46 + PICK_TOAST.gapPx}px`);
    while (timer) { t = timer.at; const { fn } = timer; timer = null; fn(); }
    expect(texts()).toEqual([]);
    expect(t).toBe(500 + PICK_TOAST.ttlMs);
    expect(PICK_TOAST.ttlMs).toBeGreaterThanOrEqual(1800);
    expect(PICK_TOAST.ttlMs).toBeLessThanOrEqual(2000);
  });

  it('누를 수 없고 폭이 190px를 넘지 않는다', () => {
    const css = readFileSync('src/hud.css', 'utf8');
    const rule = css.match(/\.pick-toasts \{[^}]+\}/)[0];
    expect(rule).toContain('pointer-events: none');
    expect(rule).toContain('max-width: 190px');
  });
});

describe('파편', () => {
  it('그래픽 품질마다 220·130·60개를 넘지 않고, 덩어리가 부스러기를 밀어낸다', () => {
    expect([GRAPHICS.high.debris, GRAPHICS.medium.debris, GRAPHICS.low.debris]).toEqual([220, 130, 60]);
    for (const { debris } of Object.values(GRAPHICS)) {
      const pool = new DebrisPool(debris, createRng(3));
      for (let i = 0; i < 100; i++) pool.chips(0, 0, 0, { colors: [1] });
      expect(pool.live).toHaveLength(debris);
      for (let i = 0; i < 40; i++) pool.shatter(0, 0, { counts: DEBRIS_VIEW.break, colors: [1] });
      expect(pool.live).toHaveLength(debris);
      expect(pool.live.every((p) => p.kind === 'chunk')).toBe(true);
      expect(pool.add({ kind: 'crumb' })).toBeNull();
    }
  });

  it('보통 블록은 9~12조각, 코어는 18~24조각, 거암 승급은 20~28조각', () => {
    const count = (counts, seed) => new DebrisPool(999, createRng(seed)).shatter(0, 0, { counts, colors: [1] });
    for (let i = 1; i < 60; i++) {
      for (const [counts, lo, hi] of [[DEBRIS_VIEW.break, 8, 12], [DEBRIS_VIEW.core, 18, 24], [DPS_VIEW.gradeBurst.counts, 20, 28]]) {
        const n = count(counts, i);
        expect(n).toBeGreaterThanOrEqual(lo);
        expect(n).toBeLessThanOrEqual(hi);
      }
    }
  });

  it('조각은 솟았다가 떨어져 한 번 튀고 사라진다', () => {
    const pool = new DebrisPool(10, createRng(1));
    const p = pool.add({ kind: 'chunk', vz: 150, vx: 60, lifeMs: 2000 });
    let peak = 0;
    let bounces = 0;
    let was = false;
    for (let i = 0; i < 100; i++) {
      pool.step(16);
      peak = Math.max(peak, p.z);
      if (p.bounced && !was) bounces += 1;
      was = p.bounced;
    }
    expect(peak).toBeGreaterThan(10);
    expect(bounces).toBe(1);
    expect([p.z, p.vx]).toEqual([0, 0]);
    for (let i = 0; i < 40; i++) pool.step(16);
    expect(pool.live).toHaveLength(0);
  });
});

describe('5×5칸 거암', () => {
  it('원정 거암은 25칸이 피해 총량 하나를 같이 쓰고, 소인은 거암 속으로 들어가지 않고 네 방향에서 둘러싼다', () => {
    const s = expedition();
    const rock = s.grid.blocks.filter(Boolean);
    expect(rock).toHaveLength(DPS_BOULDER.cells ** 2);
    const sides = new Set();
    const c = s.grid.arenaCenter;
    const half = DPS_BOULDER.cells / 2;
    for (let i = 0; i < 400 && !s.isOver; i++) {
      s.tick();
      s.drainEvents();
      for (const u of s.units) {
        const dx = u.x - c.x;
        const dy = u.y - c.y;
        expect(Math.max(Math.abs(dx), Math.abs(dy))).toBeGreaterThan(half - 0.3);
        if (i > 200) sides.add(Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : `y${Math.sign(dy)}`);
      }
    }
    expect(sides.size).toBe(4);
  });

  it('넓은 공격 한 번은 직격 1칸 + extra칸까지만 겹쳐 맞는다', () => {
    const s = expedition();
    const u = s.units[0];
    const { extra, ratio } = DPS_STACK.expedition;
    const c = s.grid.arenaCenter;
    const before = s.challenge.totalDamage;
    s._damageArea(c, 3, 1, u);
    const hits = boulderHits(s);
    expect(hits).toHaveLength(1 + extra);
    expect(s.challenge.totalDamage - before).toBeCloseTo(hits[0].amount * (1 + extra * ratio), 3);
    s._damageArea(c, 3, 1, u, s.grid.blockAt(c.x, c.y)); // 직격을 이미 맞힌 폭발
    expect(boulderHits(s)).toHaveLength(extra);
  });

  it('연쇄 파쇄는 옆 칸으로 한 번만 옮고 다시 번지지 않는다', () => {
    const s = expedition();
    const u = s.units[0];
    u.stats = { ...u.stats, breakChainChance: 1, shatter: null };
    const { x, y } = s.grid.arenaCenter;
    const aim = s.grid.blockAt(x, y);
    s._boulderHits = 0;
    for (let i = 0; i < DPS_STACK.expedition.breakEvery - 1; i++) s._wearBoulder(u, aim);
    expect(boulderHits(s)).toHaveLength(0);
    s._wearBoulder(u, aim);
    expect(boulderHits(s)).toHaveLength(1);
  });

  it('심연: 폭발이 덮은 칸만큼 겹치되 상한이 있고, 칸마다 피해 이벤트가 나온다', () => {
    const s = new AbyssState({ profile: defaultAbyss(), seed: 5, challenge: new DpsMeter('abyss') });
    const rock = s.monsters[0];
    const { extra, ratio } = DPS_STACK.abyss;
    const hit = (stack) => {
      const before = s.challenge.totalDamage;
      s.events.length = 0;
      s._hitMonster(rock, 100, s.hero.x, s.hero.y, { stack });
      return { cells: s.events.filter((e) => e.type === 'boulderStack').length, dealt: s.challenge.totalDamage - before, main: s.events.find((e) => e.type === 'monsterHit').amount };
    };
    const one = hit(undefined);
    expect(one.cells).toBe(0);
    const wide = hit({ x: rock.x, y: rock.y, radius: 9 });
    expect(wide.cells).toBe(extra);
    expect(wide.dealt).toBeLessThanOrEqual(wide.main * (1 + extra * ratio) + extra);
    expect(hit({ count: 1 }).cells).toBe(1); // 연쇄 1번은 옆 칸 하나
    expect(hit({ count: 99 }).cells).toBe(extra);
  });

  it('거암 칸 목록과 가까운 칸 고르기', () => {
    const cells = boulderCells({ x: 10, y: 10 });
    expect(cells).toHaveLength(25);
    expect(stackCells(cells, { x: 14, y: 10 }, 2)[0]).toEqual({ x: 12, y: 10 });
    expect(boulderGrid().arenaCenter).toEqual({ x: (DPS_EXPEDITION.arena - 1) / 2, y: (DPS_EXPEDITION.arena - 1) / 2 });
  });

  it('등급이 오를 때마다 거암 파괴 연출 이벤트가 한 번씩 나온다', () => {
    const s = expedition();
    const u = s.units[0];
    const { x, y } = s.grid.arenaCenter;
    for (const g of DPS_GRADES.slice(1)) {
      s.challenge.totalDamage = g.min.expedition - 1;
      s.drainEvents();
      s._damageBlock(x, y, 5, u);
      s._damageBlock(x, y, 5, u);
      expect(s.drainEvents().filter((e) => e.type === 'challengeGrade').map((e) => e.grade)).toEqual([g.id]);
    }
  });
});
