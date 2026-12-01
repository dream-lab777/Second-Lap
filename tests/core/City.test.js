import { describe, it, expect } from 'vitest';
import { City, tierInfoFor } from '../../src/core/City.js';

describe('도시 등급', () => {
  it('병력 경계값에서 등급이 바뀐다', () => {
    expect(tierInfoFor(0).tier).toBe(1);
    expect(tierInfoFor(19.9).tier).toBe(1);
    expect(tierInfoFor(20).tier).toBe(2);
    expect(tierInfoFor(49.9).tier).toBe(2);
    expect(tierInfoFor(50).tier).toBe(3);
  });
});

describe('병력 생산', () => {
  it('1단계는 초당 1명', () => {
    const c = new City({ id: 'a', x: 0, y: 0, owner: 'player', troops: 0 });
    c.produce(1);
    expect(c.troops).toBeCloseTo(1);
  });

  it('2단계 +20%, 3단계 +40%', () => {
    const c2 = new City({ id: 'a', x: 0, y: 0, owner: 'player', troops: 20 });
    c2.produce(1);
    expect(c2.troops).toBeCloseTo(21.2);
    const c3 = new City({ id: 'b', x: 0, y: 0, owner: 'enemy', troops: 50 });
    c3.produce(1);
    expect(c3.troops).toBeCloseTo(51.4);
  });

  it('중립 도시는 생산하지 않는다', () => {
    const c = new City({ id: 'a', x: 0, y: 0, owner: 'neutral', troops: 10 });
    c.produce(5);
    expect(c.troops).toBe(10);
  });

  it('최대치(100)를 넘지 않는다', () => {
    const c = new City({ id: 'a', x: 0, y: 0, owner: 'player', troops: 99.5 });
    c.produce(10);
    expect(c.troops).toBe(100);
  });
});
