import Phaser from 'phaser';
import { GameState } from '../core/GameState.js';
import { summon, rallyAt, clearRally, buyRelic, chooseRelic, resetMastery } from '../core/commands.js';
import { SaveStorage } from '../core/saveStorage.js';
import { STAGES, DEFAULT_STAGE } from '../data/stages.js';
import { TILE, COLORS, RARITY_VIEW, toCell } from '../view/theme.js';
import { createTextures } from '../view/textures.js';
import { LumpView } from '../view/LumpView.js';
import { UnitView } from '../view/UnitView.js';
import { MonsterView } from '../view/MonsterView.js';
import { ProjectileView } from '../view/ProjectileView.js';
import { HealthBarView } from '../view/HealthBarView.js';
import { EffectsView } from '../view/EffectsView.js';
import { VfxManager } from '../view/VfxManager.js';
import { RallyView } from '../view/RallyView.js';
import { HudView } from '../view/HudView.js';

const MAX_FRAME_MS = 250; // 탭 전환 등으로 프레임이 크게 밀렸을 때 상한
const HINT_MS = 15000;
const SAVE_GAP_MS = 3000;
const CLEAR_DELAY_MS = 1900;
const DEFEAT_DELAY_MS = 900;
const VIEW_TRIM = TILE * 4; // 바깥 빈 땅을 잘라 덩어리를 크게 보여 준다

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  create() {
    createTextures(this);
    this.save = new SaveStorage(browserStorage());
    this.state = new GameState({
      stage: STAGES[DEFAULT_STAGE], seed: Math.floor(Math.random() * 2 ** 32), mastery: this.save.get('mastery', {}),
    });
    this.worldSize = this.state.grid.size * TILE;
    this._drawGround();

    this.lumpView = new LumpView(this, this.state.grid);
    this.unitView = new UnitView(this);
    this.monsterView = new MonsterView(this);
    this.projectileView = new ProjectileView(this);
    this.healthBars = new HealthBarView(this);
    this.effects = new EffectsView(this);
    this.vfx = new VfxManager(this, { lumpView: this.lumpView, effects: this.effects });
    this.rallyView = new RallyView(this);
    this.hud = new HudView({
      onSummon: (count) => this.state.applyCommand(summon(count)),
      onBuyRelic: () => this.state.applyCommand(buyRelic()),
      onChooseRelic: (id) => this.state.applyCommand(chooseRelic(id)),
      onRestart: () => this.scene.restart(),
      onResetMastery: () => {
        this.state.applyCommand(resetMastery());
        this._saveMastery();
      },
    });

    this.input.on('pointerdown', (pointer) => {
      const accepted = pointer.rightButtonDown()
        ? this.state.applyCommand(clearRally())
        : this.state.applyCommand(rallyAt(toCell(pointer.worldX), toCell(pointer.worldY)));
      if (accepted) this.hud.hideHint();
    });

    const saveNow = () => this._saveMastery();
    this.time.addEvent({ delay: SAVE_GAP_MS, loop: true, callback: saveNow });
    window.addEventListener('pagehide', saveNow);

    this.time.delayedCall(HINT_MS, () => this.hud.hideHint());

    this._fitCamera();
    this.scale.on('resize', this._fitCamera, this);
    this.events.once('shutdown', () => {
      saveNow();
      window.removeEventListener('pagehide', saveNow);
      this.scale.off('resize', this._fitCamera, this);
    });
  }

  update(time, delta) {
    if (!this.hud.isMasteryOpen) this.state.update(Math.min(delta, MAX_FRAME_MS));
    this._playEvents(this.state.drainEvents());
    this.lumpView.update(time, delta);
    this.vfx.update(delta);
    const { units, monsters, projectiles, tickAlpha, isOver, rally, result } = this.state;
    this.unitView.update(units, tickAlpha, time, delta, result === 'clear');
    this.monsterView.update(monsters, tickAlpha, time, delta);
    this.projectileView.update(isOver ? [] : projectiles, tickAlpha, delta);
    this.healthBars.update(units, result === 'clear' ? [] : monsters, tickAlpha);
    this.rallyView.update(isOver ? null : rally, time);
    this.hud.update(this.state);
  }

  /** core에서 일어난 일을 연출로 바꾼다 */
  _playEvents(events) {
    let exposureChanged = false;
    for (const e of events) {
      switch (e.type) {
        case 'unitSpawned':
          this.unitView.add(e.unit);
          this._welcome(e.unit);
          break;
        case 'unitHit':
          this.unitView.hit(e.unit.id);
          break;
        case 'unitDied':
          this.unitView.remove(e.unit.id);
          this.effects.pop(e.unit.weapon.id, e.unit.x, e.unit.y, 14);
          break;
        case 'nestOpened':
          this.effects.shockwave(e.block.x, e.block.y, TILE * 5, 450, COLORS.danger);
          this.effects.shake(220, 0.005);
          break;
        case 'monsterSpawned':
          this.monsterView.add(e.monster);
          break;
        case 'monsterStrike':
          this.monsterView.strike(e.monsterId);
          break;
        case 'monsterHit':
          this.monsterView.hit(e.monster.id);
          this.effects.pop(e.monster.def.id, e.monster.x, e.monster.y, 2);
          break;
        case 'monsterDied':
          this.monsterView.remove(e.monster.id);
          this.effects.pop(e.monster.def.id, e.monster.x, e.monster.y, 22);
          break;
        case 'projectileLanded':
          this.vfx.magicImpact(e);
          break;
        case 'masteryUnlocked':
          this.hud.toastMastery(e);
          this._saveMastery();
          break;
        case 'strike':
          this.unitView.strike(e.unitId);
          this.vfx.strike(e);
          break;
        case 'chained':
          this.vfx.chain(e);
          break;
        case 'blockHit':
          this.lumpView.hit(e.block, e.fromX, e.fromY);
          this.effects.chip(e.block, e.fromX, e.fromY);
          break;
        case 'blockDestroyed':
          this.lumpView.remove(e.block);
          this.effects.burst(e.block);
          exposureChanged = true;
          break;
        case 'cleared':
          this._playClear();
          break;
        case 'defeated':
          this.time.delayedCall(DEFEAT_DELAY_MS, () => this.hud.showResult(this.state));
          break;
      }
    }
    if (exposureChanged) this.lumpView.refreshExposure();
  }

  /** 희귀 이상은 등장할 때 반짝이고, 전설은 알림도 띄운다 */
  _welcome(unit) {
    if (unit.rarity < 3) return;
    const legend = unit.rarity === 4;
    if (legend) {
      this.effects.pop('spark', unit.x, unit.y, 24);
      this.hud.toastUnit(unit);
    }
    this.effects.shockwave(unit.x, unit.y, TILE * (legend ? 5 : 3), legend ? 600 : 400, RARITY_VIEW[unit.rarity - 1].color);
  }

  _saveMastery() {
    this.save.set('mastery', this.state.mastery.counts);
  }

  _playClear() {
    const mid = (this.state.grid.size - 1) / 2;
    for (const m of this.state.monsters) {
      this.monsterView.remove(m.id);
      this.effects.pop(m.def.id, m.x, m.y, 22);
    }
    this.effects.shake(700, 0.014);
    this.effects.shockwave(mid, mid, this.worldSize * 1.3, 900, 0xffc857);
    this.lumpView.collapse((block) => this.effects.burst(block));
    this.time.delayedCall(CLEAR_DELAY_MS, () => this.hud.showResult(this.state));
  }

  _drawGround() {
    const g = this.add.graphics().fillStyle(COLORS.groundDot);
    const rnd = new Phaser.Math.RandomDataGenerator(['ground']);
    for (let i = 0; i < 500; i++) {
      const at = () => rnd.between(-this.worldSize, this.worldSize * 2);
      g.fillRect(at(), at(), rnd.between(4, 12), rnd.between(3, 6));
    }
  }

  /** 화면 비율과 무관하게 덩어리 전체가 보이도록 맞춘다 */
  _fitCamera() {
    const { width, height } = this.scale.gameSize;
    const cam = this.cameras.main;
    cam.setZoom(Math.min(width, height) / (this.worldSize - VIEW_TRIM));
    cam.centerOn(this.worldSize / 2, this.worldSize / 2);
  }
}

/** 브라우저 설정에 따라 접근만 해도 오류가 날 수 있다 */
function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
