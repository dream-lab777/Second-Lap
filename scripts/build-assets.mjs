// 정식 도트 에셋 변환 (MVP 6C): assets-raw/*.png → public/assets/ + manifest.json
// 사용법: 원본 PNG를 assets-raw/에 넣고 npm run assets:build. 여러 번 돌려도 결과가 같다.
// 일부 파일만 있으면 그것만 다시 만들고, 원본이 없는 항목은 이미 만들어 둔 결과를 그대로 둔다
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'assets-raw');
const OUT = path.join(ROOT, 'public/assets');

/** 배경·UI 그림. trim: 투명 여백 자르기 (로고) */
const UI = [
  { key: 'bg_title', width: 1280, quality: 82 },
  { key: 'bg_lobby', width: 1280, quality: 80 },
  { key: 'banner_expedition', width: 960, quality: 82 },
  { key: 'banner_abyss', width: 960, quality: 82 },
  { key: 'logo', width: 640, quality: 88, trim: true },
];

/**
 * 2프레임 시트. 행 = 개체, 왼쪽 칸 = 대기(0), 오른쪽 칸 = 행동(1)
 * rows: [출력 이름, 게임 id, 좌우 반전할 프레임]. 게임은 오른쪽을 보는 그림이 기준이라 왼쪽을 보는 그림은 뒤집는다
 */
const SHEETS = [
  { file: 'sheet_units_expedition', role: 'unit', size: 64, rows: [['unit_pickaxe', 'pickaxe'], ['unit_sword', 'sword'], ['unit_mage', 'mage'], ['unit_hammer', 'hammer']] },
  {
    file: 'sheet_abyss_classes', role: 'abyssClass', size: 64,
    rows: [['abyss_knight', 'knight'], ['abyss_archmage', 'archmage'], ['abyss_earthbreaker', 'earthshaker', [1]], ['abyss_voidbreaker', 'voidbreaker', [1]], ['abyss_apprentice', 'novice']],
  },
  { file: 'sheet_bosses_expedition', role: 'boss', size: 128, rows: [['boss_golem', 'golem'], ['boss_guardian', 'guardian']] },
  {
    file: 'sheet_bosses_abyss_act', role: 'abyssBoss', size: 128,
    rows: [['abyss_boss_caveLord', 'caveLord', [0, 1]], ['abyss_boss_crystalQueen', 'crystalQueen', [0, 1]], ['abyss_boss_abyssColossus', 'abyssColossus', [0, 1]]],
  },
  {
    file: 'sheet_bosses_abyss_hidden', role: 'abyssBoss', size: 128,
    rows: [['abyss_boss_crystalMirror', 'crystalMirror', [0, 1]], ['abyss_boss_voidDevourer', 'voidDevourer', [0]], ['abyss_boss_abyssalSmith', 'abyssalSmith', [0]]],
  },
];

const SEE = 24; // 이보다 옅은 픽셀은 빈 칸으로 본다 (알파)
const SOLID = 128; // 몸통 판정 (글로우·연기 제외)
const WHITE = 236; // 불투명 흰 배경 판정

// ── 순수 픽셀 처리 (tests/core/stage6c.test.js) ─────────────────────
// 이미지 = { data: Uint8 RGBA, w, h }

/** 테두리가 거의 다 불투명한 흰색이면 바깥에서 이어진 흰색만 지운다. 외곽선 안쪽의 흰 눈·수염은 남는다 */
export function clearWhiteBackground({ data, w, h }) {
  const white = (i) => data[i * 4 + 3] > 250 && Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) >= WHITE;
  const edge = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1);
  if (edge.filter(white).length < edge.length * 0.9) return false;
  const stack = edge.filter(white);
  while (stack.length) {
    const i = stack.pop();
    if (!white(i)) continue;
    data[i * 4 + 3] = 0;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
  return true;
}

/** 시트 오른쪽 아래(가장자리에서 96px)의 48px 생성 도구 표시는 캐릭터가 아니므로 프레임 상자 계산에서 뺀다. 무채색 밝은 픽셀만 지운다 */
export function clearCornerMark({ data, w, h }) {
  for (let y = Math.max(0, h - 146); y < h - 94; y++) {
    for (let x = Math.max(0, w - 146); x < w - 94; x++) {
      const i = (y * w + x) * 4;
      const hi = Math.max(data[i], data[i + 1], data[i + 2]);
      const lo = Math.min(data[i], data[i + 1], data[i + 2]);
      if (lo > 170 && hi - lo < 30) data[i + 3] = 0;
    }
  }
}

/** 0~length를 parts로 나누는 경계. 고른 간격 근처에서 그림이 가장 적은 줄(이어진 빈 줄이면 그 가운데)을 고른다 */
export function findCuts(weights, parts) {
  const n = weights.length;
  const cuts = [0];
  for (let p = 1; p < parts; p++) {
    const mid = (n * p) / parts;
    const from = Math.max(1, Math.round(mid - (n / parts) * 0.25));
    const to = Math.min(n - 1, Math.round(mid + (n / parts) * 0.25));
    const low = Math.min(...weights.slice(from, to + 1));
    let best = { len: 0, at: from };
    for (let i = from; i <= to; i++) {
      let j = i;
      while (j <= to && weights[j] <= low) j++;
      if (j - i > best.len) best = { len: j - i, at: Math.floor((i + j) / 2) };
      if (j > i) i = j;
    }
    cuts.push(best.at);
  }
  return [...cuts, n];
}

function weightsOf(img, axis, [x0, x1, y0, y1]) {
  const out = new Array(axis === 'x' ? x1 - x0 : y1 - y0).fill(0);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const a = img.data[(y * img.w + x) * 4 + 3];
    if (a > SEE) out[axis === 'x' ? x - x0 : y - y0] += a;
  }
  return out;
}

export function crop(img, [x0, x1, y0, y1], flip = false) {
  const w = x1 - x0;
  const h = y1 - y0;
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const from = ((y + y0) * img.w + x + x0) * 4;
    img.data.copy(data, (y * w + (flip ? w - 1 - x : x)) * 4, from, from + 4);
  }
  return { data, w, h };
}

function boxOf(img, test) {
  const b = [Infinity, -Infinity, Infinity, -Infinity];
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    if (!test(y * img.w + x)) continue;
    b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x + 1);
    b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y + 1);
  }
  return b;
}

/** 가장 큰 덩어리(몸통)의 마스크. 튀는 파편·떠 있는 수정·연기는 빠진다 */
function bodyMask(img) {
  const n = img.w * img.h;
  const label = new Int32Array(n);
  let best = { id: 0, size: 0 };
  let id = 0;
  for (let s = 0; s < n; s++) {
    if (label[s] || img.data[s * 4 + 3] < SOLID) continue;
    label[s] = ++id;
    const stack = [s];
    let size = 0;
    while (stack.length) {
      const i = stack.pop();
      size++;
      const x = i % img.w;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const j = i + dx + dy * img.w;
        if (x + dx < 0 || x + dx >= img.w || j < 0 || j >= n || label[j] || img.data[j * 4 + 3] < SOLID) continue;
        label[j] = id;
        stack.push(j);
      }
    }
    if (size > best.size) best = { id, size };
  }
  return (i) => label[i] === best.id;
}

/** 프레임 하나의 그림 상자, 몸통 상자, 발 위치(몸통 맨 아래 12% 띠의 가로 가운데) */
export function measureFrame(img) {
  const isBody = bodyMask(img);
  const body = boxOf(img, isBody);
  const band = body[3] - (body[3] - body[2]) * 0.12;
  const feet = boxOf(img, (i) => isBody(i) && Math.floor(i / img.w) >= band);
  return { isBody, body, box: boxOf(img, (i) => img.data[i * 4 + 3] > SEE), footX: (feet[0] + feet[1]) / 2, footY: body[3] };
}

/** 두 번째 프레임을 가로로 얼마나 옮겨야 몸이 첫 프레임과 가장 많이 겹치는지 → 두 번째 프레임의 발 기준점 */
function alignFootX(a, ma, b, mb) {
  const reach = Math.round((ma.body[1] - ma.body[0]) * 0.3);
  let best = { score: -1, x: mb.footX };
  for (let d = -reach; d <= reach; d += 2) {
    const footX = Math.round(mb.footX) + d;
    let score = 0;
    for (let y = ma.body[2]; y < ma.body[3]; y += 3) {
      const by = y - ma.footY + mb.footY;
      if (by < 0 || by >= b.h) continue;
      for (let x = ma.body[0]; x < ma.body[1]; x += 3) {
        const bx = x - Math.round(ma.footX) + footX;
        if (bx >= 0 && bx < b.w && ma.isBody(y * a.w + x) && mb.isBody(by * b.w + bx)) score++;
      }
    }
    if (score > best.score) best = { score, x: footX };
  }
  return best.x;
}

/** 두 프레임을 발 기준점에 맞춰 같은 크기 정사각 칸에 놓는다 (배율은 아직 원본) */
export function alignFrames([a, b]) {
  const ma = measureFrame(a);
  const mb = measureFrame(b);
  const foot = [[Math.round(ma.footX), ma.footY], [alignFootX(a, ma, b, mb), mb.footY]];
  const rel = [ma.box, mb.box].map((bx, i) => [bx[0] - foot[i][0], bx[1] - foot[i][0], bx[2] - foot[i][1], bx[3] - foot[i][1]]);
  const u = [Math.min(rel[0][0], rel[1][0]), Math.max(rel[0][1], rel[1][1]), Math.min(rel[0][2], rel[1][2]), Math.max(rel[0][3], rel[1][3])];
  const side = Math.ceil(Math.max(u[1] - u[0], u[3] - u[2]) * 1.03) + 2;
  // 발 기준점의 칸 안 위치. 두 프레임이 똑같다
  const ox = Math.round(-u[0] + (side - (u[1] - u[0])) / 2);
  const oy = Math.round(side - 1 - u[3]);
  const cells = [a, b].map((img, i) => {
    const data = Buffer.alloc(side * side * 4);
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
      const sx = x - ox + foot[i][0];
      const sy = y - oy + foot[i][1];
      if (sx < 0 || sy < 0 || sx >= img.w || sy >= img.h) continue;
      img.data.copy(data, (y * side + x) * 4, (sy * img.w + sx) * 4, (sy * img.w + sx) * 4 + 4);
    }
    return { data, w: side, h: side };
  });
  return { cells, side, anchor: [ox / side, oy / side], bodyRatio: (ma.body[3] - ma.body[2]) / side };
}

// ── 파일 처리 ────────────────────────────────────────────────

const exists = (file) => access(file).then(() => true, () => false);
const round = (v) => +v.toFixed(4);

async function main() {
  const { default: sharp } = await import('sharp');
  const old = await readFile(path.join(OUT, 'manifest.json'), 'utf8').then(JSON.parse, () => ({}));
  const manifest = { version: 1, ui: { ...old.ui }, sprites: { ...old.sprites } };
  await mkdir(path.join(OUT, 'ui'), { recursive: true });
  await mkdir(path.join(OUT, 'sprites'), { recursive: true });
  const missing = [];
  let total = 0;
  const save = async (rel, buf) => {
    await writeFile(path.join(OUT, rel), buf);
    total += buf.length;
    console.log(`  ${rel.padEnd(42)} ${(buf.length / 1024).toFixed(1).padStart(7)} KB`);
    // 내용이 바뀌면 주소도 바뀌어 브라우저가 예전 그림을 쓰지 않는다
    return `${rel}?v=${createHash('sha256').update(buf).digest('hex').slice(0, 8)}`;
  };
  const readRaw = async (file) => {
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data, w: info.width, h: info.height };
  };
  const toSharp = (img) => sharp(img.data, { raw: { width: img.w, height: img.h, channels: 4 } });

  for (const u of UI) {
    const file = path.join(RAW, `${u.key}.png`);
    if (!(await exists(file))) { missing.push(`${u.key}.png`); continue; }
    let src = sharp(file);
    if (u.trim) {
      const img = await readRaw(file);
      clearWhiteBackground(img);
      clearCornerMark(img);
      src = toSharp(crop(img, boxOf(img, (i) => img.data[i * 4 + 3] > SEE)));
    }
    const { data, info } = await src.resize({ width: u.width, withoutEnlargement: true }).webp({ quality: u.quality, effort: 6 }).toBuffer({ resolveWithObject: true });
    manifest.ui[u.key] = { url: await save(`ui/${u.key}.webp`, data), width: info.width, height: info.height };
  }

  for (const s of SHEETS) {
    const file = path.join(RAW, `${s.file}.png`);
    if (!(await exists(file))) { missing.push(`${s.file}.png`); continue; }
    const img = await readRaw(file);
    clearWhiteBackground(img);
    clearCornerMark(img);
    const xs = findCuts(weightsOf(img, 'x', [0, img.w, 0, img.h]), 2);
    // 행 경계는 칸마다 따로 찾는다 (두 프레임의 높이가 다르다)
    const ys = [0, 1].map((c) => findCuts(weightsOf(img, 'y', [xs[c], xs[c + 1], 0, img.h]), s.rows.length));
    for (const [r, [name, id, flips = []]] of s.rows.entries()) {
      const frames = [0, 1].map((c) => crop(img, [xs[c], xs[c + 1], ys[c][r], ys[c][r + 1]], flips.includes(c)));
      const { cells, anchor, bodyRatio } = alignFrames(frames);
      const small = await Promise.all(cells.map((c) => toSharp(c).resize(s.size, s.size, { kernel: 'lanczos3' }).png().toBuffer()));
      const strip = await sharp({ create: { width: s.size * 2, height: s.size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite(small.map((input, i) => ({ input, left: i * s.size, top: 0 }))).webp({ lossless: true, effort: 6 }).toBuffer();
      manifest.sprites[name] = {
        url: await save(`sprites/${name}.webp`, strip), role: s.role, id,
        frameWidth: s.size, frameHeight: s.size, frames: 2, anchor: anchor.map(round), bodyHeight: round(bodyRatio * s.size),
      };
    }
  }

  await writeFile(path.join(OUT, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`합계 ${(total / 1024).toFixed(0)} KB · UI ${Object.keys(manifest.ui).length}종, 스프라이트 ${Object.keys(manifest.sprites).length}종`);
  if (missing.length) console.log(`원본이 없어 건너뜀 (게임은 예전 결과나 코드 도트를 쓴다): ${missing.join(', ')}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
