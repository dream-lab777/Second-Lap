// 5B 핫픽스 → 6B 리튜닝: 심연 자유 이동·코너 슬립·채굴 스냅(±10° 떨림 방지)·마우스 붓질 채굴, 6소켓 보드 맞바꾸기
import { describe, it, expect } from 'vitest';
import { defaultAbyss, cleanAbyss, applyAbyssHubCommand, addGem, swapAbyssSockets, socketGem } from '../../../src/core/abyss/abyssProfile.js';
import { swapSockets } from '../../../src/core/abyss/abyssSkillEngine.js';
import { AbyssState } from '../../../src/core/abyss/AbyssState.js';
import { TILE_CODES as T } from '../../../src/core/abyss/AbyssMap.js';
import { moveHero, aimHero, holdAttack, socketInRun, unsocketInRun, swapSocketsInRun, mergeGemInRun } from '../../../src/core/abyss/abyssCommands.js';
import { ABYSS_GEMS } from '../../../src/data/abyssSkills.js';
import { ABYSS_CONTROL } from '../../../src/data/abyssBalance.js';

const CX = 14;
const CY = 12;

/** 영웅 둘레 9×9를 암반으로 채운 뒤 open 칸만 판다 */
const arena = (open) => {
  const s = new AbyssState({ profile: cleanAbyss(defaultAbyss()), seed: 7 });
  for (let i = 0; i < 12; i++) s.spawnedChunks.add(i);
  s.monsters = [];
  s.objects = [];
  for (let y = CY - 4; y <= CY + 4; y++) for (let x = CX - 4; x <= CX + 4; x++) s.map.set(x, y, T.rock);
  for (const [x, y] of open) s.map.set(x, y, T.empty);
  s.drainEvents();
  return s;
};
const place = (s, x, y) => Object.assign(s.hero, { x, y, prevX: x, prevY: y });
const run = (s, n) => { for (let i = 0; i < n; i++) s.tick(); };
const hpAt = (s, x, y) => { const { c, i } = s.map._cell(x, y); return c.hp[i]; };
const column = (x, from, to) => Array.from({ length: to - from + 1 }, (_, k) => [x, from + k]);
const row = (y, from, to) => Array.from({ length: to - from + 1 }, (_, k) => [from + k, y]);

describe('이동 (6B): 즉시 정지 · 자유 360° · 열린 코너 슬립', () => {
  it('입력을 떼면 관성 없이 그 자리에 멈춘다', () => {
    const s = arena(column(CX, CY - 4, CY + 4));
    place(s, CX, CY - 2);
    s.applyCommand(moveHero(0, 1));
    run(s, 4);
    s.applyCommand(moveHero(0, 0));
    const y = s.hero.y;
    run(s, 5);
    expect(s.hero.y).toBe(y);
  });

  it('정면이 막혀도 살짝 대각선이면 벽을 타고 자연스럽게 미끄러진다 (옛 45% 차단 제거)', () => {
    const s = arena(row(CY, CX - 3, CX + 3));
    for (let x = CX - 4; x <= CX + 4; x++) s.map.set(x, CY + 1, T.wall); // 부서지지 않는 벽
    place(s, CX, CY);
    s.applyCommand(moveHero(0.3, 1));
    run(s, 10);
    expect(s.hero.x).toBeGreaterThan(CX + 0.15);
    expect(s.hero.y).toBeCloseTo(CY, 5);
  });

  it('넓은 곳에서는 칸 중심으로 당기지 않는다 (레일 정렬 제거)', () => {
    const open = [];
    for (let y = CY - 3; y <= CY + 3; y++) open.push(...row(y, CX - 3, CX + 3));
    const s = arena(open);
    place(s, CX + 0.3, CY - 2);
    s.applyCommand(moveHero(0, 1));
    run(s, 10);
    expect(s.hero.x).toBeCloseTo(CX + 0.3, 6);
    expect(s.hero.y).toBeGreaterThan(CY - 1);
  });

  it('1칸 굴 입구 모서리에 몸이 걸치면 열린 굴 쪽으로 가볍게 비켜 들어간다', () => {
    // 위 3줄은 넓게, CY부터 아래는 1칸 굴
    const s = arena([...row(CY - 3, CX - 2, CX + 2), ...row(CY - 2, CX - 2, CX + 2), ...row(CY - 1, CX - 2, CX + 2), ...column(CX, CY, CY + 4)]);
    place(s, CX + 0.35, CY - 2);
    s.applyCommand(moveHero(0, 1));
    run(s, 60);
    expect(s.hero.y).toBeGreaterThan(CY + 1); // 모서리에 걸리지 않고 굴로 들어갔다
    expect(Math.abs(s.hero.x - CX)).toBeLessThan(0.2); // 굴 안에서는 강제로 가운데에 붙이지 않는다
  });

  it('반대쪽으로 꺾는 입력에는 끼어들지 않는다', () => {
    const s = arena([...row(CY - 1, CX - 2, CX + 2), ...column(CX, CY, CY + 4)]);
    place(s, CX + 0.35, CY - 1);
    s.applyCommand(moveHero(0.6, 1)); // 오른쪽으로 꺾는 중 → 왼쪽 굴로 끌려가지 않는다
    run(s, 6);
    expect(s.hero.x).toBeGreaterThan(CX + 0.35);
  });
});

describe('채굴 타겟 (6B): 즉시 전환 · ±10° 경계 떨림 방지 · 마우스 붓질', () => {
  it('벽에 밀면 이동 방향 1칸 앞 암반을 miningTarget으로 노출한다', () => {
    const s = arena(column(CX, CY - 3, CY));
    place(s, CX, CY);
    expect(s.miningTarget).toBeNull();
    s.applyCommand(moveHero(0, 1));
    run(s, 2);
    expect(s.miningTarget).toEqual({ tx: CX, ty: CY + 1 });
  });

  it('손떨림(작은 각도 변화)에도 옆 돌을 치지 않고 같은 암반만 캔다', () => {
    const s = arena(column(CX, CY - 3, CY));
    place(s, CX, CY);
    const left = hpAt(s, CX - 1, CY + 1);
    const right = hpAt(s, CX + 1, CY + 1);
    for (let i = 0; i < 400 && s.map.isSolid(CX, CY + 1); i++) {
      s.applyCommand(moveHero(i % 2 ? 0.4 : -0.4, 1));
      s.tick();
      if (s.map.isSolid(CX, CY + 1)) expect(s.miningTarget).toEqual({ tx: CX, ty: CY + 1 });
    }
    expect(hpAt(s, CX - 1, CY + 1)).toBe(left);
    expect(hpAt(s, CX + 1, CY + 1)).toBe(right);
    expect(s.map.isSolid(CX, CY + 1)).toBe(false); // 가운데 암반만 부서졌다
  });

  it('방향을 틀면 곧바로 그쪽 암반으로 넘어가고, 입력을 떼면 놓는다 (옛 60° 고정 제거)', () => {
    const s = arena(column(CX, CY - 3, CY));
    place(s, CX, CY);
    s.applyCommand(moveHero(0, 1));
    run(s, 2);
    expect(s.miningTarget).toEqual({ tx: CX, ty: CY + 1 });
    s.applyCommand(moveHero(1, 0.75)); // 37° — 옛 규칙(60°)이면 아래 암반을 붙잡고 있었다
    s.tick();
    expect(s.miningTarget).toEqual({ tx: CX + 1, ty: CY });
    s.applyCommand(moveHero(0, 0));
    s.tick();
    expect(s.miningTarget).toBeNull();
  });

  it(`45° 대각선 경계에서는 ±${ABYSS_CONTROL.mineHysteresisDeg}° 안쪽으로 흔들려도 대상이 떨리지 않는다`, () => {
    const s = arena(column(CX, CY - 3, CY));
    place(s, CX, CY);
    s.applyCommand(moveHero(0, 1));
    run(s, 2);
    const deg = (d) => [Math.cos((d * Math.PI) / 180), Math.sin((d * Math.PI) / 180)];
    for (let i = 0; i < 10; i++) { // (아래 암반이 부서지기 전까지)
      s.applyCommand(moveHero(...deg(i % 2 ? 42 : 48))); // 아래(90°)와 오른쪽(0°) 경계를 오간다
      s.tick();
      expect(s.miningTarget).toEqual({ tx: CX, ty: CY + 1 });
    }
    s.applyCommand(moveHero(...deg(30))); // 경계를 분명히 넘으면 바로 바뀐다
    s.tick();
    expect(s.miningTarget).toEqual({ tx: CX + 1, ty: CY });
  });

  it('마우스를 누르고 있으면 이동과 상관없이 커서가 가리키는 인접 블록을 캔다 (옆으로 걸으며 위 벽 깎기)', () => {
    const s = arena(row(CY, CX - 4, CX + 4));
    place(s, CX - 2, CY);
    s.applyCommand(holdAttack(true));
    s.applyCommand(moveHero(1, 0));
    const hit = new Set();
    for (let i = 0; i < 30; i++) {
      const h = s.hero;
      s.applyCommand(aimHero(Math.round(h.x) - h.x, CY - 1 - h.y, true)); // 커서는 늘 바로 위 칸
      s.tick();
      if (s.miningTarget) hit.add(`${s.miningTarget.tx},${s.miningTarget.ty}`);
      expect(s.miningTarget?.ty).toBe(CY - 1);
    }
    expect(hit.size).toBeGreaterThanOrEqual(2); // 걸어가며 위쪽 여러 칸을 차례로 잡았다
    expect(hpAt(s, CX - 2, CY - 1)).toBeLessThan(s.map.maxHpOf(T.rock, CY - 1));
  });

  it('커서가 대각선 인접 블록을 가리키면 그 블록을 먼저 고른다', () => {
    const s = arena(row(CY, CX - 3, CX + 3));
    place(s, CX, CY);
    s.applyCommand(holdAttack(true));
    s.applyCommand(aimHero(1, -1, true));
    s.tick();
    expect(s.miningTarget).toEqual({ tx: CX + 1, ty: CY - 1 });
  });

  it('대상이 부서지면 다음 1칸 앞 암반으로 넘어간다', () => {
    const s = arena(column(CX, CY - 3, CY));
    place(s, CX, CY);
    s.applyCommand(moveHero(0, 1));
    for (let i = 0; i < 400 && s.map.isSolid(CX, CY + 1); i++) s.tick();
    expect(s.map.isSolid(CX, CY + 1)).toBe(false);
    run(s, 30);
    expect(s.miningTarget).toEqual({ tx: CX, ty: Math.round(s.hero.y) + 1 });
  });
});

// ── 6소켓 보드 ─────────────────────────────────────────

const activeIds = Object.keys(ABYSS_GEMS).filter((id) => ABYSS_GEMS[id].kind === 'active');
const supportIds = Object.keys(ABYSS_GEMS).filter((id) => ABYSS_GEMS[id].kind !== 'active');
const boardProfile = () => {
  const p = cleanAbyss({ ...defaultAbyss(), bestLevel: 15 }); // 6H: 6소켓이 모두 열린 상태
  p.gems = [];
  p.skillBoard.sockets = Array(6).fill(null);
  const a1 = addGem(p, activeIds[0]);
  const a2 = addGem(p, activeIds[1]);
  const s1 = addGem(p, supportIds[0]);
  p.skillBoard.sockets = [a1, s1, null, a2, null, null];
  return { p, a1, a2, s1 };
};

describe('6소켓 보드: 맞바꾸기(SWAP_ABYSS_SOCKETS)', () => {
  it('두 소켓의 젬을 맞바꾸고, 빈 소켓으로는 옮긴다', () => {
    const { p, a1, s1 } = boardProfile();
    let r = applyAbyssHubCommand(p, swapAbyssSockets(0, 1));
    expect(r.ok).toBe(true);
    expect(r.profile.skillBoard.sockets.slice(0, 2)).toEqual([s1, a1]);
    r = applyAbyssHubCommand(r.profile, swapAbyssSockets(1, 2));
    expect(r.profile.skillBoard.sockets.slice(0, 3)).toEqual([s1, null, a1]);
  });

  it('바꾼 뒤 액티브 두 개가 같은 쪽 3칸에 모이면 거부한다', () => {
    const { p } = boardProfile();
    const r = applyAbyssHubCommand(p, swapAbyssSockets(1, 3)); // a2가 1~3쪽으로
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/다른 쪽/);
    expect(swapSockets(p.skillBoard.sockets, p.gems, 0, 0).ok).toBe(false);
    expect(swapSockets(p.skillBoard.sockets, p.gems, 0, 9).ok).toBe(false);
  });

  it('이미 젬이 있는 소켓에 넣으면 교체되고, 액티브 3개째는 거부된다', () => {
    const { p, s1 } = boardProfile();
    const a3 = addGem(p, activeIds[2] ?? activeIds[0]);
    const r = applyAbyssHubCommand(p, socketGem(1, a3));
    expect(r.ok).toBe(false);
    const s2 = addGem(p, supportIds[1] ?? supportIds[0]);
    const ok = applyAbyssHubCommand(p, socketGem(1, s2));
    expect(ok.ok).toBe(true);
    expect(ok.profile.skillBoard.sockets[1]).toBe(s2);
    expect(ok.profile.skillBoard.sockets).not.toContain(s1);
  });

  it('탐사 중에도 끼우기·맞바꾸기·빼기·젬 합성이 되고 Q/E 스킬이 다시 계산된다', () => {
    const { p, a1, a2, s1 } = boardProfile();
    p.essence = 1000;
    const s = new AbyssState({ profile: p, seed: 3 });
    expect(s.skills.q?.gemId ?? s.links.q.active.id).toBe(activeIds[0]);
    expect(s.applyCommand(swapSocketsInRun(0, 3)).ok).toBe(true); // a1 ↔ a2
    expect(s.profile.skillBoard.sockets[0]).toBe(a2);
    expect(s.links.q.active.uid).toBe(a2);
    expect(s.applyCommand(unsocketInRun(3)).ok).toBe(true);
    expect(s.links.e).toBeNull();
    expect(s.applyCommand(socketInRun(4, a1)).ok).toBe(true);
    expect(s.links.e.active.uid).toBe(a1);
    const { id } = s.profile.gems.find((g) => g.uid === s1);
    expect(s.applyCommand(mergeGemInRun(id, 1)).ok).toBe(false); // 소켓에 낀 젬은 재료가 아니다
    for (let i = 0; i < 3; i++) addGem(s.profile, id);
    expect(s.applyCommand(mergeGemInRun(id, 1)).ok).toBe(true);
    expect(s.profile.gems.filter((g) => g.id === id).map((g) => g.tier).sort()).toEqual([1, 2]);
    expect(s.profile.essence).toBe(1000);
  });
});
