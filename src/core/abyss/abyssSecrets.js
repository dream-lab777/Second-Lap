// 7G 지도 가장자리의 '깨진 틈'과 그 너머 숨은 마을. 자리는 판 시드로만 정해져 청크를 어느 순서로 만들어도 같다.
// 틈이 부서지기 전에는 통로도 마을도 없다 (모두 벽). 부서지는 순간 AbyssMap.openSecret()이 파낸다
import { createRng, sample } from '../rng.js';
import { ABYSS_MAP } from '../../data/abyssBalance.js';
import { REFUGE } from '../../data/abyssRefuge.js';
import { ABYSS_VILLAGES, CRACK_HINT_SPAN, FAR_VILLAGE, HIDDEN_PLACE_POOL, VILLAGE_LAYOUT } from '../../data/abyssVillages.js';

const NEAR = Object.values(ABYSS_VILLAGES);
const L = VILLAGE_LAYOUT;

/** y행에서 파 들어갈 수 있는 좌우 끝 칸 (6M). 바로 바깥 칸이 경계벽이다 */
export function boundsOfRow(y) {
  const W = ABYSS_MAP.actWidths;
  const half = (W[Math.min(W.length - 1, Math.floor(Math.max(0, y) / ABYSS_MAP.bossEvery))] - 1) / 2;
  return { left: ABYSS_MAP.startX - half, right: ABYSS_MAP.startX + half };
}

/** n번째 비밀의 정의: 0~2 이름 있는 마을, 그 뒤로는 100m마다 심연 너머의 안식처 */
function defOf(n) {
  if (n < NEAR.length) return { ...NEAR[n], key: NEAR[n].id };
  const from = FAR_VILLAGE.from + (n - NEAR.length) * FAR_VILLAGE.every;
  return { ...FAR_VILLAGE, key: `${FAR_VILLAGE.id}-${from}`, rows: [from, from + FAR_VILLAGE.span], maxRow: from + FAR_VILLAGE.maxRow };
}

export class AbyssSecrets {
  /** @param reach 가 본 최고 깊이(m). 틈이 그보다 깊을 수 있는 장소는 뽑지 않는다 (첫 장소는 늘 후보) */
  constructor(seed, reach = Infinity) {
    this.seed = seed >>> 0;
    this.list = []; // n → 비밀
    /** 이번 탐사에 실제로 나오는 단 한 곳 (at의 번호). 다시 입장하면 시드가 바뀌어 새로 뽑힌다 */
    let pool = 1;
    while (pool < HIDDEN_PLACE_POOL && defOf(pool).rows[1] <= reach) pool += 1;
    this.chosen = Math.floor(createRng((this.seed ^ 0x7f4a7c15) >>> 0)() * pool);
  }

  /** 이번 탐사의 히든 장소 */
  get current() {
    return this.at(this.chosen);
  }

  /**
   * n번째 장소의 정의. 지도에 나오는 것은 current뿐이다
   * @returns {{ no, events, key, id, name, side, row, crackX, top, x, y, x0, x1, sign, open }}
   * side 1 오른쪽·-1 왼쪽, row 틈 첫 줄, crackX 틈이 난 벽 칸, top 마을 첫 줄, x·y 마을 한가운데, x0~x1 마을의 좌우 끝, sign 단서 이정표 { x, y, clue },
   * hint 단서로 알려 줄 깊이 구간 [부터, 까지]
   */
  at(n) {
    if (this.list[n]) return this.list[n];
    const def = defOf(n);
    const rng = createRng((this.seed ^ Math.imul(n + 41, 0x165667b1)) >>> 0);
    const side = rng() < 0.5 ? -1 : 1;
    const [a, b] = def.rows;
    const row = a + Math.floor(rng() * (b - a + 1));
    const hintFrom = Math.floor(row / CRACK_HINT_SPAN) * CRACK_HINT_SPAN;
    const { left, right } = boundsOfRow(row);
    const crackX = side > 0 ? right + 1 : left - 1;
    const top = Math.min(row - L.above, def.maxRow - L.rows + 1);
    const inner = crackX + side * (L.passage + 1);
    const outer = inner + side * (L.cols - 1);
    const sign = { x: ABYSS_MAP.startX + Math.round((rng() * 2 - 1) * L.signSpread), y: a - L.signRow, clue: Math.floor(rng() * 1000) };
    const events = def.far ? sample(rng, REFUGE.events, REFUGE.perVillage) : []; // 8A 안식처 미니 이벤트
    this.list[n] = {
      no: n, events, key: def.key, id: def.id, name: def.name, far: !!def.far, hint: [hintFrom, hintFrom + CRACK_HINT_SPAN], side, row, crackX, top, sign, open: false,
      x: (inner + outer) / 2, y: top + (L.rows - 1) / 2, x0: Math.min(inner, outer), x1: Math.max(inner, outer),
    };
    return this.list[n];
  }

  /** 이번 탐사의 히든 장소가 줄 y의 앞뒤 margin칸 안에 걸치면 그것 (이정표·틈·마을) */
  near(y, margin = 0) {
    const s = this.current;
    return y >= s.sign.y - margin && y <= s.top + L.rows - 1 + margin ? s : null;
  }

  /** 줄 y0~y1에 이정표나 틈이 걸치는 비밀 목록 (청크를 만들 때) */
  between(y0, y1) {
    const s = this.near(y0, y1 - y0) ?? this.near(y1, y1 - y0);
    return s ? [s] : [];
  }
}

/** (x, y)가 마을 안인지 */
const inTown = (s, x, y, gap) => x >= s.x0 - 0.5 - gap && x <= s.x1 + 0.5 + gap && y >= s.top - 0.5 - gap && y <= s.top + L.rows - 0.5 + gap;
/** (x, y)가 틈이나 통로 안인지 */
const inPassage = (s, x, y, gap) => {
  const far = s.crackX + s.side * L.passage;
  return x >= Math.min(s.crackX, far) - 0.5 - gap && x <= Math.max(s.crackX, far) + 0.5 + gap && y >= s.row - 0.5 - gap && y <= s.row + L.crackRows - 0.5 + gap;
};
export const secretTown = (s, x, y, gap = 0) => !!s?.open && inTown(s, x, y, gap);
export const secretZone = (s, x, y, gap = 0) => !!s?.open && (inTown(s, x, y, gap) || inPassage(s, x, y, gap));

/** 틈을 뚫으면 파낼 칸 [{ x, y }]: 틈, 통로, 마을 */
export function secretCells(s) {
  const out = [];
  for (let y = s.row; y < s.row + L.crackRows; y++) for (let k = 0; k <= L.passage; k++) out.push({ x: s.crackX + s.side * k, y });
  for (let y = s.top; y < s.top + L.rows; y++) for (let x = s.x0; x <= s.x1; x++) out.push({ x, y });
  return out;
}

/** 마을 사람과 물건. 틈이 뚫린 뒤에 놓는다 */
export function secretObjects(s) {
  const spots = Object.entries(L.spots);
  if (s.far) spots.push(...s.events.map((kind, i) => [kind, REFUGE.eventSpots[i]]), ['gate', REFUGE.gateSpot]);
  return spots.map(([kind, [dx, dy]]) => ({
    id: `${kind}-${s.key}`, kind, village: s.id, secret: s.key, secretNo: s.no, x: s.x + dx * s.side, y: s.y + dy, depth: s.y + dy, side: s.side, ...(kind === 'chest' ? { tier: 'secret' } : {}),
  }));
}
