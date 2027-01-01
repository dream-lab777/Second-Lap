import Phaser from 'phaser';
import { GameState } from '../core/GameState.js';
import { summon, rallyAt, rallyCall, buyRelic, chooseRelic, resetMastery, mergeUnits, summonAbyssHero } from '../core/commands.js';
import { cleanAbyss, addGem, heroStats } from '../core/abyss/abyssProfile.js';
import { artifactBonus, recordBossKill } from '../core/abyss/abyssPets.js';
import { buildAbyssHero } from '../core/abyssHero.js';
import { cleanProgress, cleanRaids, afterRun, afterRaid, chooseStage, addLoot } from '../core/metaProgress.js';
import { cleanForge, buildEquipment, applyRuneUse, addForgeLoot } from '../core/forgeLogic.js';
import { unlockedRaids } from '../core/stageProgress.js';
import { cleanDpsChallenge, expeditionSetup, localDate } from '../core/dpsChallenge.js';
import { titleMods } from '../core/trialShopLogic.js';
import { mergeMods } from '../core/statCalculator.js';
import { codexMods } from '../core/codexProgress.js';
import { codexOf, noteExpedition } from './missionRecords.js';
import { preloadBoulder } from '../view/BoulderView.js';
import { clearEntry, dpsEntry, expeditionEntry, isDpsEntry, lobbyEntry } from '../core/sceneEntry.js';
import { DpsRun } from './dpsRun.js';
import { PauseControl } from './pauseControl.js';
import { GuideRun } from './guideRun.js';
import { expeditionStep } from '../core/tutorial.js';
import { poolEntry } from '../data/monsterPool.js';
import { bossCaptureChip } from '../view/bossCaptureChip.js';
import { applyFeel, vibrate } from '../view/feel.js';
import { buildTag } from '../core/focus.js';
import { showsDamageNumbers, gameSpeedOf, nextGameSpeed } from '../core/saveStorage.js';
import { getSave } from './sharedSave.js';
import { TILE, COLORS, RARITY_VIEW, THEME_VIEW, EXP_TILE_VIEW, CAMERA_VIEW, RAID_VIEW, BOSS_VIEW, MOB_FX, ABYSS_HERO_VIEW, DPS_VIEW, GUIDE_VIEW, ABYSS_VIEW, toCell, toWorld } from '../view/theme.js';
import { CameraControl } from '../view/CameraControl.js';
import { createTextures } from '../view/textures.js';
import { createAbyssMobTextures } from '../view/abyssTextures.js';
import { LumpView } from '../view/LumpView.js';
import { UnitView } from '../view/UnitView.js';
import { MonsterView } from '../view/MonsterView.js';
import { MobFxView } from '../view/MobFxView.js';
import { ProjectileView } from '../view/ProjectileView.js';
import { HealthBarView } from '../view/HealthBarView.js';
import { EffectsView } from '../view/EffectsView.js';
import { VfxManager } from '../view/VfxManager.js';
import { RallyView } from '../view/RallyView.js';
import { HudView } from '../view/HudView.js';
import { AudioControl } from '../audio/audioControl.js';
import { battleTrack } from '../audio/bgmPlayer.js';
import { DamageNumberView } from '../view/DamageNumberView.js';
import { LootView } from '../view/LootView.js';
import { DropView } from '../view/DropView.js';
import { RareBanner } from '../view/RareBanner.js';
import { dropTier, isTreasure } from '../view/dropArt.js';
import { BOSS_CAST_TIPS, DROP_FX } from '../view/theme.js';
import { forgeLoadout } from '../view/weaponSpriteMapper.js';
import { RaidView } from '../view/RaidView.js';
import { BossPatternView } from '../view/BossPatternView.js';
import { preloadSheets, preloadTiles, preloadDrops, preloadWeapons, smoothDrops, smoothShrink, smoothTiles, tileKey } from '../view/assetLoader.js';

const MAX_FRAME_MS = 250; // 탭 전환 등으로 프레임이 크게 밀렸을 때 상한
const SAVE_GAP_MS = 3000;
const CLEAR_DELAY_MS = 1900;
const DEFEAT_DELAY_MS = 900;
const GROUND_SPAN = 5; // 바닥 타일을 까는 넓이 (맵 크기의 배수)
const VIEW_PAD = 1.5; // 덩어리 둘레로 남겨 보여 줄 빈 땅(칸)
const HIT_SOUNDS = { pickaxe: 'hitPickaxe', sword: 'hitSword', mage: 'hitMage', hammer: 'hitHammer' };

/** 6B: 화상·빙결 중인 몬스터 (보간 위치) */
const statusList = (monsters, alpha) => monsters
  .filter((m) => m.alive && (m.burn || m.chillLeft > 0))
  .map((m) => ({
    x: m.prevX + (m.x - m.prevX) * alpha, y: m.prevY + (m.y - m.prevY) * alpha,
    burning: !!m.burn, chilled: m.chillLeft > 0, size: m.def.bodyRadius ?? 0.4,
  }));

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  /** 6C: 목록에 있는 정식 그림만 읽는다. 없으면 코드 도트 */
  preload() {
    preloadSheets(this, ['unit', 'unitBase', 'boss', 'abyssClass', 'abyssBase', 'mob', 'abyssMonster', 'abyssBoss', 'expObject']);
    preloadTiles(this, 'tile_exp_');
    preloadDrops(this);
    const save = getSave();
    preloadWeapons(this, Object.values(forgeLoadout(cleanForge(save.get('forge')), cleanAbyss(save.get('abyss')))).map((look) => look.weapon.art).filter(Boolean));
    if (isDpsEntry(this.sys.settings.data)) preloadBoulder(this);
  }

  /** @param data 로비 출격이나 restart로 넘긴 { stage } 또는 보스 토벌전 { raid }, 딜 측정 { dps: true } */
  create(data) {
    this.toldCasts = new Set(); // 이번 판에 알린 보스 패턴
    createTextures(this);
    createAbyssMobTextures(this);
    smoothTiles(this, 'tile_exp_');
    smoothDrops(this);
    this.save = getSave();
    applyFeel(this.save.get('settings'));
    this.runSaved = false;
    const dps = isDpsEntry(data);
    this.skipSave = dps; // 6Z 딜 측정은 숙련도·룬 경험치·스테이지 진행을 건드리지 않는다
    const progress = cleanProgress(this.save.get('progress'));
    // 토벌전은 열린 것만 들어갈 수 있다. 스테이지 진행은 바꾸지 않는다
    const raid = data?.raid && unlockedRaids(progress).includes(data.raid) ? data.raid : null;
    const stageNumber = chooseStage(progress, data?.stage ?? progress.current).current;
    if (!raid && !dps) this.save.set('progress', { ...progress, current: stageNumber });

    // 5C: 심연에서 포획한 펫의 원정 아티팩트와 심연 영웅 소환 (세이브 전체가 아니라 계산한 결과만 넘긴다)
    const abyss = cleanAbyss(this.save.get('abyss'));
    const forge = cleanForge(this.save.get('forge'));
    this.codex = codexOf(this.save);
    this.pickaxeBlocks = this.save.get('mastery', {}).pickaxe ?? 0;
    this.state = new GameState({
      stageNumber, raid, seed: Math.floor(Math.random() * 2 ** 32), mastery: this.save.get('mastery', {}),
      equipment: buildEquipment(forge), // 로비에서 장착한 대장간 장비
      artifacts: artifactBonus(abyss.pets.captured),
      abyssHero: buildAbyssHero(abyss),
      summonCharges: abyss.expeditionSummonCharges,
      bossCapture: dps ? null : { stat: heroStats(abyss).captureStat, pity: abyss.pets.bossCapturePity }, // 7F
      raids: cleanRaids(this.save.get('raids')), // 6I 토벌전을 깬 보스는 준보스로 숨는다
      bonusMods: mergeMods([titleMods(cleanDpsChallenge(this.save.get('dpsChallenge'))) ?? {}, codexMods(this.codex) ?? {}]), // 6Z-2 칭호의 모든 피해 + 7E-2 도감 수집 보너스
      ...(dps ? { ...expeditionSetup(localDate(new Date())), summonCharges: 0 } : {}),
    });
    const look = THEME_VIEW[this.state.stage.theme.id];
    this.cameras.main.setBackgroundColor(look.ground);
    this.worldSize = this.state.grid.size * TILE;
    const themeId = this.state.stage.theme.id;
    this._drawGround(themeId);

    this.lumpView = new LumpView(this, this.state.grid, look.tint, themeId);
    this.unitView = new UnitView(this, forgeLoadout(forge, abyss));
    this.monsterView = new MonsterView(this);
    this.projectileView = new ProjectileView(this);
    this.mobFx = new MobFxView(this);
    this.healthBars = new HealthBarView(this);
    this.effects = new EffectsView(this, tileKey(this, `tile_exp_${themeId}_inner`) ? EXP_TILE_VIEW.debris[themeId] : {}, themeId);
    this.vfx = new VfxManager(this, { lumpView: this.lumpView, effects: this.effects });
    this.rallyView = new RallyView(this);
    this.audio = new AudioControl(this.save);
    this.sfx = this.audio.sfx;
    this.damageNumbers = new DamageNumberView(this);
    this.damageNumbers.setEnabled(showsDamageNumbers(this.save.get('settings')));
    this.speed = dps ? 1 : gameSpeedOf(this.save.get('settings')); // 배속: core 시간만 빨라진다 (연출 시간은 그대로)
    this.loot = new LootView(this);
    // 6K 실물 드롭: 바닥에 떨어졌다가 흡수될 때 전리품 칸으로 날아간다
    this.drops = new DropView(this, { vfx: this.vfx, sfx: this.sfx, onAbsorb: (e, x, y) => this.loot.gain({ ...e, x, y }) });
    this.raidView = new RaidView(this);
    this.bossPatterns = new BossPatternView(this);
    this.hud = new HudView({
      onSummon: (count) => this.state.applyCommand(summon(count)) && this.guide.done('summon'),
      onBuyRelic: () => this.state.applyCommand(buyRelic()),
      onChooseRelic: (id) => this.state.applyCommand(chooseRelic(id)) && this.guide.done('relic'),
      onNextStage: () => this._startStage(this.state.stage.number + 1),
      onRetry: () => this._retry(),
      // 6W [집결]: 보스 → 드러난 코어 → 지금 보는 화면 가운데로 한 번 부른다
      onRally: () => {
        const { centerX, centerY } = this.cameras.main.worldView;
        this.state.applyCommand(rallyCall(toCell(centerX), toCell(centerY)));
      },
      onMerge: (weaponId) => this.state.applyCommand(mergeUnits(weaponId)),
      onSummonHero: () => this._summonHero(),
      onPause: () => this.pauses.open(),
      onCycleSpeed: () => {
        this.speed = nextGameSpeed(this.speed);
        this.save.set('settings', { ...this.save.get('settings', {}), gameSpeed: this.speed });
        return this.speed;
      },
      onLobby: () => this._toLobby(),
      onGear: () => this._toLobby('party'),
      onResetMastery: () => {
        this.state.applyCommand(resetMastery());
        this._saveMastery();
      },
      onExportSave: () => {
        this._saveMastery();
        return this.save.exportText();
      },
      onImportSave: (text) => {
        const result = this.save.importText(text);
        if (result.ok) {
          // 지금 판의 숙련도로 덮어쓰지 않도록 저장을 건너뛰고 로비로 간다
          this.skipSave = true;
          this.time.delayedCall(900, () => this.scene.start('LobbyScene', lobbyEntry()));
        }
        return result;
      },
    });
    this.rare = new RareBanner(this.hud.picks);
    this.hud.setStage(this.state.stage);
    this.hud.setSpeed(this.speed);
    this.dps = dps ? new DpsRun(this, {
      mode: 'expedition', meter: this.state.challenge, center: this.state.grid.arenaCenter, meta: () => ({ who: buildTag(this.state.relics), level: null }), // 7D 끝난 순간의 빌드
    }) : null;

    // 짧게 누르면 그 자리로 한 번 집결, 끌면 맵 이동, 두 손가락·휠은 확대 (view/CameraControl.js)
    this.camera = new CameraControl(this, {
      bounds: dps ? this.dps.viewBounds() : blockBounds(this.state.grid),
      field: { minX: 0, minY: 0, maxX: this.state.grid.size - 1, maxY: this.state.grid.size - 1 },
      pad: dps ? 0 : VIEW_PAD,
      minCellPx: dps ? 0 : undefined,
      onTap: (pointer) => {
        const { x, y } = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        if (this.state.applyCommand(rallyAt(toCell(x), toCell(y)))) this.guide.done('aim');
      },
    });

    const saveNow = () => this._saveMastery();
    this.time.addEvent({ delay: SAVE_GAP_MS, loop: true, callback: saveNow });
    window.addEventListener('pagehide', saveNow);

    this.guide = new GuideRun(this.save);
    const lose = dps ? '' : '이번 판 재료는 받지 못합니다';
    this.pauses = new PauseControl(this, {
      buttons: [
        { id: 'resume', label: '계속하기', cls: 'primary' },
        { id: 'retry', label: '바로 재도전', sub: lose, run: () => this._retry() },
        { id: 'settings', label: '설정' },
        { id: 'lobby', label: '로비로', sub: lose, run: () => this._toLobby() },
      ],
      canOpen: () => !this.state.isOver && !this.state.isPaused && !this.hud.isMasteryOpen,
      onOpen: () => this.hud.closePops(),
      onHidden: saveNow,
    });
    this.input.keyboard?.on('keydown-ESC', () => this.pauses.open()); // 열린 창이 있으면 overlayDismiss가 먼저 그 창을 닫는다

    this._fitCamera();
    this.scale.on('resize', this._fitCamera, this);
    this.events.once('shutdown', () => {
      clearEntry(this);
      saveNow();
      this.pauses.destroy();
      this.guide.destroy();
      this.dps?.destroy();
      this.dps = null;
      this.hud.destroy();
      this.sfx.destroy();
      this.loot.clear();
      this.rare.destroy();
      window.removeEventListener('pagehide', saveNow);
      this.scale.off('resize', this._fitCamera, this);
    });
  }

  update(time, delta) {
    if (!this.hud.isMasteryOpen) this.state.update(Math.min(delta, MAX_FRAME_MS) * this.speed);
    this._playEvents(this.state.drainEvents());
    this.dps?.update(time);
    this.audio.play(battleTrack(this.state));
    this.lumpView.shimmer = this.state.coreShimmer && !this.state.isOver;
    this.lumpView.update(time, delta);
    this.vfx.update(delta);
    this.effects.update(delta);
    this.drops.update(delta);
    this.damageNumbers.update(delta);
    const { units, monsters, projectiles, tickAlpha, isOver, result } = this.state;
    this.unitView.update(units, tickAlpha, time, delta, result === 'clear');
    this.monsterView.update(monsters, tickAlpha, time, delta);
    this.bossPatterns.update(isOver ? [] : monsters, tickAlpha, time, delta);
    this.vfx.drawStatus(statusList(monsters, tickAlpha));
    this.projectileView.update(isOver ? [] : projectiles, tickAlpha, delta);
    this.mobFx.update(this.state, tickAlpha, time);
    this.healthBars.update(units, result === 'clear' ? [] : monsters, tickAlpha, (id) => this.unitView.barLift(id));
    if (isOver) this.rallyView.clear();
    this.rallyView.update(time, delta);
    if (this.state.isRaid) this.raidView.update(this.state, tickAlpha, time);
    this.hud.update(this.state);
    this._guide();
  }

  /** 7E-1 맥락형 안내: 지금 단계가 가리키는 단추·암석·유물 창 */
  _guide() {
    const { state } = this;
    const quiet = this.dps || state.isRaid || state.isOver || this.hud.isMasteryOpen;
    const step = quiet ? null : expeditionStep(this.guide.tut, {
      stage: state.stage.number, units: state.units.length, canMerge: state.canMerge(), canSummon: state.canSummon(), relicOffer: !!state.relicOffer,
    });
    const el = { summon: 'summon-one', merge: 'merge-all', relic: 'relic-title' }[step];
    this.guide.show(step, el ? document.getElementById(el) : step && this._rockRect(), { ring: step !== 'relic' });
  }

  /** 화면 가운데에서 가장 가까운 암석 둘레의 화면 좌표 */
  _rockRect() {
    const { worldView: v, zoom } = this.cameras.main;
    const [cx, cy] = [toCell(v.centerX), toCell(v.centerY)];
    let best = null;
    let near = Infinity;
    for (const b of this.state.grid.blocks) {
      if (!b || b.hp <= 0) continue;
      const d = (b.x - cx) ** 2 + (b.y - cy) ** 2;
      if (d < near) [near, best] = [d, b];
    }
    if (!best) return null;
    const box = this.game.canvas.getBoundingClientRect();
    const k = (box.width / this.scale.gameSize.width) * zoom;
    const s = GUIDE_VIEW.aimPx;
    return { left: box.left + (toWorld(best.x) - v.x) * k - s / 2, top: box.top + (toWorld(best.y) - v.y) * k - s / 2, width: s, height: s };
  }

  _retry() {
    if (this.dps) this.scene.restart(dpsEntry());
    else if (this.state.isRaid) this.scene.restart(expeditionEntry({ raid: this.state.stage.raid.id }));
    else this._startStage(this.state.stage.number);
  }

  /** 판 도중이면 이번 판 재료는 잃는다 (숙련도는 저장) */
  /** @param tab 로비에서 바로 열 탭 */
  _toLobby(tab = null) {
    if (this.dps) return void this.dps.toLobby();
    this._saveMastery();
    this.scene.start('LobbyScene', lobbyEntry({ tab }));
  }

  _startStage(stageNumber) {
    this.save.set('progress', chooseStage(this.save.get('progress'), stageNumber));
    this.scene.restart(expeditionEntry({ stage: stageNumber }));
  }

  /** 5C [심연 영웅 소환]: 성공하면 소환권 1개를 세이브에서 바로 뺀다 (판 결과와 무관하게 영구 소모) */
  _summonHero() {
    if (!this.state.applyCommand(summonAbyssHero())) return;
    const abyss = cleanAbyss(this.save.get('abyss'));
    abyss.expeditionSummonCharges = Math.max(0, abyss.expeditionSummonCharges - 1);
    this.save.set('abyss', abyss);
  }

  /** 7F 원정 보스 포획 판정: 잡았든 못 잡았든(천장) 심연 세이브에 바로 남긴다. 이 판이 패배로 끝나도 지킨다 */
  _bossCaptureRoll({ id, caught, x, y }) {
    const abyss = cleanAbyss(this.save.get('abyss'));
    const r = recordBossKill(abyss, id, caught);
    this.save.set('abyss', abyss);
    if (!r) return;
    this.effects.shockwave(x, y, TILE * 6, 620, ABYSS_VIEW.pets.boss.ring);
    this.effects.shockwave(x, y, TILE * 3.5, 460, ABYSS_VIEW.pets.boss.ring2);
    this.sfx.play('bossCapture');
    vibrate('mythic');
    this.hud.picks.show(bossCaptureChip({ ...r, name: poolEntry(id).name }));
  }

  /** 심연 영웅 도착: 청록 소용돌이가 모였다가 금빛 착지 충격파 */
  _heroArrives(e) {
    const V = ABYSS_HERO_VIEW;
    this.sfx.play('heroArrive');
    this.effects.shockwave(e.x, e.y, TILE * 4, 500, V.warpColor);
    this.time.delayedCall(420, () => {
      this.effects.shockwave(e.x, e.y, TILE * 2.6, 380, V.aura);
      this.effects.pop('powerCrystal', e.x, e.y, 24);
      this.effects.shake(220, 0.007);
    });
    this.hud.toastAbyssHero(e);
  }

  /** core에서 일어난 일을 연출로 바꾼다 */
  _playEvents(events) {
    let exposureChanged = false;
    for (const e of events) {
      if (this.dps?.event(e)) continue;
      switch (e.type) {
        case 'rallyPing':
          this.rallyView.ping(e.x, e.y);
          break;
        case 'unitSpawned':
          this.unitView.add(e.unit);
          this._welcome(e.unit);
          break;
        case 'unitHit':
          this.unitView.hit(e.unit.id);
          break;
        case 'unitDied':
          this.unitView.remove(e.unit.id);
          this.effects.pop(e.unit.weapon.id, e.unit.x, e.unit.y, 14);
          break;
        case 'nestOpened':
          this.effects.shockwave(e.block.x, e.block.y, TILE * 5, 450, COLORS.danger);
          this.effects.shake(220, 0.005);
          break;
        case 'monsterSpawned':
          this.monsterView.add(e.monster);
          break;
        case 'bossSpawned':
          this._bossArrives(e.monsters);
          if (e.shards) this.loot.shardBurst(e.monsters[0].x, e.monsters[0].y, e.shards);
          break;
        case 'subBossSpawned': {
          const m = e.monster;
          this.effects.shockwave(m.x, m.y, TILE * 6, 700, MOB_FX.subAura);
          this.effects.shake(380, 0.008);
          this.hud.toastRaid('#ff5d5d', '준보스 출현!', m.def.name.replace('준보스 ', ''));
          this.sfx.play('boss');
          break;
        }
        // ── 6I 몬스터 특성 (탄·보호막·독 그림은 MobFxView가 상태를 읽어 그린다) ──
        case 'enemyShotLanded':
          this.effects.shockwave(e.x, e.y, TILE * 0.9, 180, MOB_FX.shots[e.kind].glow);
          break;
        case 'monsterDash':
          this.effects.shockwave(e.x, e.y, TILE * 1.3, 220, MOB_FX.chill);
          break;
        // ── 7G 새 몬스터 (불씨·탄·예고선 그림은 상태를 읽어 그린다) ──
        case 'mimicWoke':
          this.monsterView.wake(e.monster);
          this.effects.shockwave(e.monster.x, e.monster.y, TILE * 2.2, 280, MOB_FX.wake);
          this.sfx.play('mimic');
          break;
        case 'monsterHeal':
          this.effects.shockwave(e.x, e.y, TILE * e.radius * 2, 420, MOB_FX.heal);
          for (const t of e.targets) this.effects.shockwave(t.x, t.y, TILE * 1.1, 320, MOB_FX.heal);
          this.sfx.play('mobHeal');
          break;
        case 'monsterBlink':
          this.effects.shockwave(e.fromX, e.fromY, TILE * 1.6, 240, MOB_FX.void);
          this.effects.shockwave(e.x, e.y, TILE * 2, 300, MOB_FX.void);
          this.sfx.play('flicker');
          break;
        case 'monsterLaser':
          this.monsterView.strike(e.monsterId);
          this.bossPatterns.beam(e);
          this.sfx.play('laser');
          break;
        case 'monsterBarrier':
          this.effects.shockwave(e.monster.x, e.monster.y, TILE * 1.8, 260, MOB_FX.barrier);
          break;
        case 'monsterBurst':
          this.effects.shockwave(e.x, e.y, TILE * e.radius * 2.2, 320, MOB_FX.burst);
          this.effects.pop('vent', e.x, e.y, 22);
          this.effects.shake(140, 0.005);
          break;
        case 'monsterStrike':
          this.monsterView.strike(e.monsterId);
          if (e.splash) this.effects.shockwave(e.x, e.y, TILE * e.splash * 2.2, 300, COLORS.danger);
          break;
        case 'monsterHit':
          this.monsterView.hit(e.monster.id);
          this.effects.pop(e.monster.def.id, e.monster.x, e.monster.y, 2);
          break;
        case 'bossCaptureRoll':
          this._bossCaptureRoll(e);
          break;
        case 'monsterDied':
          this.monsterView.remove(e.monster.id);
          this.effects.pop(e.monster.def.id, e.monster.x, e.monster.y, e.monster.isBoss ? 60 : 22);
          if (e.monster.isBoss) {
            this.effects.shake(500, 0.012);
            this.sfx.play('bossDown');
          }
          break;
        case 'projectileLanded':
          this.vfx.magicImpact(e);
          break;
        // ── 6B 5속성 ──
        case 'elementBurst':
          this.vfx.elementBurst(e);
          break;
        case 'elementArc':
          this.vfx.elementArc(e);
          break;
        case 'elementShield':
          this.vfx.elementShield(e);
          break;
        // ── 5C ──
        case 'abyssHeroSummoned':
          this._heroArrives(e);
          break;
        case 'abyssHeroSkill':
          this.unitView.strike(e.unitId);
          this.vfx.strike({ weaponId: 'hammer', x: e.x, y: e.y, fromX: e.fromX, fromY: e.fromY, vfxTier: 4, splash: e.radius });
          this.effects.shockwave(e.x, e.y, TILE * (e.radius * 2 + 1), 320, ABYSS_HERO_VIEW.skillColor);
          this.sfx.play('hitHammer');
          break;
        case 'buriedHint':
          this.effects.shockwave(e.x, e.y, TILE * 1.6, 600, e.kind === 'relic' ? 0xffd23f : COLORS.danger);
          break;
        case 'masteryUnlocked':
          this.hud.toastMastery(e);
          this._saveMastery();
          break;
        case 'strike':
          this.unitView.strike(e.unitId);
          this.vfx.strike(e);
          this.sfx.play(HIT_SOUNDS[e.weaponId]);
          break;
        case 'chained':
          this.vfx.chain(e);
          break;
        case 'blockHit':
          this.lumpView.hit(e.block, e.fromX, e.fromY);
          this.effects.chip(e.block, e.fromX, e.fromY);
          break;
        case 'blockDestroyed':
          this.lumpView.remove(e.block);
          this.effects.burst(e.block);
          this.sfx.play(e.block.type === 'core' ? 'coreBreak' : 'blockBreak');
          exposureChanged = true;
          break;
        case 'blocksRepaired':
          this.lumpView.repaired(e.blocks);
          for (const b of e.blocks) this.effects.repairGlow(b);
          break;
        case 'ventWarning':
          this.effects.ventWarning(e.x, e.y, e.sec);
          this.sfx.play('ventWarn');
          break;
        case 'ventErupted':
          this.effects.ventErupt(e.x, e.y, e.radius);
          this.sfx.play('vent');
          break;
        case 'relicOffered':
          this.sfx.play('relic');
          break;
        case 'lootGained':
          // 자리가 없는 보상(클리어 보상)은 바로 전리품 칸에 더한다
          if (e.x === null) this.loot.gain(e);
          else this.drops.spawn(e);
          if (dropTier(e) === 'mythic') vibrate('mythic');
          // 에픽 이상은 보물 배너, 나머지는 오른쪽 위 획득 칩만 (6O)
          if (isTreasure(e)) {
            this.rare.show(e);
            if (e.x === null) this.sfx.play(DROP_FX[dropTier(e)].sound);
          }
          break;
        case 'damage':
          this.damageNumbers.add(e);
          break;
        case 'coreHint':
          this.lumpView.coreHint(e);
          break;
        case 'coreRevealed':
          this.lumpView.revealCore(e);
          this.effects.shockwave(e.x, e.y, TILE * (e.first ? 6 : 3.5), 700, 0xffd75e);
          if (e.first) this.hud.toastCore(this.state.coresLeft);
          this.sfx.play('relic');
          break;
        case 'coreDestroyed':
          this.effects.shockwave(e.x, e.y, TILE * 5, 500, 0xff9a3d);
          vibrate('core');
          if (e.left) this.hud.toastCoreDown(e);
          break;
        case 'turretActivated':
          this.lumpView.activateTurret(e.turret);
          this.effects.shockwave(e.turret.x, e.turret.y, TILE * 4, 400, COLORS.danger);
          this.sfx.play('ventWarn');
          break;
        case 'turretAiming':
          this.vfx.turretAim(e);
          break;
        case 'turretMissed':
          this.vfx.turretCancel(e.turret);
          break;
        case 'turretFired':
          this.vfx.turretBeam(e);
          this.lumpView.turretFired(e);
          this.sfx.play('hitMage');
          break;
        case 'turretDestroyed':
          this.vfx.turretDestroyed(e);
          this.effects.shake(200, 0.006);
          this.sfx.play('coreBreak');
          break;
        case 'unitsMerged':
          this.guide.done('merge');
          this.unitView.merge(e);
          this.vfx.merge(e);
          this.sfx.play(e.rarity >= 3 ? 'legendSummon' : 'rareSummon');
          if (e.rarity >= 3) this.hud.toastMerge(e);
          break;
        case 'cleave':
          this.vfx.cleave(e);
          break;
        case 'shattered':
          this.vfx.shatter(e);
          break;
        case 'mythicEffect':
          this.vfx.mythicEffect(e);
          this.sfx.play('mythicPulse');
          break;
        case 'counterWave':
          this.vfx.counterWave(e);
          break;
        case 'monsterStunned':
          this.vfx.stunned(e.monster);
          break;
        // ── 6G 원정 보스 고유 패턴 (예고와 껍질 그림은 BossPatternView가 상태를 읽어 그린다) ──
        case 'bossCast':
          this.sfx.play('ventWarn');
          if (BOSS_CAST_TIPS[e.cast.id] && !this.toldCasts.has(e.cast.id)) { // 처음 보는 큰 패턴만 한 번
            this.toldCasts.add(e.cast.id);
            this.hud.toastRaid('#ff8ac0', BOSS_CAST_TIPS[e.cast.id], '집결 핑으로 피하세요');
          }
          break;
        case 'bossQuake':
          this.monsterView.strike(e.monsterId);
          this.effects.shockwave(e.x, e.y, TILE * e.radius * 2.2, 380, COLORS.danger);
          this.effects.pop('rock', e.x, e.y, 18);
          this.effects.shake(260, 0.009);
          this.sfx.play('thud');
          break;
        case 'bossRockfall': // 심연의 거신
          this.monsterView.strike(e.monsterId);
          for (const s of e.spots) {
            this.effects.shockwave(s.x, s.y, TILE * e.radius * 2.2, 340, COLORS.danger);
            this.effects.pop('rock', s.x, s.y, 14);
          }
          this.effects.shake(240, 0.008);
          this.sfx.play('thud');
          break;
        case 'bossShell':
          this.effects.shockwave(e.x, e.y, TILE * 4, 420, BOSS_VIEW.shellLight);
          if (!this.toldShell) {
            this.toldShell = true;
            this.hud.toastRaid('#c4b8a2', '암석 껍질!', '곡괭이·망치가 1.8배');
          }
          this.sfx.play('crystalRise');
          break;
        case 'bossShellHit':
          this.bossPatterns.shellHit();
          break;
        case 'bossShellBroken':
          this.effects.pop('rock', e.x, e.y, 40);
          this.effects.shockwave(e.x, e.y, TILE * 4.5, 420, BOSS_VIEW.shellLight);
          this.effects.shake(200, 0.007);
          this.loot.shardBurst(e.x, e.y, e.shards);
          this.sfx.play('coreBreak');
          break;
        case 'bossSweep':
          this.monsterView.strike(e.monsterId);
          this.bossPatterns.sweep(e);
          this.effects.shake(180, 0.007);
          this.sfx.play('laser');
          break;
        case 'bossReinforce':
          this.effects.shockwave(e.x, e.y, TILE * 3, 360, COLORS.danger);
          this.sfx.play('roar');
          break;
        // ── 보스 토벌전 (MVP 4.5C) ──
        case 'bossPhase':
          this.monsterView.hit(e.monster.id);
          this.effects.shake(380, 0.01);
          this.effects.shockwave(e.x, e.y, TILE * 5, 600, 0xffd75e);
          this.loot.shardBurst(e.x, e.y, e.shards);
          this.hud.toastRaid('#ffd75e', `페이즈 ${e.phase}!`, `동력 수정을 부수세요 · 파편 +${e.shards}`);
          this.sfx.play('bossPhase');
          break;
        case 'crystalSpawned':
          this.lumpView.addBlock(e.block);
          this.effects.shockwave(e.block.x, e.block.y, TILE * 2.5, 420, RAID_VIEW.crystal);
          this.sfx.play('crystalRise');
          break;
        case 'crystalDestroyed':
          this.effects.shockwave(e.block.x, e.block.y, TILE * 3, 380, RAID_VIEW.crystal);
          this.sfx.play('crystalBreak');
          break;
        case 'bossGroggy':
          this.effects.shake(500, 0.012);
          this.effects.shockwave(e.x, e.y, TILE * 6, 700, RAID_VIEW.groggyColor);
          this.loot.shardBurst(e.x, e.y, e.shards);
          this.hud.toastRaid('#ffd75e', `그로기! ${e.sec}초`, `받는 피해↑ · 파편 +${e.shards}`);
          this.sfx.play('groggy');
          break;
        case 'cleared':
          this._finishRun();
          this.sfx.play('clear');
          this._playClear();
          break;
        case 'defeated':
          this._finishRun();
          this.sfx.play('defeat');
          this.time.delayedCall(DEFEAT_DELAY_MS, () => this._showResult());
          break;
      }
    }
    if (exposureChanged) this.lumpView.refreshExposure();
  }

  /** 희귀 이상은 등장할 때 반짝이고, 전설은 알림도 띄운다 */
  _welcome(unit) {
    if (unit.isAbyssHero) return; // 심연 영웅은 abyssHeroSummoned에서 따로 연출한다
    if (unit.rarity < 3) {
      this.sfx.play('summon');
      return;
    }
    const legend = unit.rarity === 4;
    if (legend) {
      this.effects.pop('spark', unit.x, unit.y, 24);
      this.hud.toastUnit(unit);
    }
    this.sfx.play(legend ? 'legendSummon' : 'rareSummon');
    this.effects.shockwave(unit.x, unit.y, TILE * (legend ? 5 : 3), legend ? 600 : 400, RARITY_VIEW[unit.rarity - 1].color);
  }

  _bossArrives(monsters) {
    for (const m of monsters) this.effects.shockwave(m.x, m.y, TILE * 8, 800, COLORS.danger);
    this.effects.shake(600, 0.01);
    this.hud.toastBoss(monsters);
    this.sfx.play('boss');
  }

  _saveMastery() {
    if (!this.skipSave) this.save.set('mastery', this.state.mastery.counts);
  }

  /** 판이 끝나면 한 번만: 숙련도, 스테이지 진행, 이번 판 재료를 저장한다 */
  _finishRun() {
    if (this.runSaved || this.skipSave) return;
    this.runSaved = true;
    this._saveMastery();
    if (this.state.isRaid) this.save.set('raids', afterRaid(this.save.get('raids'), this.state.stage.raid.id, this.state.result));
    else this.save.set('progress', afterRun(this.save.get('progress'), this.state.stage.number, this.state.result));
    this.save.set('materials', addLoot(this.save.get('materials'), this.state.loot));
    // 6H: 룬 사용 경험치를 먼저 주고(출격 때 낀 장비 기준) 얻은 장비·룬을 넣는다
    const used = applyRuneUse(cleanForge(this.save.get('forge')), this.state.runeUse, 1 + this.codex.exp);
    const { forge, discovered } = addForgeLoot(used.forge, { gear: this.state.gearLoot, runes: this.state.runeLoot });
    this.save.set('forge', forge);
    // 6I: 원정에서 나온 심연 젬은 심연 젬 가방으로
    if (this.state.gemLoot.length) {
      const abyss = cleanAbyss(this.save.get('abyss'));
      for (const g of this.state.gemLoot) addGem(abyss, g.id, g.tier);
      this.save.set('abyss', abyss);
    }
    this.growth = { discovered, levelUps: used.levelUps };
    noteExpedition(this.save, this.state.blocksDestroyed, this.pickaxeBlocks); // 7E-2 일일 미션과 누적 블록
  }

  _showResult() {
    // 졌을 때 갈 곳: [부대·장비]는 1스테이지를 깨거나 장비를 얻으면 열린다 (data/unlocks.js)
    const canGear = this.save.get('progress').best > 1 || this.state.gearLoot.length > 0 || !!this.save.get('menus')?.seen?.includes('party');
    this.hud.showResult(this.state, this.save.get('materials', {}), this.growth, canGear);
  }

  _playClear() {
    const c = this.state.lastCore ?? this.state.grid.arenaCenter;
    for (const m of this.state.monsters) {
      this.monsterView.remove(m.id);
      this.effects.pop(m.def.id, m.x, m.y, 22);
    }
    this.effects.shake(700, 0.014);
    this.effects.shockwave(c.x, c.y, this.worldSize * 1.3, 900, 0xffc857);
    this.lumpView.collapse((block) => this.effects.burst(block), c);
    this.time.delayedCall(CLEAR_DELAY_MS, () => this._showResult());
  }

  /** 6D: 테마 바닥 타일을 어둡게 깐다. 그림이 없으면 흙 부스러기 점 */
  _drawGround(themeId) {
    const floor = tileKey(this, `tile_exp_${themeId}_floor`);
    if (floor) {
      // TileSprite는 제 크기만 한 캔버스를 만든다. 작게 만들어 키우면 넓은 땅도 메모리를 거의 쓰지 않는다
      const zoom = 16;
      const side = Math.ceil((this.worldSize * GROUND_SPAN) / zoom);
      const mid = this.worldSize / 2;
      const ground = this.add.tileSprite(mid, mid, side, side, floor).setScale(zoom).setTileScale(1 / zoom)
        .setTint(EXP_TILE_VIEW.floorTint[themeId]).setDepth(-1);
      ground.updateTileTexture?.();
      smoothShrink(this.renderer.gl, ground.fillPattern);
      return;
    }
    const g = this.add.graphics().fillStyle(COLORS.groundDot, 0.6);
    const rnd = new Phaser.Math.RandomDataGenerator(['ground']);
    for (let i = 0; i < 500; i++) {
      const at = () => rnd.between(-this.worldSize, this.worldSize * 2);
      g.fillRect(at(), at(), rnd.between(4, 12), rnd.between(3, 6));
    }
  }

  /** 덩어리 전체가 보이도록 맞춘다. 위쪽 단계 이름표 아래부터 쓴다 */
  _fitCamera() {
    const label = document.getElementById('topbar');
    const game = document.getElementById('game');
    const top = label && game ? label.getBoundingClientRect().bottom - game.getBoundingClientRect().top + CAMERA_VIEW.topGapPx : 0;
    this.camera.fit(Math.max(0, top) + (this.state.challenge ? DPS_VIEW.clockRoomPx : 0));
  }
}

/** 블록이 놓인 칸의 범위 */
function blockBounds(grid) {
  const out = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const b of grid.blocks) {
    if (!b) continue;
    out.minX = Math.min(out.minX, b.x);
    out.minY = Math.min(out.minY, b.y);
    out.maxX = Math.max(out.maxX, b.x);
    out.maxY = Math.max(out.maxY, b.y);
  }
  return out;
}
