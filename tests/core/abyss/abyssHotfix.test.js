// 5B 핫픽스: 심연 이동·채굴 스냅, 6소켓 보드 맞바꾸기
import { describe, it, expect } from 'vitest';
import { defaultAbyss, cleanAbyss, applyAbyssHubCommand, addGem, swapAbyssSockets, socketGem } from '../../../src/core/abyss/abyssProfile.js';
import { swapSockets } from '../../../src/core/abyss/abyssSkillEngine.js';
import { AbyssState } from '../../../src/core/abyss/AbyssState.js';
import { TILE_CODES as T } from '../../../src/core/abyss/AbyssMap.js';
import { moveHero, socketInRun, unsocketInRun, swapSocketsInRun, levelGemInRun } from '../../../src/core/abyss/abyssCommands.js';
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

describe('이동: 즉시 정지 · 벽 슬라이딩 억제 · 1칸 굴 중심 보정', () => {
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

  it('정면이 막혔을 때 살짝 대각선(부축 45% 미만)은 옆으로 미끄러지지 않는다', () => {
    const s = arena(row(CY, CX - 3, CX + 3));
    for (let x = CX - 4; x <= CX + 4; x++) s.map.set(x, CY + 1, T.wall); // 부서지지 않는 벽
    place(s, CX, CY);
    s.applyCommand(moveHero(0.3, 1));
    run(s, 10);
    expect(s.hero.x).toBe(CX);
  });

  it('부축이 45% 이상이면 의도한 꺾기로 보고 벽을 따라 움직인다', () => {
    const s = arena(row(CY, CX - 3, CX + 3));
    place(s, CX, CY);
    s.applyCommand(moveHero(0.7, 1));
    run(s, 10);
    expect(s.hero.x).toBeGreaterThan(CX + 0.3);
  });

  it('넓은 곳에서 1칸 굴로 들어갈 때 모서리에 걸리지 않고 중심으로 정렬된다', () => {
    // 위 3줄은 넓게, CY부터 아래는 1칸 굴
    const s = arena([...row(CY - 3, CX - 2, CX + 2), ...row(CY - 2, CX - 2, CX + 2), ...row(CY - 1, CX - 2, CX + 2), ...column(CX, CY, CY + 4)]);
    place(s, CX + 0.4, CY - 2);
    s.applyCommand(moveHero(0, 1));
    run(s, 60);
    expect(s.hero.y).toBeGreaterThan(CY + 1);
    expect(Math.abs(s.hero.x - CX)).toBeLessThan(0.02);
  });
});

describe('채굴 타겟 1칸 스냅과 유지', () => {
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

  it(`방향을 ${ABYSS_CONTROL.mineTurnDeg}° 넘게 돌리면 새 암반으로 바꾸고, 입력을 떼면 놓는다`, () => {
    const s = arena(column(CX, CY - 3, CY));
    place(s, CX, CY);
    s.applyCommand(moveHero(0, 1));
    run(s, 2);
    s.applyCommand(moveHero(1, 0));
    run(s, 2);
    expect(s.miningTarget).toEqual({ tx: CX + 1, ty: CY });
    s.applyCommand(moveHero(0, 0));
    s.tick();
    expect(s.miningTarget).toBeNull();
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
  const p = cleanAbyss(defaultAbyss());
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

  it('탐사 중에도 끼우기·맞바꾸기·빼기·젬 레벨업이 되고 Q/E 스킬이 다시 계산된다', () => {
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
    const before = s.profile.gems.find((g) => g.uid === s1).level;
    expect(s.applyCommand(levelGemInRun(s1)).ok).toBe(true);
    expect(s.profile.gems.find((g) => g.uid === s1).level).toBe(before + 1);
    expect(s.profile.essence).toBeLessThan(1000);
  });
});
