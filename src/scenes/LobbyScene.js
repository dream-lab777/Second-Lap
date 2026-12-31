import Phaser from 'phaser';
import { cleanProgress, chooseStage, cleanMaterials, cleanRaids } from '../core/metaProgress.js';
import { gearSortOf } from '../core/gearSort.js';
import { graphicsQualityOf, pcAimModeOf } from '../core/saveStorage.js';
import { cleanForge, applyForgeCommand } from '../core/forgeLogic.js';
import { craftMythic } from '../core/mythicForge.js';
import { MasteryTracker } from '../core/MasteryTracker.js';
import { createRng } from '../core/rng.js';
import { cleanAbyss, withCodexBonus, withDamageBonus, applyAbyssHubCommand, AbyssHubCommandType } from '../core/abyss/abyssProfile.js';
import { LobbyView } from '../view/LobbyView.js';
import { AudioControl } from '../audio/audioControl.js';
import { setQuality } from '../view/quality.js';
import { TitleView } from '../view/TitleView.js';
import { abyssEntry, clearEntry, dpsEntry, expeditionEntry } from '../core/sceneEntry.js';
import { localDate } from '../core/dpsChallenge.js';
import { titleDamageBonus } from '../core/trialShopLogic.js';
import { buyTrial, claimDpsWeekly, dpsIdentity, loadBoard, renameDps, wearDpsTitle } from './dpsRecords.js';
import { flipSwitch, switchStates } from './playSettings.js';
import { claimMission, noteDaily } from './missionRecords.js';
import { codexBonus } from '../core/codexProgress.js';
import { cleanMissions, readyMissions } from '../core/missionTracker.js';
import { GuideRun } from './guideRun.js';
import { isFreshSave, menuState, readMenus } from '../core/unlocks.js';
import { MENU_UNLOCKS } from '../data/unlocks.js';
import { lobbyStep } from '../core/tutorial.js';
import { START_GEMS } from '../data/abyssSkills.js';
import { applyFeel, vibrate } from '../view/feel.js';
import { startLazy, prefetchScenes } from './lazyScenes.js';
import { getSave } from './sharedSave.js';

const CRAFT_EVENTS = ['enhanced', 'runeMerged', 'runesBulkMerged']; // 7E-2 일일 미션 [대장간 손질]
const GEM_MERGES = [AbyssHubCommandType.MERGE_GEM, AbyssHubCommandType.BULK_MERGE_GEMS];

let titleShown = false; // 타이틀은 접속할 때 한 번. 전투에서 돌아오면 바로 로비

const FORGE_SOUNDS = {
  runeSocketed: 'anvil', runeExtracted: 'anvil', runeMerged: 'rareSummon', runesBulkMerged: 'rareSummon', dismantled: 'blockBreak', bulkDismantled: 'blockBreak', equipped: 'click', autoEquipped: 'anvil', unequipped: 'click',
};

/**
 * 타이틀(6C)과 베이스캠프 로비 (MVP 4단계). 게임을 켜면 여기서 시작한다.
 * 화면은 HTML(LobbyView)이고, 이 장면은 대장간 명령을 core에 넘기고 결과를 저장한다.
 */
export class LobbyScene extends Phaser.Scene {
  constructor() {
    super('LobbyScene');
  }

  /** @param data 심연 탐사에서 돌아오면 { tab: 'abyss' }, 딜 측정 순위표를 보려면 { dps: 부문 }, 시련 교환소까지 열려면 shop: true */
  create(data) {
    this.save = getSave();
    this.freshMenus = [];
    // 대장간 판정용 난수. 로비에 들어올 때마다 새 시드 (새 판 시드와 같은 예외)
    this.rng = createRng(Math.floor(Math.random() * 2 ** 32));
    this.cameras.main.setBackgroundColor(0x14121a);
    setQuality(graphicsQualityOf(this.save.get('settings')));
    this.audio = new AudioControl(this.save);
    this.audio.play('lobby');
    this.sfx = this.audio.sfx;
    applyFeel(this.save.get('settings'));
    this.guide = new GuideRun(this.save);
    this.boardSeen = false;
    this.view = new LobbyView({
      onSortie: (stage) => this._sortie(stage),
      onRaid: (raid) => this._start('GameScene', expeditionEntry({ raid })),
      onQuality: (id) => {
        this.save.set('settings', { ...this.save.get('settings', {}), graphicsQuality: id });
        this._applyQuality();
        this.view.render(this._model());
      },
      onAimMode: (id) => {
        this.save.set('settings', { ...this.save.get('settings', {}), pcAimMode: id });
        this.view.render(this._model());
      },
      onSort: (id) => {
        this.save.set('settings', { ...this.save.get('settings', {}), gearSort: id });
        this.view.model.gearSort = id;
        this.sfx.play('click');
      },
      onSwitch: (key) => flipSwitch(this.save, key),
      onGuide: () => this.guide.replay(),
      onSlot: (action, slot) => {
        if (action === 'info') return this.save.slotInfo(slot);
        if (action === 'save') return this.save.saveSlot(slot, Date.now());
        if (action === 'delete') return this.save.deleteSlot(slot);
        const result = this.save.loadSlot(slot);
        if (result.ok) this._afterLoad();
        return result;
      },
      onForge: (command) => this._forge(command),
      onAbyss: (command) => this._abyss(command),
      onCraft: (id) => this._craft(id),
      onAbyssSortie: () => this._start('AbyssScene', abyssEntry()),
      onDps: {
        start: (mode) => this._start(mode === 'abyss' ? 'AbyssScene' : 'GameScene', dpsEntry()),
        rename: (name) => renameDps(this.save, name),
        board: (mode, scope) => loadBoard(this.save, mode, scope),
        weekly: () => this._trial(claimDpsWeekly(this.save), 'rareSummon'),
        buy: (id, pick) => this._trial(buyTrial(this.save, id, pick, this.rng), pick ? 'dropMythic' : 'legendSummon'),
        title: (id) => this._trial(wearDpsTitle(this.save, id), 'relic'),
      },
      onMission: (pick) => this._trial(claimMission(this.save, this._model(), pick), 'rareSummon'),
      onSfx: (name) => this.sfx.play(name),
      onToggleMute: () => this.audio.toggleMute(),
      onAudio: (patch) => this.audio.change(patch),
      onExportSave: () => this.save.exportText(),
      onImportSave: (text) => {
        const result = this.save.importText(text);
        if (result.ok) this._afterLoad();
        return result;
      },
    });
    if (data?.tab) this.view.tab = data.tab;
    if (data?.dps) this.view.openDps(data.dps);
    this.view.open(this._model());
    if (data?.shop) this.view.openTrialShop();
    this.view.setAudio(this.audio.settings);
    this.title = new TitleView({
      onStart: async () => {
        this.sfx.play('relic');
        // 새 게임은 로비를 거치지 않고 바로 스테이지 1. 제목 화면은 전투가 열릴 때 함께 닫힌다
        if (this._summary().fresh && await startLazy(this, 'GameScene', expeditionEntry({ stage: 1 }))) return false;
        prefetchScenes();
        return true;
      },
      onSettings: (slots) => this.view.openSettings(slots),
    });
    if (titleShown) prefetchScenes();
    else this.title.open(this._summary());
    titleShown = true;
    this._announceMenus();
    this.events.once('shutdown', () => {
      clearEntry(this);
      this.title.close();
      this.guide.destroy();
      this.view.close();
      this.sfx.destroy();
    });
  }

  /** 7E-1 맥락형 안내: 장비가 생기면 [부대·장비], 새 젬이 생기면 6소켓 보드 */
  update() {
    const { view } = this;
    const board = view.root.querySelector('.sb-host .sb-board');
    if (this.boardSeen && !board) this.guide.done('board'); // 보고 나왔으면 끝난 것으로 본다
    const { forge, abyss } = view.model;
    const step = lobbyStep(this.guide.tut, { tab: view.tab, hasGear: forge.items.length > 0, onBoard: !!board, foundGem: abyss.gems.length > START_GEMS.length });
    this.boardSeen = step === 'board';
    if (!step) return this.guide.hide();
    const find = (...list) => list.map((sel) => view.root.querySelector(sel)).find((el) => el?.offsetParent);
    return this.guide.show(step, step === 'board'
      ? find('.sb-socket.empty', '.sb-board')
      : find('.im [data-action="party-on"]:not(:disabled)', '.im [data-action="enhance"]:not(:disabled)', ...(view.tab === 'party' ? ['.bag-pane .bag-cell:not(.empty)', '.doll-slot .bag-cell:not(.empty)'] : []), '#lobby-tabs [data-tab="party"]'));
  }

  /** 세이브를 바꿔 넣은 뒤: 화면과 음소거 상태를 새 세이브에 맞춘다 */
  _afterLoad() {
    applyFeel(this.save.get('settings'));
    this.guide.reload();
    this.freshMenus = [];
    this.view.setAudio(this.audio.refresh());
    this._applyQuality();
    this.view.render(this._model());
    this.title.render(this._summary());
    this._announceMenus();
  }

  /** 새로 열린 메뉴를 한 번 알린다 */
  _announceMenus() {
    const names = MENU_UNLOCKS.filter((m) => this.freshMenus.includes(m.id)).map((m) => m.name);
    if (names.length) this.view.notify(names.length > 2 ? `새 메뉴 ${names.length}개가 열렸습니다` : `새 메뉴: ${names.join(', ')}`, 'great');
  }

  _applyQuality() {
    setQuality(graphicsQualityOf(this.save.get('settings')));
    this.view.refreshFx();
    this.title.refreshFx();
  }

  /** 타이틀의 진행 요약 */
  _summary() {
    const model = this._model();
    const { progress, forge, abyss } = model;
    const depth = Math.max(abyss.classProgress.maxDepth, abyss.bestDepth);
    return { fresh: isFreshSave(model), best: progress.best, depth, heroLevel: abyss.level, items: forge.items.length + abyss.equipment.inventory.length };
  }

  /** 전투·심연 장면을 (처음이면 읽어서) 시작한다 */
  async _start(key, data) {
    if (!(await startLazy(this, key, data))) this.view.notify('전투 화면을 읽지 못했습니다. 연결을 확인하고 다시 눌러 주세요', 'error');
  }

  /** 로비 화면이 읽는 상태 */
  _model() {
    const forge = cleanForge(this.save.get('forge'));
    const dps = dpsIdentity(this.save);
    const progress = cleanProgress(this.save.get('progress'));
    const abyss = cleanAbyss(this.save.get('abyss'));
    const codex = codexBonus({ forge, abyss, progress }); // 7E-2 도감 수집 보너스
    const today = localDate(new Date());
    const model = {
      progress,
      materials: cleanMaterials(this.save.get('materials')),
      forge,
      mastery: new MasteryTracker(this.save.get('mastery', {})),
      raids: cleanRaids(this.save.get('raids')),
      switches: switchStates(this.save),
      graphicsQuality: graphicsQualityOf(this.save.get('settings')),
      gearSort: gearSortOf(this.save.get('settings')),
      pcAimMode: pcAimModeOf(this.save.get('settings')),
      dps, // 6Z 딜 측정 기록과 순위표 이름
      today,
      codex,
      missions: cleanMissions(this.save.get('missions')),
      abyss: withCodexBonus(withDamageBonus(abyss, titleDamageBonus(dps)), codex), // 6Z-2 칭호, 도감 보너스는 계산용으로만 붙인다
    };
    return { ...model, ready: readyMissions(model, today), menus: this._menus(model) };
  }

  /** 열린 메뉴. 새로 열린 것이 있으면 저장하고, 이번 로비 동안 NEW 표시로 남긴다 */
  _menus(model) {
    const saved = this.save.get('menus');
    const state = menuState(readMenus(saved, model), model);
    if (!saved || state.fresh.length) this.save.set('menus', state.menus);
    this.freshMenus = [...(this.freshMenus ?? []), ...state.fresh];
    return { open: state.open, next: state.next, fresh: this.freshMenus };
  }

  /** 심연 거점 명령 (회차 특성·윤회 트리·젬·소켓·장비·전직·환생). 성공하면 저장한다 */
  _abyss(raw) {
    // 접사 재굴림의 시드는 로비 난수로 정한다
    const command = raw.type === AbyssHubCommandType.REROLL_ABYSS_ITEM ? { ...raw, seed: Math.floor(this.rng() * 2 ** 32) } : raw;
    const result = applyAbyssHubCommand(cleanAbyss(this.save.get('abyss')), command);
    if (!result.ok) return result;
    this.save.set('abyss', result.profile);
    if (command.type === AbyssHubCommandType.SOCKET) this.guide.done('board');
    if (GEM_MERGES.includes(command.type)) noteDaily(this.save, 'craft');
    const sound = {
      [AbyssHubCommandType.REBIRTH]: 'legendSummon', [AbyssHubCommandType.CHANGE_CLASS]: 'relic',
      [AbyssHubCommandType.CHOOSE_PERK]: 'relic', [AbyssHubCommandType.REROLL_ABYSS_ITEM]: 'anvil', [AbyssHubCommandType.BUY_UPGRADE]: 'ding',
      [AbyssHubCommandType.EQUIP_ABYSS_ITEM]: 'anvil', [AbyssHubCommandType.AUTO_EQUIP_ABYSS]: 'anvil', [AbyssHubCommandType.DISMANTLE_ABYSS_ITEM]: 'coin', [AbyssHubCommandType.BULK_DISMANTLE_ABYSS]: 'coin',
      [AbyssHubCommandType.EQUIP_ABYSS_PET]: 'capture',
    }[command.type] ?? 'click';
    // 6소켓 보드 명령은 보드(SkillBoardUI)가 직접 소리를 낸다
    const boardOwned = [AbyssHubCommandType.SOCKET, AbyssHubCommandType.UNSOCKET, AbyssHubCommandType.SWAP_ABYSS_SOCKETS, AbyssHubCommandType.MERGE_GEM, AbyssHubCommandType.BULK_MERGE_GEMS, AbyssHubCommandType.SELECT_PRESET];
    if (!boardOwned.includes(command.type)) this.sfx.play(sound);
    this.view.render(this._model());
    return result;
  }

  /** 대장간 명령을 적용하고 성공하면 저장한다. 결과(event 또는 실패 사유)를 화면에 돌려준다 */
  _forge(command) {
    const model = this._model();
    const result = applyForgeCommand(model, command, this.rng);
    if (!result.ok) return result;
    this.save.set('forge', result.forge);
    this.save.set('materials', result.materials);
    const e = result.event;
    if (['equipped', 'autoEquipped', 'enhanced'].includes(e.type)) this.guide.done('gear');
    if (CRAFT_EVENTS.includes(e.type)) noteDaily(this.save, 'craft');
    const sound = e.type === 'enhanced'
      ? { great: 'legendSummon', success: 'ding', fail: 'thud' }[e.result]
      : FORGE_SOUNDS[e.type];
    if (sound) this.sfx.play(sound);
    this.view.render(this._model(), e);
    return result;
  }

  /** 6Z-2 시련의 조각을 쓰거나 받은 결과: 성공이면 소리와 함께 화면을 새로 그린다 */
  _trial(result, sound) {
    if (!result.ok) return result;
    this.sfx.play(sound);
    this.view.render(this._model());
    return result;
  }

  /** 6Z-1 신화 확정 제작: 대장간·재료·심연 기록을 함께 저장한다 */
  _craft(id) {
    const result = craftMythic({ forge: cleanForge(this.save.get('forge')), materials: cleanMaterials(this.save.get('materials')), abyss: cleanAbyss(this.save.get('abyss')) }, id, this.rng);
    if (!result.ok) return result;
    for (const key of ['forge', 'materials', 'abyss']) this.save.set(key, result[key]);
    this.sfx.play('dropMythic');
    vibrate('mythic');
    this.view.render(this._model());
    return result;
  }

  _sortie(stageNumber) {
    const progress = chooseStage(this.save.get('progress'), stageNumber);
    this.save.set('progress', progress);
    this._start('GameScene', expeditionEntry({ stage: progress.current }));
  }
}
