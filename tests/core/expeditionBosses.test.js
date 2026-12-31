// 원정 15·20·25스테이지에 올라온 심연 보스 3종: 고유 패턴, 드롭, 그림, 포획 천장
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { GameState } from '../../src/core/GameState.js';
import { inCast } from '../../src/core/bossSkills.js';
import { stageInfo } from '../../src/core/stageProgress.js';
import { BOSS_BYPRODUCTS } from '../../src/data/gearDrops.js';
import { DROPS, MATERIALS } from '../../src/data/materials.js';
import { MONSTERS } from '../../src/data/monsters.js';
import { poolEntry } from '../../src/data/monsterPool.js';
import { RUNES } from '../../src/data/runes.js';
import { WEAPONS } from '../../src/data/weapons.js';
import { findSprite, parseManifest } from '../../src/view/assetLoader.js';
import { MONSTER_COLORS, MONSTER_VIEW } from '../../src/view/theme.js';
import { gridFrom } from './helpers.js';

const IDS = ['caveLord', 'crystalQueen', 'abyssColossus'];
const ROWS = Array(15).fill('...............');
/** 넓은 방에 보스 하나와 소인 n명 */
function duel(id, { units = 4, hpRatio = 1, ...opts } = {}) {
  const s = new GameState({ grid: gridFrom(ROWS), startUnits: [], startShards: 999, seed: 5, ...opts });
  const us = Array.from({ length: units }, (_, i) => s._spawn(WEAPONS.sword, 1, 7 + (i % 2), 9 + Math.floor(i / 2)));
  for (const u of us) u.hp = u.maxHp = 1e6;
  const [boss] = s._spawnMonsters([{ ...MONSTERS[id], hp: 1e6 }], 7, 5);
  boss.hp = boss.maxHp * hpRatio;
  s.drainEvents();
  return { s, boss, us };
}
const until = (s, type, ticks = 400) => {
  for (let i = 0; i < ticks; i++) {
    s.tick();
    const e = s.drainEvents().find((x) => x.type === type);
    if (e) return e;
  }
  return null;
};

describe('원정에 올라온 심연 보스', () => {
  it('15·20·25에 나오고 이름·그림·색·부산물·드롭이 모두 있다', () => {
    const assets = parseManifest(JSON.parse(readFileSync(new URL('../../public/assets/manifest.json', import.meta.url), 'utf8')));
    IDS.forEach((id, i) => {
      expect(stageInfo(15 + i * 5).bosses).toEqual([id]);
      expect(MONSTERS[id]).toMatchObject({ id, name: poolEntry(id).name });
      expect(findSprite(assets, 'abyssBoss', id)).toBeTruthy();
      expect(MONSTER_VIEW[id].radius).toBeGreaterThan(1);
      expect(MONSTER_COLORS[id]).toBeTruthy();
      expect(DROPS.monsters[id].some((d) => d.id === BOSS_BYPRODUCTS[id] && d.chance === 1)).toBe(true);
      for (const d of DROPS.monsters[id]) expect(MATERIALS[d.id] ?? RUNES[d.id], d.id).toBeTruthy();
      for (const skill of MONSTERS[id].skills.order) expect(MONSTERS[id][skill]).toBeTruthy();
    });
  });

  it('동굴 군주: 먹잇감 자리를 예고하고 그 자리로 뛰어내린다. 반피 아래면 두 번 뛴다', () => {
    const { s, boss } = duel('caveLord');
    const { cast } = until(s, 'bossCast');
    expect(cast).toMatchObject({ id: 'leap', shape: 'circle' });
    const land = until(s, 'bossQuake');
    expect([boss.x, boss.y]).toEqual([land.x, land.y]);
    const rage = duel('caveLord', { hpRatio: 0.4 });
    until(rage.s, 'bossQuake');
    expect(rage.boss.cast).toMatchObject({ id: 'leap', again: true });
    expect(until(rage.s, 'bossQuake', 30)).toBeTruthy();
    expect(rage.boss.cast).toBeNull();
  });

  it('수정 여왕: 십자 광선 네 줄, 반피 아래면 여덟 줄. 맞으면 느려진다', () => {
    const { s, us } = duel('crystalQueen');
    const { cast } = until(s, 'bossCast');
    expect(cast.lines).toHaveLength(4);
    until(s, 'monsterLaser');
    const hit = us.filter((u) => inCast(cast, u));
    expect(hit.length).toBeGreaterThan(0);
    for (const u of hit) expect(u.chillLeft).toBeGreaterThan(0);
    const rage = duel('crystalQueen', { hpRatio: 0.4 });
    expect(until(rage.s, 'bossCast').cast.lines).toHaveLength(8);
  });

  it('심연의 거신: 소인 머리 위 낙석을 예고하고 떨어뜨린다. 반피 아래면 더 많다', () => {
    const { s, us } = duel('abyssColossus', { units: 6 });
    const { cast } = until(s, 'bossCast');
    expect(cast).toMatchObject({ shape: 'circles' });
    expect(cast.spots).toHaveLength(3);
    const before = us.map((u) => u.hp);
    expect(until(s, 'bossRockfall').spots).toHaveLength(3);
    expect(us.some((u, i) => u.hp < before[i])).toBe(true);
    expect(until(duel('abyssColossus', { units: 6, hpRatio: 0.4 }).s, 'bossCast').cast.spots).toHaveLength(5);
  });

  it('쓰러뜨리면 심연과 같은 포획 천장을 굴린다', () => {
    for (const id of IDS) {
      const { s, boss, us } = duel(id, { bossCapture: { stat: 0, pity: { [id]: 14 } } });
      s._damageMonster(boss, 1e9, us[0]);
      expect(s.drainEvents().find((e) => e.type === 'bossCaptureRoll')).toMatchObject({ id, caught: true });
    }
  });
});
