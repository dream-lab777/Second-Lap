import Phaser from 'phaser';
import { AbyssState } from '../core/abyss/AbyssState.js';
import { cleanAbyss, settleRun, actInfo } from '../core/abyss/abyssProfile.js';
import { moveHero, aimHero, holdAttack, castSkill, dash, returnToHub, allocateInRun } from '../core/abyss/abyssCommands.js';
import { cleanMaterials } from '../core/metaProgress.js';
import { TILE_CODES as T } from '../core/abyss/AbyssMap.js';
import { getSave } from './sharedSave.js';
import { ABYSS_GEMS } from '../data/abyssSkills.js';
import { MATERIALS } from '../data/materials.js';
import { TILE, ABYSS_VIEW, COLORS, toCell } from '../view/theme.js';
import { createTextures } from '../view/textures.js';
import { createAbyssTextures } from '../view/abyssTextures.js';
import { AbyssWorldView } from '../view/AbyssWorldView.js';
import { AbyssHudView } from '../view/AbyssHudView.js';
import { EffectsView } from '../view/EffectsView.js';
import { VfxManager } from '../view/VfxManager.js';
import { SoundManager } from '../view/SoundManager.js';
import { DamageNumberView } from '../view/DamageNumberView.js';
import { showsDamageNumbers } from '../core/saveStorage.js';

const MAX_FRAME_MS = 250;
const HIT_SOUND = { pickaxe: 'hitPickaxe', sword: 'hitSword', mage: 'hitMage', hammer: 'hitHammer' };
const TILE_POP = { [T.goldVein]: 'relic', [T.crystalVein]: 'powerCrystal' };
const RESULT_DELAY_MS = 900;

/**
 * 심연 탐사 (MVP 5A). 영웅 하나가 끝없는 지하를 파고 내려간다.
 * 이 장면은 입력을 명령으로 바꿔 AbyssState에 넘기고, core 이벤트를 연출로 바꾸며, 판이 끝나면 정산해 저장한다
 */
export class AbyssScene extends Phaser.Scene {
  constructor() {
    super('AbyssScene');
  }

  /** @param data 로비 심연 탭 출격 { act } */
  create(data) {
    createTextures(this);
    createAbyssTextures(this);
    this.save = getSave();
    this.settled = false;
    this.paused = false;
    const profile = cleanAbyss(this.save.get('abyss'));
    this.levelBefore = profile.level;
    // 새 판의 지형 시드 (Math.random 예외)
    this.state = new AbyssState({ profile, seed: Math.floor(Math.random() * 2 ** 32), startAct: data?.act ?? 1 });
    this._setBackground();

    this.world = new AbyssWorldView(this, this.state);
    this.effects = new EffectsView(this);
    this.vfx = new VfxManager(this, { lumpView: { bounce() {} }, effects: this.effects });
    this.sfx = new SoundManager({ muted: !!this.save.get('settings', {}).muted });
    this.damageNumbers = new DamageNumberView(this);
    this.damageNumbers.setEnabled(showsDamageNumbers(this.save.get('settings')));
    this.stick = { x: 0, y: 0 };
    this.sent = { mx: null, my: null };
    this.mouse = false;

    this.hud = new AbyssHudView({
      onAttack: (held) => this.state.applyCommand(holdAttack(held)),
      onStick: (x, y) => {
        this.stick = { x, y };
        if (x || y) this.state.applyCommand(aimHero(x, y));
      },
      onSkill: (slot) => this.state.applyCommand(castSkill(slot)),
      onDash: () => this.state.applyCommand(dash()),
      onReturn: () => this.state.applyCommand(returnToHub()),
      onAllocate: (stat, amount) => {
        const r = this.state.applyCommand(allocateInRun(stat, amount));
        if (r.ok) this.sfx.play('click');
      },
      onPause: (on) => {
        this.paused = on;
        if (on) this.state.applyCommand(holdAttack(false));
      },
      onToggleMute: () => {
        const muted = !this.sfx.muted;
        this.sfx.setMuted(muted);
        this.save.set('settings', { ...this.save.get('settings', {}), muted });
        return muted;
      },
      onToHub: () => this.scene.start('LobbyScene', { tab: 'abyss' }),
    });
    this.hud.setMuted(this.sfx.muted);
    this.hud.update(this.state);
    this.hud.toast(`Act ${this.state.act} ${actInfo(this.state.act).name} · ${this.state.depth}m에서 출발`, 'big');

    this._bindInput();
    this._fitCamera();
    this._follow(1);
    this.scale.on('resize', this._fitCamera, this);
    // 탐사 중 창을 닫으면 쓰러진 것으로 정산한다 (귀환 없이 나가서 손실을 피할 수 없게)
    this.onPageHide = () => this._settle('dead');
    window.addEventListener('pagehide', this.onPageHide);
    this.events.once('shutdown', () => {
      window.removeEventListener('pagehide', this.onPageHide);
      this.scale.off('resize', this._fitCamera, this);
      this.hud.destroy();
      this.sfx.destroy();
    });
  }

  // ── 입력 ─────────────────────────────────────────────

  _bindInput() {
    const kb = this.input.keyboard;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT');
    kb.addCapture('SPACE,TAB,UP,DOWN,LEFT,RIGHT');
    const when = (key, fn) => kb.on(`keydown-${key}`, (e) => {
      if (e.repeat && key !== 'SPACE') return;
      fn();
    });
    when('Q', () => !this.paused && this.state.applyCommand(castSkill('q')));
    when('E', () => !this.paused && this.state.applyCommand(castSkill('e')));
    when('SPACE', () => !this.paused && this.state.applyCommand(dash()));
    when('M', () => this.hud.toggleModal('map'));
    when('TAB', () => this.hud.toggleModal('panel'));
    when('ESC', () => this.hud.closeModal());
    this.input.on('pointermove', (p) => {
      if (!p.wasTouch) this.mouse = true;
    });
    this.input.on('pointerdown', (p) => {
      if (p.wasTouch || this.paused) return;
      this.mouse = true;
      this.state.applyCommand(holdAttack(true));
    });
    this.input.on('pointerup', (p) => {
      if (!p.wasTouch) this.state.applyCommand(holdAttack(false));
    });
  }

  /** 키보드가 눌려 있으면 키보드, 아니면 가상 조이스틱으로 이동 */
  _sendMove() {
    const k = this.keys;
    let mx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    let my = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    if (!mx && !my) [mx, my] = [this.stick.x, this.stick.y];
    if (this.paused) [mx, my] = [0, 0];
    if (mx !== this.sent.mx || my !== this.sent.my) {
      this.sent = { mx, my };
      this.state.applyCommand(moveHero(mx, my));
      // 마우스를 쓰지 않으면 가는 쪽을 조준한다
      if (!this.mouse && (mx || my)) this.state.applyCommand(aimHero(mx, my));
    }
    if (this.mouse) {
      const p = this.input.activePointer;
      const { x, y } = this.cameras.main.getWorldPoint(p.x, p.y);
      const h = this.state.hero;
      this.state.applyCommand(aimHero(toCell(x) - h.x, toCell(y) - h.y));
    }
  }

  // ── 프레임 ───────────────────────────────────────────

  update(time, delta) {
    if (!this.paused && !this.state.outcome) {
      this._sendMove();
      this.state.update(Math.min(delta, MAX_FRAME_MS));
    }
    this._playEvents(this.state.drainEvents());
    this.world.update(time, delta);
    this.vfx.update(delta);
    this.damageNumbers.update(delta);
    this._follow(ABYSS_VIEW.cameraLerp);
    this.hud.update(this.state);
  }

  _fitCamera() {
    const cam = this.cameras.main;
    const { width, height } = this.scale.gameSize;
    const zoom = Math.min(ABYSS_VIEW.zoom.max, Math.max(ABYSS_VIEW.zoom.min, Math.min(width, height) / (ABYSS_VIEW.zoomCells * TILE)));
    cam.setZoom(zoom);
  }

  /** 영웅을 따라가는 카메라. 지도가 화면보다 좁으면 가로는 가운데에 둔다 */
  _follow(lerp) {
    const cam = this.cameras.main;
    const h = this.state.hero;
    const a = this.state.tickAlpha;
    const hx = (h.prevX + (h.x - h.prevX) * a + 0.5) * TILE;
    const hy = (h.prevY + (h.y - h.prevY) * a + 0.5) * TILE;
    const viewW = cam.width / cam.zoom;
    const viewH = cam.height / cam.zoom;
    const mapW = this.state.map.width * TILE;
    const cx = viewW >= mapW ? mapW / 2 : Math.min(mapW - viewW / 2, Math.max(viewW / 2, hx));
    const cy = Math.max(viewH / 2 - TILE * 3, hy);
    const cur = cam.midPoint;
    const nx = cur.x + (cx - cur.x) * lerp;
    const ny = cur.y + (cy - cur.y) * lerp;
    cam.centerOn(lerp >= 1 ? cx : nx, lerp >= 1 ? cy : ny);
  }

  _setBackground() {
    const biome = actInfo(this.state.act).biome;
    this.cameras.main.setBackgroundColor(ABYSS_VIEW.biomes[biome].bg);
  }

  // ── core 이벤트 → 연출 ───────────────────────────────

  _playEvents(events) {
    const hero = this.state.hero;
    const body = this.state.classDef.body;
    for (const e of events) {
      switch (e.type) {
        case 'heroAttack':
          this.world.heroSwing(e);
          if (e.kind === 'quake') {
            this.vfx.strike({ weaponId: 'hammer', x: e.tx, y: e.ty, fromX: e.x, fromY: e.y, vfxTier: 2, splash: 1 });
            this.sfx.play('hitHammer');
          } else if (e.kind === 'bolt') this.sfx.play('hitMage');
          break;
        case 'tileHit':
          this.effects.chip({ type: 'rock', x: e.x, y: e.y }, hero.x, hero.y);
          if (this.state.classDef.basic.kind === 'melee') this.vfx.strike({ weaponId: body, x: e.x, y: e.y, fromX: hero.x, fromY: hero.y, vfxTier: 1 });
          this.sfx.play(HIT_SOUND[body] ?? 'hitPickaxe');
          this.world.tileChanged();
          break;
        case 'tileBroken':
          this.effects.pop(TILE_POP[e.code] ?? 'rock', e.x, e.y, TILE_POP[e.code] ? 18 : 9);
          this.sfx.play(TILE_POP[e.code] ? 'ding' : 'blockBreak');
          break;
        case 'monsterHit':
          this.world.monsterHit(e.uid);
          this.damageNumbers.add({ key: `m${e.uid}`, x: e.x, y: e.y, amount: e.amount, strong: e.boss, heavy: false });
          if (this.state.classDef.basic.kind === 'melee' && !e.element) {
            this.vfx.strike({ weaponId: body === 'pickaxe' ? 'pickaxe' : 'sword', x: e.x, y: e.y, fromX: e.fromX, fromY: e.fromY, onMonster: true, vfxTier: 1 });
          }
          this.sfx.play(HIT_SOUND[body] ?? 'hitSword');
          break;
        case 'monsterDied':
          this.effects.pop(e.boss ? 'core' : 'nest', e.x, e.y, e.boss ? 40 : 12);
          break;
        case 'monsterAttack':
          this.world.monsterAttack(e.uid);
          break;
        case 'heroHit':
          this.world.heroHit(e);
          if (e.amount) this.damageNumbers.add({ key: 'hero', x: e.x, y: e.y, amount: e.amount, strong: true, heavy: true });
          this.effects.shake(90, 0.004);
          this.sfx.play('thud');
          break;
        case 'shield':
          this.effects.shockwave(e.x, e.y, TILE * 2, 240, 0x8fe3ff);
          break;
        case 'dash':
          this.effects.shockwave(e.x, e.y, TILE * 1.6, 200, 0xffffff);
          this.sfx.play('click');
          break;
        case 'skillCast':
          this._skillVfx(e);
          break;
        case 'spinHit':
          this.vfx.cleave({ x: e.x, y: e.y, reach: e.radius / 1.1, vfxTier: 2 });
          break;
        case 'explosion':
          this.vfx.magicImpact({ weaponId: 'mage', x: e.x, y: e.y, vfxTier: 2, blast: e.radius > 1.5 });
          this.effects.shockwave(e.x, e.y, TILE * e.radius * 2.2, 260, ABYSS_VIEW.elements[e.element] ?? 0xffffff);
          break;
        case 'chain':
          this.vfx.chain({ fromX: e.fromX, fromY: e.fromY, x: e.x, y: e.y, vfxTier: 2 });
          break;
        case 'quake':
          this.effects.shockwave(e.x, e.y, TILE * e.radius * 2.4, 240, 0xd9f3ff);
          break;
        case 'expGain':
          break;
        case 'levelUp':
          this.effects.shockwave(hero.x, hero.y, TILE * 4, 480, 0xffd23f);
          this.sfx.play('legendSummon');
          this.hud.toast(`레벨 업! Lv ${e.level} · 스탯 포인트 ${e.points} ([스탯/스킬] 또는 Tab)`, 'gold');
          break;
        case 'loot':
          this._lootToast(e);
          break;
        case 'classUnlocked':
          this.hud.toast(`전직 조건 달성: ${e.name} (거점 전직소)`, 'gold');
          this.sfx.play('relic');
          break;
        case 'actChanged':
          this.hud.toast(`Act ${e.act} · ${e.name}`, 'big');
          this._setBackground();
          break;
        case 'bossSpawn':
          this.hud.toast(`보스 출현: ${e.name}`, 'danger');
          this.sfx.play('boss');
          this.effects.shake(300, 0.008);
          break;
        case 'bossTelegraph':
          this.world.telegraph(e);
          this.sfx.play('ventWarn');
          break;
        case 'bossSlam':
          this.effects.shockwave(e.x, e.y, TILE * e.radius * 2, 320, ABYSS_VIEW.telegraph);
          this.effects.shake(200, 0.01);
          this.sfx.play('vent');
          break;
        case 'summon':
          this.effects.shockwave(e.x, e.y, TILE * 1.5, 260, COLORS.danger);
          break;
        case 'bossDown':
          this.hud.toast(`${e.name} 처치! 다음 Act 체크포인트가 열렸습니다`, 'gold');
          this.sfx.play('bossDown');
          this.effects.shake(500, 0.012);
          break;
        case 'gateOpen':
          this.hud.toast(`${e.y}m 관문이 열렸습니다`, 'big');
          break;
        case 'monsterShoot':
          break;
        case 'skillEmpty':
          this.hud.toast(`${e.slot.toUpperCase()} 칸에 액티브 젬이 없습니다`);
          break;
        case 'heroDied':
          this.effects.pop('nest', e.x, e.y, 30);
          this.sfx.play('defeat');
          break;
        case 'runEnd':
          this.time.delayedCall(e.outcome === 'dead' ? RESULT_DELAY_MS : 200, () => this._settle(e.outcome, true));
          if (e.outcome === 'returned') this.sfx.play('clear');
          break;
        default:
          break;
      }
    }
  }

  _skillVfx(e) {
    const color = ABYSS_VIEW.elements[e.element] ?? 0xffffff;
    this.sfx.play(e.sound ?? 'hitHammer');
    if (e.runeword && !e.echo) this.hud.toast(`✦ ${e.name}`, 'gold');
    const dir = { x: Math.cos(e.angle), y: Math.sin(e.angle) };
    switch (e.shape) {
      case 'cone': {
        const r = e.range * 0.6;
        this.vfx.strike({ weaponId: 'hammer', x: e.x + dir.x * r, y: e.y + dir.y * r, fromX: e.x, fromY: e.y, vfxTier: e.echo ? 2 : 3, splash: 1 });
        this.effects.shockwave(e.x + dir.x * r, e.y + dir.y * r, TILE * e.range * 1.6, 260, color);
        break;
      }
      case 'circle':
        this.vfx.strike({ weaponId: 'hammer', x: e.x, y: e.y, fromX: e.x, fromY: e.y - 1, vfxTier: 4, splash: 2 });
        this.effects.shockwave(e.x, e.y, TILE * e.radius * 2.2, 360, color);
        break;
      case 'spin':
        this.vfx.cleave({ x: e.x, y: e.y, reach: e.radius / 1.1, vfxTier: 3 });
        break;
      default:
        break;
    }
  }

  _lootToast(e) {
    if (e.kind === 'gem') {
      const g = ABYSS_GEMS[e.id];
      this.hud.toast(`${g.rare ? '희귀 ' : ''}젬 획득: ${g.name}`, g.rare ? 'gold' : '');
      this.sfx.play(g.rare ? 'rareSummon' : 'feed');
      this.effects.shockwave(e.x, e.y, TILE * 2, 300, ABYSS_VIEW.crystal.base);
    } else if (e.kind === 'material' && e.count > 1) {
      this.hud.toast(`${MATERIALS[e.id]?.name ?? e.id} ×${e.count}`);
    }
  }

  /** 판이 끝나면 한 번만 정산해 저장한다 */
  _settle(outcome, show = false) {
    if (this.settled) return;
    this.settled = true;
    if (!this.state.outcome) this.state.outcome = outcome;
    const summary = { ...this.state.summary(), outcome };
    const materials = cleanMaterials(this.save.get('materials'));
    const settled = settleRun(this.state.profile, materials, summary);
    this.save.set('abyss', settled.profile);
    this.save.set('materials', settled.materials);
    if (show) this.hud.showResult({ outcome, summary, settled, levelBefore: this.levelBefore });
  }
}
