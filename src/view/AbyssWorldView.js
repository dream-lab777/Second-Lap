import { HitFlash } from './hitFlash.js';
import { TILE, MOTION, COLORS, HIT_FLASH, ABYSS_VIEW, BOSS_VIEW, SPRITE_VIEW, MIMIC_WAKE, SWING, VILLAGE_VIEW, CAMP_VIEW, toWorld } from './theme.js';
import { sheetPose, tileKey } from './assetLoader.js';
import { monsterHeight, monsterPose, monsterTexture, petHeight } from './monsterArt.js';
import { ABYSS_MONSTERS } from '../data/abyssMonsters.js';
import { quality } from './quality.js';
import { TALK_ART } from './DialogueBox.js';
import { HeldGear } from './HeldGear.js';
import { beatOf, swingPose } from './heldPose.js';
import { abyssWeaponLook, abyssArmorLook, weaponSkin } from './weaponSpriteMapper.js';
import { drawHazard, drawLaser, drawRingBlast, drawWarning } from './bossShapes.js';
import { ABYSS_TILE_VARIANTS } from './abyssTextures.js';
import { CRACK_STAGES } from './textures.js';
import { TILE_CODES as T, FOG, isGateRow } from '../core/abyss/AbyssMap.js';
import { ABYSS_MAP } from '../data/abyssBalance.js';
import { actInfo, actOfDepth } from '../core/abyss/abyssProfile.js';

/** 6M 마을·석판 오브젝트 → 그림 이름 */
const VILLAGE_ART = { ...TALK_ART, campfire: 'obj_village_campfire', tent: 'obj_village_tent', guide: 'npc_lore_scholar', torch: 'abyss-torch-0' };
/** 8A 320m 이후의 안식처는 모닥불과 단서 이정표(차원 석비) 그림이 다르다 */
const FAR_ART = { campfire: 'obj_refuge_campfire', signpost: 'obj_refuge_obelisk' };
const SWING_MS = 210;
const LUNGE_PX = 5;
const RECOIL_PX = 6;
const BOUNCE_MS = 240;
const BOUNCE_LAG_MS = 35;

/** 충격에 들썩이는 지형 (바닥·바깥 벽·관문·석실 바닥은 그대로) */
const BOUNCY = new Set([T.rock, T.hard, T.goldVein, T.crystalVein]);

/** 정식 무기 그림은 오른쪽 위 45도로 기울어 있다. 코드 도트처럼 오른쪽을 보게 맞추는 각도 */
const ART_TILT = Math.PI / 4;

const FLINCH = { ms: 90, px: 2 }; // 7B 맞은 암반의 움찔

/**
 * 심연 지도와 그 위의 영웅·몬스터·탄을 그린다. 상태는 읽기만 한다 (MVP 5A)
 * - 타일: 화면에 보이는 칸(줄과 열, 6M)만 이미지 묶음으로 돌려 쓴다. 지도 version이 바뀌거나 보이는 범위가 바뀔 때 다시 칠한다
 * - 화면 밖 몬스터·상자·마을 그림은 숨기고 계산하지 않는다
 * - 안개: 0 미탐사 검정, 1 탐사함 반투명, 2 시야 안 투명 (Graphics, fogVersion이 바뀔 때만)
 */
export class AbyssWorldView {
  constructor(scene, state) {
    this.scene = scene;
    this.state = state;
    this.drawnMap = null;
    this.rows = 0;
    this.cols = 0;
    this.leftCol = null;
    this.tiles = [];
    this.cracks = [];
    this.veins = []; // 화면에 보이는 광맥 칸 (반짝임)
    this.sparkGfx = scene.add.graphics().setDepth(1.2);
    this.floorCut = new Set(); // 2×2칸으로 잘라 둔 바닥 타일
    this.topRow = null;
    this.drawnVersion = -1;
    this.drawnFog = -1;
    this.hpDirty = true;
    this.fog = scene.add.graphics().setDepth(7);
    this.crackGfx = scene.add.graphics().setDepth(1.2); // 7G 깨진 틈의 실금과 새는 빛
    this.bars = scene.add.graphics().setDepth(7.5);
    this.telegraphs = scene.add.graphics().setDepth(2.5);
    this.woken = new Set(); // 7H 방금 깨어난 미믹 uid (새 그림을 만들 때 한 번 읽는다)
    this.warnings = []; // 예고 { shape, leftMs, ms, … } (view/bossShapes.js)
    this.hazardGfx = scene.add.graphics().setDepth(1.5);
    this.auraGfx = scene.add.graphics().setDepth(1.4); // 6G 2페이즈 보스 발밑 기운
    this.objects = new Map(); // 오브젝트 객체 → 그림
    this.chestStars = scene.add.graphics().setDepth(2.9); // 6Y 상자 둘레의 십자 별
    this.bubbleGfx = scene.add.graphics().setDepth(7.7); // 6M 말풍선

    if (!this.map.isDimension) this._buildRoof();

    this.bounces = new Map(); // 6C 망치·지진 충격으로 들썩이는 암반 "x,y" → { x, y, leftMs, px }

    const cls = state.classDef;
    this.hero = {
      pose: null,
      tool: scene.add.image(0, 0, `tool-${cls.body}`).setOrigin(0.05, 0.5).setDepth(5),
      body: scene.add.image(0, 0, `body-${cls.body}`).setDepth(5.1),
      shield: scene.add.image(0, 0, 'outline').setDepth(5.2).setTint(0x8fe3ff).setVisible(false),
      swingLeft: 0, flashLeft: 0, recoilLeft: 0, recoilX: 0, recoilY: 0, aimX: 1, aimY: 0, classId: null,
    };
    this.aimMark = scene.add.image(0, 0, 'aim-chevron').setDepth(4.9); // 6F 바라보는 방향
    this.aimAngle = Math.PI / 2;
    this._heroTextures();
    this.monsters = new Map();
    this.shots = new Map();
    this.pets = new Map(); // 5C 동행 펫 uid → 그림
    this.pulseGfx = scene.add.graphics().setDepth(7.6); // 박쥐 펄스 고리와 드러난 위치
    this.pulseRings = [];
    this.bracketGfx = scene.add.graphics().setDepth(6.5); // 5B 핫픽스: 채굴 대상 조준 브래킷
    // 6A 스킬 확장팩
    this.summonViews = new Map(); // 소환물 uid → 그림
    this.fieldGfx = scene.add.graphics().setDepth(1.6); // 화염 장판
    this.fxGfx = scene.add.graphics().setDepth(6.8); // 번개·광선·소용돌이 (잠깐 보였다 사라짐)
    this.fx = []; // { kind, leftMs, ms, ... }
    this.ghosts = []; // 점멸 잔상 이미지
  }

  // ── 6A 스킬 확장팩 연출 ───────────────────────────────

  /** 연쇄 번개: 지그재그 선 (흔들림은 시각과 마디 번호로 정해 난수를 쓰지 않는다) */
  lightning(e) {
    const S = ABYSS_VIEW.skills6a;
    this.fx.push({ kind: 'bolt', points: e.points, color: ABYSS_VIEW.elements[e.element] ?? ABYSS_VIEW.elements.lightning, leftMs: S.boltMs, ms: S.boltMs, seed: e.points.length * 7.3 });
  }

  /** 점멸: 출발 자리에 영웅 잔상, 출발 → 도착 사이 빛줄기 */
  flicker(e) {
    const S = ABYSS_VIEW.skills6a;
    const { body, held, pose } = this.hero;
    // 무기를 쥔 모습 그대로 남긴다 (몸 그림만 쓰면 팔과 무기가 빠진다)
    const ghost = held ? held.snapshot(S.afterimageTint).setPosition(toWorld(e.fromX), toWorld(e.fromY) + pose.foot).setDepth(4.9).setAlpha(S.afterimageAlpha)
      : this.scene.add.image(toWorld(e.fromX), toWorld(e.fromY) + (pose?.foot ?? 0), body.texture.key, body.frame.name)
      .setOrigin(body.originX, body.originY)
      .setDepth(4.9).setTint(S.afterimageTint).setAlpha(S.afterimageAlpha).setBlendMode('ADD')
      .setScale(body.scaleX, body.scaleY).setFlipX(body.flipX);
    this.ghosts.push({ img: ghost, leftMs: S.afterimageMs * 3, ms: S.afterimageMs * 3 });
    this.fx.push({ kind: 'dashLine', x: e.fromX, y: e.fromY, tx: e.x, ty: e.y, color: S.afterimageTint, leftMs: S.afterimageMs * 2, ms: S.afterimageMs * 2 });
  }

  beam(e) {
    const S = ABYSS_VIEW.skills6a;
    this.fx.push({ kind: 'beam', x: e.x, y: e.y, tx: e.tx, ty: e.ty, color: S.beam, leftMs: S.beamMs, ms: S.beamMs });
  }

  vortex(e) {
    const S = ABYSS_VIEW.skills6a;
    this.fx.push({ kind: 'vortex', x: e.x, y: e.y, radius: e.radius, color: S.vortex, leftMs: S.vortexMs, ms: S.vortexMs });
  }

  /** 운석 예고: 주황 원이 delayMs 동안 차오른다 */
  meteorWarn(e) {
    this.warn('circle', { x: e.x, y: e.y, radius: e.radius, ms: e.delayMs, color: ABYSS_VIEW.skills6a.meteorWarn });
  }

  /** [무기] 스킬이 쓸 그림. 손에 든 무기와 같다 */
  _weaponSkin(art) {
    return weaponSkin(this.state.classDef.id, art, (name) => this.scene.textures.exists(name));
  }

  /** 긴 변이 px인 무기 그림. 정식 그림은 제 색 그대로, 코드 도트만 희귀도 색을 입힌다 */
  _weaponImage(look, px) {
    const img = this.scene.add.image(0, 0, look.key);
    if (!look.drawn) img.setTint(look.color);
    return img.setScale(px / Math.max(img.width, img.height));
  }

  /** 소환물 (분신·톱날): 장착 무기 도트를 따른다. 분신은 푸른 잔영 오라, 톱날은 빠르게 돈다 */
  _drawSummons(time, deltaMs, alpha) {
    const S = ABYSS_VIEW.skills6a;
    const seen = new Set();
    for (const s of this.state.summons) {
      seen.add(s.uid);
      let item = this.summonViews.get(s.uid);
      if (!item) {
        const look = this._weaponSkin(s.art);
        const sprite = this._weaponImage(look, s.kind === 'saw' ? S.sawPx : S.clonePx).setDepth(5.05);
        const aura = this.scene.add.image(0, 0, 'orb').setDepth(4.95).setBlendMode('ADD')
          .setTint(s.kind === 'saw' ? look.color : S.cloneAura).setScale(s.kind === 'saw' ? 0.9 : 1.3);
        if (s.kind === 'clone') sprite.setOrigin(...(look.drawn ? [0.2, 0.8] : [0.05, 0.5])).setAlpha(S.cloneAlpha);
        item = { sprite, aura, tilt: look.drawn ? ART_TILT : 0, rest: look.drawn ? S.cloneRest : 0, spin: (s.uid % 7) * 0.9 };
        this.summonViews.set(s.uid, item);
      }
      const px = s.prevX ?? s.x;
      const py = s.prevY ?? s.y;
      const x = toWorld(px + (s.x - px) * alpha);
      const y = toWorld(py + (s.y - py) * alpha);
      const visible = this.map.fogAt(Math.round(s.x), Math.round(s.y)) !== FOG.UNSEEN;
      item.sprite.setVisible(visible);
      item.aura.setVisible(visible);
      if (!visible) continue;
      const fade = Math.min(1, s.leftMs / 400);
      if (s.kind === 'saw') {
        item.spin += (deltaMs / 1000) * S.sawSpinPerSec * (s.dir ?? 1);
        item.sprite.setPosition(x, y).setRotation(item.spin).setAlpha(fade);
        item.aura.setPosition(x, y).setAlpha(0.35 * fade);
      } else {
        // 분신: 휘두를 때 무기가 반원을 그린다
        const swing = s.swingMs > 0 ? Math.sin((1 - s.swingMs / S.cloneSwingMs) * Math.PI) * 1.6 : 0;
        const face = s.facing ?? 1;
        item.sprite.setPosition(x, y).setFlipY(face < 0).setRotation((face < 0 ? Math.PI : 0) + (item.tilt - item.rest - swing) * face).setAlpha(S.cloneAlpha * fade);
        item.aura.setPosition(x, y + 2).setAlpha((0.3 + Math.sin(time / 160 + item.spin) * 0.08) * fade);
      }
    }
    for (const [uid, item] of this.summonViews) {
      if (seen.has(uid)) continue;
      item.sprite.destroy();
      item.aura.destroy();
      this.summonViews.delete(uid);
    }
  }

  /** 화염 장판: 일렁이는 원 */
  _drawFields(time) {
    const S = ABYSS_VIEW.skills6a;
    const g = this.fieldGfx;
    g.clear();
    for (const f of this.state.fields) {
      const r = f.radius * TILE;
      const fade = Math.min(1, f.leftMs / 400);
      g.fillStyle(ABYSS_VIEW.elements[f.element] ?? S.burn, (S.burnAlpha + Math.sin(time / 90 + f.uid) * 0.06) * fade).fillCircle(toWorld(f.x), toWorld(f.y), r);
      g.lineStyle(2, S.burn, 0.7 * fade).strokeCircle(toWorld(f.x), toWorld(f.y), r * (0.92 + Math.sin(time / 140) * 0.05));
    }
  }

  /** 잠깐 보이는 선 연출 */
  _drawFx(time, deltaMs) {
    const S = ABYSS_VIEW.skills6a;
    const g = this.fxGfx;
    g.clear();
    this.fx = this.fx.filter((f) => (f.leftMs -= deltaMs) > 0);
    for (const f of this.fx) {
      const t = f.leftMs / f.ms;
      if (f.kind === 'laser') {
        for (const l of f.lines) drawLaser(g, l, f.width, t);
      } else if (f.kind === 'ring') {
        drawRingBlast(g, f.ring, t);
      } else if (f.kind === 'bolt') {
        for (let i = 1; i < f.points.length; i++) {
          const a = f.points[i - 1];
          const b = f.points[i];
          const pts = [];
          const seg = 5;
          for (let k = 0; k <= seg; k++) {
            const jitter = k === 0 || k === seg ? 0 : Math.sin(f.seed + i * 13.1 + k * 7.7 + time / 30) * S.boltJitterPx;
            const ang = Math.atan2(b.y - a.y, b.x - a.x);
            pts.push({ x: toWorld(a.x + (b.x - a.x) * (k / seg)) - Math.sin(ang) * jitter, y: toWorld(a.y + (b.y - a.y) * (k / seg)) + Math.cos(ang) * jitter });
          }
          g.lineStyle(S.boltWidth + 3, f.color, 0.35 * t).strokePoints(pts);
          g.lineStyle(S.boltWidth, S.boltCore, t).strokePoints(pts);
        }
      } else if (f.kind === 'dashLine') {
        g.lineStyle(4, f.color, 0.6 * t).lineBetween(toWorld(f.x), toWorld(f.y), toWorld(f.tx), toWorld(f.ty));
      } else if (f.kind === 'beam') {
        g.lineStyle(TILE * 0.7 * t, f.color, 0.45).lineBetween(toWorld(f.x), toWorld(f.y), toWorld(f.tx), toWorld(f.ty));
        g.lineStyle(3, 0xffffff, t).lineBetween(toWorld(f.x), toWorld(f.y), toWorld(f.tx), toWorld(f.ty));
      } else if (f.kind === 'vortex') {
        const r = f.radius * TILE * t;
        g.lineStyle(2, f.color, 0.8 * t).strokeCircle(toWorld(f.x), toWorld(f.y), r);
        g.lineStyle(2, f.color, 0.5 * t).strokeCircle(toWorld(f.x), toWorld(f.y), r * 0.6);
      }
    }
    this.ghosts = this.ghosts.filter((gh) => {
      gh.leftMs -= deltaMs;
      if (gh.leftMs <= 0) {
        gh.img.destroy();
        return false;
      }
      gh.img.setAlpha(ABYSS_VIEW.skills6a.afterimageAlpha * (gh.leftMs / gh.ms));
      return true;
    });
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
    item.flashLeft = HIT_FLASH.ms;
    item.sprite.setTint(HIT_FLASH.ally);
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
    const { equipment } = this.state.profile;
    const key = `${cls.id}:${equipment.weapon}:${equipment.armor}`; // 탐사 중 가방에서 무기·방어구를 바꿔도 모습이 바로 바뀐다
    if (key === this.hero.classId) return;
    this.hero.classId = key;
    // 6L 방식 A: 빈손 몸통 + 장착 무기. 그림이 없으면 예전 시트, 그것도 없으면 코드 도트
    const wear = { weapon: abyssWeaponLook(cls.id, equipment.inventory.find((it) => it.uid === equipment.weapon)), armor: abyssArmorLook(equipment) };
    const bare = this.scene.textures.exists(wear.weapon.key) ? sheetPose(this.scene, 'abyssBase', cls.id, SPRITE_VIEW.hero) : null;
    this.hero.held?.destroy(true);
    this.hero.pose = bare ?? sheetPose(this.scene, 'abyssClass', cls.id, SPRITE_VIEW.hero);
    this.hero.body.setTexture(this.hero.pose ? this.hero.pose.sheet.key : `body-${cls.body}`).setOrigin(0.5);
    this.hero.held = bare ? new HeldGear(this.scene, wear, bare, this.hero.body, 5.1) : null;
    this.hero.tool.setTexture(`tool-${cls.body}`).setVisible(!this.hero.pose);
  }

  // ── 이벤트에서 부르는 연출 ───────────────────────────

  heroSwing(e) {
    this.hero.swingLeft = 1;
    this.hero.aimX = Math.cos(e.angle);
    this.hero.aimY = Math.sin(e.angle);
  }

  heroHit(e) {
    const h = this.hero;
    h.flashLeft = HIT_FLASH.ms;
    h.body.setTint(HIT_FLASH.ally);
    const len = Math.hypot(this.state.hero.x - e.fromX, this.state.hero.y - e.fromY) || 1;
    h.recoilLeft = 1;
    h.recoilX = (this.state.hero.x - e.fromX) / len;
    h.recoilY = (this.state.hero.y - e.fromY) / len;
  }

  monsterHit(uid) {
    this.monsters.get(uid)?.flash.hit();
  }

  monsterAttack(uid) {
    const item = this.monsters.get(uid);
    if (!item) return;
    item.lungeLeft = 1;
    item.actLeft = SPRITE_VIEW.bossActMs;
  }

  /** 사격: 몸은 그대로 두고 행동 프레임만 */
  monsterShoot(uid) {
    const item = this.monsters.get(uid);
    if (item) item.actLeft = SPRITE_VIEW.bossActMs;
  }

  /** 6C 보스 행동 프레임 (내려치기·돌진·탄막·용암). 보스는 한 번에 하나뿐이다 */
  bossAct(ms = SPRITE_VIEW.bossActMs) {
    for (const item of this.monsters.values()) if (item.boss) item.actLeft = Math.max(item.actLeft, ms);
  }

  /** 영웅 스킬 시전 자세 */
  heroCast() {
    this.hero.swingLeft = 1;
  }

  /** 망치·지진 충격: 둘레 암반이 들썩인다 (원정 LumpView.bounce와 같은 약속, VfxManager가 부른다) */
  bounce(cx, cy, radius, px) {
    const x0 = Math.round(cx);
    const y0 = Math.round(cy);
    const r = Math.ceil(radius);
    for (let y = y0 - r; y <= y0 + r; y++) {
      for (let x = x0 - r; x <= x0 + r; x++) {
        const key = `${x},${y}`;
        if (this.bounces.has(key) || !BOUNCY.has(this.map.get(x, y))) continue;
        this.bounces.set(key, { x, y, leftMs: BOUNCE_MS + Math.hypot(x - x0, y - y0) * BOUNCE_LAG_MS, px });
      }
    }
  }

  _drawBounces(deltaMs) {
    for (const [key, b] of this.bounces) {
      b.leftMs -= deltaMs;
      const r = b.y - this.topRow;
      const c = b.x - this.leftCol;
      if (r >= 0 && r < this.rows && c >= 0 && c < this.cols) {
        const lift = b.leftMs > 0 && b.leftMs < BOUNCE_MS ? Math.sin((b.leftMs / BOUNCE_MS) * Math.PI) * b.px : 0;
        const i = r * this.cols + c;
        this.tiles[i].setY(toWorld(b.y) - lift);
        this.cracks[i].setY(toWorld(b.y) - lift);
      }
      if (b.leftMs <= 0) this.bounces.delete(key);
    }
  }

  /** 7G 미믹이 정체를 드러낸다: 그림을 새로 만들게 지운다. 7H 새 그림은 이빨을 드러냈다가(MIMIC_WAKE.bareMs) 덮친다 */
  mimicWoke(uid) {
    const item = this.monsters.get(uid);
    if (!item) return;
    item.sprite.destroy();
    item.flash.destroy();
    this.monsters.delete(uid);
    this.woken.add(uid);
  }

  /** 7G 고대 감시안이 죽으면 그 조준선 예고도 지운다 */
  dropWarning(uid) {
    this.warnings = this.warnings.filter((w) => w.uid === undefined || w.uid !== uid);
  }

  /** 보스 예고 추가. shape는 bossShapes.js의 모양 이름 (6G) */
  warn(shape, e) {
    this.warnings.push({ ...e, shape, leftMs: e.ms, ms: e.ms });
  }

  /** 보스가 쓰러지거나 장소가 바뀌면 남은 예고를 지운다 */
  clearWarnings() {
    this.warnings = [];
  }

  /** 6G 터지는 광선(여러 줄)과 도넛 폭발 섬광 */
  bossLaser(e) {
    this.fx.push({ kind: 'laser', lines: e.lines, width: e.width, leftMs: BOSS_VIEW.laserMs, ms: BOSS_VIEW.laserMs });
  }

  ringBlast(e) {
    this.fx.push({ kind: 'ring', ring: e, leftMs: BOSS_VIEW.ringMs, ms: BOSS_VIEW.ringMs });
  }

  /** 상자가 열리면 잠깐 커졌다 돌아온다 */
  objectPop(id) {
    for (const [o, item] of this.objects) if (o.id === id) item.popLeft = 1;
  }

  /** 7B 맞은 칸과 금이 반대쪽으로 살짝 움찔한다 */
  tileHit(x, y, fromX, fromY) {
    const l = Math.hypot(x - fromX, y - fromY) || 1;
    this.flinches ??= new Map();
    this.flinches.set(`${x},${y}`, { x, y, dx: (x - fromX) / l, dy: (y - fromY) / l, leftMs: FLINCH.ms });
  }

  _drawFlinches(ms) {
    for (const [key, f] of this.flinches ?? []) {
      f.leftMs = Math.max(0, f.leftMs - ms);
      const push = Math.round(Math.sin((f.leftMs / FLINCH.ms) * Math.PI) * FLINCH.px);
      const c = f.x - this.leftCol;
      const r = f.y - this.topRow;
      if (c >= 0 && c < this.cols && r >= 0 && r < this.rows) {
        const i = r * this.cols + c;
        for (const img of [this.tiles[i], this.cracks[i]]) img.setPosition(toWorld(f.x) + f.dx * push, toWorld(f.y) + f.dy * push);
      }
      if (!f.leftMs) this.flinches.delete(key);
    }
  }

  tileChanged() {
    this.hpDirty = true;
  }

  // ── 매 프레임 ───────────────────────────────────────

  update(time, deltaMs) {
    const cam = this.scene.cameras.main;
    const view = cam.worldView;
    this.view = view;
    const rows = Math.ceil(view.height / TILE) + 3;
    const cols = Math.ceil(view.width / TILE) + 3;
    const left = Math.floor(view.x / TILE) - 1;
    const top = Math.max(0, Math.floor(view.y / TILE) - 1);
    let grown = false;
    if (rows > this.rows || cols > this.cols) {
      this._grow(Math.max(rows, this.rows), Math.max(cols, this.cols));
      grown = true;
    }
    if (grown || top !== this.topRow || left !== this.leftCol || this.map.version !== this.drawnVersion || this.hpDirty || this.map !== this.drawnMap) {
      if (this.map !== this.drawnMap) {
        this.drawnFog = -1;
        this.bounces.clear();
      }
      this.drawnMap = this.map;
      this.topRow = top;
      this.leftCol = left;
      this.drawnVersion = this.map.version;
      this.hpDirty = false;
      this._drawTiles();
      this.drawnFog = -1;
    }
    if (this.map.fogVersion !== this.drawnFog) {
      if (this.drawnFog !== -1) this._drawTiles(); // 새로 보이게 된 칸의 그림을 켠다
      this.drawnFog = this.map.fogVersion;
      this._drawFog();
    }
    this._drawFlinches(deltaMs);
    this._drawBounces(deltaMs);
    this._drawSparkles(time);
    this._heroTextures();
    const alpha = this.state.tickAlpha;
    this._drawHero(time, deltaMs, alpha);
    this._drawMonsters(time, deltaMs, alpha);
    this._drawPets(time, deltaMs, alpha);
    this._drawShots(alpha, deltaMs);
    this._drawSummons(time, deltaMs, alpha);
    this._drawFields(time);
    this._drawFx(time, deltaMs);
    this._drawCrack(time);
    this._drawPulse(time, deltaMs);
    this._drawMineBracket(time, deltaMs);
    this._drawObjects(time, deltaMs);
    this._drawHazards(time);
    this._drawTelegraphs(deltaMs);
  }

  /** 상자·상인·포탈 (5B). 차원 아레나 안이면 아레나의 후퇴·복귀 포탈과 보상 상자 */
  _drawObjects(time, deltaMs) {
    const seen = new Set();
    const P = ABYSS_VIEW.portals;
    this.bubbleGfx.clear();
    this.chestStars.clear();
    for (const o of this.state.activeObjects) {
      seen.add(o);
      if (VILLAGE_ART[o.kind]) {
        this._drawVillageObject(o, time);
        continue;
      }
      let item = this.objects.get(o);
      if (!item) {
        const chest = o.kind === 'chest';
        const key = chest ? `abyss-chest-${o.tier}` : o.kind === 'merchant' ? 'abyss-merchant' : 'abyss-portal';
        // 6D: 정식 2프레임 그림 (없으면 코드 도트). 후퇴·복귀 포탈은 같은 그림에 색만 입힌다
        const look = chest ? ABYSS_VIEW.chestArt[o.tier] : o.kind === 'merchant' ? 'merchant' : 'portal';
        const gate = o.kind === 'warpgate';
        const pose = sheetPose(this.scene, 'abyssObject', look, gate ? CAMP_VIEW.gate.height : SPRITE_VIEW.abyssObject[look]);
        const sprite = this.scene.add.image(toWorld(o.x), toWorld(o.y), pose ? pose.sheet.key : key).setDepth(o.kind === 'merchant' ? 4 : 2.8);
        if (P[o.kind] && !pose) sprite.setTint(P[o.kind]).setBlendMode('ADD');
        else if (pose && P.sheetTint[o.kind]) sprite.setTint(P.sheetTint[o.kind]);
        if (gate) sprite.setTint(CAMP_VIEW.gate.tint);
        item = { sprite, pose, popLeft: 0, phase: (o.x * 3 + o.y) % 7 };
        this.objects.set(o, item);
      }
      const { sprite } = item;
      const fog = this._onScreen(o.x, o.y) ? this.map.fogAt(o.x, o.y) : FOG.UNSEEN;
      sprite.setVisible(fog !== FOG.UNSEEN);
      if (fog === FOG.UNSEEN) continue;
      item.popLeft = Math.max(0, item.popLeft - deltaMs / 300);
      const pop = 1 + Math.sin(item.popLeft * Math.PI) * 0.35;
      if (o.kind === 'chest' && !o.opened) this._chestStars(o, time);
      if (item.pose) this._poseObject(o, item, time, pop);
      else if (o.kind === 'chest') {
        const key = `abyss-chest-${o.tier}${o.opened ? '-open' : ''}`;
        if (sprite.texture.key !== key) sprite.setTexture(key);
        const big = o.tier === 'normal' ? 1.4 : 1.6;
        sprite.setScale(big * pop);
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

  /** 6M 석판·이정표와 마을의 모닥불·천막·샘·사람들. 가까이 가면 말풍선이 뜬다 */
  _drawVillageObject(o, time) {
    const V = VILLAGE_VIEW;
    let item = this.objects.get(o);
    if (!item) {
      const key = (o.village === 'beyond' && FAR_ART[o.kind]) || VILLAGE_ART[o.kind];
      const has = this.scene.textures.exists(key);
      const npc = ['elder', 'scholar', 'keeper', 'guide', 'smith'].includes(o.kind);
      const sprite = this.scene.add.image(toWorld(o.x), toWorld(o.y) + TILE * 0.5, has ? key : 'abyss-merchant').setOrigin(0.5, 1).setDepth(npc ? 4 : 2.8);
      const size = (V.size[o.kind] * TILE) / sprite.height;
      const shine = { tablet: V.tabletGlow, spring: V.springGlow, compass: V.refugeGlow, furnace: V.springGlow, gate: V.refugeGlow }[o.kind];
      const glow = shine ? this.scene.add.image(toWorld(o.x), toWorld(o.y) - TILE * 0.3, 'orb').setDepth(2.7).setBlendMode('ADD').setTint(shine) : null;
      if (o.kind === 'signpost') sprite.setFlipX(o.side < 0);
      const light = o.kind === 'campfire' ? this._makeFirelight(o, VILLAGE_VIEW.light.radius) : o.kind === 'torch' ? this._makeFirelight(o, CAMP_VIEW.torch.light) : null;
      item = { sprite, glow, light, npc, size, phase: (o.x * 3 + o.y) % 7 };
      this.objects.set(o, item);
    }
    const { sprite, glow, light, npc, size, phase } = item;
    const seen = this._onScreen(o.x, o.y, 9) && this.map.fogAt(o.x, o.y) !== FOG.UNSEEN;
    sprite.setVisible(seen);
    glow?.setVisible(seen);
    light?.setVisible(seen);
    if (!seen) return;
    const hero = this.state.hero;
    const flicker = o.kind === 'campfire' ? Math.sin(time / 90 + phase) * 0.03 + Math.sin(time / 47) * 0.02 : 0;
    const breathe = npc ? Math.sin(time / SPRITE_VIEW.breatheMs + phase) * SPRITE_VIEW.breathe : flicker;
    sprite.setScale(size * (1 - breathe * 0.5), size * (1 + breathe));
    if (npc) sprite.setFlipX(hero.x < o.x - 0.2);
    if (o.kind === 'torch') sprite.setTexture(`abyss-torch-${Math.floor(time / CAMP_VIEW.torch.frameMs + phase) % 2}`);
    const spent = (o.kind === 'tablet' && o.logId) || (o.kind === 'spring' ? o.blessed : o.used);
    glow?.setScale(4 + (quality.glow ? Math.sin(time / 420 + phase) * 0.5 : 0)).setAlpha(spent ? 0.1 : 0.34);
    if (light) this._swayFirelight(light, time + phase * 300);
    if (!this.state._usable(o)) return;
    const near = Math.hypot(hero.x - o.x, hero.y - o.y);
    if (near <= V.bubble.near && !spent) this._bubble(toWorld(o.x), toWorld(o.y) + TILE * 0.5 - V.size[o.kind] * TILE - 8, time);
  }

  /** 은은하게 일렁이는 모닥불 빛. 겹쳐 그리지 않게 한 장으로 구워 둔 그림을 쓴다 */
  _makeFirelight(o, radius) {
    const L = VILLAGE_VIEW.light;
    if (!this.scene.textures.exists('fire-light')) {
      const canvas = this.scene.textures.createCanvas('fire-light', L.texture, L.texture);
      const ctx = canvas.getContext();
      const c = L.texture / 2;
      ctx.fillStyle = `rgba(255, 255, 255, ${L.alpha})`;
      for (let i = 1; i <= L.layers; i++) {
        ctx.beginPath();
        ctx.arc(c, c, (c * i) / L.layers, 0, Math.PI * 2);
        ctx.fill();
      }
      canvas.refresh();
    }
    return this.scene.add.image(toWorld(o.x), toWorld(o.y), 'fire-light').setDepth(5.6).setBlendMode('ADD').setTint(L.color).setData('radius', radius);
  }

  _swayFirelight(light, time) {
    const L = VILLAGE_VIEW.light;
    const sway = quality.glow ? 1 + (Math.sin(time / 210) * 0.6 + Math.sin(time / 83) * 0.4) * L.flicker : 1;
    light.setScale((light.getData('radius') * TILE * 2 * sway) / L.texture);
  }

  /** 점 세 개가 차례로 켜지는 도트 말풍선 */
  _bubble(x, y, time) {
    const { fill, line, w, h } = VILLAGE_VIEW.bubble;
    const g = this.bubbleGfx;
    const top = Math.round(y - h + Math.sin(time / 260) * 1.5);
    const left = Math.round(x - w / 2);
    g.fillStyle(line, 1).fillRect(left - 2, top, w + 4, h).fillRect(left, top - 2, w, h + 4).fillRect(x - 3, top + h + 2, 6, 3);
    g.fillStyle(fill, 1).fillRect(left, top, w, h).fillRect(x - 1, top + h, 3, 3);
    const lit = Math.floor(time / 260) % 4;
    for (let i = 0; i < 3; i++) g.fillStyle(line, i < lit ? 1 : 0.3).fillRect(left + 4 + i * 7, top + h / 2 - 2, 4, 4);
  }

  /** 6Y 0m 위쪽: 캠프를 감싸는 어두운 바위 지붕과 그 위의 어둠 (모닥불 빛이 허공에 번지지 않게) */
  _buildRoof() {
    const { halfW, tints, coverRows } = CAMP_VIEW.roof;
    const key = tileKey(this.scene, 'tile_abyss_rock') ?? tileTexture(T.rock, 1, 0);
    tints.forEach((tint, r) => {
      for (let dx = -halfW + r; dx <= halfW - r; dx++) {
        const img = this.scene.add.image(toWorld(ABYSS_MAP.startX + dx), toWorld(-1 - r), key).setDepth(1).setTint(tint);
        img.setScale(TILE / img.width);
      }
    });
    this.scene.add.rectangle(ABYSS_MAP.width * TILE / 2, -tints.length * TILE, ABYSS_MAP.width * TILE * 3, coverRows * TILE, 0x000000).setOrigin(0.5, 1).setDepth(5.7);
    for (const side of [-1, 1]) {
      this.scene.add.rectangle(toWorld(ABYSS_MAP.startX + side * (halfW + 0.5)), 0, ABYSS_MAP.width * TILE, tints.length * TILE, 0x000000).setOrigin(side < 0 ? 1 : 0, 1).setDepth(5.7);
    }
  }

  /** 6Y 상자 둘레에서 작은 십자 별이 저마다 다른 박자로 켜졌다 꺼진다 (번지는 빛 없음) */
  _chestStars(o, time) {
    const { dot, onMs, [o.tier]: S } = ABYSS_VIEW.chestSpark;
    const g = this.chestStars;
    S.stars.forEach(({ at: [dx, dy], arm, beat }, i) => {
      const t = ((time + o.x * 331 + o.y * 197 + i * 610) % beat) / onMs;
      if (t >= 1) return;
      const r = t > 0.25 && t < 0.75 ? arm : arm - 1; // 작게 → 크게 → 작게, 세 컷
      const x = Math.round(toWorld(o.x) + dx);
      const y = Math.round(toWorld(o.y) + TILE / 2 + dy);
      g.fillStyle(S.colors[0], S.alpha).fillRect(x - r * dot, y, (r * 2 + 1) * dot, dot).fillRect(x, y - r * dot, dot, (r * 2 + 1) * dot);
      if (r && S.colors[1]) g.fillStyle(S.colors[1], S.alpha).fillRect(x, y, dot, dot);
    });
  }

  /** 6Y 차원문 이동: 푸른 빛기둥이 솟았다 가늘어지며 사라진다 */
  warpFlash(x, y) {
    const W = CAMP_VIEW.warp;
    const foot = toWorld(y) + TILE * 0.4;
    [[W.columnW, W.color, 0.55], [W.columnW * 0.45, W.light, 0.9]].forEach(([w, color, alpha]) => {
      const beam = this.scene.add.rectangle(toWorld(x), foot, w, W.columnH, color, alpha).setOrigin(0.5, 1).setDepth(6.2);
      this.scene.tweens.add({ targets: beam, scaleX: 0, alpha: 0, duration: W.ms, ease: 'Stepped', easeParams: [7], onComplete: () => beam.destroy() });
    });
  }

  /** 6D 정식 그림 오브젝트: 상자는 열면 프레임 1, 상인은 가끔 손을 흔들고, 포탈은 0↔1로 소용돌이가 돈다 */
  _poseObject(o, { sprite, pose, phase }, time, pop) {
    const x = toWorld(o.x);
    const y = toWorld(o.y);
    const S = SPRITE_VIEW;
    if (o.kind === 'chest') {
      pose.apply(sprite, x, y, 1, o.opened, pop, pop);
    } else if (o.kind === 'merchant') {
      const near = Math.hypot(this.state.hero.x - o.x, this.state.hero.y - o.y) < 3;
      const wave = near ? Math.floor(time / S.waveMs) % 2 === 1 : (time + phase * 300) % S.waveEveryMs < S.waveMs;
      pose.apply(sprite, x, y, this.state.hero.x < o.x ? -1 : 1, wave, 1, 1 + Math.sin(time / S.breatheMs) * S.breathe);
    } else {
      const off = (o.kind === 'portal' && o.used) || (o.kind === 'exit' && !o.active);
      sprite.setVisible(!(o.kind === 'exit' && !o.active)).setAlpha(off ? 0.45 : 1);
      pose.apply(sprite, x, y, 1, !off && Math.floor(time / S.portalFrameMs) % 2 === 1);
    }
  }

  /** 보스 장판: 용암·거미줄·불길·연결 빔 (state.hazards를 읽어 그린다) */
  _drawHazards(time) {
    const g = this.hazardGfx;
    g.clear();
    for (const z of this.state.hazards) drawHazard(g, z, time);
  }

  /** 화면이 커지면 타일 그림을 더 만든다 (자리는 _drawTiles가 정한다) */
  _grow(rows, cols) {
    while (this.tiles.length < rows * cols) {
      this.tiles.push(this.scene.add.image(0, 0, 'abyss-wall').setDepth(1));
      this.cracks.push(this.scene.add.image(0, 0, 'crack-1').setDepth(1.1).setVisible(false));
    }
    this.rows = rows;
    this.cols = cols;
  }

  /** 화면 안(가장자리 pad칸까지)에 있는지. 밖이면 그리지 않는다 */
  _onScreen(x, y, pad = 2) {
    const v = this.view;
    return x >= v.x / TILE - pad && x <= v.right / TILE + pad && y >= v.y / TILE - pad && y <= v.bottom / TILE + pad;
  }

  /** 바닥 타일은 한 장을 2×2칸에 나눠 깐다: 도트 크기가 캐릭터와 맞고 같은 무늬가 덜 반복된다 */
  _floorFrame(key, x, y) {
    if (!this.floorCut.has(key)) {
      const tex = this.scene.textures.get(key);
      const half = tex.source[0].width / 2;
      for (let i = 0; i < 4; i++) if (!tex.has(`q${i}`)) tex.add(`q${i}`, 0, (i % 2) * half, (i >> 1) * half, half, half);
      this.floorCut.add(key);
    }
    return `q${(x & 1) + (y & 1) * 2}`;
  }

  /** 6D 지형 타일을 입힌다. 이 칸의 그림이 없으면 false (코드 도트를 쓴다) */
  _dressTile(img, code, x, y, biome) {
    const V = ABYSS_VIEW.tiles;
    if (code === T.empty && this.map.onCampPath(x, y)) {
      img.setTexture('abyss-camp-path').setTint(CAMP_VIEW.pathTint); // 6Y 캠프 돌길
      img.setScale(TILE / img.width);
      return true;
    }
    const look = tileLook(code, biome, !!this.map.isDimension, isGateRow(y));
    const key = look && tileKey(this.scene, look.key);
    if (!key) return false;
    img.setTexture(key, look.floor ? this._floorFrame(key, x, y) : undefined).setScale(TILE / img.width);
    img.setTint(look.floor ? (look.boss ? V.bossFloorTint : this.map.villageAt(x, y) ? VILLAGE_VIEW.floorTint : this.map.safeZoneAt(x, y) ? CAMP_VIEW.floorTint : V.floorTint[look.floor]) : look.rock ? V.rockTint[biome] : 0xffffff);
    return true;
  }

  /** 광맥 반짝임: 칸마다 다른 박자로 십자 빛이 잠깐 켜진다 */
  _drawSparkles(time) {
    const g = this.sparkGfx.clear();
    if (!quality.glow) return;
    const S = ABYSS_VIEW.sparkle;
    for (const v of this.veins) {
      const t = ((time + v.x * 613 + v.y * 397) % S.everyMs) / S.ms;
      if (t >= 1) continue;
      const n = Math.floor((time + v.x * 613 + v.y * 397) / S.everyMs) + v.x * 3 + v.y;
      const px = v.x * TILE + 8 + ((n * 7) % 16);
      const py = v.y * TILE + 8 + ((n * 5) % 16);
      const arm = 2 + Math.round(Math.sin(t * Math.PI) * 3);
      g.fillStyle(v.crystal ? S.crystal : S.gold, Math.sin(t * Math.PI)).fillRect(px - arm, py - 1, arm * 2, 2).fillRect(px - 1, py - arm, 2, arm * 2);
    }
  }

  _drawTiles() {
    this.veins.length = 0;
    for (let r = 0; r < this.rows; r++) {
      const y = this.topRow + r;
      const biome = actInfo(actOfDepth(y)).biome;
      for (let c = 0; c < this.cols; c++) {
        const x = this.leftCol + c;
        const i = r * this.cols + c;
        const img = this.tiles[i];
        const crack = this.cracks[i];
        // 아직 못 본 칸은 안개에 가려 어차피 검다: 그림을 끄고 넘어간다
        if (this.map.fogAt(x, y) === FOG.UNSEEN) {
          img.setVisible(false);
          crack.setVisible(false);
          continue;
        }
        const code = this.map.get(x, y);
        const v = (x * 7 + y * 13) % ABYSS_TILE_VARIANTS;
        img.setVisible(true).setPosition(toWorld(x), toWorld(y));
        crack.setPosition(toWorld(x), toWorld(y));
        const tiled = this._dressTile(img, code, x, y, biome);
        if (!tiled) img.setTexture(tileTexture(code, biome, v)).setScale(1).clearTint();
        if (code === T.goldVein || code === T.crystalVein) this.veins.push({ x, y, crystal: code === T.crystalVein });
        const max = this.map.maxHpOf(code, y);
        const hp = this.map.hpAt(x, y);
        if (max > 0 && hp < max - 0.01) {
          const stage = Math.min(CRACK_STAGES, 1 + Math.floor((1 - hp / max) * CRACK_STAGES));
          crack.setTexture(`crack-${tiled ? 'lit-' : ''}${stage}`).setVisible(true);
        } else crack.setVisible(false);
      }
    }
  }

  _drawFog() {
    const g = this.fog;
    g.clear();
    for (let r = 0; r < this.rows; r++) {
      const y = this.topRow + r;
      for (let x = this.leftCol; x < this.leftCol + this.cols; x++) {
        const f = this.map.fogAt(x, y);
        if (f === FOG.VISIBLE) continue;
        g.fillStyle(0x000000, f === FOG.UNSEEN ? 1 : ABYSS_VIEW.fogExplored);
        g.fillRect(x * TILE, y * TILE, TILE, TILE);
      }
    }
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
    const moving = s.moving;
    const dashing = s.dashMs > 0;
    // 6Q 무기를 쥔 몸은 컷으로만 움직인다. 그림이 없을 때(코드 도트)는 예전처럼 부드럽게
    const snap = h.held && swingPose(h.held.look.weapon.kind, { s: sw, cast: true, moving, beat: beatOf(time, SWING.walkMs) });
    const lunge = snap ? snap.push * LUNGE_PX : sw > 0 ? Math.cos((1 - sw) * Math.PI * 1.5) * sw * LUNGE_PX : 0;
    const step = moving ? Math.abs(Math.sin(time / MOTION.unit.stepMs)) : 1;
    const bounce = !snap && moving ? step * MOTION.unit.bouncePx : 0;
    const land = moving ? (1 - step) * MOTION.unit.squash : 0;
    const bx = x + h.aimX * lunge + h.recoilX * h.recoilLeft * RECOIL_PX;
    const by = y + h.aimY * lunge + h.recoilY * h.recoilLeft * RECOIL_PX - bounce;
    const scale = ABYSS_VIEW.heroScale;
    const alphaNow = s.invulnMs > 0 && !dashing ? 0.6 + Math.sin(time / 40) * 0.3 : 1;
    if (snap) {
      const dip = snap.step === 'idle' && beatOf(time, SWING.idleMs) ? SWING.idleDip : 1;
      h.held.update({ x: bx, y: by, dir, swing: snap, sx: dashing ? 1.15 : 1, sy: dashing ? 0.9 : dip, time });
      h.held.setAlpha(alphaNow);
    } else {
      const wide = 1 + sw * (h.pose ? 0.08 : 0.18) + land + (dashing ? 0.15 : 0);
      const tall = 1 - sw * (h.pose ? 0.06 : 0.14) - land - (dashing ? 0.1 : 0);
      if (h.pose) h.pose.apply(h.body, bx, by, dir, sw > SPRITE_VIEW.actUntil, wide, tall);
      else h.body.setPosition(bx, by).setFlipX(dir < 0).setScale(scale * wide, scale * tall);
      h.body.setAlpha(alphaNow);
    }
    const swing = sw > 0 ? 0.5 - (1 - sw) * 0.9 : -0.4;
    h.tool.setPosition(bx + dir * 2, by + 5).setFlipX(dir < 0).setOrigin(dir < 0 ? 0.95 : 0.05, 0.5).setRotation(dir * swing).setScale(scale);
    h.shield.setVisible(s.shield > 0).setPosition(bx, by).setScale(scale * 1.5).setAlpha(0.5 + Math.sin(time / 120) * 0.2);
    this._drawAimMark(time, deltaMs, x, y);
  }

  /** 6F: 스킬·대시가 나갈 방향을 발밑 바깥에 반투명 도트 화살표로. 멈춰 있어도 보인다 */
  _drawAimMark(time, deltaMs, x, y) {
    const A = ABYSS_VIEW.aimMarker;
    const [dx, dy] = this.state.aimDir;
    const to = Math.atan2(dy, dx);
    const diff = Math.atan2(Math.sin(to - this.aimAngle), Math.cos(to - this.aimAngle));
    this.aimAngle += diff * (1 - Math.exp(-deltaMs / (A.turnMs / 3)));
    const r = A.radius + Math.sin((time / A.pulseMs) * Math.PI) * A.pulsePx;
    this.aimMark.setPosition(x + Math.cos(this.aimAngle) * r, y + A.footY + Math.sin(this.aimAngle) * r * A.squash)
      .setRotation(this.aimAngle).setAlpha(A.alpha).setVisible(!this.state.outcome);
  }

  _drawMonsters(time, deltaMs, alpha) {
    const seen = new Set();
    const bars = this.bars;
    bars.clear();
    this.auraGfx.clear();
    for (const m of this.state.monsters) {
      if (m.def.immortal) continue; // 6Z 거암은 BoulderView가 그린다
      seen.add(m.uid);
      let item = this.monsters.get(m.uid);
      if (!item) {
        // 6C 보스, 6D 일반 몬스터(7G 24종): 2프레임 그림 (없으면 코드 도트). 위장한 미믹은 닫힌 상자
        const shown = m.disguised ? `${m.id}Closed` : m.id;
        const pose = monsterPose(this.scene, shown, monsterHeight(shown, m.radius));
        const sprite = this.scene.add.image(0, 0, pose ? pose.sheet.key : monsterTexture(this.scene, shown)).setDepth(m.boss ? 4.2 : 4);
        const wakeLeft = this.woken.delete(m.uid) ? MIMIC_WAKE.bareMs : 0;
        item = { sprite, pose, boss: !!m.boss, actLeft: wakeLeft && wakeLeft + MIMIC_WAKE.actMs, wakeLeft, flash: new HitFlash(this.scene), lungeLeft: 0, phase: m.uid * 1.3 };
        this.monsters.set(m.uid, item);
      }
      const x = toWorld(m.prevX + (m.x - m.prevX) * alpha);
      const y = toWorld(m.prevY + (m.y - m.prevY) * alpha);
      const visible = this._onScreen(m.x, m.y, 3) && this.map.fogAt(Math.round(m.x), Math.round(m.y)) === FOG.VISIBLE;
      item.sprite.setVisible(visible);
      if (!visible) {
        item.flash.hide();
        continue;
      }
      item.lungeLeft = Math.max(0, item.lungeLeft - deltaMs / 200);
      item.actLeft = Math.max(0, item.actLeft - deltaMs);
      item.wakeLeft = Math.max(0, item.wakeLeft - deltaMs);
      const motion = m.boss ? MOTION.boss : MOTION.monster;
      const jump = m.leap?.t > 0 ? Math.sin(m.leap.t * Math.PI) * BOSS_VIEW.leapPx : 0; // 6G 도약 강타
      const moving = !m.def.stationary && !jump && (m.x !== m.prevX || m.y !== m.prevY);
      const step = moving ? Math.abs(Math.sin(time / motion.stepMs + item.phase)) : 1;
      const hover = m.def.flies || m.def.phase ? Math.sin(time / 260 + item.phase) * 3 : 0;
      const dx = this.state.hero.x - m.x;
      const dy = this.state.hero.y - m.y;
      const len = Math.hypot(dx, dy) || 1;
      const lunge = item.lungeLeft > 0 ? Math.sin(item.lungeLeft * Math.PI) * 6 : 0;
      const scale = m.boss ? ABYSS_VIEW.bossTextureScale * m.radius : ABYSS_VIEW.monsterScale;
      const sx = x + (dx / len) * lunge;
      const sy = y + (dy / len) * lunge - (moving ? step * motion.bouncePx : 0) + hover - jump;
      const land = moving ? (1 - step) * motion.squash : 0;
      item.sprite.setAlpha(m.def.phase ? 0.8 : 1);
      if (item.pose) {
        const breath = moving ? 0 : Math.sin(time / SPRITE_VIEW.breatheMs + item.phase) * SPRITE_VIEW.breathe;
        item.pose.apply(item.sprite, sx, sy, m.facing < 0 ? -1 : 1, item.actLeft > 0 && !item.wakeLeft, 1 + land, 1 - land + breath);
      } else item.sprite.setPosition(sx, sy).setFlipX(m.facing < 0).setScale(scale * (1 + land), scale * (1 - land));
      item.flash.update(item.sprite, deltaMs);
      if (m.phase2) {
        // 6G 2페이즈: 발밑에서 붉은 기운이 맥동한다
        const pulse = 0.5 + Math.sin(time / 160) * 0.5;
        // 위험 예고(테두리 있는 원)와 헷갈리지 않게 테두리 없는 타원만 몸 아래에 깐다
        for (const k of [1, 0.65]) this.auraGfx.fillStyle(BOSS_VIEW.phase2, 0.16 + pulse * 0.14).fillEllipse(x, y + m.radius * TILE * 0.7, m.radius * TILE * (2.6 + pulse * 0.4) * k, m.radius * TILE * (1.2 + pulse * 0.2) * k);
      }
      // 맞은 일반 몬스터만 머리 위 체력 막대 (보스는 HUD 막대)
      if (!m.boss && !m.disguised && m.hp < m.maxHp) {
        const w = TILE * 0.9;
        bars.fillStyle(0x000000, 0.7).fillRect(x - w / 2 - 1, y - TILE * 0.75 - 1, w + 2, 5);
        bars.fillStyle(0xff5a5a, 1).fillRect(x - w / 2, y - TILE * 0.75, w * Math.max(0, m.hp / m.maxHp), 3);
      }
    }
    for (const [uid, item] of this.monsters) {
      if (seen.has(uid)) continue;
      item.sprite.destroy();
      item.flash.destroy();
      this.monsters.delete(uid);
    }
  }

  _drawShots(alpha, deltaMs = 16) {
    const seen = new Set();
    for (const p of this.state.projectiles) {
      seen.add(p.uid);
      let img = this.shots.get(p.uid);
      if (!img) {
        const hero = p.owner === 'hero';
        const pet = p.owner === 'pet';
        const color = pet ? (p.element === 'poison' ? ABYSS_VIEW.pets.poison : ABYSS_VIEW.monsters[p.petId] ?? ABYSS_VIEW.pets.aura)
          : hero ? (ABYSS_VIEW.elements[p.element] ?? 0xffffff) : (ABYSS_VIEW.monsters[p.id] ?? ABYSS_VIEW.shots[p.id] ?? COLORS.danger);
        if (hero && p.weapon) {
          // 6A [무기] 투사체: 장착 무기 도트가 돌며 날아간다
          img = this._weaponImage(this._weaponSkin(p.art), ABYSS_VIEW.skills6a.throwPx).setDepth(6);
          if (p.ghost) img.setAlpha(0.7).setBlendMode('ADD');
        } else {
          img = this.scene.add.image(0, 0, hero || pet ? 'orb' : 'abyss-shot').setDepth(6).setTint(color)
            .setScale(pet ? ABYSS_VIEW.pets.shotScale : hero ? (p.gemId === 'meteorBarrage' ? 2.6 : p.gemId === 'basic' ? 1.2 : 1.8) : 1.6)
            .setBlendMode(hero || pet ? 'ADD' : 'NORMAL');
        }
        // 7F 수호자 펫의 관통 레이저: 가늘고 긴 빛줄기
        if (p.pierced) img.setTint(ABYSS_VIEW.pets.laser.glow).setScale(ABYSS_VIEW.pets.shotScale * 2.4, ABYSS_VIEW.pets.shotScale * 0.5).setRotation(p.angle);
        this.shots.set(p.uid, img);
      }
      if (p.weapon && p.owner === 'hero') img.rotation += (deltaMs / 1000) * ABYSS_VIEW.skills6a.throwSpinPerSec;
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
        const pose = monsterPose(this.scene, p.id, petHeight(p.id, p.boss));
        const aura = this.scene.add.image(0, 0, 'orb').setDepth(3.9).setTint(p.boss ? V.boss.ring : V.aura).setBlendMode('ADD');
        const sprite = this.scene.add.image(0, 0, pose ? pose.sheet.key : monsterTexture(this.scene, p.id)).setDepth(4.6);
        item = { sprite, pose, aura, flashLeft: 0, lungeLeft: 0, aimX: 1, aimY: 0, phase: p.uid * 0.9 };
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
      const hover = p.def.phase || ABYSS_MONSTERS[p.id]?.flies ? Math.sin(time / 240 + item.phase) * 2.5 : 0;
      const lunge = item.lungeLeft > 0 ? Math.sin(item.lungeLeft * Math.PI) * 5 : 0;
      const squash = moving ? (1 - step) * MOTION.monster.squash : 0;
      const down = p.downMs > 0;
      const px = x + item.aimX * lunge;
      const py = y + item.aimY * lunge - (moving ? step * MOTION.monster.bouncePx : 0) + hover;
      if (item.pose) item.pose.apply(item.sprite, px, py, p.facing < 0 ? -1 : 1, item.lungeLeft > 0, 1 + squash, 1 - squash);
      else item.sprite.setPosition(px, py).setFlipX(p.facing < 0).setScale(V.scale * (1 + squash), V.scale * (1 - squash));
      item.sprite.setAlpha(down ? V.downAlpha : p.def.phase ? 0.85 : 1);
      item.aura.setPosition(x, y + 4).setScale(V.auraScale + (quality.glow ? Math.sin(time / 300 + item.phase) * 0.12 : 0)).setAlpha(down ? 0.08 : V.auraAlpha);
      if (p.boss && !down) {
        // 7F 길들인 보스: 발밑에 금빛과 보라 고리가 엇갈려 숨 쉰다
        const beat = quality.glow ? Math.sin(time / 260 + item.phase) : 0;
        const R = V.boss;
        this.auraGfx.lineStyle(2, R.ring, 0.75).strokeEllipse(x, y + 13, (R.ringPx + beat) * 2, (R.ringPx + beat) * 0.8);
        this.auraGfx.lineStyle(1, R.ring2, 0.8).strokeEllipse(x, y + 13, (R.ringPx + 3 - beat) * 2, (R.ringPx + 3 - beat) * 0.8);
      }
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
  _drawMineBracket(time, deltaMs = 16) {
    const g = this.bracketGfx;
    g.clear();
    const B = ABYSS_VIEW.mineBracket;
    const aim = this.state.miningTarget;
    const hidden = aim && this.map.crackAt(aim.tx, aim.ty) && this.map.hpAt(aim.tx, aim.ty) >= this.map.maxHpOf(T.secretCrack, aim.ty); // 7G 아직 안 건드린 틈은 조준 표시로 들통나지 않는다
    const t = hidden ? null : aim;
    // 6B: 화면 위치(px, py)가 대상 칸으로 짧게 보간해 따라가고, 대상이 없어지면 살짝 흐려지며 사라진다
    const br = (this.bracket ??= { x: 0, y: 0, a: 0, on: false });
    if (t) {
      const tx = toWorld(t.tx);
      const ty = toWorld(t.ty);
      if (!br.on || br.a <= 0) Object.assign(br, { x: tx, y: ty });
      const k = 1 - Math.exp(-deltaMs / (B.followMs / 3));
      br.x += (tx - br.x) * k;
      br.y += (ty - br.y) * k;
      br.a = Math.min(1, br.a + deltaMs / B.fadeMs);
      br.on = true;
    } else {
      br.a = Math.max(0, br.a - deltaMs / B.fadeMs);
      br.on = false;
    }
    if (br.a <= 0) return;
    const pulse = Math.round((Math.sin((time / B.pulseMs) * Math.PI) * 0.5 + 0.5) * B.pulsePx);
    const half = TILE / 2 + pulse;
    const cx = Math.round(br.x);
    const cy = Math.round(br.y);
    const corner = (color, alpha, off) => {
      g.fillStyle(color, alpha * br.a);
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const x = (sx < 0 ? cx - half : cx + half - B.thick) + off;
        const y = (sy < 0 ? cy - half : cy + half - B.thick) + off;
        g.fillRect(sx < 0 ? x : cx + half - B.arm + off, y, B.arm, B.thick); // 가로 팔
        g.fillRect(x, sy < 0 ? y : cy + half - B.arm + off, B.thick, B.arm); // 세로 팔
      }
    };
    corner(B.shadow, B.alpha * 0.5, 1); // 1픽셀 그림자로 밝은 암반 위에서도 보이게
    corner(B.color, B.alpha, 0);
  }

  /**
   * 7G 깨진 틈: 벽과 같은 칸에 아주 옅은 실금을 긋고, 가끔 따뜻한 빛과 티끌이 안쪽으로 샌다.
   * 지금 시야 안일 때만 그린다 (미니맵·전체 지도에는 벽으로만 나온다)
   */
  _drawCrack(time) {
    const g = this.crackGfx.clear();
    if (this.map.isDimension) return;
    const s = this.map.secrets.near(Math.round(this.state.hero.y), 12);
    if (!s || s.open || this.map.fogAt(s.crackX, s.row) !== FOG.VISIBLE) return;
    const C = ABYSS_VIEW.secretCrack;
    const x = s.crackX * TILE;
    const y = s.row * TILE;
    const at = (px, py) => [x + (s.side > 0 ? px : TILE - px), y + py]; // 안쪽(지도 쪽)이 0
    const zig = [[2, 9], [9, 16], [6, 25], [15, 33], [11, 42], [19, 51], [14, 58]];
    for (const [off, color, alpha] of [[1, C.dark, C.lineAlpha * 1.6], [0, C.line, C.lineAlpha]]) {
      g.lineStyle(1, color, alpha);
      zig.slice(1).forEach((p, i) => g.lineBetween(...at(zig[i][0] + off, zig[i][1]), ...at(p[0] + off, p[1])));
      g.lineBetween(...at(15 + off, 33), ...at(24 + off, 29)).lineBetween(...at(11 + off, 42), ...at(3 + off, 47));
    }
    const t = (time % C.everyMs) / C.glowMs;
    if (t >= 1) return;
    const k = Math.sin(t * Math.PI);
    g.lineStyle(2, C.glow, C.glowAlpha * k * 1.6);
    zig.slice(1).forEach((p, i) => g.lineBetween(...at(...zig[i]), ...at(...p)));
    g.fillStyle(C.glow, C.glowAlpha * k * 0.5).fillRect(...at(s.side > 0 ? 0 : TILE, 6), TILE * 0.7, TILE * 2 - 12);
    for (let i = 0; i < C.dust; i++) {
      const p = (t * 1.3 + i * 0.21) % 1;
      const [dx, dy] = at(2 - p * C.drift, 10 + ((i * 23) % 46) - p * 5 + Math.sin(time / 170 + i) * 2);
      g.fillStyle(C.glow, C.dustAlpha * k * (1 - p)).fillRect(Math.round(dx), Math.round(dy), 2, 2);
    }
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
      if (mk.kind === 'secret') {
        // 7G 벽 너머의 메아리: 금빛 물음표 도트가 희미하게 떠오른다
        g.fillStyle(color, 0.8 * a);
        for (const [qx, qy, w, h] of [[-2, -5, 4, 1], [-3, -4, 1, 2], [2, -4, 1, 2], [1, -2, 1, 1], [0, -1, 1, 2], [0, 3, 1, 1]]) g.fillRect(cx + qx * 3, cy + qy * 3 + Math.round(Math.sin(time / 220) * 2), w * 3, h * 3);
        g.lineStyle(2, color, 0.4 * a).strokeCircle(cx, cy, r * 1.7);
        continue;
      }
      g.lineStyle(2, color, 0.9 * a).strokeCircle(cx, cy, r);
      g.fillStyle(color, 0.35 * a).fillCircle(cx, cy, r * 0.45);
    }
  }

  /** 보스·운석 예고: 차오르다가 다 차면 터진다 */
  _drawTelegraphs(deltaMs) {
    const g = this.telegraphs;
    g.clear();
    this.warnings = this.warnings.filter((w) => (w.leftMs -= deltaMs) > 0);
    for (const w of this.warnings) drawWarning(g, w);
  }
}

/**
 * 6D 타일 코드 → 지형 그림 { key, floor(바닥 색 이름), boss, rock(Act 색을 입힐 암석) }.
 * dimension: 차원 석실, gateRow: 관문 줄 (열리면 빈 칸이 되므로 줄 번호로 열린 관문을 안다)
 */
export function tileLook(code, biome, dimension, gateRow) {
  switch (code) {
    case T.rock: return { key: 'tile_abyss_rock', rock: true };
    case T.hard: return { key: 'tile_abyss_hard_rock', rock: true };
    case T.goldVein: return { key: 'tile_abyss_gold' };
    case T.crystalVein: return { key: 'tile_abyss_crystal' };
    case T.gate: return { key: 'tile_abyss_gate_closed' };
    case T.secretCrack: // 7G 깨진 틈은 벽과 같은 그림. 실금과 빛은 _drawCrack이 얹는다
    case T.wall: return { key: dimension ? 'tile_abyss_arena_wall' : 'tile_abyss_boss_wall' };
    case T.arena: return dimension ? { key: 'tile_abyss_floor_arena', floor: 'dimension' } : { key: `tile_abyss_floor_act${biome}`, floor: biome, boss: true };
    default: return gateRow && !dimension ? { key: 'tile_abyss_gate_open' } : { key: `tile_abyss_floor_act${biome}`, floor: biome };
  }
}

/** 타일 코드 → 텍스처 이름 (코드 도트) */
function tileTexture(code, biome, v) {
  switch (code) {
    case T.rock: return `abyss-rock-${biome}-${v}`;
    case T.hard: return `abyss-hard-${biome}-${v}`;
    case T.goldVein: return `abyss-gold-${v}`;
    case T.crystalVein: return `abyss-crystal-${v}`;
    case T.gate: return 'abyss-gate';
    case T.secretCrack:
    case T.wall: return 'abyss-wall';
    case T.arena: return 'abyss-arena';
    default: return `abyss-floor-${biome}`;
  }
}
