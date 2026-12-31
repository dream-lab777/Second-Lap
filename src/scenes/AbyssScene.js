import Phaser from 'phaser';
import { titleDamageBonus } from '../core/trialShopLogic.js';
import { codexOf, dailyAfter } from './missionRecords.js';
import { DpsMeter, cleanDpsChallenge } from '../core/dpsChallenge.js';
import { preloadBoulder } from '../view/BoulderView.js';
import { clearEntry, dpsEntry, isDpsEntry, lobbyEntry } from '../core/sceneEntry.js';
import { DpsRun } from './dpsRun.js';
import { PauseControl } from './pauseControl.js';
import { GuideRun } from './guideRun.js';
import { abyssStep } from '../core/tutorial.js';
import { minimapCollapsedOf } from '../core/abyss/minimap.js';
import { bossCaptureChip } from '../view/bossCaptureChip.js';
import { applyFeel, vibrate } from '../view/feel.js';
import { AbyssState } from '../core/abyss/AbyssState.js';
import { cleanAbyss, withCodexBonus, withDamageBonus, bareProfile, settleRun, actInfo, actOfDepth } from '../core/abyss/abyssProfile.js';
import {
  moveHero, aimHero, holdAttack, castSkill, dash, returnToHub, choosePerkInRun,
  interact, enterPortal, buyItem, closeShop, autoEquipInRun, equipInRun, unequipInRun, dismantleInRun,
  AbyssCommandType, toggleLockInRun, equipPetInRun, unequipPetInRun, holdAutoCast, toggleAutoCastInRun, chooseBlessing, chooseRefugeEvent, warpTo,
} from '../core/abyss/abyssCommands.js';
import { moveVector, attackKeyHeld, HoldSet, HELD_KEYS, CAPTURED_KEYS } from '../core/abyss/keyInput.js';
import { ABYSS_ACTION_KEYS } from '../data/abyssControls.js';
import { cleanMaterials } from '../core/metaProgress.js';
import { TILE_CODES as T } from '../core/abyss/AbyssMap.js';
import { getSave } from './sharedSave.js';
import { ABYSS_GEMS, SKILL_RUNEWORDS } from '../data/abyssSkills.js';
import { cleanForge, addForgeLoot } from '../core/forgeLogic.js';
import { GEAR_RARITIES } from '../data/gearDrops.js';
import { lootName } from '../view/LootView.js';
import { DropView } from '../view/DropView.js';
import { RareBanner } from '../view/RareBanner.js';
import { dropIcon, dropLabel, dropTier, isTreasure } from '../view/dropArt.js';
import { SPRING_BLESSINGS } from '../data/abyssVillages.js';
import { GATE_CHOICES } from '../data/abyssRefuge.js';
import { equipmentName } from '../core/abyss/abyssEquipment.js';
import { affixText } from '../view/abyssBoardHtml.js';
import { LORE_IDS } from '../data/abyssStory.js';
import { DPS_VIEW, TILE, ABYSS_VIEW, VILLAGE_VIEW, CAMP_VIEW, BOSS_VIEW, MOB_FX, COLORS, toCell, toWorld } from '../view/theme.js';
import { createTextures } from '../view/textures.js';
import { createAbyssTextures } from '../view/abyssTextures.js';
import { AbyssWorldView } from '../view/AbyssWorldView.js';
import { AbyssHudView } from '../view/AbyssHudView.js';
import { EffectsView } from '../view/EffectsView.js';
import { VfxManager } from '../view/VfxManager.js';
import { AudioControl } from '../audio/audioControl.js';
import { abyssTrack } from '../audio/bgmPlayer.js';
import { DamageNumberView } from '../view/DamageNumberView.js';
import { gearSortOf } from '../core/gearSort.js';
import { ABYSS_EQUIP_SLOTS } from '../data/abyssEquipment.js';
import { showsDamageNumbers, pcAimModeOf } from '../core/saveStorage.js';
import { preloadSheets, preloadTiles, preloadDrops, preloadVillage, smoothDrops, smoothTiles, tileKey } from '../view/assetLoader.js';

const MAX_FRAME_MS = 250;
const HIT_SOUND = { pickaxe: 'hitPickaxe', sword: 'hitSword', mage: 'hitMage', hammer: 'hitHammer' };
const TILE_POP = { [T.goldVein]: 'relic', [T.crystalVein]: 'powerCrystal' };
const RESULT_DELAY_MS = 900;
const MERGE_COMMANDS = [AbyssCommandType.MERGE_GEM, AbyssCommandType.BULK_MERGE_GEMS];

/** 특수 접사 한 줄 */
const affixList = (affixes) => Object.entries(affixes).map(([k, v]) => affixText(k, v)).join(' · ');

/**
 * 심연 탐사 (MVP 5A). 영웅 하나가 끝없는 지하를 파고 내려간다.
 * 이 장면은 입력을 명령으로 바꿔 AbyssState에 넘기고, core 이벤트를 연출로 바꾸며, 판이 끝나면 정산해 저장한다
 */
export class AbyssScene extends Phaser.Scene {
  constructor() {
    super('AbyssScene');
  }

  /** 6C: 목록에 있는 정식 그림만 읽는다. 없으면 코드 도트 */
  preload() {
    preloadSheets(this, ['abyssClass', 'abyssBase', 'abyssBoss', 'abyssMonster', 'abyssObject', 'mob', 'boss']); // 7F 원정 몬스터와 보스 펫
    preloadTiles(this, 'tile_abyss_');
    preloadDrops(this);
    preloadVillage(this);
    if (isDpsEntry(this.sys.settings.data)) preloadBoulder(this);
  }

  /** 6Y: 언제나 0m 입구 캠프에서 시작한다. @param data 6Z 딜 측정이면 { dps: true } */
  create(data) {
    createTextures(this);
    createAbyssTextures(this);
    smoothTiles(this, 'tile_abyss_');
    smoothDrops(this);
    this.save = getSave();
    applyFeel(this.save.get('settings'));
    const dps = isDpsEntry(data);
    this.settled = dps; // 6Z 딜 측정은 정산하지 않는다 (_settle·_provisionalSave가 아무것도 저장하지 않는다)
    this.paused = false;
    this.baseForge = cleanForge(this.save.get('forge')); // 심연에서 얻은 원정 룬·장비를 넣을 대장간
    const profile = withCodexBonus(withDamageBonus(cleanAbyss(this.save.get('abyss')), titleDamageBonus(cleanDpsChallenge(this.save.get('dpsChallenge')))), codexOf(this.save)); // 6Z-2 칭호, 7E-2 도감
    this.levelBefore = profile.level;
    // 정산 기준 재료: 판을 시작할 때의 원정 재료. 정산을 몇 번 해도 같은 결과가 나오게 (임시 정산 → 최종 정산 덮어쓰기)
    this.baseMaterials = cleanMaterials(this.save.get('materials'));
    this.baseDps = this.save.get('dpsChallenge'); // 7G 장로가 주는 시련의 조각을 더할 딜 측정 기록
    this.baseMissions = this.save.get('missions');
    this.aimMode = pcAimModeOf(this.save.get('settings')); // 6F PC 조준: 'facing' | 'mouse'
    // 새 판의 지형 시드 (Math.random 예외)
    this.state = new AbyssState({ profile, seed: Math.floor(Math.random() * 2 ** 32), aimMode: this.aimMode, challenge: dps ? new DpsMeter('abyss') : null });
    this._setBackground();

    this.world = new AbyssWorldView(this, this.state);
    // 6D: 지형 타일이 있으면 암석 파편도 Act 색을 따른다 (rock1~3)
    this.tiled = !!tileKey(this, 'tile_abyss_rock');
    this.effects = new EffectsView(this, {
      ...Object.fromEntries(Object.entries(ABYSS_VIEW.tiles.debris).map(([biome, c]) => [`rock${biome}`, c])),
      goldShard: [ABYSS_VIEW.gold.base, ABYSS_VIEW.gold.light, ABYSS_VIEW.gold.dark, 0xffffff], // 6Y 금색 상자
      warp: [CAMP_VIEW.warp.color, CAMP_VIEW.warp.light, 0xffffff],
    });
    this.vfx = new VfxManager(this, { lumpView: this.world, effects: this.effects });
    this.audio = new AudioControl(this.save);
    this.sfx = this.audio.sfx;
    this.damageNumbers = new DamageNumberView(this);
    this.damageNumbers.setEnabled(showsDamageNumbers(this.save.get('settings')));
    this.drops = new DropView(this, { vfx: this.vfx, sfx: this.sfx, target: () => this.state.hero }); // 6K 실물 드롭
    this.stick = { x: 0, y: 0 };
    this.sent = { mx: null, my: null };
    this.mouse = false;
    this.holds = new HoldSet(); // 공격을 누르고 있는 곳: mouse·key·touch

    this.hud = new AbyssHudView({
      onAttack: (held) => this._hold('touch', held),
      onStick: (x, y) => {
        this.stick = { x, y };
        if (x || y) this.state.applyCommand(aimHero(x, y));
      },
      onSkill: (slot) => !this.paused && this.state.applyCommand(castSkill(slot)),
      onDash: () => !this.paused && this.state.applyCommand(dash()),
      onReturn: () => (this.dps ? this.dps.toLobby() : this.state.applyCommand(returnToHub())),
      onPerk: (level, perkId) => {
        const r = this.state.applyCommand(choosePerkInRun(level, perkId));
        if (!r.ok) return this.hud.toast(r.reason, 'danger');
        this.sfx.play('relic');
        return this.hud.pickedPerk(r.perk);
      },
      minimapCollapsed: minimapCollapsedOf(this.save.get('settings', {})),
      onMinimapFold: (minimapCollapsed) => {
        this.save.set('settings', { ...this.save.get('settings', {}), minimapCollapsed });
        this.sfx.play('click');
      },
      onPause: (on) => this._setPaused(on),
      onPauseMenu: () => this.pauses.open(),
      // 7E-1 자동 영창 켬/끔: 판을 어떻게 끝내든 남도록 바로 저장한다
      onAutoCast: (slot) => {
        const r = this.state.applyCommand(toggleAutoCastInRun(slot));
        if (!r.ok) return;
        const saved = cleanAbyss(this.save.get('abyss'));
        saved.autoCast = { ...this.state.profile.autoCast };
        this.save.set('abyss', saved);
        this.sfx.play('click');
        this.hud.toast(`${slot.toUpperCase()} 자동 영창 ${r.on ? '켬' : '끔'}`);
      },
      onToHub: () => this.scene.start('LobbyScene', lobbyEntry({ tab: 'abyss' })),
      onInteract: () => !this.paused && this._interact(),
      onEnterPortal: () => {
        const r = this.state.applyCommand(enterPortal());
        if (!r.ok) this.hud.toast(r.reason);
      },
      onWarp: (depth) => {
        const r = this.state.applyCommand(warpTo(depth));
        if (!r.ok) this.hud.toast(r.reason, 'danger');
      },
      onTalkChoice: (id, kind) => {
        const r = this.state.applyCommand(kind === 'spring' ? chooseBlessing(id) : chooseRefugeEvent(id));
        if (!r.ok) this.hud.toast(r.reason, 'danger');
      },
      onBuy: (index) => {
        const r = this.state.applyCommand(buyItem(index));
        if (!r.ok) this.hud.toast(r.reason, 'danger');
      },
      onCloseShop: () => this.state.applyCommand(closeShop()),
      // 5B 핫픽스: Tab 창 6소켓 보드 (소켓·교체·해제·젬 3합성)
      onBoard: (command) => {
        const r = this.state.applyCommand(command);
        if (r.ok && MERGE_COMMANDS.includes(command.type)) this.baseMissions = dailyAfter(this.baseMissions, 'craft'); // 7E-2 탐사 중 젬 합성도 일일 미션으로 센다
        return r;
      },
      onSfx: (name) => this.sfx.play(name),
      gearSort: () => gearSortOf(this.save.get('settings')),
      onSort: (id) => {
        this.save.set('settings', { ...this.save.get('settings', {}), gearSort: id });
        this.sfx.play('click');
      },
      onEquipment: (action, d) => {
        const cmd = {
          'run-equip': () => equipInRun(Number(d.uid)),
          'run-unequip': () => unequipInRun(d.slot),
          'run-dismantle': () => dismantleInRun(Number(d.uid)),
          'run-auto': () => autoEquipInRun(d.uids),
          'run-lock': () => toggleLockInRun(Number(d.uid)),
          'run-pet-equip': () => equipPetInRun(Number(d.slot), d.id),
          'run-pet-unequip': () => unequipPetInRun(Number(d.slot)),
        }[action]();
        const r = this.state.applyCommand(cmd);
        if (!r.ok) return this.hud.toast(r.reason, r.code === 'best' ? '' : 'danger');
        if (action === 'run-auto') {
          this.sfx.play('anvil');
          this.hud.toast(`자동 장착: ${r.slots.map((s) => ABYSS_EQUIP_SLOTS[s].name).join('·')} 교체`, 'gold');
        } else if (action === 'run-dismantle') {
          this.sfx.play('coin');
          this.hud.toast(`분해: 정수 +${r.gained}`);
        } else if (action === 'run-lock') {
          this.sfx.play('click');
          this.hud.toast(r.locked ? '장비를 잠갔습니다 (분해·자동 분해 제외)' : '잠금을 풀었습니다');
        } else if (action === 'run-pet-equip') this.sfx.play('capture');
        else this.sfx.play(action === 'run-equip' ? 'anvil' : 'click');
        return undefined;
      },
    });
    this.rare = new RareBanner(this.hud.picks);
    this.hud.update(this.state);
    this.dps = dps ? new DpsRun(this, {
      mode: 'abyss', meter: this.state.challenge, center: { x: this.state.map.cx, y: this.state.map.cy }, meta: { who: profile.currentClass, level: profile.level },
    }) : null;
    if (!this.dps) this.hud.toast('심연 입구 캠프 · 안전 구역', 'big');

    this.guide = new GuideRun(this.save);
    this.digFrom = { x: this.state.hero.x, y: this.state.hero.y };
    const last = dps
      ? [{ id: 'retry', label: '바로 재도전', run: () => this.scene.restart(dpsEntry()) }, { id: 'settings', label: '설정' }, { id: 'lobby', label: '로비로', run: () => this.dps.toLobby() }]
      : [{ id: 'settings', label: '설정' }, { id: 'return', label: '귀환 정산', sub: '전리품을 모두 들고 거점으로', run: () => this.state.applyCommand(returnToHub()) }];
    this.pauses = new PauseControl(this, {
      buttons: [{ id: 'resume', label: '계속하기', cls: 'primary' }, ...last],
      canOpen: () => !this.state.outcome && !this.hud.isPaused && !this.dps?.done,
      onOpen: () => this._setPaused(true),
      onClose: () => this._setPaused(false),
      onHidden: () => this._provisionalSave(),
    });

    this._bindInput();
    this._fitCamera();
    this._follow(1);
    this.scale.on('resize', this._fitCamera, this);
    // 7E-1 화면이 가려지면 판을 끝내지 않고 일시정지로 기다린다 (PauseControl).
    // 그대로 창이 닫힐 수도 있으므로 그때마다 '쓰러짐' 임시 정산을 저장해 두고(귀환 없이 나가서 손실을 피할 수 없게),
    // 돌아와서 판이 끝나면 최종 정산이 같은 기준(baseMaterials)으로 덮어쓴다. 장비·산 물건이 사라지거나 두 번 들어가지 않는다
    this.onPageHide = () => this._provisionalSave();
    window.addEventListener('pagehide', this.onPageHide);
    this.events.once('shutdown', () => {
      clearEntry(this);
      window.removeEventListener('pagehide', this.onPageHide);
      this.pauses.destroy();
      this.guide.destroy();
      this.scale.off('resize', this._fitCamera, this);
      this.dps?.destroy();
      this.dps = null;
      this.rare.destroy();
      this.hud.destroy();
      this.sfx.destroy();
    });
  }

  // ── 입력 ─────────────────────────────────────────────

  _bindInput() {
    const kb = this.input.keyboard;
    this.keys = kb.addKeys(HELD_KEYS.join(','), false);
    this.keyDown = (name) => this.keys[name].isDown;
    kb.addCapture(CAPTURED_KEYS.join(','));
    // 6B: 키보드도 HUD의 같은 문(fireAction)을 지나 버튼 접근성 click과 두 번 나가지 않는다
    const run = {
      q: () => this.hud.fireAction('q', 'key'),
      // 6Y: 차원문·안내인 곁에서는 E도 상호작용이다 (캠프에서는 스킬 쓸 상대가 없다)
      e: () => this.hud.fireAction(this._atWarpGate() ? 'interact' : 'e', 'key'),
      dash: () => this.hud.fireAction('dash', 'key'),
      interact: () => this.hud.fireAction('interact', 'key'),
    };
    const windows = { map: () => this.hud.toggleModal('map'), panel: () => this.hud.toggleModal('panel'), close: () => (this.hud.isPaused ? this.hud.closeModal() : this.pauses.open()) };
    for (const [action, names] of Object.entries(ABYSS_ACTION_KEYS)) {
      for (const name of names) {
        kb.on(`keydown-${name}`, (e) => {
          if (e.ctrlKey || e.metaKey || e.altKey || (e.repeat && action !== 'dash')) return;
          if (action === 'interact' && this.hud.talkNext()) return;
          if (windows[action]) windows[action]();
          else if (!this.paused) run[action]();
        });
      }
    }
    // Space는 공격이다. 방금 누른 HUD 버튼에 초점이 남아 있으면 그 버튼이 또 눌리므로 초점을 뗀다
    kb.on('keydown-ENTER', () => this.hud.talkNext());
    kb.on('keydown-SPACE', (e) => {
      if (!e.repeat && this.hud.talkNext()) return;
      if (!this.paused && !this.state.outcome) document.activeElement?.blur?.();
    });
    // 마우스 조준·채굴은 캔버스 위 마우스 포인터만 따른다 (6B: 손가락·HUD 버튼 이벤트가 덮어쓰지 않게)
    const onCanvas = (p) => !p.wasTouch && p === this.input.mousePointer && p.event?.target === this.game.canvas;
    this.input.on('pointermove', (p) => {
      if (onCanvas(p)) this.mouse = true;
    });
    this.input.on('pointerdown', (p) => {
      if (this._tapWarpGate(p)) return;
      if (!onCanvas(p) || this.paused || !p.leftButtonDown()) return;
      this.mouse = true;
      this._aimAtCursor();
      this._hold('mouse', true);
    });
    this.input.on('pointerup', (p) => {
      if (p.wasTouch || p !== this.input.mousePointer || !this.holds.has('mouse') || p.leftButtonDown()) return;
      this._hold('mouse', false);
      // 6F 이동 방향 조준: 붓질 채굴이 끝나면 커서 조준을 버리고 바라보던 쪽으로 돌아온다
      if (this.aimMode === 'facing') this.state.applyCommand(aimHero(...this.state.facingDir));
    });
  }

  /** 창이나 일시정지가 열리고 닫힐 때: 누르고 있던 것을 놓고, 자동 영창도 쉰다 (6A) */
  _setPaused(on) {
    this.paused = on;
    if (on) {
      this._releaseAttack();
      this.sent = { mx: 0, my: 0 };
      this.state.applyCommand(moveHero(0, 0));
    }
    this.state.applyCommand(holdAutoCast(on));
  }

  _atWarpGate() {
    return ['warpgate', 'guide'].includes(this.state.nearbyInteractable()?.kind);
  }

  /** 6Y 보이는 차원문이나 안내인을 바로 눌렀으면(마우스·손가락) 창을 연다 */
  _tapWarpGate(p) {
    if (this.paused || !this.state.inCamp || p.event?.target !== this.game.canvas || (!p.wasTouch && !p.leftButtonDown())) return false;
    const at = this.cameras.main.getWorldPoint(p.x, p.y);
    const { hitHalfW, hitH } = CAMP_VIEW.gate;
    const hit = this.state.objects.some((o) => ['warpgate', 'guide'].includes(o.kind)
      && Math.abs(at.x - toWorld(o.x)) <= hitHalfW && at.y <= toWorld(o.y) + TILE / 2 && at.y >= toWorld(o.y) + TILE / 2 - hitH);
    if (!hit) return false;
    this._openWarp();
    return true;
  }

  _openWarp() {
    this._releaseAttack();
    this.hud.openWarp();
  }

  /** 마우스·키보드·터치 [공격] 중 하나라도 누르고 있으면 공격 */
  _hold(source, on) {
    if (this.holds.set(source, on)) this.state.applyCommand(holdAttack(this.holds.held));
  }

  _releaseAttack() {
    this.holds.clear();
    this.state.applyCommand(holdAttack(false));
  }

  _aimAtCursor() {
    const p = this.input.mousePointer; // activePointer는 여러 손가락 중 마지막 것일 수 있다
    const { x, y } = this.cameras.main.getWorldPoint(p.x, p.y);
    const h = this.state.hero;
    this.state.applyCommand(aimHero(toCell(x) - h.x, toCell(y) - h.y, true));
  }

  /** 키보드가 눌려 있으면 키보드, 아니면 가상 조이스틱으로 이동 */
  _sendMove() {
    let [mx, my] = moveVector(this.keyDown);
    if (!mx && !my) [mx, my] = [this.stick.x, this.stick.y];
    const cursor = this.aimMode === 'mouse' ? this.mouse : this.holds.has('mouse');
    if (mx !== this.sent.mx || my !== this.sent.my) {
      this.sent = { mx, my };
      this.state.applyCommand(moveHero(mx, my));
      // 마우스 조준인데 아직 마우스를 쓰지 않았으면 가는 쪽을 조준한다 (이동 방향 조준은 core의 facingDir가 맡는다)
      if (this.aimMode === 'mouse' && !cursor && (mx || my)) this.state.applyCommand(aimHero(mx, my));
    }
    if (cursor) this._aimAtCursor();
    const key = attackKeyHeld(this.keyDown);
    if (key !== this.holds.has('key')) this._hold('key', key);
  }

  // ── 프레임 ───────────────────────────────────────────

  update(time, delta) {
    if (!this.paused && !this.state.outcome) {
      this._sendMove();
      this.state.update(Math.min(delta, MAX_FRAME_MS));
    }
    this._playEvents(this.state.drainEvents());
    this.dps?.update(time);
    this.audio.play(abyssTrack(this.state));
    this.world.update(time, delta);
    this.vfx.update(delta);
    this.effects.update(delta);
    this.drops.update(delta);
    this.vfx.drawStatus(this.state.monsters.filter((m) => !m.dead && (m.burn || m.chillMs > 0)).map((m) => ({
      x: m.x, y: m.y, burning: !!m.burn, chilled: m.chillMs > 0, size: m.radius,
    })));
    this.damageNumbers.update(delta);
    this._follow(ABYSS_VIEW.cameraLerp);
    this.hud.update(this.state);
    this._guide();
  }

  /** 7E-1 첫 탐사 안내: 영웅 바로 아래 땅을 가리킨다. 한 칸 넘게 움직이거나 땅을 치면 끝난다 (타일은 _playEvents) */
  _guide() {
    const { hero } = this.state;
    const step = this.dps || this.state.outcome || this.paused ? null : abyssStep(this.guide.tut, { inCamp: this.state.inCamp });
    if (!step) return this.guide.hide();
    if (Math.hypot(hero.x - this.digFrom.x, hero.y - this.digFrom.y) > 1) return this.guide.done('dig');
    const { worldView: v, zoom } = this.cameras.main;
    const box = this.game.canvas.getBoundingClientRect();
    const k = (box.width / this.scale.gameSize.width) * zoom;
    return this.guide.show(step, { left: box.left + (hero.x * TILE - v.x) * k, top: box.top + ((hero.y + 1) * TILE - v.y) * k, width: TILE * k, height: TILE * k }, { below: true }); // 위에 두면 영웅을 가린다
  }

  _fitCamera() {
    const cam = this.cameras.main;
    const { width, height } = this.scale.gameSize;
    const zoom = this.dps
      ? Math.max(DPS_VIEW.minZoom, Math.min(width, height - DPS_VIEW.clockRoomPx) / (DPS_VIEW.viewCells.abyss * TILE))
      : Math.min(ABYSS_VIEW.zoom.max, Math.max(ABYSS_VIEW.zoom.min, Math.min(width, height) / (ABYSS_VIEW.zoomCells * TILE)));
    cam.setZoom(zoom);
  }

  /** 영웅을 따라가는 카메라. 지도가 화면보다 좁으면 가로는 가운데에 둔다 */
  _follow(lerp) {
    const cam = this.cameras.main;
    const h = this.state.hero;
    const a = this.state.tickAlpha;
    const hx = (h.prevX + (h.x - h.prevX) * a + 0.5) * TILE;
    const hy = (h.prevY + (h.y - h.prevY) * a + 0.5) * TILE;
    if (this.dps) {
      const { x, y } = this.dps.center;
      const k = DPS_VIEW.followHero;
      const px = (x + 0.5) * TILE;
      const py = (y + 0.5) * TILE;
      const tx = px + (hx - px) * k;
      const ty = py + (hy - py) * k - DPS_VIEW.cameraUp * TILE;
      const at = lerp >= 1 ? { x: tx, y: ty } : cam.midPoint;
      cam.centerOn(at.x + (tx - at.x) * lerp, at.y + (ty - at.y) * lerp);
      return;
    }
    const viewW = cam.width / cam.zoom;
    const viewH = cam.height / cam.zoom;
    // 6M: 층마다 폭이 다르므로 지금 줄의 좌우 끝에 맞춘다 (바깥벽 한 칸까지 보인다)
    const { left, right } = this.state.map.viewBoundsOf(Math.round(h.y)); // 7G 깨진 틈이 열리면 마을 쪽으로 넓어진다
    const x0 = (left - 1) * TILE;
    const x1 = (right + 2) * TILE;
    const cx = viewW >= x1 - x0 ? (x0 + x1) / 2 : Math.min(x1 - viewW / 2, Math.max(x0 + viewW / 2, hx));
    const cy = Math.max(viewH / 2 - TILE * ABYSS_VIEW.topPad[viewH > viewW ? 'tall' : 'wide'], hy);
    const cur = cam.midPoint;
    const nx = cur.x + (cx - cur.x) * lerp;
    const ny = cur.y + (cy - cur.y) * lerp;
    cam.centerOn(lerp >= 1 ? cx : nx, lerp >= 1 ? cy : ny);
  }

  _setBackground() {
    if (this.state.dimension) {
      this.cameras.main.setBackgroundColor(ABYSS_VIEW.wall.dark);
      return;
    }
    const biome = actInfo(this.state.act).biome;
    this.cameras.main.setBackgroundColor(ABYSS_VIEW.biomes[biome].bg);
  }

  _rockChips(y) {
    return this.tiled ? `rock${actInfo(actOfDepth(y)).biome}` : 'rock';
  }

  /** [F] 또는 안내 버튼: 상자 열기 / 상인 거래 / 포탈은 확인 창 / 아레나 포탈은 바로 이동 */
  _interact() {
    const near = this.state.nearbyInteractable();
    const r = this.state.applyCommand(interact());
    if (r.ok && r.warp) return void this._openWarp();
    if (r.ok && r.needConfirm) {
      this._releaseAttack();
      this.hud.askPortal(near?.depth ?? this.state.depth);
    }
  }

  // ── core 이벤트 → 연출 ───────────────────────────────

  _playEvents(events) {
    let bank = false;
    const classes = []; // 6I 원정으로 보낼 것을 얻었으면 끝에서 한 번 저장
    const hero = this.state.hero;
    const body = this.state.classDef.body;
    for (const e of events) {
      if (this.dps?.event(e)) continue;
      switch (e.type) {
        case 'heroAttack':
          this.world.heroSwing(e);
          if (e.kind === 'quake') {
            this.vfx.strike({ weaponId: 'hammer', x: e.tx, y: e.ty, fromX: e.x, fromY: e.y, vfxTier: 2, splash: 1, vfxElement: e.element });
            this.sfx.play('hitHammer');
          } else if (e.kind === 'bolt') this.sfx.play('hitMage');
          break;
        case 'tileHit':
          this.guide.done('dig');
          this.effects.chip({ type: TILE_POP[e.code] ?? this._rockChips(e.y), x: e.x, y: e.y }, hero.x, hero.y);
          this.world.tileHit(e.x, e.y, hero.x, hero.y);
          if (this.state.classDef.basic.kind === 'melee') this.vfx.strike({ weaponId: body, x: e.x, y: e.y, fromX: hero.x, fromY: hero.y, vfxTier: 1, vfxElement: this.state.stats.basicElement });
          this.sfx.play(HIT_SOUND[body] ?? 'hitPickaxe');
          this.world.tileChanged();
          break;
        // ── 6B 5속성 ──
        case 'mythicEffect':
          this.vfx.mythicEffect(e);
          this.sfx.play('mythicPulse');
          break;
        case 'elementBurst':
          this.vfx.elementBurst(e);
          this.sfx.play('hitMage');
          break;
        case 'elementArc':
          this.vfx.elementArc(e);
          break;
        case 'elementShield':
          this.vfx.elementShield(e);
          break;
        case 'tileBroken':
          this.effects.breakAt(TILE_POP[e.code] ?? this._rockChips(e.y), e.x, e.y);
          this.sfx.play(TILE_POP[e.code] ? 'ding' : 'blockBreak');
          break;
        case 'veinBonus': // 6V 기본 채굴로 광맥을 부쉈다
          this.damageNumbers.note({ x: e.x, y: e.y, text: `+${Math.round((e.mul - 1) * 100)}%` });
          break;
        case 'monsterHit':
          this.world.monsterHit(e.uid);
          this.damageNumbers.add({ key: this.dps ? `b${e.x},${e.y}` : `m${e.uid}`, x: e.x, y: e.y, amount: e.amount, strong: e.boss, heavy: false, element: e.element });
          if (e.pet) break; // 펫 타격은 petAttack에서 가볍게 연출한다
          if (this.state.classDef.basic.kind === 'melee' && !e.skill && !e.proc && !e.dot) {
            this.vfx.strike({ weaponId: body === 'pickaxe' ? 'pickaxe' : 'sword', x: e.x, y: e.y, fromX: e.fromX, fromY: e.fromY, onMonster: true, vfxTier: 1, vfxElement: e.element });
          }
          this.sfx.play(HIT_SOUND[body] ?? 'hitSword');
          break;
        case 'monsterDied':
          this.effects.pop(e.boss ? 'core' : 'nest', e.x, e.y, e.boss ? 40 : 12);
          if (!e.boss) this.world.dropWarning(e.uid);
          break;
        case 'monsterAttack':
          this.world.monsterAttack(e.uid);
          break;
        case 'heroHit':
          this.world.heroHit(e);
          if (e.amount) this.damageNumbers.add({ key: 'hero', x: e.x, y: e.y, amount: e.amount, strong: true, heavy: true });
          if (e.dot) break; // 7G 화상·불씨는 화면을 흔들지 않는다
          this.effects.shake(90, 0.004);
          this.sfx.play('thud');
          break;
        case 'shield':
          this.effects.shockwave(e.x, e.y, TILE * 2, 240, 0x8fe3ff);
          break;
        case 'dash':
          this.effects.shockwave(e.x, e.y, TILE * 1.6, 200, 0xffffff);
          this.sfx.play('click');
          break;
        case 'skillCast':
          this._skillVfx(e);
          break;
        case 'spinHit':
          this.vfx.cleave({ x: e.x, y: e.y, reach: e.radius / 1.1, vfxTier: 2 });
          break;
        case 'explosion':
          this.vfx.magicImpact({ weaponId: 'mage', x: e.x, y: e.y, vfxTier: 2, blast: e.radius > 1.5 });
          this.effects.shockwave(e.x, e.y, TILE * e.radius * 2.2, 260, ABYSS_VIEW.elements[e.element] ?? 0xffffff);
          break;
        case 'chain':
          this.vfx.chain({ fromX: e.fromX, fromY: e.fromY, x: e.x, y: e.y, vfxTier: 2 });
          break;
        case 'quake':
          this.effects.shockwave(e.x, e.y, TILE * e.radius * 2.4, 240, 0xd9f3ff);
          this.world.bounce(e.x, e.y, e.radius, 7);
          break;
        // ── 6A 스킬 확장팩 ──
        case 'summonSpawn':
          this.effects.shockwave(e.x, e.y, TILE * 2.2, 260, ABYSS_VIEW.skills6a.cloneAura);
          break;
        case 'summonHit':
          if (e.kind === 'clone') this.vfx.strike({ weaponId: 'sword', x: e.tx, y: e.ty, fromX: e.x, fromY: e.y, onMonster: true, vfxTier: e.trail ? 2 : 1 });
          break;
        case 'summonEnd':
          this.effects.pop('spark', e.x, e.y, 4);
          break;
        case 'flicker':
          this.world.flicker(e);
          this.vfx.strike({ weaponId: 'sword', x: e.tx, y: e.ty, fromX: e.x, fromY: e.y, onMonster: true, vfxTier: 2 });
          this.sfx.play('flicker');
          break;
        case 'flickerMiss':
          this.hud.toast('주변에 노릴 대상이 없습니다');
          break;
        case 'lunge':
          this.effects.shockwave(e.fromX, e.fromY, TILE * 1.2, 160, 0xffffff);
          break;
        case 'throwSpin':
          this.vfx.cleave({ x: e.x, y: e.y, reach: 0.9, vfxTier: 2 });
          this.sfx.play('whirl');
          break;
        case 'boomerang':
          this.sfx.play('whirl');
          break;
        case 'fork':
          this.effects.shockwave(e.x, e.y, TILE * 1.4, 200, ABYSS_VIEW.elements[e.element] ?? 0xffffff);
          break;
        case 'lightning':
          this.world.lightning(e);
          break;
        case 'thunderStrike':
          this.world.lightning({ points: [{ x: e.x, y: e.y - 5 }, { x: e.x + 0.4, y: e.y - 2.5 }, { x: e.x, y: e.y }], element: 'lightning' });
          this.effects.shockwave(e.x, e.y, TILE * e.radius * 2.2, 300, ABYSS_VIEW.elements.lightning);
          this.effects.shake(120, 0.005);
          this.sfx.play('zap');
          break;
        case 'meteorWarn':
          this.world.meteorWarn(e);
          break;
        case 'meteorImpact':
          this.vfx.magicImpact({ weaponId: 'mage', x: e.x, y: e.y, vfxTier: 4, blast: true });
          this.effects.shockwave(e.x, e.y, TILE * e.radius * 2.4, 420, ABYSS_VIEW.skills6a.meteorWarn);
          this.effects.pop('rock', e.x, e.y, 16);
          this.effects.shake(180, 0.008);
          this.sfx.play('meteor');
          break;
        case 'vortex':
          this.world.vortex(e);
          break;
        case 'shatter':
          this.effects.shockwave(e.x, e.y, TILE * e.radius * 2.2, 220, ABYSS_VIEW.skills6a.shatter);
          this.sfx.play('blockBreak');
          break;
        case 'beam':
          this.world.beam(e);
          break;
        case 'expGain':
          break;
        case 'levelUp':
          this.effects.shockwave(hero.x, hero.y, TILE * 4, 480, 0xffd23f);
          this.sfx.play('legendSummon');
          this.hud.toast(`레벨 업! Lv ${e.level}${e.perkReady ? ' · [정비]에서 특성 선택' : ''}`, 'gold');
          for (const text of e.milestones) this.hud.toast(`해금: ${text}`, 'gold');
          break;
        case 'gemLevelUp':
          this.hud.toast(`${ABYSS_GEMS[e.id].name} 사용 레벨 ${e.level}`, 'gold');
          this.sfx.play('ding');
          break;
        case 'runewordFound':
          this.hud.toast(`히든 룬워드 발견! [${SKILL_RUNEWORDS[e.id].name}]`, 'big');
          this.sfx.play('runeword');
          break;
        case 'heroRevived':
          this.effects.shockwave(e.x, e.y, TILE * 4, 600, 0xffd23f);
          this.sfx.play('legendSummon');
          this.hud.toast('[불굴] 다시 일어섰습니다!', 'gold');
          break;
        case 'loot':
          this._lootToast(e);
          if (dropTier(e.kind === 'equip' ? this._equipDrop(e) : e) === 'mythic') vibrate('mythic');
          // 6I: 원정 룬·장비·강화 재료는 얻는 즉시 저장한다 (판 시작 기록에 더하므로 두 번 쌓이지 않는다)
          if (e.kind === 'rune' || e.kind === 'gear' || e.banked) bank = true;
          break;
        case 'classUnlocked':
          // 여러 직업이 함께 열리면 알림 하나로 묶고, 바로 저장해 같은 알림이 다음 탐사에서 또 나오지 않게 한다
          classes.push(e.name);
          bank = true;
          break;
        case 'actChanged':
          this.hud.toast(`Act ${e.act} · ${e.name}`, 'big');
          this._setBackground();
          break;
        case 'bossAhead':
          this.hud.toast(`곧 ${e.name} · 권장 Lv ${e.need}`, 'danger');
          break;
        case 'arenaDoorHint':
          this.hud.toast(`보스방 입구: ${e.dir < 0 ? '왼쪽' : '오른쪽'} ${e.cells}칸`, 'gold');
          break;
        case 'bossSpawn':
          this.hud.toast(`보스 출현: ${e.name}`, 'danger');
          this.sfx.play('boss');
          this.effects.shake(300, 0.008);
          break;
        case 'bossTelegraph':
          this.world.warn('circle', e);
          this.sfx.play('ventWarn');
          break;
        case 'bossSlam':
          this.effects.shockwave(e.x, e.y, TILE * e.radius * 2, 320, ABYSS_VIEW.telegraph);
          this.world.bossAct();
          this.world.bounce(e.x, e.y, e.radius, 9);
          this.effects.shake(200, 0.01);
          this.sfx.play('vent');
          break;
        case 'summon':
          this.effects.shockwave(e.x, e.y, TILE * 1.5, 260, COLORS.danger);
          break;
        case 'bossDown':
          this.world.clearWarnings();
          this.hud.toast(`${e.name} 처치! 새 체크포인트`, 'gold');
          this.sfx.play('bossDown');
          this.effects.shake(500, 0.012);
          break;
        case 'gateOpen':
          this.hud.toast(`${e.y}m 관문이 열렸습니다`, 'big');
          break;
        case 'monsterShoot':
          this.world.monsterShoot(e.uid);
          break;
        case 'skillEmpty':
          this.hud.toast(`${e.slot.toUpperCase()} 칸에 액티브 젬이 없습니다`);
          break;
        case 'heroDied':
          this.effects.pop('nest', e.x, e.y, 30);
          this.sfx.play('defeat');
          break;
        // ── 5B ──
        case 'chestOpened':
          this.world.objectPop(e.id);
          this.effects.pop(ABYSS_VIEW.chestBurst[e.tier].key, e.x, e.y, ABYSS_VIEW.chestBurst[e.tier].count);
          if (e.tier !== 'normal') this.effects.shake(110, 0.003);
          this.sfx.play('chestOpen');
          this.hud.toast(`${e.name}를 열었습니다`, e.tier === 'normal' ? '' : 'gold');
          break;
        case 'equipAutoDismantled':
          this.hud.toast(`가방 초과 자동 분해: ${e.name} (정수 +${e.essence})`);
          this.sfx.play('coin');
          break;
        // ── 5C 포획·동행 펫·소환권 ──
        case 'petCaptured':
          this._captured(e);
          break;
        case 'bossCaptureRoll': // 7F 잡았든 못 잡았든(천장) 바로 저장한다
          bank = true;
          break;
        case 'petLeap':
          this.effects.shockwave(e.x, e.y, TILE * 1.8, 220, ABYSS_VIEW.pets.boss.ring);
          break;
        case 'petSlam':
          this.effects.shockwave(e.x, e.y, TILE * e.radius * 2, 240, e.element === 'fire' ? ABYSS_VIEW.elements.fire : ABYSS_VIEW.pets.boss.ring);
          break;
        case 'petAttack':
          this.world.petAttack(e);
          if (!e.ranged) this.vfx.strike({ weaponId: 'sword', x: e.tx, y: e.ty, fromX: e.x, fromY: e.y, onMonster: true, vfxTier: 1 });
          break;
        case 'petMine':
          this.effects.chip({ type: 'rock', x: e.tx, y: e.ty }, e.x, e.y);
          this.world.tileChanged();
          break;
        case 'petWarp':
          this.effects.shockwave(e.x, e.y, TILE * 1.4, 220, ABYSS_VIEW.pets.aura);
          break;
        case 'petHit':
          this.world.petHit(e.uid);
          break;
        case 'petDown':
          this.hud.toast(`${e.name} 쓰러짐 · ${Math.round(e.reviveMs / 1000)}초 뒤 부활`);
          this.effects.pop('rock', e.x, e.y, 10);
          break;
        case 'petRevive':
          this.effects.shockwave(e.x, e.y, TILE * 1.6, 300, ABYSS_VIEW.pets.aura);
          break;
        case 'petPulse':
          this.world.pulse(e);
          this.sfx.play('pulse');
          break;
        case 'summonCharge':
          if (e.added) {
            this.hud.toast(`심연 영웅 소환권 +1 (보유 ${e.total})`, 'gold');
            this._drop({ kind: 'ticket', x: e.x, y: e.y });
          }
          break;
        // ── 6M 이야기와 숨겨진 마을 ──
        case 'dialogue':
          this._releaseAttack();
          this._talk(e);
          break;
        case 'storySaved':
          bank = true; // 이야기 기록은 바로 저장한다
          break;
        case 'villageEntered':
          if (e.first) {
            this.hud.picks.show({ id: `secret-${e.key}`, text: `비밀 발견! ${e.far ? '' : '맵 너머의 '}${e.name}`, color: '#ffd23f', cls: 'rare' });
            this.rare.goldEdge();
            vibrate('mythic');
            this.sfx.play('village');
            this.effects.shockwave(e.x, e.y, TILE * 9, 900, VILLAGE_VIEW.light.color);
            bank = true;
          } else this.hud.toast(`${e.name} · 안전 구역`, 'gold');
          break;
        // ── 7G 깨진 틈과 비밀 보상 ──
        case 'secretOpened':
          for (const dy of [-0.6, 0, 0.6, 1.2]) this.effects.breakAt(this._rockChips(e.y), e.x, e.y + dy, true);
          this.effects.shockwave(e.x, e.y, TILE * 5, 520, ABYSS_VIEW.secretCrack.glow);
          this.effects.shake(280, 0.009);
          this.sfx.play('crackOpen');
          this.hud.toast('쩍! 숨은 통로가 열렸다', 'gold');
          this.world.tileChanged();
          break;
        case 'trialShards':
          this.hud.toast(`시련의 조각 +${e.count}`, 'gold');
          bank = true;
          break;
        case 'secretBanked':
          bank = true;
          break;
        case 'springHeal':
          this.sfx.play('spring');
          this.effects.shockwave(hero.x, hero.y, TILE * 3, 500, VILLAGE_VIEW.springGlow);
          this.hud.toast('체력을 모두 회복했습니다', 'gold');
          break;
        // ── 8A 안식처 미니 이벤트 ──
        case 'refugeForged':
          this.sfx.play('runeword');
          this.effects.shockwave(e.x, e.y, TILE * 2.4, 420, VILLAGE_VIEW.refugeGlow);
          break;
        case 'gateKey':
          this.sfx.play('relic');
          this.hud.picks.show({ id: 'gateKey', text: `${e.name} 획득`, color: '#ffc35a' });
          break;
        case 'blessed':
          this.sfx.play('relic');
          this.effects.shockwave(hero.x, hero.y, TILE * 2.4, 420, VILLAGE_VIEW.springGlow);
          this.hud.picks.show({ id: `bless-${e.name}`, text: `${e.name} 축복 적용` });
          break;
        case 'shopOpen':
          this.hud.openShop();
          this.sfx.play('coin');
          break;
        case 'shopBuy':
          this.sfx.play('coin');
          this.effects.shockwave(e.x, e.y, TILE * 1.2, 200, 0xffd23f);
          break;
        case 'shopClose':
          break;
        // ── 6Y 0m 캠프 차원문 ──
        case 'warpGateNear':
          this._openWarp();
          break;
        case 'warped':
          this.sfx.play('warp');
          this._setBackground();
          this._follow(1);
          this.world.warpFlash(e.x, e.y);
          this.effects.pop('warp', e.x, e.y, CAMP_VIEW.warp.shards);
          this.hud.toast(`${e.depth}m · ${e.name}`, 'big');
          bank = true; // 마지막에 쓴 깊이를 바로 저장한다
          break;
        case 'portalEnter':
          this.world.clearWarnings();
          this.sfx.play('warp');
          this.effects.shockwave(e.x, e.y, TILE * 5, 500, ABYSS_VIEW.portals.portal);
          this.effects.shake(250, 0.006);
          this.hud.toast(`차원 석실 · ${e.name}`, 'danger');
          this._setBackground();
          this._follow(1);
          break;
        case 'portalExit':
          this.world.clearWarnings();
          this.sfx.play('warp');
          this.effects.shockwave(e.x, e.y, TILE * 3, 400, ABYSS_VIEW.portals.retreat);
          this.hud.toast(e.cleared ? '차원 석실에서 돌아왔습니다' : '후퇴했습니다 · 포탈이 닫혔습니다');
          this._setBackground();
          this._follow(1);
          break;
        case 'chargeTelegraph':
          this.world.warn('charge', e);
          this.sfx.play('ventWarn');
          break;
        case 'bossCharge':
          this.world.bossAct(500);
          this.effects.shockwave(e.tx, e.ty, TILE * 2, 260, ABYSS_VIEW.charge);
          this.effects.shake(180, 0.008);
          this.sfx.play('thud');
          break;
        case 'lavaTelegraph':
          this.world.warn('square', e);
          this.sfx.play('ventWarn');
          break;
        case 'lavaZone':
          this.world.bossAct();
          this.effects.shockwave(e.x, e.y, TILE * e.size, 300, ABYSS_VIEW.lava);
          this.sfx.play('vent');
          break;
        // ── 6G 보스 패턴·2페이즈 ──
        case 'bossPhase2':
          this.hud.toast(`${e.name} 2페이즈!`, 'danger');
          this.world.bossAct(e.ms);
          this.effects.shockwave(e.x, e.y, TILE * 7, 600, BOSS_VIEW.phase2);
          this.effects.shockwave(e.x, e.y, TILE * 4, 420, 0xffffff);
          this.effects.shake(e.ms, 0.01);
          this.sfx.play('roar');
          break;
        case 'bossWarn':
          this.world.warn(e.shape, e);
          this.sfx.play(e.shape === 'pull' ? 'gravity' : 'ventWarn');
          break;
        case 'bossLaser':
          this.world.bossLaser(e);
          this.world.bossAct();
          this.effects.shake(140, 0.006);
          this.sfx.play('laser');
          break;
        case 'linkBeam':
          this.sfx.play('laser');
          break;
        case 'ringBlast':
          this.world.ringBlast(e);
          this.world.bossAct();
          this.effects.shake(160, 0.007);
          this.sfx.play('frost');
          break;
        // ── 7G 새 몬스터 ──
        case 'mimicWoke':
          this.world.mimicWoke(e.uid);
          this.effects.shockwave(e.x, e.y, TILE * 2.2, 280, MOB_FX.wake);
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
          this.world.bossLaser(e);
          this.world.monsterAttack(e.uid);
          this.sfx.play('laser');
          break;
        case 'petRegen':
          this.effects.shockwave(e.x, e.y, TILE * 1.4, 360, MOB_FX.heal);
          break;
        case 'bossBlink':
          this.effects.shockwave(e.fromX, e.fromY, TILE * 2.4, 260, ABYSS_VIEW.shots.voidDevourer);
          this.effects.shockwave(e.x, e.y, TILE * 3, 320, ABYSS_VIEW.shots.voidDevourer);
          this.sfx.play('flicker');
          break;
        case 'webZone':
          this.sfx.play('whirl');
          break;
        case 'fireTrail':
          this.sfx.play('vent');
          break;
        case 'bossVolley':
          this.world.bossAct();
          this.sfx.play('hitMage');
          break;
        case 'hiddenBossDown':
          this.world.clearWarnings();
          this.hud.toast(`${e.name} 처치! 상자·복귀 포탈 열림`, 'gold');
          this.sfx.play('bossDown');
          this.effects.shake(500, 0.012);
          break;
        case 'runEnd':
          this.time.delayedCall(e.outcome === 'dead' ? RESULT_DELAY_MS : 200, () => this._settle(e.outcome, true));
          if (e.outcome === 'returned') this.sfx.play('clear');
          break;
        default:
          break;
      }
    }
    if (classes.length) {
      if (!this.dps) this.hud.toast(`전직 조건 달성: ${classes.join(', ')}`, 'gold');
      this.sfx.play('relic');
    }
    if (bank) this._provisionalSave();
  }

  /** 6M 석판·이정표·마을 사람: 할 말은 core가 정하고 여기서는 창만 연다 */
  _talk(e) {
    let note = '';
    if (e.gift) note = `비밀 대보상: ${e.gift.map((g) => this._giftName(g)).join(' · ')}`;
    if (e.lesson) note = `낀 젬 ${e.lesson.gems}개에 사용 경험치 +${e.lesson.exp}`;
    if (e.reward) note = `경험치 +${e.reward.exp} · 정수 +${e.reward.essence}${e.isNew ? ` · 탐사 일지 ${e.collected}/${LORE_IDS.length}` : ' · 이미 읽은 기록'}`;
    if (e.tempered) note = `${ABYSS_GEMS[e.tempered.id].name} T${e.tempered.tier} · 사용 경험치 +${e.tempered.exp}`;
    if (e.supply) note = `체력 ${e.supply.heal * 100}% 회복 · 이번 탐사 시야 +${e.supply.visionAdd}칸`;
    if (e.rerolled) note = `${equipmentName(e.rerolled.item)}<br>전: ${affixList(e.rerolled.before)}<br>후: ${affixList(e.rerolled.item.affixes)}`;
    this.sfx.play(e.isNew ? 'runeword' : e.supply ? 'chestOpen' : e.tempered ? 'relic' : 'click');
    this.hud.openTalk({ kind: e.kind, name: e.name, title: e.title, pages: e.pages, choices: e.choices?.map((c) => this._talkChoice(e.kind, c)), note });
  }

  /** 대화창 단추 하나 { id, name, desc, off } */
  _talkChoice(kind, c) {
    if (kind === 'spring') return { id: c, ...SPRING_BLESSINGS[c] };
    if (kind === 'gate') return { ...c, name: GATE_CHOICES[c.id].name, desc: c.off ? '환생한 뒤에 고를 수 있다' : GATE_CHOICES[c.id].desc };
    const item = this.state.profile.equipment.inventory.find((it) => String(it.uid) === c.id);
    return { ...c, name: equipmentName(item), desc: `${affixList(item.affixes)}<br>◆${c.cost}` };
  }

  /** 7G 장로의 대보상 한 줄 */
  _giftName(g) {
    switch (g.kind) {
      case 'equip': return dropLabel(this._equipDrop(g));
      case 'gem': return `${ABYSS_GEMS[g.id].name} T${g.tier}`;
      case 'essence': return `정수 +${g.count}`;
      case 'core': return `심연의 적핵 ×${g.count}`;
      case 'trial': return `시련의 조각 +${g.count}`;
      default: return `영웅 소환권 ×${g.count}`;
    }
  }

  _skillVfx(e) {
    const color = ABYSS_VIEW.elements[e.element] ?? 0xffffff;
    this.sfx.play(e.sound ?? 'hitHammer');
    if (e.runeword && !e.echo && !e.auto && !this.dps) this.hud.toast(`✦ ${e.name}`, 'gold');
    if (!e.echo && !e.auto) this.world.heroCast();
    const dir = { x: Math.cos(e.angle), y: Math.sin(e.angle) };
    switch (e.shape) {
      case 'cone': {
        const r = e.range * 0.6;
        this.vfx.strike({ weaponId: 'hammer', x: e.x + dir.x * r, y: e.y + dir.y * r, fromX: e.x, fromY: e.y, vfxTier: e.echo ? 2 : 3, splash: 1, vfxElement: e.element });
        this.effects.shockwave(e.x + dir.x * r, e.y + dir.y * r, TILE * e.range * 1.6, 260, color);
        break;
      }
      case 'circle':
        this.vfx.strike({ weaponId: 'hammer', x: e.x, y: e.y, fromX: e.x, fromY: e.y - 1, vfxTier: 4, splash: 2, vfxElement: e.element });
        this.effects.shockwave(e.x, e.y, TILE * e.radius * 2.2, 360, color);
        break;
      case 'spin':
        this.vfx.cleave({ x: e.x, y: e.y, reach: e.radius / 1.1, vfxTier: 3 });
        break;
      default:
        break;
    }
  }

  /** 포획 성공: 첫 포획은 파란 알림, 레벨 업은 금색 알림 */
  _captured(e) {
    if (e.boss) return this._bossCaptured(e);
    this.sfx.play('capture');
    this.effects.shockwave(e.x, e.y, TILE * (e.first ? 3.5 : 2), 450, ABYSS_VIEW.captureBanner);
    this.effects.pop('powerCrystal', e.x, e.y, e.first ? 22 : 10);
    if (e.first) this.hud.toast(`첫 포획! ${e.name} · 동행 펫 열림`, 'big');
    else if (e.levelUp) this.hud.toast(`${e.name} 포획 · 펫 Lv.${e.level}!`, 'gold');
    else if (e.essence) this.hud.toast(`${e.name} 포획 (최대 레벨: 정수 +${e.essence})`);
    else this.hud.toast(`${e.name} 포획 (${e.count}마리)`);
    return undefined;
  }

  /** 7F 보스 포획: 금빛·진홍 칩과 팡파르 */
  _bossCaptured(e) {
    this.sfx.play('bossCapture');
    this.effects.shockwave(e.x, e.y, TILE * 6, 620, ABYSS_VIEW.pets.boss.ring);
    this.effects.shockwave(e.x, e.y, TILE * 3.5, 460, ABYSS_VIEW.pets.boss.ring2);
    this.effects.pop('powerCrystal', e.x, e.y, 30);
    vibrate('mythic');
    this.hud.picks.show(bossCaptureChip(e));
  }

  /** 6K: 실물 드롭을 떨어뜨리고, 에픽 이상이면 보물 알림을 띄운다. 띄웠으면 true */
  _drop(e) {
    this.drops.spawn(e);
    if (!isTreasure(e)) return false;
    this.rare.show(e);
    return true;
  }

  /** 심연 장비 이벤트에는 고유 번호만 있어 가방에서 종류를 찾는다 */
  _equipDrop(e) {
    const item = this.state.profile.equipment.inventory.find((it) => it.uid === e.uid);
    return item ? { ...e, base: item.base } : e;
  }

  _lootToast(e) {
    const drop = e.kind === 'equip' ? this._equipDrop(e) : e;
    if (this._drop(drop)) return;
    const icon = dropIcon(drop);
    if (e.kind === 'gem') {
      const g = ABYSS_GEMS[e.id];
      this.hud.toast(`${g.rare ? '희귀 ' : ''}젬 획득: ${g.name}${e.tier > 1 ? ` T${e.tier}` : ''}`, g.rare ? 'gold' : '', icon);
    } else if (e.kind === 'equip') {
      this.hud.toast(`장비 획득: ${e.name}`, '', icon);
    } else if (e.kind === 'rune' || e.kind === 'gear') {
      this.hud.toast(e.kind === 'rune' ? `원정 룬 획득: ${lootName(e.id)} T${e.tier}` : `원정 장비 획득: [${GEAR_RARITIES[e.rarity].name}] ${lootName(e.id)}`, e.tier >= 3 ? 'gold' : '', icon);
    } else if (e.banked) {
      this.hud.toast(`원정 재료: ${lootName(e.id)} ×${e.count}`, '', icon);
    } else if (e.kind === 'material' && e.count > 1) {
      this.hud.toast(`${lootName(e.id)} ×${e.count}`, '', icon);
    }
  }

  /**
   * 판이 끝나면 한 번만 정산해 저장한다. 늘 판 시작 때의 재료(baseMaterials)에 더하므로
   * 임시 정산을 먼저 저장했더라도 덮어쓰기만 하고 두 번 더해지지 않는다
   */
  _settle(outcome, show = false) {
    if (this.settled) return;
    this.settled = true;
    if (!this.state.outcome) this.state.outcome = outcome;
    const summary = { ...this.state.summary(), outcome };
    const settled = settleRun(this.state.profile, this.baseMaterials, summary);
    this._store(settled);
    if (show) this.hud.showResult({ outcome, summary, settled, levelBefore: this.levelBefore });
  }

  /** 화면이 가려질 때: 지금까지를 '쓰러짐'으로 임시 저장 (판은 계속된다) */
  _provisionalSave() {
    if (this.settled) return;
    const settled = settleRun(this.state.profile, this.baseMaterials, { ...this.state.summary(), outcome: 'dead' });
    this._store(settled);
  }

  _store(settled) {
    this.save.set('abyss', bareProfile(settled.profile)); // 칭호는 딜 측정 기록에만 저장한다
    this.save.set('missions', dailyAfter(this.baseMissions, 'abyss', this.state.summary().maxDepth)); // 7E-2 재료처럼 늘 판 시작 때 기록에 더한다
    const { trialShards } = this.state;
    if (trialShards) {
      const dps = cleanDpsChallenge(this.baseDps);
      this.save.set('dpsChallenge', { ...dps, trialShards: dps.trialShards + trialShards }); // 늘 판 시작 때 기록에 더한다
    }
    this.save.set('materials', settled.materials);
    this.save.set('forge', addForgeLoot(this.baseForge, settled.kept).forge);
  }
}
