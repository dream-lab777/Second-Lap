import { BlockGrid } from './BlockGrid.js';
import { FIELD_MARGIN } from '../data/balance.js';

/**
 * 스테이지 정의 → 블록 격자. 외곽은 사인파를 겹쳐 울퉁불퉁하게 만든다
 * @param hpMul 스테이지 번호에 따른 블록 체력 배율 (core/stageProgress.js)
 */
export function generateStage(stage, rng, hpMul = 1) {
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
  if (stage.buried) buryBlocks(grid, stage, rng);
  if (hpMul !== 1) {
    for (const b of grid.blocks) if (b) b.hp = b.maxHp = Math.round(b.maxHp * hpMul);
  }
  grid.refreshOpen();
  return grid;
}

/** 중층 블록 일부를 유물·둥지로 바꾼다. 서로 buriedSpacing칸 이상 떨어뜨린다 */
function buryBlocks(grid, { buried, buriedSpacing }, rng) {
  const types = Object.entries(buried).flatMap(([type, count]) => Array(count).fill(type));
  const rocks = grid.blocks.filter((b) => b?.type === 'rock');

  for (let attempt = 0; attempt < 300; attempt++) {
    const spots = [];
    for (const b of shuffle(rocks, rng)) {
      if (spots.length === types.length) break;
      const apart = spots.every((s) => Math.max(Math.abs(s.x - b.x), Math.abs(s.y - b.y)) >= buriedSpacing);
      if (apart) spots.push(b);
    }
    if (spots.length === types.length) {
      spots.forEach((s, i) => grid.setBlock(s.x, s.y, types[i]));
      return;
    }
  }
  throw new Error('특수 블록을 배치할 공간이 부족합니다. stages.js의 buried 또는 buriedSpacing을 줄이세요.');
}

export function shuffle(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
