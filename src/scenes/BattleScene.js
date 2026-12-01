import Phaser from 'phaser';
import { GameState } from '../core/GameState.js';
import { OWNERS } from '../data/balance.js';
import { testMap } from '../data/maps/testMap.js';
import { CityView } from '../view/CityView.js';
import { TroopView } from '../view/TroopView.js';
import { DragController } from '../input/DragController.js';

const MAX_FRAME_MS = 250; // 탭 전환 등으로 프레임이 크게 밀렸을 때 상한

export class BattleScene extends Phaser.Scene {
  constructor() {
    super('BattleScene');
  }

  create() {
    this.state = new GameState(testMap);
    this.cityViews = this.state.cities.map((city) => new CityView(this, city));
    this.troopView = new TroopView(this);
    this.drag = new DragController(this, this.state, this.cityViews, OWNERS.PLAYER, (cmd) =>
      this.state.applyCommand(cmd),
    );

    this.add.text(16, 16, '내 도시(파랑)에서 다른 도시로 드래그해 병력 50%를 출병', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '16px',
      color: '#c9d1e0',
    });

    this._syncViews();
  }

  update(_time, delta) {
    this.state.update(Math.min(delta, MAX_FRAME_MS));
    this._syncViews();
  }

  _syncViews() {
    for (const v of this.cityViews) v.sync();
    this.troopView.sync(this.state.troops, this.state.pendingSec);
  }
}
