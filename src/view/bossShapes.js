import { BOSS_VIEW, ABYSS_VIEW, TILE, toWorld } from './theme.js';
import { quality } from './quality.js';

/**
 * 보스 예고·장판·광선 그림 (MVP 6G). 심연(AbyssWorldView)과 원정(BossPatternView)이 함께 쓴다.
 * 모두 Graphics에 그리기만 한다. 판정에 필요한 테두리와 채움은 늘 그리고,
 * 흐르는 점·거미줄 가닥 같은 꾸밈은 그래픽 품질이 '낮음'이면 뺀다
 */
const detail = () => quality.ambient > 0;
const V = BOSS_VIEW;

/** 두 점을 잇는 폭 있는 띠의 네 꼭짓점 (칸 → 픽셀) */
function band({ x, y, tx, ty }, width) {
  const a = Math.atan2(ty - y, tx - x);
  const nx = -Math.sin(a) * (width / 2) * TILE;
  const ny = Math.cos(a) * (width / 2) * TILE;
  const [ax, ay, bx, by] = [toWorld(x), toWorld(y), toWorld(tx), toWorld(ty)];
  return [{ x: ax + nx, y: ay + ny }, { x: bx + nx, y: by + ny }, { x: bx - nx, y: by - ny }, { x: ax - nx, y: ay - ny }];
}

function stripe(g, line, width, color, t) {
  const pts = band(line, width);
  g.fillStyle(color, 0.12 + t * 0.28).fillPoints(pts, true);
  g.lineStyle(2, color, 0.9).strokePoints(pts, true, true);
}

function sector(g, x, y, r, angle, half, color, alpha) {
  g.fillStyle(color, alpha).slice(x, y, r, angle - half, angle + half, false).fillPath();
}

/** 도넛 채우기. 굵은 원 선은 조각 사이가 벌어져 보여서 부채꼴 조각으로 채운다 */
function donut(g, x, y, inner, outer, color, alpha) {
  const n = 40;
  const at = (i, r) => ({ x: x + Math.cos((i / n) * Math.PI * 2) * r, y: y + Math.sin((i / n) * Math.PI * 2) * r });
  g.fillStyle(color, alpha);
  for (let i = 0; i < n; i++) g.fillPoints([at(i, inner), at(i, outer), at(i + 1, outer), at(i + 1, inner)], true);
}

/** 예고 모양별 그리기. t: 0(막 시작) → 1(곧 터짐) */
const WARN = {
  circle(g, w, t, x, y) {
    const r = w.radius * TILE;
    const c = w.color ?? ABYSS_VIEW.telegraph;
    g.lineStyle(3, c, 0.9).strokeCircle(x, y, r);
    g.fillStyle(c, 0.18 + t * 0.25).fillCircle(x, y, r * t);
  },
  /** 낙석: 같은 크기의 원 여러 개 */
  circles(g, w, t) {
    for (const s of w.spots) WARN.circle(g, w, t, toWorld(s.x), toWorld(s.y));
  },
  square(g, w, t, x, y) {
    const half = (w.size / 2) * TILE;
    g.lineStyle(3, ABYSS_VIEW.lava, 0.9).strokeRect(x - half, y - half, half * 2, half * 2);
    g.fillStyle(ABYSS_VIEW.lava, 0.15 + t * 0.3).fillRect(x - half * t, y - half * t, half * 2 * t, half * 2 * t);
  },
  charge: (g, w, t) => stripe(g, w, w.width, ABYSS_VIEW.charge, t),
  lines(g, w, t) {
    for (const l of w.lines) {
      stripe(g, l, w.width, V.laser, t);
      g.lineStyle(2, 0xffffff, 0.3 + t * 0.6).lineBetween(toWorld(l.x), toWorld(l.y), toWorld(l.tx), toWorld(l.ty));
    }
  },
  /** 도넛: 붉은 고리가 차오르고, 안쪽 안전지대는 초록 테두리 */
  ring(g, w, t, x, y) {
    const inner = w.inner * TILE;
    const outer = w.outer * TILE;
    donut(g, x, y, inner, outer, V.frost, 0.14);
    donut(g, x, y, inner, inner + (outer - inner) * t, V.frost, 0.24);
    g.lineStyle(3, ABYSS_VIEW.telegraph, 0.9).strokeCircle(x, y, outer);
    g.lineStyle(3, V.safe, 0.95).strokeCircle(x, y, inner);
    g.fillStyle(V.safe, 0.12).fillCircle(x, y, inner);
  },
  cone(g, w, t, x, y) {
    const half = w.halfRad ?? (w.spreadDeg * Math.PI) / 360;
    const r = (w.length ?? w.range) * TILE;
    const c = w.color ?? ABYSS_VIEW.telegraph;
    sector(g, x, y, r, w.angle, half, c, 0.14);
    sector(g, x, y, r * Math.max(0.02, t), w.angle, half, c, 0.24);
    const edge = (a) => ({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r });
    const pts = [{ x, y }];
    for (let i = 0; i <= 10; i++) pts.push(edge(w.angle - half + (half * 2 * i) / 10));
    g.lineStyle(3, c, 0.9).strokePoints(pts, true, true);
  },
  web(g, w, t, x, y) {
    g.lineStyle(2, V.web, 0.5 + t * 0.5).strokeCircle(x, y, w.radius * TILE);
    g.fillStyle(V.web, 0.1 + t * 0.15).fillCircle(x, y, w.radius * TILE * t);
  },
  gather(g, w, t, x, y) {
    g.lineStyle(3, V.laser, 0.4 + t * 0.6).strokeCircle(x, y, w.radius * TILE * (1.4 - t * 0.7));
  },
  /** 중력 흡인: 바깥에서 보스로 빨려 드는 선 */
  pull(g, w, t, x, y) {
    const r = w.radius * TILE;
    g.lineStyle(2, V.gravity, 0.45).strokeCircle(x, y, r);
    const n = detail() ? V.pullLines : V.pullLines / 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + t * 0.5;
      const k = 1 - ((t * 3 + (i % 4) / 4) % 1); // 1(바깥) → 0(보스)
      const from = r * k;
      const to = Math.max(0, from - r * 0.18);
      g.lineStyle(3, V.gravity, 0.25 + (1 - k) * 0.6)
        .lineBetween(x + Math.cos(a) * from, y + Math.sin(a) * from, x + Math.cos(a) * to, y + Math.sin(a) * to);
    }
  },
};

export function drawWarning(g, w) {
  const t = 1 - w.leftMs / w.ms;
  WARN[w.shape](g, w, t, w.x === undefined ? 0 : toWorld(w.x), w.y === undefined ? 0 : toWorld(w.y));
}

/** 바닥에 남는 장판 (state.hazards를 읽는다) */
const HAZARD = {
  lava(g, z, time) {
    const half = (z.size / 2) * TILE;
    const x = toWorld(z.x) - half;
    const y = toWorld(z.y) - half;
    g.fillStyle(ABYSS_VIEW.lava, 0.35 + Math.sin(time / 120) * 0.1).fillRect(x, y, half * 2, half * 2);
    g.lineStyle(2, 0xffd23f, 0.8).strokeRect(x, y, half * 2, half * 2);
    for (let i = 0; i < 3; i++) g.lineBetween(x + half * (0.4 + i * 0.6), y + 4, x + half * (0.2 + i * 0.7), y + half * 2 - 4);
  },
  /** 거미줄: 방사선 8가닥과 겹겹의 팔각형 */
  web(g, z) {
    const x = toWorld(z.x);
    const y = toWorld(z.y);
    const r = z.radius * TILE;
    const fade = Math.min(1, z.leftMs / 500);
    const corner = (i, k) => ({ x: x + Math.cos((i / 8) * Math.PI * 2) * r * k, y: y + Math.sin((i / 8) * Math.PI * 2) * r * k });
    g.fillStyle(V.web, 0.16 * fade).fillCircle(x, y, r);
    g.lineStyle(2, V.web, 0.75 * fade);
    for (const k of detail() ? [0.35, 0.68, 1] : [1]) g.strokePoints(Array.from({ length: 8 }, (_, i) => corner(i, k)), true, true);
    for (let i = 0; i < 8; i++) {
      const p = corner(i, 1);
      g.lineBetween(x, y, p.x, p.y);
    }
  },
  /** 7G 불꽃 전갈이 흘린 불씨: 그을린 자리와 작은 불꽃 세 개 */
  ember(g, z, time) {
    const x = toWorld(z.x);
    const y = toWorld(z.y);
    const r = z.radius * TILE;
    const fade = Math.min(1, z.leftMs / 400);
    g.fillStyle(ABYSS_VIEW.lava, 0.3 * fade).fillEllipse(x, y + 4, r * 2, r * 1.5);
    for (let i = 0; i < (detail() ? 3 : 1); i++) {
      const h = 9 + Math.sin(time / 80 + i * 2.1 + z.x * 7) * 4;
      const px = x + (i - 1) * r * 0.55;
      g.fillStyle(ABYSS_VIEW.lava, 0.9 * fade).fillTriangle(px - 4, y + 6, px + 4, y + 6, px, y + 4 - h);
      g.fillStyle(0xffd23f, 0.95 * fade).fillTriangle(px - 2, y + 6, px + 2, y + 6, px, y + 5 - h * 0.6);
    }
  },
  /** 돌진이 지나간 길의 용암 불길 */
  trail(g, z, time) {
    const fade = Math.min(1, z.leftMs / 400);
    g.fillStyle(ABYSS_VIEW.lava, (0.34 + Math.sin(time / 90) * 0.08) * fade).fillPoints(band(z, z.width), true);
    g.lineStyle(2, 0xffd23f, 0.6 * fade).strokePoints(band(z, z.width), true, true);
    if (!detail()) return;
    const len = Math.hypot(z.tx - z.x, z.ty - z.y);
    for (let d = 0.3, i = 0; d < len; d += 0.55, i++) {
      const px = toWorld(z.x + ((z.tx - z.x) * d) / len) + Math.sin(i * 5.3) * 8;
      const py = toWorld(z.y + ((z.ty - z.y) * d) / len) + Math.cos(i * 3.7) * 6;
      const h = 9 + Math.sin(time / 80 + i * 1.9) * 5;
      g.fillStyle(0xffd23f, 0.8 * fade).fillTriangle(px - 4, py + 4, px + 4, py + 4, px, py - h);
    }
  },
  /** 반사 수정을 잇는 광선 */
  beam: (g, z, time) => drawLaser(g, z, z.width, 0.75 + Math.sin(time / 45) * 0.2, V.link),
};

export const drawHazard = (g, z, time) => HAZARD[z.kind](g, z, time);

/** 터지는 광선: 바깥 빛띠 + 흰 심지. k 1 → 0으로 가늘어진다 */
export function drawLaser(g, l, width, k, color = V.laser) {
  const at = [toWorld(l.x), toWorld(l.y), toWorld(l.tx), toWorld(l.ty)];
  g.lineStyle(width * TILE * k, color, 0.45).lineBetween(...at);
  g.lineStyle(Math.max(2, width * TILE * 0.35 * k), 0xffffff, 0.9 * k).lineBetween(...at);
}

/** 도넛 폭발 섬광 */
export function drawRingBlast(g, { x, y, inner, outer }, k) {
  donut(g, toWorld(x), toWorld(y), inner * TILE, outer * TILE, V.frost, 0.5 * k);
  g.lineStyle(3, 0xffffff, 0.8 * k).strokeCircle(toWorld(x), toWorld(y), (outer - (outer - inner) * k * 0.5) * TILE);
}
