import Phaser from 'phaser';
import { BLOCK_TYPES } from '../data/balance.js';
import { TILE, COLORS, TURRET_VIEW, CORE_HINT_VIEW, CORE_VIEW, RAID_VIEW, EXP_TILE_VIEW, SPRITE_VIEW, toWorld } from './theme.js';
import { sheetPose, tileKey } from './assetLoader.js';
import { BLOCK_VARIANTS, CRACK_STAGES } from './textures.js';

const SHAKE_MS = 90; // 7B 짧고 또렷한 움찔
const SHAKE_PX = 2;
const BOUNCE_MS = 260;
const BOUNCE_LAG_MS = 35; // 가운데에서 먼 블록일수록 늦게 떠오른다
const BURIED_TINT = 0x8f8f9c; // 아직 노출되지 않은 안쪽 블록은 어둡게
const WHITE = { red: 255, green: 255, blue: 255 };
const HINT_TEXTURE = { relic: 'hint-relic', nest: 'hint-nest', eliteNest: 'hint-nest', turret: 'hint-turret' };

/**
 * 덩어리(블록 전체)를 그린다: 흔들림, 균열, 체력에 따른 색 변화.
 * 코어는 드러나기 전까지 중층 블록과 똑같이 그리고(위장), 노출된 코어 칸만 진짜 모습으로 바꾼다.
 * 6D: 테마 타일 그림이 있으면 그것으로 그리고, 없는 종류만 코드 도트를 쓴다
 */
export class LumpView {
  /**
   * @param themeTint 덩어리 테마 색 (theme.js의 THEME_VIEW). 코드 도트 블록 색에 곱한다
   * @param themeId 테마 타일을 고를 이름 (rock, ice, machine, volcano)
   */
  constructor(scene, grid, themeTint = 0xffffff, themeId = 'rock') {
    this.scene = scene;
    this.grid = grid;
    this.themeId = themeId;
    this.posed = []; // 2프레임 그림을 쓰는 동력 수정
    this.turrets = []; // 깨어난 포탑 (2프레임 그림)
    this.themeTint = Phaser.Display.Color.IntegerToColor(themeTint);
    this.items = new Map(); // 블록 index → { image, crack, x, y, shakeLeft }
    this.shaking = new Set(); // 흔들리거나 떠오르는 중인 블록
    this.buried = []; // 유물·둥지·포탑 블록 (힌트 표시용)
    this.compasses = []; // 코어 탐지 신호 화살표 { image, leftMs, angle }
    this.glows = new Map(); // 드러난 코어 블록 index → 빛
    this.shimmers = new Map(); // 아직 숨은 코어 index → 희미한 반짝임 (남은 코어가 적을 때만)
    this.lit = new Set(); // 노출된 모습으로 이미 칠한 블록 index (바뀐 칸만 다시 칠한다)
    this.seen = null; // 마지막으로 화면 밖을 솎아 냈을 때의 카메라 범위
    this.shimmer = false; // 장면이 매 프레임 넣어 준다 (state.coreShimmer)

    const mid = toWorld((grid.size - 1) / 2);
    const floor = scene.add.graphics();
    floor.fillStyle(0x000000, 0.2).fillCircle(mid, mid + 10, TILE * grid.size * 0.38);
    const blocks = grid.blocks.filter((b) => b && !BLOCK_TYPES[b.type].immortal); // 6Z 거암은 BoulderView가 한 덩어리로 그린다
    // 바닥 타일이 깔려 있으면 비쳐 보이게 어둡게만 덮는다
    if (this._tile('floor')) floor.fillStyle(EXP_TILE_VIEW.pit.color, EXP_TILE_VIEW.pit.alpha);
    else floor.fillStyle(COLORS.pit);
    // 넓은 맵에서도 가볍게: 칸마다 그리지 않고 가로로 이어진 칸을 한 사각형으로 합친다
    for (const { x, y, n } of rowRuns(blocks)) {
      if (this._tile('floor')) floor.fillRect(x * TILE, y * TILE, n * TILE, TILE); // 반투명이라 겹치면 줄이 생긴다
      else floor.fillRect(x * TILE - 1, y * TILE - 1, n * TILE + 2, TILE + 2);
    }

    for (const block of blocks) {
      const x = toWorld(block.x);
      const y = toWorld(block.y);
      const variant = (block.x * 7 + block.y * 13) % BLOCK_VARIANTS;
      const isBuried = !!BLOCK_TYPES[block.type].buried;
      const disguised = isBuried || block.type === 'core';
      const image = scene.add.image(x, y, 'chip');
      const item = {
        block, image, variant, disguised, base: 1, tile: false, crack: null, hint: null, head: null, x, y, shakeLeft: 0, dirX: 0, dirY: 0, bounceLeft: 0, bouncePx: 0,
      };
      this._dress(item, disguised ? 'rock' : block.type);
      this.items.set(block.index, item);
      if (isBuried) this.buried.push(item);
      this._tint(item);
    }
    this.refreshExposure();
  }

  /** 이 테마의 타일 텍스처 이름. 없으면 null */
  _tile(kind) {
    return tileKey(this.scene, `tile_exp_${this.themeId}_${kind}`);
  }

  /** 블록 겉모습을 정한다: 테마 타일이 있으면 타일, 없으면 코드 도트 */
  _dress(item, type) {
    const key = this._tile(EXP_TILE_VIEW.kinds[type]);
    item.tile = !!key;
    item.image.setTexture(key ?? `block-${type}-${item.variant}`);
    item.base = key ? TILE / item.image.width : 1;
    // 바깥 블록은 좌우를 섞어 같은 무늬가 줄지어 보이지 않게
    item.image.setScale(item.base).setFlipX(!!key && type === 'shell' && item.variant === 1);
  }

  _crackKey(item, stage) {
    return `crack-${item.tile ? 'lit-' : ''}${stage}`;
  }

  /** 판 도중 솟아난 블록 (토벌전 동력 수정): 땅에서 튀어 오르듯 커진다. 테마 색은 입히지 않는다 */
  addBlock(block) {
    const x = toWorld(block.x);
    const y = toWorld(block.y);
    const variant = (block.x * 7 + block.y * 13) % BLOCK_VARIANTS;
    // 6D: 동력 수정은 빛이 깜빡이는 2프레임 그림
    const pose = sheetPose(this.scene, 'expObject', block.type, SPRITE_VIEW.expObject[block.type]);
    const image = this.scene.add.image(x, y, pose ? pose.sheet.key : `block-${block.type}-${variant}`).setDepth(pose ? 1.6 : 0.5);
    const grow = { x: 0.2, y: 0 };
    if (!pose) image.setScale(0.2, 0);
    this.scene.tweens.add(pose
      ? { targets: grow, x: 1, y: 1, duration: RAID_VIEW.riseMs, ease: 'Back.Out' }
      : { targets: image, scaleX: 1, scaleY: 1, duration: RAID_VIEW.riseMs, ease: 'Back.Out' });
    const item = {
      block, image, variant, pose, grow, base: 1, tile: !!pose, disguised: false, keepColor: true, crack: null, hint: null, head: null, x, y,
      shakeLeft: 0, dirX: 0, dirY: 0, bounceLeft: 0, bouncePx: 0,
    };
    this.items.set(block.index, item);
    if (pose) this.posed.push(item);
  }

  /** 코어 하나가 드러났다: 그 칸이 진짜 모습이 되고 빛이 켜진다 */
  revealCore({ x, y, index }) {
    if (!this.glows.has(index)) {
      this.glows.set(index, this.scene.add.image(toWorld(x), toWorld(y), 'glow')
        .setTint(0xff7a4a).setBlendMode(Phaser.BlendModes.ADD).setDepth(5).setScale(CORE_VIEW.glowScale));
    }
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

  /** 포탑이 깨어났다: 금속 받침과 붉은 렌즈. 6D 그림이 있으면 블록 위에 포탑이 올라선다 */
  activateTurret(turret) {
    const item = this.items.get(turret.block.index);
    if (!item) return;
    const pose = sheetPose(this.scene, 'expObject', 'turret', SPRITE_VIEW.expObject.turret);
    if (!pose) {
      item.image.setTexture(`block-turret-${item.variant}`).setScale(1);
      item.base = 1;
      item.tile = false;
    }
    item.disguised = false;
    item.hint?.destroy();
    item.hint = null;
    if (pose) {
      item.head = this.scene.add.image(item.x, item.y, pose.sheet.key).setDepth(1.7);
      Object.assign(item, { turret, turretPose: pose, facing: 1, fireLeft: 0, wake: { k: 0.3 } });
      this.scene.tweens.add({ targets: item.wake, k: 1, duration: 320, ease: 'Back.Out' });
      this.turrets.push(item);
    } else item.head = this.scene.add.image(item.x, item.y, 'turret-head').setTint(TURRET_VIEW.lens).setDepth(1.6);
    this._tint(item);
  }

  /** 광선을 쏜 순간: 발사 프레임을 잠깐 더 보여 준다 */
  turretFired({ turret, x }) {
    const item = this.items.get(turret.block.index);
    if (!item?.turretPose) return;
    item.fireLeft = SPRITE_VIEW.turretFireMs;
    if (Math.abs(x - turret.x) > 0.2) item.facing = Math.sign(x - turret.x);
  }

  /** 2프레임 포탑(조준·발사하면 프레임 1, 목표 쪽을 본다)과 동력 수정 */
  _drawPoses(time, deltaMs) {
    for (const item of this.turrets) {
      const { aim, x } = item.turret;
      item.fireLeft = Math.max(0, item.fireLeft - deltaMs);
      if (aim && Math.abs(aim.x - x) > 0.2) item.facing = Math.sign(aim.x - x);
      item.turretPose.apply(item.head, item.image.x, item.image.y, item.facing, !!aim || item.fireLeft > 0, item.wake.k, item.wake.k);
    }
    for (const item of this.posed) {
      const { x, y, grow, bump = 1 } = item;
      item.pose.apply(item.image, item.px ?? x, item.py ?? y, 1, Math.floor(time / SPRITE_VIEW.crystalFrameMs) % 2 === 1, grow.x * bump, grow.y * bump);
    }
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
      item.crack ??= this.scene.add.image(item.x, item.y, 'crack-1').setDepth(item.pose ? 1.65 : 1);
      item.crack.setTexture(this._crackKey(item, stage));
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
    for (const lights of [this.glows, this.shimmers]) {
      lights.get(block.index)?.destroy();
      lights.delete(block.index);
    }
    this.buried = this.buried.filter((b) => b !== item);
    this.turrets = this.turrets.filter((b) => b !== item);
    this.posed = this.posed.filter((b) => b !== item);
    this.items.delete(block.index);
    this.lit.delete(block.index);
    this.shaking.delete(item);
  }

  /** 블록이 부서져 노출 상태가 바뀌었을 때 호출 */
  refreshExposure() {
    for (const index of this.grid.exposed) {
      if (this.lit.has(index)) continue;
      this.lit.add(index);
      const item = this.items.get(index);
      if (!item) continue;
      // 노출된 코어 칸은 위장을 벗는다
      if (item.disguised && item.block.type === 'core') {
        item.disguised = false;
        this._dress(item, 'core');
      }
      this._tint(item);
    }
    for (const item of this.buried) {
      const { block } = item;
      if (item.hint || item.head || !this.grid.isHinted(block.x, block.y)) continue;
      if (block.type !== 'turret' && this._tile(EXP_TILE_VIEW.kinds[block.type])) {
        // 6D: 정체가 드러난 유물·둥지는 제 타일로 바뀌고 은은한 빛이 맥동한다
        this._dress(item, block.type);
        this._tint(item);
        item.hint = this.scene.add.image(item.x, item.y, 'orb').setDepth(1.5).setBlendMode(Phaser.BlendModes.ADD)
          .setTint(EXP_TILE_VIEW.hintGlow[block.type]).setScale(block.type === 'eliteNest' ? 2.6 : 1.9);
        item.glowHint = true;
        continue;
      }
      item.hint = this.scene.add.image(item.x, item.y, HINT_TEXTURE[block.type]).setDepth(1.5);
      if (block.type === 'eliteNest') item.hint.setScale(1.2);
    }
  }

  /** 체력이 줄수록 검붉게. 묻혀 있는 블록은 어둡게 (드러난 코어는 항상 밝게) */
  _tint({ block, image, disguised, keepColor, tile, glowHint, head, turretPose }) {
    if (keepColor) {
      // 동력 수정: 제 색을 지키고 금이 갈수록 조금 어두워진다
      const k = 0.55 + 0.45 * (block.hp / block.maxHp);
      image.setTint(Phaser.Display.Color.GetColor(255 * k, 255 * k, 255 * k));
      return;
    }
    const exposed = (block.type === 'core' && !disguised) || this.grid.exposed.has(block.index) || glowHint;
    const base = Phaser.Display.Color.IntegerToColor(exposed ? 0xffffff : tile ? EXP_TILE_VIEW.buriedTint : BURIED_TINT);
    const worn = Phaser.Display.Color.IntegerToColor(0x9a6a62);
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(base, worn, 100, (1 - block.hp / block.maxHp) * 100);
    if (turretPose) head.setTint(Phaser.Display.Color.GetColor(c.r, c.g, c.b));
    const t = tile ? WHITE : this.themeTint; // 타일 그림은 이미 테마 색이다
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
        item.crack?.setTexture(this._crackKey(item, stage));
      }
      this._tint(item);
    }
  }

  /** 화면 밖 블록은 그리지 않는다. 카메라가 반 칸 넘게 움직였거나 배율이 바뀌었을 때만 다시 고른다 */
  _cull() {
    const { width, height, zoom, scrollX, scrollY } = this.scene.cameras.main;
    const cx = scrollX + width / 2;
    const cy = scrollY + height / 2;
    const s = this.seen;
    if (s && s.zoom === zoom && s.width === width && s.height === height && Math.abs(s.cx - cx) < TILE / 2 && Math.abs(s.cy - cy) < TILE / 2) return;
    this.seen = { zoom, width, height, cx, cy };
    const hw = width / 2 / zoom + TILE * 1.5; // 흔들림과 반 칸 움직임을 덮을 여유
    const hh = height / 2 / zoom + TILE * 1.5;
    for (const { image, x, y } of this.items.values()) image.visible = Math.abs(x - cx) < hw && Math.abs(y - cy) < hh;
  }

  update(time, deltaMs) {
    this._cull();
    for (const item of this.shaking) {
      item.shakeLeft = Math.max(0, item.shakeLeft - deltaMs);
      const k = item.shakeLeft / SHAKE_MS;
      const push = Math.sin(k * Math.PI) * SHAKE_PX;
      item.bounceLeft = Math.max(0, item.bounceLeft - deltaMs);
      const lift = Math.sin(Math.min(1, item.bounceLeft / BOUNCE_MS) * Math.PI);
      const x = item.x + item.dirX * push;
      const y = item.y + item.dirY * push - lift * item.bouncePx;
      const scale = 1 - k * 0.04 + lift * item.bouncePx * 0.012;
      if (item.pose) Object.assign(item, { px: x, py: y, bump: scale });
      else item.image.setPosition(x, y).setScale(item.base * scale);
      item.crack?.setPosition(x, y).setScale(scale);
      item.hint?.setPosition(x, y);
      if (!item.turretPose) item.head?.setPosition(x, y);
      if (item.shakeLeft === 0 && item.bounceLeft === 0) this.shaking.delete(item);
    }
    this._drawPoses(time, deltaMs);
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
        if (!item.turretPose) item.head.setAlpha(0.75 + Math.sin(time / 140 + item.x) * 0.25);
        continue;
      }
      if (!item.hint) continue;
      const dim = item.glowHint ? 0.5 : 1;
      if (item.block.type === 'turret') {
        item.hint.setAlpha(0.45 + Math.abs(Math.sin(time / 240 + item.y)) * 0.45);
      } else if (item.block.type === 'relic') {
        item.hint.setAlpha(0.6 + Math.abs(Math.sin(time / 300 + item.x)) * 0.4 - (1 - dim) * 0.6);
      } else {
        // 심장처럼 두근거리며 떨린다
        const beat = Math.max(0, Math.sin(time / 170 + item.x)) ** 2;
        item.hint.setAlpha((0.6 + beat * 0.4) * dim);
        if (!this.shaking.has(item)) {
          const jitter = Math.sin(time / 23 + item.y) * beat * 1.6;
          item.image.setX(item.x + jitter);
          item.hint.setX(item.x + jitter);
        }
      }
    }
    for (const glow of this.glows.values()) glow.setScale(CORE_VIEW.glowScale * (1 + Math.sin(time / 420) * 0.08)).setAlpha(0.65 + Math.sin(time / 420) * 0.2);
    this._drawShimmers(time);
  }

  /** 남은 코어가 한두 개면 숨은 코어 자리가 이따금 희미하게 반짝인다 */
  _drawShimmers(time) {
    if (!this.shimmer) return;
    for (const { block, disguised, x, y } of this.items.values()) {
      if (block.type !== 'core') continue;
      let light = this.shimmers.get(block.index);
      if (!light) {
        light = this.scene.add.image(x, y, 'orb').setBlendMode(Phaser.BlendModes.ADD).setDepth(5).setTint(0xffd75e).setScale(1.6);
        this.shimmers.set(block.index, light);
      }
      light.setVisible(disguised).setAlpha(CORE_VIEW.shimmerAlpha * Math.max(0, Math.sin((time / CORE_VIEW.shimmerMs) * Math.PI * 2 + x)));
    }
  }

  /** 클리어 연출: 남은 블록이 from(마지막 코어 자리) 칸에서 바깥으로 차례로 터진다 */
  collapse(onBlock, from) {
    const mid = toWorld((this.grid.size - 1) / 2);
    const cx = from ? toWorld(from.x) : mid;
    const cy = from ? toWorld(from.y) : mid;
    for (const item of [...this.items.values()]) {
      const delay = Math.hypot(item.x - cx, item.y - cy) * 2;
      this.scene.time.delayedCall(delay, () => {
        onBlock(item.block);
        this.remove(item.block);
      });
    }
  }
}

/** 칸들을 가로로 이어진 줄로 묶는다 [{ x, y, n }] */
function rowRuns(blocks) {
  const runs = [];
  for (const { x, y } of [...blocks].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const last = runs.at(-1);
    if (last && last.y === y && last.x + last.n === x) last.n += 1;
    else runs.push({ x, y, n: 1 });
  }
  return runs;
}
