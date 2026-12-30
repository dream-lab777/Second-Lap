// 6Z 딜 측정용 고대 거암과 트로피 아이콘을 코드로 그린다: 160×160 거암 7장(금이 점점 깊어진다) + 48×48 트로피
// node scripts/draw-boulder.mjs (npm run items:build가 함께 부른다)
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import sharp from 'sharp';
import { createRng } from '../src/core/rng.js';

const OUT = path.resolve('public/assets');
const N = 160; // 5칸 × 32px
const K = N / 128; // 처음 그린 128px 기준 치수를 늘리는 배율
const MID = N / 2 - 0.5;
const STAGES = 7; // 등급 수와 같다 (D ~ SSS)
const ROCK = ['#1c1a22', '#2e2b36', '#45404c', '#5f5862', '#7c7376', '#9a8f8a', '#b9ada0', '#d6cbb8'].map(hex);
const LINE = hex('#0e0c12');
const RUNE = ['#1f4a55', '#3f93a0', '#8fe3ee'].map(hex);
const CRACK = ['#0a080c', '#7a2412', '#e0641c', '#ffc04a', '#fff2b8'].map(hex);

function hex(h) {
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
}

const rng = createRng(6026);
const range = (a, b) => a + rng() * (b - a);

/** 울퉁불퉁한 네모난 바위 윤곽: 각도마다의 반지름 */
const bumps = Array.from({ length: 6 }, (_, i) => ({ k: i + 2, a: range(0, 6.28), s: range(0.6, 2.2) / (1 + i * 0.25) }));
function radius(a) {
  const c = Math.abs(Math.cos(a));
  const s = Math.abs(Math.sin(a));
  return K * (57 / (c ** 3.4 + s ** 3.4) ** (1 / 3.4) + bumps.reduce((n, b) => n + Math.sin(a * b.k + b.a) * b.s, 0) - 2.5);
}
const inside = (x, y) => Math.hypot(x - MID, y - MID) <= Math.min(61 * K, radius(Math.atan2(y - MID, x - MID)));

// 깎인 면: 보로노이 칸마다 기울기를 하나씩 주고 왼쪽 위에서 빛을 비춘다
const facets = Array.from({ length: 64 }, () => {
  const x = range(4, N - 4);
  const y = range(4, N - 4);
  return { x, y, nx: (x - MID) / (62 * K) + range(-0.35, 0.35), ny: (y - MID) / (62 * K) + range(-0.35, 0.35) };
});
const speck = Array.from({ length: N * N }, () => rng());

function shadeAt(x, y) {
  let a = null;
  let b = null;
  for (const f of facets) {
    const d = (f.x - x) ** 2 + (f.y - y) ** 2;
    if (!a || d < a.d) [a, b] = [{ f, d }, a];
    else if (!b || d < b.d) b = { f, d };
  }
  const { f } = a;
  let v = 0.5 - f.nx * 0.3 - f.ny * 0.42;
  const edge = Math.sqrt(b.d) - Math.sqrt(a.d);
  if (edge < 1.5) v += b.f.nx + b.f.ny > f.nx + f.ny ? 0.13 : -0.16; // 면이 꺾이는 곳: 밝은 모서리와 어두운 골
  const s = speck[y * N + x];
  if (s > 0.965) v -= 0.12;
  else if (s < 0.025) v += 0.1;
  return Math.max(0, Math.min(0.999, v));
}

const base = Buffer.alloc(N * N * 4);
const put = (px, x, y, c) => px.set([...c, 255], (y * N + x) * 4);
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    if (!inside(x, y)) continue;
    const rim = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !inside(x + dx, y + dy));
    put(base, x, y, rim ? LINE : ROCK[1 + Math.floor(shadeAt(x, y) * (ROCK.length - 1))]);
  }
}
// 새겨진 고대 문양: 가운데 원과 네 방향의 짧은 획
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const d = Math.hypot(x - MID, y - MID);
    const a = Math.atan2(y - MID, x - MID);
    const spoke = Math.abs(Math.sin(a * 2)) * d < 1.6 && d > 26 * K && d < 35 * K;
    const ring = Math.abs(d - 22 * K) < 1.6 && Math.abs(Math.sin(a * 4)) > 0.24;
    const mark = Math.abs(Math.abs(x - MID) + Math.abs(y - MID) - 9 * K) < 1.4;
    if (!ring && !spoke && !mark) continue;
    put(base, x, y, RUNE[(x + y) % 7 === 0 ? 2 : d % 2 > 1.1 ? 1 : 0]);
  }
}

// 금: 가운데 근처에서 바깥으로 꺾이며 뻗는다. 단계마다 줄기가 늘고, 길어지고, 안쪽부터 달아오른다
const branches = Array.from({ length: 11 }, (_, i) => {
  let a = (i / 11) * Math.PI * 2 + range(-0.2, 0.2);
  let x = MID + Math.cos(a) * 5;
  let y = MID + Math.sin(a) * 5;
  const pts = [];
  while (Math.hypot(x - MID, y - MID) < 62 * K && pts.length < 90 * K) {
    if (pts.length % 6 === 0) a += range(-0.75, 0.75);
    const out = Math.atan2(y - MID, x - MID);
    a += Math.atan2(Math.sin(out - a), Math.cos(out - a)) * 0.12;
    x += Math.cos(a);
    y += Math.sin(a);
    pts.push([Math.round(x), Math.round(y)]);
  }
  return pts;
});
const ORDER = [0, 5, 8, 2, 10, 4, 7, 1, 6, 3, 9];

function stageImage(stage) {
  const px = Buffer.from(base);
  const heat = stage / (STAGES - 1);
  const shown = ORDER.slice(0, [0, 3, 5, 7, 9, 11, 11][stage]);
  const ink = (x, y, c) => { if (x >= 0 && y >= 0 && x < N && y < N && px[(y * N + x) * 4 + 3]) put(px, x, y, c); };
  const lines = shown.map((i, k) => branches[i].slice(0, Math.round(branches[i].length * Math.min(1, 0.35 + heat * 0.85 - k * 0.03))));
  for (const pts of lines) {
    pts.forEach(([x, y], i) => {
      const wide = i < pts.length * (heat - 0.45) ? 2 : i < pts.length * (heat - 0.1) ? 1 : 0;
      for (let dy = -wide; dy <= 1 + wide; dy++) for (let dx = -wide; dx <= 1 + wide; dx++) if (Math.abs(dx - 0.5) + Math.abs(dy - 0.5) <= 1.2 + wide) ink(x + dx, y + dy, CRACK[0]);
      ink(x - 1 - wide, y - 1, ROCK[6]); // 깨진 모서리에 닿는 빛
    });
  }
  if (stage >= 2) {
    for (const pts of lines) {
      const lit = Math.round(pts.length * (heat - 0.12));
      pts.slice(0, lit).forEach(([x, y], i) => {
        const near = 1 - i / Math.max(1, lit);
        const c = CRACK[Math.min(4, 1 + Math.floor(near * heat * 3.6))];
        ink(x, y, c);
        if (near > 0.3 && stage >= 3) ink(x + 1, y, c);
        if (near > 0.5 && stage >= 5) for (const [dx, dy] of [[0, 1], [-1, 0], [1, 1]]) ink(x + dx, y + dy, CRACK[Math.max(1, Math.min(4, Math.floor(near * heat * 3.6)))]);
      });
    }
  }
  return px;
}

const T = [
  '................', '...oooooooooo...', '.oooyyyyyyyyooo.', '.o.oywwyyyygo.o.', '.o.oywyyyyygo.o.', '.oooywyyyyygooo.', '...oyyyryyggo...', '....oyyyyggo....',
  '.....oyyggo.....', '......oygo......', '......oygo......', '.....oyyggo.....', '....obbbbbbo....', '....obnnnnbo....', '....oooooooo....', '................',
];
const TROPHY = { o: '#1a1420', y: '#e8b53f', w: '#fff0a8', g: '#a8701f', r: '#ff5a4a', b: '#7a5638', n: '#4a3322' };
function trophy() {
  const px = Buffer.alloc(48 * 48 * 4);
  T.forEach((row, ry) => [...row].forEach((ch, rx) => {
    if (ch === '.') return;
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) px.set([...hex(TROPHY[ch]), 255], ((ry * 3 + y) * 48 + rx * 3 + x) * 4);
  }));
  return px;
}

const file = path.join(OUT, 'manifest.json');
const manifest = JSON.parse(await readFile(file, 'utf8'));
let bytes = 0;
async function save(name, px, size) {
  const buf = await sharp(px, { raw: { width: size, height: size, channels: 4 } }).webp({ lossless: true, effort: 6 }).toBuffer();
  await writeFile(path.join(OUT, 'icons', `${name}.webp`), buf);
  manifest.icons[name] = { url: `icons/${name}.webp?v=${createHash('md5').update(buf).digest('hex').slice(0, 8)}`, width: size, height: size };
  bytes += buf.length;
}
for (let i = 0; i < STAGES; i++) await save(`dps_boulder_${i}`, stageImage(i), N);
await save('dps_trophy', trophy(), 48);
await writeFile(file, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`거암 ${STAGES}장, 트로피 1장, ${Math.round(bytes / 1024)} KB`);
