import { describe, it, expect } from 'vitest';
import { City } from '../../src/core/City.js';
import { resolveArrival } from '../../src/core/combat.js';

const city = (owner, troops) => new City({ id: 'c', x: 0, y: 0, owner, troops });

describe('도착 판정', () => {
  it('아군 도시에는 합류', () => {
    const c = city('player', 10);
    expect(resolveArrival(c, { owner: 'player', count: 5 }).captured).toBe(false);
    expect(c.troops).toBe(15);
  });

  it('공격 병력이 더 많으면 점령하고 남은 병력이 주둔', () => {
    const c = city('neutral', 10);
    expect(resolveArrival(c, { owner: 'player', count: 15 }).captured).toBe(true);
    expect(c.owner).toBe('player');
    expect(c.troops).toBe(5);
  });

  it('공격 병력이 적거나 같으면 수비 성공', () => {
    const c = city('enemy', 10);
    resolveArrival(c, { owner: 'player', count: 10 });
    expect(c.owner).toBe('enemy');
    expect(c.troops).toBe(0);
  });

  it('3단계 도시는 방어력 +15%', () => {
    const c = city('enemy', 60); // 수비력 69
    resolveArrival(c, { owner: 'player', count: 65 });
    expect(c.owner).toBe('enemy');
    expect(c.troops).toBeCloseTo(4 / 1.15);

    const c2 = city('enemy', 60);
    resolveArrival(c2, { owner: 'player', count: 70 });
    expect(c2.owner).toBe('player');
    expect(c2.troops).toBeCloseTo(1);
  });
});
