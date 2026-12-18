// 차원 포탈 너머의 폐쇄 석실 (MVP 5B). AbyssMap과 같은 조회 함수를 갖춰 AbyssState가 그대로 쓴다.
// 폭은 본 지도와 같게(view의 타일 묶음을 그대로 쓰도록) 두고, 가운데 size×size만 바닥이고 나머지는 벽이다.
// 부술 수 있는 타일이 없고 안개도 없다 (모두 시야 안)
import { ABYSS_MAP, ABYSS_PORTAL } from '../../data/abyssBalance.js';
import { TILE_CODES as T, FOG, tileDef } from './AbyssMap.js';

export class DimensionArena {
  constructor() {
    const { size, top } = ABYSS_PORTAL.arena;
    this.width = ABYSS_MAP.width;
    this.rows = top + size + 2;
    this.left = Math.floor((this.width - size) / 2);
    this.right = this.left + size - 1;
    this.top = top;
    this.bottom = top + size - 1;
    this.cx = Math.floor(this.width / 2);
    this.cy = top + Math.floor(size / 2);
    this.tiles = new Uint8Array(this.width * this.rows).fill(T.wall);
    for (let y = this.top; y <= this.bottom; y++) {
      for (let x = this.left; x <= this.right; x++) this.tiles[y * this.width + x] = T.arena;
    }
    this.version = 1;
    this.fogVersion = 1;
    this.openGates = new Set();
    this.isDimension = true;
  }

  inside(x, y) {
    return x >= 0 && x < this.width && y >= 0 && y < this.rows;
  }

  get(x, y) {
    x = Math.round(x);
    y = Math.round(y);
    return this.inside(x, y) ? this.tiles[y * this.width + x] : T.wall;
  }

  isSolid(x, y) {
    return tileDef(this.get(x, y)).solid;
  }

  isBreakable() {
    return false;
  }

  hpAt() {
    return 0;
  }

  maxHpOf() {
    return 0;
  }

  fogAt() {
    return FOG.VISIBLE;
  }

  damage() {
    return null;
  }

  set() {}

  openGate() {}

  updateVision() {
    return false;
  }

  get generatedRows() {
    return this.rows;
  }

  /** 아레나 안의 바닥 칸인지 */
  isFloor(x, y) {
    return x >= this.left && x <= this.right && y >= this.top && y <= this.bottom;
  }
}
