import { Unit } from './Unit.js';
import { Monster } from './Monster.js';
import { Projectile } from './Projectile.js';
import { MasteryTracker } from './MasteryTracker.js';
import { CommandType } from './commands.js';
import { chooseTarget } from './targeting.js';
import { tracePath, tracePathToStart } from './pathfinding.js';
import { generateStage, shuffle } from './stageGenerator.js';
import { calcUnitStats, calcGlobalStats, relicStarChances, EMPTY_EQUIPMENT } from './statCalculator.js';
import { stageInfo } from './stageProgress.js';
import { createRng, pickWeighted } from './rng.js';
import { WEAPONS } from '../data/weapons.js';
import { MONSTERS, NESTS } from '../data/monsters.js';
import { MASTERY } from '../data/mastery.js';
import { RELICS, RELIC_CHOICES, RELIC_SHOP } from '../data/relics.js';
import { DROPS } from '../data/materials.js';
import {
  TICK_MS, START_SHARDS, START_UNITS, UNIT_CAP, BLOCK_TYPES, RALLY_CLEAR_RADIUS, COMBAT,
} from '../data/balance.js';

const WEAPON_LIST = Object.values(WEAPONS);
const SUMMON_WEIGHTS = WEAPON_LIST.map((w) => w.summonWeight);
const READY = 1e-9; // 부동소수 오차를 감안한 '공격 준비 끝' 기준
const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** 타격 이벤트에 싣는 연출 정보. attacker는 소인 또는 투사체 */
const vfxOf = ({ weapon, stats }) => ({ weaponId: weapon.id, vfxTier: stats.vfxTier, vfxElement: stats.vfxElement });

/** 몬스터의 몸집까지 더한, 공격이 닿는 거리 */
const reachTo = (reach, monster) => reach + (monster.def.bodyRadius ?? 0);

/**
 * 한 판의 전체 상태. Phaser와 무관한 순수 로직.
 * 화면 연출에 필요한 순간은 이벤트로 쌓이고, view가 drainEvents()로 가져간다.
 */
export class GameState {
  /**
   * @param {object} options
   * stageNumber: 스테이지 번호(1부터). 테마, 체력 배율, 보스가 정해진다.
   * grid를 주면 스테이지 생성을 건너뛴다 (테스트용). mastery는 이전 판까지의 숙련도 누적 점수
   */
  constructor({
    stage, stageNumber = 1, grid, seed = 1, startUnits = START_UNITS, startShards = START_SHARDS,
    equipment = EMPTY_EQUIPMENT, mastery = {},
  }) {
    this.rng = createRng(seed);
    this.stage = stageInfo(stageNumber);
    this.grid = grid ?? generateStage(stage, this.rng, this.stage.blockHpMul);
    this.shards = startShards;
    this.units = [];
    this.monsters = [];
    this.projectiles = [];
    this.mastery = new MasteryTracker(mastery);
    this.relics = []; // 얻은 유물 { id, star }. 같은 유물을 여러 번 얻으면 그만큼 들어 있다
    this.relicsBought = 0;
    this.equipment = equipment;
    this.globals = calcGlobalStats(this);
    const { gimmick } = this.stage.theme;
    this.fieldMods = gimmick?.type === 'chill' ? [{ appliesTo: gimmick.appliesTo, mods: gimmick.mods }] : [];
    this.rally = null; // { x, y }
    this.relicOffer = null; // 고르기를 기다리는 유물 [{ id, star }]. 있는 동안 시간이 멈춘다
    this.offerIsFree = false;
    this.result = null; // null(진행 중) | 'clear' | 'defeat'
    this.elapsedMs = 0;
    this.blocksDestroyed = 0;
    this.monstersKilled = 0;
    this.bossesKilled = 0;
    this.loot = {}; // 이번 판에 얻은 재료·룬 { id: 개수 }
    this.vents = []; // 경고 중인 지열 분출 { x, y, leftSec }
    this._gimmickSec = 0;
    this._coreRing = coreRing(this.grid);
    this._bossesDue = this.stage.bosses.length > 0;
    this._offersWaiting = 0;
    this._passiveBank = 0;
    this._bonusBank = 0;
    this._nextId = 1;
    this._crowd = new Map(); // 블록 index → 노리는 소인 수
    this._events = [];
    this._accumulatorMs = 0;

    for (const { weapon, count, rarity = 1 } of startUnits) {
      for (let i = 0; i < count; i++) this._spawnAtEdge(WEAPONS[weapon], rarity);
    }
  }

  get isOver() {
    return this.result !== null;
  }

  get isPaused() {
    return this.relicOffer !== null;
  }

  /** 다음 틱까지의 진행률 0~1 (view 보간용) */
  get tickAlpha() {
    return this.isOver || this.isPaused ? 1 : this._accumulatorMs / TICK_MS;
  }

  /** 소인 1명 비용 (할인 유물 반영) */
  get summonCost() {
    return this.globals.summonCost;
  }

  canSummon(count = 1) {
    return Number.isInteger(count) && count > 0 && !this.isOver && !this.isPaused
      && this.shards >= this.summonCost * count && this.units.length + count <= UNIT_CAP;
  }

  get relicCost() {
    return RELIC_SHOP.baseCost + RELIC_SHOP.stepCost * this.relicsBought;
  }

  canBuyRelic() {
    return !this.isOver && !this.isPaused && this.shards >= this.relicCost;
  }

  /** 살아 있는 보스 (화면 상단 체력 바용) */
  get bosses() {
    return this.monsters.filter((m) => m.isBoss && m.alive);
  }

  /** 명령 적용. 성공 여부 반환 */
  applyCommand(cmd) {
    if (cmd.type === CommandType.RESET_MASTERY) return this._resetMastery();
    if (this.isOver) return false;
    if (cmd.type === CommandType.CHOOSE_RELIC) return this._chooseRelic(cmd.relicId);
    if (this.isPaused) return false;
    switch (cmd.type) {
      case CommandType.SUMMON: return this._summon(cmd.count);
      case CommandType.BUY_RELIC: return this._buyRelic();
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
    if (this.isOver || this.isPaused) return;
    this._accumulatorMs += deltaMs;
    while (this._accumulatorMs >= TICK_MS && !this.isOver && !this.isPaused) {
      this._accumulatorMs -= TICK_MS;
      this.tick();
    }
  }

  tick() {
    if (this.isOver || this.isPaused) return;
    const dtSec = TICK_MS / 1000;
    this.elapsedMs += TICK_MS;
    for (const m of [...this.units, ...this.monsters, ...this.projectiles]) {
      m.prevX = m.x;
      m.prevY = m.y;
    }
    this.units.forEach((u) => this._stepUnit(u, dtSec));
    this.projectiles.forEach((p) => this._stepProjectile(p, dtSec));
    this.monsters.forEach((m) => this._stepMonster(m, dtSec));
    this._stepGimmick(dtSec);
    this.units = this.units.filter((u) => u.alive);
    this.monsters = this.monsters.filter((m) => m.alive);
    this.projectiles = this.projectiles.filter((p) => !p.landed);
    if (this.isOver) return;

    this._passiveBank += this.globals.passivePerSec * dtSec;
    if (this._passiveBank >= 1) {
      const whole = Math.floor(this._passiveBank);
      this._passiveBank -= whole;
      this.shards += whole;
    }
    if (this.units.length === 0 && this.shards < this.summonCost) {
      this.result = 'defeat';
      this._events.push({ type: 'defeated' });
    } else if (this._offersWaiting > 0) {
      this._offersWaiting--;
      this._offerRelics(true);
    }
  }

  // ── 소인 ─────────────────────────────────────────────

  _stepUnit(unit, dtSec) {
    if (!unit.alive || this.isOver) return;
    // 틱보다 잘게 줄어든 공격 간격도 반영되도록 남은 시간을 다음 공격으로 넘긴다
    unit.cooldown = Math.max(-dtSec, unit.cooldown - dtSec);
    unit.repathLeft -= dtSec;

    const foe = this._pickFoe(unit);
    if (foe) {
      this._release(unit);
      if (unit.foe !== foe) unit.repathLeft = 0;
      unit.foe = foe;
      this._fight(unit, dtSec);
      return;
    }
    if (unit.foe) {
      unit.foe = null;
      unit.clearTarget();
    }
    this._dig(unit, dtSec);
  }

  /** 검/방패는 걸어서 가장 가까운 몬스터를, 나머지는 공격이 닿는 몬스터만 고른다 */
  _pickFoe(unit) {
    let best = null;
    let bestDist = Infinity;
    const reach = unit.stats.range || COMBAT.meleeReach;
    const cellIndex = this.grid.index(unit.cell.x, unit.cell.y);
    for (const m of this.monsters) {
      if (!m.alive) continue;
      let dist = unit.distanceTo(m);
      const limit = reachTo(reach, m);
      if (dist > limit) {
        if (!unit.weapon.chasesMonsters) continue;
        const steps = m.walkField(this.grid).dist[cellIndex];
        if (steps === -1) continue;
        dist = limit + steps;
      }
      if (dist < bestDist) {
        bestDist = dist;
        best = m;
      }
    }
    return best;
  }

  _fight(unit, dtSec) {
    const { foe } = unit;
    unit.attacking = unit.distanceTo(foe) <= reachTo(unit.stats.range || COMBAT.meleeReach, foe);
    if (unit.attacking) {
      unit.path = [];
      if (unit.cooldown <= READY) this._attack(unit, foe);
      return;
    }
    if (unit.repathLeft <= 0) {
      unit.repathLeft = COMBAT.repathSec;
      const { prev } = foe.walkField(this.grid);
      const path = tracePathToStart(this.grid, prev, this.grid.index(unit.cell.x, unit.cell.y));
      unit.path = [...path.slice(0, -1), { x: foe.x, y: foe.y }];
    }
    unit.walk(unit.stats.speed * dtSec, this.grid);
  }

  _dig(unit, dtSec) {
    // 노리던 블록이 다른 소인에게 부서졌으면 새로 고른다
    if (unit.target && unit.target.hp <= 0) this._release(unit);
    if (!unit.target && !this._retarget(unit)) return;

    // 원거리 무기는 사거리 안에 들어오면 멈춰 서서 쏜다
    if (unit.stats.range && unit.distanceTo(unit.target) <= unit.stats.range) unit.path = [];
    unit.attacking = unit.walk(unit.stats.speed * dtSec, this.grid);
    if (unit.attacking && unit.cooldown <= READY) this._attack(unit, unit.target);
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

  /** @param aim 블록 또는 몬스터 */
  _attack(unit, aim) {
    unit.cooldown += unit.stats.attackIntervalSec;
    this._events.push({
      type: 'strike', unitId: unit.id, x: aim.x, y: aim.y, fromX: unit.x, fromY: unit.y,
      onMonster: aim instanceof Monster, splash: unit.stats.splash, ...vfxOf(unit),
    });
    if (unit.stats.range) {
      this.projectiles.push(new Projectile({ id: this._nextId++, shooter: unit, aim }));
      return;
    }
    if (unit.stats.splash) this._damageArea(aim, unit.stats.splash, 1, unit);
    else this._damageOne(aim, unit);
    const { chain } = unit.stats;
    if (chain && !(aim instanceof Monster)) this._chain(unit, aim, chain.chance, chain.damage);
  }

  _stepProjectile(projectile, dtSec) {
    if (this.isOver) return;
    projectile.move(dtSec);
    if (!projectile.landed) return;
    const { aim, stats } = projectile;
    this._events.push({ type: 'projectileLanded', x: projectile.x, y: projectile.y, blast: !!stats.blast, ...vfxOf(projectile) });
    this._damageOne(aim, projectile);
    if (stats.blast) this._damageArea(projectile, stats.blast.radius, stats.blast.ratio, projectile, aim);
  }

  // ── 피해 처리. attacker는 소인 또는 투사체 (weapon, stats, x, y를 가짐) ──

  _damageOne(aim, attacker) {
    if (aim.hp <= 0) return;
    if (aim instanceof Monster) this._damageMonster(aim, attacker.stats.monsterDamage, attacker);
    else this._damageBlock(aim.x, aim.y, attacker.stats.blockDamage, attacker);
  }

  /** 중심 주변 블록과 몬스터에 피해. skip은 이미 직격으로 맞은 대상 */
  _damageArea(center, radius, ratio, attacker, skip = null) {
    const { blockDamage, monsterDamage } = attacker.stats;
    const reach = radius + COMBAT.splashPad;
    // 이번 타격으로 둥지에서 막 나온 몬스터는 맞지 않도록 먼저 고른다
    const caught = this.monsters.filter((m) => m !== skip
      && Math.abs(m.x - center.x) <= reachTo(reach, m) && Math.abs(m.y - center.y) <= reachTo(reach, m));
    const cx = Math.round(center.x);
    const cy = Math.round(center.y);
    for (let y = cy - radius; y <= cy + radius; y++) {
      for (let x = cx - radius; x <= cx + radius; x++) {
        if (skip && this.grid.blockAt(x, y) === skip) continue;
        this._damageBlock(x, y, blockDamage * ratio, attacker);
      }
    }
    for (const m of caught) this._damageMonster(m, monsterDamage * ratio, attacker);
  }

  /** 확률로 상하좌우 블록 하나에 추가 피해 */
  _chain(unit, block, chance, damage) {
    if (this.rng() >= chance) return;
    const around = DIR4.map(([dx, dy]) => this.grid.blockAt(block.x + dx, block.y + dy)).filter(Boolean);
    if (around.length === 0) return;
    const pick = around[Math.floor(this.rng() * around.length)];
    this._events.push({ type: 'chained', fromX: block.x, fromY: block.y, x: pick.x, y: pick.y, ...vfxOf(unit) });
    this._damageBlock(pick.x, pick.y, damage, unit);
  }

  _damageBlock(x, y, amount, attacker) {
    if (this.isOver) return;
    const target = this.grid.blockAt(x, y);
    if (!target) return;
    const layer = BLOCK_TYPES[target.type].layer;
    const hit = this.grid.damage(x, y, layer === 'core' ? amount * this.globals.coreDamageMul : amount);
    const { block, destroyed } = hit;
    this._events.push({ type: destroyed ? 'blockDestroyed' : 'blockHit', block, fromX: attacker.x, fromY: attacker.y });
    if (!destroyed) return;

    this.blocksDestroyed++;
    this._gainShards(BLOCK_TYPES[block.type].shards);
    if (this.rng() < attacker.stats.bonusShardChance) this.shards += 1;
    this._train(attacker.weapon.id, 'blocks');
    if (layer === 'mid') this._rollDrops(DROPS.midBlock, block);
    if (block.type === 'relic') this._rollDrops(DROPS.relicBlock, block);
    const { breakChainChance, blockDamage } = attacker.stats;
    if (breakChainChance > 0) this._chain(attacker, block, breakChainChance, blockDamage);

    if (block.type === 'relic') this._offersWaiting++;
    if (NESTS[block.type]) this._hatch(block);
    this._checkBosses();
    if (block.type === 'core' && this.grid.remaining.core === 0) this._clear();
  }

  _damageMonster(monster, amount, attacker) {
    if (!monster.alive || this.isOver) return;
    const bossMul = monster.isBoss ? this.globals.bossDamageMul * (attacker.stats.bossDamageMul ?? 1) : 1;
    const dealt = Math.min(monster.hp, amount * bossMul);
    monster.hp = Math.max(0, monster.hp - dealt);
    this._events.push({ type: 'monsterHit', monster });
    if (attacker.stats.slow) monster.slow(attacker.stats.slow);
    this._train(attacker.weapon.id, 'monsterDamage', dealt);
    if (monster.alive) return;

    this.monstersKilled++;
    if (monster.isBoss) this.bossesKilled++;
    this._events.push({ type: 'monsterDied', monster });
    this._gainShards(monster.def.shards);
    this._train(attacker.weapon.id, 'kills');
    this._rollDrops(DROPS.monsters[monster.def.id] ?? [], monster);
    if (attacker instanceof Unit) attacker.heal(attacker.stats.healOnKill);
    const chance = this.globals.spawnOnKillChance;
    const free = Math.floor(chance) + (this.rng() < chance % 1 ? 1 : 0);
    for (let i = 0; i < free; i++) this._spawn(this._rollWeapon(), this._rollRarity(), monster.cell.x, monster.cell.y);
  }

  _damageUnit(unit, amount) {
    if (!unit.alive) return;
    unit.hp = Math.max(0, unit.hp - amount * unit.stats.damageTakenMul);
    this._events.push({ type: 'unitHit', unit });
    if (unit.alive) return;
    this._release(unit);
    this._events.push({ type: 'unitDied', unit });
  }

  _gainShards(base) {
    if (base <= 0) return;
    const { shardBonus } = this.globals;
    if (shardBonus === 0) {
      this.shards += base;
      return;
    }
    // 최소 1을 보장하고, 1을 넘는 소수점은 모았다가 준다
    this._bonusBank += Math.max(1, base * shardBonus);
    const bonus = Math.floor(this._bonusBank + READY);
    this._bonusBank -= bonus;
    this.shards += base + bonus;
  }

  _clear() {
    this.result = 'clear';
    this._rollDrops(DROPS.clear, null);
    if (this.stage.bosses.length === 0) this._rollDrops(DROPS.clearNoBoss, null);
    this._events.push({ type: 'cleared' });
  }

  // ── 재료와 룬 ─────────────────────────────────────────

  /** 드롭 목록을 굴려 이번 판 전리품에 더한다. at은 떨어진 위치(블록·몬스터) 또는 null */
  _rollDrops(table, at) {
    for (const { id, chance, count = 1 } of table) {
      if (chance < 1 && this.rng() >= chance) continue;
      const realId = id === 'theme.material' ? this.stage.theme.material : id === 'theme.rune' ? this.stage.theme.rune : id;
      this.loot[realId] = (this.loot[realId] ?? 0) + count;
      this._events.push({ type: 'lootGained', id: realId, count, x: at?.x ?? null, y: at?.y ?? null });
    }
  }

  // ── 몬스터와 보스 ─────────────────────────────────────

  _hatch(block) {
    const { monster, count } = NESTS[block.type];
    this._events.push({ type: 'nestOpened', block });
    this._spawnMonsters(Array(count).fill(monster), block.x, block.y);
  }

  /** 같은 자리에서 여러 마리가 나오면 조금씩 벌려 놓는다 */
  _spawnMonsters(ids, x, y) {
    const spawned = [];
    ids.forEach((monsterId, i) => {
      const angle = (i / ids.length) * Math.PI * 2;
      const offset = ids.length > 1 ? 0.3 : 0;
      const m = new Monster({
        id: this._nextId++,
        def: MONSTERS[monsterId],
        x: x + Math.cos(angle) * offset,
        y: y + Math.sin(angle) * offset,
        rng: this.rng,
        hpMul: this.stage.monsterHpMul,
        damageMul: this.stage.monsterDamageMul,
      });
      this.monsters.push(m);
      spawned.push(m);
      this._events.push({ type: 'monsterSpawned', monster: m });
    });
    return spawned;
  }

  /** 코어와 맞닿은 블록이 처음 노출되면 이 스테이지의 보스가 그 앞에 나타난다 */
  _checkBosses() {
    if (!this._bossesDue) return;
    const opened = this._coreRing.find((i) => this.grid.exposed.has(i));
    if (opened === undefined) return;
    this._bossesDue = false;
    const block = this.grid.blocks[opened];
    const [dx, dy] = DIR4.find(([ox, oy]) => this.grid.isOpen(block.x + ox, block.y + oy)) ?? [0, 0];
    const bosses = this._spawnMonsters(this.stage.bosses, block.x + dx, block.y + dy);
    this._events.push({ type: 'bossSpawned', monsters: bosses });
  }

  _stepMonster(monster, dtSec) {
    if (!monster.alive || this.isOver) return;
    monster.cooldown = Math.max(0, monster.cooldown - dtSec);
    monster.repathLeft -= dtSec;
    if (monster.repathLeft <= 0 || !monster.prey?.alive) {
      monster.repathLeft = COMBAT.repathSec;
      this._hunt(monster);
    }

    const { prey, def } = monster;
    monster.attacking = !!prey && monster.distanceTo(prey) <= reachTo(COMBAT.meleeReach, monster);
    if (monster.attacking) {
      if (monster.cooldown === 0) {
        monster.cooldown = def.attackIntervalSec;
        this._events.push({ type: 'monsterStrike', monsterId: monster.id, x: prey.x, y: prey.y, splash: def.splash ?? 0 });
        if (def.splash) {
          for (const u of this.units) if (u.alive && u.distanceTo(prey) <= def.splash) this._damageUnit(u, monster.damage);
        } else {
          this._damageUnit(prey, monster.damage);
        }
      }
    } else if (prey) {
      monster.walk(monster.speed * dtSec, this.grid);
    }
    monster.slowLeft = Math.max(0, monster.slowLeft - dtSec);
  }

  /** 걸어서 가장 가까운 소인을 고르고 경로를 잡는다 */
  _hunt(monster) {
    const { dist, prev } = monster.walkField(this.grid);
    let prey = null;
    let best = Infinity;
    for (const u of this.units) {
      const steps = u.alive ? dist[this.grid.index(u.cell.x, u.cell.y)] : -1;
      if (steps === -1) continue;
      const score = steps + monster.distanceTo(u) * 0.01; // 같은 걸음 수면 실제로 가까운 쪽
      if (score < best) {
        best = score;
        prey = u;
      }
    }
    monster.prey = prey;
    if (!prey) return;
    const path = tracePath(this.grid, prev, this.grid.index(prey.cell.x, prey.cell.y));
    monster.path = [...path.slice(0, -1), { x: prey.x, y: prey.y }];
  }

  // ── 덩어리 테마 기믹 ───────────────────────────────────

  _stepGimmick(dtSec) {
    const { gimmick } = this.stage.theme;
    if (this.isOver || !gimmick || gimmick.type === 'chill') return;
    if (gimmick.type === 'vents') this._stepVents(gimmick, dtSec);
    this._gimmickSec += dtSec;
    if (this._gimmickSec + READY < gimmick.everySec) return;
    this._gimmickSec -= gimmick.everySec;
    if (gimmick.type === 'repair') this._repair(gimmick);
    else if (gimmick.type === 'vents') this._warnVents(gimmick);
  }

  /** [자가 수복] 상처 난 노출 중층 블록 일부가 최대 체력의 일정 비율을 회복한다 */
  _repair({ healRatio, share, maxBlocks }) {
    const hurt = [...this.grid.exposed].map((i) => this.grid.blocks[i])
      .filter((b) => b && BLOCK_TYPES[b.type].layer === 'mid' && b.hp < b.maxHp);
    if (hurt.length === 0) return;
    const picked = shuffle(hurt, this.rng).slice(0, Math.min(maxBlocks, Math.ceil(hurt.length * share)));
    for (const b of picked) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * healRatio);
    this._events.push({ type: 'blocksRepaired', blocks: picked });
  }

  /** [지열 분출] 노출 블록과 맞닿은 열린 칸 몇 곳에 경고를 띄운다 */
  _warnVents({ vents: [min, max], warnSec }) {
    const spots = new Map();
    for (const i of this.grid.exposed) {
      const b = this.grid.blocks[i];
      for (const [dx, dy] of DIR4) {
        if (this.grid.isOpen(b.x + dx, b.y + dy)) spots.set(this.grid.index(b.x + dx, b.y + dy), { x: b.x + dx, y: b.y + dy });
      }
    }
    const count = min + Math.floor(this.rng() * (max - min + 1));
    for (const spot of shuffle([...spots.values()], this.rng).slice(0, count)) {
      this.vents.push({ ...spot, leftSec: warnSec });
      this._events.push({ type: 'ventWarning', x: spot.x, y: spot.y, sec: warnSec });
    }
  }

  _stepVents({ radius, damage }, dtSec) {
    for (const vent of this.vents) {
      vent.leftSec -= dtSec;
      if (vent.leftSec > READY) continue;
      this._events.push({ type: 'ventErupted', x: vent.x, y: vent.y, radius });
      for (const u of this.units) {
        if (u.alive && u.distanceTo(vent) <= radius) this._damageUnit(u, damage * this.stage.monsterDamageMul);
      }
    }
    this.vents = this.vents.filter((v) => v.leftSec > READY);
  }

  // ── 성장 ─────────────────────────────────────────────

  _train(weaponId, kind, amount = 1) {
    const before = this.mastery.level(weaponId);
    const level = this.mastery.add(weaponId, kind, amount);
    if (level === 0) return;
    this._refreshStats();
    for (let lv = before + 1; lv <= level; lv++) {
      this._events.push({ type: 'masteryUnlocked', weaponId, level: lv, text: MASTERY[weaponId].milestones[lv]?.text ?? null });
    }
  }

  _resetMastery() {
    this.mastery.reset();
    this._refreshStats();
    return true;
  }

  _buyRelic() {
    if (!this.canBuyRelic()) return false;
    this.shards -= this.relicCost;
    this.relicsBought++;
    this._offerRelics(false);
    return true;
  }

  /** 서로 다른 유물 3개를 고르고 각각 등급을 굴린다. 가진 유물도 다시 나온다 */
  _offerRelics(isFree) {
    const stars = relicStarChances(this.stage.number, this.relics.length);
    this.relicOffer = shuffle(Object.keys(RELICS), this.rng).slice(0, RELIC_CHOICES)
      .map((id) => ({ id, star: pickWeighted(stars, this.rng) + 1 }));
    this.offerIsFree = isFree;
    this._accumulatorMs = 0;
    this._events.push({ type: 'relicOffered', isFree });
  }

  _chooseRelic(relicId) {
    const pick = this.relicOffer?.find((r) => r.id === relicId);
    if (!pick) return false;
    this.relics.push(pick);
    this.relicOffer = null;
    this.globals = calcGlobalStats(this);
    this._refreshStats();
    return true;
  }

  _statsFor(weapon, rarity) {
    return calcUnitStats({
      weapon, rarity, masteryLevel: this.mastery.level(weapon.id), relics: this.relics, equipment: this.equipment,
      fieldMods: this.fieldMods,
    });
  }

  _refreshStats() {
    for (const u of this.units) if (u.alive) u.setStats(this._statsFor(u.weapon, u.rarity));
  }

  // ── 소환과 집결 ──────────────────────────────────────

  _summon(count) {
    if (!this.canSummon(count)) return false;
    this.shards -= this.summonCost * count;
    for (let i = 0; i < count; i++) this._spawnAtEdge(this._rollWeapon(), this._rollRarity());
    return true;
  }

  _rollWeapon() {
    return WEAPON_LIST[pickWeighted(SUMMON_WEIGHTS, this.rng)];
  }

  _rollRarity() {
    return pickWeighted(this.globals.rarityChances, this.rng) + 1;
  }

  /** 덩어리를 둘러싼 원 위의 임의 지점에서 등장 */
  _spawnAtEdge(weapon, rarity) {
    const mid = (this.grid.size - 1) / 2;
    const angle = this.rng() * Math.PI * 2;
    this._spawn(weapon, rarity, mid + Math.cos(angle) * mid, mid + Math.sin(angle) * mid);
  }

  _spawn(weapon, rarity, x, y) {
    if (this.units.length >= UNIT_CAP) return;
    const unit = new Unit({
      id: this._nextId++, weapon, rarity, stats: this._statsFor(weapon, rarity), x, y, rng: this.rng,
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

/**
 * 코어 블록과 맞닿은(대각선 포함) 코어가 아닌 블록들의 index. 보스 등장 조건에 쓴다.
 * 맞닿은 블록이 노출 없이 범위 피해로 사라진 경우를 위해 코어 블록도 뒤에 붙인다
 */
function coreRing(grid) {
  const ring = new Set();
  const cores = [];
  for (const b of grid.blocks) {
    if (b?.type !== 'core') continue;
    cores.push(b.index);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = grid.blockAt(b.x + dx, b.y + dy);
        if (n && n.type !== 'core') ring.add(n.index);
      }
    }
  }
  return [...ring, ...cores];
}
