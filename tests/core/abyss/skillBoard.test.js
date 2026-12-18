import { describe, it, expect } from 'vitest';
import { canSocketGem, resolveLinks, findRuneword, buildSkill, buildSkills } from '../../../src/core/abyss/abyssSkillEngine.js';
import { defaultAbyss, applyAbyssHubCommand, socketGem, unsocketGem, levelGem, heroStats } from '../../../src/core/abyss/abyssProfile.js';
import { ABYSS_CLASSES } from '../../../src/data/abyssClasses.js';

const gem = (uid, id, level = 1) => ({ uid, id, level });
const ids = (gems) => gems.map((g) => g.id);

describe('6소켓 링크 규칙', () => {
  const gems = [
    gem(1, 'heavyStrike'), gem(2, 'fireball'), gem(3, 'earthSlam'),
    gem(4, 'heavyPower'), gem(5, 'quickCast'), gem(6, 'widerArea'), gem(7, 'miningFocus'), gem(8, 'echo'),
  ];

  it('액티브 1개: 나머지 5칸의 보조 룬이 모두 Q에 연결된다', () => {
    const links = resolveLinks([4, 5, 1, 6, 7, 8], gems);
    expect(links.mode).toBe(1);
    expect(links.q.active.id).toBe('heavyStrike');
    expect(ids(links.q.supports)).toEqual(['heavyPower', 'quickCast', 'widerArea', 'miningFocus', 'echo']);
    expect(links.q.indices).toEqual([0, 1, 2, 3, 4, 5]);
    expect(links.e).toBeNull();
  });

  it('액티브 2개: 1~3번은 Q, 4~6번은 E로 3+3 링크', () => {
    const links = resolveLinks([1, 4, 5, 6, 2, 7], gems);
    expect(links.mode).toBe(2);
    expect(links.q.active.id).toBe('heavyStrike');
    expect(ids(links.q.supports)).toEqual(['heavyPower', 'quickCast']);
    expect(links.e.active.id).toBe('fireball');
    expect(ids(links.e.supports)).toEqual(['widerArea', 'miningFocus']);
    expect(links.e.indices).toEqual([3, 4, 5]);
  });

  it('3번째 액티브는 막히고, 두 번째 액티브는 반대쪽 3칸에만 들어간다', () => {
    const sockets = [1, 4, null, 2, null, null];
    expect(canSocketGem(sockets, gems, 5, gems[2])).toMatchObject({ ok: false });
    expect(canSocketGem([1, null, null, null, null, null], gems, 1, gems[1]).ok).toBe(false);
    expect(canSocketGem([1, null, null, null, null, null], gems, 4, gems[1]).ok).toBe(true);
    // 액티브 자리를 다른 액티브로 바꾸는 것은 된다
    expect(canSocketGem(sockets, gems, 3, gems[2]).ok).toBe(true);
    // 보조 룬은 어디든
    expect(canSocketGem(sockets, gems, 5, gems[7]).ok).toBe(true);
  });

  it('거점 명령으로 소켓을 바꾸면 같은 젬은 원래 자리에서 빠지고, 규칙 위반은 거절된다', () => {
    let p = { ...defaultAbyss(), gems: [...gems], nextGemId: 9 };
    p.skillBoard = { sockets: [1, null, null, null, null, null] };
    let r = applyAbyssHubCommand(p, socketGem(4, 2));
    expect(r.ok).toBe(true);
    p = r.profile;
    expect(applyAbyssHubCommand(p, socketGem(1, 3)).ok).toBe(false); // 3번째 액티브
    r = applyAbyssHubCommand(p, socketGem(5, 1)); // 강타를 E쪽으로 옮기면 화염구와 같은 쪽이라 거절
    expect(r.ok).toBe(false);
    r = applyAbyssHubCommand(p, socketGem(2, 1)); // 같은 쪽 안에서 옮기기는 된다
    expect(r.ok).toBe(true);
    expect(r.profile.skillBoard.sockets).toEqual([null, null, 1, null, 2, null]);
    expect(applyAbyssHubCommand(r.profile, unsocketGem(2)).profile.skillBoard.sockets[2]).toBeNull();
  });
});

describe('숨은 스킬 룬워드와 최종 수치', () => {
  const stats = heroStats(defaultAbyss());

  it('화염구 + 다중 투사체 + 광역 폭발이 한 링크에 있으면 유성 폭격', () => {
    expect(findRuneword('fireball', ['multiProjectile', 'blastWave', 'quickCast']).name).toBe('유성 폭격');
    expect(findRuneword('fireball', ['multiProjectile'])).toBeNull();
    const gems = [gem(1, 'fireball'), gem(2, 'multiProjectile'), gem(3, 'blastWave'), gem(4, 'heavyStrike')];
    // 광역 폭발이 다른 링크(E쪽)에 있으면 발동하지 않는다
    const split = buildSkills([1, 2, null, 4, 3, null], gems, ABYSS_CLASSES.novice, stats);
    expect(split.q.runeword).toBeNull();
    expect(split.e.runeword).toBeNull();
    const full = buildSkills([1, 2, 3, null, null, null], gems, ABYSS_CLASSES.novice, stats);
    expect(full.q.runeword).toBe('meteorBarrage');
    expect(full.q.name).toBe('유성 폭격');
    expect(full.q.projectiles).toBe(1 + 2 + 1);
  });

  it('보조 룬 효과와 젬 레벨이 수치에 반영된다', () => {
    const link = (active, supports) => ({ slot: 'q', active, supports, indices: [] });
    const base = buildSkill(link(gem(1, 'heavyStrike'), []), ABYSS_CLASSES.novice, stats);
    const boosted = buildSkill(link(gem(1, 'heavyStrike', 3), [gem(2, 'heavyPower'), gem(3, 'quickCast'), gem(4, 'miningFocus')]), ABYSS_CLASSES.novice, stats);
    expect(boosted.damage).toBeCloseTo(base.damage * 1.24 * 1.35);
    expect(boosted.cooldownMs).toBe(Math.round(base.cooldownMs * 0.8));
    expect(boosted.blockDamage).toBeCloseTo(base.blockDamage * 1.24 * 1.8 * 1.35);
  });

  it('직업 보정: 대마법사 투사체 +1·대기 -15%, 대지파괴자 타일 반경 +1, 기사 근접 보호막', () => {
    const link = (id) => ({ slot: 'q', active: gem(1, id), supports: [], indices: [] });
    expect(buildSkill(link('fireball'), ABYSS_CLASSES.archmage, stats)).toMatchObject({ projectiles: 2, cooldownMs: 2125 });
    expect(buildSkill(link('earthSlam'), ABYSS_CLASSES.earthshaker, stats).blockRadius).toBe(1);
    expect(buildSkill(link('heavyStrike'), ABYSS_CLASSES.knight, stats).shield).toBeGreaterThan(0);
    expect(buildSkill(link('fireball'), ABYSS_CLASSES.knight, stats).shield).toBe(0);
  });

  it('젬 레벨업은 정수를 쓴다', () => {
    const p = { ...defaultAbyss(), essence: 25 };
    const r = applyAbyssHubCommand(p, levelGem(1));
    expect(r.ok).toBe(true);
    expect(r.profile.gems[0].level).toBe(2);
    expect(r.profile.essence).toBe(5);
    expect(applyAbyssHubCommand(r.profile, levelGem(1)).ok).toBe(false);
  });
});
