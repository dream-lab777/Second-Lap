import { TILE, MOTION, COLORS, ABYSS_VIEW, toWorld } from './theme.js';
import { ABYSS_TILE_VARIANTS } from './abyssTextures.js';
import { CRACK_STAGES } from './textures.js';
import { TILE_CODES as T, FOG } from '../core/abyss/AbyssMap.js';
import { actInfo, actOfDepth } from '../core/abyss/abyssProfile.js';

const FLASH_MS = 110;
const SWING_MS = 170;
const LUNGE_PX = 5;
const RECOIL_PX = 6;

/**
 * 심연 지도와 그 위의 영웅·몬스터·탄을 그린다. 상태는 읽기만 한다 (MVP 5A)
 * - 타일: 화면에 보이는 줄만 이미지 묶음으로 돌려 쓴다. 지도 version이 바뀌거나 화면 줄이 바뀔 때 다시 칠한다
 * - 안개: 0 미탐사 검정, 1 탐사함 반투명, 2 시야 안 투명 (Graphics, fogVersion이 바뀔 때만)
 */
export class AbyssWorldView {
  constructor(scene, state) {
    this.scene = scene;
    this.state = state;
    this.map = state.map;
    this.rows = 0;
    this.tiles = [];
    this.cracks = [];
    this.topRow = null;
    this.drawnVersion = -1;
    this.drawnFog = -1;
    this.hpDirty = true;
    this.fog = scene.add.graphics().setDepth(7);
    this.bars = scene.add.graphics().setDepth(7.5);
    this.telegraphs = scene.add.graphics().setDepth(2.5);
    this.warnings = []; // { x, y, radius, leftMs, ms }

    const cls = state.classDef;
    this.hero = {
      tool: scene.add.image(0, 0, `tool-${cls.body}`).setOrigin(0.05, 0.5).setDepth(5),
      body: scene.add.image(0, 0, `body-${cls.body}`).setDepth(5.1),
      shield: scene.add.image(0, 0, 'outline').setDepth(5.2).setTint(0x8fe3ff).setVisible(false),
      swingLeft: 0, flashLeft: 0, recoilLeft: 0, recoilX: 0, recoilY: 0, aimX: 1, aimY: 0, classId: cls.id,
    };
    this.monsters = new Map();
    this.shots = new Map();
  }

  /** 직업이 바뀌면(탐사 중에는 바뀌지 않지만 안전하게) 영웅 그림을 바꾼다 */
  _heroTextures() {
    const cls = this.state.classDef;
    if (cls.id === this.hero.classId) return;
    this.hero.classId = cls.id;
    this.hero.body.setTexture(`body-${cls.body}`);
    this.hero.tool.setTexture(`tool-${cls.body}`);
  }

  // ── 이벤트에서 부르는 연출 ───────────────────────────

  heroSwing(e) {
    this.hero.swingLeft = 1;
    this.hero.aimX = Math.cos(e.angle);
    this.hero.aimY = Math.sin(e.angle);
  }

  heroHit(e) {
    const h = this.hero;
    h.flashLeft = FLASH_MS;
    h.body.setTintFill(COLORS.danger);
    const len = Math.hypot(this.state.hero.x - e.fromX, this.state.hero.y - e.fromY) || 1;
    h.recoilLeft = 1;
    h.recoilX = (this.state.hero.x - e.fromX) / len;
    h.recoilY = (this.state.hero.y - e.fromY) / len;
  }

  monsterHit(uid) {
    const item = this.monsters.get(uid);
    if (!item) return;
    item.flashLeft = FLASH_MS;
    item.sprite.setTintFill(0xffffff);
  }

  monsterAttack(uid) {
    const item = this.monsters.get(uid);
    if (item) item.lungeLeft = 1;
  }

  telegraph(e) {
    this.warnings.push({ x: e.x, y: e.y, radius: e.radius, leftMs: e.ms, ms: e.ms });
  }

  tileChanged() {
    this.hpDirty = true;
  }

  // ── 매 프레임 ───────────────────────────────────────

  update(time, deltaMs) {
    const cam = this.scene.cameras.main;
    const view = cam.worldView;
    const rows = Math.ceil(view.height / TILE) + 3;
    const top = Math.max(0, Math.floor(view.y / TILE) - 1);
    let grown = false;
    if (rows > this.rows) {
      this._grow(rows);
      grown = true;
    }
    if (grown || top !== this.topRow || this.map.version !== this.drawnVersion || this.hpDirty) {
      this.topRow = top;
      this.drawnVersion = this.map.version;
      this.hpDirty = false;
      this._drawTiles();
      this.drawnFog = -1;
    }
    if (this.map.fogVersion !== this.drawnFog) {
      this.drawnFog = this.map.fogVersion;
      this._drawFog();
    }
    this._heroTextures();
    const alpha = this.state.tickAlpha;
    this._drawHero(time, deltaMs, alpha);
    this._drawMonsters(time, deltaMs, alpha);
    this._drawShots(alpha);
    this._drawTelegraphs(deltaMs);
  }

  _grow(rows) {
    const W = this.map.width;
    for (let r = this.rows; r < rows; r++) {
      for (let x = 0; x < W; x++) {
        this.tiles.push(this.scene.add.image(toWorld(x), 0, 'abyss-wall').setDepth(1));
        this.cracks.push(this.scene.add.image(toWorld(x), 0, 'crack-1').setDepth(1.1).setVisible(false));
      }
    }
    this.rows = rows;
  }

  _drawTiles() {
    const W = this.map.width;
    for (let r = 0; r < this.rows; r++) {
      const y = this.topRow + r;
      const biome = actInfo(actOfDepth(y)).biome;
      for (let x = 0; x < W; x++) {
        const i = r * W + x;
        const img = this.tiles[i];
        const crack = this.cracks[i];
        const code = this.map.get(x, y);
        const v = (x * 7 + y * 13) % ABYSS_TILE_VARIANTS;
        img.setY(toWorld(y));
        crack.setY(toWorld(y));
        img.setTexture(tileTexture(code, biome, v));
        const max = this.map.maxHpOf(code, y);
        const hp = this.map.hpAt(x, y);
        if (max > 0 && hp < max - 0.01) {
          const stage = Math.min(CRACK_STAGES, 1 + Math.floor((1 - hp / max) * CRACK_STAGES));
          crack.setTexture(`crack-${stage}`).setVisible(true);
        } else crack.setVisible(false);
      }
    }
  }

  _drawFog() {
    const g = this.fog;
    g.clear();
    const W = this.map.width;
    for (let r = 0; r < this.rows; r++) {
      const y = this.topRow + r;
      for (let x = 0; x < W; x++) {
        const f = this.map.fogAt(x, y);
        if (f === FOG.VISIBLE) continue;
        g.fillStyle(0x000000, f === FOG.UNSEEN ? 1 : ABYSS_VIEW.fogExplored);
        g.fillRect(x * TILE, y * TILE, TILE, TILE);
      }
    }
    // 지도 밖 좌우는 늘 검정
    const top = this.topRow * TILE;
    g.fillStyle(0x000000, 1).fillRect(-TILE * 20, top, TILE * 20, this.rows * TILE).fillRect(W * TILE, top, TILE * 20, this.rows * TILE);
  }

  _drawHero(time, deltaMs, alpha) {
    const s = this.state.hero;
    const h = this.hero;
    const x = toWorld(s.prevX + (s.x - s.prevX) * alpha);
    const y = toWorld(s.prevY + (s.y - s.prevY) * alpha);
    const dir = s.facing;
    if (h.flashLeft > 0 && (h.flashLeft -= deltaMs) <= 0) h.body.clearTint();
    h.swingLeft = Math.max(0, h.swingLeft - deltaMs / SWING_MS);
    h.recoilLeft = Math.max(0, h.recoilLeft - deltaMs / 160);
    const sw = h.swingLeft;
    const lunge = sw > 0 ? Math.cos((1 - sw) * Math.PI * 1.5) * sw * LUNGE_PX : 0;
    const moving = s.moving;
    const step = moving ? Math.abs(Math.sin(time / MOTION.unit.stepMs)) : 1;
    const bounce = moving ? step * MOTION.unit.bouncePx : 0;
    const land = moving ? (1 - step) * MOTION.unit.squash : 0;
    const bx = x + h.aimX * lunge + h.recoilX * h.recoilLeft * RECOIL_PX;
    const by = y + h.aimY * lunge + h.recoilY * h.recoilLeft * RECOIL_PX - bounce;
    const scale = ABYSS_VIEW.heroScale;
    const dashing = s.dashMs > 0;
    h.body.setPosition(bx, by).setFlipX(dir < 0).setAlpha(s.invulnMs > 0 && !dashing ? 0.6 + Math.sin(time / 40) * 0.3 : 1);
    h.body.setScale(scale * (1 + sw * 0.18 + land + (dashing ? 0.15 : 0)), scale * (1 - sw * 0.14 - land - (dashing ? 0.1 : 0)));
    const swing = sw > 0 ? 0.5 - (1 - sw) * 0.9 : -0.4;
    h.tool.setPosition(bx + dir * 2, by + 5).setFlipX(dir < 0).setOrigin(dir < 0 ? 0.95 : 0.05, 0.5).setRotation(dir * swing).setScale(scale);
    h.shield.setVisible(s.shield > 0).setPosition(bx, by).setScale(scale * 1.5).setAlpha(0.5 + Math.sin(time / 120) * 0.2);
  }

  _drawMonsters(time, deltaMs, alpha) {
    const seen = new Set();
    const bars = this.bars;
    bars.clear();
    for (const m of this.state.monsters) {
      seen.add(m.uid);
      let item = this.monsters.get(m.uid);
      if (!item) {
        const look = m.boss ? ABYSS_VIEW.bosses[m.id] : null;
        const sprite = this.scene.add.image(0, 0, look ? look.texture : `abyss-${m.id}`).setDepth(m.boss ? 4.2 : 4);
        if (look) sprite.setTint(look.tint);
        item = { sprite, look, flashLeft: 0, lungeLeft: 0, phase: m.uid * 1.3 };
        this.monsters.set(m.uid, item);
      }
      const x = toWorld(m.prevX + (m.x - m.prevX) * alpha);
      const y = toWorld(m.prevY + (m.y - m.prevY) * alpha);
      const visible = this.map.fogAt(Math.round(m.x), Math.round(m.y)) === FOG.VISIBLE;
      item.sprite.setVisible(visible);
      if (!visible) continue;
      if (item.flashLeft > 0 && (item.flashLeft -= deltaMs) <= 0) {
        if (item.look) item.sprite.setTint(item.look.tint);
        else item.sprite.clearTint();
      }
      item.lungeLeft = Math.max(0, item.lungeLeft - deltaMs / 200);
      const motion = m.boss ? MOTION.boss : MOTION.monster;
      const moving = m.x !== m.prevX || m.y !== m.prevY;
      const step = moving ? Math.abs(Math.sin(time / motion.stepMs + item.phase)) : 1;
      const hover = m.def.flies || m.def.phase ? Math.sin(time / 260 + item.phase) * 3 : 0;
      const dx = this.state.hero.x - m.x;
      const dy = this.state.hero.y - m.y;
      const len = Math.hypot(dx, dy) || 1;
      const lunge = item.lungeLeft > 0 ? Math.sin(item.lungeLeft * Math.PI) * 6 : 0;
      const scale = m.boss ? ABYSS_VIEW.bossScale * (m.radius / 1) * 0.55 : ABYSS_VIEW.monsterScale;
      item.sprite.setPosition(x + (dx / len) * lunge, y + (dy / len) * lunge - (moving ? step * motion.bouncePx : 0) + hover)
        .setFlipX(m.facing < 0)
        .setScale(scale * (1 + (moving ? (1 - step) * motion.squash : 0)), scale * (1 - (moving ? (1 - step) * motion.squash : 0)))
        .setAlpha(m.def.phase ? 0.8 : 1);
      // 맞은 일반 몬스터만 머리 위 체력 막대 (보스는 HUD 막대)
      if (!m.boss && m.hp < m.maxHp) {
        const w = TILE * 0.9;
        bars.fillStyle(0x000000, 0.7).fillRect(x - w / 2 - 1, y - TILE * 0.75 - 1, w + 2, 5);
        bars.fillStyle(0xff5a5a, 1).fillRect(x - w / 2, y - TILE * 0.75, w * Math.max(0, m.hp / m.maxHp), 3);
      }
    }
    for (const [uid, item] of this.monsters) {
      if (seen.has(uid)) continue;
      item.sprite.destroy();
      this.monsters.delete(uid);
    }
  }

  _drawShots(alpha) {
    const seen = new Set();
    for (const p of this.state.projectiles) {
      seen.add(p.uid);
      let img = this.shots.get(p.uid);
      if (!img) {
        const hero = p.owner === 'hero';
        const color = hero ? (ABYSS_VIEW.elements[p.element] ?? 0xffffff) : (ABYSS_VIEW.monsters[p.id] ?? COLORS.danger);
        img = this.scene.add.image(0, 0, hero ? 'orb' : 'abyss-shot').setDepth(6).setTint(color)
          .setScale(hero ? (p.gemId === 'meteorBarrage' ? 2.6 : p.gemId === 'basic' ? 1.2 : 1.8) : 1.6)
          .setBlendMode(hero ? 'ADD' : 'NORMAL');
        this.shots.set(p.uid, img);
      }
      img.setPosition(toWorld(p.prevX + (p.x - p.prevX) * alpha), toWorld(p.prevY + (p.y - p.prevY) * alpha));
      img.setVisible(this.map.fogAt(Math.round(p.x), Math.round(p.y)) !== FOG.UNSEEN);
    }
    for (const [uid, img] of this.shots) {
      if (seen.has(uid)) continue;
      img.destroy();
      this.shots.delete(uid);
    }
  }

  /** 보스 강타 예고: 붉은 원이 차오르고, 다 차면 내려친다 */
  _drawTelegraphs(deltaMs) {
    const g = this.telegraphs;
    g.clear();
    this.warnings = this.warnings.filter((w) => (w.leftMs -= deltaMs) > 0);
    for (const w of this.warnings) {
      const t = 1 - w.leftMs / w.ms;
      const r = w.radius * TILE;
      g.lineStyle(3, ABYSS_VIEW.telegraph, 0.9).strokeCircle(toWorld(w.x), toWorld(w.y), r);
      g.fillStyle(ABYSS_VIEW.telegraph, 0.18 + t * 0.25).fillCircle(toWorld(w.x), toWorld(w.y), r * t);
    }
  }
}

/** 타일 코드 → 텍스처 이름 */
function tileTexture(code, biome, v) {
  switch (code) {
    case T.rock: return `abyss-rock-${biome}-${v}`;
    case T.hard: return `abyss-hard-${biome}-${v}`;
    case T.goldVein: return `abyss-gold-${v}`;
    case T.crystalVein: return `abyss-crystal-${v}`;
    case T.gate: return 'abyss-gate';
    case T.wall: return 'abyss-wall';
    case T.arena: return 'abyss-arena';
    default: return `abyss-floor-${biome}`;
  }
}
