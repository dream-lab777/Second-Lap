import Phaser from 'phaser';
import { GameState } from '../core/GameState.js';
import { summon, rallyAt, clearRally } from '../core/commands.js';
import { STAGES, DEFAULT_STAGE } from '../data/stages.js';
import { TILE, COLORS, toCell } from '../view/theme.js';
import { createTextures } from '../view/textures.js';
import { LumpView } from '../view/LumpView.js';
import { UnitView } from '../view/UnitView.js';
import { EffectsView } from '../view/EffectsView.js';
import { RallyView } from '../view/RallyView.js';
import { HudView } from '../view/HudView.js';

const MAX_FRAME_MS = 250; // 탭 전환 등으로 프레임이 크게 밀렸을 때 상한
const RESULT_DELAY_MS = 1900;
const VIEW_TRIM = TILE * 4; // 바깥 빈 땅을 잘라 덩어리를 크게 보여 준다

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  create() {
    createTextures(this);
    this.state = new GameState({ stage: STAGES[DEFAULT_STAGE], seed: Math.floor(Math.random() * 2 ** 32) });
    this.worldSize = this.state.grid.size * TILE;
    this._drawGround();

    this.lumpView = new LumpView(this, this.state.grid);
    this.unitView = new UnitView(this);
    this.effects = new EffectsView(this);
    this.rallyView = new RallyView(this);
    this.hud = new HudView({
      onSummon: (id) => this.state.applyCommand(summon(id)),
      onRestart: () => this.scene.restart(),
    });

    this.input.on('pointerdown', (pointer) => {
      const accepted = pointer.rightButtonDown()
        ? this.state.applyCommand(clearRally())
        : this.state.applyCommand(rallyAt(toCell(pointer.worldX), toCell(pointer.worldY)));
      if (accepted) this.hud.hideHint();
    });

    this._fitCamera();
    this.scale.on('resize', this._fitCamera, this);
    this.events.once('shutdown', () => this.scale.off('resize', this._fitCamera, this));
  }

  update(time, delta) {
    this.state.update(Math.min(delta, MAX_FRAME_MS));
    this._playEvents(this.state.drainEvents());
    this.lumpView.update(time, delta);
    this.unitView.update(this.state.units, this.state.tickAlpha, time, delta, this.state.isOver);
    this.rallyView.update(this.state.isOver ? null : this.state.rally, time);
    this.hud.update(this.state);
  }

  /** core에서 일어난 일을 연출로 바꾼다 */
  _playEvents(events) {
    let exposureChanged = false;
    for (const e of events) {
      switch (e.type) {
        case 'unitSpawned':
          this.unitView.add(e.unit);
          break;
        case 'strike':
          this.unitView.strike(e.unitId);
          if (e.weaponId === 'hammer') this.effects.shockwave(e.x, e.y);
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
      }
    }
    if (exposureChanged) this.lumpView.refreshTints();
  }

  _playClear() {
    const mid = (this.state.grid.size - 1) / 2;
    this.effects.shake(700, 0.014);
    this.effects.shockwave(mid, mid, this.worldSize * 1.3, 900, 0xffc857);
    this.lumpView.collapse((block) => this.effects.burst(block));
    this.time.delayedCall(RESULT_DELAY_MS, () => this.hud.showResult(this.state));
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
