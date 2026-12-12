import Phaser from 'phaser';
import { TILE, COLORS, toWorld } from './theme.js';
import { BLOCK_VARIANTS, CRACK_STAGES } from './textures.js';

const SHAKE_MS = 170;
const BURIED_TINT = 0x8f8f9c; // 아직 노출되지 않은 안쪽 블록은 어둡게

/** 덩어리(블록 전체)를 그린다: 흔들림, 균열, 체력에 따른 색 변화 */
export class LumpView {
  constructor(scene, grid) {
    this.scene = scene;
    this.grid = grid;
    this.items = new Map(); // 블록 index → { image, crack, x, y, shakeLeft }
    this.shaking = new Set();
    this.exposedCount = -1;

    const mid = toWorld((grid.size - 1) / 2);
    const floor = scene.add.graphics();
    floor.fillStyle(0x000000, 0.2).fillCircle(mid, mid + 10, TILE * 12.6);
    const blocks = grid.blocks.filter(Boolean);
    floor.fillStyle(COLORS.pit);
    for (const b of blocks) floor.fillRect(b.x * TILE - 1, b.y * TILE - 1, TILE + 2, TILE + 2);

    for (const block of blocks) {
      const x = toWorld(block.x);
      const y = toWorld(block.y);
      const variant = (block.x * 7 + block.y * 13) % BLOCK_VARIANTS;
      const image = scene.add.image(x, y, `block-${block.type}-${variant}`);
      this.items.set(block.index, { block, image, crack: null, x, y, shakeLeft: 0, dirX: 0, dirY: 0 });
    }
    this.glow = scene.add.image(mid, mid, 'glow').setTint(0xff7a4a).setBlendMode(Phaser.BlendModes.ADD).setDepth(5);
    this.refreshTints();
  }

  hit(block, fromX, fromY) {
    const item = this.items.get(block.index);
    if (!item) return;
    const dx = block.x - fromX;
    const dy = block.y - fromY;
    const len = Math.hypot(dx, dy) || 1;
    item.dirX = dx / len;
    item.dirY = dy / len;
    item.shakeLeft = SHAKE_MS;
    this.shaking.add(item);

    const stage = Math.min(CRACK_STAGES, Math.floor((1 - block.hp / block.maxHp) * (CRACK_STAGES + 1)));
    if (stage > 0) {
      item.crack ??= this.scene.add.image(item.x, item.y, 'crack-1').setDepth(1);
      item.crack.setTexture(`crack-${stage}`);
    }
    this._tint(item);
  }

  remove(block) {
    const item = this.items.get(block.index);
    if (!item) return;
    item.image.destroy();
    item.crack?.destroy();
    this.items.delete(block.index);
    this.shaking.delete(item);
  }

  refreshTints() {
    for (const item of this.items.values()) this._tint(item);
  }

  /** 체력이 줄수록 검붉게. 묻혀 있는 블록은 어둡게 (코어는 항상 밝게) */
  _tint({ block, image }) {
    const exposed = block.type === 'core' || this.grid.exposed.has(block.index);
    const base = Phaser.Display.Color.IntegerToColor(exposed ? 0xffffff : BURIED_TINT);
    const worn = Phaser.Display.Color.IntegerToColor(0x9a6a62);
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(base, worn, 100, (1 - block.hp / block.maxHp) * 100);
    image.setTint(Phaser.Display.Color.GetColor(c.r, c.g, c.b));
  }

  update(time, deltaMs) {
    for (const item of this.shaking) {
      item.shakeLeft = Math.max(0, item.shakeLeft - deltaMs);
      const k = item.shakeLeft / SHAKE_MS;
      const push = Math.sin(k * Math.PI * 3) * k * 4;
      const x = item.x + item.dirX * push;
      const y = item.y + item.dirY * push;
      item.image.setPosition(x, y).setScale(1 - k * 0.08);
      item.crack?.setPosition(x, y);
      if (item.shakeLeft === 0) this.shaking.delete(item);
    }
    if (this.glow.visible) this.glow.setScale(1 + Math.sin(time / 420) * 0.08).setAlpha(0.65 + Math.sin(time / 420) * 0.2);
  }

  /** 클리어 연출: 남은 블록이 중심에서 바깥으로 차례로 터진다 */
  collapse(onBlock) {
    this.glow.setVisible(false);
    const mid = toWorld((this.grid.size - 1) / 2);
    for (const item of [...this.items.values()]) {
      const delay = Math.hypot(item.x - mid, item.y - mid) * 2;
      this.scene.time.delayedCall(delay, () => {
        onBlock(item.block);
        this.remove(item.block);
      });
    }
  }
}
