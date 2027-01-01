import { TILE, HIT_FLASH, RARITY_VIEW, MOTION, ABYSS_HERO_VIEW, SPRITE_VIEW, SWING, toWorld } from './theme.js';
import { sheetPose } from './assetLoader.js';
import { quality } from './quality.js';
import { HeldGear } from './HeldGear.js';
import { beatOf, swingPose } from './heldPose.js';

const SWING_MS = { pickaxe: 190, sword: 200, mage: 260, hammer: 330 };
const LUNGE_PX = { pickaxe: 7, sword: 9, mage: -4, hammer: 10 }; // 음수는 발사 반동
const SCALE = { pickaxe: 1.2, sword: 1.35, mage: 1.25, hammer: 1.5 };

/**
 * 소인들을 그린다: 통통 튀는 걸음, 블록으로 달려들었다 튕겨 나오는 타격 모션.
 * MVP 6C: 정식 2프레임 그림이 있으면 대기·행동 프레임으로, 없으면 코드 도트 몸 + 도구로 그린다.
 * MVP 4.5C: 몸은 회전하지 않고 좌우 반전(flipX)으로만 방향을 바꾼다. 도구 휘두르기만 기울어진다
 */
export class UnitView {
  /** @param loadout 6L 장착 무기·방어구 모습 (weaponSpriteMapper.forgeLoadout) */
  constructor(scene, loadout = {}) {
    this.scene = scene;
    this.loadout = loadout;
    this.items = new Map(); // unit id → { body, tool, aura, rank, facing, swingLeft, phase }
  }

  add(unit) {
    // 5C 심연 영웅: 직업 모습(heroBody), 1.35배, 금·청록 오라와 머리 위 작은 체력 막대
    const look0 = unit.isAbyssHero ? unit.heroBody ?? unit.weapon.id : unit.weapon.id;
    const look = RARITY_VIEW[unit.rarity - 1];
    // 6L 방식 A: 빈손 몸통에 장착 무기를 쥐여 준다. 그림이 없으면 예전 시트, 그것도 없으면 코드 도트
    const [id, height, base, full] = unit.isAbyssHero
      ? [unit.heroClass, SPRITE_VIEW.hero * ABYSS_HERO_VIEW.scale, 'abyssBase', 'abyssClass']
      : [look0, SPRITE_VIEW.unit[look0] * look.scale, 'unitBase', 'unit'];
    const wear = this.loadout[unit.isAbyssHero ? 'hero' : look0];
    const bare = wear && this.scene.textures.exists(wear.weapon.key) ? sheetPose(this.scene, base, id, height) : null;
    const pose = bare ?? sheetPose(this.scene, full, id, height);
    const tool = pose ? null : this.scene.add.image(0, 0, `tool-${look0}`).setOrigin(0.05, 0.5).setDepth(3);
    const body = this.scene.add.image(0, 0, pose ? pose.sheet.key : `body-${look0}`).setDepth(4);
    const held = bare ? new HeldGear(this.scene, wear, bare, body, 4) : null;
    const scale = unit.isAbyssHero ? SCALE[look0] * ABYSS_HERO_VIEW.scale : SCALE[unit.weapon.id] * look.scale;
    const aura = unit.isAbyssHero
      ? this.scene.add.image(0, 0, 'orb').setTint(ABYSS_HERO_VIEW.aura).setBlendMode('ADD').setDepth(2.5)
      : look.mark ? this.scene.add.image(0, 0, look.mark).setTint(look.color).setDepth(2.5) : null;
    const inner = unit.isAbyssHero ? this.scene.add.image(0, 0, 'orb').setTint(ABYSS_HERO_VIEW.auraInner).setBlendMode('ADD').setDepth(2.6) : null;
    const bar = unit.isAbyssHero ? this.scene.add.graphics().setDepth(4.7) : null;
    // 멀리서도 희귀도가 보이도록 머리 위에 마름모 배지 (고급 1개, 에픽 2개, 전설 3개)
    const rank = unit.rarity > 1 ? this.scene.add.image(0, 0, `rank-${unit.rarity}`).setTint(look.color).setDepth(4.6) : null;
    const mid = this.scene.state.grid.size / 2;
    this.items.set(unit.id, {
      pose, held, body, tool, aura, rank, scale, inner, bar, hero: !!unit.isAbyssHero, kind: look0,
      rankLift: pose ? pose.head + 5 : MOTION.rankOffsetPx * look.scale,
      facing: unit.x <= mid ? 1 : -1, // 1 오른쪽, -1 왼쪽. 처음에는 덩어리 쪽을 본다
      swingLeft: 0,
      phase: unit.id * 1.7,
      flashLeft: 0,
      hiddenLeft: 0,
    });
  }

  /**
   * 3합체 연출: 사라진 세 명의 모습이 가운데로 모여 빛나고, 새 소인은 모인 뒤에 나타난다
   * @param e core의 unitsMerged 이벤트
   */
  merge(e) {
    const ms = 320;
    for (const from of e.from) {
      // 사라지는 소인이 들고 있던 무기까지 그대로 빛으로 모인다
      const shade = this.items.get(from.id)?.held?.snapshot(RARITY_VIEW[e.rarity - 1].color, { fill: true });
      this.remove(from.id);
      if (shade) {
        const { foot } = sheetPose(this.scene, 'unitBase', e.weaponId, SPRITE_VIEW.unit[e.weaponId]);
        this.scene.tweens.add({
          targets: shade.setDepth(4.5), x: toWorld(e.x), y: toWorld(e.y) + foot, scaleX: shade.scaleX * 0.6, scaleY: shade.scaleY * 0.6, alpha: 0.4,
          duration: ms, ease: 'Cubic.In', onComplete: () => shade.destroy(),
        });
        continue;
      }
      const pose = sheetPose(this.scene, 'unitBase', e.weaponId, SPRITE_VIEW.unit[e.weaponId]) ?? sheetPose(this.scene, 'unit', e.weaponId, SPRITE_VIEW.unit[e.weaponId]);
      const size = pose ? pose.scale : SCALE[e.weaponId];
      const ghost = this.scene.add.image(toWorld(from.x), toWorld(from.y), pose ? pose.sheet.key : `body-${e.weaponId}`, 0)
        .setDepth(4.5).setScale(size).setTintFill(RARITY_VIEW[e.rarity - 1].color);
      this.scene.tweens.add({
        targets: ghost, x: toWorld(e.x), y: toWorld(e.y), scale: size * 0.6, alpha: 0.4,
        duration: ms, ease: 'Cubic.In', onComplete: () => ghost.destroy(),
      });
    }
    const item = this.items.get(e.unit.id);
    if (item) item.hiddenLeft = ms;
  }

  strike(unitId) {
    const item = this.items.get(unitId);
    if (item) item.swingLeft = 1;
  }

  hit(unitId) {
    const item = this.items.get(unitId);
    if (!item) return;
    item.flashLeft = HIT_FLASH.ms;
    item.body.setTint(HIT_FLASH.ally);
  }

  remove(unitId) {
    const item = this.items.get(unitId);
    if (!item) return;
    item.held?.destroy();
    item.body.destroy();
    item.tool?.destroy();
    item.aura?.destroy();
    item.rank?.destroy();
    item.inner?.destroy();
    item.bar?.destroy();
    this.items.delete(unitId);
  }

  /** 칸 중심에서 체력 막대까지의 높이. 정식 그림일 때만 (코드 도트는 HealthBarView 기본값) */
  barLift(unitId) {
    const item = this.items.get(unitId);
    return item?.pose ? item.pose.head + (item.rank ? 12 : 6) : null;
  }

  update(units, alpha, time, deltaMs, celebrating) {
    for (const unit of units) {
      const item = this.items.get(unit.id);
      if (!item) continue;
      if (item.hiddenLeft > 0) {
        item.hiddenLeft -= deltaMs;
        const show = item.hiddenLeft <= 0;
        item.body.setVisible(show);
        item.tool?.setVisible(show);
        item.held?.setVisible(show);
        item.aura?.setVisible(show);
        item.rank?.setVisible(show);
      }
      if (item.flashLeft > 0 && (item.flashLeft -= deltaMs) <= 0) item.body.clearTint();
      const kind = item.kind ?? unit.weapon.id;
      const x = toWorld(unit.prevX + (unit.x - unit.prevX) * alpha);
      const y = toWorld(unit.prevY + (unit.y - unit.prevY) * alpha);

      const moving = unit.x !== unit.prevX || unit.y !== unit.prevY;
      const aim = unit.foe ?? unit.target;
      // 좌우 방향: 공격 중이면 대상 쪽, 걸을 때는 가는 쪽. 아주 작은 좌우 움직임으로는 바꾸지 않는다
      const dx = unit.attacking && aim ? aim.x - unit.x : moving ? unit.x - unit.prevX : 0;
      if (Math.abs(dx) > MOTION.faceDeadzone) item.facing = Math.sign(dx);
      const dir = item.facing;

      item.swingLeft = Math.max(0, item.swingLeft - deltaMs / SWING_MS[kind]);
      const s = item.swingLeft; // 1 = 맞는 순간, 0 = 동작 끝
      // 맞는 순간 대상 쪽으로 파고들고, 그 반동으로 뒤로 튕긴 뒤 제자리로
      const jab = s > 0 ? Math.cos((1 - s) * Math.PI * 1.5) * s * LUNGE_PX[kind] : 0;
      let lx = dir;
      let ly = 0;
      if (aim) {
        const len = Math.hypot(aim.x - unit.x, aim.y - unit.y) || 1;
        lx = (aim.x - unit.x) / len;
        ly = (aim.y - unit.y) / len;
      }
      // 다음 타격 직전에는 도구를 들어 올린다
      const ready = unit.attacking ? 1 - Math.min(1, unit.cooldown / 0.18) : 0;
      const swing = s > 0 ? 0.5 - (1 - s) * 0.9 : -0.4 - ready * 0.8;
      // 6Q 무기를 쥔 몸은 컷(대기·걸음 2·준비·타격)으로만 움직인다. 소인마다 박자는 어긋난다
      const snap = item.held && swingPose(item.held.look.weapon.kind, { s, ready, moving: moving && !celebrating, beat: beatOf(time, SWING.walkMs, item.phase) });
      const lunge = snap ? snap.push * LUNGE_PX[kind] : jab;

      // 걸음 바운스: 소인마다 박자를 어긋나게 해서 떼가 물결치듯 튄다
      const step = moving && !celebrating ? Math.abs(Math.sin(time / MOTION.unit.stepMs + item.phase)) : 1;
      const bounce = !snap && moving && !celebrating ? step * MOTION.unit.bouncePx : 0;
      const land = moving && !celebrating ? (1 - step) * MOTION.unit.squash : 0;
      const hop = celebrating ? Math.abs(Math.sin(time / 130 + item.phase)) * TILE * 0.35 : 0;
      const bx = x + lx * lunge;
      const by = y + ly * lunge - hop - bounce;

      if (snap) {
        const dip = snap.step === 'idle' && !celebrating && beatOf(time, SWING.idleMs, item.phase) ? SWING.idleDip : 1;
        item.held.update({ x: bx, y: by, dir, swing: snap, sy: dip, time, phase: item.phase });
      } else if (item.pose) {
        item.pose.apply(item.body, bx, by, dir, s > SPRITE_VIEW.actUntil, 1 + s * 0.08 + land, 1 - s * 0.06 - land);
      } else {
        item.body.setPosition(bx, by).setFlipX(dir < 0);
        item.body.setScale(item.scale * (1 + s * 0.18 + land), item.scale * (1 - s * 0.14 - land));
      }
      const pulse = unit.rarity > 2 && quality.glow ? Math.sin(time / 180 + item.phase) * 0.07 : 0;
      item.aura?.setPosition(bx, y + ly * lunge - hop).setScale(item.scale * (0.78 + pulse));
      item.rank?.setPosition(bx, by - item.rankLift);
      // 도구는 앞쪽 아래에 들고, 휘두를 때만 기운다 (왼쪽을 볼 때는 거울처럼 반대로)
      item.tool?.setPosition(bx + dir * 2, by + 5).setFlipX(dir < 0).setOrigin(dir < 0 ? 0.95 : 0.05, 0.5)
        .setRotation(dir * swing).setScale(item.scale);
      if (item.hero) this._heroExtras(item, unit, bx, by, y, time);
    }
  }

  /** 심연 영웅: 숨 쉬는 이중 오라와 머리 위 체력 막대 */
  _heroExtras(item, unit, bx, by, y, time) {
    const V = ABYSS_HERO_VIEW;
    const breathe = Math.sin(time / 220 + item.phase);
    item.aura.setPosition(bx, y + 2).setScale(item.scale * (1.5 + breathe * 0.12)).setAlpha(V.auraAlpha);
    item.inner.setPosition(bx, by).setScale(item.scale * (0.9 - breathe * 0.08)).setAlpha(V.auraAlpha * 0.7);
    const g = item.bar;
    g.clear();
    const w = TILE * 1.1;
    const top = by - (item.pose ? item.pose.head + 8 : TILE * 0.95);
    g.fillStyle(0x000000, 0.75).fillRect(bx - w / 2 - 1, top - 1, w + 2, 5);
    g.fillStyle(V.bar, 1).fillRect(bx - w / 2, top, w * Math.max(0, unit.hp / unit.maxHp), 3);
  }
}
