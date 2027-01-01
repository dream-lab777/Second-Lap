// 연락장 12~16번: 토벌전에서 멈춰 서는 소인, 모바일 더블탭 확대
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { GameState } from '../../src/core/GameState.js';
import { RAIDS } from '../../src/data/stages.js';
import { TICK_MS } from '../../src/data/balance.js';
import { addGear, addRune, allRunes, applyForgeCommand, buildEquipment, defaultForge, findForgeRuneword } from '../../src/core/forgeLogic.js';
import { equipItem, extractAllRunes, mergeUnits, socketRune } from '../../src/core/commands.js';
import { actInfo, applyAbyssHubCommand, defaultAbyss, unsocketAllGems } from '../../src/core/abyss/abyssProfile.js';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { unsocketAllInRun } from '../../src/core/abyss/abyssCommands.js';
import { ABYSS_BOSSES } from '../../src/data/abyssMonsters.js';
import { ABYSS_MAP, ABYSS_SCALING } from '../../src/data/abyssBalance.js';
import { blocksTap, DOUBLE_TAP_MS } from '../../src/view/zoomGuard.js';

describe('토벌전에서 팔 블록이 떨어졌을 때', () => {
  const emptyRaid = (weapon) => {
    const s = new GameState({ stageNumber: 5, seed: 3, raid: 'golem', startUnits: [{ weapon, count: 3, rarity: 1 }] });
    return s;
  };

  it.each(['pickaxe', 'mage', 'hammer', 'sword'])('%s도 사거리 밖의 보스에게 걸어가 때린다', (weapon) => {
    const s = emptyRaid(weapon);
    s.turrets = [];
    for (const b of s.grid.blocks.filter(Boolean)) s._damageBlock(b.x, b.y, 1e9, s.units[0]);
    expect(s.grid.exposed.size).toBe(0);
    const [boss] = s.bosses;
    boss.groggyLeft = 1e9; // 보스는 가만히 있는다. 소인이 스스로 다가가야 한다
    const before = boss.hp;
    for (let t = 0; t < 400 && boss.hp === before; t++) s.update(TICK_MS);
    expect(boss.hp).toBeLessThan(before);
  });

  it('팔 블록이 남아 있으면 예전처럼 블록을 먼저 판다', () => {
    const s = new GameState({ stageNumber: 5, seed: 3, raid: 'golem', startUnits: [{ weapon: 'hammer', count: 1, rarity: 1 }] });
    s.update(TICK_MS);
    expect(s.units[0].foe ?? null).toBeNull();
    expect(s.units[0].target).toBeTruthy();
  });

  it('판이 끝날 때까지 아무 일도 하지 않고 서 있는 소인이 없다', () => {
    for (const { id, stage } of Object.values(RAIDS)) {
      const s = new GameState({ stageNumber: stage, seed: 1, raid: id, startUnits: ['pickaxe', 'mage', 'hammer', 'sword'].map((weapon) => ({ weapon, count: 4, rarity: 3 })) });
      let longest = 0;
      const still = new Map();
      for (let t = 0; t < 1200 && !s.isOver && !s.isPaused; t++) {
        s.update(TICK_MS);
        for (const u of s.units) {
          const idle = !u.attacking && !u.path.length && !(u.stunLeft > 0) && u.x === u.prevX && u.y === u.prevY;
          still.set(u.id, idle ? (still.get(u.id) ?? 0) + 1 : 0);
          longest = Math.max(longest, still.get(u.id));
        }
      }
      expect(longest * TICK_MS, id).toBeLessThan(1000);
    }
  });
});

describe('모두 빼기', () => {
  // 룬워드가 완성된 2소켓 무기를 입힌 상태
  const armed = (extractors) => {
    let meta = { forge: defaultForge(), materials: { runeExtractor: extractors } };
    const { item } = addGear(meta.forge, { recipe: 'w_pickaxe_iceCrystal_beetleShell', rarity: 2, sockets: 2 });
    const run = (c) => {
      const r = applyForgeCommand(meta, c, () => 0.5);
      if (r.ok) meta = r;
      return r;
    };
    for (const [i, id] of ['runeStone', 'runeStone'].entries()) run(socketRune(item.id, i, addRune(meta.forge, id, i + 1).rune.uid));
    run(equipItem('pickaxe', item.id));
    return { run, id: item.id, get meta() { return meta; }, get item() { return meta.forge.items.find((x) => x.id === item.id); } };
  };

  it('룬이 모두 가방으로 돌아오고, 추출석은 꺼낸 만큼만 쓰고, 능력치가 다시 계산된다', () => {
    const a = armed(5);
    const before = allRunes(a.meta.forge).map((r) => r.uid).sort();
    const stats = JSON.stringify(buildEquipment(a.meta.forge));
    const r = a.run(extractAllRunes(a.id));
    expect(r.event).toMatchObject({ type: 'runesExtracted', left: 0 });
    expect(a.item.sockets).toEqual([null, null]);
    expect(a.meta.materials.runeExtractor).toBe(3);
    expect(allRunes(a.meta.forge).map((x) => x.uid).sort()).toEqual(before);
    expect(findForgeRuneword(a.item.sockets)).toBeFalsy();
    expect(JSON.stringify(buildEquipment(a.meta.forge))).not.toBe(stats);
    expect(a.run(extractAllRunes(a.id)).ok).toBe(false); // 꺼낼 것이 없다
  });

  it('추출석이 모자라면 되는 만큼만 꺼내고 나머지는 소켓에 남는다. 하나도 없으면 아무 일도 없다', () => {
    const a = armed(1);
    expect(a.run(extractAllRunes(a.id)).event).toMatchObject({ left: 1 });
    expect(a.item.sockets.filter(Boolean)).toHaveLength(1);
    expect(allRunes(a.meta.forge)).toHaveLength(2);
    expect(a.meta.materials.runeExtractor ?? 0).toBe(0);
    expect(a.run(extractAllRunes(a.id)).ok).toBe(false);
    expect(a.item.sockets.filter(Boolean)).toHaveLength(1);
  });

  it('심연 보드: 젬은 보관함에 그대로 있고 소켓만 비며, 탐사 중에도 스킬이 바로 사라진다', () => {
    const p = defaultAbyss();
    expect(p.skillBoard.sockets.some((u) => u !== null)).toBe(true);
    const r = applyAbyssHubCommand(p, unsocketAllGems());
    expect(r.profile.skillBoard.sockets).toEqual(Array(6).fill(null));
    expect(r.profile.gems).toEqual(p.gems);
    expect(applyAbyssHubCommand(r.profile, unsocketAllGems()).ok).toBe(false);
    const s = new AbyssState({ profile: defaultAbyss(), seed: 2 });
    expect(s.applyCommand(unsocketAllInRun()).ok).toBe(true);
    expect(s.profile.skillBoard.sockets.every((u) => u === null)).toBe(true);
    for (let i = 0; i < 20; i++) s.tick();
  });
});

describe('심연 150m 너머의 보스 순환', () => {
  it('Act 4부터 동굴 군주 → 수정 여왕 → 심연의 거신이 돌아가며 나온다', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((a) => actInfo(a).boss)).toEqual(
      ['caveLord', 'crystalQueen', 'abyssColossus', 'caveLord', 'crystalQueen', 'abyssColossus', 'caveLord', 'crystalQueen'],
    );
  });

  it('누가 나오든 세기와 보상은 거신 기준이고 Act마다 1.35배다. Act 1~3은 그대로다', () => {
    const meet = (act) => {
      const s = new AbyssState({ profile: defaultAbyss(), seed: 5 });
      Object.assign(s.hero, { x: ABYSS_MAP.startX, y: act * ABYSS_MAP.bossEvery - 2 });
      s._checkArena();
      return s.boss;
    };
    const top = ABYSS_BOSSES.abyssColossus;
    for (const act of [4, 5, 6]) {
      const mul = ABYSS_SCALING.beyondMul ** (act - 3);
      const b = meet(act);
      expect(b.def.id).toBe(actInfo(act).boss);
      expect(b.maxHp).toBe(Math.round(top.hp * mul));
      expect(b.damage).toBeCloseTo(top.damage * mul);
      expect(b.essence).toBe(top.essence);
    }
    expect(meet(1)).toMatchObject({ maxHp: ABYSS_BOSSES.caveLord.hp, damage: ABYSS_BOSSES.caveLord.damage });
  });
});

describe('쓰러진 소인 수', () => {
  it('맞아서 쓰러진 소인만 센다. 3합체로 줄어든 인원과 심연 영웅은 세지 않는다', () => {
    const s = new GameState({ stageNumber: 1, seed: 1, startUnits: [{ weapon: 'sword', count: 5, rarity: 1 }] });
    s.applyCommand(mergeUnits('sword'));
    expect([s.units.length, s.unitsLost]).toEqual([3, 0]);
    s._damageUnit(s.units[0], 1e9);
    expect(s.unitsLost).toBe(1);
    s.units[1].isAbyssHero = true;
    s._damageUnit(s.units[1], 1e9);
    expect(s.unitsLost).toBe(1);
  });
});

describe('모바일 더블탭 확대 막기', () => {
  it('빈 곳을 빠르게 두 번 누르면 막고, 단추는 막지 않는다', () => {
    expect(blocksTap(1200, 1000, false)).toBe(true);
    expect(blocksTap(1200, 1000, true)).toBe(false);
    expect(blocksTap(1000 + DOUBLE_TAP_MS + 1, 1000, false)).toBe(false);
    expect(blocksTap(5, -Infinity, false)).toBe(false);
  });

  it('viewport가 확대를 막고 노치 대응은 그대로다', () => {
    const html = readFileSync('index.html', 'utf8');
    for (const part of ['maximum-scale=1.0', 'user-scalable=no', 'viewport-fit=cover']) expect(html).toContain(part);
  });
});
