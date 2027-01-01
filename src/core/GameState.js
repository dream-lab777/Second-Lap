import { MYTHIC_DROPS, MYTHIC_WEAPONS } from '../data/mythic.js';
import { mythicGear, rollMythic } from './mythicForge.js';
import { Unit } from './Unit.js';
import { Monster } from './Monster.js';
import { Projectile } from './Projectile.js';
import { Turret } from './Turret.js';
import { MasteryTracker } from './MasteryTracker.js';
import { CommandType } from './commands.js';
import { chooseTarget } from './targeting.js';
import { tracePath, tracePathToStart } from './pathfinding.js';
import { generateStage, generateRaid, shuffle } from './stageGenerator.js';
import { calcUnitStats, calcGlobalStats, relicStarChances, summonCostAt, EMPTY_EQUIPMENT } from './statCalculator.js';
import { stageInfo, raidInfo } from './stageProgress.js';
import { createRng, pickWeighted } from './rng.js';
import { stackCells } from './dpsChallenge.js';
import { DamageTally, HERO_KEY } from './damageShare.js';
import { DPS_STACK } from '../data/dpsChallenge.js';
import { HARM_KINDS } from '../data/armors.js';
import { stageBand, clampBand, rollGearDrops, rollRuneTier } from './gearDrops.js';
import { rollExpeditionGem } from './crossDrops.js';
import {
  subBossIds, subBossDef, stepTraits, canShoot, shoot, stepEnemyShot, stepUnitAilments, chillUnit, absorbBarrier, deathBurst,
  afflict, holdsGround, stepEmbers, wakeMimic,
} from './monsterTraits.js';
import { rollRelics, summonWeights } from './focus.js';
import { endRally, orderRally, stepRally } from './rally.js';
import { stepBossSkill, cancelCast, absorbShell, evadeCast } from './bossSkills.js';
import {
  strongTargetMul, rockMineMul, pierceShield, countHit, burnOf, chillOf, iceShieldOf, FIRE_BURST, ICE_SHIELD, LIGHTNING_ARC,
} from './elementEffects.js';
import { DEFAULT_ELEMENT } from '../data/elements.js';
import { WEAPONS } from '../data/weapons.js';
import { ELITE_GUARD, MONSTERS, NEST_LATE, NEST_POOLS } from '../data/monsters.js';
import { MASTERY } from '../data/mastery.js';
import { RELICS, RELIC_SHOP } from '../data/relics.js';
import { DROPS } from '../data/materials.js';
import { TURRETS } from '../data/turrets.js';
import { bossCaptureChance } from './abyss/abyssPets.js';
import { RUNES } from '../data/runes.js';
import { RUNE_GROWTH } from '../data/growth.js';
import { BOSS_BAND_BONUS, RAID_BANDS, BOSS_BYPRODUCTS } from '../data/gearDrops.js';
import { CORE_HINT, EXPEDITION_BOSS, RAID_PHASES, STAGES, DEFAULT_STAGE } from '../data/stages.js';
import {
  TICK_MS, START_SHARDS, START_UNITS, UNIT_CAP, BLOCK_TYPES, RALLY, COMBAT, RARITIES, MERGE,
} from '../data/balance.js';

const WEAPON_LIST = Object.values(WEAPONS);
const READY = 1e-9; // 부동소수 오차를 감안한 '공격 준비 끝' 기준
const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIR8 = [...DIR4, [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** 타격 이벤트에 싣는 연출 정보. attacker는 소인 또는 투사체 */
const vfxOf = ({ weapon, stats }) => ({ weaponId: weapon.id, vfxTier: stats.vfxTier, vfxElement: stats.vfxElement });

/** 심연 아티팩트 판 규칙 보정의 기본값 (아티팩트가 없을 때) */
const NO_ARTIFACT_FIELD = Object.freeze({
  coreHintRadiusAdd: 0, buriedHintRadius: 0, monsterSpeedMul: 1, runeChanceMul: 1, chillRelief: 0, ventDamageMul: 1,
});

/** 룬 드롭인지 (data/runes.js의 룬, 테마 룬) */
const isRuneDrop = (id) => id === 'theme.rune' || !!RUNES[id];

/** 몬스터의 몸집까지 더한, 공격이 닿는 거리 */
const reachTo = (reach, monster) => reach + (monster.def.bodyRadius ?? 0);
// 6B: 물리 채굴 보너스를 받는 '일반·단단한 암반' 블록 (원정 외피·중층)
const ROCK_BLOCKS = new Set(['shell', 'rock']);

/**
 * 한 판의 전체 상태. Phaser와 무관한 순수 로직.
 * 화면 연출에 필요한 순간은 이벤트로 쌓이고, view가 drainEvents()로 가져간다.
 */
export class GameState {
  /**
   * @param {object} options
   * stageNumber: 스테이지 번호(1부터). 테마, 체력 배율, 보스가 정해진다.
   * grid를 주면 스테이지 생성을 건너뛴다 (테스트용). mastery는 이전 판까지의 숙련도 누적 점수
   * stage를 생략하면 스테이지 번호에 맞는 맵(크기·실루엣·포탑 수)을 쓴다 (stageProgress.mapLayout)
   * raid: 보스 토벌전 id (data/stages.js의 RAIDS). 주면 스테이지 대신 토벌전 경기장으로 시작한다
   * artifacts: 5C 심연 아티팩트 (core/abyss/abyssPets.js artifactBonus(captured)의 결과). 없으면 없음
   * abyssHero: 5C 원정에 부를 심연 영웅 요약 (core/abyssHero.js buildAbyssHero). summonCharges: 보유 소환권 수
   * raids: 6I 토벌전 클리어 기록 (세이브 'raids'). 깬 보스가 준보스로 일반 스테이지에 숨는다
   * bossCapture: 7F 보스 포획 { stat 심연 영웅의 포획 스탯, pity { 보스 id: 못 잡은 처치 수 } }. 주지 않으면 굴리지 않는다
   * openingRelics: 6Z-2 시작하기 전에 고르는 무료 유물 { picks, skip, seed 후보를 고정하는 시드 }. 다 고를 때까지 시간이 흐르지 않는다. bonusMods: 칭호처럼 모든 소인에 더하는 mods
   * challenge: 6Z 딜 측정기 (core/dpsChallenge.js DpsMeter). 거암에 준 피해를 넘기고, 시간이 다 되면 판이 끝난다
   */
  constructor({
    stage, stageNumber = 1, grid, seed = 1, startUnits = START_UNITS, startShards,
    equipment = EMPTY_EQUIPMENT, mastery = {}, raid = null, artifacts = null, abyssHero = null, summonCharges = 0, raids = null, challenge = null,
    openingRelics = null, bonusMods = null, bossCapture = null,
  }) {
    this.rng = createRng(seed);
    this.challenge = challenge;
    this.tally = new DamageTally(Object.keys(WEAPONS)); // 7E-1 결과 창 딜 기여도
    this.stage = (raid && raidInfo(raid)) || stageInfo(stageNumber);
    const { raid: raidDef } = this.stage;
    if (grid) this.grid = grid;
    else if (raidDef) this.grid = generateRaid(raidDef, this.rng, this.stage.blockHpMul);
    else this.grid = generateStage(stage ? { ...this.stage.map, ...stage } : this.stage.map, this.rng, this.stage.blockHpMul);
    this.shards = startShards ?? raidDef?.startShards ?? START_SHARDS;
    this.units = [];
    this.monsters = [];
    this.projectiles = [];
    this.enemyShots = []; // 6I 몬스터가 쏜 탄 (core/monsterTraits.js)
    this.embers = []; // 7G 불꽃 전갈이 흘린 불씨 { x, y, left, sec, radius, damage, tickSec }
    this.mastery = new MasteryTracker(mastery);
    this.relics = []; // 얻은 유물 { id, star }. 같은 유물을 여러 번 얻으면 그만큼 들어 있다
    this.relicsBought = 0;
    this.equipment = equipment;
    // 5C 심연 아티팩트: sources는 유물·장비처럼 스탯에 합치고, field는 판 규칙(탐지·기믹·드롭)에 쓴다
    this.artifacts = [...(artifacts?.sources ?? []), ...(bonusMods ? [{ mods: bonusMods }] : [])];
    this.artifactList = artifacts?.list ?? [];
    this.artifactField = { ...NO_ARTIFACT_FIELD, ...(artifacts?.field ?? {}) };
    this.globals = calcGlobalStats(this);
    const { gimmick } = this.stage.theme;
    this.fieldMods = gimmick?.type === 'chill' ? [{ appliesTo: gimmick.appliesTo, mods: relieve(gimmick.mods, this.artifactField.chillRelief) }] : [];
    // 5C 원정 [심연 영웅 소환]: 스테이지당 1회
    this.abyssHeroDef = abyssHero;
    this.bossCapture = bossCapture && { stat: bossCapture.stat ?? 0, pity: { ...bossCapture.pity } };
    this.summonCharges = Number.isInteger(summonCharges) && summonCharges > 0 ? summonCharges : 0;
    this.abyssHeroUsed = false;
    this.abyssHero = null; // 소환된 영웅 소인
    this._weights = summonWeights(this.relics); // 7D 병종별 소환 가중치. 유물을 얻을 때마다 다시 센다
    this.lastPing = null; // 6W 마지막 집결 핑 { x, y, leftSec }. 소인을 끌지 않고 심연 영웅이 내려올 자리로만 쓴다
    this.relicOffer = null; // 고르기를 기다리는 유물 [{ id, star }]. 있는 동안 시간이 멈춘다
    this.offerIsFree = false;
    this.result = null; // null(진행 중) | 'clear' | 'defeat'
    this.elapsedMs = 0;
    this._hitElement = null; // 6B: 잠깐 정해 둔 타격 속성 (심연 영웅 스킬)
    this._dotting = false; // 6B: 화상 피해 중에는 상태 이상을 다시 걸지 않는다
    this.blocksDestroyed = 0;
    this.monstersKilled = 0;
    this.unitsLost = 0; // 쓰러진 소인 수. 3합체로 줄어든 인원과 심연 영웅은 세지 않는다
    this.bossesKilled = 0;
    this.loot = {}; // 이번 판에 얻은 재료 { id: 개수 }
    // 6H 드롭 전용 장비·룬: 판이 끝나면 forgeLogic.addForgeLoot로 가방에 들어간다
    this.gearLoot = []; // [{ recipe, rarity, sockets }]
    this.runeLoot = []; // [{ id, tier }]
    this.gemLoot = []; // 6I 원정에서 나온 심연 젬 [{ id, tier }]. 판이 끝나면 심연 젬 가방에 들어간다
    this.dropBand = raidDef ? RAID_BANDS[this.stage.raid.id] ?? 0 : stageBand(this.stage.number); // 희귀도·룬 등급 구간
    // 6H 룬 사용 경험치: 병종마다 쌓아 두고 판이 끝나면 그 병종 무기의 룬에 준다 (forgeLogic.applyRuneUse)
    this.runeUse = {};
    this.vents = []; // 경고 중인 지열 분출 { x, y, leftSec }
    this._gimmickSec = 0;
    this._coreRing = coreRing(this.grid);
    this._bossesDue = this.stage.bosses.length > 0 && !raidDef;
    // 포탑 체력은 블록 체력 배율로 만들어졌다. 21스테이지부터는 포탑 배율로 바꿔 끼운다 (MVP 5C)
    const turretHpFix = (this.stage.turretHpMul ?? this.stage.blockHpMul) / this.stage.blockHpMul;
    this.turrets = this.grid.blocks.filter((b) => b && BLOCK_TYPES[b.type].turret).map((block) => {
      if (turretHpFix !== 1) {
        block.maxHp *= turretHpFix;
        block.hp = block.maxHp;
      }
      return new Turret({
        id: 0, block, def: TURRETS[BLOCK_TYPES[block.type].turret], damageMul: this.stage.turretDamageMul ?? this.stage.monsterDamageMul,
      });
    });
    // 6O 흩어진 코어. block.hp가 0이면 부서진 것, revealed는 노출돼 정체가 드러났는지
    this.lastCore = null; // 마지막으로 부순 코어 자리
    this.cores = this.grid.blocks.filter((b) => b?.type === 'core').map((block) => ({ block, x: block.x, y: block.y, revealed: false }));
    this._hintSec = 0;
    this._hintFrom = null; // 마지막 신호 뒤로 코어 근처에서 부서진 블록 위치
    this._auras = [];
    this._strongHit = false; // 연타·반격처럼 강한 한 방 (피해 숫자 강조용)
    this._shattering = false;
    this._offersWaiting = 0;
    this._passiveBank = 0;
    this._bonusBank = 0;
    this._nextId = 1;
    this._crowd = new Map(); // 블록 index → 노리는 소인 수
    this._events = [];
    this._accumulatorMs = 0;
    this.crystals = []; // 토벌전 동력 수정 블록 (MVP 4.5C). 하나라도 있으면 보스 피해 감소
    // 5C 초음파 탐지: 아직 묻혀 있는 유물·포탑 블록 (부서진 블록 근처면 한 번 미리 알린다)
    this._buried = this.artifactField.buriedHintRadius > 0
      ? this.grid.blocks.filter((b) => b && (b.type === 'relic' || BLOCK_TYPES[b.type].turret)) : [];
    this.raidPhase = 0; // 지나간 토벌전 페이즈 수 (RAID_PHASES.thresholds)
    for (const t of this.turrets) t.id = this._nextId++;

    for (const { weapon, count, rarity = 1 } of startUnits) {
      for (let i = 0; i < count; i++) this._spawnAtEdge(WEAPONS[weapon], rarity);
    }
    if (raidDef) {
      // 토벌전: 보스가 경기장 가운데에 바로 나타난다. 페이즈를 겪을 만큼 버티게 체력을 토벌전 배율로 키운다 (6J)
      const { x, y } = this.grid.arenaCenter;
      this._events.push({ type: 'bossSpawned', monsters: this._spawnMonsters(this.stage.bosses.map((id) => ({ ...MONSTERS[id], hp: MONSTERS[id].hp * raidDef.bossHpMul })), x, y) });
    }
    this._hideSubBosses(raids);
    this._refreshTurrets();
    this._checkCoreRevealed();
    this.opening = openingRelics && { total: openingRelics.picks, now: 1 }; // 시작 유물을 몇 개째 고르는지. 다 고르면 null
    this._relicSkip = openingRelics?.skip ?? [];
    this._openingRng = openingRelics?.seed === undefined ? this.rng : createRng(openingRelics.seed); // 딜 측정: 후보가 주마다 고정
    if (this.opening) this._offerRelics(true);
  }

  get isRaid() {
    return !!this.stage.raid;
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

  /** 살아 있는 소인 수 (심연 영웅 제외). 소환 비용의 기준 */
  get aliveUnits() {
    return this.units.reduce((n, u) => n + (u.alive && !u.isAbyssHero ? 1 : 0), 0);
  }

  /** 지금 소인 1명 비용 (인원 비례, 할인 유물 반영) */
  get summonCost() {
    return this.summonPrice(1);
  }

  /** count명을 한 명씩 차례로 뽑을 때의 합계. 묶음 소환이 낱개보다 싸지지 않는다 */
  summonPrice(count) {
    const alive = this.aliveUnits;
    let sum = 0;
    for (let i = 0; i < count; i++) sum += summonCostAt(alive + i, this.globals.summonDiscount);
    return sum;
  }

  /** 소인이 많아 기본 비용보다 비싸졌는지 (HUD가 값을 금빛으로 알린다) */
  isSummonCrowded(count = 1) {
    return this.summonPrice(count) > count * summonCostAt(0, this.globals.summonDiscount);
  }

  /** 지금 병종별 소환 가중치 { weaponId: 무게 } */
  getSummonWeights() {
    return { ...this._weights };
  }

  canSummon(count = 1) {
    return Number.isInteger(count) && count > 0 && !this.isOver && !this.isPaused
      && this.units.length + count <= UNIT_CAP && this.shards >= this.summonPrice(count);
  }

  get relicCost() {
    const { baseCost, stepCost, steepFrom, steepCost } = RELIC_SHOP;
    const n = this.relicsBought;
    return baseCost + stepCost * Math.min(n, steepFrom) + steepCost * Math.max(0, n - steepFrom);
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
      case CommandType.RALLY: return this.issueOneShotRally(cmd.x, cmd.y);
      case CommandType.RALLY_CALL: return this._rallyCall(cmd);
      case CommandType.MERGE: return this._merge(cmd.weaponId ?? null);
      case CommandType.SUMMON_ABYSS_HERO: return this._summonAbyssHero();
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
    for (const m of [...this.units, ...this.monsters, ...this.projectiles, ...this.enemyShots]) {
      m.prevX = m.x;
      m.prevY = m.y;
    }
    this._auras = this.units.filter((u) => u.alive && u.stats.aura);
    this.units.forEach((u) => this._stepUnit(u, dtSec));
    this.projectiles.forEach((p) => this._stepProjectile(p, dtSec));
    this.monsters.forEach((m) => this._stepMonster(m, dtSec));
    this.enemyShots.forEach((s) => stepEnemyShot(this, s, dtSec));
    stepEmbers(this, dtSec);
    this.turrets.forEach((t) => this._stepTurret(t, dtSec));
    if (this.lastPing && (this.lastPing.leftSec -= dtSec) <= 0) this.lastPing = null;
    this._stepGimmick(dtSec);
    this._stepCoreHint(dtSec);
    this.units = this.units.filter((u) => u.alive);
    this.monsters = this.monsters.filter((m) => m.alive);
    this.projectiles = this.projectiles.filter((p) => !p.landed);
    this.enemyShots = this.enemyShots.filter((s) => !s.landed);
    this.turrets = this.turrets.filter((t) => t.alive);
    if (this.challenge?.step(TICK_MS)) this._measured();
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
    stepUnitAilments(this, unit, dtSec);
    if (!unit.alive) return;
    // 보스 예고를 피해 있는 동안은 예고가 끝날 때까지 핑을 붙든다
    if (unit.rallyTarget && (unit.rallyTimer -= dtSec) <= READY && !unit.evading) endRally(unit);
    if (unit.stunLeft > 0) {
      unit.stunLeft = Math.max(0, unit.stunLeft - dtSec);
      unit.attacking = false;
      return;
    }
    if (unit.abyssSkills) this._stepAbyssHeroSkills(unit, dtSec);
    // 틱보다 잘게 줄어든 공격 간격도 반영되도록 남은 시간을 다음 공격으로 넘긴다
    unit.cooldown = Math.max(-dtSec, unit.cooldown - dtSec);
    unit.repathLeft -= dtSec;
    unit.counterLeft = Math.max(0, unit.counterLeft - dtSec);

    // 6G 보스 예고 범위 안이고 받은 집결 핑이 바깥에 있으면 하던 일을 놓고 핑 쪽으로 대피한다
    if (evadeCast(this, unit, dtSec)) return;
    // 6W 집결 핑을 받았으면 도착할 때까지 먼저 간다
    if (unit.rallyTarget && stepRally(this, unit, dtSec)) return;

    // 토벌전 동력 수정: 공격이 닿는 곳에 수정이 있으면 보스보다 먼저 친다
    if (this.crystals.length && this._focusCrystal(unit)) return;

    // 팔 블록이 하나도 없으면(토벌전 후반) 쫓지 않는 병종도 몬스터에게 걸어간다. 안 그러면 그 자리에 멈춰 서 있다
    const foe = this._pickFoe(unit, unit.weapon.chasesMonsters || this.grid.exposed.size === 0);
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

  /** 동력 수정 우선 공격. 공격이 닿는 수정이 있으면 그 자리에서 치고 true (집결 핑으로 부른 소인은 여기서 이어진다) */
  _focusCrystal(unit) {
    const reach = (unit.stats.range || COMBAT.meleeReach) + COMBAT.structureReach;
    const near = this.crystals.find((c) => c.hp > 0 && unit.distanceTo(c) <= reach);
    if (!near) return false;
    if (unit.foe) unit.foe = null;
    if (unit.target !== near) {
      this._release(unit);
      unit.target = near;
      this._crowd.set(near.index, (this._crowd.get(near.index) ?? 0) + 1);
    }
    unit.path = [];
    unit.attacking = true;
    if (unit.cooldown <= READY) this._attack(unit, near);
    return true;
  }

  /** 지금 자리에서 몬스터 m에게 공격이 닿는지 */
  canReach(unit, m) {
    return unit.distanceTo(m) <= reachTo(unit.stats.range || COMBAT.meleeReach, m);
  }

  /** 검/방패는 걸어서 가장 가까운 몬스터를, 나머지는 공격이 닿는 몬스터만 고른다 (chases면 누구든 걸어간다) */
  _pickFoe(unit, chases = unit.weapon.chasesMonsters) {
    let best = null;
    let bestDist = Infinity;
    const reach = unit.stats.range || COMBAT.meleeReach;
    const cellIndex = this.grid.index(unit.cell.x, unit.cell.y);
    for (const m of this.monsters) {
      if (!m.alive) continue;
      let dist = unit.distanceTo(m);
      const limit = reachTo(reach, m);
      if (dist > limit) {
        if (!chases) continue;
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
    unit.walk(unit.moveSpeed * dtSec, this.grid);
  }

  _dig(unit, dtSec) {
    // 노리던 블록이 다른 소인에게 부서졌으면 새로 고른다
    if (unit.target && unit.target.hp <= 0) this._release(unit);
    // 포탑 사냥꾼(검/방패)은 깨어난 포탑이 생기면 하던 일을 놓고 그쪽으로 간다
    if (unit.target && unit.weapon.huntsTurrets && !unit.rallyTarget && !this._isPriority(unit.target) && this._priorityBlocks().size) {
      this._release(unit);
    }
    if (!unit.target && !this._retarget(unit)) return;

    // 원거리 무기는 사거리 안에 들어오면 멈춰 서서 쏜다
    if (unit.stats.range && unit.distanceTo(unit.target) <= unit.stats.range) unit.path = [];
    unit.attacking = unit.walk(unit.moveSpeed * dtSec, this.grid);
    if (unit.attacking && unit.cooldown <= READY) this._attack(unit, unit.target);
  }

  _retarget(unit) {
    const crowdOf = (i) => this._crowd.get(i) ?? 0;
    const turrets = this._priorityBlocks();
    const choice = (unit.weapon.huntsTurrets && !unit.rallyTarget && turrets.size && chooseTarget(this.grid, unit.cell, null, crowdOf, (i) => turrets.has(i)))
      || chooseTarget(this.grid, unit.cell, unit.rallyTarget, crowdOf, null, turrets);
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
    const { stats } = unit;
    unit.cooldown += stats.attackIntervalSec / (unit.chillLeft > 0 ? unit.chillAtk : 1);
    unit.hits++;
    // [고속 연타]·[대지 강타] every번째 공격은 강한 한 방
    const combo = stats.combo && unit.hits % stats.combo.every === 0 ? stats.combo : null;
    const splash = stats.splash + (combo?.splashAdd ?? 0);
    this._events.push({
      type: 'strike', unitId: unit.id, x: aim.x, y: aim.y, fromX: unit.x, fromY: unit.y,
      onMonster: aim instanceof Monster, splash, combo: !!combo, ...vfxOf(unit),
    });
    if (stats.range) {
      this._shoot(unit, aim);
      if (stats.bloodMeteor && unit.hits % stats.bloodMeteor.every === 0) this._bloodMeteor(unit, aim);
      return;
    }
    this._strongHit = !!combo;
    const hits = combo?.hits ?? 1;
    for (let i = 0; i < hits; i++) {
      if (aim.hp <= 0) break;
      if (splash) this._damageArea(aim, splash, 1, unit);
      else this._damageOne(aim, unit);
    }
    this._strongHit = false;
    if (stats.cleave && (aim instanceof Monster || this._isPriority(aim))) this._cleave(unit, aim);
    const { chain } = stats;
    if (chain && !(aim instanceof Monster)) this._chain(unit, aim, chain.chance, chain.damage);
    this._wearBoulder(unit, aim);
    this._elementProcs(unit, aim);
    if (stats.crossBlast && !(aim instanceof Monster) && this.rng() < stats.crossBlast.chance) this._crossBlast(unit, aim);
    if (stats.quakeFan && unit.hits % stats.quakeFan.every === 0) this._quakeFan(unit, aim);
  }

  // ── 6Z-1 신화 고유 효과. 수치는 data/mythic.js MYTHIC_EFFECTS, 연출은 mythicEffect 이벤트 ──

  _mythicEvent(effect, at, extra = {}) {
    this._events.push({ type: 'mythicEffect', effect, x: at.x, y: at.y, ...extra });
  }

  /** [심연 파쇄] 맞은 블록과 상하좌우 블록에 폭발 */
  _crossBlast(unit, { x, y }) {
    this._mythicEvent('crossBlast', { x, y }, { radius: 1 });
    const damage = unit.stats.blockDamage * unit.stats.crossBlast.ratio;
    this._damageCells([[0, 0], ...DIR4].map(([dx, dy]) => [x + dx, y + dy]), { x, y }, damage, unit);
  }

  /** [붉은 유성] 노린 자리에 떨어지는 광역 피해 */
  _bloodMeteor(unit, { x, y }) {
    const { radius, ratio } = unit.stats.bloodMeteor;
    this._mythicEvent('bloodMeteor', { x, y }, { radius: radius + 0.5 });
    this._damageArea({ x, y }, radius, ratio, unit);
  }

  /** [거신의 발걸음] 앞쪽 부채꼴의 블록과 몬스터를 함께 치고 느리게 한다 */
  _quakeFan(unit, aim) {
    const { reach, arcDeg, ratio, slow } = unit.stats.quakeFan;
    const angle = Math.atan2(aim.y - unit.y, aim.x - unit.x);
    const half = (arcDeg * Math.PI) / 360;
    const inside = (p, pad = 0) => {
      const dx = p.x - unit.x;
      const dy = p.y - unit.y;
      if (Math.hypot(dx, dy) > reach + pad) return false;
      const off = Math.abs(Math.atan2(dy, dx) - angle);
      return Math.min(off, Math.PI * 2 - off) <= half;
    };
    this._mythicEvent('quakeFan', unit, { angle, radius: reach, arcDeg });
    const caught = this.monsters.filter((m) => m.alive && (m === aim || inside(m, m.def.bodyRadius ?? 0)));
    const r = Math.ceil(reach);
    const cx = Math.round(unit.x);
    const cy = Math.round(unit.y);
    const cells = [];
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) if (inside({ x, y })) cells.push([x, y]);
    }
    this._damageCells(cells, aim, unit.stats.blockDamage * ratio, unit);
    for (const m of caught) {
      this._damageMonster(m, unit.stats.monsterDamage * ratio, unit);
      if (m.alive) m.slow(slow);
    }
  }

  /** [불멸의 성채] 맞으면 보호막과 붉은 충격파 (재사용 대기 있음) */
  _thornShield(unit) {
    const { shieldPct, cooldownSec, radius, ratio } = unit.stats.thornShield;
    if (this.elapsedMs < (unit.thornReadyMs ?? 0)) return;
    unit.thornReadyMs = this.elapsedMs + cooldownSec * 1000;
    const add = unit.stats.maxHp * shieldPct;
    unit.shield = Math.min(unit.shield + add, (unit.stats.shield ?? 0) + add);
    this._mythicEvent('thornShield', unit, { unitId: unit.id, radius });
    for (const m of this.monsters.filter((o) => o.alive && unit.distanceTo(o) <= reachTo(radius, o))) this._damageMonster(m, unit.stats.monsterDamage * ratio, unit);
  }

  /** 마법탄 발사. [이중 영창]이면 옆 목표로 갈라지는 여러 발, 한 발 피해는 shotDamageMul배 */
  _shoot(unit, aim) {
    const { shots, shotDamageMul } = unit.stats;
    const aims = [aim];
    for (let i = 1; i < shots; i++) aims.push(this._nearbyAim(aim, aims) ?? aim);
    aims.forEach((target, i) => {
      this.projectiles.push(new Projectile({
        id: this._nextId++, shooter: unit, aim: target, damageMul: shotDamageMul, spread: shots > 1 ? (i - (shots - 1) / 2) * 0.35 : 0,
      }));
    });
  }

  /** aim 옆의 다른 목표: 몬스터면 2칸 안의 다른 몬스터, 블록이면 맞닿은 노출 블록 */
  _nearbyAim(aim, taken) {
    if (aim instanceof Monster) {
      return this.monsters.find((m) => m.alive && !taken.includes(m) && m.distanceTo(aim) <= 2) ?? null;
    }
    for (const [dx, dy] of DIR8) {
      const b = this.grid.blockAt(aim.x + dx, aim.y + dy);
      if (b && !taken.includes(b) && this.grid.exposed.has(b.index)) return b;
    }
    return null;
  }

  /** [회전 베기] 주변의 다른 적(몬스터·깨어난 포탑)까지 함께 벤다 */
  _cleave(unit, aim) {
    const { count, reach } = unit.stats.cleave;
    const near = (p) => unit.distanceTo(p) <= reach + (p.def?.bodyRadius ?? 0);
    const others = [
      ...this.monsters.filter((m) => m.alive && m !== aim && near(m)),
      ...this.turrets.filter((t) => t.active && t.alive && t.block !== aim && near(t)).map((t) => t.block),
    ].sort((a, b) => unit.distanceTo(a) - unit.distanceTo(b)).slice(0, count - 1);
    if (others.length === 0) return;
    this._events.push({ type: 'cleave', unitId: unit.id, x: unit.x, y: unit.y, reach, ...vfxOf(unit) });
    for (const target of others) this._damageOne(target, unit);
  }

  _stepProjectile(projectile, dtSec) {
    if (this.isOver) return;
    projectile.move(dtSec);
    if (!projectile.landed) return;
    const { aim, stats } = projectile;
    this._events.push({ type: 'projectileLanded', x: projectile.x, y: projectile.y, blast: !!stats.blast, ...vfxOf(projectile) });
    this._damageOne(aim, projectile);
    this._wearBoulder(projectile, aim);
    if (stats.blast) this._damageArea(projectile, stats.blast.radius, stats.blast.ratio, projectile, aim);
    this._elementProcs(projectile, aim);
  }

  // ── 6B 상성 없는 5속성 ─────────────────────────────────

  /** 이번 타격의 속성: 심연 영웅 스킬처럼 잠깐 정해 둔 것이 있으면 그것, 아니면 공격자 스탯 */
  _elementOf(attacker) {
    return this._hitElement ?? attacker?.stats?.element ?? DEFAULT_ELEMENT;
  }

  /**
   * 공격 한 번(근접 타격·마법탄 착탄)마다: 적중 수를 세어 화염 소폭발·빙결 보호막 주기를 보고, 번개는 옆 적에게 전격.
   * 이 효과로 생긴 피해는 다시 속성 주기를 세지 않는다
   */
  _elementProcs(attacker, aim) {
    if (this.isOver) return;
    const element = this._elementOf(attacker);
    const owner = attacker.owner ?? attacker;
    owner.elementHits ??= {};
    const { explode, shield } = countHit(owner.elementHits, element);
    if (explode) this._fireBurst(attacker, aim);
    if (element === 'lightning' && aim instanceof Monster) this._lightningArc(attacker, aim);
    if (shield && owner instanceof Unit) this._iceShield(owner);
  }

  /** 화염: 맞은 자리 반경 1.1칸(가운데와 상하좌우 칸) 소폭발 35% */
  _fireBurst(attacker, aim) {
    const { radius } = FIRE_BURST;
    const ratio = FIRE_BURST.ratio * (attacker.stats.firePower ?? 1); // 6H 화염 각인 룬
    const cx = Math.round(aim.x);
    const cy = Math.round(aim.y);
    this._events.push({ type: 'elementBurst', element: 'fire', x: aim.x, y: aim.y, radius, ...vfxOf(attacker) });
    const caught = this.monsters.filter((m) => m.alive && Math.hypot(m.x - aim.x, m.y - aim.y) <= reachTo(radius, m));
    const r = Math.floor(radius);
    const cells = [];
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) if (Math.hypot(x - cx, y - cy) <= radius) cells.push([x, y]);
    }
    this._damageCells(cells, { x: cx, y: cy }, attacker.stats.blockDamage * ratio, attacker);
    for (const m of caught) this._damageMonster(m, attacker.stats.monsterDamage * ratio, attacker);
  }

  /** 번개: 맞은 적 2.5칸 안의 다른 적 하나(가장 가까운)에게 30% 전격 */
  _lightningArc(attacker, aim) {
    const { range, ratio } = LIGHTNING_ARC;
    let best = null;
    let bestD = Infinity;
    for (const m of this.monsters) {
      if (!m.alive || m === aim) continue;
      const d = Math.hypot(m.x - aim.x, m.y - aim.y);
      if (d <= range && d < bestD) {
        best = m;
        bestD = d;
      }
    }
    if (!best) return;
    this._events.push({ type: 'elementArc', element: 'lightning', fromX: aim.x, fromY: aim.y, x: best.x, y: best.y });
    this._damageMonster(best, attacker.stats.monsterDamage * ratio * (attacker.stats.arcPower ?? 1), attacker);
  }

  /** 빙결: 5번째 적중마다 최대 체력 5% 보호막 (4초에 한 번, 쌓여도 원래 보호막 + 한 번 크기까지) */
  _iceShield(unit) {
    if (!unit.alive || this.elapsedMs < (unit.iceShieldReadyMs ?? 0)) return;
    unit.iceShieldReadyMs = this.elapsedMs + ICE_SHIELD.cooldownSec * 1000;
    const add = iceShieldOf(unit.stats.maxHp) * (unit.stats.icePower ?? 1);
    unit.shield = Math.min(unit.shield + add, (unit.stats.shield ?? 0) + add);
    this._events.push({ type: 'elementShield', element: 'ice', unitId: unit.id, x: unit.x, y: unit.y, amount: add });
  }

  /** 적중한 몬스터에 상태 이상: 화염 화상(갱신), 빙결 감속(보스 절반) */
  _elementStatus(monster, element, baseHit, attacker) {
    if (!monster.alive || this._dotting) return;
    if (element === 'fire') {
      const b = burnOf(baseHit, attacker.stats.firePower);
      const old = monster.burn; // 갱신: 시간은 새로, 피해는 더 센 쪽
      monster.burn = { left: b.sec, dps: Math.max(b.dps, old?.dps ?? 0), tickSec: b.tickSec, tickLeft: old?.tickLeft ?? b.tickSec, attacker };
    } else if (element === 'ice') monster.chill(chillOf(monster.isBoss, attacker.stats.icePower));
  }

  /** 화상 피해는 tickSec마다. 기절·그로기 중에도 탄다 */
  _stepBurn(monster, dtSec) {
    const b = monster.burn;
    if (!b) return;
    b.left -= dtSec;
    b.tickLeft -= dtSec;
    if (b.tickLeft <= READY) {
      b.tickLeft += b.tickSec;
      this._dotting = true;
      this._damageMonster(monster, b.dps * b.tickSec, b.attacker);
      this._dotting = false;
    }
    if (b.left <= READY || !monster.alive) monster.burn = null;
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
    ratio *= attacker.stats.areaDamageMul ?? 1; // 5C [불씨 세례] 광역·폭발 피해
    // 이번 타격으로 둥지에서 막 나온 몬스터는 맞지 않도록 먼저 고른다
    const caught = this.monsters.filter((m) => m !== skip
      && Math.abs(m.x - center.x) <= reachTo(reach, m) && Math.abs(m.y - center.y) <= reachTo(reach, m));
    const cx = Math.round(center.x);
    const cy = Math.round(center.y);
    const cells = [];
    for (let y = cy - radius; y <= cy + radius; y++) {
      for (let x = cx - radius; x <= cx + radius; x++) if (!skip || this.grid.blockAt(x, y) !== skip) cells.push([x, y]);
    }
    this._damageCells(cells, center, blockDamage * ratio, attacker, !!skip);
    for (const m of caught) this._damageMonster(m, monsterDamage * ratio, attacker);
  }

  /**
   * 공격 한 번이 덮은 칸들에 피해. 7B 거암이면 가까운 칸부터 상한(DPS_STACK)까지만 겹쳐 맞는다
   * @param struck 한 칸은 이미 직격으로 맞았는지 (첫 칸 몫을 쓴 것으로 친다)
   */
  _damageCells(cells, center, amount, attacker, struck = false) {
    if (!this.challenge) {
      for (const [x, y] of cells) this._damageBlock(x, y, amount, attacker);
      return;
    }
    const { extra, ratio } = DPS_STACK.expedition;
    const rock = cells.map(([x, y]) => ({ x, y })).filter((c) => this.grid.blockAt(c.x, c.y));
    stackCells(rock, center, extra + (struck ? 0 : 1)).forEach((c, i) => this._damageBlock(c.x, c.y, amount * (i || struck ? ratio : 1), attacker));
  }

  /** 7B 거암을 직접 친 횟수를 세어 breakEvery번마다 블록 하나를 부순 셈 친다: 옆 칸으로 [연쇄 파쇄]·[균열 파쇄]가 한 번 옮는다 */
  _wearBoulder(attacker, block) {
    if (!this.challenge || !BLOCK_TYPES[block.type]?.immortal) return;
    this._boulderHits = (this._boulderHits ?? 0) + 1;
    if (this._boulderHits % DPS_STACK.expedition.breakEvery) return;
    const { breakChainChance, blockDamage, shatter } = attacker.stats;
    if (breakChainChance > 0) this._chain(attacker, block, breakChainChance, blockDamage);
    if (shatter) this._shatter(attacker, block, shatter);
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
    const type = BLOCK_TYPES[target.type];
    if (type.immortal) return this._hitBoulder(target, amount, attacker);
    const { layer } = type;
    let dealt = amount;
    const element = this._elementOf(attacker);
    if (layer === 'core') dealt *= this.globals.coreDamageMul * (attacker.stats.coreHitMul ?? 1);
    if (type.turret) dealt *= (attacker.stats.turretDamageMul ?? 1) * strongTargetMul(element, true); // 6B 심연: 포탑은 강적
    if (ROCK_BLOCKS.has(target.type)) dealt *= rockMineMul(element); // 6B 물리: 일반·단단한 암반
    const before = target.hp;
    const hit = this.grid.damage(x, y, dealt);
    const { block, destroyed } = hit;
    this._events.push({ type: destroyed ? 'blockDestroyed' : 'blockHit', block, fromX: attacker.x, fromY: attacker.y });
    this._tallyDamage(attacker, before - Math.max(0, block.hp));
    this._damageNumber(block, before - Math.max(0, block.hp), attacker, !!type.turret, `b${block.index}`);
    if (!destroyed) return;

    this.blocksDestroyed++;
    this._gainShards(type.shards);
    if (this.rng() < attacker.stats.bonusShardChance) this.shards += 1;
    const gain = this.stage.map?.gainMul ?? 1; // 7A 넓은 맵은 블록 하나의 성장·재료를 줄인다
    this._trainBy(attacker, 'blocks', gain);
    this._useRunes(attacker, 'block', gain);
    const bonus = 1 + (attacker.stats.dropBonus ?? 0); // 6H 행운 유물 룬
    if (layer === 'mid') this._rollDrops(DROPS.midBlock, block, { bonus: bonus * gain });
    if (block.type === 'relic') {
      this._rollDrops(DROPS.relicBlock, block, { bonus });
      this._rollGear('relicBlock', block, { bonus });
      this._rollGem('relicBlock', block, bonus);
    }
    this._noteCoreDig(block);
    if (this._buried.length) this._buriedHint(block);
    const { breakChainChance, blockDamage, shatter } = attacker.stats;
    if (breakChainChance > 0) this._chain(attacker, block, breakChainChance, blockDamage);
    if (shatter && !this._shattering) this._shatter(attacker, block, shatter);

    if (block.type === 'relic') this._offersWaiting++;
    if (NEST_POOLS[block.type]) this._hatch(block);
    if (type.turret) this._turretDestroyed(block, attacker);
    if (block.type === 'powerCrystal') this._crystalDestroyed(block);
    this._refreshTurrets();
    this._checkBosses();
    this._checkCoreRevealed();
    if (block.type === 'core') {
      this.lastCore = { x: block.x, y: block.y }; // 클리어 연출이 퍼져 나갈 자리
      this._events.push({ type: 'coreDestroyed', x: block.x, y: block.y, left: this.coresLeft, total: this.cores.length });
      if (this.coresLeft === 0) this._clear();
    }
  }

  /** 6Z 거암: 닳지 않고 피해만 잰다. 몬스터에 강한 병종도 제 힘이 재어지도록 블록·몬스터 피해 가운데 높은 쪽을 쓴다 */
  _hitBoulder(block, amount, attacker) {
    const { blockDamage, monsterDamage } = attacker.stats;
    const dealt = amount * Math.max(1, monsterDamage / blockDamage) * rockMineMul(this._elementOf(attacker));
    this._events.push({ type: 'boulderHit', x: block.x, y: block.y, fromX: attacker.x, fromY: attacker.y, amount: dealt });
    this._tallyDamage(attacker, dealt);
    this._damageNumber(block, dealt, attacker, false, `b${block.index}`);
    const up = this.challenge?.hit(dealt);
    if (up) this._events.push({ type: 'challengeGrade', grade: up.id, index: up.index });
  }

  _measured() {
    this.result = 'measured';
    this._events.push({ type: 'challengeEnd' });
  }

  /** 남은(부서지지 않은) 코어 수 */
  get coresLeft() {
    return this.grid.remaining.core ?? 0;
  }

  /** 남은 코어가 몇 개 안 되면 숨은 코어 자리를 희미하게 알려 준다 (view가 읽는다) */
  get coreShimmer() {
    return this.coresLeft > 0 && this.coresLeft <= CORE_HINT.lastCount;
  }

  /** 코어가 노출되면 하나씩 진짜 모습이 드러난다. first는 이 판에서 처음 찾은 코어 */
  _checkCoreRevealed() {
    for (const core of this.cores) {
      if (core.revealed || !this.grid.exposed.has(core.block.index)) continue;
      const first = this.cores.every((c) => !c.revealed);
      core.revealed = true;
      this._events.push({ type: 'coreRevealed', x: core.x, y: core.y, index: core.block.index, first });
    }
  }

  /** [균열 파쇄] 부순 블록과 맞닿은 노출 블록 몇 개에 충격파. 충격파로 부서진 블록은 다시 퍼지지 않는다 */
  _shatter(attacker, block, { count, ratio }) {
    const around = DIR8.map(([dx, dy]) => this.grid.blockAt(block.x + dx, block.y + dy))
      .filter((b) => b && this.grid.exposed.has(b.index)).slice(0, count);
    if (around.length === 0) return;
    this._events.push({ type: 'shattered', x: block.x, y: block.y, targets: around.map((b) => ({ x: b.x, y: b.y })), ...vfxOf(attacker) });
    this._shattering = true;
    for (const b of around) this._damageBlock(b.x, b.y, attacker.stats.blockDamage * ratio, attacker);
    this._shattering = false;
  }

  /** 7E-1 딜 기여도: 소인(투사체 포함)의 병종별 누적 피해. 포탑 폭발처럼 병종이 없는 피해는 세지 않는다 */
  _tallyDamage(attacker, amount) {
    const key = attacker.isAbyssHero ? HERO_KEY : attacker.weapon?.id;
    if (key) this.tally.add(key, amount);
  }

  /** 떠오르는 피해 숫자용 이벤트. heavy: 포탑·보스처럼 단단한 대상 */
  _damageNumber(at, amount, attacker, heavy, key) {
    if (!(amount > 0)) return;
    const strong = this._strongHit || (attacker.rarity ?? 1) >= 3;
    this._events.push({ type: 'damage', key, x: at.x, y: at.y, amount, strong, heavy, element: this._elementOf(attacker) });
  }

  _damageMonster(monster, amount, attacker) {
    if (!monster.alive || this.isOver) return;
    wakeMimic(this, monster); // 7G 상자를 때리면 바로 깨어난다
    const element = this._elementOf(attacker);
    const bossMul = monster.isBoss ? this.globals.bossDamageMul * (attacker.stats.bossDamageMul ?? 1) * this._raidGuardMul(monster, element, attacker.stats.shieldPierce) : 1;
    // 6B 심연: 보스·정예에게 +12% (상성 배율이 아니라 공격 속성의 특징. 몬스터 종류·테마와 무관)
    const strongMul = strongTargetMul(element, monster.isBoss || monster.elite);
    const guardMul = monster.guardLeft > READY ? ELITE_GUARD.damageTakenMul : 1; // 7D 정예 등장 보호막
    // 6G 암석 껍질: 껍질이 먼저 닳고, 깨고 남은 피해만 체력으로 간다
    const { through: raw, absorbed } = absorbShell(this, monster, amount * bossMul * strongMul * guardMul * (monster.def.damageTakenMul ?? 1), attacker);
    const through = absorbBarrier(monster, raw); // 6I 드론 보호막
    const dealt = Math.min(monster.hp, through);
    monster.hp = Math.max(0, monster.hp - dealt);
    if (this.isRaid && monster.isBoss && monster.alive) this._checkRaidPhase(monster);
    this._events.push({ type: 'monsterHit', monster });
    this._tallyDamage(attacker, dealt + absorbed + raw - through);
    this._damageNumber(monster, dealt + absorbed + raw - through, attacker, monster.isBoss, `m${monster.id}`);
    const { chillTouch } = monster.def; // 6I 서리 껍질: 가까이서 때린 소인이 느려진다
    if (chillTouch && attacker instanceof Unit && attacker.distanceTo(monster) <= chillTouch.reach) chillUnit(attacker, chillTouch);
    if (attacker.stats.slow) monster.slow(attacker.stats.slow);
    if (attacker.stats.stun) this._stun(monster, attacker);
    this._elementStatus(monster, element, amount, attacker);
    this._trainBy(attacker, 'monsterDamage', dealt + absorbed);
    if (!this._dotting) this._useRunes(attacker, 'hit');
    if (monster.alive) return;

    this.monstersKilled++;
    if (monster.isBoss && !monster.sub) this.bossesKilled++;
    this._events.push({ type: 'monsterDied', monster });
    if (monster.isBoss && !monster.sub) this._rollBossCapture(monster);
    this._gainShards(monster.def.shards * (monster.def.lootMul ?? 1));
    this._trainBy(attacker, 'kills');
    this._useRunes(attacker, monster.isBoss ? 'boss' : 'kill');
    // 토벌전 보스는 처치 드롭 대신 클리어 보상(RAIDS.drops)을 준다
    // 6G 수호자가 부른 증원은 재료를 떨어뜨리지 않는다 (보스를 살려 두고 모으는 것 방지)
    if (!(this.isRaid && monster.isBoss) && !monster.reinforcement) this._monsterDrops(monster, attacker);
    deathBurst(this, monster);
    if (attacker instanceof Unit && attacker.alive) attacker.heal(attacker.stats.healOnKill);
    const chance = this.globals.spawnOnKillChance;
    const free = Math.floor(chance) + (this.rng() < chance % 1 ? 1 : 0);
    for (let i = 0; i < free; i++) this._spawn(this._rollWeapon(), this._rollRarity(), monster.cell.x, monster.cell.y);
    if (this.isRaid && monster.isBoss && this.bosses.length === 0) this._clear();
  }

  /** 7F 원정 보스·토벌전 보스 포획 (준보스는 빼고). 기록은 장면이 심연 세이브에 바로 남긴다 */
  _rollBossCapture(monster) {
    if (!this.bossCapture) return;
    const { id } = monster.def;
    const { stat, pity } = this.bossCapture;
    const caught = this.rng() < bossCaptureChance(id, stat, pity[id] ?? 0);
    pity[id] = caught ? 0 : (pity[id] ?? 0) + 1;
    this._events.push({ type: 'bossCaptureRoll', id, caught, x: monster.x, y: monster.y });
  }

  // ── 보스 토벌전 페이즈 (MVP 4.5C) ───────────────────────

  /** 토벌전 보스가 받는 피해 배율: 동력 수정이 살아 있으면 감소(6B 심연은 감소분 35% 관통), 그로기면 증가 */
  _raidGuardMul(monster, element = DEFAULT_ELEMENT, pierce = 0) {
    if (!this.isRaid) return 1;
    let mul = 1;
    if (this.crystals.length) mul *= pierceShield(element, RAID_PHASES.shieldMul, pierce);
    if (monster.groggyLeft > 0) mul *= RAID_PHASES.groggyDamageMul;
    return mul;
  }

  /** 보스 체력이 RAID_PHASES.thresholds 아래로 처음 내려가면 파편을 쏟고 동력 수정이 솟는다 (한 번에 여러 단계도 하나씩) */
  _checkRaidPhase(boss) {
    const { thresholds } = RAID_PHASES;
    while (this.raidPhase < thresholds.length && boss.hp / boss.maxHp <= thresholds[this.raidPhase] + READY) {
      this.raidPhase++;
      const { phaseShards } = this.stage.raid.phase;
      this.shards += phaseShards;
      this._events.push({ type: 'bossPhase', monster: boss, phase: this.raidPhase, shards: phaseShards, x: boss.x, y: boss.y });
      this._spawnCrystals(boss);
    }
  }

  /** 보스에게서 crystalDistance만큼 떨어진, 주변 8칸이 비어 있고 소인·몬스터가 서 있지 않은 칸에 수정을 놓는다 */
  _spawnCrystals(boss) {
    const { crystals: count, crystalDistance: [near, far] } = RAID_PHASES;
    const hp = this.stage.raid.phase.crystalHp * this.stage.blockHpMul;
    const spots = [];
    const g = this.grid;
    const occupied = [...this.units, ...this.monsters].filter((m) => m.alive);
    for (let y = 1; y < g.size - 1; y++) {
      for (let x = 1; x < g.size - 1; x++) {
        const d = Math.hypot(x - boss.x, y - boss.y);
        if (d < near || d > far || !g.isOpen(x, y)) continue;
        if (DIR8.some(([dx, dy]) => !g.isOpen(x + dx, y + dy))) continue;
        if (occupied.some((m) => Math.hypot(m.x - x, m.y - y) < 0.8)) continue;
        spots.push({ x, y, angle: Math.atan2(y - boss.y, x - boss.x) });
      }
    }
    // 첫 자리는 무작위, 다음 자리부터는 이미 고른 자리와 가장 멀리 떨어진 곳 (보스를 사이에 두고 갈라지게)
    const picked = [];
    for (const spot of shuffle(spots, this.rng)) {
      if (picked.length >= count) break;
      if (picked.some((p) => Math.hypot(p.x - spot.x, p.y - spot.y) < 2)) continue;
      if (picked.length === 0) picked.push(spot);
      else {
        const best = spots.filter((s) => picked.every((p) => Math.hypot(p.x - s.x, p.y - s.y) >= 2))
          .sort((a, b) => minDist(b, picked) - minDist(a, picked))[0];
        if (best) picked.push(best);
      }
    }
    for (const { x, y } of picked) {
      const block = g.placeBlock(x, y, 'powerCrystal', hp);
      if (!block) continue;
      this.crystals.push(block);
      this._events.push({ type: 'crystalSpawned', block, bossId: boss.id });
    }
  }

  /** 동력 수정이 부서졌다. 마지막 하나였으면 보스가 그로기에 빠진다 */
  _crystalDestroyed(block) {
    this.crystals = this.crystals.filter((c) => c !== block);
    this._events.push({ type: 'crystalDestroyed', block, left: this.crystals.length });
    // 그 수정으로 부른 소인은 집결을 끝낸다 (다시 보스를 치도록)
    for (const u of this.units) {
      if (u.rallyTarget && Math.hypot(u.rallyTarget.x - block.x, u.rallyTarget.y - block.y) <= RALLY.arriveRadius) endRally(u);
    }
    if (this.crystals.length) return;
    const { groggySec } = RAID_PHASES;
    const { groggyShards } = this.stage.raid.phase;
    for (const boss of this.bosses) {
      boss.groggyLeft = groggySec;
      cancelCast(this, boss);
      boss.attacking = false;
      boss.path = [];
      this.shards += groggyShards;
      this._events.push({ type: 'bossGroggy', monster: boss, sec: groggySec, shards: groggyShards, x: boss.x, y: boss.y });
    }
  }

  /** [충격파 강화] 기절과 넉백. 보스는 밀리지 않는다. 기절이 끝난 뒤 잠깐은 다시 기절하지 않는다 */
  _stun(monster, attacker) {
    if (!monster.alive || monster.stunLeft > 0 || monster.stunGuard > 0) return;
    const { sec, knockback, guardSec } = attacker.stats.stun;
    monster.stunLeft = sec;
    monster.stunGuard = sec + guardSec;
    monster.path = [];
    if (!monster.isBoss && knockback > 0) {
      const dx = monster.x - attacker.x;
      const dy = monster.y - attacker.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = monster.x + (dx / len) * knockback;
      const ny = monster.y + (dy / len) * knockback;
      if (this.grid.isOpen(Math.round(nx), Math.round(ny))) {
        monster.x = nx;
        monster.y = ny;
        monster.cell = { x: Math.round(nx), y: Math.round(ny) };
      }
    }
    this._events.push({ type: 'monsterStunned', monster, sec });
  }

  /**
   * 소인이 맞는다. 보호막이 먼저 막고, 주변 [지휘관 오라]가 피해를 줄인다.
   * @param source 공격한 몬스터나 포탑 ([지휘관 오라] 검기 반격 대상). 지열처럼 없으면 null
   * @param harm 6L 방어구 저항이 듣는 공격 속성 'fire' | 'ice' | 'blast' (없으면 저항 없음)
   */
  _damageUnit(unit, amount, source = null, harm = HARM_KINDS[source?.def?.id]) {
    if (!unit.alive) return;
    let left = amount * unit.stats.damageTakenMul * (unit.stats.harmMul?.[harm] ?? 1) * this._auraMul(unit);
    if (unit.shield > 0) {
      const absorbed = Math.min(unit.shield, left);
      unit.shield -= absorbed;
      left -= absorbed;
    }
    unit.hp = Math.max(0, unit.hp - left);
    this._events.push({ type: 'unitHit', unit });
    if (unit.alive) {
      if (source && unit.stats.counter) this._counter(unit, source);
      if (unit.stats.thornShield) this._thornShield(unit);
      return;
    }
    this._release(unit);
    if (!unit.isAbyssHero) this.unitsLost++;
    this._events.push({ type: 'unitDied', unit });
  }

  /** 주변(자신 제외) [지휘관 오라] 중 가장 강한 피해 감소 */
  _auraMul(unit) {
    let mul = 1;
    for (const a of this._auras) {
      if (a !== unit && a.alive && a.distanceTo(unit) <= a.stats.aura.radius) mul = Math.min(mul, a.stats.aura.damageTakenMul);
    }
    return mul;
  }

  /** [지휘관 오라] 맞으면 공격한 적에게 검기를 날린다 (재사용 대기 있음) */
  _counter(unit, source) {
    const { ratio, range, cooldownSec } = unit.stats.counter;
    if (unit.counterLeft > 0 || !source.alive || unit.distanceTo(source) > range) return;
    unit.counterLeft = cooldownSec;
    this._events.push({ type: 'counterWave', unitId: unit.id, fromX: unit.x, fromY: unit.y, x: source.x, y: source.y, ...vfxOf(unit) });
    this._strongHit = true;
    if (source instanceof Monster) this._damageMonster(source, unit.stats.monsterDamage * ratio, unit);
    else this._damageBlock(source.x, source.y, unit.stats.monsterDamage * ratio, unit);
    this._strongHit = false;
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
    if (this.isRaid) {
      this._rollDrops(this.stage.raid.drops, null);
      this._rollGear('raid', null, { bossByproduct: BOSS_BYPRODUCTS[this.stage.raid.id] ?? null });
      this._rollGem('raid', null);
      this._rollMythic(MYTHIC_DROPS.raid[this.stage.raid.id]);
    } else {
      const bonus = 1 + Math.max(0, ...this.units.filter((u) => u.alive).map((u) => u.stats.dropBonus ?? 0));
      this._rollDrops(DROPS.clear, null, { bonus });
      this._rollGear('clear', null, { bonus });
      this._rollGem('clear', null, bonus);
      if (this.stage.bosses.length === 0) this._rollDrops(DROPS.clearNoBoss, null);
    }
    this._events.push({ type: 'cleared' });
  }

  // ── 재료와 룬 ─────────────────────────────────────────

  /** 드롭 목록을 굴려 이번 판 전리품에 더한다. at은 떨어진 위치(블록·몬스터) 또는 null */
  _rollDrops(table, at, { bonus = 1, band = this.dropBand } = {}) {
    for (const { id, chance: base, count = 1 } of table) {
      // 5C [수정 그물] 룬 드롭 확률 배율
      const chance = base * bonus * (isRuneDrop(id) && base < 1 ? this.artifactField.runeChanceMul : 1);
      if (chance < 1 && this.rng() >= chance) continue;
      const { theme } = this.stage;
      const realId = id === 'theme.material' ? theme.material : id === 'theme.rune' ? theme.runes[Math.floor(this.rng() * theme.runes.length)] : id;
      if (RUNES[realId]) {
        for (let i = 0; i < count; i++) this._gainRune(realId, rollRuneTier(this.rng, band), at);
        continue;
      }
      this.loot[realId] = (this.loot[realId] ?? 0) + count;
      this._events.push({ type: 'lootGained', id: realId, count, x: at?.x ?? null, y: at?.y ?? null });
    }
  }

  /** 몬스터 처치 드롭: 보스는 한 구간 높은 희귀도·룬 등급으로 굴린다 */
  _monsterDrops(monster, attacker) {
    const band = clampBand(this.dropBand + (monster.isBoss ? BOSS_BAND_BONUS : 0));
    const bonus = 1 + (attacker.stats.dropBonus ?? 0);
    const table = monster.sub ? DROPS.subBoss : DROPS.monsters[monster.def.id] ?? [];
    const { lootMul } = monster.def; // 7G 미믹: 재료(룬 제외)가 배로 나온다
    this._rollDrops(lootMul ? table.map((d) => (isRuneDrop(d.id) ? d : { ...d, count: (d.count ?? 1) * lootMul })) : table, monster, { bonus, band });
    if (monster.isBoss || monster.elite) this._rollGem(monster.sub ? 'subBoss' : monster.isBoss ? 'boss' : 'elite', monster, bonus);
    if (monster.sub) this._rollGear('subBoss', monster, { bonus, band, bossByproduct: BOSS_BYPRODUCTS[monster.def.id] ?? null });
    else if (monster.isBoss) this._rollGear('boss', monster, { bonus, band, bossByproduct: BOSS_BYPRODUCTS[monster.def.id] ?? null });
    else if (monster.elite) this._rollGear('elite', monster, { bonus, band });
  }

  /** 6I 원정에서 나오는 심연 젬 (data/crossDrops.js의 자리 하나) */
  _rollGem(place, at, bonus = 1) {
    const gem = rollExpeditionGem(this.rng, place, { stageNumber: this.stage.number, raidId: this.stage.raid?.id ?? null, bonus });
    if (!gem) return;
    this.gemLoot.push(gem);
    this._events.push({ type: 'lootGained', kind: 'gem', ...gem, count: 1, x: at?.x ?? null, y: at?.y ?? null });
  }

  _gainRune(id, tier, at) {
    this.runeLoot.push({ id, tier });
    this._events.push({ type: 'lootGained', kind: 'rune', id, tier, count: 1, x: at?.x ?? null, y: at?.y ?? null });
  }

  /** 6H 장비 드롭 (data/gearDrops.js의 자리 하나) */
  _rollGear(place, at, { bonus = 1, band = this.dropBand, bossByproduct = null } = {}) {
    for (const gear of rollGearDrops(this.rng, place, { band, region: this.stage.theme.material, bossByproduct, bonus })) {
      this.gearLoot.push(gear);
      this._events.push({ type: 'lootGained', kind: 'gear', id: gear.recipe, rarity: gear.rarity, sockets: gear.sockets, count: 1, x: at?.x ?? null, y: at?.y ?? null });
    }
  }

  /** 6Z-1 토벌전 보상: 신화 무기(아주 드묾)와 심연의 적핵 */
  _rollMythic(table) {
    const { id, cores } = rollMythic(this.rng, table, Object.keys(MYTHIC_WEAPONS));
    if (cores) {
      this.loot.mythicCore = (this.loot.mythicCore ?? 0) + cores;
      this._events.push({ type: 'lootGained', id: 'mythicCore', count: cores, x: null, y: null });
    }
    if (!id) return;
    const gear = mythicGear(id);
    this.gearLoot.push(gear);
    this._events.push({ type: 'lootGained', kind: 'gear', id, rarity: gear.rarity, sockets: gear.sockets, count: 1, x: null, y: null });
  }

  // ── 몬스터와 보스 ─────────────────────────────────────

  _hatch(block) {
    this._events.push({ type: 'nestOpened', block });
    const sub = this.subBossNests.get(block.index);
    if (sub) {
      this.subBossNests.delete(block.index);
      const [boss] = this._spawnMonsters([subBossDef(sub)], block.x, block.y);
      boss.sub = true;
      this._events.push({ type: 'subBossSpawned', monster: boss });
      return;
    }
    // 6I: 테마별 둥지 풀에서 한 마리씩 굴리고, 마릿수는 맵 크기를 따른다
    const late = this.stage.number >= NEST_LATE.from ? NEST_LATE[block.type] : null; // 7G 깊은 스테이지의 종
    const pool = { ...late, ...NEST_POOLS[block.type][this.stage.theme.id] };
    const ids = Object.keys(pool);
    const weights = Object.values(pool);
    const [min, max] = (this.stage.map?.pack ?? STAGES[DEFAULT_STAGE].pack)[block.type];
    const count = min + Math.floor(this.rng() * (max - min + 1));
    const { nestHpMul = 1, nestDamageMul = 1 } = this.stage; // 7D 11스테이지부터 둥지 몬스터가 더 버틴다
    const kinds = Array.from({ length: count }, () => MONSTERS[ids[pickWeighted(weights, this.rng)]]);
    const spawned = this._spawnMonsters(kinds.map((def) => (nestHpMul === 1 && nestDamageMul === 1 ? def : { ...def, hp: def.hp * nestHpMul, damage: def.damage * nestDamageMul })), block.x, block.y);
    if (block.type !== 'eliteNest') return;
    for (const m of spawned) {
      m.elite = true; // 6B: 심연 속성의 '강적'
      m.guardLeft = ELITE_GUARD.sec;
    }
  }

  /** 6I 준보스: 정예 둥지 하나에 하나씩 숨긴다 (정예 대신 나온다). 정예 둥지가 모자라면 남은 준보스는 나오지 않는다 */
  _hideSubBosses(raids) {
    this.subBossNests = new Map(); // 정예 둥지 블록 index → 보스 id
    const ids = subBossIds(raids, this.stage);
    if (!ids.length) return;
    const nests = shuffle(this.grid.blocks.filter((b) => b?.type === 'eliteNest'), this.rng);
    ids.slice(0, nests.length).forEach((id, i) => this.subBossNests.set(nests[i].index, id));
  }

  /** 같은 자리에서 여러 마리가 나오면 조금씩 벌려 놓는다. kinds는 몬스터 id 또는 정의 객체(준보스) */
  _spawnMonsters(kinds, x, y) {
    const spawned = [];
    kinds.forEach((kind, i) => {
      const angle = (i / kinds.length) * Math.PI * 2;
      const offset = kinds.length > 1 ? 0.3 : 0;
      const m = new Monster({
        id: this._nextId++,
        def: typeof kind === 'string' ? MONSTERS[kind] : kind,
        x: x + Math.cos(angle) * offset,
        y: y + Math.sin(angle) * offset,
        rng: this.rng,
        hpMul: this.stage.monsterHpMul,
        damageMul: this.stage.monsterDamageMul,
        speedMul: this.artifactField.monsterSpeedMul,
      });
      this.monsters.push(m);
      spawned.push(m);
      this._events.push({ type: 'monsterSpawned', monster: m });
    });
    return spawned;
  }

  /** 코어 하나라도 그와 맞닿은 블록이 처음 노출되면 이 스테이지의 보스가 그 앞에 나타난다. 판마다 한 번뿐이다 (_bossesDue) */
  _checkBosses() {
    if (!this._bossesDue) return;
    const opened = this._coreRing.find((i) => this.grid.exposed.has(i));
    if (opened === undefined) return;
    this._bossesDue = false;
    const block = this.grid.blocks[opened];
    const [dx, dy] = DIR4.find(([ox, oy]) => this.grid.isOpen(block.x + ox, block.y + oy)) ?? [0, 0];
    const { hpMul, damageMul, alertShards } = EXPEDITION_BOSS;
    const size = this.stage.map?.boss ?? { hpMul: 1, damageMul: 1 }; // 7A 넓은 맵은 보스가 나올 때쯤 소인이 더 많다
    const defs = this.stage.bosses.map((id) => ({ ...MONSTERS[id], hp: MONSTERS[id].hp * hpMul * size.hpMul, damage: MONSTERS[id].damage * damageMul * size.damageMul }));
    this._gainShards(alertShards);
    this._events.push({ type: 'bossSpawned', monsters: this._spawnMonsters(defs, block.x + dx, block.y + dy), shards: alertShards });
  }

  _stepMonster(monster, dtSec) {
    if (!monster.alive || this.isOver) return;
    monster.guardLeft = Math.max(0, monster.guardLeft - dtSec);
    if (monster.disguiseLeft > 0) {
      const near = this.units.some((u) => u.alive && u.distanceTo(monster) <= monster.def.disguise.wakeDistance); // 7H 다가가도 깨어난다
      if (!near && monster.disguiseLeft > dtSec + READY) monster.disguiseLeft -= dtSec;
      else wakeMimic(this, monster);
      return;
    }
    this._stepBurn(monster, dtSec);
    if (!monster.alive || this.isOver) return;
    monster.chillLeft = Math.max(0, monster.chillLeft - dtSec);
    monster.stunGuard = Math.max(0, monster.stunGuard - dtSec);
    if (monster.groggyLeft > 0) {
      monster.groggyLeft = Math.max(0, monster.groggyLeft - dtSec);
      monster.attacking = false;
      if (monster.groggyLeft === 0) this._events.push({ type: 'bossRecovered', monster });
      return;
    }
    if (monster.stunLeft > 0) {
      monster.stunLeft = Math.max(0, monster.stunLeft - dtSec);
      monster.attacking = false;
      return;
    }
    if (monster.def.skills && stepBossSkill(this, monster, dtSec)) return; // 6G 예고 중에는 멈춰 선다
    stepTraits(this, monster, dtSec);
    monster.cooldown = Math.max(0, monster.cooldown - dtSec);
    monster.repathLeft -= dtSec;
    if (monster.repathLeft <= 0 || !monster.prey?.alive) {
      monster.repathLeft = COMBAT.repathSec;
      this._hunt(monster);
    }

    const { prey, def } = monster;
    const ranged = canShoot(this, monster); // 6I 원거리 몬스터는 사거리 안에서 멈춰 쏜다
    monster.attacking = ranged || (!!prey && !def.shot && monster.distanceTo(prey) <= reachTo(COMBAT.meleeReach, monster));
    if (monster.attacking) {
      if (monster.cooldown === 0) {
        monster.cooldown = def.attackIntervalSec / (monster.chillLeft > 0 ? monster.chillAtk : 1); // 6B 빙결: 공격 간격 ÷0.85
        if (ranged) {
          shoot(this, monster);
          monster.slowLeft = Math.max(0, monster.slowLeft - dtSec);
          return;
        }
        this._events.push({ type: 'monsterStrike', monsterId: monster.id, x: prey.x, y: prey.y, splash: def.splash ?? 0 });
        const hit = monster.damage * (monster.dashHit ? def.dash.damageMul : 1);
        monster.dashHit = false;
        monster.dashLeft = 0;
        if (def.splash) {
          for (const u of this.units) if (u.alive && u.distanceTo(prey) <= def.splash) this._damageUnit(u, monster.damage, monster, 'blast');
        } else {
          this._damageUnit(prey, hit, monster);
          if (def.chillTouch && prey.alive) chillUnit(prey, def.chillTouch);
          if (def.burnTouch) afflict(prey, hit, def.burnTouch, 'burn');
        }
      }
    } else if (prey && !holdsGround(this, monster)) {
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

  // ── 레이저 포탑 ──────────────────────────────────────

  /** 노출된 포탑을 깨운다 (블록이 부서질 때마다 확인) */
  _refreshTurrets() {
    for (const t of this.turrets) {
      if (t.active || !t.alive || !this.grid.exposed.has(t.block.index)) continue;
      t.active = true;
      t.cooldown = t.def.aimSec; // 깨어나자마자 쏘지는 않는다
      this._events.push({ type: 'turretActivated', turret: t });
      // 사거리 안에서 파던 소인은 다시 골라 포탑부터 부수게 한다
      for (const u of this.units) if (u.alive && u.target && t.distanceTo(u) <= t.def.range + 1) this._release(u);
    }
  }

  _isActiveTurret(block) {
    return this.turrets.some((t) => t.block === block && t.active && t.alive);
  }

  /** 먼저 부술 구조물인지: 깨어난 포탑 또는 동력 수정 */
  _isPriority(block) {
    return this._isActiveTurret(block) || this.crystals.includes(block);
  }

  /** 깨어난 포탑과 동력 수정 블록 index (검/방패 우선 목표, 다른 소인은 점수 보너스) */
  _priorityBlocks() {
    const set = this._activeTurretBlocks();
    for (const c of this.crystals) set.add(c.index);
    return set;
  }

  /** 깨어 있는 포탑 블록 index (검/방패 우선 목표) */
  _activeTurretBlocks() {
    return new Set(this.turrets.filter((t) => t.active && t.alive).map((t) => t.block.index));
  }

  /** 쿨다운이 끝나면 사거리 안 가장 가까운 소인을 aimSec 동안 조준하고 광선을 쏜다 */
  _stepTurret(turret, dtSec) {
    if (!turret.active || !turret.alive || this.isOver) return;
    const { def } = turret;
    if (turret.aim) {
      turret.aimLeft -= dtSec;
      if (turret.aimLeft > READY) return;
      const target = turret.aim;
      turret.aim = null;
      turret.cooldown = def.intervalSec - def.aimSec;
      if (!target.alive || turret.distanceTo(target) > def.range + def.lockLeeway) {
        this._events.push({ type: 'turretMissed', turret });
        return;
      }
      this._events.push({ type: 'turretFired', turret, x: target.x, y: target.y });
      this._damageUnit(target, turret.damage * (target.stats.turretDamageTakenMul ?? 1), turret);
      return;
    }
    turret.cooldown = Math.max(0, turret.cooldown - dtSec);
    if (turret.cooldown > READY) return;
    let best = null;
    let bestDist = def.range;
    for (const u of this.units) {
      const d = u.alive ? turret.distanceTo(u) : Infinity;
      if (d <= bestDist) {
        bestDist = d;
        best = u;
      }
    }
    if (!best) return;
    turret.aim = best;
    turret.aimLeft = def.aimSec;
    this._events.push({ type: 'turretAiming', turret, unit: best, sec: def.aimSec });
  }

  /** 포탑 파괴: 주변 블록 연쇄 피해, 지역 재료 1~2개 */
  _turretDestroyed(block, attacker) {
    const turret = this.turrets.find((t) => t.block === block);
    if (turret) turret.aim = null;
    this._rollDrops(DROPS.turret, block);
    const { radius, damage } = TURRETS[BLOCK_TYPES[block.type].turret].burst;
    this._events.push({ type: 'turretDestroyed', x: block.x, y: block.y, radius });
    for (let y = block.y - radius; y <= block.y + radius; y++) {
      for (let x = block.x - radius; x <= block.x + radius; x++) {
        if (x !== block.x || y !== block.y) this._damageBlock(x, y, damage * this.stage.blockHpMul, attacker);
      }
    }
  }

  // ── 코어 탐지 신호 ────────────────────────────────────

  /** 코어 탐지 반경 (5C [초음파 탐지]로, 6O 남은 코어가 적을 때 넓어진다) */
  get coreHintRadius() {
    return (this.coreShimmer ? CORE_HINT.lastRadius : CORE_HINT.radius) + this.artifactField.coreHintRadiusAdd;
  }

  /** (x, y)에서 탐지 반경 안에 있는, 아직 드러나지 않은 가장 가까운 코어. 없으면 null */
  _hiddenCoreNear(x, y) {
    let best = null;
    let bestD = this.coreHintRadius;
    for (const c of this.cores) {
      const d = Math.hypot(c.x - x, c.y - y);
      if (c.revealed || c.block.hp <= 0 || d > bestD) continue;
      best = c;
      bestD = d;
    }
    return best;
  }

  /** 5C [초음파 탐지]: 부순 블록 근처에 묻힌 유물·포탑이 있으면 한 번 미리 알린다 */
  _buriedHint(block) {
    const R = this.artifactField.buriedHintRadius;
    const found = this._buried.filter((b) => b.hp > 0 && Math.hypot(b.x - block.x, b.y - block.y) <= R);
    if (!found.length) return;
    this._buried = this._buried.filter((b) => b.hp > 0 && !found.includes(b));
    for (const b of found) {
      this._events.push({ type: 'buriedHint', x: b.x, y: b.y, kind: b.type === 'relic' ? 'relic' : 'turret' });
    }
  }

  /** 숨은 코어 근처에서 블록이 부서지면 기억해 둔다 */
  _noteCoreDig(block) {
    if (this._hiddenCoreNear(block.x, block.y)) this._hintFrom = { x: block.x, y: block.y };
  }

  /** everySec마다: 숨은 코어 근처를 부쉈거나 파고 있는 소인이 있으면 그 자리에서 가장 가까운 코어 쪽을 가리키는 신호 */
  _stepCoreHint(dtSec) {
    if (this.isOver || this.cores.length === 0) return;
    this._hintSec += dtSec;
    if (this._hintSec + READY < CORE_HINT.everySec) return;
    this._hintSec -= CORE_HINT.everySec;
    let from = this._hintFrom;
    this._hintFrom = null;
    let core = from && this._hiddenCoreNear(from.x, from.y);
    for (const u of core ? [] : this.units) {
      if (!u.alive || !u.attacking || !u.target) continue;
      core = this._hiddenCoreNear(u.target.x, u.target.y);
      if (!core) continue;
      from = { x: u.target.x, y: u.target.y };
      break;
    }
    if (core) this._events.push({ type: 'coreHint', x: from.x, y: from.y, coreX: core.x, coreY: core.y });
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
        if (u.alive && u.distanceTo(vent) <= radius) this._damageUnit(u, damage * this.stage.monsterDamageMul * this.artifactField.ventDamageMul, null, 'fire');
      }
    }
    this.vents = this.vents.filter((v) => v.leftSec > READY);
  }

  // ── 성장 ─────────────────────────────────────────────

  /** 공격한 소인(또는 그 마법탄)의 무기 숙련도. 심연 영웅은 숙련도를 쌓지 않는다 */
  _trainBy(attacker, kind, amount = 1) {
    if (attacker.isAbyssHero) return;
    this._train(attacker.weapon.id, kind, amount);
  }

  /** 6H 룬 사용 경험치: 그 병종이 든 무기의 룬이 나눠 갖지 않고 모두 같은 양을 얻는다 */
  _useRunes(attacker, kind, mul = 1) {
    if (attacker.isAbyssHero) return;
    const { id } = attacker.weapon;
    this.runeUse[id] = (this.runeUse[id] ?? 0) + RUNE_GROWTH.gain[kind] * mul;
  }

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

  /** 서로 다른 유물 3개를 고르고 각각 등급을 굴린다. 가진 유물도 다시 나온다. 모은 병종의 유물이 더 자주 나오고, 바위 속 유물은 등급이 높다 (7D) */
  _offerRelics(isFree) {
    const rng = this.opening ? this._openingRng : this.rng;
    const stars = relicStarChances(this.stage.number, this.relics.length, isFree && !this.opening);
    this.relicOffer = rollRelics(this.relics, rng, (id) => this._relicMaxed(id), this._relicSkip)
      .map((id) => ({ id, star: pickWeighted(stars, rng) + 1 }));
    this.offerIsFree = isFree;
    this._accumulatorMs = 0;
    this._events.push({ type: 'relicOffered', isFree });
  }

  /** 상한(STAT_LIMITS)에 걸려 한 장 더 얻어도 스탯이 그대로인 병종 전용 유물인지 */
  _relicMaxed(id) {
    const { weapon } = RELICS[id];
    if (!weapon) return false;
    const stats = (relics) => calcUnitStats({
      weapon: WEAPONS[weapon], rarity: 1, masteryLevel: this.mastery.level(weapon), relics, equipment: this.equipment,
      fieldMods: this.fieldMods, artifacts: this.artifacts,
    });
    return JSON.stringify(stats(this.relics)) === JSON.stringify(stats([...this.relics, { id, star: 1 }]));
  }

  _chooseRelic(relicId) {
    const pick = this.relicOffer?.find((r) => r.id === relicId);
    if (!pick) return false;
    this.relics.push(pick);
    this.relicOffer = null;
    this.globals = calcGlobalStats(this);
    this._weights = summonWeights(this.relics);
    this._refreshStats();
    if (this.opening) {
      this.opening = this.opening.now < this.opening.total ? { ...this.opening, now: this.opening.now + 1 } : null;
      if (this.opening) this._offerRelics(true);
    }
    return true;
  }

  _statsFor(weapon, rarity, element = null) {
    return calcUnitStats({
      weapon, rarity, masteryLevel: this.mastery.level(weapon.id), relics: this.relics, equipment: this.equipment,
      fieldMods: this.fieldMods, artifacts: this.artifacts, element,
    });
  }

  _refreshStats() {
    for (const u of this.units) {
      if (!u.alive) continue;
      u.setStats(u.isAbyssHero ? this._abyssHeroStats() : this._statsFor(u.weapon, u.rarity));
    }
  }

  // ── 심연 영웅 소환 (MVP 5C) ───────────────────────────

  /** 소환할 수 있는지: 영웅 정보가 있고, 소환권이 있고, 이 판에 아직 부르지 않았다 */
  canSummonAbyssHero() {
    return !!this.abyssHeroDef && this.summonCharges > 0 && !this.abyssHeroUsed && !this.isOver && !this.isPaused;
  }

  /** 심연 영웅 스탯: 틀 병종 전설 소인(숙련도·유물·장비·아티팩트 포함) × 체급 power */
  _abyssHeroStats() {
    const def = this.abyssHeroDef;
    const weapon = WEAPONS[def.template];
    // 6B: 심연 영웅은 원정 틀 무기 대신 자기 기본 공격 속성(장착 심연 무기, 공허파괴자는 심연)으로 싸운다
    const base = this._statsFor(weapon, RARITIES.length, def.element ?? null);
    const k = def.power;
    return {
      ...base,
      maxHp: base.maxHp * k, blockDamage: base.blockDamage * k, monsterDamage: base.monsterDamage * k, shield: base.shield * k,
      vfxTier: Math.max(base.vfxTier, 4),
    };
  }

  /**
   * 소환권 1개를 쓰고(영구 차감은 씬이 세이브에 반영) 심연 영웅을 부른다.
   * 방금 찍은 집결 핑이 있으면 핑에서 가장 가까운 빈칸, 없으면 덩어리 바깥 원 위에서 내려온다. 소인 상한과 무관
   */
  _summonAbyssHero() {
    if (!this.canSummonAbyssHero()) return false;
    const def = this.abyssHeroDef;
    this.summonCharges -= 1;
    this.abyssHeroUsed = true;
    const spot = this._heroSpot();
    const weapon = WEAPONS[def.template];
    const unit = new Unit({ id: this._nextId++, weapon, rarity: RARITIES.length, stats: this._abyssHeroStats(), x: spot.x, y: spot.y, rng: this.rng });
    unit.isAbyssHero = true;
    unit.heroClass = def.classId;
    unit.heroBody = def.body;
    unit.shield = unit.stats.shield;
    unit.abyssSkills = def.skills.map((sk) => ({ ...sk, leftSec: sk.cooldownSec * 0.5 }));
    this.units.push(unit);
    this.abyssHero = unit;
    this._events.push({ type: 'unitSpawned', unit });
    this._events.push({ type: 'abyssHeroSummoned', unit, x: spot.x, y: spot.y, name: def.className, chargesLeft: this.summonCharges });
    return true;
  }

  /** 소환 자리: 방금 찍은 집결 핑 근처 빈칸(가까운 순) → 없으면 바깥 원 위 */
  _heroSpot() {
    const mid = (this.grid.size - 1) / 2;
    if (this.lastPing) {
      const { x: rx, y: ry } = this.lastPing;
      let best = null;
      let bestD = Infinity;
      for (let y = 0; y < this.grid.size; y++) {
        for (let x = 0; x < this.grid.size; x++) {
          if (!this.grid.isOpen(x, y)) continue;
          const d = Math.hypot(x - rx, y - ry);
          if (d < bestD) {
            bestD = d;
            best = { x, y };
          }
        }
      }
      if (best) return best;
    }
    const angle = this.rng() * Math.PI * 2;
    return { x: mid + Math.cos(angle) * mid, y: mid + Math.sin(angle) * mid };
  }

  /** 6소켓 Q/E: 재사용 대기마다 지금 노리는 몬스터(없으면 블록) 둘레에 광역 타격 */
  _stepAbyssHeroSkills(unit, dtSec) {
    const aim = (unit.foe?.alive && unit.foe) || (unit.target?.hp > 0 && unit.target) || null;
    for (const sk of unit.abyssSkills) {
      sk.leftSec -= dtSec;
      if (sk.leftSec > 0 || !aim) continue;
      const reach = (unit.stats.range || COMBAT.meleeReach) + sk.radius + 1;
      if (unit.distanceTo(aim) > reach + (aim.def?.bodyRadius ?? 0)) continue;
      sk.leftSec = sk.cooldownSec;
      this._events.push({
        type: 'abyssHeroSkill', unitId: unit.id, slot: sk.slot, name: sk.name, gemId: sk.gemId, element: sk.element,
        x: aim.x, y: aim.y, fromX: unit.x, fromY: unit.y, radius: sk.radius,
      });
      this._strongHit = true;
      this._hitElement = sk.element ?? null; // 6B: 스킬 피해는 그 스킬의 속성으로 (화상·감속·보스 피해 등)
      this._damageArea(aim, sk.radius, sk.ratio, unit);
      this._hitElement = null;
      this._strongHit = false;
    }
  }

  // ── 소환과 집결 ──────────────────────────────────────

  _summon(count) {
    if (!this.canSummon(count)) return false;
    this.shards -= this.summonPrice(count);
    for (let i = 0; i < count; i++) this._spawnAtEdge(this._rollWeapon(), this._rollRarity());
    return true;
  }

  _rollWeapon() {
    return WEAPON_LIST[pickWeighted(WEAPON_LIST.map((w) => this._weights[w.id]), this.rng)];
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
    if (this.units.length >= UNIT_CAP) return null;
    const unit = new Unit({
      id: this._nextId++, weapon, rarity, stats: this._statsFor(weapon, rarity), x, y, rng: this.rng,
    });
    unit.shield = unit.stats.shield; // [회전 베기] 소환·합체 보호막
    this.units.push(unit);
    this._events.push({ type: 'unitSpawned', unit });
    return unit;
  }

  // ── 3합체 ────────────────────────────────────────────

  /**
   * 7E-2 살아 있는 소인(심연 영웅 제외)을 병종 × 등급으로 센다. 부를 때마다 새로 세므로 소환·합체·사망이 바로 보인다
   * @returns {{ [weaponId]: [{ rarity, count, merges 지금 할 수 있는 합체 횟수, canMerge }] }} 낮은 등급부터, 0명도 들어 있다
   */
  rarityCounts() {
    const out = {};
    for (const id of Object.keys(WEAPONS)) out[id] = RARITIES.map((r) => ({ rarity: r.level, count: 0, merges: 0, canMerge: false }));
    for (const u of this.units) if (u.alive && !u.isAbyssHero) out[u.weapon.id][u.rarity - 1].count += 1;
    for (const row of Object.values(out).flat()) {
      if (row.rarity >= RARITIES.length) continue; // 가장 높은 등급은 더 합칠 수 없다
      row.merges = Math.floor(row.count / MERGE.count);
      row.canMerge = row.merges > 0;
    }
    return out;
  }

  /** 병종별로 지금 할 수 있는 합체 횟수 (연쇄 합체는 세지 않는다). HUD 버튼용 */
  mergeCounts() {
    return Object.fromEntries(Object.entries(this.rarityCounts()).map(([id, rows]) => [id, rows.reduce((n, r) => n + r.merges, 0)]));
  }

  canMerge(weaponId = null) {
    if (this.isOver || this.isPaused) return false;
    const counts = this.mergeCounts();
    return weaponId ? counts[weaponId] > 0 : Object.values(counts).some((n) => n > 0);
  }

  /**
   * 같은 병종·같은 등급 MERGE.count명 → 한 단계 위 1명. 낮은 등급부터 되는 만큼 반복한다 (연쇄 포함).
   * weaponId가 null이면 모든 병종. 새 소인은 세 명의 가운데에 가장 가까운 자리에서 나온다
   */
  _merge(weaponId) {
    if (!this.canMerge(weaponId)) return false;
    const ids = weaponId ? [weaponId] : Object.keys(WEAPONS);
    for (const id of ids) {
      for (let rarity = 1; rarity < RARITIES.length; rarity++) {
        for (;;) {
          const group = this.units.filter((u) => u.alive && !u.isAbyssHero && u.weapon.id === id && u.rarity === rarity);
          if (group.length < MERGE.count) break;
          // 가장 오래된 소인과 그에게 가장 가까운 소인들을 묶는다
          const [anchor, ...rest] = group.sort((a, b) => a.id - b.id);
          const picked = [anchor, ...rest.sort((a, b) => anchor.distanceTo(a) - anchor.distanceTo(b)).slice(0, MERGE.count - 1)];
          const cx = picked.reduce((s, u) => s + u.x, 0) / picked.length;
          const cy = picked.reduce((s, u) => s + u.y, 0) / picked.length;
          const spot = [...picked].sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0];
          for (const u of picked) {
            this._release(u);
            u.hp = 0;
          }
          this.units = this.units.filter((u) => !picked.includes(u));
          const unit = this._spawn(WEAPONS[id], rarity + 1, spot.x, spot.y);
          unit.cell = { ...spot.cell };
          this._events.push({
            type: 'unitsMerged', unit, rarity: rarity + 1, weaponId: id,
            from: picked.map((u) => ({ id: u.id, x: u.x, y: u.y })), x: spot.x, y: spot.y,
          });
        }
      }
    }
    return true;
  }

  /**
   * 6W 일회성 집결: 지금 살아 있는 소인만 (x, y)로 한 번 부른다. 다시 부르면 새 자리로 덮어쓴다.
   * 풀리는 조건은 core/rally.js. 소인마다 따로 갖는 값이라 나중에 나온 소인은 끌려가지 않는다
   */
  issueOneShotRally(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    const clamp = (v) => Math.min(this.grid.size - 1, Math.max(0, v));
    const target = { x: clamp(x), y: clamp(y) };
    this.lastPing = { ...target, leftSec: RALLY.holdSec };
    const called = this.units.filter((u) => u.alive);
    for (const unit of called) {
      this._release(unit);
      orderRally(unit, target);
    }
    this._events.push({ type: 'rallyPing', ...target, count: called.length });
    return true;
  }

  /** 6W [집결] 버튼: (x, y)에서 가장 가까운 보스 → 드러난 코어 → (x, y) */
  _rallyCall({ x, y }) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    const nearest = (list) => list.reduce((best, p) => (!best || Math.hypot(p.x - x, p.y - y) < Math.hypot(best.x - x, best.y - y) ? p : best), null);
    const cores = () => [...this.grid.exposed].map((i) => this.grid.blocks[i]).filter((b) => b?.type === 'core');
    const spot = nearest(this.bosses) ?? nearest(cores()) ?? { x, y };
    return this.issueOneShotRally(spot.x, spot.y);
  }
}

/** [한기] 같은 페널티 보정을 relief 비율만큼 덜어 낸다 (1에서 벗어난 몫을 줄인다) */
function relieve(mods, relief) {
  if (!(relief > 0)) return mods;
  return Object.fromEntries(Object.entries(mods).map(([k, v]) => [k, typeof v === 'number' && k.endsWith('Mul') ? 1 + (v - 1) * (1 - relief) : v]));
}

/** 점 p와 목록 중 가장 가까운 점까지의 거리 */
function minDist(p, list) {
  return Math.min(...list.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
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
