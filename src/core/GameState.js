import { Unit } from './Unit.js';
import { CommandType } from './commands.js';
import { chooseTarget } from './targeting.js';
import { generateStage } from './stageGenerator.js';
import { createRng } from './rng.js';
import { WEAPONS } from '../data/weapons.js';
import {
  TICK_MS, START_SHARDS, START_UNITS, UNIT_CAP, BLOCK_TYPES, RALLY_CLEAR_RADIUS,
} from '../data/balance.js';

/**
 * 한 판의 전체 상태. Phaser와 무관한 순수 로직.
 * 화면 연출에 필요한 순간은 이벤트로 쌓이고, view가 drainEvents()로 가져간다.
 */
export class GameState {
  /** @param {{ stage?: object, grid?: object, seed?: number }} options grid를 주면 스테이지 생성을 건너뛴다 (테스트용) */
  constructor({ stage, grid, seed = 1, startUnits = START_UNITS, startShards = START_SHARDS }) {
    this.rng = createRng(seed);
    this.grid = grid ?? generateStage(stage, this.rng);
    this.shards = startShards;
    this.units = [];
    this.rally = null; // { x, y }
    this.result = null; // null(진행 중) | 'clear'
    this.elapsedMs = 0;
    this.blocksDestroyed = 0;
    this._nextUnitId = 1;
    this._crowd = new Map(); // 블록 index → 노리는 소인 수
    this._events = [];
    this._accumulatorMs = 0;

    for (const { weapon, count } of startUnits) {
      for (let i = 0; i < count; i++) this._spawn(WEAPONS[weapon]);
    }
  }

  get isOver() {
    return this.result !== null;
  }

  /** 다음 틱까지의 진행률 0~1 (view 보간용) */
  get tickAlpha() {
    return this.isOver ? 1 : this._accumulatorMs / TICK_MS;
  }

  canSummon(weaponId) {
    const weapon = WEAPONS[weaponId];
    return !!weapon && !this.isOver && this.shards >= weapon.cost && this.units.length < UNIT_CAP;
  }

  /** 명령 적용. 성공 여부 반환 */
  applyCommand(cmd) {
    if (this.isOver) return false;
    switch (cmd.type) {
      case CommandType.SUMMON: return this._summon(cmd.weaponId);
      case CommandType.RALLY: return this._setRally(cmd);
      case CommandType.CLEAR_RALLY: return this._clearRally();
      default: return false;
    }
  }

  /** 쌓인 이벤트를 꺼내고 비운다 */
  drainEvents() {
    const events = this._events;
    this._events = [];
    return events;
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

  tick() {
    const dtSec = TICK_MS / 1000;
    this.elapsedMs += TICK_MS;
    for (const unit of this.units) {
      unit.prevX = unit.x;
      unit.prevY = unit.y;
    }
    for (const unit of this.units) {
      this._stepUnit(unit, dtSec);
      if (this.isOver) return;
    }
  }

  _stepUnit(unit, dtSec) {
    unit.cooldown = Math.max(0, unit.cooldown - dtSec);
    // 노리던 블록이 다른 소인에게 부서졌으면 새로 고른다
    if (unit.target && unit.target.hp <= 0) this._release(unit);
    if (!unit.target && !this._retarget(unit)) return;

    unit.attacking = unit.move(dtSec, this.grid);
    if (unit.attacking && unit.cooldown === 0) {
      unit.cooldown = unit.weapon.attackIntervalSec;
      this._strike(unit);
    }
  }

  _retarget(unit) {
    const choice = chooseTarget(this.grid, unit.cell, this.rally, (i) => this._crowd.get(i) ?? 0);
    if (!choice) return false;
    unit.assign(choice);
    this._crowd.set(choice.block.index, (this._crowd.get(choice.block.index) ?? 0) + 1);
    return true;
  }

  _release(unit) {
    if (!unit.target) return;
    const i = unit.target.index;
    const left = (this._crowd.get(i) ?? 1) - 1;
    if (left > 0) this._crowd.set(i, left);
    else this._crowd.delete(i);
    unit.clearTarget();
  }

  /** 목표 블록 중심으로 피해. splash 범위는 노출되지 않은 블록에도 닿는다 */
  _strike(unit) {
    const { x, y } = unit.target;
    const { damage, splash, id } = unit.weapon;
    this._events.push({ type: 'strike', unitId: unit.id, weaponId: id, x, y });
    for (let by = y - splash; by <= y + splash; by++) {
      for (let bx = x - splash; bx <= x + splash; bx++) this._damageBlock(bx, by, damage, unit);
    }
  }

  _damageBlock(x, y, amount, unit) {
    const hit = this.grid.damage(x, y, amount);
    if (!hit) return;
    const { block, destroyed } = hit;
    this._events.push({ type: destroyed ? 'blockDestroyed' : 'blockHit', block, fromX: unit.x, fromY: unit.y });
    if (!destroyed) return;

    this.blocksDestroyed++;
    this.shards += BLOCK_TYPES[block.type].shards;
    if (block.type === 'core' && this.grid.remaining.core === 0) {
      this.result = 'clear';
      this._events.push({ type: 'cleared' });
    }
  }

  _summon(weaponId) {
    if (!this.canSummon(weaponId)) return false;
    this.shards -= WEAPONS[weaponId].cost;
    this._spawn(WEAPONS[weaponId]);
    return true;
  }

  /** 덩어리를 둘러싼 원 위의 임의 지점에서 등장 */
  _spawn(weapon) {
    const mid = (this.grid.size - 1) / 2;
    const angle = this.rng() * Math.PI * 2;
    const unit = new Unit({
      id: this._nextUnitId++,
      weapon,
      x: mid + Math.cos(angle) * mid,
      y: mid + Math.sin(angle) * mid,
      rng: this.rng,
    });
    this.units.push(unit);
    this._events.push({ type: 'unitSpawned', unit });
  }

  _setRally({ x, y }) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (this.rally && Math.hypot(this.rally.x - x, this.rally.y - y) <= RALLY_CLEAR_RADIUS) return this._clearRally();
    this.rally = { x, y };
    this._redirectAll();
    return true;
  }

  _clearRally() {
    if (!this.rally) return false;
    this.rally = null;
    this._redirectAll();
    return true;
  }

  /** 모두 목표를 놓고 다음 틱에 새 기준으로 다시 고르게 한다 */
  _redirectAll() {
    for (const unit of this.units) this._release(unit);
  }
}
