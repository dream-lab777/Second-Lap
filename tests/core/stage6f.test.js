// MVP 6F: PC 이동 방향 조준 · 단축키 배치 · 설정 저장 호환
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { defaultAbyss, cleanAbyss, addGem } from '../../src/core/abyss/abyssProfile.js';
import { moveHero, aimHero, holdAttack, castSkill, dash } from '../../src/core/abyss/abyssCommands.js';
import { keyAction, moveVector, attackKeyHeld, HoldSet, HELD_KEYS } from '../../src/core/abyss/keyInput.js';
import { SaveStorage, SAVE_VERSION, pcAimModeOf } from '../../src/core/saveStorage.js';
import { PC_AIM_MODES, TICK_MS } from '../../src/data/balance.js';
import { ABYSS_CONTROL } from '../../src/data/abyssBalance.js';
import { ABYSS_ACTION_KEYS, ABYSS_MOVE_KEYS, ABYSS_ATTACK_KEYS } from '../../src/data/abyssControls.js';

import { UI_VIEW } from '../../src/view/theme.js';

const D = Math.SQRT1_2;
const fakeBackend = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
};

/** 화염구를 Q에 낀 영웅을 빈 방 가운데에 세운다 */
function arena(aimMode) {
  const profile = cleanAbyss(defaultAbyss());
  addGem(profile, 'fireball', 1);
  profile.skillBoard.sockets[0] = profile.gems.find((g) => g.id === 'fireball').uid;
  const s = new AbyssState({ profile, seed: 7, aimMode });
  s.map.clearArea(Math.round(s.hero.x), 12, 5, 5);
  Object.assign(s.hero, { y: 12, prevY: 12 });
  s.monsters.length = 0;
  s._spawnMonsters = () => {};
  return s;
}
const tick = (s, n = 1) => s.update(TICK_MS * n);
const castAngle = (s) => s.drainEvents().find((e) => e.type === 'skillCast')?.angle;

describe('6F 이동 방향 조준 (facing)', () => {
  it('마우스 커서가 어디에 있든 스킬은 마지막 이동 방향으로 나간다', () => {
    for (const [mx, my] of [[1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1]]) {
      const s = arena('facing');
      s.applyCommand(moveHero(mx, my));
      tick(s);
      s.applyCommand(moveHero(0, 0));
      s.applyCommand(aimHero(-3 * mx - 1, -4 * my + 2, true)); // 커서는 엉뚱한 곳
      s.applyCommand(castSkill('q'));
      s.drainEvents();
      tick(s);
      expect(castAngle(s)).toBeCloseTo(Math.atan2(my, mx), 5);
    }
  });

  it('멈춰 서서 대시해도 바라보던 방향으로 나간다', () => {
    const s = arena('facing');
    s.applyCommand(moveHero(-1, 0));
    tick(s);
    s.applyCommand(moveHero(0, 0));
    s.applyCommand(aimHero(5, 5, true));
    s.applyCommand(dash());
    s.drainEvents();
    tick(s);
    expect(s.drainEvents().find((e) => e.type === 'dash')).toMatchObject({ dx: -1, dy: 0 });
  });

  it('바라보는 방향은 길이 1로 맞춰지고, 멈춰도 남는다', () => {
    const s = arena('facing');
    expect(s.facingDir).toEqual([0, 1]);
    s.applyCommand(moveHero(1, -1));
    tick(s);
    s.applyCommand(moveHero(0, 0));
    tick(s, 10);
    expect(s.facingDir[0]).toBeCloseTo(D);
    expect(s.facingDir[1]).toBeCloseTo(-D);
    expect(s.aimDir).toBe(s.facingDir);
  });

  it('대각선에서 두 키를 조금 어긋나게 떼도 대각선을 바라보고, 계속 누르면 그 축으로 바뀐다', () => {
    const s = arena('facing');
    s.applyCommand(moveHero(1, 1));
    tick(s);
    s.applyCommand(moveHero(1, 0)); // 한 키 먼저 뗌
    tick(s);
    s.applyCommand(moveHero(0, 0)); // 마저 뗌
    tick(s, 5);
    expect(s.facingDir[1]).toBeCloseTo(D);
    s.applyCommand(moveHero(1, 0));
    tick(s, Math.ceil(ABYSS_CONTROL.facingGraceMs / TICK_MS));
    expect(s.facingDir).toEqual([1, 0]);
    // 반대로 틀 때는 기다리지 않는다
    s.applyCommand(moveHero(-1, 0));
    expect(s.facingDir).toEqual([-1, 0]);
  });

  it('공격 키는 바라보는 쪽 암반을, 마우스를 누르면 커서 쪽 암반을 캔다', () => {
    const s = arena('facing');
    const x = Math.round(s.hero.x);
    s.hero.x = s.hero.prevX = x;
    s.map.set(x + 1, 12, 1);
    s.map.set(x - 1, 12, 1);
    s.applyCommand(moveHero(1, 0));
    s.applyCommand(moveHero(0, 0));
    s.applyCommand(holdAttack(true));
    tick(s);
    expect(s.miningTarget).toEqual({ tx: x + 1, ty: 12 });
    s.applyCommand(aimHero(-1, 0, true));
    tick(s);
    expect(s.miningTarget).toEqual({ tx: x - 1, ty: 12 });
    expect(s.aimDir).toEqual([1, 0]); // 스킬 방향은 그대로
    s.applyCommand(aimHero(...s.facingDir)); // 마우스를 뗌
    tick(s);
    expect(s.miningTarget).toEqual({ tx: x + 1, ty: 12 });
  });

  it('조이스틱(커서 없는 조준)은 각도 그대로 따른다', () => {
    const s = arena('facing');
    s.applyCommand(aimHero(0.3, 0.4));
    expect(s.aimDir[0]).toBeCloseTo(0.6);
    expect(s.aimDir[1]).toBeCloseTo(0.8);
  });
});

describe('6F 마우스 조준 (mouse)', () => {
  it('움직이는 방향과 상관없이 커서 쪽으로 스킬이 나간다', () => {
    const s = arena('mouse');
    s.applyCommand(moveHero(1, 0));
    s.applyCommand(aimHero(-3, -3, true));
    s.applyCommand(castSkill('q'));
    s.drainEvents();
    tick(s);
    expect(castAngle(s)).toBeCloseTo(Math.atan2(-1, -1), 5);
  });

  it('설정은 기본 facing이고, 저장·내보내기·불러오기에서 v5 그대로 남는다', () => {
    for (const bad of [undefined, null, {}, { pcAimMode: 'auto' }, { pcAimMode: 1 }]) expect(pcAimModeOf(bad)).toBe('facing');
    for (const id of PC_AIM_MODES) expect(pcAimModeOf({ pcAimMode: id })).toBe(id);
    expect(SAVE_VERSION).toBe(5);
    const save = new SaveStorage(fakeBackend());
    save.set('settings', { muted: true, pcAimMode: 'mouse' });
    const other = new SaveStorage(fakeBackend());
    expect(other.importText(save.exportText()).ok).toBe(true);
    expect(other.get('settings')).toEqual({ muted: true, pcAimMode: 'mouse' });
    expect(pcAimModeOf(other.get('settings'))).toBe('mouse');
  });
});

describe('6F 단축키', () => {
  it('Q/Z, E/X, Shift/C가 같은 동작이고 Space·J는 공격이다', () => {
    expect(['Q', 'Z', 'E', 'X', 'SHIFT', 'C'].map(keyAction)).toEqual(['q', 'q', 'e', 'e', 'dash', 'dash']);
    expect(keyAction('SPACE')).toBeNull(); // 예전 대시 키
    for (const k of ['SPACE', 'J']) expect(attackKeyHeld((n) => n === k)).toBe(true);
    expect(attackKeyHeld((n) => n === 'C')).toBe(false);
  });

  it('방향키와 WASD가 같은 이동이고, 섞어 눌러도 두 배가 되지 않는다', () => {
    const v = (...down) => moveVector((n) => down.includes(n));
    expect(v('UP')).toEqual(v('W'));
    expect(v('LEFT')).toEqual([-1, 0]);
    expect(v('RIGHT', 'DOWN')).toEqual([1, 1]);
    expect(v('D', 'RIGHT')).toEqual([1, 0]);
    expect(v('A', 'RIGHT')).toEqual([0, 0]);
  });

  it('한 키가 두 동작에 묶여 있지 않다', () => {
    const all = [...HELD_KEYS, ...Object.values(ABYSS_ACTION_KEYS).flat()];
    expect(new Set(all).size).toBe(all.length);
    expect(HELD_KEYS).toHaveLength(Object.values(ABYSS_MOVE_KEYS).flat().length + ABYSS_ATTACK_KEYS.length);
  });

  it('마우스와 키보드로 같이 누르다 하나를 떼도 공격이 이어진다', () => {
    const h = new HoldSet();
    expect(h.set('key', true)).toBe(true);
    expect(h.set('mouse', true)).toBe(false);
    expect(h.set('key', false)).toBe(false);
    expect(h.held).toBe(true);
    expect(h.clear()).toBe(true);
    expect(h.held).toBe(false);
  });
});

describe('6F PC 3단 화면', () => {
  it('스크립트가 3단으로 그리는 폭과 lobby.css의 미디어 쿼리가 같다', () => {
    expect(readFileSync('src/lobby.css', 'utf8')).toContain(`@media (min-width: ${UI_VIEW.wideMinPx}px)`);
  });
});
