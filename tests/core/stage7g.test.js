// MVP 7G: 통합 몬스터 6종 추가(24종), 지도 가장자리 깨진 틈 너머 숨은 마을, 비밀 보상 4종
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { AbyssMap, FOG, TILE_CODES as T, boundsOfRow } from '../../src/core/abyss/AbyssMap.js';
import { buyItem, chooseBlessing, interact } from '../../src/core/abyss/abyssCommands.js';
import { addGem, calculateCaptureChance, cleanAbyss, defaultAbyss, heroStats } from '../../src/core/abyss/abyssProfile.js';
import { PET_IDS } from '../../src/core/abyss/abyssPets.js';
import { castFlicker, isExposedTile } from '../../src/core/abyss/abyssSkillActions.js';
import { minimapMarks, minimapTile } from '../../src/core/abyss/minimap.js';
import { codexProgress, monsterFinds } from '../../src/core/codexProgress.js';
import { GameState } from '../../src/core/GameState.js';
import { cleanForge } from '../../src/core/forgeLogic.js';
import { SaveStorage, SAVE_VERSION } from '../../src/core/saveStorage.js';
import { ABYSS_CHESTS, ABYSS_MAP, ABYSS_TILES } from '../../src/data/abyssBalance.js';
import { ABYSS_MONSTERS } from '../../src/data/abyssMonsters.js';
import { ABYSS_PETS } from '../../src/data/abyssPets.js';
import { ABYSS_VILLAGES, KEEPER_SHOP, SCHOLAR_LESSON, SECRET_CHEST, VILLAGE_IDS, VILLAGE_LAYOUT } from '../../src/data/abyssVillages.js';
import { CRACK_CLUES, VILLAGE_STORY, giftId, secretFoundId, secretGiftId } from '../../src/data/abyssStory.js';
import { ABYSS_GEMS } from '../../src/data/abyssSkills.js';
import { TICK_MS } from '../../src/data/balance.js';
import { MONSTER_POOL_IDS } from '../../src/data/monsterPool.js';
import { MONSTERS, NEST_POOLS } from '../../src/data/monsters.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { findSprite, parseManifest } from '../../src/view/assetLoader.js';
import { ABYSS_VIEW } from '../../src/view/theme.js';
import { gridFrom } from './helpers.js';
import { breakCrack, drain, goTo, inVillage, place, useSecret } from './secretHelper.js';

const gemOf = (s, uid) => s.profile.gems.find((g) => g.uid === uid);
const NEW = ['mimic', 'glowJelly', 'frostWolf', 'ancientEye', 'flameScorpion', 'voidMoth'];
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const field = () => new GameState({ grid: gridFrom(Array(11).fill('...........')), startUnits: [], startShards: 999, seed: 3 });
const run = (s, ms, until = () => false) => {
  const events = [];
  for (let t = 0; t < ms && !until(events); t += TICK_MS) {
    s.update(TICK_MS);
    events.push(...s.drainEvents());
  }
  return events;
};
/** 몬스터 없이 넓게 판 심연 방 (안전 구역 밖) */
const room = (depth = 20, profile = defaultAbyss()) => {
  const s = new AbyssState({ profile, seed: 42 });
  for (let i = 0; i < 12; i++) s.spawnedChunks.add(i);
  s.map.chunk(Math.floor(depth / ABYSS_MAP.chunkRows));
  for (let y = depth - 6; y <= depth + 6; y++) for (let x = ABYSS_MAP.startX - 8; x <= ABYSS_MAP.startX + 8; x++) s.map.set(x, y, T.empty);
  s.monsters = [];
  s.objects = [];
  place(s, ABYSS_MAP.startX, depth);
  s.map.updateVision(s.hero.x, s.hero.y, 9);
  s.drainEvents();
  return s;
};

describe('7G 신규 몬스터 6종', () => {
  it('원정·심연·펫·도감이 같은 24종을 쓰고 그림과 코드 폴백이 모두 있다', () => {
    expect(SAVE_VERSION).toBe(7);
    expect(MONSTER_POOL_IDS).toHaveLength(24);
    expect(PET_IDS).toHaveLength(24);
    const assets = parseManifest(JSON.parse(read('public/assets/manifest.json')));
    for (const id of NEW) {
      expect(MONSTER_POOL_IDS).toContain(id);
      expect(MONSTERS[id] && ABYSS_MONSTERS[id] && ABYSS_PETS[id], id).toBeTruthy();
      expect(Object.values(NEST_POOLS).some((pool) => Object.values(pool).some((t) => t[id])) || id === 'voidMoth', id).toBe(true);
      const sheet = findSprite(assets, 'mob', id);
      expect(existsSync(new URL(`../../public/assets/${sheet.url.split('?')[0]}`, import.meta.url)), id).toBe(true);
      expect(ABYSS_VIEW.monsters[id], id).toBeTruthy();
    }
    const model = { progress: { best: 99, current: 1 }, abyss: { ...defaultAbyss(), bestDepth: 400 }, raids: {}, forge: cleanForge({}) };
    expect(Object.values(monsterFinds(model).mobs).filter(Boolean)).toHaveLength(24);
    expect(codexProgress(model).parts.monster).toEqual({ found: expect.any(Number), total: 32 });
  });

  it('포획 확률과 동행 효과가 요청한 수치다', () => {
    expect(Object.fromEntries(NEW.map((id) => [id, ABYSS_MONSTERS[id].baseCaptureRate]))).toEqual({ mimic: 0.08, glowJelly: 0.13, frostWolf: 0.11, ancientEye: 0.07, flameScorpion: 0.07, voidMoth: 0.05 });
    expect(ABYSS_PETS.mimic.util).toEqual({ lootMul: 1.18 });
    expect(ABYSS_PETS.glowJelly.util.regen).toEqual({ everyMs: 4000, hpRatio: 0.02 });
    expect(ABYSS_PETS.frostWolf.util).toEqual({ moveSpeedMul: 1.08 });
    expect(ABYSS_PETS.ancientEye.util).toEqual({ critAdd: 0.04 });
    expect(JSON.stringify(ABYSS_PETS.flameScorpion.util)).toContain('1.12');
    expect(ABYSS_PETS.voidMoth.util).toEqual({ skillCooldownMul: 0.94 });
  });

  it('미믹: 다가가기 전에는 상자처럼 가만히 있고, 처치 보상은 3배', () => {
    expect(MONSTERS.mimic.lootMul).toBe(3);
    expect(ABYSS_MONSTERS.mimic.lootMul).toBe(3);
    const s = room();
    const m = s._addMonster(ABYSS_MONSTERS.mimic, s.hero.x + 5, s.hero.y);
    run(s, 1000);
    expect(m).toMatchObject({ disguised: true, x: s.hero.x + 5 });
    expect(minimapMarks(s).map((k) => k.kind)).toEqual(['chest']);
    place(s, m.x - 1, m.y);
    expect(run(s, 200).some((e) => e.type === 'mimicWoke')).toBe(true);
    expect(m.disguised).toBe(false);
  });

  it('형광 해파리: 원정과 심연에서 3칸 안의 다친 아군을 8% 회복시킨다', () => {
    const f = field();
    const [jelly, slime] = [f._spawnMonsters([MONSTERS.glowJelly], 5, 5)[0], f._spawnMonsters([MONSTERS.oreSlime], 6, 5)[0]];
    expect(jelly.def.healAura).toMatchObject({ everySec: 5, radius: 3, hpRatio: 0.08 });
    slime.hp = 1;
    for (let t = 0; t < 5100; t += TICK_MS) f.tick();
    expect(slime.hp).toBeCloseTo(1 + slime.maxHp * 0.08);
    const s = room();
    s._addMonster(ABYSS_MONSTERS.glowJelly, s.hero.x + 6, s.hero.y, { awake: true });
    const hurt = s._addMonster(ABYSS_MONSTERS.oreSlime, s.hero.x + 7, s.hero.y);
    hurt.hp = 1;
    const healed = run(s, 5200, (ev) => ev.some((e) => e.type === 'monsterHeal'));
    expect(healed.some((e) => e.type === 'monsterHeal')).toBe(true);
    expect(hurt.hp).toBeGreaterThan(1);
  });

  it('고대 감시안: 0.6초 예고 뒤 4.2칸 직선 광선. 비켜서면 맞지 않는다', () => {
    const shoot = (dodge) => {
      const s = room();
      s._addMonster(ABYSS_MONSTERS.ancientEye, s.hero.x + 3, s.hero.y, { awake: true });
      const hp = s.hero.hp;
      const warn = run(s, 6000, (ev) => ev.some((e) => e.type === 'bossWarn')).find((e) => e.type === 'bossWarn');
      expect(warn).toMatchObject({ shape: 'lines', ms: 600 });
      const [l] = warn.lines;
      expect(Math.hypot(l.tx - l.x, l.ty - l.y)).toBeCloseTo(4.2);
      if (dodge) place(s, s.hero.x, s.hero.y + 3);
      expect(run(s, 700, (ev) => ev.some((e) => e.type === 'monsterLaser')).some((e) => e.type === 'monsterLaser')).toBe(true);
      return hp - s.hero.hp;
    };
    expect(shoot(false)).toBeGreaterThan(0);
    expect(shoot(true)).toBe(0);
  });

  it('불꽃 전갈: 지나간 자리에 2초 불씨를 남기고, 밟으면 데인다', () => {
    const s = room();
    s._addMonster(ABYSS_MONSTERS.flameScorpion, s.hero.x + 5, s.hero.y, { awake: true });
    run(s, 3000, () => s.hazards.some((z) => z.kind === 'ember'));
    const ember = s.hazards.find((z) => z.kind === 'ember');
    expect(ember.leftMs).toBeGreaterThan(1800);
    expect(ember.leftMs).toBeLessThanOrEqual(2000);
    s.monsters = [];
    const hp = s.hero.hp;
    place(s, ember.x, ember.y);
    run(s, 500);
    expect(s.hero.hp).toBeLessThan(hp);
  });

  it('공허 나방: 4초마다 영웅 3칸 안으로 순간이동하고 벽 속에는 서지 않는다', () => {
    const s = room();
    const m = s._addMonster(ABYSS_MONSTERS.voidMoth, s.hero.x + 5, s.hero.y, { awake: true });
    s.hero.maxHp = s.hero.hp = 1e6;
    const blinks = run(s, 9000).filter((e) => e.type === 'monsterBlink');
    expect(blinks.length).toBeGreaterThanOrEqual(2);
    for (const b of blinks) {
      expect(Math.hypot(b.x - s.hero.x, b.y - s.hero.y)).toBeLessThanOrEqual(3.01);
      expect(s.map.isSolid(b.x, b.y)).toBe(false);
    }
    expect(m.dead).toBeFalsy();
    const f = field();
    f._spawn(WEAPONS.sword, 1, 2, 5);
    f._spawnMonsters([MONSTERS.voidMoth], 9, 5);
    let moved = false;
    for (let i = 0; i < 90; i++) {
      f.tick();
      moved ||= f.drainEvents().some((e) => e.type === 'monsterBlink');
    }
    expect(moved).toBe(true);
  });

  it('서리 늑대: 원정과 심연 모두 물리면 느려진다', () => {
    expect(MONSTERS.frostWolf.chillTouch).toBeTruthy();
    expect(ABYSS_MONSTERS.frostWolf.slowOnHit).toBeTruthy();
  });
});

describe('7G 깨진 틈', () => {
  const nth = (seed, n) => new AbyssMap(seed).secrets.at(n);

  it('좌우와 줄이 판마다 달라지고, 같은 시드면 같으며, 정한 깊이 안이다', () => {
    const ranges = [[35, 39], [120, 139], [220, 239], [320, 339], [420, 439]];
    ranges.forEach(([a, b], n) => {
      const all = Array.from({ length: 60 }, (_, i) => nth(i + 1, n));
      expect(new Set(all.map((s) => s.side))).toEqual(new Set([-1, 1]));
      expect(new Set(all.map((s) => s.row)).size).toBeGreaterThan(3);
      for (const s of all) {
        expect(s.row).toBeGreaterThanOrEqual(a);
        expect(s.row).toBeLessThanOrEqual(b);
        const { left, right } = boundsOfRow(s.row);
        expect(s.crackX).toBe(s.side > 0 ? right + 1 : left - 1);
        expect([s.x0 >= 1, s.x1 <= ABYSS_MAP.width - 2]).toEqual([true, true]);
        expect(s.x1 - s.x0 + 1).toBe(13);
        // 통로 두 줄이 마을 줄 안으로 이어지고, 마을은 보스방 줄에 걸치지 않는다
        expect(s.row).toBeGreaterThanOrEqual(s.top);
        expect(s.row + 1).toBeLessThanOrEqual(s.top + VILLAGE_LAYOUT.rows - 1);
        expect((s.top + VILLAGE_LAYOUT.rows - 1) % 50).toBeLessThanOrEqual(40);
      }
    });
    expect(nth(9, 1)).toEqual(nth(9, 1));
    expect(nth(9, 3)).toMatchObject({ id: 'beyond', key: 'beyond-320', name: '심연 너머의 안식처' });
  });

  it('경계벽 두 칸만 틈이고 나머지 바깥은 모두 벽이다. 체력은 암석의 1.8배', () => {
    expect(ABYSS_TILES.secretCrack.hp / ABYSS_TILES.rock.hp).toBeCloseTo(1.8);
    for (let seed = 1; seed <= 20; seed++) {
      const map = new AbyssMap(seed);
      for (let c = 0; c < 19; c++) map.chunk(c);
      let cracks = 0;
      const leaks = []; // 칸마다 expect를 부르면 느려서 모아 한 번에 본다
      for (let y = 1; y < 460; y++) {
        const { left, right } = map.boundsOf(y);
        for (let x = 0; x < map.width; x++) {
          if (x >= left && x <= right) continue;
          const code = map.get(x, y);
          if (code === T.secretCrack) cracks += 1;
          else if (code !== T.wall) leaks.push(`${seed}: ${x},${y}`);
        }
      }
      expect(leaks).toEqual([]);
      expect(cracks).toBe(2); // 8A-2 탐사마다 한 곳, 세로 두 칸
    }
  });

  it('부수기 전에는 미니맵·지도·조준·마을 판정 어디에도 드러나지 않는다', () => {
    const s = room(20);
    const v = useSecret(s.map, 0);
    s.map.chunk(1);
    place(s, v.crackX - v.side * 2, v.row);
    for (let x = Math.min(v.crackX, v.crackX - v.side * 4); x <= Math.max(v.crackX, v.crackX - v.side * 4); x++) if (x !== v.crackX) for (const r of [0, 1]) s.map.set(x, v.row + r, T.empty);
    s.map.updateVision(s.hero.x, s.hero.y, 9);
    expect(s.map.fogAt(v.crackX, v.row)).toBe(FOG.VISIBLE);
    expect(minimapTile(s.map, v.crackX, v.row)).toBe('wall');
    expect(minimapTile(s.map, v.crackX, v.row)).toBe(minimapTile(s.map, v.crackX, v.row + 3));
    expect(isExposedTile(s, v.crackX, v.row)).toBe(false);
    expect(s.map.villageAt(v.x, v.y)).toBeNull();
    expect(s.map.safeZoneAt(v.x, v.y)).toBeNull();
    expect(s.map.viewBoundsOf(v.row)).toEqual(s.map.boundsOf(v.row));
    s._spawnChunk?.(1);
    expect(s.objects.filter((o) => ['elder', 'keeper', 'scholar', 'spring', 'campfire'].includes(o.kind))).toEqual([]);
    expect(minimapMarks(s).some((m) => m.kind === 'secret')).toBe(false);
  });

  it('점멸 난타로는 닫힌 틈 너머로 갈 수 없고, 열린 뒤에는 오갈 수 있다', () => {
    const s = room(20);
    const v = useSecret(s.map, 0);
    s.map.chunk(1);
    for (let k = 1; k <= 6; k++) for (const r of [-1, 0, 1]) s.map.set(v.crackX - v.side * k, v.row + r, T.empty);
    const skill = { seekRadius: 7, chains: 6, chainGapMs: 50, blockDamage: 99, damage: 5, radius: 1, art: null, supports: [] };
    const beyond = () => (s.hero.x - v.crackX) * v.side > -0.5;
    for (let i = 0; i < 5; i++) {
      place(s, v.crackX - v.side * 2, v.row);
      s.map.updateVision(s.hero.x, s.hero.y, 9);
      castFlicker(s, skill, 1);
      run(s, 600);
      expect(beyond()).toBe(false);
      expect(s.map.get(v.crackX, v.row)).toBe(T.secretCrack);
    }
    breakCrack(s, 0);
    for (const x of [v.x, v.crackX]) {
      place(s, x, v.row);
      run(s, 100);
      expect(s._hitsSolid(s.hero.x, s.hero.y, s.hero.radius)).toBe(false);
    }
  });

  it('그 깊이에 맞는 레벨(10)의 맨손 채굴 3~4번이면 부서지고, 통로와 마을이 한 번에 열린다', () => {
    const s = room(20, { ...defaultAbyss(), level: 10 });
    const v = useSecret(s.map, 0);
    s.map.chunk(1);
    const hp = s.map.maxHpOf(T.secretCrack, v.row);
    let hits = 0;
    while (!v.open && hits < 20) {
      s._hitTile(v.crackX, v.row, s.stats.mining);
      hits += 1;
    }
    expect(hits, `체력 ${hp}, 채굴 ${s.stats.mining}`).toBeGreaterThanOrEqual(3);
    expect(hits).toBeLessThanOrEqual(4);
    expect(drain(s, 'secretOpened')).toMatchObject([{ key: 'lanternRest', side: v.side }]);
    for (let k = 0; k <= 5; k++) for (const r of [0, 1]) expect(s.map.isSolid(v.crackX + v.side * k, v.row + r)).toBe(false);
    for (let y = v.top; y < v.top + 9; y++) for (let x = v.x0; x <= v.x1; x++) expect(s.map.isSolid(x, y)).toBe(false);
    const view = s.map.viewBoundsOf(v.row);
    expect(v.side > 0 ? view.right : view.left).toBe(v.side > 0 ? v.x1 : v.x0);
    expect(s.map.boundsOf(v.row)).toEqual(boundsOfRow(v.row)); // 몬스터가 다니는 범위는 그대로
    expect(s.objects.filter((o) => o.secret === v.key).map((o) => o.kind).sort()).toEqual(['campfire', 'chest', 'elder', 'keeper', 'scholar', 'spring', 'tent']);
    for (const o of s.objects.filter((e) => e.secret)) expect(s.map.villageAt(o.x, o.y)?.key).toBe(v.key);
  });

  it('걸어서 들어갔다 나올 수 있고, 마을에서는 자동 영창이 쉬며, 몬스터는 못 들어온다', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { s, v } = inVillage('lanternRest', defaultAbyss(), seed);
      for (let k = 1; k <= 4; k++) for (const r of [-1, 0, 1, 2]) s.map.set(v.crackX - v.side * k, v.row + r, T.empty);
      place(s, v.crackX - v.side * 2, v.row + 0.5);
      const walk = (dir) => {
        s.hero.moveX = dir;
        for (let i = 0; i < 80; i++) s._moveCircle(s.hero, dir * 0.15, 0, false);
      };
      walk(v.side);
      expect(s.map.villageAt(s.hero.x, s.hero.y)?.key, `seed ${seed}`).toBe('lanternRest');
      expect(s.autoCastPaused).toBe(true);
      const m = s._addMonster(ABYSS_MONSTERS.lavaImp, v.crackX + v.side * 2, v.row, { awake: true });
      for (let i = 0; i < 60; i++) {
        s.update(TICK_MS);
        expect(s.map.safeZoneAt(m.x, m.y)).toBeNull();
      }
      place(s, s.hero.x, v.row + 0.5);
      walk(-v.side);
      expect(s.map.safeZoneAt(s.hero.x, s.hero.y)).toBeNull();
    }
  });

  it('초음파 박쥐 펄스는 12칸 안에서만 금빛 흔적을 남기고, 이정표는 좌우를 말하지 않는다', () => {
    const s = room(20);
    const v = useSecret(s.map, 0);
    const mark = (dist) => {
      place(s, v.crackX - v.side * dist, v.row + 0.5);
      s.stats.pulse = { everyMs: 1, radius: 8, showMs: 1000 };
      s.pulseCdMs = s.pulseMs = 0;
      run(s, 200);
      return s.pulseMarks.filter((m) => m.kind === 'secret');
    };
    expect(mark(11)).toHaveLength(1);
    expect(minimapMarks(s).some((m) => m.x === v.crackX)).toBe(false);
    s.pulseMarks = [];
    expect(mark(14)).toHaveLength(0);
    for (const lines of CRACK_CLUES) expect(lines.join('')).not.toMatch(/왼|오른|서쪽|동쪽|좌|우측/);
    for (let seed = 1; seed <= 20; seed++) {
      const map = new AbyssMap(seed);
      map.secrets.chosen = seed % 2; // 얕은 두 곳 가운데 하나
      const signs = [0, 1, 2, 3, 4, 5].flatMap((c) => map.chunk(c).objects).filter((o) => o.kind === 'signpost');
      expect(signs).toHaveLength(1);
      for (const o of signs) expect([o.side, map.isSolid(o.x, o.y)]).toEqual([1, false]);
    }
  });
});

describe('7G 비밀 보상', () => {
  it('처음 들어서면 발견을 한 번만 알리고 storyLogs에 남긴다. 예전에 6M 마을을 찾은 사람도 새로 발견한다', () => {
    const profile = { ...defaultAbyss(), discoveredVillages: ['lanternRest'], storyLogs: [giftId('lanternRest')] };
    const { s } = inVillage('lanternRest', profile);
    expect(drain(s, 'villageEntered')).toMatchObject([{ key: 'lanternRest', first: true }]);
    expect(s.profile.storyLogs).toContain(secretFoundId('lanternRest'));
    expect(s.profile.discoveredVillages).toEqual(['lanternRest']);
    const far = inVillage(3, s.profile);
    expect(drain(far.s, 'villageEntered')).toMatchObject([{ key: 'beyond-320', first: true }]);
    expect(far.s.profile.discoveredVillages).toEqual(['lanternRest']);
  });

  it('장로의 대보상은 마을마다 영구 1회, 요청한 품목 그대로', () => {
    const expected = {
      lanternRest: { essence: 150, gem: 3, equip: [3, 2], core: 0, trial: 0, ticket: 0 },
      forgottenArchive: { essence: 0, gem: 4, equip: null, core: 3, trial: 30, ticket: 0 },
      lastCampfire: { essence: 0, gem: null, equip: [4, 3], core: 5, trial: 50, ticket: 1 },
    };
    for (const id of VILLAGE_IDS) {
      const { s } = inVillage(id, { ...defaultAbyss(), storyLogs: [giftId(id)] });
      const before = { essence: s.profile.essence, gems: s.profile.gemInventory?.length ?? s.profile.gems.length };
      const want = expected[id];
      goTo(s, 'elder');
      s.drainEvents();
      s.applyCommand(interact());
      const [talk] = drain(s, 'dialogue');
      expect(talk.pages).toEqual(VILLAGE_STORY[id].elder);
      expect(talk.gift).toHaveLength(ABYSS_VILLAGES[id].gift.length);
      expect(s.profile.essence - before.essence).toBe(want.essence);
      const gem = talk.gift.find((g) => g.kind === 'gem');
      expect(gem?.tier ?? null).toBe(want.gem);
      if (gem) expect(ABYSS_GEMS[gem.id]).toBeTruthy();
      const equip = talk.gift.find((g) => g.kind === 'equip');
      const item = equip && s.profile.equipment.inventory.find((it) => it.uid === equip.uid);
      expect(item ? [item.tier, Object.keys(item.affixes).length] : null).toEqual(want.equip);
      expect(s.loot.banked.mythicCore ?? 0).toBe(want.core);
      expect(s.summary().trialShards).toBe(want.trial);
      expect(s.summonChargesGained).toBe(want.ticket);
      expect(s.profile.storyLogs).toContain(secretGiftId(id));
      s.applyCommand(interact());
      expect(drain(s, 'dialogue')[0].gift).toBeUndefined();
      expect(s.summary().trialShards).toBe(want.trial);
    }
    const { s } = inVillage(3);
    goTo(s, 'elder');
    s.drainEvents();
    s.applyCommand(interact());
    expect(drain(s, 'dialogue')[0].gift).toBeUndefined();
  });

  it('비밀 보물 상자: 탐사마다 한 번, 에픽~전설 장비·T3~T4 젬·깊이 비례 정수·35% 적핵', () => {
    let cores = 0;
    const N = 80;
    for (let seed = 1; seed <= N; seed++) {
      const n = seed % 4;
      const { s, v } = inVillage(n, defaultAbyss(), seed);
      const essence = s.profile.essence;
      s.drainEvents();
      goTo(s, 'chest');
      s.update(TICK_MS);
      const events = s.drainEvents();
      expect(events.filter((e) => e.type === 'chestOpened')).toMatchObject([{ tier: 'secret', name: ABYSS_CHESTS.tiers.secret.name }]);
      const gem = events.find((e) => e.type === 'loot' && e.kind === 'gem');
      expect([3, 4]).toContain(gem.tier);
      expect(s.profile.equipment.inventory).toHaveLength(1);
      expect([3, 4]).toContain(s.profile.equipment.inventory[0].tier);
      const got = s.profile.essence - essence;
      expect(got).toBeGreaterThanOrEqual(60);
      expect(got).toBeLessThanOrEqual(140);
      if (v.y >= SECRET_CHEST.fullDepth) expect(got).toBe(140);
      expect(events.some((e) => e.type === 'secretBanked')).toBe(true);
      cores += s.loot.banked.mythicCore ?? 0;
      s.update(TICK_MS);
      expect(drain(s, 'chestOpened')).toEqual([]);
    }
    expect(cores / N).toBeGreaterThan(0.2);
    expect(cores / N).toBeLessThan(0.5);
  });

  it('치유의 샘 축복 3종: 피해 +30%, 채굴 +40%·이동 +18%, 드롭 +40%·포획 +30%', () => {
    const bless = (id) => {
      const { s } = inVillage('lanternRest');
      const base = { ...s.stats };
      goTo(s, 'spring');
      s.hero.hp = 1;
      s.applyCommand(interact());
      expect(s.hero.hp).toBe(s.hero.maxHp);
      expect(s.applyCommand(chooseBlessing(id)).ok).toBe(true);
      return (key) => s.stats[key] / base[key];
    };
    const fury = bless('fury');
    expect(fury('atk')).toBeCloseTo(1.3);
    expect(fury('mining')).toBeCloseTo(1);
    const digger = bless('digger');
    expect([digger('mining'), digger('moveSpeed'), digger('atk')].map((n) => +n.toFixed(3))).toEqual([1.4, 1.18, 1]);
    const fortune = bless('fortune');
    expect([fortune('lootMul'), fortune('gemDropMul'), fortune('captureMul')].map((n) => +n.toFixed(3))).toEqual([1.4, 1.4, 1.3]);
    expect(heroStats(defaultAbyss()).captureMul ?? 1).toBe(1);
    expect(calculateCaptureChance(0.1 * 1.3, 0)).toBeCloseTo(0.13);
  });

  it('암시장: 전 상품 30% 할인, 에픽~전설 장비 2종, T3+ 젬, 적핵은 한 판에 하나', () => {
    const { s } = inVillage('lanternRest', { ...defaultAbyss(), essence: 99999 });
    breakCrack(s, 1);
    const keeper = goTo(s, 'keeper');
    s.applyCommand(interact());
    const { stock } = keeper;
    expect(stock.map((e) => e.kind)).toEqual(['equip', 'equip', 'gem', 'material', 'consumable', 'consumable']);
    for (const e of stock) expect(e.price).toBe(Math.round(e.list * (1 - KEEPER_SHOP.discount)));
    for (const e of stock.slice(0, 2)) expect(e.item.tier).toBeGreaterThanOrEqual(3);
    expect(stock[2].tier).toBeGreaterThanOrEqual(3);
    expect(ABYSS_GEMS[stock[2].id].rare).toBe(true);
    const at = stock.findIndex((e) => e.id === 'mythicCore');
    expect(s.applyCommand(buyItem(at)).ok).toBe(true);
    expect(s.loot.banked.mythicCore).toBe(1);
    expect(s.applyCommand(buyItem(at)).ok).toBe(false);
    const other = s.objects.find((o) => o.kind === 'keeper' && o.village === 'forgottenArchive');
    expect(other.stock.find((e) => e.id === 'mythicCore').sold).toBe(true);
    breakCrack(s, 2);
    expect(s.objects.find((o) => o.kind === 'keeper' && o.village === 'lastCampfire').stock.find((e) => e.id === 'mythicCore').sold).toBe(true);
  });

  it('학자: 낀 젬 모두에 사용 경험치 +200, 탐사마다 한 번', () => {
    const profile = defaultAbyss();
    const [a, b] = Object.keys(ABYSS_GEMS);
    const uids = [addGem(profile, a, 1), addGem(profile, b, 1)].map((g) => g?.uid ?? g);
    profile.skillBoard.sockets[0] = uids[0];
    const { s } = inVillage('lanternRest', profile);
    goTo(s, 'scholar');
    s.drainEvents();
    const before = { ...gemOf(s, s.profile.skillBoard.sockets[0]) };
    s.applyCommand(interact());
    const count = s.profile.skillBoard.sockets.filter((uid) => uid != null).length;
    expect(drain(s, 'dialogue')[0].lesson).toEqual({ exp: SCHOLAR_LESSON.exp, gems: count });
    s.update(TICK_MS);
    const after = gemOf(s, before.uid);
    expect(after.level > before.level || after.exp - before.exp === 200).toBe(true);
    s.applyCommand(interact());
    expect(drain(s, 'dialogue')[0].lesson).toBeUndefined();
  });

  it('세이브 v7 그대로: 새 기록 키가 저장되고, 예전 세이브도 읽힌다', () => {
    const data = new Map();
    const store = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
    const abyss = { ...defaultAbyss(), storyLogs: ['log01', giftId('lanternRest'), secretGiftId('lanternRest'), secretFoundId('beyond-420')] };
    new SaveStorage(store).set('abyss', abyss);
    expect(cleanAbyss(new SaveStorage(store).get('abyss')).storyLogs).toEqual(abyss.storyLogs);
    const old = cleanAbyss({ ...defaultAbyss(), storyLogs: undefined, pets: { captured: { oreSlime: { count: 3 } }, activeSlots: [null, null, null] } });
    expect(old.pets.captured.oreSlime.count).toBe(3);
    expect(() => new AbyssState({ profile: old, seed: 1 })).not.toThrow();
  });
});
