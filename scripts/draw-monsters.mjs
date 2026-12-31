// 7G 원본 시트가 없는 몬스터를 코드로 그린다: 64×64 두 프레임(대기, 행동), 오른쪽을 본다. 미믹의 닫힌 상자는 일반 상자 그림을 빌린다
// 사용법: npm run mobs:build. 결과는 public/assets/sprites/에 저장하고 manifest.json에 더한다. 나중에 원본 시트가 오면 같은 이름으로 덮으면 된다
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';
import { C, Pic, arcPts, box, circle, curve, cut, or, oval, poly, ring, seg, star, turn } from './dotArt.mjs';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/assets');
const N = 64;
const pic = () => new Pic(N);
const flat = (c) => [c, c, c, c, c];
/** 외곽선 없이 얹는 밝은 무늬 */
const mark = { line: null, flat: 4 };

const R = {
  jelly: ['#14506a', '#1f86a3', '#3cc0d4', '#86ecef', '#e6ffff'], jellyIn: ['#2a5fa0', '#4a93d6', '#86c9f5', '#c9f1ff', '#ffffff'],
  fur: ['#2b3d63', '#4d6b9c', '#7fa3cc', '#b5d3ea', '#f0fbff'], furDark: ['#1c2947', '#334a76', '#50709f', '#7596bf', '#a6c3de'],
  ice: ['#256a94', '#3f9fca', '#7dd3f0', '#c3f3ff', '#ffffff'], stone: ['#33363d', '#50555c', '#747a7c', '#9da19c', '#c9cabb'],
  bronze: ['#3c2414', '#6b4320', '#9c6a2f', '#cc9a4c', '#f0d28a'], eye: ['#8a8272', '#c3baa4', '#e8e1cd', '#faf6e8', '#ffffff'],
  shell: ['#3a0f14', '#6f1d1c', '#a8351f', '#d85f2a', '#f7a04e'], shellDark: ['#250b14', '#471420', '#6f2226', '#97382c', '#c05a3a'],
  wing: ['#231044', '#43217a', '#6b3bb0', '#9a66db', '#d2aef8'], wingDark: ['#160a2e', '#2c1457', '#472585', '#6a41ad', '#9870d2'], fuzz: ['#3b2a52', '#635080', '#9583b0', '#c9bbdb', '#f7f0ff'],
  wood: ['#24130c', '#4a2a18', '#734425', '#9b6335', '#c68d52'], tongue: ['#5a0f2c', '#96204a', '#cf3f6b', '#f0789a', '#ffc1cf'], maw: ['#1a0610', '#2b0a1a', '#3d1026', '#521735', '#6b2347'],
};

const flame = (p, x, y, s) => p.add(poly([x - 5 * s, y], [x - 6 * s, y - 6 * s], [x - 3 * s, y - 5 * s], [x - 2 * s, y - 13 * s], [x + 2 * s, y - 7 * s], [x + 5 * s, y - 9 * s], [x + 6 * s, y - 3 * s], [x + 3 * s, y + 2 * s], [x - 2 * s, y + 3 * s]), C.ember, { bevel: 5 * s, lift: 0.1 })
  .add(oval(x + 0.5 * s, y - 2.5 * s, 2.4 * s, 3.6 * s), flat(C.ember[4]), mark);
const eyeDot = (p, x, y, r = 2.4) => p.add(circle(x, y, r), flat('#160d18'), { line: null, flat: 0 }).add(circle(x + r * 0.3, y - r * 0.4, r * 0.42), flat('#ffffff'), mark);

/** 이빨 줄: (x0,y0)에서 (x1,y1)까지 n개, dir 1이면 아래로 뾰족 */
const teeth = (p, x0, y0, x1, y1, n, len, dir) => {
  for (let i = 0; i < n; i++) {
    const at = (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    const [ax, ay] = at(i / n); const [bx, by] = at((i + 0.86) / n);
    p.add(poly([ax, ay], [bx, by], [(ax + bx) / 2 + 0.6, (ay + by) / 2 + len * dir]), C.bone, { bevel: 2.4, line: null, lift: 0.15 });
  }
  return p;
};

const mimic = (open) => {
  const p = pic();
  const lid = (f) => turn(f, open ? -27 : -11, 9, 36);
  const T = open ? 1 : 0;
  // 발톱 같은 짧은 다리
  for (const x of [14, 25, 40, 50]) p.add(poly([x - 3, 55], [x + 4, 55], [x + 5 + T, 62], [x - 2 + T, 62]), R.wood, { bevel: 3 });
  // 입안
  p.add(poly([10, 44], [13, open ? 20 : 29], [51, open ? 12 : 23], [54, 44]), R.maw, { bevel: 14 });
  // 눈 두 개가 어둠 속에서 빛난다
  const ey = open ? 28 : 33.5;
  for (const x of [29, 41]) p.add(oval(x, ey - (x - 29) * 0.12, 3.4, open ? 3.6 : 2.6), C.ember, { bevel: 3, line: null, lift: 0.2 }).add(box(x, ey - 2.6 - (x - 29) * 0.12, 1.6, 5), flat('#1a0610'), { line: null, flat: 0 });
  // 뚜껑
  p.add(lid(poly([8, 35], [8, 24], [13, 15], [23, 11], [42, 11], [51, 15], [55, 24], [55, 35])), R.wood, { bevel: 10 });
  p.on(lid(or(box(9, 21, 46, 0.9), box(12, 15.6, 40, 0.9))), R.wood[1]);
  for (const x of [13, 44]) p.add(lid(poly([x, 35], [x, 13.4], [x + 6, 11.4], [x + 6, 35])), C.gold, { bevel: 3 });
  p.add(lid(box(6.5, 30.5, 50, 5)), C.gold, { bevel: 3 });
  // 윗니
  const up = (x, y) => { const a = ((open ? -27 : -11) * Math.PI) / 180; const [dx, dy] = [x - 9, y - 36]; return [9 + dx * Math.cos(a) - dy * Math.sin(a), 36 + dx * Math.sin(a) + dy * Math.cos(a)]; };
  teeth(p, ...up(12, 36), ...up(55, 36), 7, open ? 6.5 : 4.6, 1);
  // 몸통
  p.add(poly([8, 41], [56, 41], [54, 58], [10, 58]), R.wood, { bevel: 8 });
  p.on(or(box(9, 46.5, 46, 0.9), box(10, 52, 44, 0.9)), R.wood[1]);
  for (const x of [13, 45]) p.add(box(x, 40.5, 6, 18), C.gold, { bevel: 3 });
  p.add(box(6.5, 40, 51, 5), C.gold, { bevel: 3 });
  teeth(p, 12, 41, 54, 41, 6, open ? 6 : 4, -1);
  // 혀
  if (open) p.add(curve([[33, 39], [43, 41], [52, 47], [57, 54], [62, 52]], 4.6, 2.4), R.tongue, { bevel: 4 }).on(curve([[34, 38.5], [43, 40.4], [51, 46], [56, 52.6]], 0.7), R.tongue[1]);
  else p.add(curve([[34, 40], [38, 43], [39, 49], [37, 52]], 3.4, 2.6), R.tongue, { bevel: 3.4 }).on(curve([[35, 40.5], [38.4, 45], [38, 50]], 0.6), R.tongue[1]);
  return p.glint(16, open ? 18 : 17, 2.4, '#fff7cf');
};

const glowJelly = (act) => {
  const p = pic();
  const s = act ? 1 : -1;
  // 촉수 (뒤쪽 어두운 것 → 앞쪽 밝은 것)
  [[20, 0], [30, 1], [41, 0], [15, 1], [25, 0], [36, 1], [46, 0]].forEach(([x, k], i) => {
    const w = (k ? 1 : -1) * s * 3.4; const len = act ? 21 : 25 - (i % 3) * 2;
    p.add(curve([[x, 36], [x + w, 36 + len * 0.35], [x - w * 0.7, 36 + len * 0.7], [x + w * 0.6, 36 + len]], 2.1, 0.8), i < 3 ? R.jelly.map((c, j) => R.jelly[Math.max(0, j - 1)]) : R.jelly, { bevel: 2.4 });
  });
  // 갓
  const rx = act ? 25 : 22; const ry = act ? 19 : 22;
  p.add(cut(oval(31, 30, rx, ry), box(0, 37, 64, 40)), R.jelly, { bevel: 14 });
  for (let i = 0; i < 6; i++) p.add(oval(31 - rx + 4.2 + (i * (rx * 2 - 8.4)) / 5, 37, 4.6, 3.6), R.jelly, { bevel: 3 });
  p.add(oval(31, 26, rx * 0.56, ry * 0.5), R.jellyIn, { bevel: 8, line: null, lift: act ? 0.25 : 0.05 });
  p.on(or(circle(16, 27, 1.7), circle(21, 17, 1.4), circle(46, 24, 1.8), circle(41, 14, 1.3), circle(31, 11, 1.3)), '#e6ffff');
  eyeDot(p, 35, 30, 2.6); eyeDot(p, 45, 30, 2.4);
  p.add(or(oval(31, 33.6, 2, 1.1), oval(48.6, 33.4, 1.6, 1.1)), flat('#ff9ec6'), mark);
  if (act) { // 전기 구체
    p.add(circle(58, 40, 4.6), C.cyan, { bevel: 5, lift: 0.3 });
    for (const d of [[53, 32, 57, 35], [49, 45, 53, 42], [58, 46, 56, 51]]) p.add(seg(...d, 0.9), flat('#fff9b0'), mark);
  } else p.on(oval(39, 38, 1.8, 1), '#14506a');
  return p.glint(20, 22, 2.6);
};

const frostWolf = (act) => {
  const p = pic();
  const y = act ? 2 : 0;
  // 꼬리
  p.add(poly([14, 34 + y], [6, 30], [1, 20], [7, 24], [6, 15], [13, 22], [21, 31 + y]), R.fur, { bevel: 6 });
  const legBack = act ? [[17, 42, 8, 51, 5, 61], [40, 42, 47, 50, 55, 55]] : [[18, 42, 20, 52, 17, 61], [41, 42, 41, 52, 43, 61]];
  for (const [a, b, c, d, e, f] of legBack) p.add(curve([[a, b], [c, d], [e, f - 1]], 4, 2.4), R.furDark, { bevel: 4 }).add(oval(e + 1.6, f - 0.6, 3.4, 2), R.furDark, { bevel: 2 });
  // 몸
  p.add(poly([11, 34 + y], [17, 27 + y], [30, 27 + y], [42, 24], [50, 32], [46, 43 + y], [34, 45 + y], [24, 43 + y], [15, 46 + y], [10, 42 + y]), R.fur, { bevel: 9 });
  p.add(poly([30, 43 + y], [45, 34 + y], [48, 40 + y], [40, 47 + y]), R.fur, { bevel: 4, line: null, lift: 0.35 });
  const legFront = act ? [[14, 43, 13, 52, 20, 58], [44, 40, 54, 44, 60, 42]] : [[14, 43, 11, 52, 12, 61], [36, 43, 35, 52, 36, 61]];
  for (const [a, b, c, d, e, f] of legFront) p.add(curve([[a, b + y], [c, d], [e, f - 1]], 4.6, 2.6), R.fur, { bevel: 4 }).add(oval(e + 1.8, f - 0.6, 3.8, 2.2), R.fur, { bevel: 2, lift: 0.2 });
  // 등의 얼음 가시
  for (const [x, h, w] of [[19, 8, 3.4], [25, 11, 3.8], [32, 13, 4.2]]) p.add(poly([x - w, 30 + y], [x - 4, 29 - h + y], [x + w, 29 + y]), R.ice, { bevel: 4 });
  // 갈기와 머리
  const hx = act ? 3 : 0; const hy = act ? 1 : 0;
  p.add(star(41 + hx * 0.5, 27 + hy, 14, 9, 0.68, 100), R.fur, { bevel: 7 });
  p.add(poly([38 + hx, 14 + hy], [38 + hx, 3 + hy], [45 + hx, 11 + hy]), R.furDark, { bevel: 3 }).add(poly([44 + hx, 13 + hy], [47 + hx, 2 + hy], [52 + hx, 13 + hy]), R.fur, { bevel: 3 });
  p.add(poly([36 + hx, 17 + hy], [44 + hx, 11 + hy], [52 + hx, 13 + hy], [55 + hx, 19 + hy], [61, 23 + hy], [61, 27 + hy], [53 + hx, 29 + hy], [44 + hx, 31 + hy], [37 + hx, 27 + hy]), R.fur, { bevel: 6 });
  if (act) {
    p.add(poly([49, 29], [61, 27.5], [59, 35], [51, 36]), R.maw, { bevel: 3 });
    p.add(poly([47, 32], [51, 35], [59, 34], [57, 38.4], [49, 38]), R.fur, { bevel: 3 });
    teeth(p, 51, 28.6, 61, 27.6, 3, 4, 1); teeth(p, 52, 35, 59, 34.4, 2, 3.4, -1);
    for (const d of [[53, 47, 62, 50], [51, 51, 60, 56], [48, 54, 55, 61]]) p.add(seg(...d, 1.2, 0.3), flat('#dffaff'), mark);
  } else p.on(curve([[60, 26.6], [54, 26.4], [50, 28.4]], 0.6), R.fur[0]);
  p.add(oval(60.4, 23.4 + hy, 2.2, 1.7), flat('#141a2c'), { line: null, flat: 0 });
  p.add(poly([47 + hx, 18.6 + hy], [52.6 + hx, 17.4 + hy], [52 + hx, 21 + hy], [48 + hx, 21 + hy]), flat('#8ff4ff'), mark).add(box(50 + hx, 18 + hy, 1.3, 2.8), flat('#123048'), { line: null, flat: 0 });
  return p;
};

const ancientEye = (act) => {
  const p = pic();
  const [cx, cy] = [30, 29];
  // 떠 있는 돌 조각
  for (const [x, y, r] of [[8, 50, 4], [20, 57, 3], [41, 57, 3.6], [52, 49, 2.6]]) p.add(poly([x - r, y - r * 0.4], [x, y - r], [x + r, y - r * 0.2], [x + r * 0.4, y + r], [x - r * 0.7, y + r * 0.8]), R.stone, { bevel: 3 });
  // 날개처럼 도는 청동 고리 조각과 돌 껍질
  p.add(cut(circle(cx, cy, 26), or(circle(cx + 3, cy, 18), poly([cx, cy], [70, 4], [70, 54]))), R.stone, { bevel: 7 });
  for (const a of [-118, -180, 118]) { const r = (a * Math.PI) / 180; p.add(turn(box(cx + 20.5, cy - 4.5, 9, 9), a, cx, cy), R.bronze, { bevel: 4 }).on(circle(cx + Math.cos(r) * 25, cy + Math.sin(r) * 25, 1.6), act ? '#ff6a4a' : '#6fdcea'); }
  for (const a of [-148, 148]) { const r = (a * Math.PI) / 180; p.on(circle(cx + Math.cos(r) * 22.4, cy + Math.sin(r) * 22.4, 1.2), R.stone[0]); }
  // 눈
  p.add(ring(cx + 4, cy, 18, 2.6), R.bronze, { bevel: 3 });
  p.add(circle(cx + 4, cy, 16.4), R.eye, { bevel: 13 });
  for (const v of [[[18, 22], [23, 25], [27, 24]], [[19, 36], [24, 34], [28, 35]], [[30, 43], [32, 38]]]) p.on(curve(v, 0.55), '#d0574a');
  const ix = cx + 11;
  p.add(oval(ix, cy, 8, 10), act ? C.red : C.ember, { bevel: 8, lift: act ? 0.2 : 0 });
  p.add(oval(ix + 1.4, cy, act ? 1.7 : 2.8, 7.4), flat(act ? '#fff3c0' : '#1a0a10'), { line: null, flat: 0 });
  p.add(circle(ix - 3.4, cy - 5, 1.8), flat('#ffffff'), mark);
  // 눈꺼풀
  const lid = act ? 9 : 5.6;
  p.add(cut(circle(cx + 4, cy, 17), box(0, cy - 17 + lid, 64, 60)), R.stone, { bevel: 4 }).add(cut(circle(cx + 4, cy, 17), box(0, -10, 64, cy + 10 + 17 - lid * 0.55)), R.stone, { bevel: 4 });
  if (act) { // 광선
    p.add(poly([47, 25.6], [63, 27], [63, 31], [47, 32.4]), C.red, { bevel: 3, lift: 0.4, line: null }).add(box(46, 28.2, 18, 1.7), flat('#fff3c0'), mark);
    for (const d of [[50, 20, 54, 16], [50, 38, 54, 42]]) p.add(seg(...d, 0.8), flat('#ff9a6a'), mark);
  }
  return p.glint(16, 11, 2.4, '#fff7cf');
};

const flameScorpion = (act) => {
  const p = pic();
  // 꼬리: 등 위로 말려 불꽃 침
  const tail = act ? [[12, 42], [7, 32], [9, 21], [19, 13], [32, 13], [41, 19]] : [[12, 42], [7, 33], [7, 22], [13, 13], [21, 11], [28, 16]];
  const joints = tail.flatMap((a, i) => (tail[i + 1] ? [a, [(a[0] + tail[i + 1][0]) / 2, (a[1] + tail[i + 1][1]) / 2]] : [a])); // 마디 사이를 채워 이어 붙인다
  joints.forEach(([x, y], k) => { const i = k / 2; p.add(oval(x, y, 6 - i * 0.45, 5.4 - i * 0.4), k % 2 ? R.shell : R.shellDark, { bevel: 4 }); });
  const [tx, ty] = tail.at(-1);
  flame(p, tx + 1, ty - 1, act ? 0.95 : 0.8);
  p.add(act ? poly([tx + 2, ty - 3], [tx + 12, ty + 5], [tx, ty + 4]) : poly([tx + 2, ty - 2], [tx + 8, ty + 7], [tx - 2, ty + 3]), C.bone, { bevel: 3 });
  // 다리
  for (const [x, k] of [[15, -1], [22, 0], [29, 0], [36, 1]]) p.add(curve([[x, 48], [x - 3 + k * 3, 53], [x - 2 + k * 5, 61.4]], 2.3, 1.1), R.shellDark, { bevel: 2.4 });
  // 몸 마디
  for (const [x, y, a, b] of [[14, 46, 9, 8], [23, 45, 10, 9], [33, 45, 11, 9.6]]) p.add(oval(x, y, a, b), R.shell, { bevel: 8 });
  p.on(or(curve([[17, 39], [19, 45], [17, 52]], 0.7), curve([[26, 37.6], [28.4, 45], [26, 53]], 0.7)), C.ember[3]);
  // 머리
  p.add(oval(43, 45, 8.6, 7.6), R.shell, { bevel: 7 });
  // 집게
  const claw = (x, y, s, open) => {
    p.add(oval(x, y, 7 * s, 5.8 * s), R.shell, { bevel: 5 });
    p.add(poly([x + 2 * s, y - 5 * s], [x + 12 * s, y - (6 + open) * s], [x + 15 * s, y - 1.6 * s], [x + 9 * s, y - 2 * s], [x + 4 * s, y - 0.5]), R.shell, { bevel: 3 });
    p.add(poly([x + 3 * s, y + 0.8], [x + 8 * s, y + 1 * s], [x + 14 * s, y + 0.6 * s + open * 0.7], [x + 10 * s, y + (5 + open * 0.6) * s], [x + 3 * s, y + 5 * s]), R.shellDark, { bevel: 3 });
  };
  if (act) {
    p.add(seg(43, 38, 47, 30, 2.6), R.shellDark, { bevel: 3 }); claw(47, 28, 0.9, 3);
    p.add(seg(47, 50, 50, 54, 3), R.shell, { bevel: 3 }); claw(47, 54, 1, 2.4);
  } else {
    p.add(seg(45, 40, 48, 36, 2.6), R.shellDark, { bevel: 3 }); claw(48, 35, 0.82, 1);
    p.add(seg(44, 50, 47, 54, 3), R.shell, { bevel: 3 }); claw(46, 55, 0.98, 1);
  }
  for (const [x, y] of [[44, 41.4], [48.4, 43.4]]) p.add(circle(x, y, 1.9), flat('#ffe08a'), mark).add(box(x + 0.2, y - 1, 1.2, 2), flat('#250b14'), { line: null, flat: 0 });
  return p;
};

const voidMoth = (act) => {
  const p = pic();
  const up = act ? 1 : 0;
  const wing = (pts, ramp, spot) => {
    p.add(poly(...pts), ramp, { bevel: 7 });
    if (spot) p.add(circle(...spot), C.pink, { bevel: 4 }).add(circle(spot[0], spot[1], spot[2] * 0.5), flat('#1c0d38'), { line: null, flat: 0 }).add(circle(spot[0] - 0.8, spot[1] - 1, spot[2] * 0.24), flat('#ffffff'), mark);
  };
  // 먼 쪽 날개
  wing(up ? [[34, 28], [38, 10], [50, 2], [61, 6], [57, 20], [46, 30]] : [[36, 28], [46, 13], [58, 11], [62, 22], [56, 32], [43, 34]], R.wingDark, up ? [51, 13, 3.6] : [54, 21, 3.6]);
  wing(up ? [[37, 32], [50, 31], [55, 40], [47, 47], [38, 42]] : [[37, 34], [50, 35], [54, 45], [46, 52], [37, 44]], R.wingDark);
  // 배
  for (const [x, y, r] of [[29, 54, 3.6], [30.5, 49, 4.8], [32, 43.6, 5.8]]) p.add(oval(x, y, r, r * 0.86), R.fuzz, { bevel: 4 });
  // 가까운 날개
  wing(up ? [[32, 32], [20, 33], [6, 40], [4, 51], [15, 53], [28, 43]] : [[32, 34], [18, 38], [9, 48], [13, 58], [24, 56], [32, 44]], R.wing, up ? [13.6, 45, 3] : [19.4, 49, 3]);
  wing(up ? [[33, 31], [27, 12], [15, 2], [3, 4], [5, 17], [16, 29], [26, 34]] : [[33, 32], [24, 15], [10, 10], [1, 17], [4, 29], [16, 37], [27, 37]], R.wing, up ? [13.6, 13, 5] : [13, 22, 5]);
  const veins = up ? [[[30, 28], [22, 18], [10, 7]], [[28, 31], [17, 24], [7, 15]]] : [[[30, 30], [22, 20], [10, 13]], [[28, 34], [17, 31], [6, 26]]];
  for (const v of veins) p.on(curve(v, 0.5), R.wing[1]);
  // 가슴 털, 머리, 더듬이
  p.add(star(35, 34, 8.6, 10, 0.72), R.fuzz, { bevel: 6, lift: 0.1 });
  for (const t of [[[40, 24], [44, 15], [51, 12]], [[43, 25], [50, 19], [57, 19]]]) { p.add(curve(t, 1.1, 0.8), R.fuzz, { bevel: 1.6 }); p.add(circle(t[2][0], t[2][1], 1.8), C.pink, { bevel: 2, lift: 0.3 }); }
  p.add(oval(42, 28, 6.4, 5.8), R.fuzz, { bevel: 5 });
  p.add(oval(45, 27.4, 2.8, 3.4), C.pink, { bevel: 3, lift: 0.15 }).add(circle(45.8, 26, 0.9), flat('#ffffff'), mark);
  if (act) p.add(circle(56, 33, 5), C.violet, { bevel: 5, lift: 0.3 }).add(circle(56, 33, 2), flat('#ffffff'), mark).add(or(seg(49, 38, 51, 36, 0.7), seg(60, 41, 58.6, 39, 0.7)), flat('#dcbcff'), mark);
  return p;
};

/** 그림 이름 → 게임 id, 두 프레임. foot: 발이 닿는 가운데(x), 떠다니는 것은 아래에 틈이 남는다 */
const MOBS = {
  mob_mimic: { id: 'mimic', draw: mimic, foot: 32 }, mob_glow_jelly: { id: 'glowJelly', draw: glowJelly, foot: 31 }, mob_frost_wolf: { id: 'frostWolf', draw: frostWolf, foot: 28 },
  mob_ancient_eye: { id: 'ancientEye', draw: ancientEye, foot: 31 }, mob_flame_scorpion: { id: 'flameScorpion', draw: flameScorpion, foot: 28 }, mob_void_moth: { id: 'voidMoth', draw: voidMoth, foot: 32 },
};

/** 두 프레임 한 장. 대기 프레임 몸이 차지한 높이와 발끝을 함께 잰다 */
function sheetOf(frames) {
  const px = Buffer.alloc(N * 2 * N * 4);
  // 순백은 지우지 못한 배경과 헷갈리므로(tests/core/stage6d) 살짝 누른다
  frames.forEach((f) => { for (let i = 0; i < f.length; i += 4) if (Math.min(f[i], f[i + 1], f[i + 2]) >= 250) f.fill(248, i, i + 3); });
  frames.forEach((f, k) => { for (let y = 0; y < N; y++) f.copy(px, (y * N * 2 + k * N) * 4, y * N * 4, (y + 1) * N * 4); });
  const rows = Array.from({ length: N }, (_, y) => y).filter((y) => Array.from({ length: N }, (_, x) => px[(y * N * 2 + x) * 4 + 3]).some(Boolean));
  return { px, top: rows[0], bottom: rows.at(-1) + 1 };
}

async function main() {
  const file = path.join(OUT, 'manifest.json');
  const manifest = JSON.parse(await readFile(file, 'utf8'));
  const save = async (name, id, px, anchor, bodyHeight) => {
    const buf = await sharp(px, { raw: { width: N * 2, height: N, channels: 4 } }).webp({ lossless: true, effort: 6 }).toBuffer();
    await writeFile(path.join(OUT, 'sprites', `${name}.webp`), buf);
    manifest.sprites[name] = {
      url: `sprites/${name}.webp?v=${createHash('sha256').update(buf).digest('hex').slice(0, 8)}`,
      role: 'mob', id, frameWidth: N, frameHeight: N, frames: 2, anchor, bodyHeight,
    };
    return buf.length;
  };
  let total = 0;
  for (const [name, { id, draw, foot }] of Object.entries(MOBS)) {
    const { px, top, bottom } = sheetOf([draw(false), draw(true)].map((p) => p.edge().raw()));
    total += await save(name, id, px, [foot / N, bottom / N], bottom - top);
  }
  // 위장한 미믹: 일반 상자의 닫힌 그림. 두 번째 프레임은 한 도트 들썩인다
  const chest = manifest.sprites.chest_normal;
  const src = await sharp(path.join(OUT, 'sprites/chest_normal.webp')).ensureAlpha().extract({ left: 0, top: 0, width: N, height: N }).raw().toBuffer();
  const { px } = sheetOf([src, Buffer.concat([src.subarray(N * 4), Buffer.alloc(N * 4)])]);
  total += await save('mob_mimic_closed', 'mimicClosed', px, chest.anchor, chest.bodyHeight);
  await writeFile(file, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`그린 몬스터 ${Object.keys(MOBS).length}종 + 위장 상자, ${(total / 1024).toFixed(0)} KB`);
}

await main();
