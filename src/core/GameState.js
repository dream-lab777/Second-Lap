import { City } from './City.js';
import { Troop } from './Troop.js';
import { resolveArrival } from './combat.js';
import { CommandType } from './commands.js';
import { checkResult } from './victory.js';
import { TICK_MS, TROOP_SPEED_PX, EDGE_KINDS } from '../data/balance.js';

/** 게임 전체 상태. Phaser와 무관한 순수 로직 */
export class GameState {
  constructor(mapDef) {
    this.cities = mapDef.cities.map((c) => new City(c));
    // 양방향 경로 목록. 게임 중 addEdge()로 늘어날 수 있음
    this.edges = [];
    for (const [a, b] of mapDef.edges ?? []) this.addEdge(a, b);
    this.troops = [];
    this.nextTroopId = 1;
    this.tickCount = 0;
    this.result = null; // null(진행 중) | 'win' | 'lose'
    this._accumulatorMs = 0;
  }

  get isOver() {
    return this.result !== null;
  }

  getCity(id) {
    return this.cities.find((c) => c.id === id);
  }

  getTroop(id) {
    return this.troops.find((t) => t.id === id);
  }

  /** 양방향 경로 추가. 이미 있거나 도시가 없으면 null */
  addEdge(aId, bId, kind = EDGE_KINDS.ROAD) {
    if (aId === bId || !this.getCity(aId) || !this.getCity(bId)) return null;
    if (this.areConnected(aId, bId)) return null;
    const edge = { a: aId, b: bId, kind };
    this.edges.push(edge);
    return edge;
  }

  areConnected(aId, bId) {
    return this.edges.some((e) => (e.a === aId && e.b === bId) || (e.a === bId && e.b === aId));
  }

  /** 명령 적용. 성공 여부 반환 */
  applyCommand(cmd) {
    if (this.isOver) return false;
    switch (cmd.type) {
      case CommandType.SEND: return this._send(cmd);
      case CommandType.RETREAT: return this._retreat(cmd);
      default: return false;
    }
  }

  _send({ owner, fromId, toId, ratio }) {
    const from = this.getCity(fromId);
    const to = this.getCity(toId);
    if (!from || !to || from === to || from.owner !== owner) return false;
    if (!this.areConnected(fromId, toId)) return false;
    if (!(ratio > 0 && ratio <= 1)) return false;

    const count = Math.floor(from.troops * ratio);
    if (count < 1) return false;

    from.troops -= count;
    this.troops.push(new Troop({ id: this.nextTroopId++, owner, count, from, to }));
    return true;
  }

  _retreat({ owner, troopId }) {
    const troop = this.getTroop(troopId);
    if (!troop || troop.owner !== owner) return false;
    return troop.retreatTo(this.getCity(troop.originId));
  }

  /** 다음 틱까지 남은 누적 시간(초). 렌더 보간에 사용 */
  get pendingSec() {
    return this.isOver ? 0 : this._accumulatorMs / 1000;
  }

  /** 실제 경과 시간(ms)을 받아 고정 틱 단위로 진행 */
  update(deltaMs) {
    if (this.isOver) return;
    this._accumulatorMs += deltaMs;
    while (this._accumulatorMs >= TICK_MS && !this.isOver) {
      this._accumulatorMs -= TICK_MS;
      this.tick();
    }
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
        // 회군 부대가 돌아왔는데 출발 도시가 점령당했으면 일반 전투로 처리됨
        resolveArrival(this.getCity(troop.toId), troop);
      } else {
        remaining.push(troop);
      }
    }
    this.troops = remaining;

    this.result = checkResult(this.cities, this.troops);
  }
}
