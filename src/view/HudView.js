import { GAME_HEIGHT } from '../config/gameConfig.js';

const FONT = { fontFamily: 'Arial, sans-serif', color: '#c9d1e0' };

/** 안내 문구 + 출병 비율 토글 버튼 (모바일은 우클릭·Shift가 없어서 필요) */
export class HudView {
  constructor(scene, { onToggleFullSend }) {
    scene.add.text(16, 16, '드래그: 50% 출병 · 우클릭/Shift 드래그: 100% · 이동 중인 내 부대 클릭: 회군', {
      ...FONT,
      fontSize: '16px',
    });

    const w = 170;
    const h = 52;
    const x = 16 + w / 2;
    const y = GAME_HEIGHT - 16 - h / 2;
    this.button = scene.add
      .rectangle(x, y, w, h, 0x1c2336)
      .setStrokeStyle(2, 0x5a6480)
      .setInteractive({ useHandCursor: true });
    this.buttonLabel = scene.add.text(x, y, '', { ...FONT, fontSize: '20px', fontStyle: 'bold' }).setOrigin(0.5);
    this.button.on('pointerdown', (pointer, lx, ly, event) => {
      event.stopPropagation();
      onToggleFullSend();
    });
  }

  setFullSend(on) {
    this.buttonLabel.setText(on ? '출병 100%' : '출병 50%');
    this.buttonLabel.setColor(on ? '#ffb020' : '#c9d1e0');
    this.button.setStrokeStyle(2, on ? 0xffb020 : 0x5a6480);
  }
}
