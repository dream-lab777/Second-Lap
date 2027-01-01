// 연락장 12~16번: 토벌전에서 멈춰 서는 소인, 모바일 더블탭 확대
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { GameState } from '../../src/core/GameState.js';
import { RAIDS } from '../../src/data/stages.js';
import { TICK_MS } from '../../src/data/balance.js';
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
