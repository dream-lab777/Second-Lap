// MVP 6A: 심연 6소켓 스킬 확장팩 (액티브 10 · 보조 16 · 숨은 룬워드 12) + 원정 영웅 호환
import { describe, it, expect } from 'vitest';
import { defaultAbyss, cleanAbyss, addGem, heroStats } from '../../../src/core/abyss/abyssProfile.js';
import { buildSkills, buildSkill, resolveLinks, findRuneword, supportApplies } from '../../../src/core/abyss/abyssSkillEngine.js';
import { clearFlightPath } from '../../../src/core/abyss/abyssSkillActions.js';
import { AbyssState } from '../../../src/core/abyss/AbyssState.js';
import { TILE_CODES as T, FOG } from '../../../src/core/abyss/AbyssMap.js';
import { castSkill, aimHero, holdAutoCast } from '../../../src/core/abyss/abyssCommands.js';
import { buildAbyssHero } from '../../../src/core/abyssHero.js';
import { GameState } from '../../../src/core/GameState.js';
import { summonAbyssHero } from '../../../src/core/commands.js';
import { SAVE_VERSION } from '../../../src/core/saveStorage.js';
import {
  ABYSS_GEMS, SKILL_RUNEWORDS, ABYSS_SKILL_LIMITS, ACTIVE_6A_IDS, RARE_SUPPORT_6A_IDS, COMMON_SUPPORT_6A_IDS,
  ACTIVE_GEM_IDS, SKILL_TAG_NAMES,
} from '../../../src/data/abyssSkills.js';
import { ABYSS_CLASSES } from '../../../src/data/abyssClasses.js';
import { ABYSS_MONSTERS, ABYSS_BOSSES } from '../../../src/data/abyssMonsters.js';
import { ABYSS_HERO_SUMMON } from '../../../src/data/abyssPets.js';
import { ABYSS_DROPS } from '../../../src/data/abyssBalance.js';

const CX = 14;
const CY = 12;
const DUMMY = { ...ABYSS_MONSTERS.oreSlime, speed: 0, damage: 0, baseCaptureRate: 0 };
const ALL_GEMS = Object.keys(ABYSS_GEMS);
const NEW_IDS = ALL_GEMS.filter((id) => ABYSS_GEMS[id].since === 6);

/** 보드에 젬을 꽂은 프로필 (null은 빈 소켓) */
function boardProfile(ids, edit = null) {
  const p = cleanAbyss(defaultAbyss());
  p.gems = [];
  p.nextGemId = 1;
  p.skillBoard.sockets = [0, 1, 2, 3, 4, 5].map((i) => (ids[i] ? addGem(p, ids[i]) : null));
  if (edit) edit(p);
  return cleanAbyss(p);
}

/** 영웅 둘레 (2rx+1)×(2ry+1)를 비운 방. 바깥 한 줄은 암반 */
function room(ids, { rx = 7, ry = 6, edit = null } = {}) {
  const s = new AbyssState({ profile: boardProfile(ids, edit), seed: 7 });
  for (let i = 0; i < 12; i++) s.spawnedChunks.add(i);
  s.monsters = [];
  s.objects = [];
  for (let y = CY - ry - 1; y <= CY + ry + 1; y++) {
    for (let x = CX - rx - 1; x <= CX + rx + 1; x++) {
      const edge = Math.abs(x - CX) > rx || Math.abs(y - CY) > ry;
      s.map.set(x, y, edge ? T.rock : T.empty);
    }
  }
  Object.assign(s.hero, { x: CX, y: CY, prevX: CX, prevY: CY });
  s.map.fogAt = () => FOG.VISIBLE; // 시험에서는 모두 보인다
  s.drainEvents();
  return s;
}
const mon = (s, x, y, hp = 500) => s._addMonster(DUMMY, x, y, { hp, maxHp: hp });
const run = (s, n) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    s.tick();
    out.push(...s.drainEvents());
  }
  return out;
};
const cast = (s, slot = 'q', ticks = 1) => {
  s.applyCommand(castSkill(slot));
  return run(s, ticks);
};
const of = (events, type) => events.filter((e) => e.type === type);

// ── 데이터 ─────────────────────────────────────────────

describe('6A 데이터: 액티브 10 · 보조 16 · 룬워드 12', () => {
  it('젬 수와 새 젬 14종', () => {
    const active = ALL_GEMS.filter((id) => ABYSS_GEMS[id].kind === 'active');
    const support = ALL_GEMS.filter((id) => ABYSS_GEMS[id].kind === 'support');
    expect(active).toHaveLength(10);
    expect(support).toHaveLength(16);
    expect(NEW_IDS).toHaveLength(14);
    expect(ACTIVE_6A_IDS).toEqual(['weaponClone', 'flickerStrike', 'weaponThrow', 'orbitSaw', 'chainLightning', 'meteorDrop']);
    expect(COMMON_SUPPORT_6A_IDS).toEqual(['novaCast', 'vortexPull']);
    expect(RARE_SUPPORT_6A_IDS).toHaveLength(6);
    // 얕은 곳 기본 드롭 목록에는 확장팩 젬이 섞이지 않는다
    expect(ACTIVE_GEM_IDS.some((id) => NEW_IDS.includes(id))).toBe(false);
  });

  it('룬워드 17종(6H에서 +5)은 모두 액티브 1 + 보조 2이고 태그 이름이 있다', () => {
    const rws = Object.values(SKILL_RUNEWORDS);
    expect(rws).toHaveLength(17);
    for (const rw of rws) {
      expect(ABYSS_GEMS[rw.active].kind).toBe('active');
      expect(rw.supports).toHaveLength(2);
      for (const id of rw.supports) expect(ABYSS_GEMS[id].kind).toBe('support');
    }
    for (const id of ALL_GEMS) for (const t of ABYSS_GEMS[id].tags ?? []) expect(SKILL_TAG_NAMES[t]).toBeTruthy();
  });

  it('새 젬 id는 정리·JSON 왕복 뒤에도 남는다 (모르는 id만 빠진다)', () => {
    expect(SAVE_VERSION).toBe(6);
    const p = boardProfile(['weaponClone', 'autoTrigger', 'extraSummon', 'chainLightning', 'chainBounce', 'echo']);
    p.gems.push({ uid: 99, id: 'notAGem', level: 1 });
    const back = cleanAbyss(JSON.parse(JSON.stringify(p)));
    expect(back.gems.map((g) => g.id)).toEqual(['weaponClone', 'autoTrigger', 'extraSummon', 'chainLightning', 'chainBounce', 'echo']);
    expect(back.skillBoard.sockets.filter((u) => u != null)).toHaveLength(6);
    // 5C까지의 세이브(새 젬 없음)는 그대로
    const old = cleanAbyss(defaultAbyss());
    expect(cleanAbyss(JSON.parse(JSON.stringify(old)))).toEqual(old);
  });
});

// ── 룬워드 ─────────────────────────────────────────────

describe('숨은 룬워드 발동', () => {
  const stats = heroStats(cleanAbyss(defaultAbyss()));
  const gem = (uid, id) => ({ uid, id, level: 1 });

  it('전부 한 링크에서 깨어난다', () => {
    for (const rw of Object.values(SKILL_RUNEWORDS)) {
      const gems = [gem(1, rw.active), gem(2, rw.supports[0]), gem(3, rw.supports[1])];
      const built = buildSkills([1, 2, 3, null, null, null], gems, ABYSS_CLASSES.novice, stats);
      expect(built.q.runeword).toBe(rw.id);
      expect(built.q.name).toBe(rw.name);
      expect(findRuneword(rw.active, rw.supports)).toBe(rw);
    }
  });

  it('Q/E 3+3 분할로 두 룬워드가 동시에 깨어난다 (모든 룬워드를 짝지어)', () => {
    const list = Object.values(SKILL_RUNEWORDS);
    // 같은 액티브를 쓰는 룬워드끼리는 짝을 짓지 않는다 (액티브는 2개까지이고 서로 달라야 보기 좋다)
    const pairs = [];
    const left = [...list];
    while (left.length) {
      const a = left.shift();
      const i = left.findIndex((b) => b.active !== a.active);
      pairs.push([a, i < 0 ? list.find((b) => b.active !== a.active) : left.splice(i, 1)[0]]);
    }
    expect(pairs.length).toBeGreaterThanOrEqual(9);
    for (const [a, b] of pairs) {
      const ids = [a.active, ...a.supports, b.active, ...b.supports];
      const gems = ids.map((id, i) => gem(i + 1, id));
      const built = buildSkills([1, 2, 3, 4, 5, 6], gems, ABYSS_CLASSES.novice, stats);
      expect(built.links.mode).toBe(2);
      expect(built.q.runeword).toBe(a.id);
      expect(built.e.runeword).toBe(b.id);
    }
  });

  it('효과가 없는 보조 룬도 룬워드 조합에는 센다 (유령 검무: 분신 + 귀환)', () => {
    expect(supportApplies('returnBoomerang', 'weaponClone')).toBe(false);
    const gems = [gem(1, 'weaponClone'), gem(2, 'chainBounce'), gem(3, 'returnBoomerang')];
    const sk = buildSkills([1, 2, 3, null, null, null], gems, ABYSS_CLASSES.novice, stats).q;
    expect(sk.runeword).toBe('phantomDance');
    expect(sk.seeker).toBe(true);
    expect(sk.inert).toEqual([3]);
    expect(sk.boomerang).toBe(0);
  });
});

// ── 직업 태그 패시브 ───────────────────────────────────

describe('전직 태그 패시브가 새 액티브 6종에도 붙는다', () => {
  const stats = heroStats(cleanAbyss(defaultAbyss()));
  const solo = (id, cls) => buildSkill(resolveLinks([1, null, null, null, null, null], [{ uid: 1, id, level: 1 }]).q, ABYSS_CLASSES[cls], stats);

  it('기사 [근접]: 점멸 난타에 보호막', () => {
    expect(solo('flickerStrike', 'knight').shield).toBeGreaterThan(0);
    expect(solo('weaponClone', 'knight').shield).toBe(0);
  });

  it('대마법사 [투사체/마법]: 투척·번개·운석 투사체 +1, 재사용 대기 -15%', () => {
    for (const id of ['weaponThrow', 'chainLightning', 'meteorDrop']) {
      const a = solo(id, 'archmage');
      const n = solo(id, 'novice');
      expect(a.projectiles).toBe(n.projectiles + 1);
      expect(a.cooldownMs).toBe(Math.round(n.cooldownMs * 0.85));
    }
  });

  it('대지파괴자 [범위/지진]: 톱날·운석 타일 반경 +1', () => {
    for (const id of ['orbitSaw', 'meteorDrop']) expect(solo(id, 'earthshaker').blockRadius).toBe(solo(id, 'novice').blockRadius + 1);
  });

  it('공허파괴자 [*]: 6종 모두 피해 +25%', () => {
    for (const id of ACTIVE_6A_IDS) expect(solo(id, 'voidbreaker').damage).toBeCloseTo(solo(id, 'novice').damage * 1.25);
  });
});

// ── 액티브 6종 ─────────────────────────────────────────

describe('무기 분신술', () => {
  it('분신 2자루가 4칸 안 적을 쫓아 치고, 적이 없으면 암반을 캔다. 7초 뒤 사라진다', () => {
    const s = room(['weaponClone'], { rx: 3, ry: 3 });
    const m = mon(s, CX + 3, CY);
    const ev = cast(s, 'q', 30);
    expect(of(ev, 'summonSpawn')[0]).toMatchObject({ kind: 'clone', count: 2 });
    expect(s.summons.filter((x) => x.kind === 'clone')).toHaveLength(2);
    expect(m.hp).toBeLessThan(500);
    expect(of(ev, 'summonHit').length).toBeGreaterThanOrEqual(3);
    m.hp = 0;
    s._killMonster(m);
    const tiles = run(s, 30);
    expect(of(tiles, 'tileHit').length + of(tiles, 'tileBroken').length).toBeGreaterThan(0);
    run(s, 100);
    expect(s.summons).toHaveLength(0);
  });

  it('[무기] 스킬은 장착 무기 도트·희귀도를 따른다 (미장착이면 곡괭이)', () => {
    const bare = room(['weaponClone']);
    expect(bare.skills.q.art).toEqual({ base: null, tier: 0 });
    const armed = room(['weaponClone'], {
      edit: (p) => {
        p.equipment.inventory.push({ uid: 1, base: 'voidEdge', slot: 'weapon', tier: 4, depth: 0, stats: { atk: 5 }, affixes: {}, locked: false });
        p.equipment.weapon = 1;
        p.nextEquipId = 2;
      },
    });
    expect(armed.skills.q.art).toEqual({ base: 'voidEdge', tier: 4 });
    const ev = cast(armed);
    expect(of(ev, 'summonSpawn')[0].art).toEqual({ base: 'voidEdge', tier: 4 });
    expect(room(['chainLightning']).skills.q.art).toBeNull();
  });
});

describe('점멸 난타', () => {
  it('한 방에 쓰러뜨리면 0.08초 간격으로 연쇄하고, 1회 시전당 12연쇄(13타)가 상한이다', () => {
    const stats = heroStats(cleanAbyss(defaultAbyss()));
    const gems = [{ uid: 1, id: 'flickerStrike', level: 1 }, { uid: 2, id: 'chainHop', level: 1 }, { uid: 3, id: 'chainHop', level: 1 }];
    const sk = buildSkills([1, 2, 3, null, null, null], gems, ABYSS_CLASSES.novice, stats).q;
    expect(sk.chains).toBe(ABYSS_SKILL_LIMITS.maxFlickerChain); // 5 + 4 + 4 = 13 → 12

    const s = room(['flickerStrike', 'chainHop', 'chainHop']);
    for (let i = 0; i < 18; i++) mon(s, CX - 5 + (i % 6) * 2, CY - 4 + Math.floor(i / 6) * 4, 1);
    const ev = cast(s, 'q', 40);
    const flicks = of(ev, 'flicker');
    expect(flicks).toHaveLength(13);
    // 13타가 평균 0.08초 간격으로 (틱 50ms에 맞춰) 약 1초 안에 끝난다
    expect(s.timeMs).toBeGreaterThan(12 * 80);
    expect(s._hitsSolid(s.hero.x, s.hero.y, s.hero.radius)).toBe(false);
    // 연쇄 간격: 한 틱(50ms)에 하나 이상 몰리지 않는다
    expect(flicks.map((f) => f.n)).toEqual(Array.from({ length: 13 }, (_, i) => i + 1));
  });

  it('부술 수 없는 벽(보스방 테두리·차원 석실 벽) 너머로는 건너뛰지 않는다', () => {
    const s = room(['flickerStrike']);
    for (let y = CY - 7; y <= CY + 7; y++) s.map.set(CX + 2, y, T.wall);
    const m = mon(s, CX + 4, CY, 1);
    const ev = cast(s, 'q', 4);
    expect(of(ev, 'flicker')).toHaveLength(0);
    expect(s.hero.x).toBeLessThan(CX + 2);
    expect(m.dead).toBeFalsy();
    expect(clearFlightPath(s, CX, CY, CX + 4, CY)).toBe(false);
    expect(clearFlightPath(s, CX, CY, CX + 1, CY + 3)).toBe(true);
  });

  it('드러난 암반은 부순 뒤 그 칸에 착지한다 (끼임 없음)', () => {
    const s = room(['flickerStrike'], { rx: 2, ry: 2 });
    s.map.set(CX + 3, CY, T.dirt ?? T.rock);
    s.map.damage(CX + 3, CY, s.map.hpAt(CX + 3, CY) - 0.5); // 한 방이면 부서진다
    const ev = cast(s, 'q', 2);
    expect(of(ev, 'flicker').length).toBeGreaterThanOrEqual(1);
    expect(s._hitsSolid(s.hero.x, s.hero.y, s.hero.radius)).toBe(false);
  });
});

describe('무기 투척', () => {
  it('2번 관통하고 끝점에서 0.35초 제자리 회전하며 더 친다', () => {
    const s = room(['weaponThrow']);
    s.applyCommand(aimHero(1, 0));
    const a = mon(s, CX + 2, CY);
    const b = mon(s, CX + 4, CY);
    const end = mon(s, CX + 6.5, CY + 0.9); // 날아가는 길에는 안 닿고 끝점 회전에만 닿는다
    const ev = cast(s, 'q', 30);
    expect(a.hp).toBeLessThan(500);
    expect(b.hp).toBeLessThan(500);
    expect(of(ev, 'throwSpin')).toHaveLength(1);
    // 끝점 몬스터는 관통 마지막 타 + 회전 타격으로 여러 번 맞는다
    expect(of(ev, 'monsterHit').filter((e) => e.uid === end.uid).length).toBeGreaterThanOrEqual(2);
    expect(of(ev, 'throwSpin')[0].x).toBeGreaterThan(CX + 6);
    expect(s.projectiles).toHaveLength(0);
  });
});

describe('회전 톱날', () => {
  it('둘레 1.9칸을 도는 칼날 2개가 닿는 적을 연타한다', () => {
    const s = room(['orbitSaw']);
    const m = mon(s, CX + 1.9, CY);
    const ev = cast(s, 'q', 40);
    const saws = s.summons.filter((x) => x.kind === 'saw');
    expect(saws).toHaveLength(2);
    for (const w of saws) expect(Math.hypot(w.x - s.hero.x, w.y - s.hero.y)).toBeCloseTo(1.9, 5);
    expect(of(ev, 'monsterHit').filter((e) => e.uid === m.uid).length).toBeGreaterThanOrEqual(2);
  });
});

describe('연쇄 번개', () => {
  it('적을 타고 지그재그로 튀고, 감전된 적은 받는 피해 +15%', () => {
    const s = room(['chainLightning']);
    s.applyCommand(aimHero(1, 0));
    const ms = [mon(s, CX + 3, CY), mon(s, CX + 5, CY + 1), mon(s, CX + 6, CY - 2), mon(s, CX + 3, CY - 3)];
    const ev = cast(s, 'q', 1);
    const bolt = of(ev, 'lightning')[0];
    expect(bolt.points.length).toBe(5); // 영웅 + 4마리
    for (const m of ms) expect(m.hp).toBeLessThan(500);
    const hits = of(ev, 'monsterHit').filter((e) => !e.proc); // 6B 번개 속성 전격(proc)은 따로 센다
    expect(hits).toHaveLength(4);
    // 감전 확인: 같은 피해를 다시 주면 15% 더 들어간다 (빙결은 피해 배율이 없는 속성이라 그대로 비교)
    const before = ms[0].hp;
    s._hitMonster(ms[0], 100, CX, CY, { element: 'ice' });
    expect(before - ms[0].hp).toBe(115);
    const fresh = mon(s, CX - 3, CY);
    s._hitMonster(fresh, 100, CX, CY, { element: 'ice' });
    expect(500 - fresh.hp).toBe(100);
  });
});

describe('운석 낙하', () => {
  it('0.45초 예고 뒤 반경 2.6칸 강타, 2초 동안 화염 장판', () => {
    const s = room(['meteorDrop']);
    s.applyCommand(aimHero(1, 0));
    const m = mon(s, CX + 4, CY);
    const near = mon(s, CX + 4, CY + 2);
    const first = cast(s, 'q', 1);
    expect(of(first, 'meteorWarn')).toHaveLength(1);
    expect(m.hp).toBe(500);
    const later = run(s, 9);
    expect(of(later, 'meteorImpact')).toHaveLength(1);
    expect(m.hp).toBeLessThan(500);
    expect(near.hp).toBeLessThan(500);
    expect(s.fields).toHaveLength(1);
    const hpAfterImpact = m.hp;
    run(s, 20);
    expect(m.hp).toBeLessThan(hpAfterImpact); // 장판 피해
    run(s, 30);
    expect(s.fields).toHaveLength(0);
  });
});

// ── 보조 룬 8종 ────────────────────────────────────────

describe('보조 룬 8종', () => {
  it('노바 발사: 화염구가 360° 6방향 (다중 투사체와 합산하면 8)', () => {
    const s = room(['fireball', 'novaCast']);
    cast(s, 'q', 0);
    s.tick();
    expect(s.projectiles.filter((p) => p.owner === 'hero')).toHaveLength(6);
    const s2 = room(['fireball', 'novaCast', 'multiProjectile']);
    s2.applyCommand(castSkill('q'));
    s2.tick();
    expect(s2.projectiles.filter((p) => p.owner === 'hero')).toHaveLength(8);
    expect(s2.projectiles[0].damage).toBeCloseTo(s2.skills.q.damage * 0.85);
  });

  it('분리: 처음 맞힌 자리에서 2갈래, 갈라진 탄은 다시 갈라지지 않는다', () => {
    const s = room(['weaponThrow', 'forkSplit']);
    s.applyCommand(aimHero(1, 0));
    mon(s, CX + 2, CY);
    for (let i = 0; i < 6; i++) mon(s, CX + 3 + i * 0.5, CY + (i % 2 ? 1.5 : -1.5));
    const ev = cast(s, 'q', 25);
    expect(of(ev, 'fork')).toHaveLength(1);
  });

  it('귀환: 끝에서 영웅 쪽으로 돌아오며 한 번 더 친다 (80%)', () => {
    const s = room(['fireball', 'returnBoomerang']);
    s.applyCommand(aimHero(1, 0));
    const m = mon(s, CX + 3, CY);
    const ev = cast(s, 'q', 40);
    expect(of(ev, 'boomerang')).toHaveLength(1);
    const hits = of(ev, 'monsterHit').filter((e) => e.uid === m.uid && !e.dot);
    expect(hits.length).toBeGreaterThanOrEqual(2);
    expect(s.projectiles).toHaveLength(0);
  });

  it('추가 소환: 분신 +2, 지속 +25%', () => {
    const s = room(['weaponClone', 'extraSummon']);
    expect(s.skills.q.count).toBe(4);
    expect(s.skills.q.durationMs).toBe(Math.round(7000 * 1.25));
    cast(s);
    expect(s.summons).toHaveLength(4);
  });

  it('연쇄 도약: 점멸 연쇄 +4·반경 +2, 다른 근접 스킬은 2칸 앞으로 돌진', () => {
    const f = room(['flickerStrike', 'chainHop']).skills.q;
    expect(f.chains).toBe(9);
    expect(f.seekRadius).toBe(8);
    const s = room(['heavyStrike', 'chainHop']);
    s.applyCommand(aimHero(1, 0));
    const ev = cast(s, 'q', 1);
    expect(of(ev, 'lunge')).toHaveLength(1);
    expect(s.hero.x).toBeCloseTo(CX + 2, 1);
  });

  it('자동 영창: 재사용 대기마다 저절로 시전하고, 창이 열리거나 상점·차원 이동 직후에는 멈춘다', () => {
    const s = room(['earthSlam', 'autoTrigger']);
    expect(s.skills.q.autoCast).toBe(true);
    expect(s.skills.q.cooldownMs).toBe(Math.round(5000 * 1.15));
    let ev = run(s, 2);
    expect(of(ev, 'skillCast')).toHaveLength(1);
    expect(of(ev, 'skillCast')[0].auto).toBe(true);
    s.hero.skillCd.q = 0;
    s.applyCommand(holdAutoCast(true));
    expect(of(run(s, 3), 'skillCast')).toHaveLength(0);
    s.applyCommand(holdAutoCast(false));
    s.warpMs = 500; // 차원 포탈 출입 직후
    expect(of(run(s, 3), 'skillCast')).toHaveLength(0);
    s.warpMs = 0;
    s.shop = { id: 'x' };
    expect(s.autoCastPaused).toBe(true);
    s.shop = null;
    ev = run(s, 1);
    expect(of(ev, 'skillCast')).toHaveLength(1);
  });

  it('파쇄 충격: 한 방에 쓰러뜨리면 둘레 1.5칸 연쇄 폭발 (폭발로 쓰러진 것은 다시 터지지 않는다)', () => {
    const s = room(['earthSlam', 'shatterBlast']);
    const a = mon(s, CX + 1, CY, 1);
    const b = mon(s, CX + 2.6, CY, 500); // 대지 강타(2.2칸) 밖, a 자리 파쇄 폭발(1.5칸) 안
    const ev = cast(s, 'q', 1);
    expect(a.dead).toBe(true);
    expect(of(ev, 'shatter')).toHaveLength(1);
    expect(b.hp).toBeLessThan(500);
  });

  it('흡인 소용돌이: 맞은 자리 3칸 안 몬스터를 끌어당기고 30% 둔화', () => {
    const s = room(['heavyStrike', 'vortexPull']);
    s.applyCommand(aimHero(1, 0));
    const m = mon(s, CX + 2.4, CY, 5000);
    const ev = cast(s, 'q', 1);
    expect(of(ev, 'vortex')).toHaveLength(1);
    expect(m.x).toBeLessThan(CX + 2.4);
    expect(m.slowMul).toBeCloseTo(0.7);
  });
});

// ── 안전 상한 ──────────────────────────────────────────

describe('성능 안전 상한', () => {
  it('영웅 쪽 투사체는 동시에 48개까지', () => {
    const s = room(['fireball']);
    for (let i = 0; i < 60; i++) {
      s._spawnHeroProjectile({ x: CX, y: CY, angle: i, speed: 0.01, range: 9, damage: 1, blockDamage: 0, pierce: 0, explodeRadius: 0, chain: 0, radius: 0.1 });
    }
    expect(s.heroProjectileCount()).toBe(ABYSS_SKILL_LIMITS.maxHeroProjectiles);
    expect(s.droppedShots).toBe(12);
  });

  it('분신 + 톱날은 합쳐서 8개까지 (넘치면 오래된 것부터 사라진다)', () => {
    const s = room(['weaponClone', 'extraSummon', null, 'orbitSaw', 'extraSummon']);
    cast(s, 'q', 1);
    cast(s, 'e', 1);
    expect(s.summons).toHaveLength(ABYSS_SKILL_LIMITS.maxSummons);
    s.hero.skillCd.q = 0;
    cast(s, 'q', 1);
    expect(s.summons).toHaveLength(ABYSS_SKILL_LIMITS.maxSummons);
    expect(s.summons.filter((x) => x.kind === 'clone')).toHaveLength(4);
  });
});

// ── 드롭 ───────────────────────────────────────────────

describe('6A 젬 드롭 배분', () => {
  it('특수 광맥은 40m부터 확장팩 젬을 준다 (얕은 곳은 기본 젬만)', () => {
    const s = room(['heavyStrike']);
    for (let i = 0; i < 1500; i++) s._veinDrops(CX, 10);
    expect(s.loot.gems.some((g) => NEW_IDS.includes(g.id))).toBe(false);
    s.loot.gems = [];
    for (let i = 0; i < 4000; i++) s._veinDrops(CX, ABYSS_DROPS.sixA.fromDepth + 5);
    const got = new Set(s.loot.gems.map((g) => g.id).filter((id) => NEW_IDS.includes(id)));
    expect(got.size).toBeGreaterThanOrEqual(8); // 고르게 모인다
  });

  it('Act 보스는 확장팩 액티브, 히든 보스는 확장팩 희귀 룬을 가진 수가 적은 것부터 준다', () => {
    const s = room(['heavyStrike']);
    s.rng = () => 0.01; // 6I: 확률 드롭이 모두 나오는 판
    const boss = mon(s, CX + 2, CY, 10);
    Object.assign(boss, { boss: true, def: ABYSS_BOSSES.caveLord, act: 1, gateY: 50 });
    s._bossDown(boss);
    expect(s.loot.gems.filter((g) => ACTIVE_6A_IDS.includes(g.id))).toHaveLength(1);
    const before = s.loot.gems.length;
    s._hiddenBossDown({ def: { id: 'voidDevourer', name: 'x', essence: 10 }, x: CX, y: CY, essenceMul: 1 });
    const added = s.loot.gems.slice(before);
    expect(added.filter((g) => RARE_SUPPORT_6A_IDS.includes(g.id))).toHaveLength(1);
    // 6번 잡으면 확장팩 액티브 6종이 하나씩
    const s2 = room(['heavyStrike']);
    for (let i = 0; i < 5; i++) s2._dropGem(s2._pickFair(ACTIVE_6A_IDS), 0, 0);
    s2._dropGem(s2._pickFair(ACTIVE_6A_IDS), 0, 0);
    expect(new Set(s2.loot.gems.map((g) => g.id)).size).toBe(6);
  });
});

// ── 원정 심연 영웅 ─────────────────────────────────────

describe('원정 [심연 영웅 소환] 6A 호환', () => {
  const heroOf = (ids, cls = 'knight') => buildAbyssHero(boardProfile(ids, (p) => {
    p.level = 30;
    p.currentClass = cls;
    p.unlockedClasses = ['novice', cls];
    p.upgrades.mightLevel = 10;
  }));

  it('새 액티브 6종 + 보조·룬워드를 원정 광역 타격으로 해석한다 (배율 1~상한, 대기 ≥ 최소)', () => {
    for (const id of ACTIVE_6A_IDS) {
      for (const sup of [[], ['autoTrigger', 'shatterBlast'], ['extraSummon', 'novaCast'], ['forkSplit', 'returnBoomerang']]) {
        const h = heroOf([id, ...sup]);
        expect(h.skills).toHaveLength(1);
        const sk = h.skills[0];
        expect(sk.kind).toBe(ABYSS_GEMS[id].shape);
        expect(Number.isFinite(sk.ratio)).toBe(true);
        expect(sk.ratio).toBeGreaterThanOrEqual(1);
        expect(sk.ratio).toBeLessThanOrEqual(ABYSS_HERO_SUMMON.skillDamageCap);
        expect(sk.cooldownSec).toBeGreaterThanOrEqual(ABYSS_HERO_SUMMON.skillCooldownMinSec);
      }
    }
    for (const rw of Object.values(SKILL_RUNEWORDS)) {
      const sk = heroOf([rw.active, ...rw.supports]).skills[0];
      expect(sk.name).toBe(rw.name);
      expect(sk.runeword).toBe(rw.id);
    }
  });

  it('Q/E 두 룬워드를 단 영웅이 원정 전장에서 자동으로 스킬을 쓴다', () => {
    const def = heroOf(['weaponClone', 'autoTrigger', 'extraSummon', 'flickerStrike', 'shatterBlast', 'chainHop']);
    expect(def.skills.map((sk) => sk.runeword)).toEqual(['thousandBlades', 'flashRush']);
    const s = new GameState({ stageNumber: 3, seed: 2, abyssHero: def, summonCharges: 1, startUnits: [] });
    expect(s.applyCommand(summonAbyssHero())).toBe(true);
    const used = new Set();
    for (let i = 0; i < 20 * 40; i++) {
      s.tick();
      for (const e of s.drainEvents()) if (e.type === 'abyssHeroSkill') used.add(e.slot);
    }
    expect(used.has('q') || used.has('e')).toBe(true);
  });
});

// ── 룬워드 고유 효과 ───────────────────────────────────

// 6H: 1등급 젬으로 맞춘 룬워드는 효과가 ×0.65다 (조합에서 가장 낮은 등급 기준)
describe('6A 룬워드 고유 효과', () => {
  it('천검진: 분신 +1자루(추가 소환과 합쳐 5), 공격 속도 상승', () => {
    const sk = room(['weaponClone', 'autoTrigger', 'extraSummon']).skills.q;
    expect(sk.runeword).toBe('thousandBlades');
    expect(sk.count).toBe(5);
    expect(sk.hitEveryMs).toBe(Math.round(550 / (1 + 0.21 * 0.65)));
    expect(sk.trail).toBe(true);
  });

  it('섬광 쇄도: 연쇄마다 이동·공격 속도 중첩 (최대 5)', () => {
    const s = room(['flickerStrike', 'shatterBlast', 'chainHop']);
    for (let i = 0; i < 8; i++) mon(s, CX - 4 + i, CY + (i % 2 ? 2 : -2), 1);
    cast(s, 'q', 20);
    expect(s.hero.haste.stacks).toBe(5);
    expect(s._hasteMul()).toBeCloseTo(1 + 0.05 * 0.65 * 5);
  });

  it('무기 폭풍: 갈라진 무기까지 모두 돌아온다', () => {
    const s = room(['weaponThrow', 'forkSplit', 'returnBoomerang']);
    s.applyCommand(aimHero(1, 0));
    mon(s, CX + 2, CY, 5000);
    const ev = cast(s, 'q', 60);
    expect(of(ev, 'fork')).toHaveLength(1);
    expect(of(ev, 'boomerang').length).toBe(3);
    expect(s.projectiles).toHaveLength(0);
  });

  it('무한 톱날진: 안쪽·바깥쪽 2중 고리 (안쪽은 반대로 돈다)', () => {
    const s = room(['orbitSaw', 'extraSummon', 'widerArea']);
    cast(s);
    const rings = new Set(s.summons.map((w) => w.ringR.toFixed(3)));
    expect(rings.size).toBe(2);
    expect(s.summons).toHaveLength(ABYSS_SKILL_LIMITS.maxSummons);
    expect(new Set(s.summons.map((w) => w.dir))).toEqual(new Set([1, -1]));
  });

  it('뇌신 강림: 연쇄 +2(1등급, +연쇄 튕김 2), 마지막 대상 자리에 낙뢰 폭발', () => {
    const s = room(['chainLightning', 'chainBounce', 'echo']);
    expect(s.skills.q.chains).toBe(5 + 2 + 2);
    s.applyCommand(aimHero(1, 0));
    mon(s, CX + 3, CY);
    const ev = cast(s, 'q', 1);
    expect(of(ev, 'thunderStrike')).toHaveLength(1);
  });

  it('종말의 운석: 예고 동안 둘레 적을 빨아들인다', () => {
    const s = room(['meteorDrop', 'blastWave', 'vortexPull']);
    s.applyCommand(aimHero(1, 0));
    mon(s, CX + 4, CY);
    const far = mon(s, CX + 4, CY + 4, 99999);
    far.y = far.prevY = CY + 2.5; // 1등급이면 끌어당김 반경 4.5 × 0.65
    const y0 = far.y;
    cast(s, 'q', 8);
    expect(far.y).toBeLessThan(y0);
  });

  it('초신성 탄막: 방사 화염구가 갈라질 때 작은 폭발', () => {
    const s = room(['fireball', 'novaCast', 'forkSplit']);
    s.applyCommand(aimHero(1, 0)); // 6갈래 중 하나가 오른쪽으로
    mon(s, CX + 2, CY, 5000);
    const ev = cast(s, 'q', 6);
    const forks = of(ev, 'fork');
    expect(forks.length).toBeGreaterThanOrEqual(1);
    expect(of(ev, 'explosion').some((e) => e.radius === 1)).toBe(true);
  });

  it('차원 천공기: 앞으로 6칸 직선 광선이 암반을 꿰뚫는다', () => {
    const s = room(['heavyStrike', 'miningFocus', 'shatterBlast'], { rx: 1, ry: 1 });
    s.applyCommand(aimHero(1, 0));
    for (let x = CX + 2; x <= CX + 7; x++) s.map.set(x, CY, T.rock);
    const ev = cast(s, 'q', 1);
    expect(of(ev, 'beam')).toHaveLength(1);
    const hitX = new Set([...of(ev, 'tileHit'), ...of(ev, 'tileBroken')].filter((e) => e.y === CY).map((e) => e.x));
    expect(hitX.has(CX + 5)).toBe(true);
  });

  it('유령 검무: 분신이 친 뒤 둘레 적에게 유도 검기를 쏜다', () => {
    const s = room(['weaponClone', 'chainBounce', 'returnBoomerang']);
    mon(s, CX + 2, CY, 99999);
    mon(s, CX + 3, CY + 2, 99999);
    cast(s, 'q', 12);
    const seen = new Set();
    for (let i = 0; i < 10; i++) {
      for (const p of s.projectiles) if (p.gemId === 'phantomBlade') seen.add(p.uid);
      s.tick();
    }
    expect(seen.size).toBeGreaterThanOrEqual(1);
  });

  it('차원 포탈을 드나들면 소환물·장판이 사라지고 자동 영창이 잠깐 쉰다', () => {
    const s = room(['weaponClone']);
    cast(s);
    expect(s.summons.length).toBeGreaterThan(0);
    s._enterDimension({ id: 'p1', x: CX, y: CY, depth: 60, used: false });
    expect(s.summons).toHaveLength(0);
    expect(s.autoCastPaused).toBe(true);
  });
});
