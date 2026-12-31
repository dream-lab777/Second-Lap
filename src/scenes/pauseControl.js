// 7E-1 전투 장면의 일시정지. 장면(Phaser)을 통째로 멈춰 core 시간·연출·타이머가 함께 선다.
// 화면이 가려지면(탭 전환·앱 전환) 스스로 열리고, 돌아와도 [계속하기]를 누를 때까지 기다린다
import { PauseMenu } from '../view/PauseMenu.js';
import { battleSettings } from './playSettings.js';

export class PauseControl {
  /**
   * @param canOpen 지금 멈출 수 있는지 (이미 멈춘 창이 떠 있거나 판이 끝났으면 false)
   * @param buttons PauseMenu 단추. 'resume'·'settings'가 아닌 것은 run을 부른다
   */
  constructor(scene, { buttons, canOpen, onOpen = () => {}, onClose = () => {}, onHidden = () => {} }) {
    Object.assign(this, { scene, canOpen, onOpen });
    this.menu = new PauseMenu({
      buttons,
      settings: battleSettings(scene),
      onPick: (id) => buttons.find((b) => b.id === id).run(),
      onClose: () => {
        scene.scene.resume();
        scene.input.keyboard?.resetKeys(); // 멈춘 동안 뗀 키가 눌린 채로 남지 않게
        onClose();
      },
    });
    this.onVisibility = () => {
      if (document.visibilityState !== 'hidden') return;
      onHidden();
      this.open();
    };
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  get isOpen() {
    return this.menu.isOpen;
  }

  open() {
    if (this.isOpen || !this.canOpen()) return;
    this.onOpen();
    this.scene.guide?.hide();
    this.menu.open();
    this.scene.scene.pause();
  }

  destroy() {
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.menu.destroy();
  }
}
