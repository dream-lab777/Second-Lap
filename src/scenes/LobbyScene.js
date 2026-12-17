import Phaser from 'phaser';
import { cleanProgress, chooseStage, cleanMaterials, cleanRaids } from '../core/metaProgress.js';
import { showsDamageNumbers } from '../core/saveStorage.js';
import { cleanForge, applyForgeCommand } from '../core/forgeLogic.js';
import { MasteryTracker } from '../core/MasteryTracker.js';
import { createRng } from '../core/rng.js';
import { LobbyView } from '../view/LobbyView.js';
import { SoundManager } from '../view/SoundManager.js';
import { getSave } from './sharedSave.js';

const FORGE_SOUNDS = {
  crafted: 'relic', runeSocketed: 'anvil', runeExtracted: 'anvil', dismantled: 'blockBreak', equipped: 'click', unequipped: 'click',
};

/**
 * 베이스캠프 로비 (MVP 4단계). 게임을 켜면 여기서 시작한다.
 * 화면은 HTML(LobbyView)이고, 이 장면은 대장간 명령을 core에 넘기고 결과를 저장한다.
 */
export class LobbyScene extends Phaser.Scene {
  constructor() {
    super('LobbyScene');
  }

  create() {
    this.save = getSave();
    // 대장간 판정용 난수. 로비에 들어올 때마다 새 시드 (새 판 시드와 같은 예외)
    this.rng = createRng(Math.floor(Math.random() * 2 ** 32));
    this.cameras.main.setBackgroundColor(0x14121a);
    this.sfx = new SoundManager({ muted: !!this.save.get('settings', {}).muted });
    this.view = new LobbyView({
      onSortie: (stage) => this._sortie(stage),
      onRaid: (raid) => this.scene.start('GameScene', { raid }),
      onToggleDamage: () => {
        const on = !showsDamageNumbers(this.save.get('settings'));
        this.save.set('settings', { ...this.save.get('settings', {}), showDamageNumbers: on });
        return on;
      },
      onSlot: (action, slot) => {
        if (action === 'info') return this.save.slotInfo(slot);
        if (action === 'save') return this.save.saveSlot(slot, Date.now());
        if (action === 'delete') return this.save.deleteSlot(slot);
        const result = this.save.loadSlot(slot);
        if (result.ok) this._afterLoad();
        return result;
      },
      onForge: (command) => this._forge(command),
      onSfx: (name) => this.sfx.play(name),
      onToggleMute: () => {
        const muted = !this.sfx.muted;
        this.sfx.setMuted(muted);
        this.save.set('settings', { ...this.save.get('settings', {}), muted });
        return muted;
      },
      onExportSave: () => this.save.exportText(),
      onImportSave: (text) => {
        const result = this.save.importText(text);
        if (result.ok) this._afterLoad();
        return result;
      },
    });
    this.view.open(this._model());
    this.view.setMuted(this.sfx.muted);
    this.events.once('shutdown', () => {
      this.view.close();
      this.sfx.destroy();
    });
  }

  /** 세이브를 바꿔 넣은 뒤: 화면과 음소거 상태를 새 세이브에 맞춘다 */
  _afterLoad() {
    this.sfx.setMuted(!!this.save.get('settings', {}).muted);
    this.view.setMuted(this.sfx.muted);
    this.view.render(this._model());
  }

  /** 로비 화면이 읽는 상태 */
  _model() {
    return {
      progress: cleanProgress(this.save.get('progress')),
      materials: cleanMaterials(this.save.get('materials')),
      forge: cleanForge(this.save.get('forge')),
      mastery: new MasteryTracker(this.save.get('mastery', {})),
      raids: cleanRaids(this.save.get('raids')),
      showDamageNumbers: showsDamageNumbers(this.save.get('settings')),
    };
  }

  /** 대장간 명령을 적용하고 성공하면 저장한다. 결과(event 또는 실패 사유)를 화면에 돌려준다 */
  _forge(command) {
    const model = this._model();
    const result = applyForgeCommand(model, command, this.rng);
    if (!result.ok) return result;
    this.save.set('forge', result.forge);
    this.save.set('materials', result.materials);
    const e = result.event;
    const sound = e.type === 'enhanced'
      ? { great: 'legendSummon', success: 'ding', fail: 'thud' }[e.result]
      : FORGE_SOUNDS[e.type];
    if (sound) this.sfx.play(sound);
    this.view.render(this._model(), e);
    return result;
  }

  _sortie(stageNumber) {
    const progress = chooseStage(this.save.get('progress'), stageNumber);
    this.save.set('progress', progress);
    this.scene.start('GameScene', { stage: progress.current });
  }
}
