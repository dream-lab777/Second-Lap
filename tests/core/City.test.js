import { describe, it, expect } from 'vitest';
import { City, tierInfoFor } from '../../src/core/City.js';
import { TIERS, BASE_PRODUCTION_PER_SEC, MAX_TROOPS } from '../../src/data/balance.js';

const T2 = TIERS[1].min;
const T3 = TIERS[2].min;
const city = (owner, troops) => new City({ id: 'a', x: 0, y: 0, owner, troops });

describe('도시 등급', () => {
  it('병력 경계값에서 등급이 바뀐다', () => {
    expect(tierInfoFor(0).tier).toBe(1);
    expect(tierInfoFor(T2 - 0.1).tier).toBe(1);
    expect(tierInfoFor(T2).tier).toBe(2);
    expect(tierInfoFor(T3 - 0.1).tier).toBe(2);
    expect(tierInfoFor(T3).tier).toBe(3);
  });
});

describe('3단계 진화 보너스', () => {
  it('등급별 생산 배율: 기본 / +20% / +40%', () => {
    expect(city('player', 0).productionMul).toBe(1.0);
    expect(city('player', T2).productionMul).toBe(1.2);
    expect(city('player', T3).productionMul).toBe(1.4);
  });

  it('방어 배율은 3단계만 +15%', () => {
    expect(city('player', 0).defenseMul).toBe(1.0);
    expect(city('player', T2).defenseMul).toBe(1.0);
    expect(city('player', T3).defenseMul).toBe(1.15);
  });

  it('병력이 줄면 등급과 보너스도 내려간다', () => {
    const c = city('player', T3);
    c.troops = T3 - 1;
    expect(c.tier).toBe(2);
    expect(c.defenseMul).toBe(1.0);
  });

  it('type 필드 기본값은 city', () => {
    expect(city('player', 0).type).toBe('city');
  });
});

describe('병력 생산', () => {
  it('1단계는 기본 생산량', () => {
    const c = city('player', 0);
    c.produce(1);
    expect(c.troops).toBeCloseTo(BASE_PRODUCTION_PER_SEC);
  });

  it('2단계 +20%, 3단계 +40%', () => {
    const c2 = city('player', T2);
    c2.produce(1);
    expect(c2.troops).toBeCloseTo(T2 + BASE_PRODUCTION_PER_SEC * 1.2);
    const c3 = city('enemy', T3);
    c3.produce(1);
    expect(c3.troops).toBeCloseTo(T3 + BASE_PRODUCTION_PER_SEC * 1.4);
  });

  it('중립 도시는 생산하지 않는다', () => {
    const c = city('neutral', 10);
    c.produce(5);
    expect(c.troops).toBe(10);
  });

  it('최대치를 넘지 않는다', () => {
    const c = city('player', MAX_TROOPS - 0.5);
    c.produce(10);
    expect(c.troops).toBe(MAX_TROOPS);
  });
});
