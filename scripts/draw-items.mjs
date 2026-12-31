// 6R 원본 시트가 없는 아이템 그림을 코드로 그린다 (48×48): 재료 5종 · 부적 4종 · 유물 24종 · 영웅 특성 15종 · 소모품 2종 · 화면 아이콘 · 무기 장식 변형 64장
// 사용법: npm run items:build. 결과는 public/assets/에 저장하고 manifest.json에 더한다. 나중에 Gemini 시트가 오면 같은 이름으로 덮으면 된다
// 도형마다 거리 함수로 볼록한 높이를 구해 왼쪽 위 빛으로 명암 5단을 나누고 어두운 외곽선을 두른다 (다른 아이템 그림과 같은 빛 방향)
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { WEAPON_RECIPES } from '../src/data/forge.js';
import { forgeWeaponElement } from '../src/core/elementEffects.js';
import { ITEM_DOTS } from './build-assets.mjs';
import { weaponSpriteKey } from '../src/view/weaponSpriteMapper.js';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/assets');
const N = ITEM_DOTS; // 결과 그림 한 변 (도트)
const UNIT = 64; // 아래 도형 좌표는 모두 64×64 도면 기준이다
const K = UNIT / N;

// ── 거리 함수 (안쪽이 음수) ─────────────────────────────
const circle = (cx, cy, r) => (x, y) => Math.hypot(x - cx, y - cy) - r;
const oval = (cx, cy, a, b) => (x, y) => (Math.hypot((x - cx) / a, (y - cy) / b) - 1) * Math.min(a, b);
const seg = (x0, y0, x1, y1, r, r1 = r) => (x, y) => {
  const dx = x1 - x0; const dy = y1 - y0;
  const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x0 - dx * t, y - y0 - dy * t) - (r + (r1 - r) * t);
};
const poly = (...pts) => (x, y) => {
  let d = Infinity; let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[i]; const [bx, by] = pts[j];
    const ex = bx - ax; const ey = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t));
    if ((ay > y) !== (by > y) && x < (ex * (y - ay)) / ey + ax) inside = !inside;
  }
  return inside ? -d : d;
};
const box = (x, y, w, h) => poly([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
const ring = (cx, cy, r, t) => (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) - t;
const curve = (pts, r, r1 = r) => { // 꺾은선을 따라 굵기가 변하는 띠
  const n = pts.length - 1;
  return or(...pts.slice(1).map((p, i) => seg(...pts[i], ...p, r + ((r1 - r) * i) / n, r + ((r1 - r) * (i + 1)) / n)));
};
const arcPts = (cx, cy, r, a0, a1, n = 12, ry = r) => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry];
});
const or = (...f) => (x, y) => Math.min(...f.map((g) => g(x, y)));
const and = (...f) => (x, y) => Math.max(...f.map((g) => g(x, y)));
const cut = (a, b) => (x, y) => Math.max(a(x, y), -b(x, y));
const turn = (f, deg, cx = 32, cy = 32) => {
  const c = Math.cos((-deg * Math.PI) / 180); const s = Math.sin((-deg * Math.PI) / 180);
  return (x, y) => f(cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c);
};
const flip = (f, cx = 32) => (x, y) => f(2 * cx - x, y);
const star = (cx, cy, r, n = 5, k = 0.45, rot = -90) => poly(...Array.from({ length: n * 2 }, (_, i) => {
  const a = ((rot + (i * 180) / n) * Math.PI) / 180; const q = i % 2 ? r * k : r;
  return [cx + Math.cos(a) * q, cy + Math.sin(a) * q];
}));

// ── 색 (어두움 → 밝음 5단) ───────────────────────────────
const C = {
  steel: ['#3a4150', '#5d6677', '#8792a3', '#b4becb', '#eaf0f6'], iron: ['#23262f', '#3a3f4c', '#575e6f', '#7a8396', '#a9b3c4'],
  gold: ['#6e3d12', '#a9661c', '#dc9a2e', '#f7c84f', '#fff0a6'], wood: ['#3d2112', '#633819', '#8b5327', '#b0743a', '#d39c5c'],
  leather: ['#38170f', '#5f2a1a', '#8a4329', '#ad6040', '#cf8a60'], red: ['#4e0d1c', '#8a1a29', '#c52d38', '#ee5650', '#ffab8f'],
  pink: ['#4c1048', '#8b1f6d', '#c93a90', '#f573b3', '#ffc9e3'], violet: ['#26124f', '#472087', '#7440c4', '#a573ec', '#dcbcff'],
  cyan: ['#0e3a55', '#1a6b8c', '#2fa7c4', '#6fdcea', '#dcfcff'], blue: ['#142250', '#23408a', '#3a68c4', '#6c9cea', '#c3dcff'],
  green: ['#0f3324', '#1c5a35', '#30884a', '#5dbb63', '#b9ec95'], bone: ['#5d4630', '#94754c', '#c9ab78', '#ead7a8', '#fff7dc'],
  rock: ['#2d2a30', '#4a454b', '#6d666a', '#918a88', '#bcb5ab'], ember: ['#7a1b08', '#c93d0d', '#f47a1a', '#ffb937', '#fff3a8'],
  paper: ['#7a5a38', '#ae8a58', '#dcbd84', '#f3e0b0', '#fffbe2'], glass: ['#33526b', '#5a8299', '#90b7c8', '#c5e2ea', '#ffffff'],
  dark: ['#0c0e16', '#151925', '#212738', '#30384e', '#46516c'], crim: ['#3d0614', '#8f0b1e', '#cf1838', '#ff2e4c', '#ffb3a6'], obs: ['#0d0812', '#211829', '#382a40', '#5a4663', '#957d9c'], // 6Z-1 신화: 진홍과 흑요석
  mono: ['#3a465f', '#44516c', '#50607e', '#5f7092', '#7386ab'],
};
const LINE = '#120e18';
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

class Pic {
  constructor() { this.px = new Array(N * N).fill(null); }

  /** 볼록한 도형. bevel: 가장자리에서 솟는 폭, line: 도형마다 두르는 안쪽 외곽선 색 (null이면 없음), flat: 명암 없이 이 단계로 */
  add(f, ramp, { bevel = 7, line = ramp[0], flat = null, lift = 0 } = {}) {
    const h = (x, y) => { const t = Math.max(0, Math.min(1, -f(x, y) / bevel)); return Math.sqrt(1 - (1 - t) ** 2) * bevel; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + 0.5) * K; const y = (j + 0.5) * K; const d = f(x, y);
      if (d >= 0) { if (line && d < K && this.px[j * N + i]) this.px[j * N + i] = rgb(LINE); continue; }
      let k = flat;
      if (k === null) {
        const nx = h(x - 0.7, y) - h(x + 0.7, y); const ny = h(x, y - 0.7) - h(x, y + 0.7);
        const v = (nx * -0.5 + ny * -0.68 + 1.4 * 0.54) / Math.hypot(nx, ny, 1.4) + lift;
        k = v < 0.02 ? 0 : v < 0.36 ? 1 : v < 0.66 ? 2 : v < 0.9 ? 3 : 4;
      }
      this.px[j * N + i] = rgb(ramp[k]);
    }
    return this;
  }

  /** 이미 그린 곳 위에만 칠한다 (무늬·금·빛) */
  on(f, color) {
    for (let i = 0; i < N * N; i++) if (this.px[i] && f(((i % N) + 0.5) * K, (Math.floor(i / N) + 0.5) * K) < 0) this.px[i] = rgb(color);
    return this;
  }

  /** 흰 반짝임 */
  glint(x, y, r = 3, color = '#ffffff') {
    return this.add((a, b) => Math.min(Math.abs(a - x) + Math.abs(b - y) * 5, Math.abs(b - y) + Math.abs(a - x) * 5) - r, [color, color, color, color, color], { line: null, flat: 4 });
  }

  /** 전체를 감싸는 어두운 외곽선 */
  edge(color = LINE) {
    const src = [...this.px];
    for (let i = 0; i < N * N; i++) {
      if (src[i]) continue;
      const x = i % N;
      if ((x && src[i - 1]) || (x < N - 1 && src[i + 1]) || src[i - N] || src[i + N]) this.px[i] = rgb(color);
    }
    return this;
  }

  raw() {
    const b = Buffer.alloc(N * N * 4);
    this.px.forEach((p, i) => { if (p) { b[i * 4] = p[0]; b[i * 4 + 1] = p[1]; b[i * 4 + 2] = p[2]; b[i * 4 + 3] = 255; } });
    return b;
  }
}
const pic = () => new Pic();
const cord = (p, ramp) => p.add(curve(arcPts(32, 8, 15, 170, 10, 12, 12), 1.6), ramp, { bevel: 2 }).add(ring(32, 21, 3, 1.3), ramp, { bevel: 2 });
const bolt = (x, y, s) => poly(...[[2, -9], [-6, 2], [-1, 2], [-3, 9], [6, -2], [1, -2]].map(([a, b]) => [x + a * s, y + b * s]));
const heart = (cx, cy, s) => or(circle(cx - 6.5 * s, cy - 4 * s, 7.6 * s), circle(cx + 6.5 * s, cy - 4 * s, 7.6 * s), poly([cx - 13 * s, cy], [cx - 6 * s, cy - 4 * s], [cx + 6 * s, cy - 4 * s], [cx + 13 * s, cy], [cx, cy + 15 * s]));

/** 6Z-1 신화 무기 공통: 흑요석 자루에 진홍 띠와 금 고리 (그림 왼쪽 아래 → 오른쪽 위) */
const haft = (p, x1, y1, r = 3.4) => p.add(seg(9, 55, x1, y1, r), C.obs, { bevel: 4 })
  .on(or(...[0.2, 0.36, 0.52].map((t) => { const x = 9 + (x1 - 9) * t; const y = 55 + (y1 - 55) * t; return seg(x - 4, y - 1, x + 4, y + 2, 1.1); })), C.crim[3])
  .add(circle(8, 56, 4.6), C.gold, { bevel: 4 }).on(circle(8, 56, 1.6), C.crim[3]);
const ruby = (p, x, y, r) => p.add(poly([x, y - r], [x + r, y], [x, y + r], [x - r, y]), C.gold, { bevel: 3 }).add(poly([x, y - r + 2.6], [x + r - 2.6, y], [x, y + r - 2.6], [x - r + 2.6, y]), C.crim, { bevel: 4, line: null, lift: 0.15 });

/** 6Z-2 교환소 상자: 몸통, 금 테, 가운데 보석 */
const trialBox = (body, trim, gem) => {
  const p = pic().add(poly([9, 24], [14, 10], [50, 10], [55, 24], [55, 56], [9, 56]), body, { bevel: 8 });
  p.add(box(6, 23, 52, 6), trim, { bevel: 3 }).add(box(11, 10, 5, 47), trim, { bevel: 2 }).add(box(48, 10, 5, 47), trim, { bevel: 2 }).add(box(8, 52, 48, 5), trim, { bevel: 2 });
  return p.add(poly([32, 18], [43, 31], [32, 45], [21, 31]), trim, { bevel: 4 }).add(poly([32, 23], [39, 31], [32, 40], [25, 31]), gem, { bevel: 5, lift: 0.1 }).glint(30, 28, 3);
};
const ITEMS = {
  weapons: { // 6Z-1 신화 무기 5종 (손에 드는 그림 겸 아이콘). 쥐는 자리는 아래 MYTHIC_GRIP
    myth_pickaxe: () => {
      const p = haft(pic(), 43, 21);
      p.add(curve([[40, 24], [30, 13], [18, 8], [6, 9]], 6.4, 0.8), C.obs, { bevel: 6 }).add(curve([[40, 24], [51, 34], [56, 46], [55, 58]], 6.4, 0.8), C.obs, { bevel: 6 });
      p.add(curve([[34, 12.5], [22, 6.5], [7, 8]], 2.6, 0.7), C.crim, { bevel: 3, line: null }).add(curve([[51.5, 30], [57.5, 42], [56, 57]], 2.6, 0.7), C.crim, { bevel: 3, line: null });
      p.add(turn(box(34, 14, 16, 16), 45, 42, 22), C.gold, { bevel: 4 });
      return ruby(p.add(poly([50, 14], [59, 5], [56, 18]), C.crim, { bevel: 3 }), 42, 22, 8).glint(27, 9, 2.4);
    },
    myth_sword: () => {
      const p = haft(pic(), 24, 40, 3.2);
      p.add(poly([20, 36], [46, 8], [60, 4], [56, 18], [28, 44]), C.obs, { bevel: 7 });
      p.add(poly([24, 37], [48, 11.5], [57, 7], [52.5, 16], [27, 40]), C.crim, { bevel: 4, line: null }).on(seg(26, 38, 54, 10, 0.9), C.crim[4]);
      p.add(poly([10, 26], [16, 25], [39, 48], [38, 54], [32, 53], [11, 32]), C.gold, { bevel: 5 });
      for (const [x, y] of [[12, 27], [37, 52]]) p.add(circle(x, y, 4), C.gold, { bevel: 4 });
      return ruby(p, 24.5, 39.5, 6.6).glint(50, 13, 2.6);
    },
    myth_hammer: () => {
      const p = haft(pic(), 36, 28, 3.8);
      const head = (f) => turn(f, 45, 39, 26);
      p.add(head(box(21, 16, 36, 20)), C.obs, { bevel: 8 }).add(head(box(17, 13, 7, 26)), C.gold, { bevel: 4 }).add(head(box(54, 13, 7, 26)), C.gold, { bevel: 4 });
      p.on(head(or(curve([[27, 18], [31, 23], [28, 29], [32, 35]], 0.9), curve([[51, 18], [47, 23], [50, 29], [46, 35]], 0.9))), C.crim[3]);
      p.on(head(or(box(18.5, 24, 4, 4), box(55.5, 24, 4, 4))), C.crim[2]);
      return ruby(p, 39, 26, 7).glint(33, 14, 2.4);
    },
    myth_staff: () => { // 별부수기: 갈라진 별을 문 지팡이
      const p = haft(pic(), 40, 24);
      p.add(curve([[37, 27], [31, 18], [34, 8]], 3.2, 1), C.gold, { bevel: 3 }).add(curve([[37, 27], [47, 33], [57, 29]], 3.2, 1), C.gold, { bevel: 3 });
      p.add(star(46, 18, 15, 5, 0.46, -60), C.crim, { bevel: 8, lift: 0.1 }).add(circle(46, 18, 5), C.ember, { bevel: 5, line: null, lift: 0.3 });
      return p.on(curve([[46, 18], [50, 12], [52, 5]], 0.8), C.crim[4]).glint(42, 13, 2.6);
    },
    myth_moonstaff: () => { // 적월: 초승달을 얹은 대지팡이
      const p = haft(pic(), 40, 24);
      p.add(poly([33, 25], [39, 31], [44, 26], [38, 20]), C.gold, { bevel: 3 });
      p.add(cut(circle(45, 19, 16), circle(50, 13, 11.5)), C.crim, { bevel: 6, lift: 0.1 });
      p.add(circle(50.5, 13, 5.4), C.obs, { bevel: 5 }).on(circle(49.5, 12, 1.8), C.crim[4]);
      for (const [x, y] of [[33, 9], [55, 31]]) p.add(circle(x, y, 2), C.gold, { bevel: 2 });
      return p.glint(35, 22, 2.4);
    },
  },
  drops: {
    mat_mythic_core: () => { // 심연의 적핵: 흑요석 껍질이 갈라진 붉은 핵
      const p = pic().add(poly([32, 4], [52, 14], [59, 34], [49, 54], [32, 60], [15, 54], [5, 34], [12, 14]), C.obs, { bevel: 9 });
      p.add(circle(32, 32, 16), C.crim, { bevel: 14, lift: 0.1 }).add(circle(30, 30, 6), C.ember, { bevel: 6, line: null, lift: 0.4 });
      p.on(or(curve([[32, 16], [35, 10], [32, 5]], 1), curve([[47, 36], [53, 35], [58, 38]], 1), curve([[21, 44], [16, 49], [16, 54]], 1), curve([[19, 25], [12, 23], [9, 18]], 1)), C.crim[3]);
      for (const [x, y] of [[32, 58], [8, 34], [56, 24]]) p.add(circle(x, y, 2.6), C.gold, { bevel: 3 });
      return p.glint(26, 25, 3);
    },
    mat_trial_shard: () => { // 6Z-2 시련의 조각: 보랏빛 거암 조각에 박힌 금 눈금
      const p = pic().add(poly([20, 8], [40, 4], [54, 20], [50, 44], [32, 60], [13, 48], [9, 24]), C.violet, { bevel: 10 });
      p.on(or(seg(20, 8, 31, 27, 0.7), seg(31, 27, 54, 20, 0.7), seg(31, 27, 32, 60, 0.7), seg(31, 27, 9, 24, 0.7)), C.violet[4]);
      p.add(ring(31, 30, 10, 1.9), C.gold, { bevel: 2 }).add(seg(31, 30, 37, 22, 1.7, 0.7), C.gold, { bevel: 2 });
      return p.glint(41, 14, 3);
    },
    // 6Z-2 시련 교환소: 거암 문양 상자 3종, 강화 촉매, 칭호 배지 2종
    trial_box_rune: () => trialBox(C.wood, C.gold, C.cyan),
    trial_box_gem: () => trialBox(C.violet, C.gold, C.pink),
    trial_box_mythic: () => trialBox(C.obs, C.gold, C.crim),
    trial_catalyst: () => {
      const p = pic().add(or(poly([26, 14], [38, 14], [38, 28], [54, 54], [48, 60], [16, 60], [10, 54], [26, 28])), C.glass, { bevel: 5 });
      p.add(poly([20, 42], [44, 42], [51, 54], [47, 57], [17, 57], [13, 54]), C.ember, { bevel: 7, line: null, lift: 0.1 });
      for (const [x, y, r] of [[24, 50, 2.4], [36, 46, 1.8], [41, 53, 2], [31, 36, 1.6]]) p.on(circle(x, y, r), C.ember[4]);
      return p.add(box(23, 10, 18, 6), C.gold, { bevel: 3 }).add(box(27, 2, 10, 9), C.wood, { bevel: 4 }).glint(22, 40, 3);
    },
    title_boulder_crusher: () => {
      const p = pic().add(poly([32, 4], [56, 13], [54, 40], [32, 60], [10, 40], [8, 13]), C.gold, { bevel: 5 }).add(poly([32, 11], [50, 18], [48, 38], [32, 52], [16, 38], [14, 18]), C.violet, { bevel: 6 });
      p.add(poly([24, 22], [39, 19], [46, 30], [40, 42], [25, 42], [18, 31]), C.rock, { bevel: 7 });
      return p.on(or(seg(33, 20, 29, 29, 1), seg(29, 29, 35, 34, 1), seg(35, 34, 31, 42, 1)), C.dark[0]).glint(23, 27, 3);
    },
    title_abyss_overlord: () => {
      const p = pic().add(poly([32, 4], [56, 13], [54, 40], [32, 60], [10, 40], [8, 13]), C.gold, { bevel: 5 }).add(poly([32, 11], [50, 18], [48, 38], [32, 52], [16, 38], [14, 18]), C.obs, { bevel: 6 });
      p.add(poly([17, 39], [15, 21], [24, 30], [32, 17], [40, 30], [49, 21], [47, 39]), C.gold, { bevel: 5 });
      for (const [x, y] of [[32, 34], [22, 36], [42, 36]]) p.add(circle(x, y, 2.8), C.crim, { bevel: 3 });
      return p.glint(28, 26, 3);
    },
    mat_mite_jaw: () => {
      const L = curve([[26, 55], [15, 48], [9, 36], [11, 22], [21, 10]], 7, 1);
      const p = pic();
      for (const f of [L, flip(L)]) p.add(f, C.bone, { bevel: 6 });
      for (const [x, y, a, b] of [[17, 38, 24, 35], [17, 27, 24, 26]]) for (const f of [seg(x, y, a, b, 3, 0.6), flip(seg(x, y, a, b, 3, 0.6))]) p.add(f, C.bone, { bevel: 3, line: null });
      return p.add(oval(32, 53, 12, 7), C.leather).add(oval(32, 53, 5, 3), C.red, { bevel: 3 });
    },
    mat_beetle_shell: () => {
      const p = pic().add(oval(32, 16, 13, 9), C.dark, { lift: 0.1 }).add(oval(32, 36, 23, 24), C.green, { bevel: 17 });
      p.on(box(31, 16, 2, 46), C.green[0]);
      for (const [x, y, r] of [[21, 30, 3.4], [43, 30, 3.4], [18, 42, 2.6], [46, 42, 2.6], [25, 50, 2.4], [39, 50, 2.4]]) p.add(oval(x, y, r, r * 0.8), C.gold, { bevel: 3 });
      return p.on(curve(arcPts(32, 38, 22, 188, 352, 14, 18), 1), C.green[0]).glint(20, 22, 3);
    },
    mat_golem_core: () => {
      const p = pic().add(poly([32, 4], [50, 9], [60, 25], [57, 45], [43, 59], [22, 60], [7, 47], [4, 27], [14, 10]), C.rock, { bevel: 14 });
      for (const a of [20, 95, 150, 215, 285]) { const r = (a * Math.PI) / 180; p.on(curve([[32, 32], [32 + Math.cos(r) * 17, 32 + Math.sin(r) * 17 + 2], [32 + Math.cos(r + 0.12) * 27, 32 + Math.sin(r + 0.12) * 27]], 2.2, 0.8), C.ember[2]); }
      return p.add(circle(32, 32, 13), C.ember, { bevel: 11, line: LINE }).on(circle(30, 29, 5), C.ember[4]).glint(27, 26, 4);
    },
    mat_guardian_heart: () => {
      const p = pic().add(heart(32, 28, 1.75), C.pink, { bevel: 13 });
      p.on(or(seg(32, 18, 24, 30, 0.8), seg(24, 30, 32, 52, 0.8), seg(32, 18, 41, 30, 0.8), seg(41, 30, 32, 52, 0.8), seg(24, 30, 41, 30, 0.8)), C.pink[4]);
      p.add(poly([4, 14], [13, 22], [10, 40], [3, 30]), C.gold, { bevel: 4 }).add(flip(poly([4, 14], [13, 22], [10, 40], [3, 30])), C.gold, { bevel: 4 });
      return p.add(poly([26, 6], [32, 1], [38, 6], [32, 14]), C.gold, { bevel: 4 }).glint(20, 19, 4);
    },
    mat_rune_extractor: () => {
      const p = pic().add(poly([32, 3], [43, 14], [40, 38], [32, 47], [24, 38], [21, 14]), C.cyan, { bevel: 8 }).on(or(box(31, 6, 1.4, 38), seg(22, 15, 32, 18, 0.7), seg(42, 15, 32, 18, 0.7)), C.cyan[4]);
      const claw = curve([[27, 55], [14, 47], [13, 34], [22, 27]], 4, 1.6);
      p.add(claw, C.gold, { bevel: 4 }).add(flip(claw), C.gold, { bevel: 4 }).add(box(24, 49, 16, 12), C.steel, { bevel: 5 });
      return p.add(box(21, 50, 22, 4), C.gold, { bevel: 2 }).glint(28, 14, 3);
    },
    mat_rebirth_essence: () => pic().add(cut(circle(32, 32, 28), circle(32, 32, 21)), C.gold, { bevel: 5 }).add(poly([32, 9], [47, 32], [32, 55], [17, 32]), C.violet, { bevel: 9 }).on(or(seg(32, 9, 32, 55, 0.7), seg(17, 32, 47, 32, 0.7)), C.violet[4]).glint(26, 24, 4),
    item_heal_potion: () => {
      const p = pic().add(or(circle(32, 41, 20), box(25, 14, 14, 16)), C.glass, { bevel: 5 });
      p.add(and(circle(32, 41, 16.5), box(10, 34, 44, 30)), C.red, { bevel: 12, line: null }).on(and(circle(32, 41, 16.5), box(10, 33, 44, 2)), C.red[4]);
      for (const [x, y, r] of [[26, 46, 2], [38, 42, 1.6], [34, 51, 1.4]]) p.on(circle(x, y, r), C.red[4]);
      p.add(box(22, 12, 20, 5), C.gold, { bevel: 3 }).add(box(26, 2, 12, 11), C.wood, { bevel: 4 });
      return p.on(curve(arcPts(32, 41, 15, 190, 235, 6), 1.4), '#ffffff').on(or(box(38, 44, 9, 3), box(41, 41, 3, 9)), '#fff4ea');
    },
    item_miner_lantern: () => {
      const p = pic().add(curve(arcPts(32, 17, 13, 180, 360, 12), 1.8), C.iron, { bevel: 3 });
      p.add(poly([22, 12], [42, 12], [47, 21], [17, 21]), C.gold, { bevel: 5 }).add(box(18, 21, 28, 29), C.ember, { bevel: 18, lift: 0.1 });
      p.add(poly([32, 25], [39, 37], [36, 46], [28, 46], [25, 37]), C.ember, { bevel: 8, line: null }).on(poly([32, 32], [35, 40], [32, 46], [29, 40]), '#fffbe0');
      for (const x of [18, 43]) p.add(box(x, 21, 3, 29), C.iron, { bevel: 2 });
      return p.add(box(15, 49, 34, 10), C.gold, { bevel: 5 }).on(box(17, 54, 30, 1.2), C.gold[1]);
    },
  },
  trinkets: {
    myth_titan_heart: () => {
      const p = cord(pic(), C.gold).add(heart(32, 40, 1.55), C.obs, { bevel: 9 });
      p.add(heart(32, 39, 1.02), C.crim, { bevel: 9, lift: 0.1 });
      for (const f of [curve([[14, 34], [21, 38], [19, 44]], 1.1), curve([[50, 34], [43, 38], [45, 45]], 1.1), curve([[32, 60], [31, 54], [33, 50]], 1.1)]) p.on(f, C.crim[3]);
      for (const [x, y] of [[13, 30], [51, 30], [32, 27]]) p.add(circle(x, y, 2.6), C.gold, { bevel: 3 });
      return p.glint(25, 34, 3);
    },
    charm_gale_feather: () => {
      const p = cord(pic(), C.leather);
      const vane = turn(oval(32, 42, 9, 20), 18, 32, 42);
      p.add(vane, C.green, { bevel: 7 }).on(turn(box(31, 22, 1.8, 40), 18, 32, 42), C.green[4]);
      for (const y of [32, 38, 44, 50]) p.on(turn(or(seg(32, y + 5, 40, y - 1, 0.6), seg(32, y + 5, 24, y - 1, 0.6)), 18, 32, 42), C.green[1]);
      return p.add(circle(34, 25, 4), C.gold, { bevel: 4 }).add(curve([[8, 36], [16, 32], [19, 37], [15, 40]], 1.5), C.glass, { bevel: 2 }).add(curve([[6, 47], [15, 44], [18, 49]], 1.5), C.glass, { bevel: 2 });
    },
    charm_blood_fang: () => {
      const p = cord(pic(), C.iron).add(box(19, 23, 26, 9), C.gold, { bevel: 4 });
      for (const f of [curve([[25, 31], [23, 44], [28, 57]], 6, 0.6)]) p.add(f, C.bone, { bevel: 5 }).add(flip(f), C.bone, { bevel: 5 });
      return p.on(and(or(circle(27, 56, 7), circle(37, 56, 7)), (x, y) => 49 - y), C.red[3]).add(or(circle(32, 45, 4), poly([28.5, 43.5], [32, 35], [35.5, 43.5])), C.red, { bevel: 4 }).add(circle(32, 27, 3.4), C.red, { bevel: 3 });
    },
    charm_golem_heart: () => {
      const p = cord(pic(), C.gold).add(poly([32, 23], [47, 27], [54, 41], [44, 57], [32, 62], [20, 57], [10, 41], [17, 27]), C.rock, { bevel: 9 });
      p.on(or(seg(17, 35, 25, 40, 1), seg(47, 34, 40, 39, 1), seg(26, 58, 29, 50, 1)), C.ember[2]);
      return p.add(heart(32, 41, 0.72), C.ember, { bevel: 7 }).glint(27, 37, 2.5);
    },
    charm_warden_seal: () => {
      const p = cord(pic(), C.violet).add(star(32, 42, 21, 8, 0.8, -90), C.gold, { bevel: 5 }).add(circle(32, 42, 14), C.dark, { bevel: 5, lift: 0.1 });
      p.add(and(circle(32, 50, 13.5), circle(32, 34, 13.5)), C.pink, { bevel: 6 });
      return p.add(oval(32, 42, 2.2, 5), C.dark, { flat: 0, line: null }).glint(27, 40, 2);
    },
  },
  icons: {
    relic_diamond_edge: () => pic().add(seg(14, 57, 36, 30, 4), C.wood, { bevel: 4 }).add(cut(circle(26, 40, 34), circle(20, 47, 31)), C.cyan, { bevel: 5 })
      .on(curve(arcPts(26, 40, 32.6, 250, 385, 14), 0.8), C.cyan[4]).add(poly([40, 13], [51, 21], [43, 32], [32, 23]), C.gold, { bevel: 4 }).add(poly([41, 17], [47, 22], [42, 28], [36, 23]), C.blue, { bevel: 4 }).glint(22, 11, 4).glint(56, 42, 4),
    relic_quick_grip: () => {
      const p = pic().add(seg(16, 50, 46, 18, 7.5), C.leather, { bevel: 7 });
      for (let i = 0; i < 5; i++) p.on(seg(15 + i * 6.6, 40 - i * 7, 25 + i * 6.6, 50 - i * 7, 1.1), C.leather[4]);
      p.add(circle(13, 53, 7), C.gold, { bevel: 6 }).add(turn(box(39, 11, 16, 6), 45, 47, 14), C.gold, { bevel: 3 });
      for (const [x, y, l] of [[4, 22, 16], [8, 12, 18], [3, 33, 9]]) p.add(seg(x, y, x + l, y, 1.6, 0.5), C.glass, { bevel: 2 });
      return p;
    },
    relic_chain_crush: () => {
      const link = (cx, cy) => turn(cut(oval(cx, cy, 13, 8.5), oval(cx, cy, 7, 3.2)), -45, cx, cy);
      return pic().add(star(32, 32, 30, 9, 0.62, -70), C.ember, { bevel: 8 }).add(link(20, 44), C.steel, { bevel: 4 }).add(link(44, 20), C.steel, { bevel: 4 }).add(turn(oval(32, 32, 10, 3.6), -45), C.iron, { bevel: 4 }).glint(42, 14, 3);
    },
    relic_steel_shield: () => {
      const s = (k) => poly(...[[-24, -24], [0, -29], [24, -24], [23, 4], [13, 20], [0, 30], [-13, 20], [-23, 4]].map(([x, y]) => [32 + x * k, 32 + y * k]));
      return pic().add(s(1), C.steel, { bevel: 6 }).add(s(0.76), C.blue, { bevel: 7 }).add(or(box(28.5, 12, 7, 40), box(14, 23, 36, 7)), C.gold, { bevel: 3 }).add(circle(32, 26.5, 6), C.steel, { bevel: 6 }).glint(16, 14, 3);
    },
    relic_whetstone: () => pic().add(poly([5, 40], [38, 27], [59, 38], [27, 54]), C.steel, { bevel: 4, lift: 0.1 }).add(poly([5, 40], [27, 54], [27, 63], [5, 49]), C.iron, { bevel: 3 }).add(poly([27, 54], [59, 38], [59, 47], [27, 63]), C.rock, { bevel: 3 })
      .add(poly([16, 38], [48, 4], [56, 3], [55, 11], [24, 43]), C.steel, { bevel: 4 }).on(seg(20, 40, 54, 5, 0.7), C.steel[1]).add(star(17, 32, 9, 4, 0.3), C.ember, { bevel: 4 }).glint(8, 20, 3, C.gold[3]).glint(27, 22, 3, C.gold[4]),
    relic_battle_oath: () => {
      const p = pic().add(box(14, 9, 36, 44), C.paper, { bevel: 4, lift: 0.1 });
      for (const [y, w] of [[19, 24], [25, 20], [31, 24], [37, 14]]) p.on(box(20, y, w, 2), C.paper[0]);
      p.add(seg(11, 9, 53, 9, 5), C.paper, { bevel: 5 }).add(seg(11, 53, 53, 53, 5), C.paper, { bevel: 5 });
      return p.add(poly([38, 46], [43, 46], [42, 62], [38, 58], [34, 61]), C.red, { bevel: 3 }).add(star(41, 42, 10, 10, 0.86), C.red, { bevel: 5 }).add(or(seg(37, 38, 45, 46, 1.2), seg(45, 38, 37, 46, 1.2)), C.gold, { bevel: 2 });
    },
    relic_arcane_amplifier: () => pic().add(circle(32, 29, 17), C.violet, { bevel: 15 }).on(curve(arcPts(32, 29, 10, 20, 290, 14), 1), C.violet[4]).add(turn(cut(oval(32, 29, 29, 10), oval(32, 29, 25, 6.4)), -22, 32, 29), C.gold, { bevel: 3 })
      .add(and(circle(32, 29, 17), turn(box(4, 4, 56, 24.5), -22, 32, 29)), C.violet, { bevel: 15, line: null }).add(poly([20, 52], [44, 52], [49, 61], [15, 61]), C.gold, { bevel: 4 }).add(box(27, 45, 10, 8), C.gold, { bevel: 3 }).glint(25, 21, 4),
    relic_far_sight: () => {
      const t = (f) => turn(f, -35, 32, 34);
      return pic().add(t(box(3, 29, 18, 11)), C.gold, { bevel: 5 }).add(t(box(19, 26, 18, 17)), C.leather, { bevel: 7 }).add(t(box(35, 23, 22, 23)), C.gold, { bevel: 9 }).on(t(or(box(39, 23, 2, 23), box(50, 23, 2, 23))), C.gold[1])
        .add(t(oval(57, 34.5, 5, 12)), C.cyan, { bevel: 5 }).glint(51, 14, 4);
    },
    relic_blast_orb: () => pic().add(circle(29, 38, 22), C.dark, { bevel: 17, lift: 0.12 }).add(turn(box(37, 13, 12, 8), 40, 43, 17), C.iron, { bevel: 3 }).add(curve([[45, 15], [51, 10], [54, 15]], 1.8), C.bone, { bevel: 2 })
      .on(or(curve([[14, 42], [22, 36], [27, 43], [35, 38], [44, 44]], 1.6), seg(27, 43, 25, 54, 1.4), seg(35, 38, 38, 28, 1.4)), C.ember[2]).on(circle(27, 42, 2.4), C.ember[4]).add(star(55, 16, 8, 6, 0.4), C.ember, { bevel: 4 }).glint(20, 28, 4),
    relic_quake_core: () => {
      const p = pic();
      for (const [w, y] of [[29, 52], [20, 49]]) p.add(cut(oval(32, y, w, w * 0.34), oval(32, y - 1, w - 3.5, w * 0.34 - 3)), C.wood, { bevel: 3 });
      return p.add(poly([32, 3], [50, 14], [50, 36], [32, 48], [14, 36], [14, 14]), C.rock, { bevel: 3 }).add(poly([32, 3], [50, 14], [32, 25], [14, 14]), C.rock, { bevel: 4, lift: 0.3 }).add(poly([32, 25], [50, 14], [50, 36], [32, 48]), C.iron, { bevel: 4, lift: -0.2 })
        .add(circle(32, 26, 9), C.gold, { bevel: 8 }).on(circle(31, 25, 4), C.ember[4]).on(or(seg(17, 32, 24, 29, 0.9), seg(46, 34, 40, 30, 0.9)), C.gold[3]);
    },
    relic_overload_hammer: () => pic().add(seg(12, 58, 36, 32, 4), C.wood, { bevel: 4 }).add(turn(box(20, 12, 34, 23), 45, 37, 24), C.iron, { bevel: 6 }).add(turn(box(17, 10, 8, 27), 45, 37, 24), C.gold, { bevel: 4 }).add(turn(box(49, 10, 8, 27), 45, 37, 24), C.gold, { bevel: 4 })
      .add(bolt(37, 24, 1.25), C.ember, { bevel: 3 }).add(curve([[4, 22], [10, 18], [9, 26], [15, 22]], 1.2), C.cyan, { bevel: 1, lift: 0.3 }).add(curve([[45, 56], [50, 50], [51, 58], [58, 53]], 1.2), C.cyan, { bevel: 1, lift: 0.3 }),
    relic_lead_weight: () => pic().add(ring(32, 14, 8, 3), C.iron, { bevel: 3 }).add(poly([19, 21], [45, 21], [57, 59], [7, 59]), C.iron, { bevel: 9 }).on(box(8, 53, 48, 1.6), C.iron[1])
      .add(poly([28, 30], [36, 30], [36, 39], [43, 39], [32, 50], [21, 39], [28, 39]), C.steel, { bevel: 3 }).glint(23, 26, 3),
    relic_shard_hunter: () => {
      const m = cut(or(circle(32, 37, 23), box(9, 12, 46, 25)), or(circle(32, 37, 10), box(22, 6, 20, 31)));
      return pic().add(m, C.red, { bevel: 7 }).add(and(m, box(0, 0, 64, 22)), C.steel, { bevel: 5 }).add(poly([32, 3], [37, 11], [32, 24], [27, 11]), C.violet, { bevel: 4 }).add(poly([32, 27], [35, 31], [32, 37], [29, 31]), C.violet, { bevel: 3 }).glint(14, 32, 3);
    },
    relic_golden_blood: () => {
      const p = pic().add(poly([7, 47], [3, 16], [18, 29], [32, 6], [46, 29], [61, 16], [57, 47]), C.gold, { bevel: 7 }).add(box(7, 45, 50, 12), C.gold, { bevel: 5 });
      for (const [x, y] of [[4, 15], [32, 6], [60, 15]]) p.add(circle(x, y, 3.8), C.red, { bevel: 3 });
      return p.add(or(circle(32, 36, 6), poly([26.8, 33], [32, 22], [37.2, 33])), C.red, { bevel: 6 }).add(circle(19, 51, 3), C.cyan, { bevel: 3 }).add(circle(45, 51, 3), C.cyan, { bevel: 3 }).add(circle(32, 51, 3), C.violet, { bevel: 3 }).glint(14, 34, 3);
    },
    relic_wind_boots: () => {
      const p = pic();
      for (const [x, y, a, b] of [[23, 23, 2, 8], [22, 29, 1, 19], [23, 35, 5, 29]]) p.add(seg(x, y, a, b, 5.2, 1), C.glass, { bevel: 4 });
      return p.add(or(box(22, 12, 20, 36), seg(32, 48, 51, 49, 8.5, 7)), C.leather, { bevel: 8 }).add(or(box(20, 54, 40, 5)), C.wood, { bevel: 3 }).add(box(19, 6, 26, 10), C.paper, { bevel: 5 }).add(box(21, 33, 22, 5), C.gold, { bevel: 2 }).add(circle(32, 35.5, 4), C.green, { bevel: 4 });
    },
    relic_loot_call: () => {
      const pts = [[8, 18], [14, 33], [26, 42], [40, 38], [50, 22]];
      return pic().add(curve(pts, 3, 12), C.bone, { bevel: 9 }).add(turn(oval(51, 19, 14, 6.5), 28, 51, 19), C.gold, { bevel: 4 }).add(turn(oval(51, 18.5, 10, 3.8), 28, 51, 19), C.dark, { bevel: 4 })
        .add(turn(box(21, 32, 5, 18), 25, 24, 41), C.gold, { bevel: 3 }).add(seg(6, 13, 9, 20, 3.6), C.gold, { bevel: 3 }).add(curve(arcPts(29, 40, 15, 175, 5, 12, 19), 1.5), C.red, { bevel: 2 });
    },
    relic_core_drill: () => {
      const t = (f) => turn(f, 45, 32, 32); const cone = t(poly([20, 34], [44, 34], [32, -6]));
      const p = pic().add(cone, C.steel, { bevel: 11 });
      for (const y of [28, 19, 10, 2]) p.on(and(cone, t(seg(16, y + 5, 48, y - 3, 1.4))), C.steel[0]);
      return p.add(t(box(17, 33, 30, 9)), C.gold, { bevel: 4 }).add(t(box(21, 42, 22, 17)), C.red, { bevel: 7 }).add(t(box(25, 58, 14, 8)), C.iron, { bevel: 4 }).glint(41, 18, 3);
    },
    relic_supply_line: () => {
      const p = pic().add(box(7, 20, 50, 40), C.wood, { bevel: 4, lift: 0.05 });
      for (const y of [30, 40, 50]) p.on(box(8, y, 48, 1.4), C.wood[0]);
      for (const f of [box(5, 18, 8, 44), box(51, 18, 8, 44), box(5, 18, 54, 6), box(5, 56, 54, 6)]) p.add(f, C.iron, { bevel: 3 });
      return p.add(poly([32, 24], [45, 38], [37, 38], [37, 52], [27, 52], [27, 38], [19, 38]), C.green, { bevel: 4 }).add(poly([20, 18], [23, 8], [29, 13], [32, 3], [37, 12], [43, 7], [45, 18]), C.violet, { bevel: 4 });
    },
    relic_recruit_banner: () => pic().add(seg(12, 6, 12, 61, 2.6), C.wood, { bevel: 3 }).add(poly([14, 9], [58, 9], [50, 25], [58, 42], [14, 42]), C.blue, { bevel: 5, lift: 0.05 }).on(or(box(14, 12, 40, 1.8), box(14, 37.5, 40, 1.8)), C.gold[3])
      .add(circle(12, 5, 4.4), C.gold, { bevel: 4 }).add(circle(32, 21, 5), C.paper, { bevel: 5 }).add(and(oval(32, 36, 9, 9), box(20, 25, 24, 11)), C.paper, { bevel: 5 }),
    relic_giant_slayer: () => {
      const horn = curve([[17, 24], [6, 20], [4, 6]], 5.5, 0.8);
      const p = pic().add(horn, C.leather, { bevel: 5 }).add(flip(horn), C.leather, { bevel: 5 }).add(or(oval(32, 27, 20, 19), box(21, 38, 22, 17)), C.bone, { bevel: 10 });
      for (const x of [24, 40]) p.add(circle(x, 30, 5.6), C.dark, { flat: 0 }).on(circle(x, 31, 2.4), C.red[3]);
      p.add(poly([32, 36], [35, 43], [29, 43]), C.dark, { flat: 0 });
      for (const x of [26, 31.4, 37]) p.on(box(x, 47, 1.4, 8), C.bone[0]);
      return p.on(or(seg(32, 9, 35, 16, 0.9), seg(35, 16, 31, 21, 0.9)), C.bone[0]);
    },
    ui_sound_on: () => pic().add(or(box(6, 23, 14, 19), poly([18, 23], [34, 8], [34, 57], [18, 42])), C.steel, { bevel: 5 }).add(curve(arcPts(32, 32, 11, -48, 48), 2.4), C.gold, { bevel: 2 }).add(curve(arcPts(32, 32, 21, -48, 48), 2.6), C.gold, { bevel: 2 }),
    ui_sound_off: () => pic().add(or(box(6, 23, 14, 19), poly([18, 23], [34, 8], [34, 57], [18, 42])), C.iron, { bevel: 5 }).add(or(seg(42, 24, 57, 40, 2.8), seg(57, 24, 42, 40, 2.8)), C.red, { bevel: 3 }),
    ui_lock: () => pic().add(curve([[20, 32], ...arcPts(32, 20, 12, 180, 360), [44, 32]], 3.6), C.steel, { bevel: 4 }).add(box(12, 29, 40, 30), C.gold, { bevel: 6 }).add(or(circle(32, 41, 4.4), box(30, 42, 4, 10)), C.dark, { flat: 0 }),
    slot_weapon: () => pic().add(poly([22, 38], [48, 6], [58, 6], [58, 16], [26, 42]), C.mono, { bevel: 5 }).add(seg(13, 32, 32, 51, 3.4), C.mono, { bevel: 3 }).add(seg(20, 44, 9, 55, 3.6), C.mono, { bevel: 3 }),
    slot_charm: () => pic().add(curve(arcPts(32, 10, 18, 175, 5, 12, 15), 2), C.mono, { bevel: 2 }).add(poly([32, 24], [46, 38], [32, 61], [18, 38]), C.mono, { bevel: 6 }),
    slot_armor: () => pic().add(poly([20, 8], [26, 14], [38, 14], [44, 8], [59, 17], [54, 32], [47, 30], [47, 58], [17, 58], [17, 30], [10, 32], [5, 17]), C.mono, { bevel: 6 }).on(or(box(31, 16, 2, 40), box(18, 42, 28, 2)), C.mono[0]),
    slot_enchant: () => pic().add(star(32, 32, 29, 8, 0.72), C.mono, { bevel: 5 }).add(star(32, 32, 14, 4, 0.36), C.mono, { bevel: 5, lift: 0.2 }),
  },
};

/** 7D 소집 유물 4종: 가로대에 걸린 병종 색 깃발 위의 무기 문양 */
const muster = (ramp) => {
  const cloth = poly([10, 11], [54, 11], [54, 50], [43, 61], [32, 51], [21, 61], [10, 50]);
  const p = pic().add(cloth, ramp, { bevel: 5, lift: -0.05 }).on(cut(cloth, poly([13.5, 11], [50.5, 11], [50.5, 48.6], [43, 56], [32, 46], [21, 56], [13.5, 48.6])), C.gold[3]);
  p.add(seg(5, 9, 59, 9, 3.2), C.wood, { bevel: 3 });
  for (const x of [5, 59]) p.add(circle(x, 9, 4.6), C.gold, { bevel: 4 });
  return p;
};
Object.assign(ITEMS.icons, {
  // 7E-2 로비 [미션/업적]: 양피지 두 장이 붙은 나무 게시판
  hud_quest: () => pic().add(or(box(13, 30, 6, 32), box(45, 30, 6, 32)), C.wood, { bevel: 3 }).add(box(4, 13, 56, 38), C.wood, { bevel: 4 }).add(poly([2, 15], [32, 3], [62, 15], [62, 21], [32, 10], [2, 21]), C.gold, { bevel: 3 })
    .add(box(10, 21, 22, 25), C.paper, { bevel: 2, lift: 0.2 }).on(or(box(14, 27, 14, 2.6), box(14, 33, 14, 2.6), box(14, 39, 9, 2.6)), C.paper[0])
    .add(box(36, 22, 18, 21), C.paper, { bevel: 2, lift: 0.2 }).on(or(seg(40, 32, 44, 37, 1.6), seg(44, 37, 50, 27, 1.6)), C.green[2]).add(circle(21, 21, 3.4), C.red, { bevel: 3 }).add(circle(45, 22, 3.4), C.red, { bevel: 3 }),
  relic_pickaxe_muster: () => muster(C.ember).add(seg(21, 46, 38, 27, 2.6), C.wood, { bevel: 3 }).add(cut(circle(28, 36, 21), circle(24, 41, 19.5)), C.steel, { bevel: 4 }).glint(46, 19, 3),
  relic_shield_muster: () => muster(C.blue).add(poly([18, 19], [32, 15], [46, 19], [45, 33], [39, 41], [32, 46], [25, 41], [19, 33]), C.steel, { bevel: 5 }).add(or(box(30, 19, 4, 23), box(22, 26, 20, 4)), C.gold, { bevel: 2 }).glint(24, 20, 3),
  relic_tower_call: () => muster(C.violet).add(seg(23, 47, 36, 28, 2.4), C.wood, { bevel: 3 }).add(cut(circle(39, 24, 10), circle(39, 24, 7)), C.gold, { bevel: 3 }).add(circle(39, 24, 6), C.cyan, { bevel: 5 }).glint(37, 22, 3).glint(20, 24, 3),
  relic_hammer_rally: () => muster(C.cyan).add(seg(21, 47, 35, 29, 2.8), C.wood, { bevel: 3 }).add(turn(box(25, 17, 24, 15), 45, 37, 25), C.iron, { bevel: 5 }).add(or(turn(box(23, 15, 5, 19), 45, 37, 25), turn(box(46, 15, 5, 19), 45, 37, 25)), C.gold, { bevel: 3 }).glint(33, 18, 3),
});

/** 영웅 특성 15종: 육각 판 위의 문양. 같은 레벨에서 고르는 셋은 판 색이 같다 */
const plaque = (ramp) => pic().add(poly([32, 2], [58, 16], [58, 48], [32, 62], [6, 48], [6, 16]), C.gold, { bevel: 4 }).add(poly([32, 7], [53.5, 18.5], [53.5, 45.5], [32, 57], [10.5, 45.5], [10.5, 18.5]), ramp, { bevel: 5, lift: -0.25 });
const PERKS = {
  swiftStep: [C.green, (p) => p.add(or(box(27, 17, 11, 20), seg(33, 38, 43, 38.5, 5.5, 4.5)), C.leather, { bevel: 5 }).add(box(25, 15, 15, 6), C.paper, { bevel: 3 }).add(or(seg(15, 25, 22, 25, 1.4), seg(14, 32, 22, 32, 1.4), seg(16, 39, 23, 39, 1.4)), C.glass, { bevel: 1, lift: 0.4 })],
  runeScholar: [C.green, (p) => p.add(poly([32, 21], [16, 17], [16, 42], [32, 47], [48, 42], [48, 17]), C.paper, { bevel: 4 }).on(box(31, 21, 2, 26), C.paper[0]).on(or(seg(20, 25, 28, 27, 0.9), seg(20, 31, 28, 33, 0.9), seg(20, 37, 27, 39, 0.9)), C.paper[0]).on(or(seg(41, 23, 41, 38, 1), seg(37, 27, 41, 31, 1), seg(45, 27, 41, 31, 1)), C.cyan[1])],
  treasureNose: [C.green, (p) => p.add(box(16, 30, 32, 17), C.wood, { bevel: 4 }).add(and(oval(32, 30, 16, 13), box(10, 10, 44, 20)), C.wood, { bevel: 6 }).on(box(16, 29, 32, 2), C.gold[3]).add(box(28, 26, 8, 10), C.gold, { bevel: 3 }).glint(43, 17, 5, C.gold[4])],
  keenEye: [C.blue, (p) => p.add(and(circle(32, 42, 21), circle(32, 22, 21)), C.paper, { bevel: 5, lift: 0.2 }).add(circle(32, 32, 8), C.red, { bevel: 7 }).add(circle(32, 32, 3), C.dark, { flat: 0 }).glint(29, 28, 2)],
  wideSwing: [C.blue, (p) => p.add(poly([13, 32], [22, 23], [22, 28], [42, 28], [42, 23], [51, 32], [42, 41], [42, 36], [22, 36], [22, 41]), C.gold, { bevel: 4 }).add(turn(box(25, 25, 14, 14), 45), C.rock, { bevel: 5 })],
  stoneWard: [C.blue, (p) => p.add(poly([17, 17], [32, 13], [47, 17], [46, 34], [32, 51], [18, 34]), C.rock, { bevel: 7 }).on(or(seg(24, 20, 29, 28, 0.9), seg(29, 28, 25, 36, 0.9), seg(39, 24, 36, 34, 0.9)), C.cyan[3])],
  battleRage: [C.red, (p) => p.add(or(poly([32, 10], [42, 26], [46, 37], [18, 37], [22, 24], [26, 28]), circle(32, 37, 14)), C.ember, { bevel: 9 }).add(or(poly([32, 27], [39, 40], [25, 40]), circle(32, 41, 7)), C.ember, { bevel: 5, line: null, lift: 0.4 })],
  ironBody: [C.red, (p) => p.add(heart(32, 28, 1.15), C.steel, { bevel: 8 }).on(or(...[[21, 24], [43, 24], [32, 39]].map(([x, y]) => circle(x, y, 1.8))), C.steel[0]).glint(25, 20, 3)],
  quickMind: [C.red, (p) => p.add(circle(32, 32, 17), C.gold, { bevel: 4 }).add(circle(32, 32, 13), C.paper, { bevel: 3, lift: 0.3 }).on(or(seg(32, 32, 32, 22, 1.2), seg(32, 32, 39, 36, 1.2)), C.dark[1]).on(circle(32, 32, 2), C.red[2])],
  giantBane: [C.violet, (p) => p.add(or(oval(32, 27, 13, 12), box(25, 34, 14, 12)), C.bone, { bevel: 7 }).add(or(circle(27, 29, 3.4), circle(37, 29, 3.4)), C.dark, { flat: 0 }).on(or(box(28.5, 40, 1.2, 6), box(34, 40, 1.2, 6)), C.bone[0]).add(seg(44, 12, 20, 50, 1.8, 0.6), C.steel, { bevel: 2 }).add(seg(40, 11, 48, 17, 1.8), C.gold, { bevel: 2 })],
  thickSkin: [C.violet, (p) => { for (const [x, y] of [[32, 20], [23, 28], [41, 28], [32, 34], [23, 41], [41, 41], [32, 47]]) p.add(or(circle(x, y - 1, 6.5), poly([x - 6, y], [x + 6, y], [x, y + 9])), C.green, { bevel: 5 }); return p; }],
  deepMiner: [C.violet, (p) => p.add(seg(19, 48, 40, 22, 2.6), C.wood, { bevel: 3 }).add(cut(circle(28, 37, 24), circle(24, 41, 21.5)), C.steel, { bevel: 4 }).add(poly([42, 36], [47, 42], [42, 50], [37, 42]), C.cyan, { bevel: 4 })],
  executioner: [C.dark, (p) => p.add(seg(20, 50, 41, 15, 2.4), C.wood, { bevel: 3 }).add(cut(circle(38, 24, 16), circle(44, 12, 13)), C.steel, { bevel: 5 }).on(curve(arcPts(38, 24, 14.8, 20, 160, 12), 0.7), C.red[3])],
  archSkill: [C.dark, (p) => p.add(star(32, 32, 21, 4, 0.36), C.violet, { bevel: 6 }).add(star(32, 32, 13, 4, 0.42, -45), C.cyan, { bevel: 4 }).add(circle(32, 32, 4.5), C.gold, { bevel: 4 })],
  secondLife: [C.dark, (p) => { const w = or(seg(26, 32, 13, 20, 4, 1.5), seg(26, 35, 14, 28, 4, 1.5), seg(27, 38, 17, 36, 3.5, 1.5)); return p.add(w, C.gold, { bevel: 4 }).add(flip(w), C.gold, { bevel: 4 }).add(heart(32, 32, 0.85), C.red, { bevel: 7 }).glint(27, 27, 2.5); }],
};
for (const [id, [ramp, draw]] of Object.entries(PERKS)) ITEMS.icons[`perk_${id}`] = () => draw(plaque(ramp));

/** 무기 장식: 부산물마다 머리 밑동에 다른 장식을 단다. (x, y)는 장식 가운데 */
const ORNAMENT = {
  miteJaw: (p, x, y) => { // 휘어진 송곳니 한 쌍
    for (const k of [1, -1]) p.add(turn(curve([[x, y], [x + 7 * k, y - 2], [x + 10 * k, y - 10]], 3.4, 0.7), 45, x, y), C.bone, { bevel: 3 });
    p.add(circle(x, y, 3.6), C.leather, { bevel: 3 });
  },
  beetleShell: (p, x, y) => p.add(turn(oval(x, y, 8.5, 6.6), 45, x, y), C.green, { bevel: 6 }).on(turn(box(x - 0.7, y - 6, 1.4, 12), 45, x, y), C.green[0]).glint(x - 3, y - 3, 1.6),
  golemCore: (p, x, y) => p.add(star(x, y, 10, 6, 0.76), C.rock, { bevel: 4 }).add(circle(x, y, 5), C.ember, { bevel: 5 }).on(circle(x - 1, y - 1, 1.6), C.ember[4]),
  guardianHeart: (p, x, y) => {
    for (const k of [1, -1]) p.add(turn(poly([x + 3 * k, y - 3], [x + 14 * k, y - 8], [x + 11 * k, y + 1], [x + 4 * k, y + 4]), 45, x, y), C.gold, { bevel: 3 });
    p.add(heart(x, y, 0.5), C.pink, { bevel: 5 }).glint(x - 2.5, y - 2.5, 1.6);
  },
};
/** 장식 자리: 손잡이에서 머리 쪽으로 (그림은 왼쪽 아래 → 오른쪽 위 45도) */
/** 6Z-1 신화 무기에서 손이 쥐는 자리 (비율) */
const MYTHIC_GRIP = [0.24, 0.76];
const MOUNT = { pickaxe: [38, 26], hammer: [27, 37], sword: [20, 44], mage: [32, 32] };
/** 보스 무기는 모두 심연 그림이라, 지역 색 보석을 하나 더 달아 구분한다 */
const REGION_GEM = { rockShard: C.steel, iceCrystal: C.cyan, ancientGear: C.gold, obsidian: C.ember };
const GEM_AT = { pickaxe: [25, 39], hammer: [42, 22], sword: [40, 24], mage: [22, 42] };

// ── 6Y 심연 상자: 원본 상자 그림(scripts/art/, 2프레임 128×64)의 색을 동굴 암석 톤으로 맞추고 1도트 어두운 외곽선을 두른다 ──
const OUTLINE = '#14151b';
const lum = ([r, g, b]) => (0.3 * r + 0.59 * g + 0.11 * b) / 255;
/** 밝기에 따라 색 단계를 골라 섞는다 (어두움 → 밝음) */
const rampAt = (ramp, v) => {
  const t = Math.max(0, Math.min(0.999, v)) * (ramp.length - 1);
  const [a, b] = [rgb(ramp[Math.floor(t)]), rgb(ramp[Math.floor(t) + 1])];
  return a.map((c, i) => Math.round(c + (b[i] - c) * (Math.round((t % 1) * 3) / 3)));
};
const CHEST = {
  chest_normal: {
    from: 'object_chest_normal', gain: 1.5, anchor: [0.4718, 0.9949], bodyHeight: 49.559,
    body: ['#17120f', '#2c211a', '#45342a', '#5e4838', '#7a604a'], // 낡은 나무
    metal: ['#15171b', '#2a2e34', '#41474d', '#5a6266', '#767f80'], // 무광 철제
  },
  chest_gold: {
    from: 'object_chest_golden', gain: 0.86, anchor: [0.4796, 0.9949], bodyHeight: 49.6327,
    body: ['#1f160d', '#4a3318', '#785627', '#a37c3c', '#c9a564', '#e6d09a'], // 앤티크 골드
    metal: ['#1f160d', '#4a3318', '#785627', '#a37c3c', '#c9a564', '#e6d09a'],
    gem: true,
  },
};
/** 걸쇠 보석 (프레임마다 한가운데 도트). 붉은 보석 양옆에 푸른 보석 */
const CHEST_GEMS = [{ at: [44, 40], side: 8 }, { at: [45, 46], side: 8 }];

function drawChest(src, { body, metal, gain, gem }) {
  const [W, H] = [128, 64];
  const at = (x, y) => (y * W + x) * 4;
  const sameFrame = (x, y, nx) => nx >= 0 && nx < W && Math.floor(nx / 64) === Math.floor(x / 64);
  const near = (buf, x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => sameFrame(x, y, x + dx) && y + dy >= 0 && y + dy < H && buf[at(x + dx, y + dy) + 3] > 0).length;
  const cur = Buffer.from(src);
  for (let i = 3; i < cur.length; i += 4) cur[i] = cur[i] > 127 ? 255 : 0;
  // 가장자리에 붙은 밝은 점과 떨어진 반짝이를 걷어 낸다 (반짝임은 화면에서 따로 그린다)
  for (let pass = 0; pass < 3; pass++) {
    const ref = Buffer.from(cur);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = at(x, y);
      if (!ref[i + 3]) continue;
      const n = near(ref, x, y);
      if (n < 2 || (n < 4 && lum(ref.subarray(i, i + 3)) > 0.8)) cur[i + 3] = 0;
    }
  }
  const out = Buffer.alloc(cur.length);
  const put = (x, y, c) => out.set([...c, 255], at(x, y));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = at(x, y);
    if (!cur[i + 3]) continue;
    const c = [...cur.subarray(i, i + 3)];
    const warm = (Math.max(...c) - Math.min(...c)) / Math.max(1, ...c) > 0.38 && c[0] > c[2];
    put(x, y, rampAt(warm ? body : metal, lum(c) * gain));
  }
  if (gem) CHEST_GEMS.forEach(({ at: [gx, gy], side }, f) => {
    const jewel = (cx, cy, r, ramp) => {
      for (let dy = -r - 1; dy <= r + 1; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d > r + 1 || !out[at(cx + dx, cy + dy) + 3]) continue;
        put(cx + dx, cy + dy, rgb(d === r + 1 ? OUTLINE : ramp[dx + dy < -1 ? 4 : dx + dy < 1 ? 3 : dx + dy < 2 ? 2 : 1]));
      }
    };
    jewel(gx + f * 64, gy, 3, C.red);
    for (const k of [-1, 1]) jewel(gx + f * 64 + k * side, gy + (k > 0 ? -2 : 1), 1, C.blue);
  });
  // 1도트 어두운 외곽선
  const solid = Buffer.from(out);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!solid[at(x, y) + 3] && near(solid, x, y)) put(x, y, rgb(OUTLINE));
  return out;
}

// ── 6Y 작은 그림 다듬기: 시트에서 잘라 온 48×48 그림의 부스러기 점을 걷고 1도트 어두운 외곽선을 두른다 (여러 번 돌려도 같다) ──
const REFINE = { groups: ['drops', 'runes', 'trinkets', 'armors', 'weapons'], icons: /^(hud_|icon_|skill_)/, speck: 2 };
/** 어두운 배경에 묻히던 그림은 조금 밝힌다 */
const LIFT = { rune_abyss: 1.45, sup_shatter: 1.25, charm_magma_heart: 1.25, charm_miner_stone: 1.15, icon_nav_forge: 1.35, icon_elem_abyss: 1.25, armor_abyss_robe: 1.2, mat_golem_core: 1.1 };

function refine(px, lift = 1) {
  const at = (x, y) => (y * N + x) * 4;
  const line = rgb(LINE);
  const isLine = (i) => px[i + 3] && line.every((c, k) => px[i + k] === c);
  const around = (x, y, r = 1) => {
    const out = [];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if ((dx || dy) && x + dx >= 0 && x + dx < N && y + dy >= 0 && y + dy < N) out.push([x + dx, y + dy, !dx || !dy]);
    return out;
  };
  const done = px.some((_, i) => i % 4 === 0 && isLine(i)); // 이미 다듬은 그림
  if (done) return px;
  for (let i = 3; i < px.length; i += 4) px[i] = px[i] > 100 ? 255 : 0;
  const seen = new Set();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!px[at(x, y) + 3] || seen.has(at(x, y))) continue;
    const part = [[x, y]];
    seen.add(at(x, y));
    for (const [a, b] of part) for (const [c, d] of around(a, b)) if (px[at(c, d) + 3] && !seen.has(at(c, d))) { seen.add(at(c, d)); part.push([c, d]); }
    if (part.length <= REFINE.speck) for (const [a, b] of part) px[at(a, b) + 3] = 0;
  }
  if (lift !== 1) for (let i = 0; i < px.length; i++) if (i % 4 !== 3) px[i] = Math.min(255, Math.round(px[i] * lift + (lift - 1) * 12));
  const src = Buffer.from(px);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (src[at(x, y) + 3] || !around(x, y).some(([a, b, side]) => side && src[at(a, b) + 3])) continue;
    px.set([...line, 255], at(x, y));
  }
  return px;
}

async function main() {
  const sharp = (await import('sharp')).default;
  const file = path.join(OUT, 'manifest.json');
  const manifest = JSON.parse(await readFile(file, 'utf8'));
  let total = 0;
  const save = async (group, name, img) => {
    const buf = await img.webp({ lossless: true, effort: 6 }).toBuffer();
    await mkdir(path.join(OUT, group), { recursive: true });
    await writeFile(path.join(OUT, group, `${name}.webp`), buf);
    total += buf.length;
    manifest[group] ??= {};
    manifest[group][name] = { url: `${group}/${name}.webp?v=${createHash('sha256').update(buf).digest('hex').slice(0, 8)}`, width: N, height: N };
  };
  const toImage = (p) => sharp(p.raw(), { raw: { width: N, height: N, channels: 4 } });
  for (const [group, list] of Object.entries(ITEMS)) for (const [name, draw] of Object.entries(list)) await save(group, name, toImage(draw().edge()));
  for (const name of Object.keys(ITEMS.weapons)) manifest.weapons[name].grip = MYTHIC_GRIP;
  const drawn = new Set(Object.values(ITEMS).flatMap((l) => Object.keys(l)));
  let refined = 0;
  for (const group of [...REFINE.groups, 'icons']) for (const [name, info] of Object.entries(manifest[group])) {
    if (drawn.has(name) || info.width !== N || (group === 'icons' && !REFINE.icons.test(name))) continue;
    const file48 = path.join(OUT, group, `${name}.webp`);
    const px = refine(await sharp(file48).ensureAlpha().raw().toBuffer(), LIFT[name]);
    const { grip } = info;
    await save(group, name, sharp(px, { raw: { width: N, height: N, channels: 4 } }));
    if (grip) manifest[group][name].grip = grip;
    refined += 1;
  }
  for (const r of Object.values(WEAPON_RECIPES)) {
    const base = weaponSpriteKey(r.frame, forgeWeaponElement(r));
    const p = pic();
    ORNAMENT[r.byproduct](p, ...MOUNT[r.frame]);
    if (r.boss) {
      const [x, y] = GEM_AT[r.frame];
      p.add(poly([x, y - 5.5], [x + 5.5, y], [x, y + 5.5], [x - 5.5, y]), REGION_GEM[r.region], { bevel: 4 });
    }
    const top = await toImage(p.edge()).png().toBuffer();
    await save('variants', r.id, sharp(path.join(OUT, 'weapons', `${base}.webp`)).composite([{ input: top }]));
    manifest.variants[r.id].grip = manifest.weapons[base].grip;
  }
  for (const [name, look] of Object.entries(CHEST)) {
    const src = await sharp(new URL(`./art/${look.from}.webp`, import.meta.url).pathname).ensureAlpha().raw().toBuffer();
    const buf = await sharp(drawChest(src, look), { raw: { width: 128, height: 64, channels: 4 } }).webp({ lossless: true, effort: 6 }).toBuffer();
    await writeFile(path.join(OUT, 'sprites', `${name}.webp`), buf);
    total += buf.length;
    await rm(path.join(OUT, 'sprites', `${look.from}.webp`), { force: true });
    delete manifest.sprites[look.from]; // assets:build가 다시 만들었어도 게임은 새 그림만 읽는다
    manifest.sprites[name] = {
      url: `sprites/${name}.webp?v=${createHash('sha256').update(buf).digest('hex').slice(0, 8)}`,
      role: 'abyssObject', id: name, frameWidth: 64, frameHeight: 64, frames: 2, anchor: look.anchor, bodyHeight: look.bodyHeight,
    };
  }
  await writeFile(file, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`다듬은 그림 ${refined}종`);
  console.log(`그린 그림 ${Object.values(ITEMS).reduce((n, l) => n + Object.keys(l).length, 0)}종 + 무기 변형 ${Object.keys(manifest.variants).length}종, ${(total / 1024).toFixed(0)} KB`);
}

await main();
