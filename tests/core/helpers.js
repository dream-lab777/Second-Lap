import { BlockGrid } from '../../src/core/BlockGrid.js';

const TYPES = { s: 'shell', r: 'rock', c: 'core', R: 'relic', n: 'nest', N: 'eliteNest', T: 'turret' };

/** 문자 그림으로 격자를 만든다. s=외피 r=중층 c=코어 R=유물 n=둥지 N=정예 둥지 T=레이저 포탑 .=빈칸 */
export function gridFrom(rows) {
  const grid = new BlockGrid(rows.length);
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (TYPES[ch]) grid.setBlock(x, y, TYPES[ch]);
  }));
  grid.refreshOpen();
  return grid;
}

/** 조건을 만족할 때까지 틱을 진행. 걸린 틱 수를 돌려준다 */
export function tickUntil(state, done, maxTicks = 20000) {
  for (let n = 0; n < maxTicks; n++) {
    if (done()) return n;
    state.tick();
  }
  throw new Error(`${maxTicks}틱 안에 끝나지 않음`);
}
