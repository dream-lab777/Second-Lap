import { describe, it, expect } from 'vitest';
import { GameState } from '../../src/core/GameState.js';
import { sendCommand } from '../../src/core/commands.js';

const map = () => ({
  cities: [
    { id: 'p', x: 0, y: 0, owner: 'player', troops: 20 },
    { id: 'n', x: 120, y: 0, owner: 'neutral', troops: 5 },
    { id: 'e', x: 240, y: 0, owner: 'enemy', troops: 10 },
  ],
});

describe('GameState', () => {
  it('고정 틱으로 진행 (100ms 단위)', () => {
    const s = new GameState(map());
    s.update(250);
    expect(s.tickCount).toBe(2);
    s.update(50);
    expect(s.tickCount).toBe(3);
  });

  it('출병 시 병력 50%가 빠져나가 부대가 생긴다', () => {
    const s = new GameState(map());
    expect(s.applyCommand(sendCommand('player', 'p', 'n'))).toBe(true);
    expect(s.getCity('p').troops).toBe(10);
    expect(s.troops).toHaveLength(1);
    expect(s.troops[0].count).toBe(10);
  });

  it('내 도시가 아니거나 같은 도시면 출병 불가', () => {
    const s = new GameState(map());
    expect(s.applyCommand(sendCommand('player', 'e', 'n'))).toBe(false);
    expect(s.applyCommand(sendCommand('player', 'p', 'p'))).toBe(false);
    expect(s.troops).toHaveLength(0);
  });

  it('병력이 1 미만이면 출병 불가', () => {
    const s = new GameState(map());
    s.getCity('p').troops = 1.5;
    expect(s.applyCommand(sendCommand('player', 'p', 'n'))).toBe(false);
  });

  it('120px 거리는 1초 후 도착해 중립 도시를 점령', () => {
    const s = new GameState(map());
    s.applyCommand(sendCommand('player', 'p', 'n'));
    s.update(900);
    expect(s.troops).toHaveLength(1);
    s.update(100);
    expect(s.troops).toHaveLength(0);
    const n = s.getCity('n');
    expect(n.owner).toBe('player');
    expect(n.troops).toBe(5);
  });
});
