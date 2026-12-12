import Phaser from 'phaser';
import { GameScene } from './scenes/GameScene.js';
import { COLORS } from './view/theme.js';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: COLORS.ground,
  scale: { mode: Phaser.Scale.RESIZE },
  disableContextMenu: true, // 우클릭은 집결 해제에 사용
  scene: [GameScene],
});

if (import.meta.env.DEV) window.__game = game; // 개발 중 콘솔 확인용
