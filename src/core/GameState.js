import { City } from './City.js';
import { Troop } from './Troop.js';
import { resolveArrival } from './combat.js';
import { CommandType } from './commands.js';
import { TICK_MS, SEND_RATIO, TROOP_SPEED_PX } from '../data/balance.js';

/** 게임 전체 상태. Phaser와 무관한 순수 로직 */
export class GameState {
  constructor(mapDef) {
    this.cities = mapDef.cities.map((c) => new City(c));
    this.troops = [];
    this.nextTroopId = 1;
    this.tickCount = 0;
    this._accumulatorMs = 0;
  }

  getCity(id) {
    return this.cities.find((c) => c.id === id);
  }

  /** 명령 적용. 성공 여부 반환 */
  applyCommand(cmd) {
    if (cmd.type === CommandType.SEND) return this._send(cmd);
    return false;
  }

  _send({ owner, fromId, toId }) {
    const from = this.getCity(fromId);
    const to = this.getCity(toId);
    if (!from || !to || from === to || from.owner !== owner) return false;

    const count = Math.floor(from.troops * SEND_RATIO);
    if (count < 1) return false;

    from.troops -= count;
    this.troops.push(new Troop({ id: this.nextTroopId++, owner, count, from, to }));
    return true;
  }

  /** 실제 경과 시간(ms)을 받아 고정 틱 단위로 진행 */
  update(deltaMs) {
    this._accumulatorMs += deltaMs;
    while (this._accumulatorMs >= TICK_MS) {
      this._accumulatorMs -= TICK_MS;
      this.tick();
    }
  }

  /** 다음 틱까지 남은 누적 시간(초). 렌더 보간에 사용 */
  get pendingSec() {
    return this._accumulatorMs / 1000;
  }

  /** 고정 틱 1회 */
  tick() {
    const dtSec = TICK_MS / 1000;
    this.tickCount++;

    for (const city of this.cities) city.produce(dtSec);

    const remaining = [];
    for (const troop of this.troops) {
      troop.move(dtSec, TROOP_SPEED_PX);
      if (troop.arrived) {
        resolveArrival(this.getCity(troop.toId), troop);
      } else {
        remaining.push(troop);
      }
    }
    this.troops = remaining;
  }
}
