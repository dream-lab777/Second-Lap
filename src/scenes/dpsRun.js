// 6Z 딜 측정 한 판의 화면 진행: 거암, 시계 HUD, 승급·종료 연출, 결과 창. 원정(GameScene)과 심연(AbyssScene)이 같이 쓴다
import { dpsEntry, lobbyEntry } from '../core/sceneEntry.js';
import { BoulderView } from '../view/BoulderView.js';
import { DpsHudView } from '../view/DpsHudView.js';
import { DPS_VIEW, TILE } from '../view/theme.js';
import { dpsIdentity, loadBoard, renameDps, storeResult } from './dpsRecords.js';

export class DpsRun {
  /** @param scene save·sfx·effects를 갖춘 전투 장면. center: 거암 가운데 칸, meta: 순위표에 보일 { who, level } */
  constructor(scene, { mode, meter, center, meta }) {
    Object.assign(this, { scene, mode, meter, center, meta });
    this.lastEffect = {}; // 연출 종류마다 마지막으로 그린 때
    this.boulder = new BoulderView(scene, center);
    this.hud = new DpsHudView({
      onRetry: () => scene.scene.restart(dpsEntry()),
      onShop: () => scene.scene.start('LobbyScene', lobbyEntry({ dps: mode, shop: true })),
      onBoard: () => scene.scene.start('LobbyScene', lobbyEntry({ dps: mode })),
      onLobby: () => this.toLobby(),
      onName: (name) => this._register(name),
    });
  }

  toLobby() {
    this.scene.scene.start('LobbyScene', lobbyEntry({ tab: this.mode === 'abyss' ? 'abyss' : 'sortie' }));
  }

  update(time) {
    this.boulder.update(time);
    this.hud.update(this.meter);
  }

  /** 측정 이벤트를 연출로. 여기서 처리했으면 true */
  event(e) {
    const { scene, center } = this;
    const gap = this.mode === 'expedition' && DPS_VIEW.effectGapMs[e.type];
    if (gap) {
      const { now } = scene.time;
      if (now - (this.lastEffect[e.type] ?? -Infinity) < gap) {
        if (e.type === 'strike') scene.unitView.strike(e.unitId); // 휘두르는 동작은 모두 보인다
        return true;
      }
      this.lastEffect[e.type] = now;
    }
    switch (e.type) {
      case 'boulderHit':
        this.boulder.hit(e.fromX, e.fromY);
        return true;
      case 'monsterHit':
        this.boulder.hit(e.fromX, e.fromY);
        return false; // 피해 숫자와 타격음은 장면이 그린다
      case 'challengeGrade': {
        this.boulder.setStage(e.index);
        const { ms, power } = DPS_VIEW.gradeShake;
        scene.effects.shake(ms, power);
        scene.effects.shockwave(center.x, center.y, TILE * 5, 420, cssNumber(DPS_VIEW.grades[e.grade]));
        scene.effects.pop('rock', center.x, center.y, 14 + e.index * 5);
        scene.sfx.play(e.index >= 4 ? 'legendSummon' : 'rareSummon');
        this.hud.gradeUp(e.grade);
        return true;
      }
      case 'challengeEnd': {
        const { ms, power } = DPS_VIEW.endShake;
        scene.effects.shake(ms, power);
        scene.effects.shockwave(center.x, center.y, TILE * 9, 800, DPS_VIEW.glow);
        scene.effects.pop('rock', center.x, center.y, 40);
        scene.sfx.play('clear');
        this.hud.timeUp();
        this.done = storeResult(scene.save, this.meter.result(), this.meta);
        scene.time.delayedCall(DPS_VIEW.resultDelayMs, () => this._showResult());
        return true;
      }
      default:
        return false;
    }
  }

  async _showResult() {
    this.hud.showResult({ result: this.meter.result(), done: this.done, saved: dpsIdentity(this.scene.save) });
    await this._rank();
  }

  async _rank() {
    const board = await loadBoard(this.scene.save, this.mode);
    if (!this.closed) this.hud.showRank(board); // 순위표가 늦게 와도 떠난 화면은 건드리지 않는다
  }

  _register(name) {
    const r = renameDps(this.scene.save, name);
    if (r.ok) this._rank();
    return r;
  }

  /** 결과 창·포기·장면 종료 어디로 끝나든 한 번만 치운다 (body 표시, 시계 HUD, 결과 창) */
  destroy() {
    if (this.closed) return;
    this.closed = true;
    this.hud.destroy();
  }
}

const cssNumber = (css) => Number.parseInt(css.slice(1), 16);
