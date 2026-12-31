// 차원 포탈 너머의 폐쇄 석실 (MVP 5B). AbyssMap과 같은 조회 함수를 갖춰 AbyssState가 그대로 쓴다.
// 가운데 size×size만 바닥이고 나머지는 벽이다.
// 부술 수 있는 타일이 없고 안개도 없다 (모두 시야 안)
import { ABYSS_PORTAL } from '../../data/abyssBalance.js';
import { TILE_CODES as T, FOG, tileDef } from './AbyssMap.js';

export class DimensionArena {
  /** @param block 6Z 가운데에 지나갈 수 없는 block×block칸 (거암 자리). 바닥으로 보이지만 막혀 있다 */
  constructor({ size, top, width } = ABYSS_PORTAL.arena, block = 0) {
    this.blockR = block / 2;
    this.width = width;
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

  /** 카메라가 보여 줄 좌우 끝 (AbyssMap과 같은 모양) */
  boundsOf() {
    return { left: 0, right: this.width - 1 };
  }

  viewBoundsOf() {
    return this.boundsOf();
  }

  crackAt() {
    return null;
  }

  villageAt() {
    return null;
  }

  safeZoneAt() {
    return null;
  }

  onCampPath() {
    return false;
  }

  get(x, y) {
    x = Math.round(x);
    y = Math.round(y);
    return this.inside(x, y) ? this.tiles[y * this.width + x] : T.wall;
  }

  isSolid(x, y) {
    return tileDef(this.get(x, y)).solid || (this.blockR > 0 && Math.abs(Math.round(x) - this.cx) < this.blockR && Math.abs(Math.round(y) - this.cy) < this.blockR);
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
