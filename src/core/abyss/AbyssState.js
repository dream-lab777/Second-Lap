// 심연 탐사 한 판의 상태. 50ms 고정 틱으로 진행하고, 연출은 events에 쌓아 view가 꺼내 쓴다
import { ABYSS_ACTS } from '../../data/abyssStages.js';
import { createRng, pickWeighted } from '../rng.js';
import { TICK_MS } from '../../data/balance.js';
import {
  ABYSS_MAP, ABYSS_HERO, ABYSS_COMBAT, ABYSS_SCALING, ABYSS_DROPS, ABYSS_TILES,
  ABYSS_INTERACT, ABYSS_CHESTS, ABYSS_MERCHANT, ABYSS_PORTAL, ABYSS_PATHING, ABYSS_EQUIP_DROPS, ABYSS_CONTROL,
  ABYSS_GEM_TIERS, ABYSS_LEVEL, ABYSS_PERK_LEVELS, ABYSS_BASIC_MINING,
} from '../../data/abyssBalance.js';
import { ABYSS_CLASSES } from '../../data/abyssClasses.js';
import { HARM_KINDS } from '../../data/armors.js';
import {
  ABYSS_MONSTERS, ABYSS_SPAWN, ABYSS_BOSSES, ABYSS_HIDDEN_BOSSES, ABYSS_HIDDEN_BOSS_IDS, ABYSS_HIDDEN_BOSS_RULES,
} from '../../data/abyssMonsters.js';
import {
  ABYSS_GEMS, ACTIVE_GEM_IDS, COMMON_SUPPORT_IDS, RARE_SUPPORT_IDS, SKILL_BOARD, ABYSS_SKILL_LIMITS,
  ACTIVE_6A_IDS, COMMON_SUPPORT_6A_IDS, RARE_SUPPORT_6A_IDS, ALL_ACTIVE_IDS, ALL_COMMON_SUPPORT_IDS, ALL_RARE_SUPPORT_IDS,
} from '../../data/abyssSkills.js';
import { ABYSS_CONSUMABLES, ABYSS_EQUIP_SLOT_IDS } from '../../data/abyssEquipment.js';
import { DPS_ABYSS, DPS_STACK } from '../../data/dpsChallenge.js';
import { boulderCells, stackCells } from '../dpsChallenge.js';
import { ABYSS_CAMP, ABYSS_WARP } from '../../data/abyssCamp.js';
import { AbyssMap, campAt, CAMP_GATE, TILE_CODES as T, tileDef, isGateRow, arenaOf, FOG } from './AbyssMap.js';
import { REFUGE_KINDS, chooseRefuge, smithStock, talkRefuge } from './abyssRefuge.js';
import { GATE_KEY } from '../../data/abyssRefuge.js';
import { ABYSS_VILLAGES, CRACK_ECHO, floorOf, KEEPER_SHOP, LORE_TABLETS, SCHOLAR_LESSON, SECRET_CHEST, VILLAGE_LAYOUT, SPRING_BLESSINGS } from '../../data/abyssVillages.js';
import { CRACK_CLUES, LORE_LOGS, LORE_IDS, NPC_NAMES, SCHOLAR_LINES, VILLAGE_STORY, secretFoundId, secretGiftId } from '../../data/abyssStory.js';
import { SKILL_RUNEWORDS } from '../../data/abyssSkills.js';
import { ABYSS_SHARE_KEYS, DamageTally } from '../damageShare.js';
import { DimensionArena } from './DimensionArena.js';
import { bossFields, stepBoss, stepHazards, cooldownMul, resistBurst } from './abyssBosses.js';
import { burnHero, stepDisguise, stepHeroTraits, stepTraits, traitFields, wakeMimic } from './abyssTraits.js';
import { buildSkills } from './abyssSkillEngine.js';
import { withEssenceBonus } from '../codexProgress.js';
import {
  castClone, castOrbit, stepSummons, castFlicker, castLightning, castMeteor, stepFields, pullAround, shatterAt,
} from './abyssSkillActions.js';
import {
  heroStats, addExp, actOfDepth, actInfo, warpDepths, recordDepth, recordActCleared, refreshUnlockedClasses,
  applyAbyssHubCommand, addGem, useGems, autoCastOn, milestonesBetween, chestNpcRateMul, portalRateMul, AbyssHubCommandType,
} from './abyssProfile.js';
import { GEM_GROWTH } from '../../data/growth.js';
import { RUNES } from '../../data/runes.js';
import { abyssMythicTable, isMythicBase, mythicGear, rollMythic } from '../mythicForge.js';
import { MYTHIC_RARITY } from '../../data/mythic.js';
import { rollAbyssEquipment, addEquipment, dismantleValue, rollTier, equipmentName } from './abyssEquipment.js';
import { AbyssCommandType } from './abyssCommands.js';
import { calculateCaptureChance } from './abyssProfile.js';
import { rollAbyssToExpedition } from '../crossDrops.js';
import { BOSS_PET_IDS, addSummonCharge, bossCaptureChance, bossPity, recordBossKill, recordCapture } from './abyssPets.js';
import { buildPets, stepPets, tauntTarget, hurtPet, warpToHero } from './AbyssPet.js';
import { ABYSS_SUMMON_CHARGES, ABYSS_PET_AI } from '../../data/abyssPets.js';
import {
  normalizeElement, flatDamageMul, rockMineMul, strongTargetMul, pierceShield, countHit, burnOf, chillOf, iceShieldOf,
  FIRE_BURST, ICE_SHIELD, LIGHTNING_ARC,
} from '../elementEffects.js';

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

/** 6B 심연 속성의 '강적': 보스·히든 보스·제자리 구조물(반사 수정 같은 포탑류) */
const isStrong = (m) => !!(m.boss || m.hidden || m.def?.stationary);

export class AbyssState {
  /**
   * 6Y: 언제나 0m 입구 캠프에서 시작한다. 깊은 곳은 캠프의 차원문(WARP)으로 간다
   * @param profile 세이브의 abyss 기록 (복사해서 쓴다. 판 동안 경험치·기록이 여기에 쌓인다)
   * @param seed 지형 시드
   * @param aimMode PC 조준 방식 'facing'(마지막 이동 방향) | 'mouse'(AIM 명령 방향) (6F)
   */
  /** @param challenge 6Z 딜 측정기 (core/dpsChallenge.js DpsMeter). 주면 지도 대신 거암이 있는 석실에서 시작한다 */
  constructor({ profile, seed, aimMode = 'mouse', challenge = null }) {
    this.profile = structuredClone(profile);
    this.seed = seed >>> 0;
    this.challenge = challenge;
    this.tally = new DamageTally(ABYSS_SHARE_KEYS); // 7E-1 결과 창 딜 기여도: 평타·Q·E·펫
    this.rng = createRng((this.seed ^ 0x5bd1e995) >>> 0);
    const p = this.profile;
    this.map = new AbyssMap(this.seed, {
      chestRateMul: chestNpcRateMul(p), portalRateMul: portalRateMul(p), portals: p.rebirthCount >= ABYSS_PORTAL.minRebirths,
      reach: Math.max(p.bestDepth, p.classProgress.maxDepth),
    });
    const sx = ABYSS_MAP.startX;
    const sy = ABYSS_CAMP.y;

    this.timeMs = 0;
    this.elementHits = {}; // 6B: 속성별 적중 수 (화염 소폭발·빙결 보호막 주기)
    this.iceShieldReadyMs = 0;
    this.events = [];
    this.monsters = [];
    this.projectiles = [];
    this.pending = []; // 늦게 터지는 타격 { atMs, run }
    this.nextUid = 1;
    this.spawnedChunks = new Set();
    this.bossGates = new Set(); // 보스를 이미 부른 관문
    this.bossWarned = new Set(); // 권장 레벨을 알려 준 관문
    this.doorHints = new Set(); // 보스방 입구 방향을 알려 준 관문
    this.boss = null;
    this.outcome = null; // 'returned' | 'dead'
    // equipment: 이번 판에 얻은 장비 uid (얻는 순간 영구 가방에 들어가 죽어도 지킨다)
    // gems: [{ id, tier }], runes: 원정 룬 [{ id, tier }], gear: 원정 장비 (둘 다 죽어도 지킨다, 6H)
    this.loot = { materials: {}, essence: 0, gems: [], equipment: [], runes: [], gear: [], banked: {} };
    this.gemUse = {}; // 6H 아직 젬에 넣지 않은 사용 경험치 { uid: 양 } (틱마다 한 번에 넣는다)
    this.wardMs = 0; // 6H [암반 가호] 다음 보호막까지
    this.reviveUsed = false; // 6H [불굴]

    this.runStats = { kills: 0, blocks: 0, maxDepth: Math.floor(sy), levels: 0, chests: 0, hiddenBossKills: 0 };
    // 5C: 이번 판에 잡은 펫 [{ id, first, level, levelUp }]과 얻은 소환권 수 (둘 다 바로 영구 기록에 들어가 죽어도 지킨다)
    this.captures = [];
    this.summonChargesGained = 0;
    this.pets = [];
    this.pulseMs = 0;
    this.pulseMarks = []; // 초음파 펄스로 드러난 위치 { kind, x, y, leftMs }
    // 5B: 지도 위 상자·상인·포탈, 상점, 소모품 효과, 정수 장부, 차원 아레나
    this.objects = [];
    this.shop = null; // 열린 상점 { id } — 열려 있는 동안 틱이 멈춘다
    this.buffs = { visionAdd: 0, miningMul: 1 };
    this.blessing = null; // 6M 치유의 샘 축복 id (이번 탐사 동안)
    this.village = null; // 6M 지금 들어와 있는 마을 key (7G: 되풀이되는 안식처는 beyond-320처럼)
    this.trialShards = 0; // 7G 장로에게 받은 시련의 조각 (scene이 딜 측정 기록에 더한다)
    this.taught = false; // 7G 이번 탐사에서 학자의 가르침을 받았는지
    this.gateKeys = 0; // 8A 봉인된 석문 열쇠 (이번 탐사에서만)
    this.needle = null; // 8A 나침반 제단이 알려 준 다음 깨진 틈 { key, no, from, to, side }
    this.coreBought = false; // 7G 이번 탐사에서 암시장 적핵을 샀는지
    this.gateArmed = true; // 차원문 창이 저절로 열릴 수 있는지 (한 번 열면 멀어져야 다시)
    this.villagesSeen = new Set(); // 이번 판에 들른 마을
    // 상점 결제 장부: 이번 판 정수(loot.essence)를 먼저 쓰고 모자라면 보유 정수(profile.essence)를 쓴다
    this.ledger = { spentRunEssence: 0, spentProfileEssence: 0, purchases: [] };
    this.dimension = null;
    this.hazards = []; // 보스 장판 { kind: lava|web|trail|beam, x, y, leftMs, … } (6G: abyssBosses.js stepHazards)
    this.portalCdMs = 0;
    // 6A: 소환물(분신·톱날), 영웅 쪽 장판(운석 화염), 자동 영창 멈춤(창이 열렸을 때)과 차원 이동 직후 대기
    this.summons = [];
    this.fields = [];
    this.autoCastHeld = false;
    this.warpMs = 0;

    this.input = { mx: 0, my: 0, ax: 0, ay: 1, aimDist: 0, attack: false, skills: [], dash: false };
    // 6F: 'facing'이면 스킬·대시·공격이 마지막 이동 방향(facingDir)으로, 'mouse'면 조준 명령 방향으로 나간다
    this.aimMode = aimMode;
    this.facingDir = [0, 1];
    this.facingNext = null; // 대각선에서 한 키만 뗀 직후 { dir, ms }: 잠깐 기다렸다가 바꾼다
    /** 5B 핫픽스: 지금 스냅된 채굴 대상 칸 { tx, ty } | null (뷰가 조준 브래킷으로 그린다) */
    this.miningTarget = null;
    this._refreshStats();
    this.hero = {
      x: sx, y: sy, prevX: sx, prevY: sy, radius: ABYSS_HERO.radius,
      hp: this.stats.maxHp, maxHp: this.stats.maxHp, shield: 0,
      facing: 1, attackCdMs: 0, dashCdMs: 0, dashMs: 0, dashVx: 0, dashVy: 0, invulnMs: 0,
      slowMs: 0, slowMul: 1, skillCd: { q: 0, e: 0 }, moving: false,
      haste: { stacks: 0, ms: 0, per: 0 }, // 6A 섬광 쇄도 가속 중첩
    };
    this.act = actOfDepth(sy);
    if (challenge) this._enterChallenge();
    this.pets = buildPets(this);
    if (!challenge) this._spawnNear();
    this.map.updateVision(this.hero.x, this.hero.y, this.stats.vision);
  }

  /** 스탯·스킬을 프로필로 다시 계산한다 (스탯 배분·레벨업 뒤) */
  _refreshStats() {
    const bless = SPRING_BLESSINGS[this.blessing]?.mods ?? {};
    this.stats = heroStats(this.profile, { ...this.buffs, ...bless, miningMul: this.buffs.miningMul * (bless.miningMul ?? 1) });
    this.classDef = ABYSS_CLASSES[this.profile.currentClass];
    const built = buildSkills(this.profile.skillBoard.sockets, this.profile.gems, this.classDef, this.stats);
    // 5C 서리 정령 동행: Q/E 재사용 대기 감소
    const cdMul = this.stats.skillCooldownMul ?? 1;
    const art = this.weaponArt();
    const withCd = (sk) => (sk ? { ...sk, cooldownMs: Math.round(sk.cooldownMs * cdMul), art: sk.weapon ? art : null } : sk);
    this.skills = { q: withCd(built.q), e: withCd(built.e) };
    this.links = built.links;
    if (this.hero) {
      const ratio = this.hero.hp / this.hero.maxHp;
      this.hero.maxHp = this.stats.maxHp;
      this.hero.hp = Math.max(1, Math.round(this.stats.maxHp * ratio));
      this.pets = buildPets(this); // 동행 칸이 바뀌었을 수도 있다
    }
  }

  /**
   * 6A [무기] 스킬이 빌려 쓸 장착 무기 외형 { base, tier }. 미장착이면 직업 기본 무기 { base: null, tier: 0 }
   */
  weaponArt() {
    const eq = this.profile.equipment;
    const item = eq?.weapon != null ? eq.inventory.find((it) => it.uid === eq.weapon) : null;
    return item ? { base: item.base, tier: item.tier } : { base: null, tier: 0 };
  }

  /** 지금 깊이(m). 차원 아레나 안에서는 들어간 포탈의 깊이 */
  get depth() {
    if (this.dimension) return this.dimension.depth;
    return Math.max(0, Math.floor(this.hero.y));
  }

  /** 대시 재사용 대기 (6H 회차 특성 [질풍 발놀림] 반영) */
  get dashCooldownMs() {
    return ABYSS_HERO.dash.cooldownMs * (this.stats.dashCooldownMul ?? 1);
  }

  /** 지금 층 (6M, 1층 = 10m) */
  get floor() {
    return floorOf(this.depth);
  }

  /** 상점에서 쓸 수 있는 정수 = 이번 판 정수 + 보유 정수 */
  get availableEssence() {
    return Math.max(0, this.loot.essence) + Math.max(0, this.profile.essence);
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
        this._turnTo(inp.mx, inp.my);
        return { ok: true };
      }
      case AbyssCommandType.AIM: {
        const [ax, ay] = norm(cmd.dx || 0, cmd.dy || 0);
        if (ax || ay) [inp.ax, inp.ay] = [ax, ay];
        // 6B: 마우스 조준은 커서까지 거리도 받아 커서가 가리키는 인접 블록을 먼저 캔다 (이동 방향 조준은 0)
        inp.aimDist = cmd.cursor ? len(cmd.dx || 0, cmd.dy || 0) : 0;
        if (!cmd.cursor && (ax || ay)) this._turnTo(ax, ay);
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
      case AbyssCommandType.HOLD_AUTO_CAST:
        // 6A 자동 영창 멈춤: 지도·Tab 창이 열려 있는 동안
        this.autoCastHeld = !!cmd.held;
        return { ok: true };
      case AbyssCommandType.RETURN:
        this.outcome = 'returned';
        this.events.push({ type: 'runEnd', outcome: 'returned' });
        return { ok: true };
      case AbyssCommandType.EQUIP_ABYSS_ITEM:
      case AbyssCommandType.AUTO_EQUIP_ABYSS:
      case AbyssCommandType.UNEQUIP_ABYSS_ITEM:
      case AbyssCommandType.DISMANTLE_ABYSS_ITEM:
      case AbyssCommandType.TOGGLE_LOCK_ABYSS_ITEM:
      case AbyssCommandType.EQUIP_ABYSS_PET:
      case AbyssCommandType.UNEQUIP_ABYSS_PET:
      case AbyssCommandType.SOCKET:
      case AbyssCommandType.UNSOCKET:
      case AbyssCommandType.UNSOCKET_ALL:
      case AbyssCommandType.SWAP_ABYSS_SOCKETS:
      case AbyssCommandType.MERGE_GEM:
      case AbyssCommandType.BULK_MERGE_GEMS:
      case AbyssCommandType.CHOOSE_PERK:
      case AbyssCommandType.TOGGLE_AUTO_CAST:
      case AbyssCommandType.SELECT_PRESET: {
        const r = applyAbyssHubCommand(this.profile, { ...cmd, type: AbyssHubCommandType[cmd.type] });
        if (!r.ok) return r;
        this.profile = r.profile;
        this._refreshStats();
        if ([AbyssCommandType.EQUIP_ABYSS_PET, AbyssCommandType.UNEQUIP_ABYSS_PET, AbyssCommandType.SELECT_PRESET].includes(cmd.type)) {
          this.map.updateVision(this.hero.x, this.hero.y, this.stats.vision);
        }
        this._announceRunewords(r.discovered);
        return { ok: true, gained: r.gained, locked: r.locked, gem: r.gem, merged: r.merged, perk: r.perk, discovered: r.discovered, on: r.on, missing: r.missing, slots: r.slots };
      }
      case AbyssCommandType.CHOOSE_BLESSING:
        return this._bless(cmd.id);
      case AbyssCommandType.CHOOSE_REFUGE:
        return chooseRefuge(this, cmd.id, (o, pages, extra) => this._say(o, pages, extra));
      case AbyssCommandType.INTERACT:
        return this._interact();
      case AbyssCommandType.WARP:
        return this._warp(cmd.depth);
      case AbyssCommandType.ENTER_PORTAL: {
        const o = this.nearbyInteractable();
        if (!o || o.kind !== 'portal') return { ok: false, reason: '가까운 차원 포탈이 없습니다' };
        this._enterDimension(o);
        return { ok: true, kind: 'portal' };
      }
      case AbyssCommandType.BUY:
        return this._buy(cmd.index);
      case AbyssCommandType.CLOSE_SHOP:
        if (!this.shop) return { ok: false, reason: '열린 상점이 없습니다' };
        this.shop = null;
        this.events.push({ type: 'shopClose' });
        return { ok: true };
      default:
        return { ok: false, reason: '알 수 없는 명령' };
    }
  }

  // ── 틱 ────────────────────────────────────────────────

  /** 실제 경과 시간(ms)을 받아 고정 틱 단위로 진행 */
  update(deltaMs) {
    if (this.outcome || this.shop) return; // 상점이 열려 있으면 탐사 틱을 멈춘다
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
    if (this.outcome || this.shop) return;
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
    this.portalCdMs -= TICK_MS;
    this.warpMs -= TICK_MS;
    if (h.slowMs > 0 && (h.slowMs -= TICK_MS) <= 0) h.slowMul = 1;
    if (h.haste.ms > 0 && (h.haste.ms -= TICK_MS) <= 0) h.haste.stacks = 0;

    this._moveHero();
    this._afterMove();
    this._updateMiningTarget();
    this._castQueued();
    this._autoCast();
    this._basicAttack();
    stepPets(this);
    stepSummons(this);
    this._stepPulse();
    this._updateMonsters();
    this._guardVillage();
    this._updateProjectiles();
    this._runPending();
    stepHazards(this);
    stepFields(this);
    this._stepWard();
    stepHeroTraits(this);
    this._flushGemUse();
    if (this.challenge?.step(TICK_MS)) {
      this.outcome = 'measured';
      this.events.push({ type: 'challengeEnd' });
      return;
    }
    if (h.hp <= 0 && !this.outcome) {
      this.outcome = 'dead';
      this.events.push({ type: 'heroDied', x: h.x, y: h.y });
      this.events.push({ type: 'runEnd', outcome: 'dead' });
    }
  }

  /** 6F: 바라보는 방향을 바꾼다. 대각선 → 그 한쪽 축으로 바뀔 때는 키를 떼는 중일 수 있어 facingGraceMs만큼 기다린다 */
  _turnTo(mx, my) {
    this.facingNext = null;
    const [x, y] = norm(mx, my);
    if (!x && !y) return;
    const [fx, fy] = this.facingDir;
    const letGo = fx && fy && ((!x && Math.sign(y) === Math.sign(fy)) || (!y && Math.sign(x) === Math.sign(fx)));
    if (letGo) this.facingNext = { dir: [x, y], ms: ABYSS_CONTROL.facingGraceMs };
    else this.facingDir = [x, y];
  }

  /** 스킬·대시·바닥 화살표가 따르는 방향 */
  get aimDir() {
    return this.aimMode === 'facing' ? this.facingDir : [this.input.ax, this.input.ay];
  }

  /** 채굴·펫이 따르는 방향. 마우스로 직접 누르고 있으면 조준 방식과 상관없이 커서 쪽 (붓질 채굴) */
  get workDir() {
    const inp = this.input;
    return inp.attack && inp.aimDist > 0 ? [inp.ax, inp.ay] : this.aimDir;
  }

  _moveHero() {
    const h = this.hero;
    const inp = this.input;
    if (this.facingNext && (this.facingNext.ms -= TICK_MS) <= 0) {
      this.facingDir = this.facingNext.dir;
      this.facingNext = null;
    }
    if (inp.dash) {
      inp.dash = false;
      if (h.dashCdMs <= 0) {
        let [dx, dy] = norm(inp.mx, inp.my);
        if (!dx && !dy) [dx, dy] = this.aimDir;
        const D = ABYSS_HERO.dash;
        const v = D.distance / (D.durationMs / 1000);
        h.dashVx = dx * v;
        h.dashVy = dy * v;
        h.dashMs = D.durationMs;
        h.dashCdMs = this.dashCooldownMs;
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
      const speed = this.stats.moveSpeed * h.slowMul * this._hasteMul();
      // 6B: 입력 그대로 360° 자유 이동 (대각선은 _moveCircle이 벽을 타고 미끄러지게 한다). 입력이 없으면 즉시 정지
      vx = inp.mx * speed;
      vy = inp.my * speed;
      this._cornerSlip(vx, vy, speed);
    }
    h.moving = vx !== 0 || vy !== 0;
    const blocked = this._moveCircle(h, vx * DT, vy * DT, false);
    h.blocked = blocked;
    if (inp.mx) h.facing = inp.mx > 0 ? 1 : -1;
    else if (this.workDir[0]) h.facing = this.workDir[0] > 0 ? 1 : -1;
  }

  /**
   * 6B 코너 슬립: 정면이 막혔는데, 몸이 바로 옆(수직 방향) 열린 칸 쪽으로 조금 걸쳐 있으면
   * 그 칸 중심 쪽으로 가볍게 비켜 준다. 정면이 열려 있거나 넓은 곳에서는 아무것도 하지 않는다
   */
  _cornerSlip(vx, vy, speed) {
    if (!vx && !vy) return;
    const h = this.hero;
    const C = ABYSS_CONTROL;
    const alongX = Math.abs(vx) >= Math.abs(vy);
    const dir = Math.sign(alongX ? vx : vy);
    const probe = C.cornerProbe * dir;
    if (!(alongX ? this._hitsSolid(h.x + probe, h.y, h.radius) : this._hitsSolid(h.x, h.y + probe, h.radius))) return;
    const perp = alongX ? h.y : h.x;
    const minor = alongX ? vy : vx;
    const ahead = Math.round(alongX ? h.x : h.y) + dir;
    let best = null;
    for (const lane of [Math.round(perp), Math.round(perp) + Math.sign(perp - Math.round(perp) || 1), Math.round(perp) - Math.sign(perp - Math.round(perp) || 1)]) {
      const off = lane - perp;
      if (Math.abs(off) < 1e-3 || Math.abs(off) > C.cornerSlipMax) continue;
      if (minor && Math.sign(minor) !== Math.sign(off)) continue; // 반대쪽으로 꺾는 중이면 끼어들지 않는다
      const open = alongX ? !this.map.isSolid(ahead, lane) && !this.map.isSolid(Math.round(h.x), lane)
        : !this.map.isSolid(lane, ahead) && !this.map.isSolid(lane, Math.round(h.y));
      if (open && (!best || Math.abs(off) < Math.abs(best))) best = off;
    }
    if (best == null) return;
    const step = Math.sign(best) * Math.min(Math.abs(best), speed * C.cornerSlipMul * DT);
    if (alongX) this._moveCircle(h, 0, step, false);
    else this._moveCircle(h, step, 0, false);
  }

  _afterMove() {
    const h = this.hero;
    this._touchChests();
    if (this.dimension) return; // 차원 아레나: 깊이·Act·몬스터 배치는 본 지도에서만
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
    this._checkVillage();
    this._checkWarpGate();
    this._checkArena();
    this._warnBossAhead();
    this._hintArenaDoor();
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
      ent.y = Math.max(0, ent.y + dy);
      const { left, right } = this.map.boundsOf(ent.y);
      ent.x = Math.max(left, Math.min(right, ent.x + dx));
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

  /** 채굴 의도 방향: 공격을 누르고 있으면 조준(마우스 커서) 쪽, 아니면 벽에 밀고 있는 이동 쪽 */
  _mineIntent() {
    const inp = this.input;
    if (inp.attack) return { dir: this.workDir, aimed: true };
    // 6B: 벽에 밀고 있는지는 '막힘' 대신 정면 칸과 몸 사이 틈(mineContact)으로 본다 (자유 이동이라 살짝 미끄러져도 놓치지 않게)
    if (inp.mx || inp.my) return { dir: norm(inp.mx, inp.my), aimed: false };
    return null;
  }

  /**
   * 의도 방향에서 캘 1칸 앞 암반.
   * - 마우스(커서 거리가 있음): 커서가 가리키는 인접 블록이 손이 닿으면 그 블록, 아니면 조준선 위 첫 암반 (붓질 채굴)
   * - 이동 방향·[공격] 버튼: 주축 바로 옆 칸, 조준이면 조준선 위 칸도 본다
   */
  _snapMineTile(dir, aimed) {
    const h = this.hero;
    const cx = Math.round(h.x);
    const cy = Math.round(h.y);
    const reach = ABYSS_COMBAT.mineReach;
    const solidAt = (x, y) => (this.map.isSolid(x, y) ? (this.map.isBreakable(x, y) ? { tx: x, ty: y } : false) : null);
    const dist = this.input.aimDist;
    if (aimed && dist > 0) {
      const x = Math.round(h.x + dir[0] * dist);
      const y = Math.round(h.y + dir[1] * dist);
      if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) === 1 && len(x - h.x, y - h.y) <= reach + 0.45) {
        const hit = solidAt(x, y);
        if (hit) return hit;
      }
      for (const k of [0.6, 0.9, reach]) {
        const hit = solidAt(Math.round(h.x + dir[0] * k), Math.round(h.y + dir[1] * k));
        if (hit !== null) return hit || null;
      }
      return null;
    }
    const majorX = Math.abs(dir[0]) >= Math.abs(dir[1]);
    const tx = cx + (majorX ? Math.sign(dir[0]) : 0);
    const ty = cy + (majorX ? 0 : Math.sign(dir[1]));
    const front = solidAt(tx, ty);
    if (!aimed) {
      const gap = Math.abs(majorX ? tx - h.x : ty - h.y) - 0.5 - h.radius;
      return front && gap <= ABYSS_CONTROL.mineContact ? front : null;
    }
    if (front !== null) return front || null;
    for (const k of [0.6, 0.9, reach]) {
      const hit = solidAt(Math.round(h.x + dir[0] * k), Math.round(h.y + dir[1] * k));
      if (hit !== null) return hit || null;
    }
    return null;
  }

  /**
   * 채굴 대상 (6B): 방향을 틀면 곧바로 그쪽 암반으로 넘어간다.
   * 단 새 후보가 지금 대상보다 mineHysteresisDeg 이상 더 정면이 아니면(45° 대각선 경계 등) 지금 대상을 유지해 떨리지 않게 한다.
   * 뷰는 this.miningTarget을 읽어 조준 브래킷을 그린다
   */
  _updateMiningTarget() {
    const intent = this._mineIntent();
    if (!intent || this.hero.dashMs > 0) {
      this.miningTarget = null;
      return;
    }
    const h = this.hero;
    const next = this._snapMineTile(intent.dir, intent.aimed);
    const cur = this.miningTarget;
    if (next && cur && (next.tx !== cur.tx || next.ty !== cur.ty) && this.map.isBreakable(cur.tx, cur.ty)
      && len(cur.tx - h.x, cur.ty - h.y) <= ABYSS_CONTROL.mineKeepReach) {
      const angle = Math.atan2(intent.dir[1], intent.dir[0]);
      const toCur = angleDiff(angle, Math.atan2(cur.ty - h.y, cur.tx - h.x));
      const toNext = angleDiff(angle, Math.atan2(next.ty - h.y, next.tx - h.x));
      if (toCur <= toNext + (ABYSS_CONTROL.mineHysteresisDeg * Math.PI) / 180) return;
    }
    this.miningTarget = next;
  }

  _nearestMonster(x, y, range, visibleOnly = true) {
    let best = null;
    let bestD = Infinity;
    for (const m of this.monsters) {
      if (m.disguised) continue; // 7G 상자로 위장한 미믹은 저절로 노리지 않는다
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
    const mt = target ? null : this.miningTarget;
    const tile = mt ? { x: mt.tx, y: mt.ty } : null;
    if (!target && !tile) return;
    h.attackCdMs = this.stats.attackIntervalMs / this._hasteMul();
    const tx = target ? target.x : tile.x;
    const ty = target ? target.y : tile.y;
    const angle = Math.atan2(ty - h.y, tx - h.x);
    if (Math.cos(angle) !== 0) h.facing = Math.cos(angle) > 0 ? 1 : -1;
    const dmg = this.stats.atk * basic.damageMul;
    const mine = this.stats.mining * basic.damageMul;
    const element = this.stats.basicElement; // 6B: 장착 무기 속성 (공허파괴자는 심연 고정)
    this.events.push({ type: 'heroAttack', kind: basic.kind, classId: this.classDef.id, x: h.x, y: h.y, tx, ty, angle, reach: basic.reach, arc: basic.arc ?? 0, element });

    if (basic.kind === 'bolt') {
      this._spawnHeroProjectile({
        x: h.x, y: h.y, angle, speed: basic.speed, range: basic.reach + 0.5, damage: dmg, blockDamage: mine,
        pierce: 0, explodeRadius: 0, chain: 0, element, gemId: 'basic', radius: 0.3,
      });
      return;
    }
    if (basic.kind === 'quake') {
      const cx = target ? Math.round(target.x) : tile.x;
      const cy = target ? Math.round(target.y) : tile.y;
      for (const m of [...this.monsters]) {
        if (len(m.x - cx, m.y - cy) <= basic.blockRadius + 0.6 + m.radius) this._hitMonster(m, dmg, h.x, h.y, { element, stack: { x: cx, y: cy, radius: basic.blockRadius } });
      }
      let mined = false;
      for (let y = cy - basic.blockRadius; y <= cy + basic.blockRadius; y++) {
        for (let x = cx - basic.blockRadius; x <= cx + basic.blockRadius; x++) mined = !!this._hitTile(x, y, mine, null, element, true) || mined;
      }
      if (mined) this._miningRhythm();
      if (!target) {
        this._mineSplash(cx, cy, mine, element, basic.blockRadius + 1);
        this._elementTileProc(cx, cy, element);
      }
      this.events.push({ type: 'quake', x: cx, y: cy, radius: basic.blockRadius + 0.5, element });
      return;
    }
    // 근접: 조준 방향 부채꼴 안의 적을 모두, 없으면 타일 하나
    if (target) {
      const half = ((basic.arc ?? 90) * Math.PI) / 360;
      for (const m of [...this.monsters]) {
        const d = len(m.x - h.x, m.y - h.y) - m.radius;
        if (d > basic.reach) continue;
        if (m !== target && angleDiff(Math.atan2(m.y - h.y, m.x - h.x), angle) > half) continue;
        this._hitMonster(m, dmg, h.x, h.y, { element });
      }
    } else {
      if (this._hitTile(tile.x, tile.y, mine, null, element, true)) this._miningRhythm();
      this._mineSplash(tile.x, tile.y, mine, element);
      this._elementTileProc(tile.x, tile.y, element);
    }
  }

  /** 6H 회차 특성 [갱도 확장]: 기본 채굴이 파는 방향의 양옆 칸(reach칸 옆)에도 일부 피해 */
  _mineSplash(x, y, mine, element, reach = 1) {
    const ratio = this.stats.mineSplash;
    if (!ratio) return;
    const h = this.hero;
    const side = Math.abs(x - h.x) >= Math.abs(y - h.y) ? [0, reach] : [reach, 0];
    for (const k of [1, -1]) this._hitTile(x + side[0] * k, y + side[1] * k, mine * ratio, null, element, true);
  }

  /** 6V 기본 채굴로 블록을 때리면 Q·E 재사용 대기가 조금 줄어든다 (한 번 휘두를 때 한 번) */
  _miningRhythm() {
    const cd = this.hero.skillCd;
    for (const slot of Object.keys(cd)) if (cd[slot] > 0) cd[slot] = Math.max(0, cd[slot] - ABYSS_BASIC_MINING.cooldownCutMs);
  }

  // ── 피해와 보상 ───────────────────────────────────────

  _gainExp(amount, x, y) {
    const value = Math.max(1, Math.round(amount * this.stats.expGainMul));
    const levels = addExp(this.profile, value);
    this.events.push({ type: 'expGain', amount: value, x, y });
    if (levels > 0) {
      this.runStats.levels += levels;
      this._refreshStats(); // 6H 레벨 기초 체급이 저절로 오른다
      const { level } = this.profile;
      this.events.push({ type: 'levelUp', level, perkReady: ABYSS_PERK_LEVELS.some((lv) => lv <= level && lv > level - levels), milestones: milestonesBetween(level - levels, level) });
      this.hero.hp = Math.min(this.hero.maxHp, Math.round(this.hero.hp + this.hero.maxHp * ABYSS_LEVEL.healOnLevelUp));
    }
  }

  /**
   * 타일에 채굴 피해. 부서지면 경험치와 광맥 드롭
   * @param src 6A 스킬(있으면): 파쇄 충격(한 방에 부수면 둘레 폭발), 차원 천공기 광맥 추가 드롭
   * @param basic 6V 기본 채굴이면 true: 광맥의 정수·재료 보상이 늘어난다
   * @param by 7E-1 딜 기여도에서 누구 몫인지 (basic·q·e·pet)
   */
  _hitTile(x, y, amount, src = null, element = null, basic = false, by = src?.slot ?? 'basic') {
    const full = src?.shatter && this.map.isBreakable(x, y) && this.map.hpAt(x, y) >= this.map.maxHpOf(this.map.get(x, y), y);
    // 6B 5속성: 물리는 피해 +8%, 일반·단단한 암석은 +12% 더 (상성 없음)
    const el = normalizeElement(element ?? src?.element ?? this.stats.basicElement);
    const code = this.map.get(x, y);
    amount *= flatDamageMul(el) * (code === T.rock || code === T.hard ? rockMineMul(el) : 1);
    const hp = this.map.hpAt(x, y);
    const r = this.map.damage(x, y, amount);
    if (!r) return null;
    this.tally.add(by, Math.min(hp, amount));
    this.events.push({ type: r.broken ? 'tileBroken' : 'tileHit', x, y, code: r.code, amount, skill: !!src });
    if (!r.broken) return r;
    const def = tileDef(r.code);
    this._useSocketed('block');
    if (r.code === T.secretCrack) this._openSecret(x, y);
    this.runStats.blocks += 1;
    this.profile.classProgress.blocks += 1;
    this._gainExp(def.exp * depthScale(ABYSS_SCALING.monsterExpPerMeter, y), x, y);
    if (def.vein) {
      this._veinDrops(x, y, r.code, basic ? ABYSS_BASIC_MINING.veinLootMul : 1);
      if (basic) this.events.push({ type: 'veinBonus', x, y, mul: ABYSS_BASIC_MINING.veinLootMul });
      // 차원 천공기: 특수 광맥이 한 번 더 굴린다 (veinBonus 확률)
      if (src?.veinBonus && this.rng() < src.veinBonus) this._veinDrops(x, y, r.code);
    }
    if (full) shatterAt(this, x, y, src, src.damage, amount);
    this._checkUnlocks();
    return r;
  }

  _veinDrops(x, y, code, lootMul = 1) {
    const D = ABYSS_DROPS.vein;
    const rng = this.rng;
    const rare = this.stats.rareDropMul ?? 1; // 5C 심연 망령 동행
    const loot = (this.stats.lootMul ?? 1) * lootMul; // 5C 광석 슬라임 자석 회수, 6V 기본 채굴
    const gem = this.stats.veinDropMul ?? 1; // 6H [보물 사냥꾼]
    if (y >= ABYSS_DROPS.rareFromDepth && rng() < ABYSS_DROPS.rareVeinChance * rare) this._dropGem(pick(RARE_SUPPORT_IDS, rng), x, y);
    else if (rng() < D.supportGem * gem) this._dropGem(pick(COMMON_SUPPORT_IDS, rng), x, y);
    if (rng() < D.activeGem * gem) this._dropGem(pick(ACTIVE_GEM_IDS, rng), x, y);
    if (rng() < D.material * loot) this._dropMaterial(actInfo(actOfDepth(y)).material, 1, x, y);
    if (rng() < D.essence.chance * loot) this._dropEssence(D.essence.amount, x, y);
    const E = ABYSS_EQUIP_DROPS.vein;
    if (rng() < E.chance) this._gainEquipment(rollTier(rng, E.tiers), y, x, y);
    // 원정 [심연 영웅 소환]권 (6I): 100m 아래 수정 광맥에서만 아주 드물게
    const C = ABYSS_SUMMON_CHARGES;
    if (code === T.crystalVein && y >= C.crystalFromDepth && rng() < C.crystalVeinChance * rare) this._gainSummonCharge(x, y, 'vein');
    this._expeditionDrops('vein', y, x, y);
    // 6A 확장팩 젬: 40m부터 (얕은 곳은 난수를 쓰지 않아 5C 이전과 같은 결과가 나온다)
    const S = ABYSS_DROPS.sixA;
    if (y >= S.fromDepth && rng() < S.veinChance * rare) {
      const kinds = [['active', ACTIVE_6A_IDS], ['common', COMMON_SUPPORT_6A_IDS], ['rare', RARE_SUPPORT_6A_IDS]];
      const [, list] = kinds[pickWeighted(kinds.map(([k]) => S.weights[k]), rng)];
      this._dropGem(this._pickFair(list), x, y);
    }
  }

  /** 6A: 목록 중 가진 수(영구 + 이번 판)가 가장 적은 젬을 고른다 (같으면 무작위). 확장팩 젬이 고르게 모이도록 */
  _pickFair(list) {
    const owned = (id) => this.profile.gems.filter((g) => g.id === id).length + this.loot.gems.filter((g) => g.id === id).length;
    const counts = list.map(owned);
    const min = Math.min(...counts);
    return pick(list.filter((_, i) => counts[i] === min), this.rng);
  }

  /** 5C 소환권 1개를 바로 영구 기록에 더한다 (상한 5, 죽어도 잃지 않는다) */
  _gainSummonCharge(x, y, from) {
    const added = addSummonCharge(this.profile, 1);
    if (added) this.summonChargesGained += added;
    this.events.push({ type: 'summonCharge', added, total: this.profile.expeditionSummonCharges, from, x, y });
  }

  /** 젬·보조 룬 드롭. 등급은 깊이로 굴리고, bonus(보스·심연 상자)는 한 단계 깊은 확률을 쓴다 (6H) */
  _dropGem(id, x, y, bonus = 0, minTier = 1) {
    const tier = Math.max(minTier, this._rollGemTier(this.rng, y, bonus));
    this.loot.gems.push({ id, tier });
    this.events.push({ type: 'loot', kind: 'gem', id, tier, x, y });
  }

  _rollGemTier(rng, depth, bonus = 0) {
    const d = this.dimension?.depth ?? depth;
    const row = ABYSS_GEM_TIERS.filter((r) => d >= r.from).length - 1 + bonus;
    return pickWeighted(ABYSS_GEM_TIERS[Math.min(ABYSS_GEM_TIERS.length - 1, Math.max(0, row))].chances, rng) + 1;
  }

  /** 원정 룬 (6H: 재료가 아니라 등급을 가진 룬으로 원정 가방에 들어간다. 죽어도 지킨다) */
  _dropRune(id, x, y, bonus = 0) {
    const tier = this._rollGemTier(this.rng, y, bonus);
    this.loot.runes.push({ id, tier });
    this.events.push({ type: 'loot', kind: 'rune', id, tier, x, y });
  }

  /** 6I 심연 → 원정 드롭 (data/crossDrops.js의 자리 하나). 룬·장비·강화 재료는 바로 적립되어 쓰러져도 지킨다 */
  _expeditionDrops(place, depth, x, y) {
    const d = this.dimension?.depth ?? depth;
    const got = rollAbyssToExpedition(this.rng, place, { depth: d, region: actInfo(actOfDepth(d)).material, bonus: this.stats.dropMul ?? 1 });
    for (const r of got.runes) {
      this.loot.runes.push(r);
      this.events.push({ type: 'loot', kind: 'rune', ...r, x, y });
    }
    for (const g of got.gear) {
      this.loot.gear.push(g);
      this.events.push({ type: 'loot', kind: 'gear', id: g.recipe, rarity: g.rarity, sockets: g.sockets, x, y });
    }
    for (const a of got.armor) this._gainEquipment(a.tier, d, x, y, a.base); // 7E-1 심연 방어구는 심연 가방으로
    for (const { id, count } of got.materials) {
      this.loot.banked[id] = (this.loot.banked[id] ?? 0) + count;
      this.events.push({ type: 'loot', kind: 'material', id, count, x, y, banked: true });
    }
  }

  /** 보스 재료 목록: chance가 있으면 그 확률로 */
  _dropMaterialList(list, x, y) {
    for (const mat of list) if (!(mat.chance < 1) || this.rng() < mat.chance) this._dropMaterial(mat.id, mat.count, x, y);
  }

  _dropMaterial(id, count, x, y) {
    if (RUNES[id]) {
      for (let i = 0; i < count; i++) this._dropRune(id, x, y, 1);
      return;
    }
    this.loot.materials[id] = (this.loot.materials[id] || 0) + count;
    this.events.push({ type: 'loot', kind: 'material', id, count, x, y });
  }

  /** 정수 드롭. 장비 접사 '정수 획득'은 소수 부분을 확률로 올림한다 */
  _dropEssence(amount, x, y) {
    const raw = amount * (this.stats.essenceGainMul ?? 1);
    amount = Math.floor(raw) + (this.rng() < raw - Math.floor(raw) ? 1 : 0);
    if (amount <= 0) return;
    this.loot.essence += amount;
    this.events.push({ type: 'loot', kind: 'essence', count: amount, x, y });
  }

  /**
   * 몬스터에게 피해. 6A: opts.src(스킬)에 파쇄 충격이 있으면 한 방에 쓰러뜨렸을 때 둘레 폭발,
   * opts.shock이면 감전(받는 피해 증가). 반환 { killed, oneShot }
   */
  _hitMonster(m, amount, fromX, fromY, opts = {}) {
    if (m.dead) return null;
    wakeMimic(this, m);
    const full = m.hp >= m.maxHp;
    // 6B 5속성 (영웅 쪽 속성만. 펫 탄처럼 5속성이 아닌 것은 null → 특징 없음)
    const el = opts.pet ? null : normalizeElement(opts.element ?? this.stats.basicElement);
    const base = amount;
    amount *= flatDamageMul(el) * strongTargetMul(el, isStrong(m));
    if (m.boss) amount *= this.stats.bossDamageMul ?? 1; // 장비 접사 '보스 피해'
    if (m.shockMs > 0 && this.timeMs < m.shockUntil) amount *= m.shockMul; // 6A 감전
    // 6H 회차 특성 [급소 간파]·[처형자]: 치명타 (펫·화상은 제외)
    const crit = !opts.pet && !opts.dot && this.stats.critChance > 0 && this.rng() < this.stats.critChance;
    if (crit) amount *= this.stats.critMul;
    // 반사 수정이 살아 있으면 수정 거울 군주가 받는 피해가 줄어든다 (6B 심연은 감소분 35% 관통)
    if (m.hidden && m.def.mirrors && this.monsters.some((o) => o.def.stationary && !o.dead)) amount *= pierceShield(el, m.def.mirrors.shieldMul);
    if (m.boss) amount = resistBurst(m, amount, this.timeMs); // 6J 몰아치기 저항
    // 6Z 거암은 바위이자 표적이다: 채굴 위주 영웅도 제 힘이 재어지도록 공격·채굴 피해 가운데 높은 쪽을 쓴다
    if (m.def.immortal && !opts.pet) amount *= Math.max(1, opts.src?.damage ? opts.src.blockDamage / opts.src.damage : this.stats.mining / this.stats.atk);
    const dmg = Math.max(1, Math.round(amount));
    const by = opts.pet ? 'pet' : opts.src?.slot ?? opts.by ?? 'basic';
    const spots = m.def.immortal ? this._hitBoulder(m, dmg, { x: fromX, y: fromY, ...opts.stack }) : [m];
    this.tally.add(by, m.def.immortal ? spots.reduce((n, s) => n + s.amount, 0) : Math.min(m.hp, dmg));
    if (!m.def.immortal) m.hp -= dmg;
    m.flashMs = 120;
    m.awake = true;
    if (opts.slow) {
      m.slowMul = opts.slow.mul;
      m.slowMs = opts.slow.ms;
    }
    if (opts.poison) {
      // 7F 독: 다시 맞으면 시간만 새로 쓰고 피해는 더 센 쪽
      const { ratio, ms, tickMs, element = 'poison' } = opts.poison;
      m.poison = { element, ms, tickMs, nextMs: m.poison?.nextMs ?? tickMs, damage: Math.max((base * ratio * tickMs) / ms, m.poison?.damage ?? 0) };
    }
    if (opts.shock) {
      m.shockMs = opts.shock.ms;
      m.shockUntil = this.timeMs + opts.shock.ms;
      m.shockMul = opts.shock.takenMul;
    }
    // 살짝 밀려난다 (보스는 안 밀린다)
    if (!m.boss && !m.def.stationary) {
      const [kx, ky] = norm(m.x - fromX, m.y - fromY);
      this._moveCircle(m, kx * 0.12, ky * 0.12, m.def.phase);
    }
    for (const s of spots.slice(1)) this.events.push({ type: 'boulderStack', x: s.x, y: s.y, amount: s.amount, fromX, fromY, element: el ?? opts.element });
    this.events.push({ type: 'monsterHit', uid: m.uid, x: spots[0].x, y: spots[0].y, amount: dmg, fromX, fromY, element: el ?? opts.element, boss: !!m.boss, pet: !!opts.pet, skill: !!opts.src, dot: !!opts.dot, proc: !!opts.proc, crit });
    if (opts.src?.uids && !opts.dot) this._useGems(opts.src.uids, 'hit');
    if (el && !opts.dot) this._elementOnHit(m, el, base, !opts.proc, by);
    if (m.hp > 0) return { killed: false, oneShot: false };
    this._killMonster(m);
    const src = opts.src;
    if (full && src?.shatter && !opts.noShatter) shatterAt(this, m.x, m.y, src, amount, src.blockDamage);
    return { killed: true, oneShot: full };
  }

  /**
   * 7B 거암의 칸별 피격. 첫 칸은 온전히, 넓은 공격이 걸친(또는 연쇄·관통이 옮은) 가까운 칸은 DPS_STACK.abyss만큼 더한다
   * @param at 맞은 자리. radius: 이 반경에 걸친 칸, count: 옮는 칸 수
   * @returns 맞은 칸 [{ x, y, amount }]. 첫 칸이 앞
   */
  _hitBoulder(m, dmg, { x, y, radius = 0, count = 0 }) {
    const { extra, ratio } = DPS_STACK.abyss;
    const cells = stackCells(boulderCells(m), { x, y }, 1 + extra);
    const over = count > 0 ? 1 + count : cells.filter((c) => Math.hypot(c.x - x, c.y - y) <= radius + 0.5).length;
    const spots = cells.slice(0, Math.max(1, over)).map((c, i) => ({ ...c, amount: i ? Math.max(1, Math.round(dmg * ratio)) : dmg }));
    m.struck = spots[0];
    for (const s of spots) {
      const up = this.challenge?.hit(s.amount);
      if (up) this.events.push({ type: 'challengeGrade', grade: up.id, index: up.index });
    }
    return spots;
  }

  // ── 6H 젬 사용 경험치 ─────────────────────────────────

  /** 젬 uid들에 사용 경험치를 쌓아 둔다 (틱 끝에 한 번에 반영) */
  _useGems(uids, kind) {
    const amount = GEM_GROWTH.gain[kind] * (this.stats.useExpMul ?? 1);
    for (const uid of uids) this.gemUse[uid] = (this.gemUse[uid] ?? 0) + amount;
  }

  _useSocketed(kind) {
    this._useGems(this.profile.skillBoard.sockets.filter((uid) => uid != null), kind);
  }

  /** 쌓인 사용 경험치를 젬에 넣고, 레벨이 올랐으면 스킬을 다시 계산한다 */
  _flushGemUse() {
    let up = false;
    for (const g of this.profile.gems) {
      const exp = this.gemUse[g.uid];
      if (!exp || !useGems([g], exp).length) continue;
      up = true;
      this.events.push({ type: 'gemLevelUp', uid: g.uid, id: g.id, tier: g.tier, level: g.level });
    }
    this.gemUse = {};
    if (up) this._refreshStats();
  }

  /** 6H [암반 가호]: everyMs마다 최대 체력 비율만큼 보호막 */
  _stepWard() {
    const { ward } = this.stats;
    if (!ward) return;
    this.wardMs -= TICK_MS;
    if (this.wardMs > 0) return;
    this.wardMs = ward.everyMs;
    const h = this.hero;
    h.shield = Math.max(h.shield, Math.round(h.maxHp * ward.pct));
    this.events.push({ type: 'shield', x: h.x, y: h.y, amount: h.shield });
  }

  /** 히든 룬워드를 처음 맞췄을 때 알림 */
  _announceRunewords(ids = []) {
    for (const id of ids ?? []) this.events.push({ type: 'runewordFound', id });
  }

  // ── 6B 상성 없는 5속성 ─────────────────────────────────

  /**
   * 몬스터 적중 뒤 속성 특징: 화상·감속을 걸고, count면 적중 수를 세어 화염 소폭발·빙결 보호막, 번개는 옆 적에게 전격.
   * 소폭발·전격(proc)이나 화상 피해(dot)는 다시 세지 않는다
   */
  _elementOnHit(m, el, base, count, by) {
    if (!m.dead) {
      if (el === 'fire') {
        const b = burnOf(base);
        // 다시 맞으면 시간만 갱신하고 피해는 더 센 쪽 (약한 소폭발이 화상을 깎지 않게)
        const damage = Math.max(b.dps * b.tickSec * (this.stats.burnBlastMul ?? 1), m.burn?.damage ?? 0);
        m.burn = { ms: b.sec * 1000, tickMs: b.tickSec * 1000, nextMs: m.burn?.nextMs ?? b.tickSec * 1000, damage, by };
      } else if (el === 'ice') {
        const c = chillOf(!!(m.boss || m.hidden));
        Object.assign(m, { chillMs: c.sec * 1000, chillMove: c.moveMul, chillAtk: c.attackSpeedMul });
      }
    }
    if (!count) return;
    this._elementCount(el, m.struck?.x ?? m.x, m.struck?.y ?? m.y, base, by);
    if (el === 'lightning') {
      let best = null;
      let bestD = Infinity;
      for (const o of this.monsters) {
        if (o === m || o.dead) continue;
        const d = len(o.x - m.x, o.y - m.y);
        if (d <= LIGHTNING_ARC.range && d < bestD) [best, bestD] = [o, d];
      }
      if (best) {
        this.events.push({ type: 'elementArc', element: 'lightning', fromX: m.x, fromY: m.y, x: best.x, y: best.y });
        this._hitMonster(best, base * LIGHTNING_ARC.ratio, m.x, m.y, { element: 'lightning', proc: true, by });
      }
    }
  }

  /** 기본 공격이 암반을 쳤을 때도 화염·빙결 주기를 센다 (스킬의 여러 칸 타격은 세지 않는다) */
  _elementTileProc(x, y, element) {
    const el = normalizeElement(element);
    if (el) this._elementCount(el, x, y, this.stats.atk * this.classDef.basic.damageMul);
  }

  /** 적중 수 세기: 화염 4번째마다 반경 1.1칸 소폭발 35%, 빙결 5번째마다 최대 체력 5% 보호막(4초 대기) */
  _elementCount(el, x, y, base, by = 'basic') {
    const { explode, shield } = countHit(this.elementHits, el);
    if (explode) {
      const { radius, ratio } = FIRE_BURST;
      this.events.push({ type: 'elementBurst', element: 'fire', x, y, radius });
      for (const o of [...this.monsters]) {
        if (!o.dead && len(o.x - x, o.y - y) <= radius + o.radius) this._hitMonster(o, base * ratio * (this.stats.burnBlastMul ?? 1), x, y, { element: 'fire', proc: true, by, stack: { x, y, radius } });
      }
      const cx = Math.round(x);
      const cy = Math.round(y);
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (len(dx, dy) <= radius) this._hitTile(cx + dx, cy + dy, this.stats.mining * ratio, null, 'fire', false, by);
      }
    }
    if (shield && this.timeMs >= this.iceShieldReadyMs) {
      const h = this.hero;
      this.iceShieldReadyMs = this.timeMs + ICE_SHIELD.cooldownSec * 1000;
      const add = Math.round(iceShieldOf(h.maxHp));
      h.shield = Math.min(h.shield + add, Math.max(h.shield, add));
      this.events.push({ type: 'elementShield', element: 'ice', x: h.x, y: h.y, amount: add });
    }
  }

  /** 화상 피해·빙결 감속 시간 (몬스터 틱마다) */
  _stepMonsterElements(m) {
    if (m.chillMs > 0) m.chillMs -= TICK_MS;
    const { poison } = m;
    if (poison) {
      poison.ms -= TICK_MS;
      poison.nextMs -= TICK_MS;
      if (poison.nextMs <= 0) {
        poison.nextMs += poison.tickMs;
        this._hitMonster(m, poison.damage, m.x, m.y, { element: poison.element, dot: true, pet: true });
      }
      if (poison.ms <= 0) m.poison = null;
      if (m.dead) return;
    }
    const b = m.burn;
    if (!b) return;
    b.ms -= TICK_MS;
    b.nextMs -= TICK_MS;
    if (b.nextMs <= 0) {
      b.nextMs += b.tickMs;
      this._hitMonster(m, b.damage, m.x, m.y, { element: 'fire', dot: true, by: b.by });
    }
    if (b.ms <= 0) m.burn = null;
  }

  /** 몬스터 이동 배율: 둔화 × 빙결 감속 */
  _moveMul(m) {
    return m.slowMul * (m.chillMs > 0 ? m.chillMove : 1);
  }

  /** 몬스터 공격 간격: 빙결이면 ÷0.85 (보스 ÷0.925), 2페이즈 보스는 ×0.85 */
  _attackMs(m) {
    return (m.def.attackMs * cooldownMul(m)) / (m.chillMs > 0 ? m.chillAtk : 1);
  }

  _killMonster(m) {
    m.dead = true;
    this.monsters = this.monsters.filter((o) => o !== m);
    this.runStats.kills += 1;
    this.profile.classProgress.kills += 1;
    this._useSocketed(m.boss ? 'boss' : 'kill');
    this.events.push({ type: 'monsterDied', uid: m.uid, id: m.id, x: m.x, y: m.y, boss: !!m.boss });
    this._gainExp(m.exp, m.x, m.y);
    if (m.boss) {
      this._bossDown(m);
      this._tryBossCapture(m);
    } else {
      const D = ABYSS_DROPS.monster;
      const rng = this.rng;
      const loot = this.stats.lootMul ?? 1;
      const rich = m.def.lootMul ?? 0; // 7G 미믹: 재료와 정수가 반드시, 배로 나온다
      if (rng() < D.material * loot || rich) this._dropMaterial(actInfo(actOfDepth(this.depth)).material, rich || 1, m.x, m.y);
      if (rng() < D.essence.chance * loot || rich) this._dropEssence(D.essence.amount * (rich || 1), m.x, m.y);
      if (rng() < D.supportGem * (this.stats.gemDropMul ?? 1)) this._dropGem(pick(COMMON_SUPPORT_IDS, rng), m.x, m.y);
      this._expeditionDrops('monster', this.depth, m.x, m.y);
      this._tryCapture(m);
    }
    this._checkUnlocks();
  }

  /**
   * 5C 포획 판정: 일반 몬스터 24종을 쓰러뜨리면 min(0.95, 기본 확률 × (1 + 포획 스탯/100))로 잡힌다 (펫이 잡아도 같다).
   * 포획 기록은 바로 영구 기록(profile.pets)에 들어간다
   */
  _tryCapture(m) {
    const def = m.def;
    if (m.boss || def.stationary || !(def.baseCaptureRate > 0) || !ABYSS_MONSTERS[def.id]) return null;
    if (this.rng() >= calculateCaptureChance(def.baseCaptureRate * (this.stats.captureMul ?? 1), this.stats.captureStat)) return null;
    return this._noteCapture(recordCapture(this.profile, def.id), m);
  }

  /** 7F 보스 포획: 쓰러뜨릴 때마다 한 번 굴리고, 못 잡으면 천장이 1 찬다. 둘 다 바로 저장하라고 알린다 */
  _tryBossCapture(m) {
    if (!BOSS_PET_IDS.includes(m.def.id)) return null;
    const pity = bossPity(this.profile.pets, m.def.id);
    const caught = this.rng() < bossCaptureChance(m.def.id, this.stats.captureStat, pity) * (this.stats.captureMul ?? 1);
    const r = recordBossKill(this.profile, m.def.id, caught);
    this.events.push({ type: 'bossCaptureRoll', id: m.def.id, caught, pity: bossPity(this.profile.pets, m.def.id) });
    return r && this._noteCapture(r, m);
  }

  /** 포획 결과를 판 기록과 이벤트에 남긴다 */
  _noteCapture(r, m) {
    const { def } = m;
    if (r.essence && this.profile.codexBonus?.essence) { // 7E-2 심연의 기록자
      const more = withEssenceBonus(r.essence, this.profile.codexBonus) - r.essence;
      this.profile.essence += more;
      r.essence += more;
    }
    this.captures.push({ id: def.id, first: r.first, level: r.level, levelUp: r.levelUp });
    this.events.push({ type: 'petCaptured', ...r, boss: !!m.boss, name: def.name, x: m.x, y: m.y });
    if (r.essence) this.events.push({ type: 'loot', kind: 'essence', count: r.essence, x: m.x, y: m.y, permanent: true });
    if (r.levelUp || (m.boss && r.first)) this._refreshStats(); // 동행 중인 펫이면 레벨이 올라 더 세진다. 보스 인장은 잡자마자 듣는다
    return r;
  }

  _bossDown(m) {
    if (m.hidden) {
      this._hiddenBossDown(m);
      return;
    }
    const def = m.def;
    const act = m.act;
    this.boss = null;
    this.hazards = [];
    this.map.openGate(m.gateY);
    recordActCleared(this.profile, act);
    this._dropEssence(m.essence ?? def.essence, m.x, m.y);
    // 처음 잡으면 정해진 희귀 룬 확정, 이후에는 희귀 룬 무작위 (6I: 확률)
    const G = ABYSS_DROPS.bossGem;
    const owned = this.profile.gems.some((g) => g.id === def.rareRune) || this.loot.gems.some((g) => g.id === def.rareRune);
    if (!owned) this._dropGem(def.rareRune, m.x, m.y, 1);
    else if (this.rng() < G.actRare) this._dropGem(pick(RARE_SUPPORT_IDS, this.rng), m.x, m.y, 1);
    this._dropMaterialList(def.materials, m.x, m.y);
    if (this.rng() < G.actActive) this._dropGem(this._pickFair(ACTIVE_6A_IDS), m.x, m.y, 1); // 6A 확장팩 액티브
    this._expeditionDrops('actBoss', m.gateY, m.x, m.y);
    const S = ABYSS_SUMMON_CHARGES;
    if (act >= S.bossFromAct && this.rng() < S.actBossChance * (this.stats.rareDropMul ?? 1)) this._gainSummonCharge(m.x, m.y, 'actBoss');
    this._gainEquipment(rollTier(this.rng, ABYSS_EQUIP_DROPS.actBoss.tiers), m.gateY, m.x, m.y);
    this._mythicDrops('actBoss', m.gateY, m.x, m.y);
    if (m.gateY >= GATE_KEY.fromDepth && this.map.secrets.current.far && this.rng() < GATE_KEY.bossChance) this._gainGateKey(m.x, m.y);
    this.events.push({ type: 'bossDown', id: def.id, name: def.name, act, x: m.x, y: m.y });
    this.events.push({ type: 'gateOpen', y: m.gateY });
  }

  _checkUnlocks() {
    for (const id of refreshUnlockedClasses(this.profile)) {
      this.events.push({ type: 'classUnlocked', id, name: ABYSS_CLASSES[id].name });
    }
  }

  /** 영웅이 맞는다. 무적이면 무시하고 보호막이 먼저 깎인다. harm: 6L 방어구 저항이 듣는 속성 'fire' | 'ice' | 'blast', dot: 7G 화상·불씨 (무적과 상관없이 닳고, 무적을 주지도 않는다) */
  _hurtHero(amount, x, y, slow, harm, dot = false) {
    const h = this.hero;
    if ((h.invulnMs > 0 && !dot) || this.outcome || this.inSafeZone) return false; // 6M 마을과 6Y 캠프 안은 안전하다
    // 장비 접사 '받는 피해 감소'
    // 5C 화석 골렘 동행 '받는 피해 -15%'
    let dmg = Math.max(1, Math.round(amount * (1 - (this.stats.damageReduction ?? 0)) * (this.stats.damageTakenMul ?? 1) * (this.stats.harmMul?.[harm] ?? 1)));
    const absorbed = Math.min(h.shield, dmg);
    h.shield -= absorbed;
    dmg -= absorbed;
    h.hp -= dmg;
    if (!dot) h.invulnMs = this.stats.hitInvulnMs;
    // 6H 회차 특성 [불굴]: 한 탐사에 한 번 다시 일어선다
    if (h.hp <= 0 && this.stats.revive > 0 && !this.reviveUsed) {
      this.reviveUsed = true;
      h.hp = Math.round(h.maxHp * this.stats.revive);
      h.invulnMs = ABYSS_HERO.hitInvulnMs * 3;
      this.events.push({ type: 'heroRevived', x: h.x, y: h.y });
    }
    if (slow) {
      h.slowMul = slow.mul;
      h.slowMs = slow.ms * (this.stats.harmMul?.ice ?? 1);
    }
    this.events.push({ type: 'heroHit', amount: dmg, absorbed, x: h.x, y: h.y, fromX: x, fromY: y, dot });
    return true;
  }

  // ── 스킬 ──────────────────────────────────────────────

  _castQueued() {
    const queue = this.input.skills;
    this.input.skills = [];
    for (const slot of queue) this._cast(slot);
  }

  _cast(slot, auto = false) {
    const h = this.hero;
    const skill = this.skills[slot];
    if (!skill) {
      this.events.push({ type: 'skillEmpty', slot });
      return;
    }
    if (h.skillCd[slot] > 0) return;
    h.skillCd[slot] = skill.cooldownMs;
    this.profile.classProgress.skillCasts += 1;
    this._useGems(skill.uids, 'cast');
    if (skill.shield) {
      h.shield = Math.max(h.shield, Math.round(h.maxHp * skill.shield));
      this.events.push({ type: 'shield', x: h.x, y: h.y, amount: h.shield });
    }
    this._castingAuto = auto;
    this._doCast(skill, 1);
    this._castingAuto = false;
    if (skill.echo) this.pending.push({ atMs: this.timeMs + SKILL_BOARD.echoDelayMs, run: () => this._doCast(skill, skill.echo, true) });
    // 6Z-1 [적월의 대지팡이]: 조금 뒤 붉은 잔상이 같은 스킬을 한 번 더 쓴다 (메아리 룬과 따로)
    const { skillEcho } = this.stats;
    if (skillEcho) this.pending.push({ atMs: this.timeMs + skillEcho.delayMs, run: () => this._mythicEcho(skill, skillEcho.ratio) });
    this._checkUnlocks();
  }

  /**
   * 6A 자동 영창: 연결된 스킬을 재사용 대기마다 저절로 시전한다.
   * 상점(틱 정지)·지도·Tab 창(autoCastHeld)·차원 포탈 출입 직후(warpMs)·대시 중, 0m 캠프와 마을 안에서는 쉰다 (7E-1)
   */
  get autoCastPaused() {
    return !!(this.outcome || this.shop || this.autoCastHeld || this.warpMs > 0 || this.hero.dashMs > 0 || this.inSafeZone);
  }

  _autoCast() {
    if (this.autoCastPaused) return;
    for (const slot of ['q', 'e']) {
      const sk = this.skills[slot];
      if (sk?.autoCast && autoCastOn(this.profile, slot) && this.hero.skillCd[slot] <= 0) this._cast(slot, true);
    }
  }

  _mythicEcho(skill, ratio) {
    const h = this.hero;
    this.events.push({ type: 'mythicEffect', effect: 'skillEcho', x: h.x, y: h.y, radius: skill.radius || skill.range || 1.5 });
    this._doCast(skill, ratio, true);
  }

  /** 섬광 쇄도 가속 배율 (이동·기본 공격) */
  _hasteMul() {
    const hs = this.hero.haste;
    return hs.ms > 0 ? 1 + hs.stacks * hs.per : 1;
  }

  _doCast(skill, mul, echo = false) {
    const h = this.hero;
    const angle = Math.atan2(this.aimDir[1], this.aimDir[0]);
    // 6A 연쇄 도약: 근접 스킬은 2칸 앞으로 돌진하며 시전 (벽에서 멈춘다)
    if (skill.lunge && !echo) {
      const fromX = h.x;
      const fromY = h.y;
      this._moveCircle(h, Math.cos(angle) * skill.lunge, Math.sin(angle) * skill.lunge, false);
      this._afterMove();
      this.events.push({ type: 'lunge', fromX, fromY, x: h.x, y: h.y });
    }
    const dmg = skill.damage * mul;
    const mine = skill.blockDamage * mul;
    const hit = { element: skill.element, slow: skill.slow, src: skill };
    this.events.push({
      type: 'skillCast', slot: skill.slot, gemId: skill.gemId, name: skill.name, runeword: skill.runeword, shape: skill.shape,
      x: h.x, y: h.y, angle, range: skill.range, arc: skill.arc, radius: skill.radius, element: skill.element, sound: skill.sound, echo,
      art: skill.art ?? null, auto: !!this._castingAuto,
    });
    switch (skill.shape) {
      case 'clone': castClone(this, skill, mul); return;
      case 'orbit': castOrbit(this, skill, mul); return;
      case 'flicker': castFlicker(this, skill, mul); return;
      case 'lightning': castLightning(this, skill, mul, angle); return;
      case 'meteor': castMeteor(this, skill, mul, angle); return;
      default: break;
    }
    if (skill.shape === 'projectile' || skill.shape === 'throw') {
      this._castProjectiles(skill, mul, angle);
      return;
    }
    if (skill.shape === 'cone') {
      const half = (skill.arc * Math.PI) / 360;
      const inCone = (x, y, extra = 0) => len(x - h.x, y - h.y) <= skill.range + extra && (len(x - h.x, y - h.y) < 0.5 || angleDiff(Math.atan2(y - h.y, x - h.x), angle) <= half);
      for (const m of [...this.monsters]) if (inCone(m.x, m.y, m.radius)) this._hitWithChain(m, dmg, { ...hit, stack: { x: h.x, y: h.y, radius: skill.range } }, skill.chain, skill.chainPower);
      this._hitTilesWhere(h.x, h.y, skill.range + skill.blockRadius, (x, y) => inCone(x, y, skill.blockRadius), mine, skill);
      if (skill.beamLength) this._beam(angle, skill, mine, dmg);
      if (skill.pull) pullAround(this, h.x + Math.cos(angle) * skill.range * 0.5, h.y + Math.sin(angle) * skill.range * 0.5, skill.pull);
      return;
    }
    // circle·spin: 영웅 둘레
    const hits = skill.shape === 'spin' ? skill.hits : 1;
    for (let i = 0; i < hits; i++) {
      const run = () => {
        for (const m of [...this.monsters]) {
          if (len(m.x - h.x, m.y - h.y) <= skill.radius + m.radius) this._hitWithChain(m, dmg, { ...hit, stack: { x: h.x, y: h.y, radius: skill.radius } }, skill.chain, skill.chainPower);
        }
        this._hitTilesWhere(h.x, h.y, skill.radius + skill.blockRadius, () => true, mine, skill);
        if (i > 0) this.events.push({ type: 'spinHit', x: h.x, y: h.y, radius: skill.radius, element: skill.element });
        if (i === 0 && skill.pull) pullAround(this, h.x, h.y, skill.pull);
      };
      if (i === 0) run();
      else this.pending.push({ atMs: this.timeMs + i * skill.hitGapMs, run });
    }
  }

  /** 6A 차원 천공기: 조준 방향 beamLength칸 직선 광선이 타일과 적을 꿰뚫는다 */
  _beam(angle, skill, mine, dmg) {
    const h = this.hero;
    const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
    const tiles = new Set();
    for (let d = 0.6; d <= skill.beamLength; d += 0.25) {
      const x = Math.round(h.x + dx * d);
      const y = Math.round(h.y + dy * d);
      if (!this.map.inside(x, y) || (this.map.isSolid(x, y) && !this.map.isBreakable(x, y))) break;
      const key = `${x},${y}`;
      if (tiles.has(key)) continue;
      tiles.add(key);
      if (this.map.isBreakable(x, y)) this._hitTile(x, y, mine, skill);
    }
    for (const m of [...this.monsters]) {
      const px = m.x - h.x;
      const py = m.y - h.y;
      const along = px * dx + py * dy;
      if (along < 0 || along > skill.beamLength || Math.abs(px * dy - py * dx) > 0.5 + m.radius) continue;
      this._hitMonster(m, dmg * 0.6, h.x, h.y, { element: skill.element, src: skill });
    }
    this.events.push({ type: 'beam', x: h.x, y: h.y, tx: h.x + dx * skill.beamLength, ty: h.y + dy * skill.beamLength, element: skill.element });
  }

  /**
   * 투사체·무기 투척 발사. 노바면 360° nova방향 + (투사체 - 1), 아니면 앞쪽 부채꼴로 나란히.
   * 분리·귀환·끝점 회전 같은 6A 기능은 탄에 실어 _stepHeroProjectile이 처리한다
   */
  _castProjectiles(skill, mul, angle) {
    const h = this.hero;
    const nova = skill.nova > 0;
    const n = nova ? skill.nova + skill.projectiles - 1 : skill.projectiles;
    const k = nova ? skill.novaDamage : 1;
    const spread = 0.21; // 약 12°
    for (let i = 0; i < n; i++) {
      const a = nova ? angle + (i / n) * Math.PI * 2 : angle + (i - (n - 1) / 2) * spread;
      this._spawnHeroProjectile({
        x: h.x, y: h.y, angle: a, speed: skill.speed, range: skill.range,
        damage: skill.damage * mul * k, blockDamage: skill.blockDamage * mul * k, pierce: skill.pierce,
        explodeRadius: skill.explodeRadius, chain: skill.chain, element: skill.element,
        gemId: skill.runeword ?? skill.gemId, radius: skill.shape === 'throw' ? 0.42 : 0.35, slow: skill.slow,
        src: skill, fork: skill.fork, boomerang: skill.boomerang,
        spinMs: skill.spinMs, spinHitEveryMs: skill.spinHitEveryMs, art: skill.art ?? null, weapon: skill.shape === 'throw',
      });
    }
  }

  _hitTilesWhere(cx, cy, radius, test, amount, src = null) {
    if (amount <= 0) return;
    const r = Math.ceil(radius);
    for (let y = Math.max(0, Math.round(cy) - r); y <= Math.round(cy) + r; y++) {
      for (let x = Math.round(cx) - r; x <= Math.round(cx) + r; x++) {
        if (len(x - cx, y - cy) > radius || !test(x, y)) continue;
        this._hitTile(x, y, amount, src);
      }
    }
  }

  /** 맞히고 연쇄 튕김 (튕긴 피해 80% × power). 이미 맞은 적은 건너뛴다 */
  _hitWithChain(first, dmg, hit, chain, power = 1) {
    const hitSet = new Set([first]);
    // 7B 거암은 튕길 다른 적이 없으므로 옆 칸으로 한 단계만 옮는다
    this._hitMonster(first, dmg, this.hero.x, this.hero.y, chain > 0 && !hit.stack ? { ...hit, stack: { count: chain } } : hit);
    let from = first;
    for (let c = 0; c < chain; c++) {
      const next = this.monsters
        .filter((m) => !hitSet.has(m) && len(m.x - from.x, m.y - from.y) <= 3.5)
        .sort((a, b) => len(a.x - from.x, a.y - from.y) - len(b.x - from.x, b.y - from.y))[0];
      if (!next) break;
      hitSet.add(next);
      this.events.push({ type: 'chain', fromX: from.x, fromY: from.y, x: next.x, y: next.y, element: hit.element });
      this._hitMonster(next, dmg * 0.8 * power, from.x, from.y, hit);
      from = next;
    }
  }

  _explode(x, y, radius, dmg, mine, element, skip, src = null) {
    dmg *= this.stats.burnBlastMul ?? 1;
    this.events.push({ type: 'explosion', x, y, radius, element });
    for (const m of [...this.monsters]) {
      if (m === skip) continue;
      if (len(m.x - x, m.y - y) <= radius + m.radius) this._hitMonster(m, dmg * 0.7, x, y, { element, src, stack: { x, y, radius } });
    }
    this._hitTilesWhere(x, y, radius, () => true, mine * 0.6, src);
  }

  // ── 투사체 ────────────────────────────────────────────

  /** 지금 날고 있는 영웅 쪽 투사체 수 (6A 상한 판정) */
  heroProjectileCount() {
    const count = (list) => list.reduce((n, p) => n + (p.owner === 'hero' ? 1 : 0), 0);
    return count(this.projectiles) + (this._flying ? count(this._flying) : 0);
  }

  /**
   * 영웅 쪽 투사체. 6A 상한(maxHeroProjectiles)을 넘으면 만들지 않고 null
   * o의 6A 값: src(스킬), fork(분열 갈래 수), boomerang(귀환 피해 비율), spinMs·spinHitEveryMs(끝점 회전),
   *   homing(따라갈 몬스터), forked(이미 갈라진 탄), weapon·art(무기 도트)
   */
  _spawnHeroProjectile(o) {
    if (this.heroProjectileCount() >= ABYSS_SKILL_LIMITS.maxHeroProjectiles) {
      this.droppedShots = (this.droppedShots ?? 0) + 1;
      return null;
    }
    const p = {
      uid: this.nextUid++, owner: 'hero', x: o.x, y: o.y, prevX: o.x, prevY: o.y,
      vx: Math.cos(o.angle) * o.speed, vy: Math.sin(o.angle) * o.speed, left: o.range, speed: o.speed,
      damage: o.damage, blockDamage: o.blockDamage, pierce: o.pierce, explodeRadius: o.explodeRadius,
      chain: o.chain, element: o.element, gemId: o.gemId, radius: o.radius, slow: o.slow, hitSet: o.hitSet ?? new Set(),
      src: o.src ?? null, fork: o.fork ?? 0, forked: !!o.forked, boomerang: o.boomerang ?? 0, returned: false,
      spinMs: o.spinMs ?? 0, spinHitEveryMs: o.spinHitEveryMs ?? 0, spun: false, homing: o.homing ?? null,
      phase: 'fly', weapon: !!o.weapon, art: o.art ?? null, ghost: !!o.ghost,
    };
    this.projectiles.push(p);
    return p;
  }

  _updateProjectiles() {
    const keep = [];
    const list = this.projectiles;
    this.projectiles = []; // 이번 틱에 새로 생긴 탄(분열 등)은 여기에 쌓였다가 다음 틱부터 움직인다
    this._flying = list;
    for (const p of list) {
      let alive = true;
      if (p.phase === 'spin') alive = this._spinHeroProjectile(p);
      else {
        const steps = Math.max(1, Math.ceil((len(p.vx, p.vy) * DT) / 0.3));
        for (let s = 0; s < steps && alive; s++) {
          if (p.owner === 'hero') {
            alive = this._steerHeroProjectile(p);
            if (!alive) break;
          } else if (p.turnMs > 0) this._steerMonsterProjectile(p, DT / steps);
          p.x += (p.vx * DT) / steps;
          p.y += (p.vy * DT) / steps;
          p.left -= (len(p.vx, p.vy) * DT) / steps;
          if (p.owner === 'hero') alive = this._stepHeroProjectile(p);
          else if (p.owner === 'pet') alive = this._stepPetProjectile(p);
          else alive = this._stepMonsterProjectile(p);
          if (alive && p.left <= 0 && (p.phase ?? 'fly') === 'fly') alive = p.owner === 'hero' ? this._heroProjectileEnd(p) : false;
          if (p.phase === 'spin') break;
        }
      }
      if (alive) keep.push(p);
      else this.events.push({ type: 'projectileEnd', uid: p.uid, x: p.x, y: p.y, owner: p.owner, element: p.element });
    }
    this._flying = null;
    this.projectiles = [...keep, ...this.projectiles];
  }

  /** 유도(유령 검기)와 귀환(부메랑) 탄의 방향을 고친다. 귀환 탄이 영웅에게 닿으면 false */
  _steerHeroProjectile(p) {
    if (p.phase === 'return') {
      const h = this.hero;
      const d = len(h.x - p.x, h.y - p.y);
      if (d < 0.45) return false;
      const [nx, ny] = norm(h.x - p.x, h.y - p.y);
      p.vx = nx * p.speed * 1.15;
      p.vy = ny * p.speed * 1.15;
      return true;
    }
    if (p.homing && !p.homing.dead) {
      const [nx, ny] = norm(p.homing.x - p.x, p.homing.y - p.y);
      p.vx = nx * p.speed;
      p.vy = ny * p.speed;
    }
    return true;
  }

  /** 사거리 끝이나 벽: 폭발 → (무기 투척) 제자리 회전 → (귀환) 돌아오기, 아니면 사라진다 */
  _heroProjectileEnd(p) {
    if (p.explodeRadius > 0 && !p.exploded) {
      p.exploded = true;
      this._explode(p.x, p.y, p.explodeRadius, p.damage, p.blockDamage, p.element, null, p.src);
    }
    if (p.spinMs > 0 && !p.spun) {
      p.phase = 'spin';
      p.spinLeft = p.spinMs;
      p.spinNext = 0;
      this.events.push({ type: 'throwSpin', uid: p.uid, x: p.x, y: p.y });
      return true;
    }
    return this._startReturn(p);
  }

  /** 6A 귀환: 영웅 쪽으로 돌아오며 다시 친다 (피해 boomerang배, 무기 폭풍이면 무한 관통) */
  _startReturn(p) {
    if (!p.boomerang || p.returned) return false;
    p.phase = 'return';
    p.returned = true;
    p.hitSet = new Set();
    p.damage *= p.boomerang;
    p.blockDamage *= p.boomerang;
    p.pierce = p.src?.returnPierceAll ? Infinity : 0;
    p.explodeRadius = 0;
    p.left = Infinity;
    this.events.push({ type: 'boomerang', uid: p.uid, x: p.x, y: p.y });
    return true;
  }

  /** 끝점 회전: spinHitEveryMs마다 둘레 적과 그 칸 암반을 친다 */
  _spinHeroProjectile(p) {
    p.prevX = p.x;
    p.prevY = p.y;
    p.spinLeft -= TICK_MS;
    p.spinNext -= TICK_MS;
    if (p.spinNext <= 0) {
      p.spinNext = p.spinHitEveryMs || 120;
      for (const m of [...this.monsters]) {
        if (!m.dead && len(m.x - p.x, m.y - p.y) <= 0.8 + m.radius) this._hitMonster(m, p.damage * 0.5, p.x, p.y, { element: p.element, src: p.src });
      }
      const tx = Math.round(p.x);
      const ty = Math.round(p.y);
      if (this.map.isBreakable(tx, ty)) this._hitTile(tx, ty, p.blockDamage * 0.5, p.src);
    }
    if (p.spinLeft > 0) return true;
    p.spun = true;
    return this._startReturn(p);
  }

  _stepHeroProjectile(p) {
    const tx = Math.round(p.x);
    const ty = Math.round(p.y);
    const returning = p.phase === 'return';
    if (!returning && this.map.isSolid(tx, ty)) {
      const basic = p.gemId === 'basic';
      if (this._hitTile(tx, ty, p.blockDamage, p.src, null, basic) && basic) this._miningRhythm();
      if (basic) this._mineSplash(tx, ty, p.blockDamage, p.element);
      // 무기 투척은 벽 앞에서 돈다 (벽 속에 박히지 않게 한 걸음 물린다)
      if (p.spinMs > 0 && !p.spun) {
        const [nx, ny] = norm(p.vx, p.vy);
        p.x -= nx * 0.35;
        p.y -= ny * 0.35;
      }
      return this._heroProjectileEnd(p);
    }
    for (const m of this.monsters) {
      if (p.hitSet.has(m) || len(m.x - p.x, m.y - p.y) > m.radius + p.radius) continue;
      p.hitSet.add(m);
      const hit = { element: p.element, slow: p.slow, src: p.src };
      if (m.def.immortal) hit.stack = { x: p.x, y: p.y, count: p.chain + p.pierce }; // 7B 연쇄·관통은 거암의 옆 칸을 더 친다
      this._hitWithChain(m, p.damage, hit, p.chain, p.src?.chainPower);
      if (p.fork > 0 && !p.forked && !returning) this._forkProjectile(p, m);
      if (p.pierce > 0) {
        p.pierce -= 1;
        continue;
      }
      if (returning) return false;
      if (p.explodeRadius > 0) {
        p.exploded = true;
        this._explode(p.x, p.y, p.explodeRadius, p.damage, p.blockDamage, p.element, m, p.src);
      }
      return this._startReturn(p);
    }
    return true;
  }

  /** 6A 분리: 처음 맞힌 자리에서 좌우 ±forkAngle로 2갈래. 갈라진 탄은 다시 갈라지지 않는다 */
  _forkProjectile(p, m) {
    p.forked = true;
    const src = p.src;
    const base = Math.atan2(p.vy, p.vx);
    if (src?.forkExplode) this._explode(p.x, p.y, 1, p.damage, p.blockDamage, p.element, m, src);
    this.events.push({ type: 'fork', x: p.x, y: p.y, element: p.element });
    for (const side of [-1, 1]) {
      this._spawnHeroProjectile({
        x: p.x, y: p.y, angle: base + side * src.forkAngle, speed: p.speed, range: Math.max(2.5, p.left),
        damage: p.damage * src.forkDamage, blockDamage: p.blockDamage * src.forkDamage, pierce: 0,
        explodeRadius: p.explodeRadius, chain: p.chain, element: p.element, gemId: p.gemId, radius: p.radius * 0.85,
        slow: p.slow, src, forked: true, boomerang: src.forkBoomerang ? p.boomerang : 0,
        hitSet: new Set([m]), weapon: p.weapon, art: p.art,
      });
    }
  }

  /**
   * 5C 펫 탄. 심연 망령 탄은 벽을 통과하고 노린 적을 따라간다. 용암 임프 탄은 맞으면 주변 1칸 폭발
   * @param o 7F 여러 발·독탄처럼 정의와 다른 값 { range, speed, element, homing }
   */
  _spawnPetProjectile(pet, angle, damage, o = {}) {
    const def = pet.def;
    const speed = o.speed ?? def.projSpeed;
    this.projectiles.push({
      uid: this.nextUid++, owner: 'pet', petId: pet.id, x: pet.x, y: pet.y, prevX: pet.x, prevY: pet.y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, left: (o.range ?? def.range) + 1.5,
      damage, radius: ABYSS_PET_AI.shotRadius, phase: !!def.phase, splash: def.kind === 'ranged' ? def.splash ?? 0 : 0, slow: def.onHit ?? null,
      poison: def.poison ?? null, pierced: def.pierce ? new Set() : null, angle,
      element: o.element ?? def.element ?? pet.id, homing: (def.phase || def.homing) && (o.homing ?? true) ? pet.target : null, speed,
    });
  }

  _stepPetProjectile(p) {
    if (p.homing && !p.homing.dead) {
      const [nx, ny] = norm(p.homing.x - p.x, p.homing.y - p.y);
      p.vx = nx * p.speed;
      p.vy = ny * p.speed;
    }
    if (!p.phase && this.map.isSolid(Math.round(p.x), Math.round(p.y))) return false;
    for (const m of [...this.monsters]) {
      if (m.dead || p.pierced?.has(m.uid) || len(m.x - p.x, m.y - p.y) > m.radius + p.radius) continue;
      this._hitMonster(m, p.damage, p.x, p.y, { element: p.element, slow: p.slow, poison: p.poison, pet: true });
      if (p.pierced) {
        p.pierced.add(m.uid);
        continue;
      }
      if (p.splash > 0) {
        this.events.push({ type: 'explosion', x: p.x, y: p.y, radius: p.splash, element: p.element, small: true });
        for (const o of [...this.monsters]) {
          if (o !== m && !o.dead && len(o.x - p.x, o.y - p.y) <= p.splash + o.radius) this._hitMonster(o, p.damage * 0.6, p.x, p.y, { element: p.element, pet: true });
        }
      }
      return false;
    }
    return true;
  }

  /** 6G 유도 탄: 남은 유도 시간 동안 초당 turn 라디안까지만 영웅 쪽으로 휜다 */
  _steerMonsterProjectile(p, dt) {
    p.turnMs -= dt * 1000;
    const now = Math.atan2(p.vy, p.vx);
    const to = Math.atan2(this.hero.y - p.y, this.hero.x - p.x);
    const diff = Math.atan2(Math.sin(to - now), Math.cos(to - now));
    const angle = now + Math.max(-p.turn * dt, Math.min(p.turn * dt, diff));
    const speed = len(p.vx, p.vy);
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed;
  }

  _stepMonsterProjectile(p) {
    if (this.map.isSolid(Math.round(p.x), Math.round(p.y)) || this.map.safeZoneAt(p.x, p.y)) return false;
    const h = this.hero;
    if (len(h.x - p.x, h.y - p.y) <= h.radius + ABYSS_COMBAT.projectileHitRadius * 0.6) {
      this._hurtHero(p.damage, p.x, p.y, p.slow, HARM_KINDS[p.element]);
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
    this._addObjects(index);
    const rng = chunk.rng;
    const mid = (index + 0.5) * ABYSS_MAP.chunkRows;
    // 6M: 지도가 넓어진 만큼 마릿수도 늘려 밀도를 지킨다
    const { left, right } = this.map.boundsOf(Math.floor(mid));
    const count = Math.round(Math.min(ABYSS_SPAWN.max, ABYSS_SPAWN.base + ABYSS_SPAWN.perMeter * mid) * ((right - left + 1) / ABYSS_MAP.baseWidth));
    const cells = this.map.emptyCells(index).filter((p) => p.y >= ABYSS_MAP.surfaceRows + 2
      && arenaOf(p.y) === null && !isGateRow(p.y) && !this.map.safeZoneAt(p.x, p.y, VILLAGE_LAYOUT.spawnGap)
      && !this.objects.some((o) => o.kind === 'merchant' && Math.abs(o.x - p.x) <= 2 && Math.abs(o.y - p.y) <= 2)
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
      ...traitFields(def), ...extra,
    };
    this.monsters.push(m);
    return m;
  }

  /** 살아 있는 Act 보스의 권장 레벨. 데이터에 정해 둔 Act까지만 (그 너머는 null) */
  _bossAdvice(act) {
    const def = ABYSS_BOSSES[actInfo(act).boss];
    return act === def.act ? { name: def.name, need: def.recommendLevel, level: this.profile.level } : null;
  }

  /** 보스방이 가까워지면 권장 레벨보다 낮은 사람에게 관문마다 한 번 알린다 */
  _warnBossAhead() {
    const h = this.hero;
    if (this.map.isDimension) return;
    const gate = arenaOf(Math.floor(h.y) + ABYSS_MAP.bossWarnRows);
    if (gate === null || arenaOf(Math.floor(h.y)) !== null || this.bossWarned.has(gate) || this.bossGates.has(gate) || this.map.openGates.has(gate)) return;
    this.bossWarned.add(gate);
    const advice = this._bossAdvice(gate / ABYSS_MAP.bossEvery);
    if (advice && advice.level < advice.need) this.events.push({ type: 'bossAhead', ...advice });
  }

  /** 보스방 지붕은 깨지지 않고 가운데만 뚫려 있다. 지붕에 막혀 선 사람에게 입구 쪽을 한 번 알려 준다 */
  _hintArenaDoor() {
    const h = this.hero;
    const roof = Math.floor(h.y) + 1;
    const gate = this.map.isDimension ? null : arenaOf(roof);
    if (gate === null || roof !== gate - ABYSS_MAP.arenaRows) return;
    if (this.doorHints.has(gate) || this.bossGates.has(gate) || this.map.openGates.has(gate)) return;
    const dx = ABYSS_MAP.startX - Math.round(h.x);
    if (Math.abs(dx) <= 1) return;
    this.doorHints.add(gate);
    this.events.push({ type: 'arenaDoorHint', dir: Math.sign(dx), cells: Math.abs(dx) - 1 });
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
    const extraActs = Math.max(0, act - ABYSS_ACTS.length);
    const mul = ABYSS_SCALING.beyondMul ** extraActs;
    // Act 4부터는 세 보스가 돌아가며 나온다. 세기와 보상은 누가 나오든 마지막 Act 보스 기준으로 맞춘다
    const base = extraActs ? ABYSS_BOSSES[ABYSS_ACTS.at(-1).boss] : def;
    const by = gate - Math.floor(ABYSS_MAP.arenaRows / 2) + 1;
    this.boss = this._addMonster(def, ABYSS_MAP.startX, by, {
      boss: true, act, gateY: gate, radius: def.radius, awake: true,
      hp: Math.round(base.hp * mul), maxHp: Math.round(base.hp * mul), damage: base.damage * mul, exp: base.exp * mul, essence: base.essence,
      ...bossFields(def),
    });
    this.events.push({ type: 'bossSpawn', id: def.id, name: def.name, act, x: this.boss.x, y: this.boss.y });
  }

  _updateMonsters() {
    const h = this.hero;
    for (const m of [...this.monsters]) {
      if (m.dead) continue;
      if (Math.abs(m.y - h.y) > ABYSS_SPAWN.restRows || Math.abs(m.x - h.x) > ABYSS_SPAWN.restCols) continue; // 멀리 있는 몬스터는 쉰다
      this._stepMonsterElements(m);
      if (m.dead || m.def.immortal) continue;
      m.flashMs -= TICK_MS;
      m.attackCdMs -= TICK_MS;
      if (m.slowMs > 0 && (m.slowMs -= TICK_MS) <= 0) m.slowMul = 1;
      const dx = h.x - m.x;
      const dy = h.y - m.y;
      const dist = len(dx, dy);
      if (stepDisguise(this, m, dist)) continue;
      if (this.inSafeZone) m.awake = false; // 6M 마을(6Y 캠프)에 들어가면 쫓던 것을 잊는다
      else if (!m.awake && dist <= ABYSS_COMBAT.monsterAggro && this.map.fogAt(Math.round(m.x), Math.round(m.y)) === FOG.VISIBLE) m.awake = true;
      if (!m.awake) continue;
      if (m.boss && m.timers) stepBoss(this, m, dist);
      if (m.dead || m.busyMs > 0) continue; // 6G: 예고·도약·포효 중에는 멈춰 선다
      if (stepTraits(this, m, dist)) continue;
      const def = m.def;
      const [nx, ny] = norm(h.x - m.x, h.y - m.y);
      if (nx) m.facing = nx > 0 ? 1 : -1;
      const reach = ABYSS_COMBAT.monsterMeleeReach + m.radius + h.radius - 0.36;
      if (def.attack === 'ranged' && dist <= def.range) {
        if (m.attackCdMs <= 0) {
          m.attackCdMs = this._attackMs(m);
          this.projectiles.push({
            uid: this.nextUid++, owner: 'monster', id: def.id, x: m.x, y: m.y, prevX: m.x, prevY: m.y,
            vx: nx * def.projSpeed, vy: ny * def.projSpeed, left: def.range + 1, damage: m.damage, radius: 0.25,
            slow: def.slowOnHit ?? null, element: def.id,
            ...(def.homing ? { turn: (def.homing.turnDegPerSec * Math.PI) / 180, turnMs: def.homing.ms } : {}),
          });
          this.events.push({ type: 'monsterShoot', uid: m.uid, id: def.id, x: m.x, y: m.y });
        }
        // 너무 가까우면 살짝 물러난다
        if (dist < def.range * 0.5) this._moveCircle(m, -nx * def.speed * this._moveMul(m) * DT * 0.6, -ny * def.speed * this._moveMul(m) * DT * 0.6, def.phase);
        continue;
      }
      // 5C 화석 골렘 동행: 골렘이 훨씬 가까우면 근접 몬스터가 골렘을 친다 (어그로 분산)
      const tank = !m.boss && def.attack === 'melee' ? tauntTarget(this, m) : null;
      if (tank) {
        const tdx = tank.x - m.x;
        const tdy = tank.y - m.y;
        const [tx, ty] = norm(tdx, tdy);
        if (tx) m.facing = tx > 0 ? 1 : -1;
        if (len(tdx, tdy) <= ABYSS_COMBAT.monsterMeleeReach + m.radius + tank.radius - 0.36) {
          if (m.attackCdMs <= 0) {
            m.attackCdMs = this._attackMs(m);
            this.events.push({ type: 'monsterAttack', uid: m.uid, x: m.x, y: m.y, tx: tank.x, ty: tank.y, pet: tank.uid });
            hurtPet(this, tank, m.damage);
          }
        } else {
          this._moveCircle(m, tx * def.speed * this._moveMul(m) * DT, ty * def.speed * this._moveMul(m) * DT, def.phase);
        }
        continue;
      }
      if (dist <= reach) {
        if (m.attackCdMs <= 0) {
          m.attackCdMs = this._attackMs(m);
          this.events.push({ type: 'monsterAttack', uid: m.uid, x: m.x, y: m.y, tx: h.x, ty: h.y });
          if (this._hurtHero(m.damage, m.x, m.y, def.slowOnHit, HARM_KINDS[def.id]) && def.burnOnHit) burnHero(this, m.damage, def.burnOnHit);
        }
        continue;
      }
      const step = def.speed * this._moveMul(m) * DT;
      if (step <= 0) continue;
      // 벽 우회: 땅을 파거나 벽을 통과하는 몬스터가 아니면, 영웅이 안 보일 때 BFS 경로의 다음 칸으로 간다
      let [mx, my] = [nx, ny];
      if (!def.digs && !def.phase && !m.boss) {
        const wp = this._waypoint(m);
        if (wp) [mx, my] = norm(wp.x - m.x, wp.y - m.y);
      }
      const blocked = this._moveCircle(m, mx * step, my * step, def.phase);
      // 땅을 파는 몬스터는 막히면 앞 타일을 판다 (관문·벽은 못 판다)
      if (def.digs && (blocked.x || blocked.y)) {
        m.digMs -= TICK_MS;
        if (m.digMs <= 0) {
          m.digMs = 700;
          const ax = Math.abs(nx) >= Math.abs(ny);
          const tx = Math.round(m.x + (ax ? Math.sign(nx) : 0));
          const ty = Math.round(m.y + (ax ? 0 : Math.sign(ny)));
          if (this.map.isBreakable(tx, ty) && arenaOf(ty) === null && !this.map.crackAt(tx, ty)) {
            this.map.set(tx, ty, T.empty);
            this.events.push({ type: 'monsterDig', x: tx, y: ty });
          }
        }
      }
    }
  }

  // ── 5B 상자·상인·포탈 ────────────────────────────────

  /** 청크의 상자·상인·포탈을 지도에서 받아 온다. 상인 상품은 청크마다 정해진 난수로 만든다 */
  _addObjects(index) {
    for (const src of this.map.objectsIn(index)) this._placeObject(src, index);
  }

  _placeObject(src, index = 0) {
    const o = { ...src, opened: false, used: false };
    if (o.kind === 'merchant') o.stock = this._rollStock(index, o.y);
    if (o.kind === 'keeper') o.stock = this._keeperStock(o);
    if (o.kind === 'smith') o.stock = smithStock(this.seed, o.y);
    this.objects.push(o);
  }

  /** 떠돌이 상인 상품 4~6종: 장비 2~3 + 젬 1~2 + 소모품 1~2 */
  _rollStock(index, depth) {
    const M = ABYSS_MERCHANT;
    const rng = createRng((this.seed ^ Math.imul(index + 29, 0x27d4eb2f)) >>> 0);
    const n = ([lo, hi]) => lo + Math.floor(rng() * (hi - lo + 1));
    const priceMul = 1 + depth * M.pricePerMeter;
    const stock = [];
    const slots = [...ABYSS_EQUIP_SLOT_IDS];
    for (let i = 0, c = n(M.stock.equip); i < c; i++) {
      const slot = slots.length ? slots.splice(Math.floor(rng() * slots.length), 1)[0] : null;
      const tiers = Object.keys(M.equipTierWeights).map(Number);
      const tier = tiers[pickWeighted(tiers.map((t) => M.equipTierWeights[t]), rng)];
      const item = rollAbyssEquipment(rng, { depth, tier, slot });
      stock.push({ kind: 'equip', item, price: Math.round(dismantleValue(item) * M.equipPriceMul), sold: false });
    }
    // 전체 4~6종: 장비가 3종이면 젬·소모품 몫을 줄여 최대 6종에 맞춘다
    const maxTotal = M.stock.equip[1] + M.stock.gem[0] + M.stock.consumable[0] + 1;
    for (let i = 0, c = Math.min(n(M.stock.gem), maxTotal - stock.length - M.stock.consumable[0]); i < c; i++) {
      const rare = rng() < 0.5;
      // 6A: 떠돌이 상인은 확장팩 젬도 판다
      const id = rare ? pick(ALL_RARE_SUPPORT_IDS, rng) : pick(ALL_ACTIVE_IDS, rng);
      const tier = this._rollGemTier(rng, depth);
      stock.push({ kind: 'gem', id, tier, price: Math.round((rare ? M.rareRunePrice : M.activeGemPrice) * priceMul * M.tierPriceMul[tier - 1]), sold: false });
    }
    const consumables = Object.keys(ABYSS_CONSUMABLES);
    for (let i = 0, c = Math.min(consumables.length, n(M.stock.consumable), maxTotal - stock.length); i < c; i++) {
      const id = consumables.splice(Math.floor(rng() * consumables.length), 1)[0];
      stock.push({ kind: 'consumable', id, price: Math.round(ABYSS_CONSUMABLES[id].price * priceMul), sold: false });
    }
    return stock;
  }

  /** 지금 쓸 수 있는 오브젝트 목록 (차원 아레나 안이면 아레나 것) */
  get activeObjects() {
    return this.dimension ? this.dimension.objects : this.objects;
  }

  _usable(o) {
    switch (o.kind) {
      case 'chest': return !o.opened;
      case 'merchant': return true;
      case 'portal': return !o.used && this.portalCdMs <= 0;
      case 'retreat': return true;
      case 'exit': return o.active;
      case 'spring': return !o.blessed;
      case 'anvil': case 'compass': case 'furnace': case 'supply': case 'gate': return !o.used;
      case 'smith': case 'elder': case 'scholar': case 'keeper': case 'signpost': case 'tablet': return true;
      case 'warpgate': case 'guide': return true;
      default: return false;
    }
  }

  /** [F]로 쓸 수 있는 가장 가까운 오브젝트 (1.3칸 이내). HUD 안내 버튼도 이것을 읽는다 */
  nearbyInteractable() {
    if (this.outcome) return null;
    const h = this.hero;
    let best = null;
    let bestD = ABYSS_INTERACT.reach;
    for (const o of this.activeObjects) {
      if (!this._usable(o)) continue;
      const d = len(o.x - h.x, o.y - h.y);
      if (d <= bestD) {
        best = o;
        bestD = d;
      }
    }
    return best;
  }

  _interact() {
    if (this.shop) return { ok: false, reason: '상점이 열려 있습니다' };
    const o = this.nearbyInteractable();
    if (!o) return { ok: false, reason: '가까이에 쓸 수 있는 것이 없습니다' };
    switch (o.kind) {
      case 'chest':
        this._openChest(o);
        return { ok: true, kind: 'chest' };
      case 'merchant':
        this.shop = { id: o.id };
        this.input.attack = false;
        this.events.push({ type: 'shopOpen', id: o.id });
        return { ok: true, kind: 'merchant' };
      case 'keeper': case 'smith':
        this.shop = { id: o.id };
        this.input.attack = false;
        this.events.push({ type: 'shopOpen', id: o.id });
        return { ok: true, kind: o.kind };
      case 'signpost': case 'tablet': case 'elder': case 'scholar': case 'spring': case 'anvil': case 'compass': case 'furnace': case 'supply': case 'gate':
        this.input.attack = false;
        this._story(o);
        return { ok: true, kind: o.kind };
      case 'portal':
        // 자동으로 빨려 들지 않는다: 확인 창에서 enterPortal()을 보내야 들어간다
        return { ok: true, kind: 'portal', needConfirm: true };
      case 'warpgate': case 'guide':
        // 6Y: 창에서 깊이를 고르면 warpTo()를 보낸다
        this.input.attack = false;
        this.gateArmed = false;
        return { ok: true, kind: o.kind, warp: true };
      default:
        this._leaveDimension();
        return { ok: true, kind: o.kind };
    }
  }

  /** 상자는 몸이 닿아도 열린다 */
  _touchChests() {
    const h = this.hero;
    for (const o of this.activeObjects) {
      if (o.kind === 'chest' && !o.opened && len(o.x - h.x, o.y - h.y) <= ABYSS_INTERACT.touch) this._openChest(o);
    }
  }

  /** 상자를 연다. 한 번 연 상자는 다시 열리지 않는다. 6Y: 일반 상자는 재료만, 금색 상자는 장비나 높은 등급 젬이 반드시 나온다 */
  _openChest(o) {
    if (o.opened) return false;
    o.opened = true;
    this.runStats.chests += 1;
    const C = ABYSS_CHESTS.tiers[o.tier];
    if (o.tier === 'secret') {
      this.events.push({ type: 'chestOpened', id: o.id, tier: o.tier, name: C.name, x: o.x, y: o.y });
      this._openSecretChest(o);
      return true;
    }
    const rng = this.rng;
    const depth = o.depth ?? o.y;
    const { x, y } = o;
    const bonus = o.tier === 'abyss' ? 1 : 0;
    this.events.push({ type: 'chestOpened', id: o.id, tier: o.tier, name: C.name, x, y });
    // 6A: 40m부터는 젬 칸·희귀 룬 칸이 확장팩 젬까지 포함한 목록에서 고른다
    const deep = depth >= ABYSS_DROPS.sixA.fromDepth;
    const [actives, commons, rares] = deep ? [ALL_ACTIVE_IDS, ALL_COMMON_SUPPORT_IDS, ALL_RARE_SUPPORT_IDS] : [ACTIVE_GEM_IDS, COMMON_SUPPORT_IDS, RARE_SUPPORT_IDS];
    if (rng() < C.equipChance) this._gainEquipment(rollTier(rng, C.equip, ABYSS_CHESTS.equipTierWeights), depth, x, y);
    else if (rng() < C.gemChance) this._dropGem(rng() < 0.5 ? pick(commons, rng) : pick(actives, rng), x, y, C.highGem?.bonus ?? bonus, C.highGem?.minTier);
    if (C.rareRune && rng() < C.rareRune) this._dropGem(pick(rares, rng), x, y, bonus);
    const [eLo, eHi] = C.essence;
    // 6Y 양 배율: 1.3배처럼 딱 떨어지지 않는 몫은 확률로 하나 더 준다
    const scaled = (n) => (C.amountMul ? Math.floor(n * C.amountMul + rng()) : Math.round(n));
    this._dropEssence(scaled((eLo + Math.floor(rng() * (eHi - eLo + 1))) * (1 + depth * ABYSS_CHESTS.essencePerMeter)), x, y);
    const [mLo, mHi] = C.material;
    this._dropMaterial(actInfo(actOfDepth(depth)).material, scaled(mLo + Math.floor(rng() * (mHi - mLo + 1))), x, y);
    if (C.special && rng() < C.special.chance) this._dropMaterial(pick(C.special.ids, rng), 1, x, y);
    this._expeditionDrops(o.tier, depth, x, y);
    this._mythicDrops(o.tier, depth, x, y);
    return true;
  }

  /** 6Z-1 깊은 곳의 금색 상자·보스: 신화 장비와 심연의 적핵. 원정 무기는 원정 가방으로, 적핵은 쓰러져도 남는 재료로 들어간다 */
  _mythicDrops(place, depth, x, y) {
    const table = abyssMythicTable(place, this.dimension?.depth ?? depth);
    if (!table) return;
    const { id, cores } = rollMythic(this.rng, table);
    if (cores) {
      this.loot.banked.mythicCore = (this.loot.banked.mythicCore ?? 0) + cores;
      this.events.push({ type: 'loot', kind: 'material', id: 'mythicCore', count: cores, x, y, banked: true });
    }
    if (!id) return;
    if (isMythicBase(id)) {
      this._gainEquipment(MYTHIC_RARITY, this.dimension?.depth ?? depth, x, y, id);
      return;
    }
    const gear = mythicGear(id);
    this.loot.gear.push(gear);
    this.events.push({ type: 'loot', kind: 'gear', id, rarity: gear.rarity, sockets: gear.sockets, x, y });
  }

  /** 장비 하나를 굴려 바로 영구 가방에 넣는다 (가방이 가득이면 자동 분해) */
  _gainEquipment(tier, depth, x, y, base = null) {
    const item = rollAbyssEquipment(this.rng, { depth, tier, base });
    const r = addEquipment(this.profile, item);
    if (r.uid) {
      this.loot.equipment.push(r.uid);
      this.events.push({ type: 'loot', kind: 'equip', uid: r.uid, tier: item.tier, name: equipmentName(item), x, y });
    }
    this._noteAutoDismantle(r, x, y);
    return r.uid;
  }

  /** 가방 초과로 장비 하나가 정수로 분해됐으면 알린다 (5C: 새 장비 또는 가방의 가장 낮은 장비) */
  _noteAutoDismantle(r, x, y) {
    if (!r.dismantledItem) return;
    this.events.push({ type: 'equipAutoDismantled', name: equipmentName(r.dismantledItem), tier: r.dismantledItem.tier, essence: r.dismantled, x, y });
  }

  // ── 5B 떠돌이 상인 ───────────────────────────────────

  /** 열린 상점의 상품 목록 */
  get shopStock() {
    if (!this.shop) return null;
    return this.objects.find((o) => o.id === this.shop.id)?.stock ?? null;
  }

  /**
   * 정수를 낸다: 이번 판 정수를 먼저, 모자라면 보유 정수. 둘 다 0 아래로 내려가지 않는다
   * (이번 판 정수는 죽으면 일부를 잃는 쌓이는 전리품이라, 먼저 써 주는 쪽이 플레이어에게 유리하다)
   */
  _spend(price) {
    if (!(price >= 0) || price > this.availableEssence) return false;
    const fromRun = Math.min(Math.max(0, this.loot.essence), price);
    const fromProfile = price - fromRun;
    this.loot.essence -= fromRun;
    this.profile.essence -= fromProfile;
    this.ledger.spentRunEssence += fromRun;
    this.ledger.spentProfileEssence += fromProfile;
    return true;
  }

  _buy(index) {
    const stock = this.shopStock;
    if (!stock) return { ok: false, reason: '열린 상점이 없습니다' };
    const entry = stock[index];
    if (!entry) return { ok: false, reason: '없는 상품입니다' };
    if (entry.sold) return { ok: false, reason: '이미 산 상품입니다' };
    if (!this._spend(entry.price)) return { ok: false, reason: '심연의 정수가 부족합니다' };
    entry.sold = true;
    const h = this.hero;
    this.ledger.purchases.push({ kind: entry.kind, price: entry.price, id: entry.id ?? entry.item?.base });
    if (entry.kind === 'equip') {
      // 산 장비는 이번 판 전리품이 아니라 바로 가방으로 (값을 이미 냈으므로)
      const r = addEquipment(this.profile, entry.item);
      if (r.uid) this.loot.equipment.push(r.uid);
      this._noteAutoDismantle(r, h.x, h.y);
    } else if (entry.kind === 'gem') {
      addGem(this.profile, entry.id, entry.tier);
    } else if (entry.kind === 'gateKey') {
      this._gainGateKey(h.x, h.y);
    } else if (entry.kind === 'bundle') {
      for (const [id, count] of Object.entries(entry.materials)) this._bank({ kind: 'material', id, count }, h.x, h.y); // 8A 강화 촉매
    } else if (entry.kind === 'material') {
      this._bank(entry, h.x, h.y); // 6M 캠프 상인: 원정으로 바로 적립
      if (entry.id === 'mythicCore') {
        this.coreBought = true; // 7G 적핵은 어느 암시장에서든 한 판에 하나
        for (const o of this.objects) for (const e of o.kind === 'keeper' ? o.stock : []) if (e.id === 'mythicCore') e.sold = true;
      }
    } else {
      const def = ABYSS_CONSUMABLES[entry.id];
      if (def.heal) h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * def.heal));
      if (def.buff) {
        this.buffs.miningMul *= def.buff.miningMul || 1;
        this.addVision(def.buff.visionAdd || 0);
      }
    }
    this.events.push({ type: 'shopBuy', kind: entry.kind, price: entry.price, x: h.x, y: h.y });
    return { ok: true, entry };
  }

  /** 이번 탐사 동안 시야를 넓힌다 (칸) */
  addVision(cells) {
    this.buffs.visionAdd += cells;
    this._refreshStats();
    this.map.updateVision(this.hero.x, this.hero.y, this.stats.vision);
  }

  /** 8A 봉인된 석문 열쇠 하나 */
  _gainGateKey(x, y) {
    this.gateKeys += 1;
    this.events.push({ type: 'gateKey', name: GATE_KEY.name, total: this.gateKeys, x, y });
  }

  // ── 6M 이야기와 숨겨진 마을 ──────────────────────────

  /** 이야기 기록 하나를 영구 기록에 남긴다. 처음이면 true */
  _remember(id) {
    if (this.profile.storyLogs.includes(id)) return false;
    this.profile.storyLogs.push(id);
    this.events.push({ type: 'storySaved', id });
    return true;
  }

  /** 마을 안전 구역에 들어왔는지. 처음 찾은 마을은 영구 기록에 남는다 */
  _checkVillage() {
    const v = this.dimension ? null : this.map.villageAt(this.hero.x, this.hero.y);
    const key = v?.key ?? null;
    if (key === this.village) return;
    this.village = key;
    if (!v) return;
    const { discoveredVillages } = this.profile;
    if (ABYSS_VILLAGES[v.id] && !discoveredVillages.includes(v.id)) discoveredVillages.push(v.id); // 탐사 일지
    const first = this._remember(secretFoundId(key));
    if (!first && this.villagesSeen.has(key)) return;
    this.villagesSeen.add(key);
    this.events.push({ type: 'villageEntered', id: v.id, key, name: v.name, far: v.far, first, x: v.x, y: v.y });
  }

  /** 마을이나 캠프 안인지: 피해를 받지 않고 몬스터가 쫓지 않는다 */
  get inSafeZone() {
    return !this.dimension && !!this.map.safeZoneAt(this.hero.x, this.hero.y);
  }

  // ── 6Y 0m 캠프와 고대 차원문 ─────────────────────────

  /** 0m 캠프 안인지 (차원 석실은 좌표가 겹쳐도 캠프가 아니다) */
  get inCamp() {
    return !this.dimension && !!campAt(this.hero.x, this.hero.y);
  }

  /** 차원문에 다가서면 한 번 알린다 (view가 창을 연다). 멀어졌다가 다시 오면 또 알린다 */
  _checkWarpGate() {
    const h = this.hero;
    if (!this.inCamp) return;
    const gate = CAMP_GATE;
    const d = len(gate.x - h.x, gate.y - h.y);
    if (d >= ABYSS_WARP.rearm) this.gateArmed = true;
    else if (this.gateArmed && d <= ABYSS_WARP.approach) {
      this.gateArmed = false;
      this.events.push({ type: 'warpGateNear', x: gate.x, y: gate.y });
    }
  }

  /** 캠프에서 열린 체크포인트 깊이로 바로 이동한다. 그 위의 관문은 모두 열린 것으로 본다 */
  _warp(depth) {
    if (this.outcome || this.shop || this.dimension || !this.inCamp) return { ok: false, reason: '입구 캠프의 차원문에서만 이동할 수 있습니다' };
    if (!warpDepths(this.profile).includes(depth)) return { ok: false, reason: '아직 열리지 않은 깊이입니다' };
    const h = this.hero;
    const from = { x: h.x, y: h.y };
    for (let g = ABYSS_MAP.bossEvery; g <= depth; g += ABYSS_MAP.bossEvery) this.map.openGate(g);
    const y = depth + ABYSS_WARP.landing;
    this.map.clearArea(ABYSS_MAP.startX, y, 1, 1);
    this.projectiles = [];
    this.pending = [];
    this._clearSkillObjects();
    this.input.attack = false;
    this.input.skills = [];
    h.x = h.prevX = ABYSS_MAP.startX;
    h.y = h.prevY = y;
    h.dashMs = 0;
    this.miningTarget = null;
    this.profile.lastWarpDepth = depth;
    this.act = actOfDepth(y); // 구간 이름은 도착 알림이 함께 말한다
    for (const pet of this.pets) warpToHero(this, pet);
    this._afterMove();
    this.events.push({ type: 'warped', depth, act: this.act, name: actInfo(this.act).name, fromX: from.x, fromY: from.y, x: h.x, y: h.y });
    return { ok: true, depth };
  }

  /** 몬스터는 마을과 캠프 안전 구역에 들어오지 못한다 (밀려 들어와도 테두리 밖으로 되돌린다) */
  _guardVillage() {
    if (this.dimension) return;
    const { map } = this;
    for (const m of this.monsters) {
      const v = map.safeZoneAt(m.x, m.y);
      if (!v) continue;
      if (!map.safeZoneAt(m.prevX, m.prevY)) {
        [m.x, m.y] = [m.prevX, m.prevY];
        continue;
      }
      if (v.key) {
        [m.x, m.y] = [v.crackX - v.side, v.row + 0.5]; // 7G 숨은 마을 쪽에서는 틈 앞으로 내보낸다
        continue;
      }
      let [dx, dy] = norm(m.x - v.x, m.y - v.y);
      if (!dx && !dy) dy = 1;
      while (map.safeZoneAt(m.x, m.y)) {
        m.x += dx * 0.25;
        m.y += dy * 0.25;
      }
    }
  }

  /** 마을에서 받은 물건 하나를 바로 적립한다 (쓰러져도 지킨다) */
  _bank(item, x, y) {
    if (item.kind === 'equip') this._gainEquipment(item.tier, y, x, y, item.base); // 심연 방어구 선물은 심연 가방으로
    else if (item.kind === 'rune') {
      this.loot.runes.push({ id: item.id, tier: item.tier });
      this.events.push({ type: 'loot', kind: 'rune', id: item.id, tier: item.tier, x, y });
    } else {
      this.loot.banked[item.id] = (this.loot.banked[item.id] ?? 0) + item.count;
      this.events.push({ type: 'loot', kind: 'material', id: item.id, count: item.count, x, y, banked: true });
    }
  }

  /** 7G 암시장 상인 상품: 에픽~전설 장비 2종, 희귀 보조 룬 1종, 적핵(판당 1개), 물약·등불. 모두 떠돌이 상인 값에서 30% 싸다 */
  _keeperStock(o) {
    const K = KEEPER_SHOP;
    const M = ABYSS_MERCHANT;
    const rng = createRng((this.seed ^ 0x6d2b79f5 ^ Math.imul(o.y + 1, 0x27d4eb2f)) >>> 0);
    const mul = 1 + o.y * M.pricePerMeter;
    const sale = (list) => ({ list: Math.round(list), price: Math.round(list * (1 - K.discount)), sold: false });
    const slots = [...ABYSS_EQUIP_SLOT_IDS];
    const equips = Array.from({ length: K.equip.count }, () => {
      const slot = slots.splice(Math.floor(rng() * slots.length), 1)[0];
      const item = rollAbyssEquipment(rng, { depth: o.y, tier: K.equip.tiers[pickWeighted(K.equip.weights, rng)], slot });
      return { kind: 'equip', item, ...sale(dismantleValue(item) * M.equipPriceMul) };
    });
    const tier = Math.max(K.gemMinTier, this._rollGemTier(rng, o.y));
    return [
      ...equips,
      { kind: 'gem', id: pick(ALL_RARE_SUPPORT_IDS, rng), tier, ...sale(M.rareRunePrice * mul * M.tierPriceMul[tier - 1]) },
      { kind: 'material', id: 'mythicCore', count: 1, ...sale(K.corePrice * mul), sold: this.coreBought },
      ...K.consumables.map((id) => ({ kind: 'consumable', id, ...sale(ABYSS_CONSUMABLES[id].price * mul) })),
    ];
  }

  // ── 7G 깨진 틈과 비밀 보상 ───────────────────────────

  /** 틈이 부서졌다: 통로와 마을이 열리고 사람들이 나타난다 */
  _openSecret(x, y) {
    const opened = this.map.openSecret(y);
    if (!opened) return;
    const { secret, objects } = opened;
    for (const src of objects) this._placeObject(src);
    this.map.updateVision(this.hero.x, this.hero.y, this.stats.vision);
    this.events.push({ type: 'secretOpened', key: secret.key, name: secret.name, side: secret.side, x, y });
  }

  /** 젬 상자 하나를 열어 무작위 젬을 영구 가방에 넣는다 */
  _grantGem(tier, x, y, ids = ALL_GEM_IDS) {
    const id = pick(ids, this.rng);
    addGem(this.profile, id, tier);
    this.events.push({ type: 'loot', kind: 'gem', id, tier, x, y });
    return { kind: 'gem', id, tier };
  }

  /** 비밀 보상 하나를 바로 영구 기록에 넣는다 (쓰러져도 지킨다). @returns 실제로 받은 것 (대화창에 적는다) */
  _grantSecret(item, x, y) {
    switch (item.kind) {
      case 'equip': return { ...item, uid: this._gainEquipment(item.tier, y, x, y) };
      case 'gem': return this._grantGem(item.tier, x, y);
      case 'essence':
        this.profile.essence += item.count;
        this.events.push({ type: 'loot', kind: 'essence', count: item.count, x, y });
        return item;
      case 'core':
        this._bank({ kind: 'material', id: 'mythicCore', count: item.count }, x, y);
        return item;
      case 'trial':
        this.trialShards += item.count;
        this.events.push({ type: 'trialShards', count: item.count, x, y });
        return item;
      default:
        for (let i = 0; i < item.count; i++) this._gainSummonCharge(x, y, 'secret');
        return item;
    }
  }

  /** 마을 한가운데의 비밀 보물 상자 */
  _openSecretChest(o) {
    const C = SECRET_CHEST;
    const { rng } = this;
    const { x, y } = o;
    const deep = Math.min(1, y / C.fullDepth);
    const got = [
      { kind: 'equip', tier: C.equip.tiers[pickWeighted(C.equip.weights, rng)] },
      { kind: 'gem', tier: C.gem.tiers[pickWeighted(C.gem.weights, rng)] },
      { kind: 'essence', count: Math.round(C.essence[0] + (C.essence[1] - C.essence[0]) * deep) },
      ...(rng() < C.core.chance ? [{ kind: 'core', count: C.core.count }] : []),
    ];
    for (const item of got) this._grantSecret(item, x, y);
    this.events.push({ type: 'secretBanked' });
  }

  /** 학자의 가르침: 6소켓에 낀 모든 젬에 사용 경험치 (탐사마다 한 번) */
  _scholarLesson() {
    const uids = this.profile.skillBoard.sockets.filter((uid) => uid != null);
    if (this.taught) return { line: SCHOLAR_LINES.taught };
    if (!uids.length) return { line: SCHOLAR_LINES.noGem };
    this.taught = true;
    for (const uid of uids) this.gemUse[uid] = (this.gemUse[uid] ?? 0) + SCHOLAR_LESSON.exp;
    this.events.push({ type: 'secretBanked' });
    return { line: SCHOLAR_LINES.lesson, lesson: { exp: SCHOLAR_LESSON.exp, gems: uids.length } };
  }

  /** 대화창 하나를 띄운다 (창은 view가 연다) */
  _say(o, pages, extra = {}) {
    this.events.push({ type: 'dialogue', kind: o.kind, name: NPC_NAMES[o.kind], pages, x: o.x, y: o.y, ...extra });
  }

  /** 이정표·석판·장로·학자·샘에 말을 건다. 할 말은 dialogue 이벤트로 나간다 (창은 view가 연다) */
  _story(o) {
    const S = VILLAGE_STORY[o.village];
    const say = (pages, extra) => this._say(o, pages, extra);
    if (REFUGE_KINDS.includes(o.kind)) talkRefuge(this, o, say);
    else if (o.kind === 'signpost') say([CRACK_CLUES[o.clue % CRACK_CLUES.length].map((line) => line.replace('{from}', o.hint[0]).replace('{to}', o.hint[1]))]);
    else if (o.kind === 'tablet') this._readTablet(o, say);
    else if (o.kind === 'scholar') {
      const { line, lesson } = this._scholarLesson();
      say([S.scholar, this._scholarClue(), [line]], lesson ? { lesson } : {});
    }
    else if (o.kind === 'elder') {
      const gift = ABYSS_VILLAGES[o.village]?.gift; // 되풀이되는 안식처의 장로는 이야기만 한다
      const first = !!gift && this._remember(secretGiftId(o.village));
      say(first ? S.elder : S.elderAgain, first ? { gift: gift.map((item) => this._grantSecret(item, o.x, o.y)) } : {});
    } else if (o.kind === 'spring') {
      const healed = !o.used;
      if (healed) {
        o.used = true;
        this.hero.hp = this.hero.maxHp;
        this.events.push({ type: 'springHeal', x: o.x, y: o.y });
      }
      say([[healed ? '맑은 물이 상처를 모두 씻어 냈다.' : '샘이 아직 잔잔히 빛난다.', '물에 비친 빛 셋 가운데 하나를 고르자. (이번 탐사 동안)']], { choices: Object.keys(SPRING_BLESSINGS) });
    }
  }

  /** 석판: 아직 못 읽은 기록부터. 이번에 읽은 석판을 다시 보면 같은 글만 보인다 */
  _readTablet(o, say) {
    const left = LORE_IDS.filter((id) => !this.profile.storyLogs.includes(id));
    const isNew = !o.logId && left.length > 0;
    const opened = !o.logId;
    if (opened) o.logId = left[0] ?? LORE_IDS[Math.floor(this.rng() * LORE_IDS.length)];
    const log = LORE_LOGS[o.logId];
    if (isNew) this._remember(o.logId);
    const L = LORE_TABLETS;
    const mul = isNew ? 1 : L.againMul;
    const reward = opened ? {
      exp: Math.round(L.exp * (1 + o.y * L.expPerMeter) * mul), essence: Math.max(1, withEssenceBonus(L.essence * (1 + o.y * L.essencePerMeter) * mul, this.profile.codexBonus)),
    } : null;
    say([log.lines], { title: log.title, logId: o.logId, isNew, reward, collected: LORE_IDS.length - left.length + (isNew ? 1 : 0) });
    if (!opened) return;
    this._gainExp(reward.exp, o.x, o.y);
    this.loot.essence += reward.essence;
    this.events.push({ type: 'loot', kind: 'essence', count: reward.essence, x: o.x, y: o.y });
  }

  /** 못 찾은 히든 룬워드 힌트 하나, 다 찾았으면 히든 보스 단서 */
  _scholarClue() {
    const unknown = Object.values(SKILL_RUNEWORDS).filter((r) => !this.profile.runewords[r.id]);
    if (!unknown.length) return [pick(SCHOLAR_LINES.bosses, this.rng)];
    const r = pick(unknown, this.rng);
    return [SCHOLAR_LINES.runeword, `[${r.effect}] "${r.hint}"`];
  }

  /** 샘의 축복 고르기: 이번 탐사 동안 하나만. 샘 하나에서 한 번 */
  _bless(id) {
    const o = this.nearbyInteractable();
    const b = SPRING_BLESSINGS[id];
    if (!b) return { ok: false, reason: '없는 축복입니다' };
    if (o?.kind !== 'spring' || !o.used) return { ok: false, reason: '가까운 치유의 샘이 없습니다' };
    o.blessed = true;
    this.blessing = id;
    this._refreshStats();
    this.events.push({ type: 'blessed', id, name: b.name, desc: b.desc, x: o.x, y: o.y });
    return { ok: true, blessing: b };
  }

  // ── 5B 차원 포탈과 히든 보스 ─────────────────────────

  /** 포탈 둘레에서 걸어 다닐 수 있는 돌아올 칸 (없으면 포탈 칸) */
  _returnSpot(o) {
    const around = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    for (const [dx, dy] of around) {
      const x = o.x + dx;
      const y = o.y + dy;
      if (!this._hitsSolid(x, y, this.hero.radius)) return { x, y };
    }
    return { x: o.x, y: o.y };
  }

  /** 차원 포탈로 들어간다: 돌아올 자리와 포탈 사용을 먼저 기록하고 아레나로 바꾼다 */
  _enterDimension(o) {
    const h = this.hero;
    o.used = true;
    const back = this._returnSpot(o);
    const arena = new DimensionArena();
    const id = this._hiddenBossId(o.depth);
    this.dimension = {
      portalId: o.id, returnX: back.x, returnY: back.y, depth: o.depth, bossId: id, cleared: false,
      mainMap: this.map, mainMonsters: this.monsters, mainBoss: this.boss,
      objects: [
        { id: 'retreat', kind: 'retreat', x: arena.cx, y: arena.top + 1 },
        { id: 'exit', kind: 'exit', x: arena.cx, y: arena.bottom - 1, active: false },
      ],
    };
    this.map = arena;
    this.village = null;
    this.monsters = [];
    this.projectiles = [];
    this.pending = [];
    this.hazards = [];
    this._clearSkillObjects();
    this.input.attack = false;
    h.x = h.prevX = arena.cx;
    h.y = h.prevY = arena.top + 3;
    h.dashMs = 0;
    for (const pet of this.pets) warpToHero(this, pet);
    this._spawnHiddenBoss(id, arena, o.depth);
    this.events.push({ type: 'portalEnter', depth: o.depth, bossId: id, name: ABYSS_HIDDEN_BOSSES[id].name, x: h.x, y: h.y });
  }

  /** 6Z 딜 측정: 거암 하나만 있는 닫힌 석실. 몬스터도 나가는 문도 없다 */
  _enterChallenge() {
    const { arena, solid, radius, heroGap, boulder } = DPS_ABYSS;
    const h = this.hero;
    this.map = new DimensionArena(arena, solid);
    this.dimension = { depth: 0, objects: [], challenge: true };
    h.x = h.prevX = this.map.cx;
    h.y = h.prevY = this.map.cy + heroGap;
    this.facingDir = [0, -1];
    this.input.ay = -1;
    this._addMonster(boulder, this.map.cx, this.map.cy, { radius });
  }

  /** 6A: 차원 이동 때 소환물·장판을 지우고 자동 영창을 잠깐 쉰다 */
  _clearSkillObjects() {
    for (const sm of this.summons) this.events.push({ type: 'summonEnd', uid: sm.uid, kind: sm.kind, x: sm.x, y: sm.y });
    this.summons = [];
    this.fields = [];
    this.warpMs = ABYSS_SKILL_LIMITS.autoCastAfterWarpMs;
  }

  /** 아레나에서 본 지도로 돌아온다 (후퇴 포탈이든 처치 뒤 복귀 포탈이든) */
  _leaveDimension() {
    const d = this.dimension;
    if (!d) return;
    const h = this.hero;
    this.map = d.mainMap;
    this.monsters = d.mainMonsters;
    this.boss = d.mainBoss;
    this.projectiles = [];
    this.pending = [];
    this.hazards = [];
    this._clearSkillObjects();
    this.dimension = null;
    h.x = h.prevX = d.returnX;
    h.y = h.prevY = d.returnY;
    h.dashMs = 0;
    this.portalCdMs = ABYSS_PORTAL.reenterCooldownMs; // 돌아온 직후 다시 빨려 들지 않게
    for (const pet of this.pets) warpToHero(this, pet);
    this.map.updateVision(h.x, h.y, this.stats.vision);
    this.events.push({ type: 'portalExit', cleared: d.cleared, x: h.x, y: h.y });
  }

  /** 포탈 깊이와 환생 횟수로 히든 보스를 고른다 */
  _hiddenBossId(depth) {
    const n = ABYSS_HIDDEN_BOSS_IDS.length;
    const i = (Math.floor(depth / ABYSS_MAP.bossEvery) + this.profile.rebirthCount - 1) % n;
    return ABYSS_HIDDEN_BOSS_IDS[(i + n) % n];
  }

  _spawnHiddenBoss(id, arena, depth) {
    const def = ABYSS_HIDDEN_BOSSES[id];
    const rb = 1 + ABYSS_HIDDEN_BOSS_RULES.rebirthMul * Math.max(0, this.profile.rebirthCount - 1);
    const hp = Math.round(def.hp * depthScale(ABYSS_SCALING.monsterHpPerMeter, depth) * rb);
    this.boss = this._addMonster(def, arena.cx, arena.cy, {
      boss: true, hidden: true, radius: def.radius, awake: true, hp, maxHp: hp,
      damage: def.damage * depthScale(ABYSS_SCALING.monsterDamagePerMeter, depth) * rb,
      exp: def.exp * depthScale(ABYSS_SCALING.monsterExpPerMeter, depth) * rb, essenceMul: rb,
      ...bossFields(def),
    });
    this.events.push({ type: 'bossSpawn', id, name: def.name, act: this.act, hidden: true, x: arena.cx, y: arena.cy });
  }

  _monsterShot(m, angle, o) {
    this.projectiles.push({
      uid: this.nextUid++, owner: 'monster', id: o.id ?? m.id, x: m.x, y: m.y, prevX: m.x, prevY: m.y,
      vx: Math.cos(angle) * o.speed, vy: Math.sin(angle) * o.speed, left: o.range, damage: o.damage, radius: 0.25,
      slow: null, element: o.element ?? 'void', turn: o.turn ?? 0, turnMs: o.turnMs ?? 0,
    });
  }

  /** 히든 보스 처치: 정수·원정 보스 재료 확정, 아레나 가운데 심연 상자, 복귀 포탈 활성화 */
  _hiddenBossDown(m) {
    const d = this.dimension;
    const R = ABYSS_HIDDEN_BOSS_RULES;
    this.boss = null;
    this.runStats.hiddenBossKills += 1;
    this.profile.cycleBossKills += 1; // 6H 환생 정산
    this.hazards = [];
    // 반사 수정 등 남은 소환물은 함께 사라진다
    for (const o of this.monsters) o.dead = true;
    this.monsters = [];
    this._dropEssence(Math.round(m.def.essence * (m.essenceMul ?? 1)), m.x, m.y);
    this._dropMaterial(pick(R.bossMaterial, this.rng), 1, m.x, m.y);
    this._dropMaterialList(R.fixedMaterials, m.x, m.y);
    this._expeditionDrops('hiddenBoss', m.y, m.x, m.y);
    this._mythicDrops('hiddenBoss', m.y, m.x, m.y);
    if (this.rng() < ABYSS_DROPS.bossGem.hiddenRare) this._dropGem(this._pickFair(RARE_SUPPORT_6A_IDS), m.x, m.y, 1); // 6A 확장팩 희귀 룬
    // 소환권 (망령 동행 시 ×1.2)
    if (this.rng() < ABYSS_SUMMON_CHARGES.hiddenBossChance * (this.stats.rareDropMul ?? 1)) this._gainSummonCharge(m.x, m.y, 'hiddenBoss');
    if (d) {
      d.cleared = true;
      const arena = this.map;
      d.objects.push({ id: `dim-chest-${d.portalId}`, kind: 'chest', tier: 'abyss', x: arena.cx, y: arena.cy, depth: d.depth, opened: false });
      const exit = d.objects.find((o) => o.kind === 'exit');
      if (exit) exit.active = true;
    }
    this.events.push({ type: 'hiddenBossDown', id: m.def.id, name: m.def.name, x: m.x, y: m.y });
  }

  // ── 5B 몬스터 벽 우회 ───────────────────────────────

  /** 몬스터에서 영웅까지 곧게 가도 벽에 걸리지 않는지 */
  _clearLine(m) {
    const h = this.hero;
    const d = len(h.x - m.x, h.y - m.y);
    const steps = Math.ceil(d / 0.3);
    const r = m.radius * 0.9;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this._hitsSolid(m.x + (h.x - m.x) * t, m.y + (h.y - m.y) * t, r)) return false;
    }
    return true;
  }

  /**
   * 영웅이 곧게 보이지 않으면 BFS 경로의 다음 칸 중심을 돌려준다 (곧게 가면 되면 null)
   * repathMs마다 반경 radius칸 안을 maxNodes개까지만 찾는다. 영웅에 닿지 못하면 영웅에 가장 가까운 칸으로
   */
  _waypoint(m) {
    if (this._clearLine(m)) {
      m.path = null;
      return null;
    }
    m.repathMs = (m.repathMs ?? 0) - TICK_MS;
    if (!m.path || m.repathMs <= 0) {
      m.repathMs = ABYSS_PATHING.repathMs;
      m.path = this.findPath(m.x, m.y, this.hero.x, this.hero.y);
    }
    while (m.path && m.path.length && len(m.path[0].x - m.x, m.path[0].y - m.y) < 0.2) m.path.shift();
    return m.path?.[0] ?? null;
  }

  /**
   * 소규모 BFS 길찾기 (4방향, 반경·노드 상한). 칸 목록(시작 칸 제외)을 돌려준다
   * @returns {{x, y}[]}
   */
  findPath(fromX, fromY, toX, toY) {
    const { radius, maxNodes } = ABYSS_PATHING;
    const sx = Math.round(fromX);
    const sy = Math.round(fromY);
    const tx = Math.round(toX);
    const ty = Math.round(toY);
    const key = (x, y) => y * 4096 + x;
    const prev = new Map([[key(sx, sy), null]]);
    const queue = [[sx, sy]];
    let best = [sx, sy];
    let bestD = Math.abs(tx - sx) + Math.abs(ty - sy);
    let found = false;
    search: for (let qi = 0; qi < queue.length; qi++) {
      const [x, y] = queue[qi];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        const k = key(nx, ny);
        if (prev.has(k) || Math.abs(nx - sx) > radius || Math.abs(ny - sy) > radius) continue;
        if (this.map.isSolid(nx, ny)) continue;
        prev.set(k, [x, y]);
        if (nx === tx && ny === ty) {
          found = true;
          break search;
        }
        queue.push([nx, ny]);
        const dist = Math.abs(tx - nx) + Math.abs(ty - ny);
        if (dist < bestD) {
          bestD = dist;
          best = [nx, ny];
        }
        if (prev.size >= maxNodes) break search; // 노드 상한: 지금까지 찾은 칸 중 영웅에 가장 가까운 칸으로
      }
    }
    const end = found ? [tx, ty] : best;
    const path = [];
    let cur = end;
    while (cur && !(cur[0] === sx && cur[1] === sy)) {
      path.push({ x: cur[0], y: cur[1] });
      cur = prev.get(key(cur[0], cur[1]));
    }
    return path.reverse();
  }

  // ── 5C 초음파 박쥐 펄스 ─────────────────────────────

  /** 박쥐가 동행하면 everyMs마다 반경 안의 상자·광맥·상인·포탈 위치를 잠시 드러낸다 (안개 너머도) */
  _stepPulse() {
    for (const mark of this.pulseMarks) mark.leftMs -= TICK_MS;
    this.pulseMarks = this.pulseMarks.filter((mk) => mk.leftMs > 0);
    const P = this.stats.pulse;
    if (!P) return;
    this.pulseMs -= TICK_MS;
    if (this.pulseMs > 0) return;
    this.pulseMs = P.everyMs;
    const h = this.hero;
    const marks = [];
    for (const o of this.activeObjects) {
      if (!this._usable(o) || len(o.x - h.x, o.y - h.y) > P.radius) continue;
      marks.push({ kind: o.kind === 'chest' ? 'chest' : o.kind, x: o.x, y: o.y, leftMs: P.showMs });
    }
    if (!this.dimension) {
      const r = Math.ceil(P.radius);
      for (let y = Math.max(0, Math.round(h.y) - r); y <= Math.round(h.y) + r; y++) {
        for (let x = Math.round(h.x) - r; x <= Math.round(h.x) + r; x++) {
          if (!this.map.inside(x, y) || len(x - h.x, y - h.y) > P.radius) continue;
          if (tileDef(this.map.get(x, y))?.vein) marks.push({ kind: 'vein', x, y, leftMs: P.showMs });
        }
      }
    }
    // 7G 깨진 틈은 12칸 안에 메아리가 닿을 때만 벽 끝에 희미하게 비친다 (미니맵에는 나오지 않는다)
    const s = this.dimension ? null : this.map.secrets.near(Math.round(h.y), CRACK_ECHO);
    if (s && !s.open && len(s.crackX - h.x, s.row + 0.5 - h.y) <= CRACK_ECHO) marks.push({ kind: 'secret', x: s.crackX, y: s.row + 0.5, leftMs: P.showMs });
    this.pulseMarks = marks;
    this.events.push({ type: 'petPulse', x: h.x, y: h.y, radius: P.radius, count: marks.length });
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
      chests: this.runStats.chests, hiddenBossKills: this.runStats.hiddenBossKills, ledger: this.ledger,
      trialShards: this.trialShards,
      captures: this.captures, summonChargesGained: this.summonChargesGained,
      share: this.tally.result(),
      slainBy: this.outcome === 'dead' && this.boss && !this.boss.dead && this.boss.act ? this._bossAdvice(this.boss.act) : null, // 보스에게 졌으면 권장 레벨
    };
  }

  /** HUD용 스킬 칸 상태. auto: 자동 영창이 이어졌으면 켬(true)·끔(false), 아니면 null */
  skillSlots() {
    const h = this.hero;
    const slot = (key) => {
      const s = this.skills[key];
      return s ? { key, name: s.name, gemId: s.gemId, runeword: s.runeword, cdMs: Math.max(0, h.skillCd[key]), maxMs: s.cooldownMs, auto: s.autoCast ? autoCastOn(this.profile, key) : null } : { key, name: null };
    };
    return [slot('q'), slot('e'), { key: 'dash', name: '대시', cdMs: Math.max(0, h.dashCdMs), maxMs: this.dashCooldownMs }];
  }
}

const pick = (list, rng) => list[Math.floor(rng() * list.length)];
const ALL_GEM_IDS = Object.keys(ABYSS_GEMS);

export { ABYSS_TILES };
