import { describe, it, expect } from 'vitest';
import { GameState } from '../../src/core/GameState.js';
import { sendCommand, retreatCommand } from '../../src/core/commands.js';
import { TROOP_SPEED_PX } from '../../src/data/balance.js';

// p(0) — n(120) — e(240), p와 e는 직접 연결되지 않음
const map = () => ({
  cities: [
    { id: 'p', type: 'city', x: 0, y: 0, owner: 'player', troops: 20 },
    { id: 'n', type: 'city', x: 120, y: 0, owner: 'neutral', troops: 5 },
    { id: 'e', type: 'city', x: 240, y: 0, owner: 'enemy', troops: 10 },
  ],
  edges: [['p', 'n'], ['n', 'e']],
});

/** 부대가 거리 d를 가는 데 필요한 ms */
const msFor = (d) => (d / TROOP_SPEED_PX) * 1000;

describe('GameState 기본', () => {
  it('고정 틱으로 진행 (100ms 단위)', () => {
    const s = new GameState(map());
    s.update(250);
    expect(s.tickCount).toBe(2);
    s.update(50);
    expect(s.tickCount).toBe(3);
  });

  it('맵의 경로를 양방향으로 읽는다', () => {
    const s = new GameState(map());
    expect(s.areConnected('p', 'n')).toBe(true);
    expect(s.areConnected('n', 'p')).toBe(true);
    expect(s.areConnected('p', 'e')).toBe(false);
  });

  it('경로를 게임 중에 추가할 수 있고 중복은 무시', () => {
    const s = new GameState(map());
    expect(s.addEdge('p', 'e')).not.toBeNull();
    expect(s.areConnected('e', 'p')).toBe(true);
    expect(s.addEdge('e', 'p')).toBeNull();
    expect(s.edges).toHaveLength(3);
  });
});

describe('출병', () => {
  it('기본 50% 출병', () => {
    const s = new GameState(map());
    expect(s.applyCommand(sendCommand('player', 'p', 'n'))).toBe(true);
    expect(s.getCity('p').troops).toBe(10);
    expect(s.troops[0].count).toBe(10);
  });

  it('100% 출병', () => {
    const s = new GameState(map());
    expect(s.applyCommand(sendCommand('player', 'p', 'n', 1))).toBe(true);
    expect(s.getCity('p').troops).toBe(0);
    expect(s.troops[0].count).toBe(20);
  });

  it('연결되지 않은 도시로는 출병 불가', () => {
    const s = new GameState(map());
    expect(s.applyCommand(sendCommand('player', 'p', 'e'))).toBe(false);
  });

  it('내 도시가 아니거나 같은 도시면 출병 불가', () => {
    const s = new GameState(map());
    expect(s.applyCommand(sendCommand('player', 'e', 'n'))).toBe(false);
    expect(s.applyCommand(sendCommand('player', 'p', 'p'))).toBe(false);
    expect(s.troops).toHaveLength(0);
  });

  it('잘못된 비율이나 병력 1 미만이면 출병 불가', () => {
    const s = new GameState(map());
    expect(s.applyCommand(sendCommand('player', 'p', 'n', 1.5))).toBe(false);
    expect(s.applyCommand(sendCommand('player', 'p', 'n', 0))).toBe(false);
    s.getCity('p').troops = 1.5;
    expect(s.applyCommand(sendCommand('player', 'p', 'n'))).toBe(false);
  });

  it('도착하면 중립 도시를 점령', () => {
    const s = new GameState(map());
    s.applyCommand(sendCommand('player', 'p', 'n'));
    s.update(msFor(120) - 100);
    expect(s.troops).toHaveLength(1);
    s.update(100);
    expect(s.troops).toHaveLength(0);
    expect(s.getCity('n').owner).toBe('player');
    expect(s.getCity('n').troops).toBe(5);
  });
});

describe('회군', () => {
  it('이동 중 회군하면 출발 도시로 돌아와 병력이 합류', () => {
    const s = new GameState(map());
    s.applyCommand(sendCommand('player', 'p', 'n')); // 10명 출발, p에 10 남음
    s.update(msFor(60)); // 절반 지점
    const troop = s.troops[0];
    expect(s.applyCommand(retreatCommand('player', troop.id))).toBe(true);
    expect(troop.toId).toBe('p');
    expect(troop.x).toBeCloseTo(60);

    const before = s.getCity('p').troops;
    s.update(msFor(60));
    expect(s.troops).toHaveLength(0);
    expect(s.getCity('n').owner).toBe('neutral'); // 목적지는 그대로
    // 돌아온 10명 + 그동안 생산된 병력
    expect(s.getCity('p').troops).toBeGreaterThanOrEqual(before + 10);
  });

  it('이미 회군 중이거나 남의 부대는 회군 불가', () => {
    const s = new GameState(map());
    s.applyCommand(sendCommand('player', 'p', 'n'));
    const id = s.troops[0].id;
    expect(s.applyCommand(retreatCommand('enemy', id))).toBe(false);
    expect(s.applyCommand(retreatCommand('player', id))).toBe(true);
    expect(s.applyCommand(retreatCommand('player', id))).toBe(false);
  });

  it('회군 중 출발 도시가 점령당했으면 도착 시 전투', () => {
    const s = new GameState(map());
    s.applyCommand(sendCommand('player', 'p', 'n')); // 10명
    s.update(msFor(60));
    s.applyCommand(retreatCommand('player', s.troops[0].id));
    const p = s.getCity('p');
    p.owner = 'enemy';
    p.troops = 3;
    s.update(msFor(60));
    expect(p.owner).toBe('player');
  });
});

describe('승패 판정', () => {
  it('적 도시를 모두 점령하면 승리', () => {
    const s = new GameState(map());
    s.getCity('e').owner = 'player';
    s.update(100);
    expect(s.result).toBe('win');
  });

  it('내 도시가 0개면 패배', () => {
    const s = new GameState(map());
    s.getCity('p').owner = 'enemy';
    s.update(100);
    expect(s.result).toBe('lose');
  });

  it('도시가 없어도 이동 중인 부대가 있으면 아직 진행 중', () => {
    const s = new GameState(map());
    s.applyCommand(sendCommand('player', 'p', 'n'));
    s.getCity('p').owner = 'enemy';
    s.update(100);
    expect(s.result).toBeNull();
  });

  it('게임이 끝나면 더 진행되지 않고 명령도 무시', () => {
    const s = new GameState(map());
    s.getCity('e').owner = 'player';
    s.update(100);
    const ticks = s.tickCount;
    s.update(1000);
    expect(s.tickCount).toBe(ticks);
    expect(s.applyCommand(sendCommand('player', 'p', 'n'))).toBe(false);
  });
});
