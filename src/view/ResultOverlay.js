import { GAME_WIDTH, GAME_HEIGHT } from '../config/gameConfig.js';
import { Result } from '../core/victory.js';

/** 승리/패배 결과 오버레이 + '다시 시작' 버튼 */
export class ResultOverlay {
  constructor(scene) {
    this.scene = scene;
    this.shown = false;
  }

  show(result, onRestart) {
    if (this.shown) return;
    this.shown = true;
    const s = this.scene;
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const win = result === Result.WIN;

    // 뒤쪽 클릭 차단용 반투명 배경
    s.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.6).setInteractive().setDepth(100);
    s.add
      .text(cx, cy - 70, win ? '승리!' : '패배', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '72px',
        fontStyle: 'bold',
        color: win ? '#3fa9f5' : '#e5484d',
      })
      .setOrigin(0.5)
      .setDepth(101);

    const button = s.add
      .rectangle(cx, cy + 50, 240, 64, 0x1c2336)
      .setStrokeStyle(3, 0xffffff, 0.8)
      .setInteractive({ useHandCursor: true })
      .setDepth(101);
    s.add
      .text(cx, cy + 50, '다시 시작', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '28px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(102);
    button.on('pointerup', onRestart);
  }
}
