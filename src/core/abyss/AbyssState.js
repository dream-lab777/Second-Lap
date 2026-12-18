// 심연 탐사 한 판의 상태. 50ms 고정 틱으로 진행하고, 연출은 events에 쌓아 view가 꺼내 쓴다
import { createRng, pickWeighted } from '../rng.js';
import { TICK_MS } from '../../data/balance.js';
import {
  ABYSS_MAP, ABYSS_HERO, ABYSS_COMBAT, ABYSS_SCALING, ABYSS_DROPS, ABYSS_TILES,
} from '../../data/abyssBalance.js';
import { ABYSS_CLASSES } from '../../data/abyssClasses.js';
import { ABYSS_MONSTERS, ABYSS_SPAWN, ABYSS_BOSSES } from '../../data/abyssMonsters.js';
import { ACTIVE_GEM_IDS, COMMON_SUPPORT_IDS, RARE_SUPPORT_IDS, SKILL_BOARD } from '../../data/abyssSkills.js';
import { AbyssMap, TILE_CODES as T, tileDef, isGateRow, arenaOf, FOG } from './AbyssMap.js';
import { buildSkills } from './abyssSkillEngine.js';
import {
  heroStats, addExp, actOfDepth, actInfo, actStartDepth, recordDepth, recordActCleared, refreshUnlockedClasses,
  applyAbyssHubCommand, allocateStat,
} from './abyssProfile.js';
import { AbyssCommandType } from './abyssCommands.js';

const DT = TICK_MS / 1000;
const len = (x, y) => Math.hypot(x, y);
const norm = (x, y) => {
  const l = len(x, y);
  return l > 1e-6 ? [x / l, y / l] : [0, 0];
};
const angleDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** 깊이 비례 강화 배율 (150m 너머는 50m마다 추가로 곱한다) */
export function depthScale(perMeter, y) {
  const S = ABYSS_SCALING;
  const beyond = y >= S.beyondFrom ? S.beyondMul ** (Math.floor((y - S.beyondFrom) / S.beyondEvery) + 1) : 1;
  return (1 + y * perMeter) * beyond;
}

export class AbyssState {
  /**
   * @param profile 세이브의 abyss 기록 (복사해서 쓴다. 판 동안 경험치·기록이 여기에 쌓인다)
   * @param seed 지형 시드
   * @param startAct 출격 체크포인트 Act (1부터, profile.checkpointAct 이하)
   */
  constructor({ profile, seed, startAct = 1 }) {
    this.profile = structuredClone(profile);
    this.seed = seed >>> 0;
    this.rng = createRng((this.seed ^ 0x5bd1e995) >>> 0);
    this.map = new AbyssMap(this.seed);
    this.startAct = Math.max(1, Math.min(startAct, this.profile.checkpointAct));
    const startDepth = actStartDepth(this.startAct);
    for (let g = ABYSS_MAP.bossEvery; g <= startDepth; g += ABYSS_MAP.bossEvery) this.map.openGate(g);
    const sx = ABYSS_MAP.startX;
    const sy = this.startAct > 1 ? startDepth + 2 : 1;
    if (this.startAct > 1) this.map.clearArea(sx, sy, 1, 1);

    this.timeMs = 0;
    this.events = [];
    this.monsters = [];
    this.projectiles = [];
    this.pending = []; // 늦게 터지는 타격 { atMs, run }
    this.nextUid = 1;
    this.spawnedChunks = new Set();
    this.bossGates = new Set(); // 보스를 이미 부른 관문
    this.boss = null;
    this.outcome = null; // 'returned' | 'dead'
    this.loot = { materials: {}, essence: 0, gems: [] };
    this.runStats = { kills: 0, blocks: 0, maxDepth: Math.floor(sy), levels: 0 };

    this.input = { mx: 0, my: 0, ax: 0, ay: 1, attack: false, skills: [], dash: false };
    this._refreshStats();
    this.hero = {
      x: sx, y: sy, prevX: sx, prevY: sy, radius: ABYSS_HERO.radius,
      hp: this.stats.maxHp, maxHp: this.stats.maxHp, shield: 0,
      facing: 1, attackCdMs: 0, dashCdMs: 0, dashMs: 0, dashVx: 0, dashVy: 0, invulnMs: 0,
      slowMs: 0, slowMul: 1, skillCd: { q: 0, e: 0 }, moving: false,
    };
    this.act = actOfDepth(sy);
    this._spawnNear();
    this.map.updateVision(this.hero.x, this.hero.y, this.stats.vision);
  }

  /** 스탯·스킬을 프로필로 다시 계산한다 (스탯 배분·레벨업 뒤) */
  _refreshStats() {
    this.stats = heroStats(this.profile);
    this.classDef = ABYSS_CLASSES[this.profile.currentClass];
    const built = buildSkills(this.profile.skillBoard.sockets, this.profile.gems, this.classDef, this.stats);
    this.skills = { q: built.q, e: built.e };
    this.links = built.links;
    if (this.hero) {
      const ratio = this.hero.hp / this.hero.maxHp;
      this.hero.maxHp = this.stats.maxHp;
      this.hero.hp = Math.max(1, Math.round(this.stats.maxHp * ratio));
    }
  }

  get depth() {
    return Math.max(0, Math.floor(this.hero.y));
  }

  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  // ── 입력 ──────────────────────────────────────────────

  applyCommand(cmd) {
    if (this.outcome) return { ok: false, reason: '탐사가 끝났습니다' };
    const inp = this.input;
    switch (cmd.type) {
      case AbyssCommandType.MOVE: {
        const l = len(cmd.dx, cmd.dy);
        const k = l > 1 ? 1 / l : 1;
        inp.mx = (cmd.dx || 0) * k;
        inp.my = (cmd.dy || 0) * k;
        return { ok: true };
      }
      case AbyssCommandType.AIM: {
        const [ax, ay] = norm(cmd.dx || 0, cmd.dy || 0);
        if (ax || ay) [inp.ax, inp.ay] = [ax, ay];
        return { ok: true };
      }
      case AbyssCommandType.ATTACK:
        inp.attack = !!cmd.held;
        return { ok: true };
      case AbyssCommandType.SKILL:
        if (cmd.slot !== 'q' && cmd.slot !== 'e') return { ok: false, reason: '없는 스킬 칸' };
        inp.skills.push(cmd.slot);
        return { ok: true };
      case AbyssCommandType.DASH:
        inp.dash = true;
        return { ok: true };
      case AbyssCommandType.RETURN:
        this.outcome = 'returned';
        this.events.push({ type: 'runEnd', outcome: 'returned' });
        return { ok: true };
      case AbyssCommandType.ALLOCATE: {
        const r = applyAbyssHubCommand(this.profile, allocateStat(cmd.stat, cmd.amount));
        if (!r.ok) return r;
        this.profile = r.profile;
        this._refreshStats();
        return { ok: true };
      }
      default:
        return { ok: false, reason: '알 수 없는 명령' };
    }
  }

  // ── 틱 ────────────────────────────────────────────────

  /** 실제 경과 시간(ms)을 받아 고정 틱 단위로 진행 */
  update(deltaMs) {
    if (this.outcome) return;
    this._accumulatorMs = (this._accumulatorMs ?? 0) + deltaMs;
    while (this._accumulatorMs >= TICK_MS && !this.outcome) {
      this._accumulatorMs -= TICK_MS;
      this.tick();
    }
  }

  /** view 보간 비율 (0~1) */
  get tickAlpha() {
    return this.outcome ? 1 : (this._accumulatorMs ?? 0) / TICK_MS;
  }

  tick() {
    if (this.outcome) return;
    this.timeMs += TICK_MS;
    const h = this.hero;
    h.prevX = h.x;
    h.prevY = h.y;
    for (const m of this.monsters) {
      m.prevX = m.x;
      m.prevY = m.y;
    }
    for (const p of this.projectiles) {
      p.prevX = p.x;
      p.prevY = p.y;
    }
    h.attackCdMs -= TICK_MS;
    h.dashCdMs -= TICK_MS;
    h.invulnMs -= TICK_MS;
    h.skillCd.q -= TICK_MS;
    h.skillCd.e -= TICK_MS;
    if (h.slowMs > 0 && (h.slowMs -= TICK_MS) <= 0) h.slowMul = 1;

    this._moveHero();
    this._afterMove();
    this._castQueued();
    this._basicAttack();
    this._updateMonsters();
    this._updateProjectiles();
    this._runPending();
    if (h.hp <= 0 && !this.outcome) {
      this.outcome = 'dead';
      this.events.push({ type: 'heroDied', x: h.x, y: h.y });
      this.events.push({ type: 'runEnd', outcome: 'dead' });
    }
  }

  _moveHero() {
    const h = this.hero;
    const inp = this.input;
    if (inp.dash) {
      inp.dash = false;
      if (h.dashCdMs <= 0) {
        let [dx, dy] = norm(inp.mx, inp.my);
        if (!dx && !dy) [dx, dy] = [inp.ax, inp.ay];
        const D = ABYSS_HERO.dash;
        const v = D.distance / (D.durationMs / 1000);
        h.dashVx = dx * v;
        h.dashVy = dy * v;
        h.dashMs = D.durationMs;
        h.dashCdMs = D.cooldownMs;
        h.invulnMs = Math.max(h.invulnMs, D.invulnMs);
        this.events.push({ type: 'dash', x: h.x, y: h.y, dx, dy });
      }
    }
    let vx;
    let vy;
    if (h.dashMs > 0) {
      h.dashMs -= TICK_MS;
      vx = h.dashVx;
      vy = h.dashVy;
    } else {
      const speed = this.stats.moveSpeed * h.slowMul;
      vx = inp.mx * speed;
      vy = inp.my * speed;
    }
    h.moving = vx !== 0 || vy !== 0;
    const blocked = this._moveCircle(h, vx * DT, vy * DT, false);
    h.blocked = blocked;
    if (inp.mx) h.facing = inp.mx > 0 ? 1 : -1;
    else if (inp.ax) h.facing = inp.ax > 0 ? 1 : -1;
  }

  _afterMove() {
    const h = this.hero;
    const depth = this.depth;
    if (depth > this.runStats.maxDepth) this.runStats.maxDepth = depth;
    recordDepth(this.profile, depth);
    const act = actOfDepth(depth);
    if (act !== this.act) {
      this.act = act;
      this.events.push({ type: 'actChanged', act, name: actInfo(act).name });
    }
    this.map.updateVision(h.x, h.y, this.stats.vision);
    this._spawnNear();
    this._checkArena();
  }

  // ── 충돌 ──────────────────────────────────────────────

  /** 원이 막힌 타일과 겹치는지 (타일은 정수 좌표가 중심인 1×1 칸) */
  _hitsSolid(x, y, r) {
    for (let ty = Math.round(y - r); ty <= Math.round(y + r); ty++) {
      for (let tx = Math.round(x - r); tx <= Math.round(x + r); tx++) {
        if (!this.map.isSolid(tx, ty)) continue;
        const nx = Math.max(tx - 0.5, Math.min(x, tx + 0.5));
        const ny = Math.max(ty - 0.5, Math.min(y, ty + 0.5));
        if ((x - nx) ** 2 + (y - ny) ** 2 < r * r - 1e-6) return true;
      }
    }
    return false;
  }

  /** 축마다 따로 움직여 벽을 따라 미끄러진다. phase면 벽을 무시한다 */
  _moveCircle(ent, dx, dy, phase) {
    const blocked = { x: false, y: false };
    if (phase) {
      ent.x = Math.max(0, Math.min(this.map.width - 1, ent.x + dx));
      ent.y = Math.max(0, ent.y + dy);
      return blocked;
    }
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.25));
    for (let s = 0; s < steps; s++) {
      if (dx && !this._hitsSolid(ent.x + dx / steps, ent.y, ent.radius)) ent.x += dx / steps;
      else if (dx) blocked.x = true;
      if (dy && !this._hitsSolid(ent.x, ent.y + dy / steps, ent.radius)) ent.y += dy / steps;
      else if (dy) blocked.y = true;
    }
    return blocked;
  }

  // ── 기본 공격과 채굴 ──────────────────────────────────

  /** 지금 캘 타일: 벽에 밀고 있는 쪽, 아니면 공격을 누르고 있을 때 조준한 쪽 */
  _mineTarget() {
    const h = this.hero;
    const inp = this.input;
    let dir = null;
    if (inp.attack) dir = [inp.ax, inp.ay];
    else if ((inp.mx || inp.my) && (h.blocked?.x || h.blocked?.y)) dir = norm(inp.mx, inp.my);
    if (!dir) return null;
    const reach = ABYSS_COMBAT.mineReach;
    for (const k of [0.6, 0.9, reach]) {
      const tx = Math.round(h.x + dir[0] * k);
      const ty = Math.round(h.y + dir[1] * k);
      if (this.map.isSolid(tx, ty)) return this.map.isBreakable(tx, ty) ? { x: tx, y: ty } : null;
    }
    // 대각선으로 밀 때는 더 많이 밀고 있는 축의 타일
    const ax = Math.abs(dir[0]) >= Math.abs(dir[1]);
    const tx = Math.round(h.x + (ax ? Math.sign(dir[0]) : 0));
    const ty = Math.round(h.y + (ax ? 0 : Math.sign(dir[1])));
    return this.map.isBreakable(tx, ty) ? { x: tx, y: ty } : null;
  }

  _nearestMonster(x, y, range, visibleOnly = true) {
    let best = null;
    let bestD = Infinity;
    for (const m of this.monsters) {
      const d = len(m.x - x, m.y - y) - m.radius;
      if (d > range || d >= bestD) continue;
      if (visibleOnly && this.map.fogAt(Math.round(m.x), Math.round(m.y)) !== FOG.VISIBLE) continue;
      best = m;
      bestD = d;
    }
    return best;
  }

  _basicAttack() {
    const h = this.hero;
    if (h.attackCdMs > 0 || h.dashMs > 0) return;
    const basic = this.classDef.basic;
    const target = this._nearestMonster(h.x, h.y, basic.reach + ABYSS_COMBAT.autoTargetBonus);
    const tile = target ? null : this._mineTarget();
    if (!target && !tile) return;
    h.attackCdMs = this.stats.attackIntervalMs;
    const tx = target ? target.x : tile.x;
    const ty = target ? target.y : tile.y;
    const angle = Math.atan2(ty - h.y, tx - h.x);
    if (Math.cos(angle) !== 0) h.facing = Math.cos(angle) > 0 ? 1 : -1;
    const dmg = this.stats.atk * basic.damageMul;
    const mine = this.stats.mining * basic.damageMul;
    this.events.push({ type: 'heroAttack', kind: basic.kind, classId: this.classDef.id, x: h.x, y: h.y, tx, ty, angle, reach: basic.reach, arc: basic.arc ?? 0, element: basic.element });

    if (basic.kind === 'bolt') {
      this._spawnHeroProjectile({
        x: h.x, y: h.y, angle, speed: basic.speed, range: basic.reach + 0.5, damage: dmg, blockDamage: mine,
        pierce: 0, explodeRadius: 0, chain: 0, element: basic.element, gemId: 'basic', radius: 0.3,
      });
      return;
    }
    if (basic.kind === 'quake') {
      const cx = target ? Math.round(target.x) : tile.x;
      const cy = target ? Math.round(target.y) : tile.y;
      for (const m of [...this.monsters]) {
        if (len(m.x - cx, m.y - cy) <= basic.blockRadius + 0.6 + m.radius) this._hitMonster(m, dmg, h.x, h.y);
      }
      for (let y = cy - basic.blockRadius; y <= cy + basic.blockRadius; y++) {
        for (let x = cx - basic.blockRadius; x <= cx + basic.blockRadius; x++) this._hitTile(x, y, mine);
      }
      this.events.push({ type: 'quake', x: cx, y: cy, radius: basic.blockRadius + 0.5, element: basic.element });
      return;
    }
    // 근접: 조준 방향 부채꼴 안의 적을 모두, 없으면 타일 하나
    if (target) {
      const half = ((basic.arc ?? 90) * Math.PI) / 360;
      for (const m of [...this.monsters]) {
        const d = len(m.x - h.x, m.y - h.y) - m.radius;
        if (d > basic.reach) continue;
        if (m !== target && angleDiff(Math.atan2(m.y - h.y, m.x - h.x), angle) > half) continue;
        this._hitMonster(m, dmg, h.x, h.y);
      }
    } else {
      this._hitTile(tile.x, tile.y, mine);
    }
  }

  // ── 피해와 보상 ───────────────────────────────────────

  _gainExp(amount, x, y) {
    const value = Math.max(1, Math.round(amount * this.stats.expGainMul));
    const levels = addExp(this.profile, value);
    this.events.push({ type: 'expGain', amount: value, x, y });
    if (levels > 0) {
      this.runStats.levels += levels;
      this.events.push({ type: 'levelUp', level: this.profile.level, points: this.profile.statPoints });
      this.hero.hp = this.hero.maxHp; // 레벨업하면 체력이 가득 찬다
    }
  }

  /** 타일에 채굴 피해. 부서지면 경험치와 광맥 드롭 */
  _hitTile(x, y, amount) {
    const r = this.map.damage(x, y, amount);
    if (!r) return null;
    this.events.push({ type: r.broken ? 'tileBroken' : 'tileHit', x, y, code: r.code, amount });
    if (!r.broken) return r;
    const def = tileDef(r.code);
    this.runStats.blocks += 1;
    this.profile.classProgress.blocks += 1;
    this._gainExp(def.exp * depthScale(ABYSS_SCALING.monsterExpPerMeter, y), x, y);
    if (def.vein) this._veinDrops(x, y);
    this._checkUnlocks();
    return r;
  }

  _veinDrops(x, y) {
    const D = ABYSS_DROPS.vein;
    const rng = this.rng;
    if (y >= ABYSS_DROPS.rareFromDepth && rng() < ABYSS_DROPS.rareVeinChance) this._dropGem(pick(RARE_SUPPORT_IDS, rng), x, y);
    else if (rng() < D.supportGem) this._dropGem(pick(COMMON_SUPPORT_IDS, rng), x, y);
    if (rng() < D.activeGem) this._dropGem(pick(ACTIVE_GEM_IDS, rng), x, y);
    if (rng() < D.material) this._dropMaterial(actInfo(actOfDepth(y)).material, 1, x, y);
    if (rng() < D.essence.chance) this._dropEssence(D.essence.amount, x, y);
  }

  _dropGem(id, x, y) {
    this.loot.gems.push(id);
    this.events.push({ type: 'loot', kind: 'gem', id, x, y });
  }

  _dropMaterial(id, count, x, y) {
    this.loot.materials[id] = (this.loot.materials[id] || 0) + count;
    this.events.push({ type: 'loot', kind: 'material', id, count, x, y });
  }

  _dropEssence(amount, x, y) {
    this.loot.essence += amount;
    this.events.push({ type: 'loot', kind: 'essence', count: amount, x, y });
  }

  _hitMonster(m, amount, fromX, fromY, opts = {}) {
    if (m.dead) return;
    const dmg = Math.max(1, Math.round(amount));
    m.hp -= dmg;
    m.flashMs = 120;
    m.awake = true;
    if (opts.slow) {
      m.slowMul = opts.slow.mul;
      m.slowMs = opts.slow.ms;
    }
    // 살짝 밀려난다 (보스는 안 밀린다)
    if (!m.boss) {
      const [kx, ky] = norm(m.x - fromX, m.y - fromY);
      this._moveCircle(m, kx * 0.12, ky * 0.12, m.def.phase);
    }
    this.events.push({ type: 'monsterHit', uid: m.uid, x: m.x, y: m.y, amount: dmg, fromX, fromY, element: opts.element, boss: !!m.boss });
    if (m.hp <= 0) this._killMonster(m);
  }

  _killMonster(m) {
    m.dead = true;
    this.monsters = this.monsters.filter((o) => o !== m);
    this.runStats.kills += 1;
    this.profile.classProgress.kills += 1;
    this.events.push({ type: 'monsterDied', uid: m.uid, id: m.id, x: m.x, y: m.y, boss: !!m.boss });
    this._gainExp(m.exp, m.x, m.y);
    if (m.boss) this._bossDown(m);
    else {
      const D = ABYSS_DROPS.monster;
      const rng = this.rng;
      if (rng() < D.material) this._dropMaterial(actInfo(actOfDepth(m.y)).material, 1, m.x, m.y);
      if (rng() < D.essence.chance) this._dropEssence(D.essence.amount, m.x, m.y);
      if (rng() < D.supportGem) this._dropGem(pick(COMMON_SUPPORT_IDS, rng), m.x, m.y);
    }
    this._checkUnlocks();
  }

  _bossDown(m) {
    const def = m.def;
    const act = m.act;
    this.boss = null;
    this.map.openGate(m.gateY);
    recordActCleared(this.profile, act);
    this._dropEssence(def.essence, m.x, m.y);
    // 처음 잡으면 정해진 희귀 룬, 이후에는 희귀 룬 무작위
    const owned = this.profile.gems.some((g) => g.id === def.rareRune) || this.loot.gems.includes(def.rareRune);
    this._dropGem(owned ? pick(RARE_SUPPORT_IDS, this.rng) : def.rareRune, m.x, m.y);
    for (const mat of def.materials) this._dropMaterial(mat.id, mat.count, m.x, m.y);
    this.events.push({ type: 'bossDown', id: def.id, name: def.name, act, x: m.x, y: m.y });
    this.events.push({ type: 'gateOpen', y: m.gateY });
  }

  _checkUnlocks() {
    for (const id of refreshUnlockedClasses(this.profile)) {
      this.events.push({ type: 'classUnlocked', id, name: ABYSS_CLASSES[id].name });
    }
  }

  /** 영웅이 맞는다. 무적이면 무시하고 보호막이 먼저 깎인다 */
  _hurtHero(amount, x, y, slow) {
    const h = this.hero;
    if (h.invulnMs > 0 || this.outcome) return false;
    let dmg = Math.max(1, Math.round(amount));
    const absorbed = Math.min(h.shield, dmg);
    h.shield -= absorbed;
    dmg -= absorbed;
    h.hp -= dmg;
    h.invulnMs = ABYSS_HERO.hitInvulnMs;
    if (slow) {
      h.slowMul = slow.mul;
      h.slowMs = slow.ms;
    }
    this.events.push({ type: 'heroHit', amount: dmg, absorbed, x: h.x, y: h.y, fromX: x, fromY: y });
    return true;
  }

  // ── 스킬 ──────────────────────────────────────────────

  _castQueued() {
    const queue = this.input.skills;
    this.input.skills = [];
    for (const slot of queue) this._cast(slot);
  }

  _cast(slot) {
    const h = this.hero;
    const skill = this.skills[slot];
    if (!skill) {
      this.events.push({ type: 'skillEmpty', slot });
      return;
    }
    if (h.skillCd[slot] > 0) return;
    h.skillCd[slot] = skill.cooldownMs;
    this.profile.classProgress.skillCasts += 1;
    if (skill.shield) {
      h.shield = Math.max(h.shield, Math.round(h.maxHp * skill.shield));
      this.events.push({ type: 'shield', x: h.x, y: h.y, amount: h.shield });
    }
    this._doCast(skill, 1);
    if (skill.echo) this.pending.push({ atMs: this.timeMs + SKILL_BOARD.echoDelayMs, run: () => this._doCast(skill, skill.echo, true) });
    this._checkUnlocks();
  }

  _doCast(skill, mul, echo = false) {
    const h = this.hero;
    const angle = Math.atan2(this.input.ay, this.input.ax);
    const dmg = skill.damage * mul;
    const mine = skill.blockDamage * mul;
    const hit = { element: skill.element, slow: skill.slow };
    this.events.push({
      type: 'skillCast', slot: skill.slot, gemId: skill.gemId, name: skill.name, runeword: skill.runeword, shape: skill.shape,
      x: h.x, y: h.y, angle, range: skill.range, arc: skill.arc, radius: skill.radius, element: skill.element, sound: skill.sound, echo,
    });
    if (skill.shape === 'projectile') {
      const n = skill.projectiles;
      const spread = 0.21; // 약 12°
      for (let i = 0; i < n; i++) {
        this._spawnHeroProjectile({
          x: h.x, y: h.y, angle: angle + (i - (n - 1) / 2) * spread, speed: skill.speed, range: skill.range,
          damage: dmg, blockDamage: mine, pierce: skill.pierce, explodeRadius: skill.explodeRadius, chain: skill.chain,
          element: skill.element, gemId: skill.runeword ?? skill.gemId, radius: 0.35, slow: skill.slow,
        });
      }
      return;
    }
    if (skill.shape === 'cone') {
      const half = (skill.arc * Math.PI) / 360;
      const inCone = (x, y, extra = 0) => len(x - h.x, y - h.y) <= skill.range + extra && (len(x - h.x, y - h.y) < 0.5 || angleDiff(Math.atan2(y - h.y, x - h.x), angle) <= half);
      for (const m of [...this.monsters]) if (inCone(m.x, m.y, m.radius)) this._hitWithChain(m, dmg, hit, skill.chain);
      this._hitTilesWhere(h.x, h.y, skill.range + skill.blockRadius, (x, y) => inCone(x, y, skill.blockRadius), mine);
      return;
    }
    // circle·spin: 영웅 둘레
    const hits = skill.shape === 'spin' ? skill.hits : 1;
    for (let i = 0; i < hits; i++) {
      const run = () => {
        for (const m of [...this.monsters]) {
          if (len(m.x - h.x, m.y - h.y) <= skill.radius + m.radius) this._hitWithChain(m, dmg, hit, skill.chain);
        }
        this._hitTilesWhere(h.x, h.y, skill.radius + skill.blockRadius, () => true, mine);
        if (i > 0) this.events.push({ type: 'spinHit', x: h.x, y: h.y, radius: skill.radius, element: skill.element });
      };
      if (i === 0) run();
      else this.pending.push({ atMs: this.timeMs + i * skill.hitGapMs, run });
    }
  }

  _hitTilesWhere(cx, cy, radius, test, amount) {
    if (amount <= 0) return;
    const r = Math.ceil(radius);
    for (let y = Math.max(0, Math.round(cy) - r); y <= Math.round(cy) + r; y++) {
      for (let x = Math.round(cx) - r; x <= Math.round(cx) + r; x++) {
        if (len(x - cx, y - cy) > radius || !test(x, y)) continue;
        this._hitTile(x, y, amount);
      }
    }
  }

  /** 맞히고 연쇄 튕김. 이미 맞은 적은 건너뛴다 */
  _hitWithChain(first, dmg, hit, chain) {
    const hitSet = new Set([first]);
    this._hitMonster(first, dmg, this.hero.x, this.hero.y, hit);
    let from = first;
    for (let c = 0; c < chain; c++) {
      const next = this.monsters
        .filter((m) => !hitSet.has(m) && len(m.x - from.x, m.y - from.y) <= 3.5)
        .sort((a, b) => len(a.x - from.x, a.y - from.y) - len(b.x - from.x, b.y - from.y))[0];
      if (!next) break;
      hitSet.add(next);
      this.events.push({ type: 'chain', fromX: from.x, fromY: from.y, x: next.x, y: next.y, element: hit.element });
      this._hitMonster(next, dmg * 0.8, from.x, from.y, hit);
      from = next;
    }
  }

  _explode(x, y, radius, dmg, mine, element, skip) {
    this.events.push({ type: 'explosion', x, y, radius, element });
    for (const m of [...this.monsters]) {
      if (m === skip) continue;
      if (len(m.x - x, m.y - y) <= radius + m.radius) this._hitMonster(m, dmg * 0.7, x, y, { element });
    }
    this._hitTilesWhere(x, y, radius, () => true, mine * 0.6);
  }

  // ── 투사체 ────────────────────────────────────────────

  _spawnHeroProjectile(o) {
    this.projectiles.push({
      uid: this.nextUid++, owner: 'hero', x: o.x, y: o.y, prevX: o.x, prevY: o.y,
      vx: Math.cos(o.angle) * o.speed, vy: Math.sin(o.angle) * o.speed, left: o.range,
      damage: o.damage, blockDamage: o.blockDamage, pierce: o.pierce, explodeRadius: o.explodeRadius,
      chain: o.chain, element: o.element, gemId: o.gemId, radius: o.radius, slow: o.slow, hitSet: new Set(),
    });
  }

  _updateProjectiles() {
    const keep = [];
    for (const p of this.projectiles) {
      const steps = Math.max(1, Math.ceil((len(p.vx, p.vy) * DT) / 0.3));
      let alive = true;
      for (let s = 0; s < steps && alive; s++) {
        p.x += (p.vx * DT) / steps;
        p.y += (p.vy * DT) / steps;
        p.left -= (len(p.vx, p.vy) * DT) / steps;
        alive = p.owner === 'hero' ? this._stepHeroProjectile(p) : this._stepMonsterProjectile(p);
        if (alive && p.left <= 0) {
          if (p.owner === 'hero' && p.explodeRadius > 0) this._explode(p.x, p.y, p.explodeRadius, p.damage, p.blockDamage, p.element);
          alive = false;
        }
      }
      if (alive) keep.push(p);
      else this.events.push({ type: 'projectileEnd', uid: p.uid, x: p.x, y: p.y, owner: p.owner, element: p.element });
    }
    this.projectiles = keep;
  }

  _stepHeroProjectile(p) {
    const tx = Math.round(p.x);
    const ty = Math.round(p.y);
    if (this.map.isSolid(tx, ty)) {
      this._hitTile(tx, ty, p.blockDamage);
      if (p.explodeRadius > 0) this._explode(p.x, p.y, p.explodeRadius, p.damage, p.blockDamage, p.element);
      return false;
    }
    for (const m of this.monsters) {
      if (p.hitSet.has(m) || len(m.x - p.x, m.y - p.y) > m.radius + p.radius) continue;
      p.hitSet.add(m);
      this._hitWithChain(m, p.damage, { element: p.element, slow: p.slow }, p.chain);
      if (p.pierce > 0) {
        p.pierce -= 1;
        continue;
      }
      if (p.explodeRadius > 0) this._explode(p.x, p.y, p.explodeRadius, p.damage, p.blockDamage, p.element, m);
      return false;
    }
    return true;
  }

  _stepMonsterProjectile(p) {
    if (this.map.isSolid(Math.round(p.x), Math.round(p.y))) return false;
    const h = this.hero;
    if (len(h.x - p.x, h.y - p.y) <= h.radius + ABYSS_COMBAT.projectileHitRadius * 0.6) {
      this._hurtHero(p.damage, p.x, p.y, p.slow);
      return false;
    }
    return true;
  }

  // ── 몬스터 ────────────────────────────────────────────

  /** 영웅 주변 청크에 처음 다가갈 때 몬스터를 배치한다 (청크 난수라 순서와 무관) */
  _spawnNear() {
    const c = Math.floor(this.hero.y / ABYSS_MAP.chunkRows);
    for (const i of [c - 1, c, c + 1]) {
      if (i < 0 || this.spawnedChunks.has(i)) continue;
      this.spawnedChunks.add(i);
      this._spawnChunk(i);
    }
  }

  _spawnChunk(index) {
    const chunk = this.map.chunk(index);
    const rng = chunk.rng;
    const mid = (index + 0.5) * ABYSS_MAP.chunkRows;
    const count = Math.min(ABYSS_SPAWN.max, Math.floor(ABYSS_SPAWN.base + ABYSS_SPAWN.perMeter * mid));
    const cells = this.map.emptyCells(index).filter((p) => p.y >= ABYSS_MAP.surfaceRows + 2
      && arenaOf(p.y) === null && !isGateRow(p.y)
      && len(p.x - this.hero.x, p.y - this.hero.y) >= ABYSS_SPAWN.minDistanceFromStart);
    for (let n = 0; n < count && cells.length; n++) {
      const cell = cells.splice(Math.floor(rng() * cells.length), 1)[0];
      const pool = Object.values(ABYSS_MONSTERS).filter((d) => cell.y >= d.depth[0] && (d.depth[1] === null || cell.y < d.depth[1]));
      if (!pool.length) continue;
      const def = pool[pickWeighted(pool.map((d) => d.weight), rng)];
      this._addMonster(def, cell.x, cell.y);
    }
  }

  _addMonster(def, x, y, extra = {}) {
    const hpMul = depthScale(ABYSS_SCALING.monsterHpPerMeter, y);
    const m = {
      uid: this.nextUid++, id: def.id, def, x, y, prevX: x, prevY: y, radius: 0.36,
      hp: Math.round(def.hp * hpMul), maxHp: Math.round(def.hp * hpMul),
      damage: def.damage * depthScale(ABYSS_SCALING.monsterDamagePerMeter, y),
      exp: def.exp * depthScale(ABYSS_SCALING.monsterExpPerMeter, y),
      attackCdMs: 600 + Math.floor(this.rng() * 600), slowMs: 0, slowMul: 1, awake: false, facing: 1, flashMs: 0, digMs: 0,
      ...extra,
    };
    this.monsters.push(m);
    return m;
  }

  _checkArena() {
    const h = this.hero;
    const gate = arenaOf(Math.floor(h.y));
    if (gate === null || this.bossGates.has(gate) || this.map.openGates.has(gate)) return;
    // 입구 줄을 지나 방 안으로 들어왔을 때
    if (h.y < gate - ABYSS_MAP.arenaRows + 1.5) return;
    this.bossGates.add(gate);
    const act = gate / ABYSS_MAP.bossEvery;
    const info = actInfo(act);
    const def = ABYSS_BOSSES[info.boss];
    const extraActs = Math.max(0, act - Object.keys(ABYSS_BOSSES).length);
    const mul = ABYSS_SCALING.beyondMul ** extraActs;
    const by = gate - Math.floor(ABYSS_MAP.arenaRows / 2) + 1;
    this.boss = this._addMonster(def, Math.floor(this.map.width / 2), by, {
      boss: true, act, gateY: gate, radius: def.radius, awake: true,
      hp: Math.round(def.hp * mul), maxHp: Math.round(def.hp * mul), damage: def.damage * mul, exp: def.exp * mul,
      slamMs: def.slam.everyMs, summonMs: def.summon.everyMs,
    });
    this.events.push({ type: 'bossSpawn', id: def.id, name: def.name, act, x: this.boss.x, y: this.boss.y });
  }

  _updateMonsters() {
    const h = this.hero;
    for (const m of [...this.monsters]) {
      if (m.dead) continue;
      if (Math.abs(m.y - h.y) > 22) continue; // 멀리 있는 몬스터는 쉰다
      m.flashMs -= TICK_MS;
      m.attackCdMs -= TICK_MS;
      if (m.slowMs > 0 && (m.slowMs -= TICK_MS) <= 0) m.slowMul = 1;
      const dx = h.x - m.x;
      const dy = h.y - m.y;
      const dist = len(dx, dy);
      if (!m.awake && dist <= ABYSS_COMBAT.monsterAggro && this.map.fogAt(Math.round(m.x), Math.round(m.y)) === FOG.VISIBLE) m.awake = true;
      if (!m.awake) continue;
      if (m.boss) this._bossActions(m, dist);
      if (m.dead) continue;
      const def = m.def;
      const [nx, ny] = norm(dx, dy);
      if (nx) m.facing = nx > 0 ? 1 : -1;
      const reach = ABYSS_COMBAT.monsterMeleeReach + m.radius + h.radius - 0.36;
      if (def.attack === 'ranged' && dist <= def.range) {
        if (m.attackCdMs <= 0) {
          m.attackCdMs = def.attackMs;
          this.projectiles.push({
            uid: this.nextUid++, owner: 'monster', id: def.id, x: m.x, y: m.y, prevX: m.x, prevY: m.y,
            vx: nx * def.projSpeed, vy: ny * def.projSpeed, left: def.range + 1, damage: m.damage, radius: 0.25,
            slow: def.slowOnHit ?? null, element: def.id,
          });
          this.events.push({ type: 'monsterShoot', uid: m.uid, id: def.id, x: m.x, y: m.y });
        }
        // 너무 가까우면 살짝 물러난다
        if (dist < def.range * 0.5) this._moveCircle(m, -nx * def.speed * m.slowMul * DT * 0.6, -ny * def.speed * m.slowMul * DT * 0.6, def.phase);
        continue;
      }
      if (dist <= reach) {
        if (m.attackCdMs <= 0) {
          m.attackCdMs = def.attackMs;
          this.events.push({ type: 'monsterAttack', uid: m.uid, x: m.x, y: m.y, tx: h.x, ty: h.y });
          this._hurtHero(m.damage, m.x, m.y, def.slowOnHit);
        }
        continue;
      }
      const step = def.speed * m.slowMul * DT;
      const blocked = this._moveCircle(m, nx * step, ny * step, def.phase);
      // 땅을 파는 몬스터는 막히면 앞 타일을 판다 (관문·벽은 못 판다)
      if (def.digs && (blocked.x || blocked.y)) {
        m.digMs -= TICK_MS;
        if (m.digMs <= 0) {
          m.digMs = 700;
          const ax = Math.abs(nx) >= Math.abs(ny);
          const tx = Math.round(m.x + (ax ? Math.sign(nx) : 0));
          const ty = Math.round(m.y + (ax ? 0 : Math.sign(ny)));
          if (this.map.isBreakable(tx, ty) && arenaOf(ty) === null) {
            this.map.set(tx, ty, T.empty);
            this.events.push({ type: 'monsterDig', x: tx, y: ty });
          }
        }
      }
    }
  }

  _bossActions(m, dist) {
    const def = m.def;
    m.slamMs -= TICK_MS;
    m.summonMs -= TICK_MS;
    if (m.slamMs <= 0) {
      m.slamMs = def.slam.everyMs;
      const x = this.hero.x;
      const y = this.hero.y;
      const radius = def.slam.radius;
      const ms = ABYSS_COMBAT.bossTelegraphMs;
      this.events.push({ type: 'bossTelegraph', x, y, radius, ms });
      this.pending.push({
        atMs: this.timeMs + ms,
        run: () => {
          if (m.dead) return;
          this.events.push({ type: 'bossSlam', x, y, radius });
          if (len(this.hero.x - x, this.hero.y - y) <= radius) this._hurtHero(m.damage * def.slam.damageMul, x, y);
        },
      });
    }
    if (m.summonMs <= 0) {
      m.summonMs = def.summon.everyMs;
      for (let i = 0; i < def.summon.count; i++) {
        const addDef = ABYSS_MONSTERS[pick(def.summon.adds, this.rng)];
        const a = (i / def.summon.count) * Math.PI * 2 + this.rng();
        const x = Math.round(m.x + Math.cos(a) * 2);
        const y = Math.round(m.y + Math.sin(a) * 2);
        if (this.map.isSolid(x, y)) continue;
        const add = this._addMonster(addDef, x, y, { awake: true });
        this.events.push({ type: 'summon', uid: add.uid, x, y });
      }
    }
  }

  _runPending() {
    const due = this.pending.filter((p) => p.atMs <= this.timeMs);
    if (!due.length) return;
    this.pending = this.pending.filter((p) => p.atMs > this.timeMs);
    for (const p of due) p.run();
  }

  // ── 결과 ──────────────────────────────────────────────

  /** 판 결과. abyssProfile.settleRun()에 profile과 함께 넘긴다 */
  summary() {
    return {
      outcome: this.outcome, loot: this.loot, maxDepth: this.runStats.maxDepth,
      kills: this.runStats.kills, blocks: this.runStats.blocks, levels: this.runStats.levels,
    };
  }

  /** HUD용 스킬 칸 상태 */
  skillSlots() {
    const h = this.hero;
    const slot = (key) => {
      const s = this.skills[key];
      return s ? { key, name: s.name, gemId: s.gemId, runeword: s.runeword, cdMs: Math.max(0, h.skillCd[key]), maxMs: s.cooldownMs } : { key, name: null };
    };
    return [slot('q'), slot('e'), { key: 'dash', name: '대시', cdMs: Math.max(0, h.dashCdMs), maxMs: ABYSS_HERO.dash.cooldownMs }];
  }
}

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

export { ABYSS_TILES };
