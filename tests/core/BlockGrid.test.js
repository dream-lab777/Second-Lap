import { describe, it, expect } from 'vitest';
import { gridFrom } from './helpers.js';

describe('블록 노출 판정', () => {
  it('바깥과 맞닿은 블록만 노출된다', () => {
    const grid = gridFrom(['.....', '.sss.', '.sss.', '.sss.', '.....']);
    expect(grid.isExposed(1, 1)).toBe(true);
    expect(grid.isExposed(2, 1)).toBe(true);
    expect(grid.isExposed(2, 2)).toBe(false);
    expect(grid.exposed.size).toBe(8);
  });

  it('대각선으로만 맞닿으면 노출이 아니다', () => {
    const grid = gridFrom(['.....', '..s..', '.sss.', '..s..', '.....']);
    expect(grid.isExposed(2, 2)).toBe(false);
  });

  it('겉 블록이 부서지면 안쪽 블록이 노출된다', () => {
    const grid = gridFrom(['.....', '.sss.', '.sss.', '.sss.', '.....']);
    expect(grid.damage(2, 1, 999).destroyed).toBe(true);
    expect(grid.isOpen(2, 1)).toBe(true);
    expect(grid.isExposed(2, 1)).toBe(false);
    expect(grid.isExposed(2, 2)).toBe(true);
  });

  it('안쪽에 생긴 밀폐된 구멍은 주변 블록을 노출시키지 않는다', () => {
    const grid = gridFrom(['.......', '.sssss.', '.sssss.', '.sssss.', '.sssss.', '.sssss.', '.......']);
    grid.damage(3, 3, 999);
    expect(grid.isOpen(3, 3)).toBe(false);
    expect(grid.isExposed(3, 2)).toBe(false);

    // 바깥에서 뚫고 들어가 구멍과 이어지면 구멍 전체가 열린다
    grid.damage(3, 1, 999);
    grid.damage(3, 2, 999);
    expect(grid.isOpen(3, 3)).toBe(true);
    expect(grid.isExposed(3, 4)).toBe(true);
  });

  it('체력이 남으면 부서지지 않고, 빈칸은 null을 돌려준다', () => {
    const grid = gridFrom(['...', '.s.', '...']);
    const { block, destroyed } = grid.damage(1, 1, 1);
    expect(destroyed).toBe(false);
    expect(block.hp).toBe(block.maxHp - 1);
    expect(grid.damage(0, 0, 1)).toBeNull();
    expect(grid.damage(-1, 0, 1)).toBeNull();
  });
});
