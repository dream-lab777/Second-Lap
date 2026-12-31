// 6Z 딜 측정 한 판의 화면 진행: 거암, 시계 HUD, 승급·종료 연출, 결과 창. 원정(GameScene)과 심연(AbyssScene)이 같이 쓴다
import { dpsEntry, lobbyEntry } from '../core/sceneEntry.js';
import { boulderCells } from '../core/dpsChallenge.js';
import { BoulderView } from '../view/BoulderView.js';
import { DpsHudView } from '../view/DpsHudView.js';
import { DPS_VIEW, TILE } from '../view/theme.js';
import { vibrate } from '../view/feel.js';
import { dpsIdentity, loadBoard, renameDps, storeResult } from './dpsRecords.js';

export class DpsRun {
  /** @param scene save·sfx·effects를 갖춘 전투 장면. center: 거암 가운데 칸, meta: 순위표에 보일 { who, level } 또는 끝날 때 그것을 돌려주는 함수 */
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

  /** 원정: 처음에 보여 줄 칸 범위 (거암 둘레의 빈 땅까지) */
  viewBounds() {
    const r = (DPS_VIEW.viewCells.expedition - 1) / 2;
    const { x, y } = this.center;
    return { minX: x - r, minY: y - r, maxX: x + r, maxY: y + r };
  }

  /** 맞은 칸에서 파편·불꽃이 튀고 거암이 움찔한다. 지금까지 최고 한 방에 가까운 큰 타격이면 번쩍인다 */
  _struck(e) {
    this.scene.effects.chip({ type: 'boulder', x: e.x, y: e.y }, e.fromX, e.fromY);
    this.boulder.hit(e.fromX, e.fromY, e.amount >= this.meter.maxHit * DPS_VIEW.boulder.bigHit.ratio);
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
        this._struck(e);
        return true;
      case 'boulderStack': // 심연: 넓은 공격이 옆 칸에 겹쳐 맞았다
        scene.effects.chip({ type: 'boulder', x: e.x, y: e.y }, e.fromX, e.fromY);
        scene.damageNumbers.add({ key: `b${e.x},${e.y}`, x: e.x, y: e.y, amount: e.amount, strong: false, heavy: false, element: e.element });
        return true;
      case 'monsterHit':
        this._struck(e);
        return false; // 피해 숫자와 타격음은 장면이 그린다
      case 'challengeGrade': {
        this.boulder.setStage(e.index);
        const { ms, power } = DPS_VIEW.gradeShake;
        scene.effects.shake(ms, power);
        scene.effects.shockwave(center.x, center.y, TILE * 9, 460, cssNumber(DPS_VIEW.grades[e.grade]));
        scene.effects.boulderBurst(center.x, center.y);
        scene.sfx.play(e.index >= 4 ? 'legendSummon' : 'rareSummon');
        vibrate('grade');
        this.hud.gradeUp(e.grade);
        return true;
      }
      case 'challengeEnd': {
        this.hud.timeUp();
        this.done = storeResult(scene.save, this.meter.result(), typeof this.meta === 'function' ? this.meta() : this.meta);
        this._finale(() => scene.time.delayedCall(DPS_VIEW.resultDelayMs, () => this._showResult()));
        return true;
      }
      default:
        return false;
    }
  }

  /** 측정 끝: 표면 곳곳이 점점 빠르게 연달아 터지다가 거암이 통째로 부서진다 */
  _finale(done) {
    const { scene, center, boulder } = this;
    const { gapsMs } = DPS_VIEW.finale;
    const cells = boulderCells(center);
    let at = 0;
    gapsMs.forEach((gap, i) => {
      at += gap;
      scene.time.delayedCall(at, () => {
        const c = cells[(i * 7 + 3) % cells.length]; // 자리가 이쪽저쪽으로 튀게
        boulder.overheat((i + 1) / gapsMs.length);
        scene.effects.boulderPop(c.x, c.y);
        scene.sfx.play('blockBreak');
      });
    });
    scene.time.delayedCall(at + 140, () => {
      boulder.shatter();
      scene.effects.boulderEnd(center.x, center.y);
      scene.sfx.play('coreBreak');
      scene.sfx.play('clear');
      done();
    });
  }

  async _showResult() {
    this.hud.showResult({ result: this.meter.result(), share: this.scene.state.tally.result(), done: this.done, saved: dpsIdentity(this.scene.save) });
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
