import Phaser from 'phaser';
import { GameState } from '../core/GameState.js';
import { OWNERS } from '../data/balance.js';
import { testMap } from '../data/maps/testMap.js';
import { CityView } from '../view/CityView.js';
import { EdgeView } from '../view/EdgeView.js';
import { TroopView } from '../view/TroopView.js';
import { HudView } from '../view/HudView.js';
import { ResultOverlay } from '../view/ResultOverlay.js';
import { DragController } from '../input/DragController.js';

const MAX_FRAME_MS = 250; // 탭 전환 등으로 프레임이 크게 밀렸을 때 상한

export class BattleScene extends Phaser.Scene {
  constructor() {
    super('BattleScene');
  }

  create() {
    this.state = new GameState(testMap);

    // 그리는 순서 = 겹침 순서: 경로 → 안내선 → 도시 → 부대 → HUD
    this.edgeView = new EdgeView(this, this.state);
    this.cityViews = [];
    this.drag = new DragController(this, this.state, this.cityViews, OWNERS.PLAYER, (cmd) =>
      this.state.applyCommand(cmd),
    );
    this.cityViews.push(...this.state.cities.map((city) => new CityView(this, city)));
    this.troopView = new TroopView(this);
    this.hud = new HudView(this, {
      onToggleFullSend: () => {
        this.drag.setFullSendMode(!this.drag.fullSendMode);
        this.hud.setFullSend(this.drag.fullSendMode);
      },
    });
    this.hud.setFullSend(false);
    this.resultOverlay = new ResultOverlay(this);

    this._syncViews();
  }

  update(_time, delta) {
    this.state.update(Math.min(delta, MAX_FRAME_MS));
    this._syncViews();

    if (this.state.isOver && !this.resultOverlay.shown) {
      this.drag.cancel();
      this.resultOverlay.show(this.state.result, () => this.scene.restart());
    }
  }

  _syncViews() {
    this.edgeView.sync();
    for (const v of this.cityViews) v.sync();
    this.troopView.sync(this.state.troops, this.state.pendingSec);
  }
}
