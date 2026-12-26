// 젬·보조 룬 레벨업: 실제 수치 상승, 레벨을 반영한 설명, 레벨업 미리보기
import { describe, it, expect } from 'vitest';
import {
  buildSkill, resolveLinks, supportMods, supportApplies, formatGemEffect, gemLevelPreview, skillSummary,
} from '../../../src/core/abyss/abyssSkillEngine.js';
import { AbyssState } from '../../../src/core/abyss/AbyssState.js';
import { defaultAbyss, cleanAbyss } from '../../../src/core/abyss/abyssProfile.js';
import { levelGemInRun } from '../../../src/core/abyss/abyssCommands.js';
import { ABYSS_GEMS } from '../../../src/data/abyssSkills.js';
import { ABYSS_MONSTERS } from '../../../src/data/abyssMonsters.js';
import { ABYSS_CLASSES } from '../../../src/data/abyssClasses.js';

const stats = { atk: 10, mining: 10, skillDamageMul: 1 };
const skill = (active, supports = [], activeLevel = 1) => {
  const gems = [{ uid: 1, id: active, level: activeLevel }, ...supports.map(([id, level], i) => ({ uid: i + 2, id, level }))];
  return buildSkill(resolveLinks([0, 1, 2, 3, 4, 5].map((i) => gems[i]?.uid ?? null), gems).q, ABYSS_CLASSES.novice, stats);
};
const SUPPORTS = Object.values(ABYSS_GEMS).filter((g) => g.kind === 'support');
const ACTIVES = Object.values(ABYSS_GEMS).filter((g) => g.kind === 'active');
/** 이 보조 룬의 레벨 효과를 실제로 쓰는 액티브 */
const HOST = { chainBounce: 'fireball', blastWave: 'fireball', extraSummon: 'weaponClone', vortexPull: 'earthSlam', novaCast: 'fireball', forkSplit: 'fireball', returnBoomerang: 'fireball', multiProjectile: 'fireball' };

describe('레벨 1→5 실제 수치', () => {
  it('액티브 젬은 레벨마다 공격·채굴 +12%', () => {
    for (const g of ACTIVES) {
      expect(skill(g.id, [], 5).damage / skill(g.id).damage).toBeCloseTo(1.48);
      expect(skill(g.id, [], 5).blockDamage / skill(g.id).blockDamage).toBeCloseTo(1.48);
    }
  });

  it('Lv.1 보조 룬은 데이터의 기본 수치 그대로다', () => {
    for (const g of SUPPORTS) {
      const { damageMul, ...rest } = supportMods(g.id, 1);
      const { damageMul: base = 1, ...mods } = g.mods;
      for (const [k, v] of Object.entries(mods)) expect(rest[k], `${g.id}.${k}`).toBeCloseTo(v);
      expect(damageMul ?? 1).toBeCloseTo(base);
    }
  });

  it.each([
    ['heavyPower', 'heavyStrike', (s) => s.damage / 22, 1.35, 1.49],
    ['miningFocus', 'heavyStrike', (s) => s.blockDamage / 26, 1.8, 2.12],
    ['widerArea', 'heavyStrike', (s) => s.range / 2.4, 1.35, 1.49],
    ['quickCast', 'heavyStrike', (s) => s.cooldownMs, 2400, 2160],
    ['blastWave', 'heavyStrike', (s) => s.explodeRadius, 1, 1.4],
    ['chainBounce', 'fireball', (s) => s.chainPower, 1, 1.4],
    ['echo', 'heavyStrike', (s) => s.echo, 0.65, 0.91],
    ['vortexPull', 'earthSlam', (s) => s.pull.radius, 3, 4.2],
    ['vortexPull', 'earthSlam', (s) => 1 - s.pull.slowMul, 0.3, 0.42],
    ['shatterBlast', 'heavyStrike', (s) => s.shatter.damage, 0.9, 1.26],
    ['shatterBlast', 'heavyStrike', (s) => s.shatter.mine, 0.8, 1.12],
    ['extraSummon', 'weaponClone', (s) => s.durationMs, 8750, 9450],
  ])('수치형 %s (%s)', (id, active, read, at1, at5) => {
    expect(read(skill(active, [[id, 1]]))).toBeCloseTo(at1, 2);
    expect(read(skill(active, [[id, 5]]))).toBeCloseTo(at5, 2);
  });

  it.each(['multiProjectile', 'forkSplit', 'returnBoomerang', 'autoTrigger', 'novaCast', 'extraSummon', 'chainHop', 'vortexPull', 'shatterBlast'])(
    '%s: 링크 스킬 피해 +5%/레벨, 개수는 그대로', (id) => {
      const active = HOST[id] ?? 'heavyStrike';
      expect(supportApplies(id, active)).toBe(true);
      const [a, b] = [skill(active, [[id, 1]]), skill(active, [[id, 5]])];
      expect(b.damage / a.damage).toBeCloseTo(1.2);
      expect([b.projectiles, b.fork, b.nova, b.count]).toEqual([a.projectiles, a.fork, a.nova, a.count]);
    },
  );

  it('튕김 횟수는 정수이고 Lv.6에 3번이 된다. 둔화 룬 둘은 더 센 쪽을 쓴다', () => {
    expect([1, 5, 6].map((lv) => skill('fireball', [['chainBounce', lv]]).chain)).toEqual([2, 2, 3]);
    expect(skill('chainLightning', [['chainBounce', 5]]).chains).toBe(7);
    expect(skill('earthSlam', [['vortexPull', 1], ['vortexPull', 5]]).pull.slowMul).toBeCloseTo(0.58);
  });

  it('튕긴 적이 실제로 더 아프다', () => {
    const bounced = (power) => {
      const s = new AbyssState({ profile: defaultAbyss(), seed: 7 });
      s.monsters = [];
      const at = (dx) => s._addMonster(ABYSS_MONSTERS.oreSlime, s.hero.x + dx, s.hero.y, { hp: 1e6, maxHp: 1e6 });
      const [a, b] = [at(1), at(2)];
      s._hitWithChain(a, 100, { element: 'physical' }, 1, power);
      return 1e6 - b.hp;
    };
    expect(bounced(1.4) / bounced(1)).toBeCloseTo(1.4, 1);
  });
});

describe('레벨을 반영한 설명', () => {
  it('모든 젬의 설명이 레벨마다 달라진다', () => {
    for (const id of Object.keys(ABYSS_GEMS)) {
      const bodies = [1, 2, 3, 4, 5].map((lv) => formatGemEffect(id, lv).replace(/^Lv\.\d+: /, ''));
      expect(new Set(bodies).size, id).toBe(5);
      expect(bodies.join('')).not.toMatch(/NaN|undefined/);
    }
  });

  it('Lv.1 보조 룬 문장은 기본 설명과 같은 수치를 말한다', () => {
    for (const g of SUPPORTS.filter((x) => x.id !== 'chainBounce')) expect(formatGemEffect(g.id, 1)).toContain(g.desc);
  });

  it('대표 문장', () => {
    expect(formatGemEffect('heavyStrike', 3)).toBe('Lv.3: 공격 ×273% · 채굴 ×322%');
    expect(formatGemEffect('heavyPower', 1)).toBe('Lv.1: 피해 +35%');
    expect(formatGemEffect('heavyPower', 5)).toBe('Lv.5: 피해 +49%');
    expect(formatGemEffect('quickCast', 5)).toBe('Lv.5: 재사용 대기 -28%');
    expect(formatGemEffect('echo', 5)).toContain('91% 위력');
    expect(formatGemEffect('multiProjectile', 4)).toBe('Lv.4: 투사체 +2 · 링크 스킬 피해 +5%/Lv · Lv.4 추가 효과: 링크 피해 +15%');
  });
});

describe('레벨업 미리보기', () => {
  it('모든 젬이 최대 레벨 전까지 바뀌는 수치를 보여 주고, 최대 레벨이면 비어 있다', () => {
    for (const id of Object.keys(ABYSS_GEMS)) {
      for (let lv = 1; lv < 10; lv++) expect(gemLevelPreview(id, lv).length, `${id} ${lv}`).toBeGreaterThan(0);
      expect(gemLevelPreview(id, 10)).toEqual([]);
    }
    expect(gemLevelPreview('heavyPower', 1)).toEqual([{ label: '링크 피해', from: '+35%', to: '+38.5%' }]);
    expect(gemLevelPreview('heavyStrike', 1)[0]).toEqual({ label: '공격', from: '×220%', to: '×246%' });
  });

  it('스킬 요약은 레벨업한 만큼 바뀐다', () => {
    const text = (sk) => Object.fromEntries(skillSummary(sk).map((r) => [r.label, r.text]));
    expect(text(skill('heavyStrike'))).toMatchObject({ 피해: '22', 채굴: '26', 쿨타임: '3초' });
    expect(text(skill('heavyStrike', [['quickCast', 5]], 2))).toMatchObject({ 피해: '24.6', 채굴: '29.1', 쿨타임: '2.16초' });
    expect(text(skill('heavyStrike', [['blastWave', 5]]))).not.toHaveProperty('폭발'); // 부채꼴은 폭발을 쓰지 않는다
  });

  it('탐사 중 레벨업하면 Q 스킬 수치가 바로 오른다', () => {
    const s = new AbyssState({ profile: cleanAbyss({ ...defaultAbyss(), essence: 100 }), seed: 3 });
    const before = s.skills.q.damage;
    expect(s.applyCommand(levelGemInRun(1)).ok).toBe(true);
    expect(s.skills.q.damage / before).toBeCloseTo(1.12);
  });
});
