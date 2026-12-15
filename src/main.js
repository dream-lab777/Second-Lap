import Phaser from 'phaser';
import { GameScene } from './scenes/GameScene.js';
import { LobbyScene } from './scenes/LobbyScene.js';
import { COLORS } from './view/theme.js';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: COLORS.ground,
  scale: { mode: Phaser.Scale.RESIZE },
  disableContextMenu: true, // 우클릭은 집결 해제에 사용
  scene: [LobbyScene, GameScene], // 처음에는 베이스캠프 로비
});

if (import.meta.env.DEV) window.__game = game; // 개발 중 콘솔 확인용

// 창 크기뿐 아니라 하단 UI 높이가 바뀌거나 휴대폰을 돌렸을 때도 캔버스를 영역에 맞춘다
new ResizeObserver(() => {
  if (game.isBooted) game.scale.refresh();
}).observe(document.getElementById('game'));
