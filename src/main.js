import Phaser from 'phaser';
import { LobbyScene } from './scenes/LobbyScene.js';
import { COLORS } from './view/theme.js';
import { loadPixelFont } from './view/fonts.js';
import { loadAssets } from './view/assetLoader.js';
import { installZoomGuard } from './view/zoomGuard.js';
import { installStatTooltip } from './view/statTooltip.js';

function start() {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    pixelArt: true, // 도트 그래픽: 확대해도 번지지 않게 (antialias 끔, 좌표 반올림)
    parent: 'game',
    backgroundColor: COLORS.ground,
    scale: { mode: Phaser.Scale.RESIZE },
    disableContextMenu: true, // 우클릭은 집결 해제에 사용
    input: { activePointers: 4 }, // 6B: 조이스틱 + [공격] + Q/E 같은 동시 터치 (마우스 포함 손가락 4개까지)
    scene: [LobbyScene], // 타이틀·로비. 전투와 심연은 출격할 때 읽는다 (scenes/lazyScenes.js)
  });

  installStatTooltip();
  installZoomGuard();
  if (import.meta.env.DEV) window.__game = game; // 개발 중 콘솔 확인용

  // 창 크기뿐 아니라 하단 UI 높이가 바뀌거나 휴대폰을 돌렸을 때도 캔버스를 영역에 맞춘다
  new ResizeObserver(() => {
    if (!game.isBooted) return;
    // refresh()만으로는 부모 크기를 다시 재지 않아, 하단 HUD가 나타나도 캔버스가 화면 전체 높이로 남았다
    game.scale.getParentBounds();
    game.scale.refresh();
  }).observe(document.getElementById('game'));
}

// 도트 글꼴과 그림 목록을 먼저 읽고 게임을 켠다 (피해 숫자 같은 Phaser 글자도 도트 글꼴로)
Promise.all([loadPixelFont(), loadAssets()]).then(start);
