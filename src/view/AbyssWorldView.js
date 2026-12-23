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
    this.drawnMap = null;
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
    this.warnings = []; // { x, y, radius, leftMs, ms } 원 / { line, x, y, tx, ty, width } 돌진 / { square, size } 용암 예고
    this.hazardGfx = scene.add.graphics().setDepth(1.5);
    this.objects = new Map(); // 오브젝트 객체 → 그림

    const cls = state.classDef;
    this.hero = {
      tool: scene.add.image(0, 0, `tool-${cls.body}`).setOrigin(0.05, 0.5).setDepth(5),
      body: scene.add.image(0, 0, `body-${cls.body}`).setDepth(5.1),
      shield: scene.add.image(0, 0, 'outline').setDepth(5.2).setTint(0x8fe3ff).setVisible(false),
      swingLeft: 0, flashLeft: 0, recoilLeft: 0, recoilX: 0, recoilY: 0, aimX: 1, aimY: 0, classId: cls.id,
    };
    this.monsters = new Map();
    this.shots = new Map();
    this.pets = new Map(); // 5C 동행 펫 uid → 그림
    this.pulseGfx = scene.add.graphics().setDepth(7.6); // 박쥐 펄스 고리와 드러난 위치
    this.pulseRings = [];
    this.bracketGfx = scene.add.graphics().setDepth(6.5); // 5B 핫픽스: 채굴 대상 조준 브래킷
  }

  // ── 5C 동행 펫 연출 ──────────────────────────────────

  petAttack(e) {
    const item = this.pets.get(e.uid);
    if (!item) return;
    item.lungeLeft = 1;
    const len = Math.hypot(e.tx - e.x, e.ty - e.y) || 1;
    item.aimX = (e.tx - e.x) / len;
    item.aimY = (e.ty - e.y) / len;
  }

  petHit(uid) {
    const item = this.pets.get(uid);
    if (!item) return;
    item.flashLeft = FLASH_MS;
    item.sprite.setTintFill(0xff5a5a);
  }

  /** 펄스 고리 하나를 퍼뜨린다 */
  pulse(e) {
    this.pulseRings.push({ x: e.x, y: e.y, radius: e.radius, leftMs: 700, ms: 700 });
  }

  /** 직업이 바뀌면(탐사 중에는 바뀌지 않지만 안전하게) 영웅 그림을 바꾼다 */
  /** 차원 포탈을 타면 state.map이 아레나로 바뀌므로 늘 상태에서 읽는다 */
  get map() {
    return this.state.map;
  }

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

  /** 돌진 예고: 보스에서 돌진 끝까지 붉은 띠 */
  chargeTelegraph(e) {
    this.warnings.push({ line: true, x: e.x, y: e.y, tx: e.tx, ty: e.ty, width: e.width, leftMs: e.ms, ms: e.ms });
  }

  /** 용암 균열 예고: 3×3 사각형이 차오른다 */
  lavaTelegraph(e) {
    this.warnings.push({ square: true, x: e.x, y: e.y, size: e.size, leftMs: e.ms, ms: e.ms });
  }

  /** 상자가 열리면 잠깐 커졌다 돌아온다 */
  objectPop(id) {
    for (const [o, item] of this.objects) if (o.id === id) item.popLeft = 1;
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
    if (grown || top !== this.topRow || this.map.version !== this.drawnVersion || this.hpDirty || this.map !== this.drawnMap) {
      if (this.map !== this.drawnMap) this.drawnFog = -1;
      this.drawnMap = this.map;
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
    this._drawPets(time, deltaMs, alpha);
    this._drawShots(alpha);
    this._drawPulse(time, deltaMs);
    this._drawMineBracket(time);
    this._drawObjects(time, deltaMs);
    this._drawHazards(time);
    this._drawTelegraphs(deltaMs);
  }

  /** 상자·상인·포탈 (5B). 차원 아레나 안이면 아레나의 후퇴·복귀 포탈과 보상 상자 */
  _drawObjects(time, deltaMs) {
    const seen = new Set();
    const P = ABYSS_VIEW.portals;
    for (const o of this.state.activeObjects) {
      seen.add(o);
      let item = this.objects.get(o);
      if (!item) {
        const key = o.kind === 'chest' ? `abyss-chest-${o.tier}` : o.kind === 'merchant' ? 'abyss-merchant' : 'abyss-portal';
        const sprite = this.scene.add.image(toWorld(o.x), toWorld(o.y), key).setDepth(o.kind === 'merchant' ? 4 : 2.8);
        if (P[o.kind]) sprite.setTint(P[o.kind]).setBlendMode('ADD');
        const glow = o.kind === 'chest' ? this.scene.add.image(toWorld(o.x), toWorld(o.y), 'orb').setDepth(2.7).setBlendMode('ADD').setTint(ABYSS_VIEW.chestGlow[o.tier]) : null;
        item = { sprite, glow, popLeft: 0, phase: (o.x * 3 + o.y) % 7 };
        this.objects.set(o, item);
      }
      const { sprite, glow } = item;
      const fog = this.map.fogAt(o.x, o.y);
      sprite.setVisible(fog !== FOG.UNSEEN);
      if (glow) glow.setVisible(fog !== FOG.UNSEEN && !o.opened);
      if (fog === FOG.UNSEEN) continue;
      item.popLeft = Math.max(0, item.popLeft - deltaMs / 300);
      const pop = 1 + Math.sin(item.popLeft * Math.PI) * 0.35;
      if (o.kind === 'chest') {
        const key = `abyss-chest-${o.tier}${o.opened ? '-open' : ''}`;
        if (sprite.texture.key !== key) sprite.setTexture(key);
        const big = o.tier === 'normal' ? 1.4 : 1.6;
        sprite.setScale(big * pop).setY(toWorld(o.y) - (o.opened ? 0 : Math.abs(Math.sin(time / 500 + item.phase)) * 2));
        glow?.setScale(1.6 + Math.sin(time / 300 + item.phase) * 0.3).setAlpha(o.tier === 'normal' ? 0.25 : 0.45);
      } else if (o.kind === 'merchant') {
        sprite.setScale(1.5).setY(toWorld(o.y) - Math.abs(Math.sin(time / 600)) * 2).setFlipX(this.state.hero.x < o.x);
      } else {
        // 포탈: 돌고 숨 쉬듯 커졌다 작아진다. 쓴 포탈은 어둡게 멈추고, 처치 전 복귀 포탈은 숨긴다
        const off = (o.kind === 'portal' && o.used) || (o.kind === 'exit' && !o.active);
        const pulse = 1 + Math.sin(time / P.pulseMs * Math.PI) * 0.08;
        sprite.setVisible(!(o.kind === 'exit' && !o.active));
        sprite.setRotation(off ? sprite.rotation : (time / P.spinMs) * Math.PI * 2).setScale(P.scale * (off ? 0.8 : pulse)).setAlpha(off ? 0.3 : 1);
      }
    }
    for (const [o, item] of this.objects) {
      if (seen.has(o)) continue;
      item.sprite.destroy();
      item.glow?.destroy();
      this.objects.delete(o);
    }
  }

  /** 용암 균열 장판 (state.hazards를 읽어 그린다) */
  _drawHazards(time) {
    const g = this.hazardGfx;
    g.clear();
    for (const z of this.state.hazards) {
      const half = (z.size / 2) * TILE;
      const x = toWorld(z.x) - half;
      const y = toWorld(z.y) - half;
      g.fillStyle(ABYSS_VIEW.lava, 0.35 + Math.sin(time / 120) * 0.1).fillRect(x, y, half * 2, half * 2);
      g.lineStyle(2, 0xffd23f, 0.8).strokeRect(x, y, half * 2, half * 2);
      for (let i = 0; i < 3; i++) g.lineBetween(x + half * (0.4 + i * 0.6), y + 4, x + half * (0.2 + i * 0.7), y + half * 2 - 4);
    }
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
        const sprite = this.scene.add.image(0, 0, m.boss ? `abyss-boss-${m.id}` : `abyss-${m.id}`).setDepth(m.boss ? 4.2 : 4);
        item = { sprite, flashLeft: 0, lungeLeft: 0, phase: m.uid * 1.3 };
        this.monsters.set(m.uid, item);
      }
      const x = toWorld(m.prevX + (m.x - m.prevX) * alpha);
      const y = toWorld(m.prevY + (m.y - m.prevY) * alpha);
      const visible = this.map.fogAt(Math.round(m.x), Math.round(m.y)) === FOG.VISIBLE;
      item.sprite.setVisible(visible);
      if (!visible) continue;
      if (item.flashLeft > 0 && (item.flashLeft -= deltaMs) <= 0) item.sprite.clearTint();
      item.lungeLeft = Math.max(0, item.lungeLeft - deltaMs / 200);
      const motion = m.boss ? MOTION.boss : MOTION.monster;
      const moving = !m.def.stationary && (m.x !== m.prevX || m.y !== m.prevY);
      const step = moving ? Math.abs(Math.sin(time / motion.stepMs + item.phase)) : 1;
      const hover = m.def.flies || m.def.phase ? Math.sin(time / 260 + item.phase) * 3 : 0;
      const dx = this.state.hero.x - m.x;
      const dy = this.state.hero.y - m.y;
      const len = Math.hypot(dx, dy) || 1;
      const lunge = item.lungeLeft > 0 ? Math.sin(item.lungeLeft * Math.PI) * 6 : 0;
      const scale = m.boss ? ABYSS_VIEW.bossTextureScale * m.radius : ABYSS_VIEW.monsterScale;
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
        const pet = p.owner === 'pet';
        const color = pet ? ABYSS_VIEW.monsters[p.petId] ?? ABYSS_VIEW.pets.aura
          : hero ? (ABYSS_VIEW.elements[p.element] ?? 0xffffff) : (ABYSS_VIEW.monsters[p.id] ?? ABYSS_VIEW.shots[p.id] ?? COLORS.danger);
        img = this.scene.add.image(0, 0, hero || pet ? 'orb' : 'abyss-shot').setDepth(6).setTint(color)
          .setScale(pet ? ABYSS_VIEW.pets.shotScale : hero ? (p.gemId === 'meteorBarrage' ? 2.6 : p.gemId === 'basic' ? 1.2 : 1.8) : 1.6)
          .setBlendMode(hero || pet ? 'ADD' : 'NORMAL');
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

  /** 5C 동행 펫: 몬스터 도트를 작게, 발밑에 아군 오라. 골렘은 머리 위 체력 막대와 쓰러짐 표시 */
  _drawPets(time, deltaMs, alpha) {
    const V = ABYSS_VIEW.pets;
    const seen = new Set();
    for (const p of this.state.pets) {
      seen.add(p.uid);
      let item = this.pets.get(p.uid);
      if (!item) {
        const aura = this.scene.add.image(0, 0, 'orb').setDepth(3.9).setTint(V.aura).setBlendMode('ADD');
        const sprite = this.scene.add.image(0, 0, `abyss-${p.id}`).setDepth(4.6);
        item = { sprite, aura, flashLeft: 0, lungeLeft: 0, aimX: 1, aimY: 0, phase: p.uid * 0.9 };
        this.pets.set(p.uid, item);
      }
      const x = toWorld(p.prevX + (p.x - p.prevX) * alpha);
      const y = toWorld(p.prevY + (p.y - p.prevY) * alpha);
      const visible = this.map.fogAt(Math.round(p.x), Math.round(p.y)) !== FOG.UNSEEN;
      item.sprite.setVisible(visible);
      item.aura.setVisible(visible);
      if (!visible) continue;
      if (item.flashLeft > 0 && (item.flashLeft -= deltaMs) <= 0) item.sprite.clearTint();
      item.lungeLeft = Math.max(0, item.lungeLeft - deltaMs / 220);
      const moving = p.x !== p.prevX || p.y !== p.prevY;
      const step = moving ? Math.abs(Math.sin(time / MOTION.monster.stepMs + item.phase)) : 1;
      const hover = p.def.phase || p.id === 'sonicBat' || p.id === 'frostSpirit' ? Math.sin(time / 240 + item.phase) * 2.5 : 0;
      const lunge = item.lungeLeft > 0 ? Math.sin(item.lungeLeft * Math.PI) * 5 : 0;
      const squash = moving ? (1 - step) * MOTION.monster.squash : 0;
      const down = p.downMs > 0;
      item.sprite.setPosition(x + item.aimX * lunge, y + item.aimY * lunge - (moving ? step * MOTION.monster.bouncePx : 0) + hover)
        .setFlipX(p.facing < 0).setScale(V.scale * (1 + squash), V.scale * (1 - squash))
        .setAlpha(down ? V.downAlpha : p.def.phase ? 0.85 : 1);
      item.aura.setPosition(x, y + 4).setScale(V.auraScale + Math.sin(time / 300 + item.phase) * 0.12).setAlpha(down ? 0.08 : V.auraAlpha);
      if (p.maxHp > 0 && (p.hp < p.maxHp || down)) {
        const w = TILE * 0.8;
        this.bars.fillStyle(0x000000, 0.7).fillRect(x - w / 2 - 1, y - TILE * 0.7 - 1, w + 2, 5);
        this.bars.fillStyle(V.bar, 1).fillRect(x - w / 2, y - TILE * 0.7, w * Math.max(0, p.hp / p.maxHp), 3);
      }
    }
    for (const [uid, item] of this.pets) {
      if (seen.has(uid)) continue;
      item.sprite.destroy();
      item.aura.destroy();
      this.pets.delete(uid);
    }
  }

  /** 박쥐 펄스: 퍼지는 고리 + 드러난 상자·광맥·상인·포탈 표시 (안개 위에 그린다) */
  /** 지금 캐는 암반 위 도트풍 4모서리 브래킷 (황금 바깥 + 청록 안쪽, 살짝 맥동) */
  _drawMineBracket(time) {
    const g = this.bracketGfx;
    g.clear();
    const t = this.state.miningTarget;
    if (!t) return;
    const B = ABYSS_VIEW.mineBracket;
    const pulse = Math.round((Math.sin((time / B.pulseMs) * Math.PI) * 0.5 + 0.5) * B.pulsePx);
    const half = TILE / 2 + pulse;
    const cx = toWorld(t.tx);
    const cy = toWorld(t.ty);
    const corner = (color, h, arm, w) => {
      g.fillStyle(color, B.alpha);
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const x = sx < 0 ? cx - h : cx + h - w;
        const y = sy < 0 ? cy - h : cy + h - w;
        g.fillRect(sx < 0 ? x : cx + h - arm, y, arm, w); // 가로 팔
        g.fillRect(x, sy < 0 ? y : cy + h - arm, w, arm); // 세로 팔
      }
    };
    corner(B.color, half, B.arm + 1, B.thick);
    corner(B.inner, half - B.thick, B.arm - 1, 1);
  }

  _drawPulse(time, deltaMs) {
    const g = this.pulseGfx;
    g.clear();
    const P = ABYSS_VIEW.pulse;
    this.pulseRings = this.pulseRings.filter((r) => (r.leftMs -= deltaMs) > 0);
    for (const r of this.pulseRings) {
      const t = 1 - r.leftMs / r.ms;
      g.lineStyle(3, P.ring, 0.7 * (1 - t)).strokeCircle(toWorld(r.x), toWorld(r.y), r.radius * TILE * t);
    }
    for (const mk of this.state.pulseMarks) {
      const a = Math.min(1, mk.leftMs / 600);
      const color = P.marks[mk.kind] ?? P.ring;
      const cx = toWorld(mk.x);
      const cy = toWorld(mk.y);
      const r = TILE * (0.45 + Math.sin(time / 160) * 0.06);
      g.lineStyle(2, color, 0.9 * a).strokeCircle(cx, cy, r);
      g.fillStyle(color, 0.35 * a).fillCircle(cx, cy, r * 0.45);
    }
  }

  /** 보스 강타 예고: 붉은 원이 차오르고, 다 차면 내려친다 */
  _drawTelegraphs(deltaMs) {
    const g = this.telegraphs;
    g.clear();
    this.warnings = this.warnings.filter((w) => (w.leftMs -= deltaMs) > 0);
    for (const w of this.warnings) {
      const t = 1 - w.leftMs / w.ms;
      if (w.line) {
        // 돌진 띠: 보스 → 끝점, 폭 width칸
        const ang = Math.atan2(w.ty - w.y, w.tx - w.x);
        const nx = -Math.sin(ang) * (w.width / 2) * TILE;
        const ny = Math.cos(ang) * (w.width / 2) * TILE;
        const ax = toWorld(w.x);
        const ay = toWorld(w.y);
        const bx = toWorld(w.tx);
        const by = toWorld(w.ty);
        const pts = [{ x: ax + nx, y: ay + ny }, { x: bx + nx, y: by + ny }, { x: bx - nx, y: by - ny }, { x: ax - nx, y: ay - ny }];
        g.fillStyle(ABYSS_VIEW.charge, 0.15 + t * 0.3).fillPoints(pts, true);
        g.lineStyle(2, ABYSS_VIEW.charge, 0.9).strokePoints(pts, true);
        continue;
      }
      if (w.square) {
        const half = (w.size / 2) * TILE;
        g.lineStyle(3, ABYSS_VIEW.lava, 0.9).strokeRect(toWorld(w.x) - half, toWorld(w.y) - half, half * 2, half * 2);
        g.fillStyle(ABYSS_VIEW.lava, 0.15 + t * 0.3).fillRect(toWorld(w.x) - half * t, toWorld(w.y) - half * t, half * 2 * t, half * 2 * t);
        continue;
      }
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
