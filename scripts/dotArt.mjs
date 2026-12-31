// 코드로 도트를 그리는 공용 도구: 거리 함수 도형, 5단 색 띠, 명암을 넣는 그림판 (draw-items.mjs와 draw-monsters.mjs가 함께 쓴다)
// 도형 좌표는 모두 64×64 도면 기준이고, 그림판은 한 변 N도트로 옮겨 찍는다
export const UNIT = 64;

// ── 거리 함수 (안쪽이 음수) ─────────────────────────────
export const circle = (cx, cy, r) => (x, y) => Math.hypot(x - cx, y - cy) - r;
export const oval = (cx, cy, a, b) => (x, y) => (Math.hypot((x - cx) / a, (y - cy) / b) - 1) * Math.min(a, b);
export const seg = (x0, y0, x1, y1, r, r1 = r) => (x, y) => {
  const dx = x1 - x0; const dy = y1 - y0;
  const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x0 - dx * t, y - y0 - dy * t) - (r + (r1 - r) * t);
};
export const poly = (...pts) => (x, y) => {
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
export const box = (x, y, w, h) => poly([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
export const ring = (cx, cy, r, t) => (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) - t;
export const curve = (pts, r, r1 = r) => { // 꺾은선을 따라 굵기가 변하는 띠
  const n = pts.length - 1;
  return or(...pts.slice(1).map((p, i) => seg(...pts[i], ...p, r + ((r1 - r) * i) / n, r + ((r1 - r) * (i + 1)) / n)));
};
export const arcPts = (cx, cy, r, a0, a1, n = 12, ry = r) => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry];
});
export const or = (...f) => (x, y) => Math.min(...f.map((g) => g(x, y)));
export const and = (...f) => (x, y) => Math.max(...f.map((g) => g(x, y)));
export const cut = (a, b) => (x, y) => Math.max(a(x, y), -b(x, y));
export const turn = (f, deg, cx = 32, cy = 32) => {
  const c = Math.cos((-deg * Math.PI) / 180); const s = Math.sin((-deg * Math.PI) / 180);
  return (x, y) => f(cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c);
};
export const flip = (f, cx = 32) => (x, y) => f(2 * cx - x, y);
export const star = (cx, cy, r, n = 5, k = 0.45, rot = -90) => poly(...Array.from({ length: n * 2 }, (_, i) => {
  const a = ((rot + (i * 180) / n) * Math.PI) / 180; const q = i % 2 ? r * k : r;
  return [cx + Math.cos(a) * q, cy + Math.sin(a) * q];
}));

// ── 색 (어두움 → 밝음 5단) ───────────────────────────────
export const C = {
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
export const LINE = '#120e18';
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** @param n 결과 그림 한 변 (도트) */
export class Pic {
  constructor(n) {
    this.n = n;
    this.px = new Array(n * n).fill(null);
  }

  /** 볼록한 도형. bevel: 가장자리에서 솟는 폭, line: 도형마다 두르는 안쪽 외곽선 색 (null이면 없음), flat: 명암 없이 이 단계로 */
  add(f, ramp, { bevel = 7, line = ramp[0], flat = null, lift = 0 } = {}) {
    const N = this.n;
    const K = UNIT / N;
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
    const N = this.n;
    const K = UNIT / N;
    for (let i = 0; i < N * N; i++) if (this.px[i] && f(((i % N) + 0.5) * K, (Math.floor(i / N) + 0.5) * K) < 0) this.px[i] = rgb(color);
    return this;
  }

  /** 흰 반짝임 */
  glint(x, y, r = 3, color = '#ffffff') {
    return this.add((a, b) => Math.min(Math.abs(a - x) + Math.abs(b - y) * 5, Math.abs(b - y) + Math.abs(a - x) * 5) - r, [color, color, color, color, color], { line: null, flat: 4 });
  }

  /** 전체를 감싸는 어두운 외곽선 */
  edge(color = LINE) {
    const N = this.n;
    const src = [...this.px];
    for (let i = 0; i < N * N; i++) {
      if (src[i]) continue;
      const x = i % N;
      if ((x && src[i - 1]) || (x < N - 1 && src[i + 1]) || src[i - N] || src[i + N]) this.px[i] = rgb(color);
    }
    return this;
  }

  raw() {
    const N = this.n;
    const b = Buffer.alloc(N * N * 4);
    this.px.forEach((p, i) => { if (p) { b[i * 4] = p[0]; b[i * 4 + 1] = p[1]; b[i * 4 + 2] = p[2]; b[i * 4 + 3] = 255; } });
    return b;
  }
}
