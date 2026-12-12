import { BlockGrid } from './BlockGrid.js';
import { FIELD_MARGIN } from '../data/balance.js';

/** 스테이지 정의 → 블록 격자. 외곽은 사인파를 겹쳐 울퉁불퉁하게 만든다 */
export function generateStage(stage, rng) {
  const size = stage.gridSize + FIELD_MARGIN * 2;
  const grid = new BlockGrid(size);
  const mid = (size - 1) / 2;
  const maxR = (stage.gridSize - 1) / 2;
  const waves = [2, 3, 5].map((freq) => ({ freq, phase: rng() * Math.PI * 2 }));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - mid;
      const dy = y - mid;
      if (Math.max(Math.abs(dx), Math.abs(dy)) <= stage.coreHalf) {
        grid.setBlock(x, y, 'core');
        continue;
      }
      const angle = Math.atan2(dy, dx);
      const wave = waves.reduce((s, w) => s + Math.sin(angle * w.freq + w.phase), 0) / waves.length;
      const edge = Math.min(maxR + 0.3, stage.radius + wave * stage.wobble);
      const dist = Math.hypot(dx, dy);
      if (dist > edge) continue;
      grid.setBlock(x, y, dist / edge < stage.rockRatio ? 'rock' : 'shell');
    }
  }
  grid.refreshOpen();
  return grid;
}
