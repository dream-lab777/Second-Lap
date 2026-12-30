// MVP 5C: 포획·동행 펫·원정 아티팩트·심연 영웅 소환·보정 5건
import { describe, it, expect } from 'vitest';
import { createRng } from '../../../src/core/rng.js';
import {
  defaultAbyss, cleanAbyss, heroStats, applyAbyssHubCommand, equipAbyssPet, unequipAbyssPet, toggleLockAbyssItem,
  dismantleAbyssItem, calculateCaptureChance,
} from '../../../src/core/abyss/abyssProfile.js';
import {
  PET_IDS, petLevelFor, petSlotCount, cleanPets, recordCapture, artifactBonus, addSummonCharge, petUtilBonus,
} from '../../../src/core/abyss/abyssPets.js';
import { rollAbyssEquipment, addEquipment } from '../../../src/core/abyss/abyssEquipment.js';
import { AbyssState } from '../../../src/core/abyss/AbyssState.js';
import { TILE_CODES as T } from '../../../src/core/abyss/AbyssMap.js';
import { equipPetInRun, moveHero, aimHero, holdAttack } from '../../../src/core/abyss/abyssCommands.js';
import { buildAbyssHero } from '../../../src/core/abyssHero.js';
import { GameState } from '../../../src/core/GameState.js';
import { summonAbyssHero, summon } from '../../../src/core/commands.js';
import { HARD_SCALING } from '../../../src/data/stages.js';
import { stageScaling } from '../../../src/core/stageProgress.js';
import { calcUnitStats } from '../../../src/core/statCalculator.js';
import { WEAPONS } from '../../../src/data/weapons.js';
import { MASTERY } from '../../../src/data/mastery.js';
import { ABYSS_PET_RULES, ABYSS_SUMMON_CHARGES, ABYSS_HERO_SUMMON } from '../../../src/data/abyssPets.js';
import { ABYSS_MONSTERS } from '../../../src/data/abyssMonsters.js';
import { ABYSS_EQUIP_RULES } from '../../../src/data/abyssEquipment.js';
import { formatDamage } from '../../../src/view/numberFormat.js';

const withPets = (captured, slots = [null, null, null], petSlots = 2) => {
  const p = { ...defaultAbyss(), bestLevel: 3 }; // 6H: 첫 동행 칸은 Lv.3에 열린다
  p.upgrades.petSlots = petSlots;
  p.pets = { captured, activeSlots: slots };
  return cleanAbyss(p);
};
const freshState = (profile) => {
  const s = new AbyssState({ profile, seed: 42 });
  s.monsters = [];
  s.objects = [];
  for (let i = 0; i < 12; i++) s.spawnedChunks.add(i);
  s.drainEvents();
  return s;
};

// ── 포획 기록과 세이브 ─────────────────────────────────

describe('포획 기록 · 펫 레벨 · 세이브', () => {
  it('누적 포획 1/3/6/10/15에서 Lv.1~5', () => {
    expect([0, 1, 2, 3, 5, 6, 9, 10, 14, 15, 99].map(petLevelFor)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });

  it('포획 확률은 min(0.95, 기본 × (1 + 포획 스탯/100))', () => {
    expect(calculateCaptureChance(0.1, 0)).toBeCloseTo(0.1);
    expect(calculateCaptureChance(0.1, 50)).toBeCloseTo(0.15);
    expect(calculateCaptureChance(0.5, 500)).toBe(0.95);
  });

  it('첫 포획은 count 1·Lv.1, Lv.5 이후 포획은 정수로 바뀐다', () => {
    const p = defaultAbyss();
    const first = recordCapture(p, 'oreSlime');
    expect(first).toMatchObject({ first: true, count: 1, level: 1, essence: 0 });
    expect(p.pets.captured.oreSlime).toEqual({ count: 1, level: 1 });
    p.pets.captured.oreSlime = { count: 15, level: 5 };
    const e0 = p.essence;
    const extra = recordCapture(p, 'oreSlime');
    expect(extra.essence).toBe(ABYSS_PET_RULES.maxLevelEssence);
    expect(p.essence).toBe(e0 + ABYSS_PET_RULES.maxLevelEssence);
  });

  it('cleanAbyss: 모르는 종·잘못된 수·중복 칸·잠긴 칸·소환권 범위를 고친다', () => {
    const p = { ...defaultAbyss(), bestLevel: 3 };
    p.pets = { captured: { oreSlime: { count: 7, level: 1 }, nope: { count: 3 }, sonicBat: { count: -1 } }, activeSlots: ['oreSlime', 'oreSlime', 'sonicBat'] };
    p.expeditionSummonCharges = 500;
    const c = cleanAbyss(p);
    expect(c.pets.captured).toEqual({ oreSlime: { count: 7, level: 3 } });
    expect(c.pets.activeSlots).toEqual(['oreSlime', null, null]);
    expect(c.expeditionSummonCharges).toBe(ABYSS_SUMMON_CHARGES.legacyMax); // 6I: 전부터 가진 초과분은 지킨다
    expect(cleanPets(null)).toEqual({ captured: {}, activeSlots: [null, null, null] });
    expect(cleanAbyss({}).expeditionSummonCharges).toBe(0);
  });

  it('동행 칸: Lv.3부터 1칸 (6H), 특성 1단계 2칸, 2단계 3칸', () => {
    const p = defaultAbyss();
    expect(petSlotCount(p)).toBe(0);
    p.bestLevel = 3;
    expect(petSlotCount(p)).toBe(1);
    p.upgrades.petSlots = 1;
    expect(petSlotCount(p)).toBe(2);
    p.upgrades.petSlots = 2;
    expect(petSlotCount(p)).toBe(3);
  });

  it('펫 장착: 포획한 종만, 같은 종 두 칸 금지, 잠긴 칸 거부, 해제', () => {
    const p = withPets({ oreSlime: { count: 1 }, sonicBat: { count: 1 } }, [null, null, null], 1);
    let r = applyAbyssHubCommand(p, equipAbyssPet(0, 'oreSlime'));
    expect(r.ok).toBe(true);
    expect(applyAbyssHubCommand(r.profile, equipAbyssPet(1, 'oreSlime')).ok).toBe(false);
    expect(applyAbyssHubCommand(r.profile, equipAbyssPet(2, 'sonicBat')).ok).toBe(false); // 잠긴 칸
    expect(applyAbyssHubCommand(r.profile, equipAbyssPet(1, 'caveMole')).ok).toBe(false); // 미포획
    r = applyAbyssHubCommand(r.profile, equipAbyssPet(1, 'sonicBat'));
    expect(r.profile.pets.activeSlots).toEqual(['oreSlime', 'sonicBat', null]);
    r = applyAbyssHubCommand(r.profile, unequipAbyssPet(0));
    expect(r.profile.pets.activeSlots).toEqual([null, 'sonicBat', null]);
  });

  it('동행 유틸이 영웅 스탯에 반영된다 (박쥐 시야, 골렘 받는 피해, 서리 쿨다운, 임프 공격력)', () => {
    const none = heroStats(withPets({}));
    const p = withPets({ sonicBat: { count: 1 }, fossilGolem: { count: 1 }, frostSpirit: { count: 1 } }, ['sonicBat', 'fossilGolem', 'frostSpirit']);
    const s = heroStats(p);
    expect(s.vision).toBe(none.vision + 2);
    expect(s.damageTakenMul).toBeCloseTo(0.85);
    expect(s.skillCooldownMul).toBeCloseTo(0.9);
    expect(s.pulse).toBeTruthy();
    const imp = heroStats(withPets({ lavaImp: { count: 1 } }, ['lavaImp']));
    expect(imp.atk).toBeCloseTo(none.atk * 1.15);
    expect(petUtilBonus(withPets({ lavaImp: { count: 1 } })).atkMul).toBe(1); // 동행하지 않으면 없다
  });
});

// ── 탐사 중 포획·펫 AI ─────────────────────────────────

describe('탐사 중 포획과 동행 펫', () => {
  it('일반 몬스터를 쓰러뜨리면 포획 판정, 영구 기록에 바로 들어간다. 정지형·보스는 잡히지 않는다', () => {
    const p = defaultAbyss();
    const s = freshState(cleanAbyss(p));
    const easy = { ...ABYSS_MONSTERS.oreSlime, baseCaptureRate: 1 }; // 상한 95%
    let caught = 0;
    for (let i = 0; i < 40; i++) {
      const m = s._addMonster(easy, s.hero.x + 2, s.hero.y, { awake: true, hp: 1, maxHp: 1 });
      s._hitMonster(m, 10, s.hero.x, s.hero.y);
      caught += s.drainEvents().filter((e) => e.type === 'petCaptured').length;
    }
    expect(caught).toBeGreaterThan(30);
    expect(s.profile.pets.captured.oreSlime.count).toBe(caught);
    expect(s.summary().captures.length).toBe(caught);
    const stationary = { ...ABYSS_MONSTERS.oreSlime, stationary: true };
    const m = s._addMonster(stationary, s.hero.x + 2, s.hero.y, { awake: true, hp: 1, maxHp: 1 });
    s._hitMonster(m, 10, s.hero.x, s.hero.y);
    expect(s.drainEvents().some((e) => e.type === 'petCaptured')).toBe(false);
  });

  it('동행 펫이 만들어지고, 8칸 넘게 떨어지면 영웅 옆으로 순간 이동한다', () => {
    const s = freshState(withPets({ caveMole: { count: 1 }, fossilGolem: { count: 1 } }, ['caveMole', 'fossilGolem']));
    expect(s.pets.map((x) => x.id)).toEqual(['caveMole', 'fossilGolem']);
    expect(s.pets[1].maxHp).toBeGreaterThan(0); // 골렘만 체력이 있다
    expect(s.pets[0].maxHp).toBe(0);
    s.pets[0].x = s.hero.x + 15;
    s.tick();
    expect(s.drainEvents().some((e) => e.type === 'petWarp')).toBe(true);
    expect(Math.hypot(s.pets[0].x - s.hero.x, s.pets[0].y - s.hero.y)).toBeLessThan(3);
  });

  it('펫이 주변 몬스터를 공격하고 블록을 판다', () => {
    const s = freshState(withPets({ abyssWraith: { count: 1 }, caveMole: { count: 1 } }, ['abyssWraith', 'caveMole']));
    const hx = Math.round(s.hero.x);
    const hy = Math.round(s.hero.y);
    s.map.set(hx, hy + 1, T.rock);
    s.map.set(hx + 1, hy + 1, T.rock);
    s.hero.hp = s.hero.maxHp = 1e6;
    const types = new Set();
    const run = (n) => {
      for (let i = 0; i < n; i++) {
        s.tick();
        for (const e of s.drainEvents()) types.add(e.type);
      }
    };
    run(60); // 적이 없으면 땅을 판다
    expect(types).toContain('petMine');
    const m = s._addMonster(ABYSS_MONSTERS.caveMole, hx + 3, hy, { awake: true, hp: 1e6, maxHp: 1e6 });
    run(80);
    expect(m.hp).toBeLessThan(1e6);
    expect(types).toContain('petAttack');
  });

  it.each(PET_IDS)('%s: 영웅이 움직이거나 캐는 동안에도 멈추지 않고 함께 캔다', (id) => {
    // 6C 배포 뒤 멈춤 신고: 적이 없을 때 영웅이 움직이거나 공격하면 펫이 없어진 함수를 불러 게임이 멈췄다
    const s = freshState(withPets({ [id]: { count: 1 } }, [id]));
    const hx = Math.round(s.hero.x);
    const hy = Math.round(s.hero.y);
    s.hero.hp = s.hero.maxHp = 1e6;
    s.stats.mining = 0.001; // 블록이 남아 있게
    const mined = new Set();
    const run = (n) => {
      for (let i = 0; i < n; i++) {
        s.map.set(hx, hy + 1, T.rock);
        s.tick();
        for (const e of s.drainEvents()) if (e.type === 'petMine') mined.add(`${e.tx},${e.ty}`);
      }
    };
    s.applyCommand(aimHero(0, 1));
    s.applyCommand(holdAttack(true));
    run(60);
    expect(s.miningTarget).toEqual({ tx: hx, ty: hy + 1 });
    expect(mined).toContain(`${hx},${hy + 1}`); // 영웅이 캐는 칸을 거든다
    s.applyCommand(holdAttack(false));
    s.applyCommand(moveHero(0, 1));
    expect(() => run(60)).not.toThrow();
  });

  it('탐사 중 펫 장착 명령, 박쥐 펄스가 상자 위치를 드러낸다', () => {
    const s = freshState(withPets({ sonicBat: { count: 1 } }));
    expect(s.pets).toHaveLength(0);
    expect(s.applyCommand(equipPetInRun(0, 'sonicBat')).ok).toBe(true);
    expect(s.pets.map((x) => x.id)).toEqual(['sonicBat']);
    s.objects.push({ kind: 'chest', tier: 'wood', x: Math.round(s.hero.x) + 6, y: Math.round(s.hero.y) + 6, opened: false });
    s.pulseMs = 0;
    s.tick();
    const pulse = s.drainEvents().find((e) => e.type === 'petPulse');
    expect(pulse).toBeTruthy();
    expect(s.pulseMarks.some((mk) => mk.kind === 'chest')).toBe(true);
  });

  it('소환권은 상한 5, 영구 기록에 바로 들어간다', () => {
    const p = defaultAbyss();
    p.expeditionSummonCharges = 4;
    expect(addSummonCharge(p, 5)).toBe(1);
    expect(p.expeditionSummonCharges).toBe(5);
    const s = freshState(cleanAbyss(defaultAbyss()));
    s._gainSummonCharge(s.hero.x, s.hero.y, 'vein');
    expect(s.profile.expeditionSummonCharges).toBe(1);
    expect(s.summary().summonChargesGained).toBe(1);
  });
});

// ── 원정 아티팩트 ─────────────────────────────────────

describe('원정 아티팩트', () => {
  it('포획한 종만 켜지고, Lv.1 기본값에서 레벨마다 +10%', () => {
    expect(artifactBonus({}).list).toHaveLength(0);
    const lv1 = artifactBonus({ oreSlime: { count: 1 }, sonicBat: { count: 1 } });
    expect(lv1.list.map((a) => a.id)).toEqual(['oreSlime', 'sonicBat']);
    expect(lv1.field.coreHintRadiusAdd).toBeCloseTo(2);
    const lv5 = artifactBonus({ sonicBat: { count: 15 } });
    expect(lv5.field.coreHintRadiusAdd).toBeCloseTo(2.8);
    const all = artifactBonus(Object.fromEntries(PET_IDS.map((id) => [id, { count: 1 }])));
    expect(all.list).toHaveLength(8);
    expect(all.field.monsterSpeedMul).toBeCloseTo(0.9);
    expect(all.field.ventDamageMul).toBeCloseTo(0.7);
  });

  it('스탯 계산기에 소스로 합쳐진다 (블록 피해, 곡괭이 공속, 검 체력, 포탑 피해)', () => {
    const art = artifactBonus(Object.fromEntries(PET_IDS.map((id) => [id, { count: 1 }]))).sources;
    const plain = calcUnitStats({ weapon: WEAPONS.pickaxe });
    const boosted = calcUnitStats({ weapon: WEAPONS.pickaxe, artifacts: art });
    expect(boosted.blockDamage).toBeCloseTo(plain.blockDamage * 1.08);
    expect(boosted.attackIntervalSec).toBeLessThan(plain.attackIntervalSec);
    const sw = calcUnitStats({ weapon: WEAPONS.sword, artifacts: art });
    expect(sw.maxHp).toBeCloseTo(calcUnitStats({ weapon: WEAPONS.sword }).maxHp * 1.15);
    expect(sw.turretDamageTakenMul).toBeCloseTo(0.85);
  });

  it('원정 판 규칙: 몬스터 이동 -10%, 열기 분출 -30%, 코어 탐지 반경 +2, 한기 완화', () => {
    const art = artifactBonus(Object.fromEntries(PET_IDS.map((id) => [id, { count: 1 }])));
    const s = new GameState({ stageNumber: 7, seed: 1, artifacts: art });
    const plain = new GameState({ stageNumber: 7, seed: 1 });
    expect(s.coreHintRadius).toBe(plain.coreHintRadius + 2);
    expect(s.artifactField.ventDamageMul).toBeCloseTo(0.7);
    expect(s.artifactList).toHaveLength(8);
  });
});

// ── 심연 영웅 소환 ─────────────────────────────────────

describe('원정 [심연 영웅 소환]', () => {
  const hero = () => {
    const p = defaultAbyss();
    p.level = 30;
    p.currentClass = 'knight';
    p.upgrades.mightLevel = 10;
    return buildAbyssHero(cleanAbyss(p));
  };

  it('직업 틀과 1.5~3.0배 체급, 6소켓 스킬을 가진 요약을 만든다', () => {
    const h = hero();
    expect(h.template).toBe('sword');
    expect(h.power).toBeGreaterThanOrEqual(ABYSS_HERO_SUMMON.power.min);
    expect(h.power).toBeLessThanOrEqual(ABYSS_HERO_SUMMON.power.max);
    expect(h.skills.length).toBeGreaterThanOrEqual(1);
    expect(buildAbyssHero(cleanAbyss(defaultAbyss())).power).toBe(ABYSS_HERO_SUMMON.power.min);
  });

  it('스테이지당 1회, 소환권 1개를 쓴다. 소환권이 없으면 거부', () => {
    const s = new GameState({ stageNumber: 3, seed: 2, abyssHero: hero(), summonCharges: 2 });
    expect(s.canSummonAbyssHero()).toBe(true);
    expect(s.applyCommand(summonAbyssHero())).toBe(true);
    const ev = s.drainEvents();
    expect(ev.some((e) => e.type === 'abyssHeroSummoned')).toBe(true);
    expect(s.summonCharges).toBe(1);
    expect(s.applyCommand(summonAbyssHero())).toBe(false);
    expect(s.abyssHero.isAbyssHero).toBe(true);
    const none = new GameState({ stageNumber: 3, seed: 2, abyssHero: hero(), summonCharges: 0 });
    expect(none.applyCommand(summonAbyssHero())).toBe(false);
  });

  it('영웅은 전설 소인보다 강하고, 숙련도를 쌓지 않으며, 합체에 끼지 않고, 스킬을 쓴다', () => {
    const s = new GameState({ stageNumber: 3, seed: 2, abyssHero: hero(), summonCharges: 1, startUnits: [] });
    s.applyCommand(summonAbyssHero());
    const h = s.abyssHero;
    const legend = s._statsFor(WEAPONS.sword, 4);
    expect(h.stats.maxHp).toBeGreaterThan(legend.maxHp * 1.4);
    const before = { ...s.mastery.counts };
    const types = new Set();
    for (let i = 0; i < 20 * 40; i++) {
      s.tick();
      for (const e of s.drainEvents()) types.add(e.type);
    }
    expect(types).toContain('abyssHeroSkill');
    expect(s.mastery.counts).toEqual(before);
    expect(s.canMerge()).toBe(false);
  });
});

// ── 보정 5건 ───────────────────────────────────────────

describe('5C 보정', () => {
  it('데미지 숫자 k/M 축약', () => {
    expect(formatDamage(7.25)).toBe('7.3');
    expect(formatDamage(950)).toBe('950');
    expect(formatDamage(1234)).toBe('1.2k');
    expect(formatDamage(12000)).toBe('12k');
    expect(formatDamage(2500000)).toBe('2.5M');
  });

  it('21스테이지부터 HARD_SCALING만큼 복리로 오른다 (6J에서 완화)', () => {
    const a = stageScaling(20);
    const b = stageScaling(21);
    const c = stageScaling(22);
    expect(b.blockHpMul / a.blockHpMul).toBeGreaterThan(1 + HARD_SCALING.blockHpPerStage);
    expect(c.monsterHpMul / b.monsterHpMul).toBeGreaterThan(1 + HARD_SCALING.monsterHpPerStage);
    expect(c.turretHpMul).toBeGreaterThan(b.turretHpMul);
    const s = new GameState({ stageNumber: 25, seed: 1 });
    expect(s.turrets.length).toBeGreaterThan(0);
    for (const t of s.turrets) expect(t.damage).toBeCloseTo(t.def.damage * s.stage.turretDamageMul);
  });

  it('망치 숙련도 Lv.10은 12,300 (7D)', () => {
    expect(MASTERY.hammer.needs.at(-1)).toBe(12300);
  });

  it('잠긴 장비는 분해할 수 없고, 가방이 넘치면 잠기지 않은 가장 낮은 장비가 분해된다', () => {
    const p = defaultAbyss();
    const rng = createRng(1);
    const low = { ...rollAbyssEquipment(rng, { depth: 0, tier: 1 }) };
    addEquipment(p, low);
    const lowUid = p.equipment.inventory[0].uid;
    let r = applyAbyssHubCommand(p, toggleLockAbyssItem(lowUid));
    expect(r.ok && r.locked).toBe(true);
    expect(applyAbyssHubCommand(r.profile, dismantleAbyssItem(lowUid)).ok).toBe(false);
    const q = r.profile;
    while (q.equipment.inventory.length < ABYSS_EQUIP_RULES.bagMax) addEquipment(q, rollAbyssEquipment(rng, { depth: 50, tier: 3 }));
    const res = addEquipment(q, rollAbyssEquipment(rng, { depth: 60, tier: 4 }));
    expect(res.uid).toBeTruthy();
    expect(res.dismantledItem.uid).not.toBe(lowUid); // 잠긴 1등급은 남는다
    expect(q.equipment.inventory.some((i) => i.uid === lowUid)).toBe(true);
  });
});
