import { BLOCK_TYPES } from '../data/balance.js';

const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * 정사각 격자. 칸은 블록이 있거나 비어 있다.
 * "열린 칸" = 바깥에서 걸어 들어올 수 있는 빈칸. 범위 피해로 안쪽에 생긴 밀폐된 구멍은 열린 칸이 아니다.
 * "노출된 블록" = 상하좌우 중 하나라도 열린 칸과 맞닿은 블록. 소인은 노출된 블록만 노릴 수 있다.
 */
export class BlockGrid {
  constructor(size) {
    this.size = size;
    this.blocks = new Array(size * size).fill(null);
    this.open = new Uint8Array(size * size);
    this.exposed = new Set(); // 노출된 블록 index
    this.remaining = {}; // 종류별 남은 블록 수
    this.version = 0; // 열린 칸이 바뀔 때마다 증가 (길찾기 캐시 무효화용)
    this.coreCenter = null; // 숨긴 3×3 코어의 가운데 칸 { x, y } (stageGenerator가 정한다)
  }

  index(x, y) {
    return y * this.size + x;
  }

  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.size && y < this.size;
  }

  blockAt(x, y) {
    return this.inside(x, y) ? this.blocks[this.index(x, y)] : null;
  }

  isOpen(x, y) {
    return this.inside(x, y) && this.open[this.index(x, y)] === 1;
  }

  isExposed(x, y) {
    return this.inside(x, y) && this.exposed.has(this.index(x, y));
  }

  /** 유물·둥지 힌트를 보여줄지: 자신이나 상하좌우 블록이 노출됐을 때 */
  isHinted(x, y) {
    return this.isExposed(x, y) || DIR4.some(([dx, dy]) => this.isExposed(x + dx, y + dy));
  }

  /** 초기 배치용. 모두 놓은 뒤 refreshOpen()을 호출해야 한다 */
  setBlock(x, y, type, hp = BLOCK_TYPES[type].hp) {
    const i = this.index(x, y);
    const prev = this.blocks[i];
    if (prev) this.remaining[prev.type]--;
    this.blocks[i] = { index: i, x, y, type, hp, maxHp: hp };
    this.remaining[type] = (this.remaining[type] ?? 0) + 1;
  }

  /**
   * 판 도중 열린 빈칸에 블록을 놓는다 (토벌전 동력 수정). 그 칸은 열린 칸에서 빠지고 블록은 바로 노출된다.
   * 주변 8칸이 비어 있는 자리에만 놓으므로 길이 끊기지 않는다 (호출하는 쪽이 고른다)
   */
  placeBlock(x, y, type, hp) {
    if (!this.isOpen(x, y) || this.blockAt(x, y)) return null;
    this.setBlock(x, y, type, hp);
    const i = this.index(x, y);
    this.open[i] = 0;
    this.exposed.add(i);
    this.version++;
    return this.blocks[i];
  }

  /** 격자 테두리의 빈칸에서 시작해 열린 칸과 노출 블록을 전부 다시 계산 */
  refreshOpen() {
    this.open.fill(0);
    this.exposed.clear();
    for (let k = 0; k < this.size; k++) {
      for (const [x, y] of [[k, 0], [k, this.size - 1], [0, k], [this.size - 1, k]]) {
        // 테두리에 놓인 블록은 격자 바깥과 맞닿아 있으므로 노출된 것으로 본다
        if (this.blockAt(x, y)) this.exposed.add(this.index(x, y));
        else this._openFrom(x, y);
      }
    }
  }

  /**
   * 블록 하나에 피해. 부서지면 열린 칸과 노출 블록을 갱신한다.
   * 아직 노출되지 않은 유물·둥지·포탑은 체력 1 아래로 내려가지 않는다.
   * @returns {{ block: object, destroyed: boolean } | null} 블록이 없으면 null
   */
  damage(x, y, amount) {
    const block = this.blockAt(x, y);
    if (!block) return null;
    const floor = BLOCK_TYPES[block.type].buried && !this.exposed.has(block.index) ? 1 : 0;
    block.hp = Math.max(floor, block.hp - amount);
    if (block.hp > 0) return { block, destroyed: false };

    this.blocks[block.index] = null;
    this.remaining[block.type]--;
    const wasExposed = this.exposed.delete(block.index);
    if (wasExposed) this._openFrom(x, y);
    return { block, destroyed: true };
  }

  /** (x, y)부터 이어진 빈칸을 열린 칸으로 만들고, 맞닿은 블록을 노출 처리 */
  _openFrom(x, y) {
    if (this.isOpen(x, y)) return;
    this.version++;
    this.open[this.index(x, y)] = 1;
    const stack = [[x, y]];
    while (stack.length) {
      const [cx, cy] = stack.pop();
      for (const [dx, dy] of DIR4) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!this.inside(nx, ny)) continue;
        const i = this.index(nx, ny);
        if (this.blocks[i]) this.exposed.add(i);
        else if (!this.open[i]) {
          this.open[i] = 1;
          stack.push([nx, ny]);
        }
      }
    }
  }
}
