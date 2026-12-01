import Phaser from 'phaser';

/** 에셋 로딩용 (MVP는 도형만 쓰므로 바로 전투 씬으로 이동) */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create() {
    this.scene.start('BattleScene');
  }
}
