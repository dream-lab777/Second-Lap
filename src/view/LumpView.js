import Phaser from 'phaser';
import { BLOCK_TYPES } from '../data/balance.js';
import { TILE, COLORS, TURRET_VIEW, CORE_HINT_VIEW, RAID_VIEW, toWorld } from './theme.js';
import { BLOCK_VARIANTS, CRACK_STAGES } from './textures.js';

const SHAKE_MS = 170;
const BOUNCE_MS = 260;
const BOUNCE_LAG_MS = 35; // 가운데에서 먼 블록일수록 늦게 떠오른다
const BURIED_TINT = 0x8f8f9c; // 아직 노출되지 않은 안쪽 블록은 어둡게
const HINT_TEXTURE = { relic: 'hint-relic', nest: 'hint-nest', eliteNest: 'hint-nest', turret: 'hint-turret' };

/**
 * 덩어리(블록 전체)를 그린다: 흔들림, 균열, 체력에 따른 색 변화.
 * 코어는 드러나기 전까지 중층 블록과 똑같이 그리고(위장), 노출된 코어 칸만 진짜 모습으로 바꾼다
 */
export class LumpView {
  /** @param themeTint 덩어리 테마 색 (theme.js의 THEME_VIEW). 모든 블록 색에 곱한다 */
  constructor(scene, grid, themeTint = 0xffffff) {
    this.scene = scene;
    this.grid = grid;
    this.themeTint = Phaser.Display.Color.IntegerToColor(themeTint);
    this.items = new Map(); // 블록 index → { image, crack, x, y, shakeLeft }
    this.shaking = new Set(); // 흔들리거나 떠오르는 중인 블록
    this.buried = []; // 유물·둥지·포탑 블록 (힌트 표시용)
    this.compasses = []; // 코어 탐지 신호 화살표 { image, leftMs, angle }
    this.coreRevealed = false;

    const mid = toWorld((grid.size - 1) / 2);
    const floor = scene.add.graphics();
    floor.fillStyle(0x000000, 0.2).fillCircle(mid, mid + 10, TILE * grid.size * 0.38);
    const blocks = grid.blocks.filter(Boolean);
    floor.fillStyle(COLORS.pit);
    for (const b of blocks) floor.fillRect(b.x * TILE - 1, b.y * TILE - 1, TILE + 2, TILE + 2);

    for (const block of blocks) {
      const x = toWorld(block.x);
      const y = toWorld(block.y);
      const variant = (block.x * 7 + block.y * 13) % BLOCK_VARIANTS;
      const isBuried = !!BLOCK_TYPES[block.type].buried;
      const disguised = isBuried || block.type === 'core';
      const image = scene.add.image(x, y, `block-${disguised ? 'rock' : block.type}-${variant}`);
      const item = {
        block, image, variant, disguised, crack: null, hint: null, head: null, x, y, shakeLeft: 0, dirX: 0, dirY: 0, bounceLeft: 0, bouncePx: 0,
      };
      this.items.set(block.index, item);
      if (isBuried) this.buried.push(item);
    }
    const core = grid.coreCenter;
    this.glow = scene.add.image(toWorld(core?.x ?? 0), toWorld(core?.y ?? 0), 'glow')
      .setTint(0xff7a4a).setBlendMode(Phaser.BlendModes.ADD).setDepth(5).setVisible(false);
    this.refreshExposure();
  }

  /** 판 도중 솟아난 블록 (토벌전 동력 수정): 땅에서 튀어 오르듯 커진다. 테마 색은 입히지 않는다 */
  addBlock(block) {
    const x = toWorld(block.x);
    const y = toWorld(block.y);
    const variant = (block.x * 7 + block.y * 13) % BLOCK_VARIANTS;
    const image = this.scene.add.image(x, y, `block-${block.type}-${variant}`).setScale(0.2, 0).setDepth(0.5);
    this.scene.tweens.add({ targets: image, scaleX: 1, scaleY: 1, duration: RAID_VIEW.riseMs, ease: 'Back.Out' });
    const item = {
      block, image, variant, disguised: false, keepColor: true, crack: null, hint: null, head: null, x, y,
      shakeLeft: 0, dirX: 0, dirY: 0, bounceLeft: 0, bouncePx: 0,
    };
    this.items.set(block.index, item);
  }

  /** 코어가 처음 드러났다: 빛이 켜지고 노출된 코어 칸이 진짜 모습이 된다 */
  revealCore() {
    this.coreRevealed = true;
    if (this.grid.coreCenter) this.glow.setVisible(true);
    this.refreshExposure();
  }

  /**
   * 코어 탐지 신호: 부순 자리에서 코어 쪽을 가리키는 금빛·청록 화살표가 잠깐 맥동한다.
   * 거리를 알려 주지 않고 방향만 은은하게 보여 준다
   */
  coreHint({ x, y, coreX, coreY }) {
    const angle = Math.atan2(coreY - y, coreX - x);
    const { offset, ms } = CORE_HINT_VIEW;
    const image = this.scene.add.image(toWorld(x + Math.cos(angle) * offset), toWorld(y + Math.sin(angle) * offset), 'compass')
      .setRotation(angle).setDepth(7).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    this.compasses.push({ image, leftMs: ms, angle, x, y });
  }

  /** 포탑이 깨어났다: 금속 받침과 붉은 렌즈 */
  activateTurret(turret) {
    const item = this.items.get(turret.block.index);
    if (!item) return;
    item.image.setTexture(`block-turret-${item.variant}`);
    item.disguised = false;
    item.hint?.destroy();
    item.hint = null;
    item.head = this.scene.add.image(item.x, item.y, 'turret-head').setTint(TURRET_VIEW.lens).setDepth(1.6);
    this._tint(item);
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

  /** 망치 충격: 주변 블록이 떠올랐다 내려앉는다. 이미 떠 있는 블록은 건드리지 않는다 */
  bounce(cx, cy, radius, px) {
    const x0 = Math.round(cx);
    const y0 = Math.round(cy);
    for (let y = y0 - radius; y <= y0 + radius; y++) {
      for (let x = x0 - radius; x <= x0 + radius; x++) {
        const item = this.items.get(this.grid.index(x, y));
        if (!item || item.block.x !== x || item.bounceLeft > 0) continue;
        item.bounceLeft = BOUNCE_MS + Math.hypot(x - x0, y - y0) * BOUNCE_LAG_MS;
        item.bouncePx = px;
        this.shaking.add(item);
      }
    }
  }

  remove(block) {
    const item = this.items.get(block.index);
    if (!item) return;
    item.image.destroy();
    item.crack?.destroy();
    item.hint?.destroy();
    item.head?.destroy();
    this.buried = this.buried.filter((b) => b !== item);
    this.items.delete(block.index);
    this.shaking.delete(item);
  }

  /** 블록이 부서져 노출 상태가 바뀌었을 때 호출 */
  refreshExposure() {
    for (const item of this.items.values()) {
      // 노출된 코어 칸은 위장을 벗는다
      if (item.disguised && item.block.type === 'core' && this.grid.exposed.has(item.block.index)) {
        item.disguised = false;
        item.image.setTexture(`block-core-${item.variant}`);
      }
      this._tint(item);
    }
    for (const item of this.buried) {
      const { block } = item;
      if (item.hint || item.head || !this.grid.isHinted(block.x, block.y)) continue;
      item.hint = this.scene.add.image(item.x, item.y, HINT_TEXTURE[block.type]).setDepth(1.5);
      if (block.type === 'eliteNest') item.hint.setScale(1.2);
    }
  }

  /** 체력이 줄수록 검붉게. 묻혀 있는 블록은 어둡게 (드러난 코어는 항상 밝게) */
  _tint({ block, image, disguised, keepColor }) {
    if (keepColor) {
      // 동력 수정: 제 색을 지키고 금이 갈수록 조금 어두워진다
      const k = 0.55 + 0.45 * (block.hp / block.maxHp);
      image.setTint(Phaser.Display.Color.GetColor(255 * k, 255 * k, 255 * k));
      return;
    }
    const exposed = (block.type === 'core' && !disguised) || this.grid.exposed.has(block.index);
    const base = Phaser.Display.Color.IntegerToColor(exposed ? 0xffffff : BURIED_TINT);
    const worn = Phaser.Display.Color.IntegerToColor(0x9a6a62);
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(base, worn, 100, (1 - block.hp / block.maxHp) * 100);
    const t = this.themeTint;
    image.setTint(Phaser.Display.Color.GetColor((c.r * t.red) / 255, (c.g * t.green) / 255, (c.b * t.blue) / 255));
  }

  /** [자가 수복] 회복한 블록의 색과 균열을 되돌린다 */
  repaired(blocks) {
    for (const block of blocks) {
      const item = this.items.get(block.index);
      if (!item) continue;
      const stage = Math.min(CRACK_STAGES, Math.floor((1 - block.hp / block.maxHp) * (CRACK_STAGES + 1)));
      if (stage === 0) {
        item.crack?.destroy();
        item.crack = null;
      } else {
        item.crack?.setTexture(`crack-${stage}`);
      }
      this._tint(item);
    }
  }

  update(time, deltaMs) {
    for (const item of this.shaking) {
      item.shakeLeft = Math.max(0, item.shakeLeft - deltaMs);
      const k = item.shakeLeft / SHAKE_MS;
      const push = Math.sin(k * Math.PI * 3) * k * 4;
      item.bounceLeft = Math.max(0, item.bounceLeft - deltaMs);
      const lift = Math.sin(Math.min(1, item.bounceLeft / BOUNCE_MS) * Math.PI);
      const x = item.x + item.dirX * push;
      const y = item.y + item.dirY * push - lift * item.bouncePx;
      const scale = 1 - k * 0.08 + lift * item.bouncePx * 0.012;
      item.image.setPosition(x, y).setScale(scale);
      item.crack?.setPosition(x, y).setScale(scale);
      item.hint?.setPosition(x, y);
      item.head?.setPosition(x, y);
      if (item.shakeLeft === 0 && item.bounceLeft === 0) this.shaking.delete(item);
    }
    for (const c of this.compasses) {
      c.leftMs -= deltaMs;
      const t = 1 - c.leftMs / CORE_HINT_VIEW.ms; // 0 → 1
      const color = CORE_HINT_VIEW.colors[Math.floor(time / 260) % CORE_HINT_VIEW.colors.length];
      const push = Math.sin(t * Math.PI * 3) * 0.12;
      c.image.setTint(color).setAlpha(CORE_HINT_VIEW.alpha * Math.sin(Math.min(1, t) * Math.PI))
        .setPosition(toWorld(c.x + Math.cos(c.angle) * (CORE_HINT_VIEW.offset + push)), toWorld(c.y + Math.sin(c.angle) * (CORE_HINT_VIEW.offset + push)));
      if (c.leftMs <= 0) c.image.destroy();
    }
    this.compasses = this.compasses.filter((c) => c.leftMs > 0);
    for (const item of this.buried) {
      if (item.head) {
        item.head.setAlpha(0.75 + Math.sin(time / 140 + item.x) * 0.25);
        continue;
      }
      if (!item.hint) continue;
      if (item.block.type === 'turret') {
        item.hint.setAlpha(0.45 + Math.abs(Math.sin(time / 240 + item.y)) * 0.45);
      } else if (item.block.type === 'relic') {
        item.hint.setAlpha(0.6 + Math.abs(Math.sin(time / 300 + item.x)) * 0.4);
      } else {
        // 심장처럼 두근거리며 떨린다
        const beat = Math.max(0, Math.sin(time / 170 + item.x)) ** 2;
        item.hint.setAlpha(0.6 + beat * 0.4);
        if (!this.shaking.has(item)) {
          const jitter = Math.sin(time / 23 + item.y) * beat * 1.6;
          item.image.setX(item.x + jitter);
          item.hint.setX(item.x + jitter);
        }
      }
    }
    if (this.glow.visible) this.glow.setScale(1 + Math.sin(time / 420) * 0.08).setAlpha(0.65 + Math.sin(time / 420) * 0.2);
  }

  /** 클리어 연출: 남은 블록이 코어 자리에서 바깥으로 차례로 터진다 */
  collapse(onBlock) {
    this.glow.setVisible(false);
    const mid = toWorld((this.grid.size - 1) / 2);
    const cx = this.grid.coreCenter ? toWorld(this.grid.coreCenter.x) : mid;
    const cy = this.grid.coreCenter ? toWorld(this.grid.coreCenter.y) : mid;
    for (const item of [...this.items.values()]) {
      const delay = Math.hypot(item.x - cx, item.y - cy) * 2;
      this.scene.time.delayedCall(delay, () => {
        onBlock(item.block);
        this.remove(item.block);
      });
    }
  }
}
