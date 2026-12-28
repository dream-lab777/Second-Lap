// MVP 6M: 넓어진 층, 화면 밖 컬링 재료, 숨겨진 마을 3곳(안전 구역·샘·사람들), 석판 10편, 이야기 세이브
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { AbyssMap, TILE_CODES as T, VILLAGE_SPOTS, boundsOfRow, villageAt } from '../../src/core/abyss/AbyssMap.js';
import { DimensionArena } from '../../src/core/abyss/DimensionArena.js';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { defaultAbyss, cleanAbyss } from '../../src/core/abyss/abyssProfile.js';
import { interact, buyItem, seePrologue, chooseBlessing } from '../../src/core/abyss/abyssCommands.js';
import { SaveStorage, SAVE_VERSION } from '../../src/core/saveStorage.js';
import { ABYSS_MAP } from '../../src/data/abyssBalance.js';
import { ABYSS_MONSTERS } from '../../src/data/abyssMonsters.js';
import { TICK_MS } from '../../src/data/balance.js';
import { ABYSS_VILLAGES, VILLAGE_IDS, VILLAGE_LAYOUT, SPRING_BLESSINGS, LORE_TABLETS, floorOf } from '../../src/data/abyssVillages.js';
import { LORE_IDS, LORE_LOGS, PROLOGUE, PROLOGUE_ID, VILLAGE_STORY, giftId } from '../../src/data/abyssStory.js';
import { ARMORS } from '../../src/data/armors.js';

const CHUNKS = 12; // 25m × 12 = 300m
const mapOf = (seed) => {
  const map = new AbyssMap(seed);
  for (let i = 0; i < CHUNKS; i++) map.chunk(i);
  return map;
};
const objectsOf = (map) => Array.from({ length: CHUNKS }, (_, i) => map.chunk(i).objects).flat();
const drain = (s, type) => s.drainEvents().filter((e) => e.type === type);
const place = (s, x, y) => Object.assign(s.hero, { x, y, prevX: x, prevY: y });
/** 마을 한가운데에 선 판. 몬스터는 치운다 */
const inVillage = (id, profile = defaultAbyss(), seed = 7) => {
  const s = new AbyssState({ profile, seed });
  const v = VILLAGE_SPOTS[id];
  s.map.chunk(Math.floor(v.y / ABYSS_MAP.chunkRows));
  place(s, v.x, v.y);
  s.update(TICK_MS);
  s.monsters = [];
  return { s, v };
};
const goTo = (s, kind, village = s.village) => {
  const o = s.activeObjects.find((e) => e.kind === kind && (!village || e.village === village));
  place(s, o.x, o.y);
  return o;
};

describe('층별 폭', () => {
  it('예전(29칸)보다 넓고 깊을수록 넓어지며, 마을 층은 마을 쪽으로 더 넓다', () => {
    const width = (y) => boundsOfRow(y).right - boundsOfRow(y).left + 1;
    expect([20, 85, 125].map(width)).toEqual(ABYSS_MAP.actWidths);
    expect(width(20) / ABYSS_MAP.baseWidth).toBeGreaterThanOrEqual(1.25);
    for (const id of VILLAGE_IDS) {
      const v = VILLAGE_SPOTS[id];
      const [inside, below] = [boundsOfRow(v.y), boundsOfRow(v.top + VILLAGE_LAYOUT.rows + 2)];
      const wide = v.side > 0 ? inside.right - below.right : below.left - inside.left;
      expect(wide, id).toBe(VILLAGE_LAYOUT.extraWidth);
      expect(inside.left).toBeGreaterThanOrEqual(1);
      expect(inside.right).toBeLessThanOrEqual(ABYSS_MAP.width - 2);
    }
  });

  it('경계 밖은 모두 부술 수 없는 벽이고, 경계 안에는 팔 수 있는 칸이 있다', () => {
    const map = mapOf(3);
    for (let y = 1; y < CHUNKS * ABYSS_MAP.chunkRows; y++) {
      const { left, right } = map.boundsOf(y);
      for (let x = 0; x < map.width; x++) {
        if (x < left || x > right) expect(map.isSolid(x, y), `${x},${y}`).toBe(true);
      }
      let open = 0;
      for (let x = left; x <= right; x++) if (map.get(x, y) !== T.wall) open += 1;
      expect(open, `${y}m`).toBeGreaterThan(0);
    }
  });

  it('화면이 어디를 보든(지도 밖 포함) 타일·안개·경계 조회가 안전하다', () => {
    for (const map of [mapOf(5), new DimensionArena()]) {
      for (const [x0, y0] of [[-9, -9], [map.width - 5, 40], [30, 2], [0, 290]]) {
        for (let y = y0; y < y0 + 26; y++) {
          for (let x = x0; x < x0 + 43; x++) {
            expect(map.get(x, y)).toEqual(expect.any(Number));
            expect(map.fogAt(x, y)).toEqual(expect.any(Number));
          }
          expect(map.boundsOf(y).left).toBeLessThan(map.boundsOf(y).right);
        }
      }
    }
  });

  it('화면 밖 칸은 그리지 않는다: 타일 그림 수는 지도 폭이 아니라 보이는 열 수로 정한다', () => {
    const src = readFileSync('src/view/AbyssWorldView.js', 'utf8');
    expect(src).toContain('view.width / TILE');
    expect(src).not.toContain('r * W + x');
    expect(src).toContain('_onScreen(');
  });
});

describe('숨겨진 마을', () => {
  it('5층 오른쪽 끝, 15층 왼쪽 끝, 25층 오른쪽 끝에 있다', () => {
    expect(VILLAGE_IDS.map((id) => [ABYSS_VILLAGES[id].name, floorOf(VILLAGE_SPOTS[id].y), ABYSS_VILLAGES[id].side])).toEqual([
      ['등불 쉼터', 5, 1], ['잊힌 기록소', 15, -1], ['마지막 모닥불', 25, 1],
    ]);
    for (const id of VILLAGE_IDS) {
      const v = VILLAGE_SPOTS[id];
      const { left, right } = boundsOfRow(v.y);
      expect(v.side > 0 ? right - v.x : v.x - left, id).toBeLessThanOrEqual(VILLAGE_LAYOUT.inset);
    }
  });

  it('어느 시드에서나 모닥불·천막·샘·사람 셋이 안전 구역 안 빈칸에, 이정표가 마을 쪽을 가리키며 선다', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const map = mapOf(seed);
      const objects = objectsOf(map);
      for (const id of VILLAGE_IDS) {
        const mine = objects.filter((o) => o.village === id);
        const inside = mine.filter((o) => o.kind !== 'signpost');
        expect(inside.map((o) => o.kind).sort()).toEqual(['campfire', 'elder', 'keeper', 'scholar', 'spring', 'tent']);
        for (const o of inside) {
          expect(villageAt(o.x, o.y)?.id).toBe(id);
          expect(map.isSolid(o.x, o.y)).toBe(false);
        }
        const signs = mine.filter((o) => o.kind === 'signpost');
        expect(signs).toHaveLength(VILLAGE_LAYOUT.signposts.length);
        for (const o of signs) {
          expect(o.side).toBe(ABYSS_VILLAGES[id].side);
          expect(Math.sign(VILLAGE_SPOTS[id].x - o.x)).toBe(o.side);
          expect(map.isSolid(o.x, o.y)).toBe(false);
        }
      }
      // 상자·상인·포탈·석판은 마을 안에 생기지 않는다
      for (const o of objects) if (!o.village) expect(villageAt(o.x, o.y), o.kind).toBeNull();
    }
  });

  it('처음 들어가면 이름을 알리고 기록하며, 두 번째부터는 처음이 아니다', () => {
    const profile = defaultAbyss();
    const { s } = inVillage('lanternRest', profile);
    expect(drain(s, 'villageEntered')).toMatchObject([{ id: 'lanternRest', name: '등불 쉼터', first: true }]);
    expect(s.profile.discoveredVillages).toEqual(['lanternRest']);
    const again = inVillage('lanternRest', s.profile);
    expect(drain(again.s, 'villageEntered')).toMatchObject([{ first: false }]);
    expect(again.s.profile.discoveredVillages).toEqual(['lanternRest']);
  });

  it('몬스터는 안전 구역에 들어오지 못하고 영웅을 해치지 못한다', () => {
    const { s, v } = inVillage('lanternRest');
    const y = v.y;
    const x = v.x - VILLAGE_LAYOUT.rx - 2;
    for (let i = x - 3; i <= v.x; i++) for (const r of [-1, 0, 1]) s.map.set(i, y + r, T.empty);
    for (const id of ['oreSlime', 'sonicBat', 'caveMole', 'lavaImp']) s._addMonster(ABYSS_MONSTERS[id], x, y, { awake: true });
    expect(s.monsters.length).toBeGreaterThan(0);
    const hp = s.hero.hp;
    for (let t = 0; t < 20000; t += TICK_MS) {
      s.update(TICK_MS);
      for (const m of s.monsters) expect(villageAt(m.x, m.y)).toBeNull();
    }
    expect(s.hero.hp).toBe(hp);
    expect(s.village).toBe('lanternRest');
  });
});

describe('마을 사람과 샘', () => {
  it('장로: 첫 대화에서만 선물을 주고 이야기는 다시 들을 수 있다', () => {
    const profile = defaultAbyss();
    const { s } = inVillage('forgottenArchive', profile);
    s.drainEvents();
    goTo(s, 'elder');
    expect(s.applyCommand(interact()).ok).toBe(true);
    const [talk] = drain(s, 'dialogue');
    expect(talk).toMatchObject({ kind: 'elder', gift: ABYSS_VILLAGES.forgottenArchive.gift, pages: VILLAGE_STORY.forgottenArchive.elder });
    expect(s.loot.runes).toHaveLength(1);
    expect(s.profile.storyLogs).toContain(giftId('forgottenArchive'));
    s.applyCommand(interact());
    expect(drain(s, 'dialogue')[0].gift).toBeUndefined();
    expect(s.loot.runes).toHaveLength(1);
  });

  it('학자: 못 찾은 룬워드의 추리 문구를, 다 찾았으면 히든 보스 단서를 준다', () => {
    const { s } = inVillage('lanternRest');
    s.drainEvents();
    goTo(s, 'scholar');
    s.applyCommand(interact());
    const [talk] = drain(s, 'dialogue');
    expect(talk.pages).toHaveLength(2);
    expect(talk.pages[1][1]).toMatch(/^\[.+\] ".+"$/);
  });

  it('샘: 한 번만 모두 회복하고 축복 하나를 고른다', () => {
    const { s } = inVillage('lanternRest');
    goTo(s, 'spring');
    s.hero.hp = 1;
    const speed = s.stats.moveSpeed;
    s.drainEvents();
    s.applyCommand(interact());
    const events = s.drainEvents();
    expect(events.some((e) => e.type === 'springHeal')).toBe(true);
    expect(events.find((e) => e.type === 'dialogue').choices).toEqual(Object.keys(SPRING_BLESSINGS));
    expect(s.hero.hp).toBe(s.hero.maxHp);
    // 고르지 않고 닫았으면 다시 열어 고를 수 있지만 회복은 한 번뿐
    s.hero.hp = 1;
    s.applyCommand(interact());
    expect(s.hero.hp).toBe(1);
    expect(s.applyCommand(chooseBlessing('swift')).ok).toBe(true);
    expect(s.stats.moveSpeed).toBeCloseTo(speed * SPRING_BLESSINGS.swift.mods.moveSpeedMul);
    expect(s.applyCommand(interact()).ok).toBe(false);
    expect(s.applyCommand(chooseBlessing('digger')).ok).toBe(false);
    expect(s.blessing).toBe('swift');
  });

  it('캠프 상인: 정수로 산 방어구와 재료가 바로 원정으로 간다', () => {
    const profile = { ...defaultAbyss(), essence: 5000 };
    const { s } = inVillage('lanternRest', profile);
    goTo(s, 'keeper');
    s.drainEvents();
    s.applyCommand(interact());
    expect(drain(s, 'shopOpen')).toHaveLength(1);
    const o = s.objects.find((e) => e.id === s.shop.id);
    const gear = o.stock.findIndex((e) => e.kind === 'gear');
    const mat = o.stock.findIndex((e) => e.kind === 'material');
    expect(ARMORS[o.stock[gear].recipe]).toBeTruthy();
    expect(s.applyCommand(buyItem(gear)).ok).toBe(true);
    expect(s.applyCommand(buyItem(mat)).ok).toBe(true);
    expect(s.applyCommand(buyItem(mat)).ok).toBe(false); // 다 팔림
    expect(s.loot.gear).toHaveLength(1);
    expect(s.loot.banked[o.stock[mat].id]).toBe(o.stock[mat].count);
  });
});

describe('고대 석판과 탐사 일지', () => {
  it('10편을 겹치지 않고 이야기 순서로 모으고, 다 모은 뒤에는 보상이 줄어든다', () => {
    const profile = defaultAbyss();
    const s = new AbyssState({ profile, seed: 11 });
    s.monsters = [];
    s.drainEvents();
    const got = [];
    for (let i = 0; i < LORE_IDS.length + 1; i++) {
      s.objects.push({ id: `t${i}`, kind: 'tablet', x: Math.round(s.hero.x), y: Math.round(s.hero.y) });
      s.applyCommand(interact());
      const [e] = drain(s, 'dialogue');
      got.push(e);
      // 같은 석판을 다시 읽으면 글만 보이고 보상은 없다
      s.applyCommand(interact());
      expect(drain(s, 'dialogue')[0]).toMatchObject({ logId: e.logId, reward: null });
      s.objects.pop();
    }
    expect(got.slice(0, 10).map((e) => e.logId)).toEqual(LORE_IDS);
    expect(got.slice(0, 10).every((e) => e.isNew && e.reward.exp > 0 && e.reward.essence > 0)).toBe(true);
    expect(got[10].isNew).toBe(false);
    expect(got[10].reward.exp).toBeLessThan(got[0].reward.exp);
    expect(s.profile.storyLogs.filter((id) => LORE_IDS.includes(id))).toHaveLength(10);
  });

  it('석판은 입구 아래 여러 깊이에 나오고 글은 2~4줄이다', () => {
    let count = 0;
    for (let seed = 1; seed <= 20; seed++) {
      for (const o of objectsOf(mapOf(seed))) {
        if (o.kind !== 'tablet') continue;
        count += 1;
        expect(o.y).toBeGreaterThanOrEqual(LORE_TABLETS.fromDepth);
      }
    }
    expect(count / 20).toBeGreaterThan(2);
    expect(LORE_IDS).toHaveLength(10);
    for (const id of LORE_IDS) {
      expect(LORE_LOGS[id].lines.length).toBeGreaterThanOrEqual(2);
      expect(LORE_LOGS[id].lines.length).toBeLessThanOrEqual(4);
    }
  });

  it('프롤로그 3컷은 한 번 보면 기록되어 다시 나오지 않는다', () => {
    expect(PROLOGUE).toHaveLength(3);
    const profile = defaultAbyss();
    const s = new AbyssState({ profile, seed: 1 });
    expect(s.profile.storyLogs).not.toContain(PROLOGUE_ID);
    s.applyCommand(seePrologue());
    s.applyCommand(seePrologue());
    expect(s.profile.storyLogs).toEqual([PROLOGUE_ID]);
  });

  it('storyLogs와 discoveredVillages가 세이브 v7에 그대로 남는다', () => {
    expect(SAVE_VERSION).toBe(7);
    const data = new Map();
    const store = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
    const abyss = { ...defaultAbyss(), storyLogs: [PROLOGUE_ID, 'log01', 'log02', giftId('lanternRest')], discoveredVillages: ['lanternRest', 'lastCampfire'] };
    new SaveStorage(store).set('abyss', abyss);
    const back = cleanAbyss(new SaveStorage(store).get('abyss'));
    expect(back.storyLogs).toEqual(abyss.storyLogs);
    expect(back.discoveredVillages).toEqual(abyss.discoveredVillages);
  });
});

describe('마을 그림', () => {
  it('8종이 64×64로 등록되고 파일이 있다', () => {
    const { village } = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8'));
    expect(Object.keys(village).sort()).toEqual([
      'npc_camp_keeper', 'npc_lore_scholar', 'npc_village_elder', 'obj_healing_spring', 'obj_lore_tablet', 'obj_village_campfire', 'obj_village_signpost', 'obj_village_tent',
    ]);
    for (const [name, d] of Object.entries(village)) {
      expect([d.width, d.height], name).toEqual([64, 64]);
      expect(existsSync(`public/assets/${d.url.split('?')[0]}`), name).toBe(true);
    }
  });
});
