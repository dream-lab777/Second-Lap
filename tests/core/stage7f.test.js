// MVP 7F: 심연 미니맵, 원정·심연 몬스터 통합, 보스 포획·동행·인장, 심연 장비 4슬롯 균등
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { createRng } from '../../src/core/rng.js';
import { cleanAbyss, defaultAbyss, heroStats } from '../../src/core/abyss/abyssProfile.js';
import {
  ARTIFACT_TOTAL, BOSS_PET_IDS, PET_IDS, artifactBonus, bossCaptureChance, bossPity, captureLevel, cleanPets, recordBossKill, recordCapture,
} from '../../src/core/abyss/abyssPets.js';
import { rollAbyssEquipment } from '../../src/core/abyss/abyssEquipment.js';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { aimHero, holdAttack } from '../../src/core/abyss/abyssCommands.js';
import { DimensionArena } from '../../src/core/abyss/DimensionArena.js';
import { FOG, TILE_CODES as T } from '../../src/core/abyss/AbyssMap.js';
import { MINIMAP_HALF, minimapCollapsedOf, minimapMarks, minimapTile, minimapTiles } from '../../src/core/abyss/minimap.js';
import { GameState } from '../../src/core/GameState.js';
import { monsterFinds } from '../../src/core/codexProgress.js';
import { SAVE_VERSION } from '../../src/core/saveStorage.js';
import { ABYSS_BOSSES, ABYSS_HIDDEN_BOSSES, ABYSS_MONSTERS } from '../../src/data/abyssMonsters.js';
import { ABYSS_BOSS_PETS, ABYSS_BOSS_SEALS, ABYSS_PETS } from '../../src/data/abyssPets.js';
import { ABYSS_EQUIPMENT, ABYSS_EQUIP_SLOT_IDS } from '../../src/data/abyssEquipment.js';
import { ABYSS_PORTAL } from '../../src/data/abyssBalance.js';
import { BOSS_POOL_IDS, MONSTER_POOL_IDS, poolEntry } from '../../src/data/monsterPool.js';
import { MONSTERS, NEST_POOLS } from '../../src/data/monsters.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { findSprite, parseManifest } from '../../src/view/assetLoader.js';
import { monsterHeight, petHeight } from '../../src/view/monsterArt.js';
import { ABYSS_VIEW, MONSTER_COLORS, MONSTER_VIEW, SPRITE_VIEW } from '../../src/view/theme.js';
import { AbyssMinimapView } from '../../src/view/AbyssMinimapView.js';
import { bossCaptureChip } from '../../src/view/bossCaptureChip.js';
import { petModal, petsHtml } from '../../src/view/abyssBoardHtml.js';
import { monsterCodexHtml, monsterEntryHtml } from '../../src/view/codexHtml.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const profileWith = (pets = {}, over = {}) => {
  const p = { ...defaultAbyss(), bestLevel: 3, ...over };
  p.upgrades.petSlots = 2;
  p.pets = { captured: {}, activeSlots: [null, null, null], ...pets };
  return cleanAbyss(p);
};
/** depth를 주면 안전 구역(0m 캠프) 밖에서 시작한다 */
const abyssState = (profile = profileWith(), depth = 0) => {
  const s = new AbyssState({ profile, seed: 42 });
  s.monsters = [];
  s.objects = [];
  for (let i = 0; i < 12; i++) s.spawnedChunks.add(i);
  if (depth) s.hero.y = s.hero.prevY = depth;
  for (const pet of s.pets) Object.assign(pet, { x: s.hero.x, y: s.hero.y });
  s.drainEvents();
  return s;
};

describe('7F 미니맵', () => {
  it('좌우 18칸·위아래 16칸만, 탐사한 칸만 내보낸다', () => {
    expect(MINIMAP_HALF).toEqual({ cols: 18, rows: 16 });
    const s = abyssState();
    const tiles = minimapTiles(s, MINIMAP_HALF, 0);
    expect(tiles.length).toBeGreaterThan(20);
    for (const t of tiles) {
      expect(Math.abs(t.x - Math.round(s.hero.x))).toBeLessThanOrEqual(18);
      expect(Math.abs(t.y - Math.round(s.hero.y))).toBeLessThanOrEqual(16);
      expect(s.map.fogAt(t.x, t.y)).not.toBe(FOG.UNSEEN);
    }
  });

  it('0m 캠프는 황토색 안전 구역, 광맥·암석·관문은 따로 구분한다', () => {
    const s = abyssState();
    const x = Math.round(s.hero.x);
    const y = Math.round(s.hero.y);
    expect(minimapTile(s.map, x, y)).toBe('safe');
    for (const [code, kind] of [[T.rock, 'rock'], [T.hard, 'rock'], [T.goldVein, 'gold'], [T.crystalVein, 'crystal'], [T.gate, 'boss']]) {
      s.map.set(x, y, code);
      expect(minimapTile(s.map, x, y)).toBe(kind);
    }
  });

  it('보는 것만으로 아래쪽 지도를 새로 만들지 않는다 (상자·상인 배치가 그대로)', () => {
    const s = abyssState();
    const rows = s.map.generatedRows;
    s.hero.y = rows - 1;
    minimapTiles(s);
    expect(minimapTile(s.map, 5, rows + 3)).toBeNull();
    expect(s.map.generatedRows).toBe(rows);
  });

  it('안개 밖의 상자·몬스터는 숨기고, 초음파가 드러낸 것만 깜박이는 표시로 준다', () => {
    const s = abyssState();
    const { x, y } = s.hero;
    const far = { x: Math.round(x), y: Math.round(y) + 14 };
    expect(s.map.fogAt(far.x, far.y)).toBe(FOG.UNSEEN);
    s.objects = [{ kind: 'chest', ...far, opened: false }];
    s._addMonster(ABYSS_MONSTERS.mite, far.x, far.y);
    expect(minimapMarks(s)).toEqual([]);
    s.pulseMarks = [{ kind: 'chest', ...far, leftMs: 2500 }, { kind: 'vein', ...far, leftMs: 2500 }];
    expect(minimapMarks(s)).toEqual([{ kind: 'chest', ...far, pulse: true }, { kind: 'vein', ...far, pulse: true }]);
  });

  it('탐사한 자리의 표시: 안 연 상자·상인·포탈·석판·차원문, 시야 안 몬스터, 보스', () => {
    const s = abyssState();
    const at = { x: Math.round(s.hero.x), y: Math.round(s.hero.y) };
    s.objects = ['chest', 'merchant', 'portal', 'tablet', 'signpost', 'warpgate', 'campfire'].map((kind) => ({ kind, ...at }));
    s.objects.push({ kind: 'chest', ...at, opened: true });
    s._addMonster(ABYSS_MONSTERS.mite, at.x, at.y);
    s._addMonster(ABYSS_BOSSES.caveLord, at.x, at.y, { boss: true });
    expect(minimapMarks(s).map((m) => m.kind)).toEqual(['chest', 'merchant', 'portal', 'note', 'note', 'gate', 'monster', 'boss']);
    for (const m of minimapMarks(s)) expect(ABYSS_VIEW.hudMinimap.marks[m.kind], m.kind).toBeTruthy();
  });

  it('19×19 차원 석실에서도 그려진다', () => {
    const map = new DimensionArena();
    const kinds = minimapTiles({ map, hero: { x: map.cx, y: map.cy } }).map((t) => t.kind);
    expect(kinds.filter((k) => k === 'empty')).toHaveLength(ABYSS_PORTAL.arena.size ** 2);
    expect(kinds).not.toContain('boss');
  });

  /** 최소한의 가짜 HUD */
  const fakeHud = () => {
    const calls = { rect: 0 };
    const canvas = { getContext: () => ({ clearRect() {}, fillRect() { calls.rect += 1; } }) };
    const button = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
    const classes = new Set();
    const root = { querySelector: (q) => (q.includes('canvas') ? canvas : button), classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) } };
    return { root, calls, classes, button };
  };

  it('접으면 그리지 않고 설정에 남기도록 알리며, 펴면 170ms마다 한 번 그린다', () => {
    expect(minimapCollapsedOf(undefined)).toBe(false);
    expect(minimapCollapsedOf({ minimapCollapsed: 'x' })).toBe(false);
    expect(minimapCollapsedOf({ minimapCollapsed: true })).toBe(true);
    const saved = [];
    const { root, calls, classes, button } = fakeHud();
    const view = new AbyssMinimapView(root, { collapsed: true, onFold: (v) => saved.push(v) });
    const s = abyssState();
    view.update(s, 0);
    expect(calls.rect).toBe(0);
    expect([...classes]).toEqual(['mini-off']);
    view.toggle();
    expect(button.attrs['aria-expanded']).toBe('true');
    view.update(s, 0);
    const once = calls.rect;
    expect(once).toBeGreaterThan(20);
    view.update(s, 100);
    expect(calls.rect).toBe(once);
    view.update(s, 200);
    expect(calls.rect).toBeGreaterThan(once);
    view.toggle();
    expect(saved).toEqual([false, true]);
    expect(read('src/scenes/AbyssScene.js')).toMatch(/save\.set\('settings', \{ \.\.\.this\.save\.get\('settings', \{\}\), minimapCollapsed \}\)/);
  });

  it('딜 측정에서는 그리지도 보이지도 않고, 크기는 84px·PC 112px, 전리품은 그 아래에서 시작한다', () => {
    const { root, calls } = fakeHud();
    new AbyssMinimapView(root).update({ challenge: {} }, 0);
    expect(calls.rect).toBe(0);
    const css = read('src/hud.css');
    expect(css).toMatch(/body\.dps-mode #abyss-hud :is\([^)]*\.ab-mini\)/);
    expect(css).toMatch(/--mini: 84px/);
    expect(css).toMatch(/min-width: 1024px\) \{ #abyss-hud:not\(\.mini-off\) \{ --mini: 112px/);
    expect(css).toMatch(/--loot-top: calc\(var\(--mini-top\) \+ var\(--mini\)/);
    expect(read('src/view/AbyssHudView.js')).toMatch(/class="ab-mini-map" data-ab="map"/);
  });
});

describe('7F 몬스터 통합', () => {
  const manifest = parseManifest(JSON.parse(read('public/assets/manifest.json')));

  it('원정과 심연이 같은 18종을 쓰고 어느 쪽에서나 나온다', () => {
    expect(MONSTER_POOL_IDS).toHaveLength(18);
    expect(BOSS_POOL_IDS).toHaveLength(8);
    const nests = new Set([NEST_POOLS.nest, NEST_POOLS.eliteNest].flatMap((byTheme) => Object.values(byTheme).flatMap((pool) => Object.keys(pool))));
    expect([...nests].sort()).toEqual([...MONSTER_POOL_IDS].sort());
    expect(Object.keys(ABYSS_MONSTERS).sort()).toEqual([...MONSTER_POOL_IDS].sort());
    for (const m of Object.values(ABYSS_MONSTERS)) expect(m.weight, m.id).toBeGreaterThan(0);
  });

  it('지역·깊이가 지정한 대로 섞인다', () => {
    const nest = (theme) => Object.keys({ ...NEST_POOLS.nest[theme], ...NEST_POOLS.eliteNest[theme] });
    expect(nest('rock')).toEqual(expect.arrayContaining(['oreSlime', 'caveMole', 'fossilGolem']));
    expect(nest('ice')).toEqual(expect.arrayContaining(['crystalSpider', 'frostSpirit']));
    expect(nest('machine')).toContain('abyssWraith');
    expect(nest('volcano')).toContain('lavaImp');
    const from = (ids) => ids.map((id) => ABYSS_MONSTERS[id].depth[0]);
    for (const d of from(['mite', 'caveShroom', 'gravelCrab'])) expect(d).toBeLessThan(50);
    for (const d of from(['icicleHare', 'frostCrab', 'gearBug'])) expect(d >= 50 && d < 100).toBe(true);
    for (const d of from(['emberLizard', 'magmaSnail', 'shieldDrone', 'beetle'])) expect(d).toBeGreaterThanOrEqual(100);
  });

  it('26종 모두 도트 시트가 있고 두 화면이 그 시트를 읽는다', () => {
    for (const id of [...MONSTER_POOL_IDS, ...BOSS_POOL_IDS]) {
      const sheet = findSprite(manifest, poolEntry(id).sheet, id);
      expect(sheet, id).toBeTruthy();
      expect(existsSync(new URL(`../../public/assets/${sheet.url.split('?')[0]}`, import.meta.url)), id).toBe(true);
      expect(monsterHeight(id), id).toBeGreaterThan(0);
      expect(MONSTER_VIEW[id] || !MONSTERS[id], id).toBeTruthy();
    }
    for (const id of MONSTER_POOL_IDS) expect(MONSTER_COLORS[id], id).toBeTruthy();
    expect(read('src/scenes/GameScene.js')).toMatch(/preloadSheets\([^;]*'mob', 'abyssMonster'/);
    expect(read('src/scenes/AbyssScene.js')).toMatch(/preloadSheets\([^;]*'mob', 'boss'/);
  });

  it('심연에서 올라온 8종은 원정에서 싸울 수 있다 (멈추거나 숫자가 깨지지 않는다)', () => {
    for (const id of ['oreSlime', 'sonicBat', 'caveMole', 'crystalSpider', 'frostSpirit', 'lavaImp', 'fossilGolem', 'abyssWraith']) {
      const s = new GameState({ seed: 5 });
      const unit = s._spawn(WEAPONS.sword, 1, 6, 5);
      const [m] = s._spawnMonsters([MONSTERS[id]], 7, 5);
      for (let i = 0; i < 200; i++) s.tick();
      expect(Number.isFinite(m.hp) && Number.isFinite(unit.hp), id).toBe(true);
    }
  });

  it('도감은 [일반 · 정예 몬스터] 18과 [보스 몬스터] 8 두 묶음이다', () => {
    const model = { progress: { best: 1, current: 1 }, abyss: profileWith({ bossCapturePity: { crystalMirror: 4 } }), raids: {} };
    const finds = monsterFinds(model);
    expect(Object.keys(finds.mobs)).toHaveLength(18);
    expect(Object.keys(finds.bosses)).toHaveLength(8);
    expect(finds.bosses).toMatchObject({ crystalMirror: true, abyssalSmith: false }); // 쓰러뜨린 적이 있으면 발견
    const html = monsterCodexHtml(model);
    expect(html.match(/<h4 class="bag-head">[^<]*/g)).toEqual(['<h4 class="bag-head">일반 · 정예 몬스터 ', '<h4 class="bag-head">보스 몬스터 ']);
    expect(html.match(/data-kind="monster"/g)).toHaveLength(26);
    const entry = monsterEntryHtml(model, 'crystalMirror');
    expect(entry).toContain('4/15');
    expect(entry).toContain(ABYSS_BOSS_PETS.crystalMirror.utilDesc);
  });

  it('원정 출신 10종도 심연에서 잡아 동행할 수 있지만 원정 아티팩트는 주지 않는다', () => {
    expect(PET_IDS).toHaveLength(18);
    const s = abyssState(profileWith({}, {}));
    s.rng = () => 0;
    s._killMonster(s._addMonster(ABYSS_MONSTERS.mite, s.hero.x + 1, s.hero.y));
    expect(s.profile.pets.captured.mite).toEqual({ count: 1, level: 1 });
    expect(ABYSS_PETS.mite.utilDesc).toBeTruthy();
    const all = Object.fromEntries([...PET_IDS, ...BOSS_PET_IDS].map((id) => [id, { count: 1 }]));
    expect(artifactBonus(all).list).toHaveLength(16);
    expect(ARTIFACT_TOTAL).toBe(16);
  });
});

describe('7F 보스 포획', () => {
  it('기본 3%, 히든 2.5%, 포획 스탯만큼 오르고 15%에서 멈춘다', () => {
    for (const id of ['golem', 'guardian', ...Object.keys(ABYSS_BOSSES)]) expect(bossCaptureChance(id), id).toBeCloseTo(0.03);
    for (const id of Object.keys(ABYSS_HIDDEN_BOSSES)) expect(bossCaptureChance(id), id).toBeCloseTo(0.025);
    expect(bossCaptureChance('golem', 100)).toBeCloseTo(0.06);
    expect(bossCaptureChance('golem', 9999)).toBe(0.15);
  });

  it('14번 놓치면 15번째는 반드시 잡히고, 잡으면 천장이 0부터', () => {
    const p = defaultAbyss();
    for (let i = 0; i < 14; i++) {
      expect(bossCaptureChance('golem', 0, bossPity(p.pets, 'golem'))).toBeLessThan(1);
      expect(recordBossKill(p, 'golem', false)).toBeNull();
    }
    expect(bossPity(p.pets, 'golem')).toBe(14);
    expect(bossCaptureChance('golem', 0, 14)).toBe(1);
    expect(bossPity(p.pets, 'guardian')).toBe(0); // 보스마다 따로 센다
    expect(recordBossKill(p, 'golem', true)).toMatchObject({ first: true, level: 1 });
    expect(bossPity(p.pets, 'golem')).toBe(0);
    expect(p.pets.bossCapturePity).toBeUndefined();
  });

  it('보스 레벨은 1·2·4·6·9마리, 최대 레벨 뒤 중복은 정수 40', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 8, 9, 20].map((n) => captureLevel('golem', n))).toEqual([0, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect(captureLevel('oreSlime', 9)).toBe(3); // 일반 펫은 그대로
    const p = defaultAbyss();
    const essence = Array.from({ length: 10 }, () => recordCapture(p, 'golem').essence);
    expect(essence).toEqual([...Array(9).fill(0), 40]);
  });

  it('심연 보스를 쓰러뜨리면 굴리고, 잡은 기록은 죽어도 남는 프로필에 바로 들어간다', () => {
    const s = abyssState();
    const kill = (roll) => {
      const m = s._addMonster(ABYSS_HIDDEN_BOSSES.crystalMirror, s.hero.x, s.hero.y, { boss: true, hidden: true });
      s.drainEvents();
      s.rng = () => roll;
      s._tryBossCapture(m);
      return s.drainEvents();
    };
    expect(kill(0.5)).toEqual([{ type: 'bossCaptureRoll', id: 'crystalMirror', caught: false, pity: 1 }]);
    expect(kill(0.024)).toEqual([expect.objectContaining({ type: 'bossCaptureRoll', caught: true }), expect.objectContaining({ type: 'petCaptured', boss: true, first: true, id: 'crystalMirror' })]);
    expect(s.profile.pets.captured.crystalMirror).toEqual({ count: 1, level: 1 });
    expect(s._tryBossCapture({ def: { id: 'mirrorCrystal' } })).toBeNull(); // 반사 수정은 제외
    expect(read('src/scenes/AbyssScene.js')).toMatch(/case 'bossCaptureRoll':[^\n]*\n\s*bank = true;/);
  });

  const expedition = (opts) => {
    const s = new GameState({ seed: 3, stageNumber: 5, ...opts });
    s.rng = () => 0;
    s.drainEvents();
    return s;
  };
  const slay = (s, id, sub = false) => {
    const [m] = s._spawnMonsters([MONSTERS[id]], 4, 4);
    m.isBoss = true;
    m.sub = sub;
    s._damageMonster(m, 1e9, s.units[0]);
    return s.drainEvents().filter((e) => e.type === 'bossCaptureRoll');
  };

  it('원정 보스와 토벌전 보스는 굴리고, 준보스와 시뮬레이션(포획 끔)은 굴리지 않는다', () => {
    const bossCapture = { stat: 0, pity: {} };
    expect(slay(expedition({ bossCapture }), 'golem')).toEqual([expect.objectContaining({ id: 'golem', caught: true })]);
    expect(slay(expedition({ bossCapture, raid: 'golem' }), 'golem')).toHaveLength(1);
    expect(slay(expedition({ bossCapture }), 'golem', true)).toEqual([]);
    expect(slay(expedition({}), 'golem')).toEqual([]);
    const pity = expedition({ bossCapture: { stat: 0, pity: { guardian: 14 } } });
    pity.rng = () => 0.999;
    expect(slay(pity, 'guardian')[0].caught).toBe(true);
    const scene = read('src/scenes/GameScene.js');
    expect(scene).toMatch(/_bossCaptureRoll\(\{[^}]*\}\) \{\s*const abyss = cleanAbyss\(this\.save\.get\('abyss'\)\);\s*const r = recordBossKill\(abyss, id, caught\);\s*this\.save\.set\('abyss', abyss\);/);
  });

  it('보스 인장 8종은 잡기만 하면 원정과 심연에 붙고, Lv.5에서 1.4배다', () => {
    expect(Object.keys(ABYSS_BOSS_SEALS).sort()).toEqual([...BOSS_POOL_IDS].sort());
    const hp = (count) => heroStats(profileWith(count ? { captured: { golem: { count } } } : {})).maxHp;
    expect(hp(1) / hp(0)).toBeCloseTo(1.03, 1);
    expect(hp(9)).toBeGreaterThan(hp(1));
    const seal = (count) => artifactBonus({ golem: { count } }).sources[0].mods.hpMul;
    expect(seal(1)).toBeCloseTo(1.03);
    expect(seal(9)).toBeCloseTo(1.042);
    expect(artifactBonus({ golem: { count: 1 } }).list[0]).toMatchObject({ seal: true, name: '파수꾼의 인장' });
  });

  it.each(BOSS_PET_IDS)('%s: 동행하면 적을 때리고 함께 캔다', (id) => {
    const s = abyssState(profileWith({ captured: { [id]: { count: 1 } }, activeSlots: [id, null, null] }), 20);
    expect(s.pets[0]).toMatchObject({ id, boss: true, name: poolEntry(id).name });
    const x = Math.round(s.hero.x);
    const y = Math.round(s.hero.y);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -3; dx <= 5; dx++) s.map.set(x + dx, y + dy, T.empty);
    s.hero.hp = s.hero.maxHp = 1e6;
    const m = s._addMonster(ABYSS_MONSTERS.oreSlime, x + 3, y, { awake: true, hp: 1e6, maxHp: 1e6 });
    const types = new Set();
    for (let i = 0; i < 160; i++) {
      s.tick();
      for (const e of s.drainEvents()) types.add(e.type);
    }
    expect(m.hp).toBeLessThan(1e6);
    m.dead = true;
    s.monsters = [];
    s.applyCommand(aimHero(0, 1));
    s.applyCommand(holdAttack(true)); // 영웅이 캐기 시작하면 거든다
    for (let i = 0; i < 160; i++) {
      s.map.set(x, y + 1, T.rock);
      s.tick();
      for (const e of s.drainEvents()) types.add(e.type);
    }
    expect([...types]).toContain('petMine');
  });

  it('보스 펫의 특징: 관통 레이저, 세 갈래, 독, 뛰어들며 남기는 불 장판', () => {
    const setup = (id) => {
      const s = abyssState(profileWith({ captured: { [id]: { count: 1 } }, activeSlots: [id, null, null] }), 20);
      const x = Math.round(s.hero.x);
      const y = Math.round(s.hero.y);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -3; dx <= 6; dx++) s.map.set(x + dx, y + dy, T.empty);
      s.hero.hp = s.hero.maxHp = 1e6;
      const add = (dx) => s._addMonster({ ...ABYSS_MONSTERS.oreSlime, speed: 0 }, x + dx, y, { awake: true, hp: 1e6, maxHp: 1e6 });
      return { s, add };
    };
    const laser = setup('guardian');
    const row = [laser.add(3), laser.add(4)];
    let through = false;
    for (let i = 0; i < 200 && !through; i++) {
      laser.s.tick();
      through = laser.s.projectiles.some((p) => p.pierced?.size === 2) || row.every((m) => m.hp < 1e6);
    }
    expect(through).toBe(true);

    const fan = setup('crystalQueen');
    fan.add(4);
    let most = 0;
    for (let i = 0; i < 80; i++) {
      fan.s.tick();
      most = Math.max(most, fan.s.projectiles.length);
    }
    expect(most).toBeGreaterThanOrEqual(3);

    const bite = setup('caveLord');
    const prey = bite.add(3);
    let poisoned = false;
    for (let i = 0; i < 160; i++) {
      bite.s.tick();
      poisoned ||= !!prey.poison;
    }
    expect(poisoned).toBe(true);
    expect(prey.slowMs).toBeGreaterThan(0);

    const smith = setup('abyssalSmith');
    smith.add(3.5);
    let burn = false;
    for (let i = 0; i < 160; i++) {
      smith.s.tick();
      burn ||= smith.s.fields.some((f) => f.kind === 'burn' && f.pet);
    }
    expect(burn).toBe(true);
  });

  it('보스 펫은 0.86배, 일반 펫은 0.74배로 그리고 칩은 금빛·진홍이다', () => {
    expect(SPRITE_VIEW.bossPetMul).toBe(0.86);
    expect(SPRITE_VIEW.petMul).toBe(0.74);
    for (const id of BOSS_PET_IDS) expect(petHeight(id, true)).toBeGreaterThan(Math.max(...PET_IDS.map((x) => petHeight(x))));
    const chip = bossCaptureChip({ id: 'abyssalSmith', name: ABYSS_HIDDEN_BOSSES.abyssalSmith.name, first: true, level: 1 });
    expect(chip.cls).toBe('boss-pet');
    expect((chip.title + chip.text).length).toBeLessThanOrEqual(26);
  });

  it('펫 창에 포획 확률·천장·동행 능력·인장이 나온다', () => {
    const p = profileWith({ captured: { golem: { count: 2 } }, activeSlots: ['golem', null, null], bossCapturePity: { guardian: 4 } });
    expect(petsHtml(p)).toContain('4/15');
    const wild = petModal(p, 'guardian');
    for (const text of ['3.0%', '4/15', ABYSS_BOSS_PETS.guardian.utilDesc, ABYSS_BOSS_SEALS.guardian.name]) expect(wild).toContain(text);
    expect(wild).not.toContain('abyss-pet-equip');
    expect(petModal(p, 'golem')).toContain('abyss-pet-unequip');
  });
});

describe('7F 심연 장비와 세이브', () => {
  it('무기·부적·마법 부여·방어구가 25%씩 나온다', () => {
    const rng = createRng(11);
    const n = 8000;
    const count = {};
    for (let i = 0; i < n; i++) {
      const { slot } = ABYSS_EQUIPMENT[rollAbyssEquipment(rng, { depth: 60, tier: 2 }).base];
      count[slot] = (count[slot] ?? 0) + 1;
    }
    expect(Object.keys(count).sort()).toEqual([...ABYSS_EQUIP_SLOT_IDS].sort());
    for (const [slot, c] of Object.entries(count)) expect(Math.abs(c / n - 0.25), slot).toBeLessThan(0.02);
  });

  it('세이브 버전은 7 그대로이고 예전 기록은 모양도 바뀌지 않는다', () => {
    expect(SAVE_VERSION).toBe(7);
    const old = { captured: { oreSlime: { count: 3, level: 2 } }, activeSlots: ['oreSlime', null, null] };
    expect(cleanPets(old)).toEqual(old);
    const now = cleanPets({ ...old, captured: { ...old.captured, golem: { count: 4, level: 9 } }, bossCapturePity: { golem: 3, guardian: 99, nobody: 2, caveLord: -1 } });
    expect(now.captured.golem).toEqual({ count: 4, level: 3 });
    expect(now.bossCapturePity).toEqual({ golem: 3, guardian: 14 });
  });
});
