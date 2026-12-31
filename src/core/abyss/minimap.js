// 7F 미니맵이 보여 줄 것을 고르는 순수 로직. 안개 밖은 지형도 표시도 내보내지 않고, 초음파 박쥐가 드러낸 자리만 예외다
import { FOG, TILE_CODES as T, arenaOf } from './AbyssMap.js';

/** 영웅을 가운데 두고 보여 주는 칸: 좌우 18칸, 위아래 16칸 (37×33칸) */
export const MINIMAP_HALF = { cols: 18, rows: 16 };

/** 오브젝트 종류 → 표시 종류. 없는 것(모닥불·주민·횃불 등)은 그리지 않는다 */
const MARK_OF = {
  chest: 'chest', merchant: 'merchant', portal: 'portal', tablet: 'note', signpost: 'note', warpgate: 'gate', retreat: 'gate', exit: 'gate', vein: 'vein',
};

/** 미니맵을 접어 두었는지 (settings.minimapCollapsed, 없으면 펼침) */
export const minimapCollapsedOf = (settings) => settings?.minimapCollapsed === true;

/**
 * 한 칸의 지형 종류. 아직 탐사하지 않은 칸은 null
 * 지도 아래쪽은 가까이 가야 만들어지므로, 만들어진 행까지만 묻는다 (물어보는 것만으로 새로 만들어져 상자·상인 배치가 바뀌지 않게)
 * @returns {null | 'empty' | 'rock' | 'gold' | 'crystal' | 'boss' | 'wall' | 'safe'}
 */
export function minimapTile(map, x, y) {
  if (!map.inside(x, y) || y >= map.generatedRows || map.fogAt(x, y) === FOG.UNSEEN) return null;
  switch (map.get(x, y)) {
    case T.rock:
    case T.hard: return 'rock';
    case T.goldVein: return 'gold';
    case T.crystalVein: return 'crystal';
    case T.gate: return 'boss';
    case T.secretCrack: // 7G 깨진 틈은 부서질 때까지 벽으로만 보인다
    case T.wall: return !map.isDimension && arenaOf(y) !== null ? 'boss' : 'wall';
    default: return map.safeZoneAt(x, y) ? 'safe' : 'empty';
  }
}

const near = (o, h, half) => Math.abs(o.x - h.x) <= half.cols + 0.5 && Math.abs(o.y - h.y) <= half.rows + 0.5;

/**
 * 창 안의 지형 [{ x, y, kind, lit }]. lit은 지금 시야 안인지 (탐사만 한 칸은 어둡게)
 * margin칸 더 넓게 준다 (칸 사이를 걷는 동안 가장자리가 비지 않게)
 */
export function minimapTiles(state, half = MINIMAP_HALF, margin = 1) {
  const { map, hero } = state;
  const cx = Math.round(hero.x);
  const cy = Math.round(hero.y);
  const out = [];
  for (let y = cy - half.rows - margin; y <= cy + half.rows + margin; y++) {
    for (let x = cx - half.cols - margin; x <= cx + half.cols + margin; x++) {
      const kind = minimapTile(map, x, y);
      if (kind) out.push({ x, y, kind, lit: map.fogAt(x, y) === FOG.VISIBLE });
    }
  }
  return out;
}

/**
 * 창 안의 표시 [{ kind, x, y, pulse? }], 나중 것이 위에 놓인다
 * - 탐사한 칸의 상자(안 연 것)·상인·포탈(안 쓴 것)·석판·이정표·차원문, 시야 안의 몬스터, 보스
 * - pulse: 초음파 박쥐가 드러낸 자리. 안개 너머도 보이고 깜박인다
 */
export function minimapMarks(state, half = MINIMAP_HALF) {
  const { map, hero } = state;
  const seen = (o) => map.inside(Math.round(o.x), Math.round(o.y)) && map.fogAt(Math.round(o.x), Math.round(o.y));
  const out = [];
  for (const o of state.activeObjects) {
    const kind = MARK_OF[o.kind];
    if (!kind || o.opened || o.used || (o.kind === 'exit' && !o.active) || !near(o, hero, half) || !seen(o)) continue;
    out.push({ kind, x: o.x, y: o.y });
  }
  for (const m of state.pulseMarks) if (MARK_OF[m.kind] && near(m, hero, half)) out.push({ kind: MARK_OF[m.kind], x: m.x, y: m.y, pulse: true });
  for (const m of state.monsters) {
    if (m.dead || !near(m, hero, half) || (m.boss ? !seen(m) : seen(m) !== FOG.VISIBLE)) continue;
    out.push({ kind: m.boss ? 'boss' : m.disguised ? 'chest' : 'monster', x: m.x, y: m.y }); // 7G 위장한 미믹은 상자로 보인다
  }
  return out.sort((a, b) => (a.kind === 'boss') - (b.kind === 'boss'));
}
