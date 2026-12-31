// MVP 6A 확장 스킬의 동작. AbyssState가 시전할 때와 틱마다 부른다 (상태를 받아 바꾸는 순수 로직, Phaser 없음)
//
// - 소환물(state.summons): 무기 분신(clone)과 회전 톱날(saw). 합계 ABYSS_SKILL_LIMITS.maxSummons개, 넘치면 오래된 것부터 사라진다
// - 점멸 난타(flicker): 가까운 적이나 드러난 암반으로 순간이동해 강타. 한 방에 쓰러뜨리면 chainGapMs 뒤 다음 대상으로
//   착지 규칙: 암반은 부순 뒤 그 칸, 몬스터는 옆 빈칸. 부술 수 없는 벽(보스방 테두리·관문·차원 석실 벽)을 건너뛰지 않는다
// - 연쇄 번개(lightning): 적과 특수 광맥을 타고 지그재그. 맞은 적은 감전(받는 피해 증가)
// - 운석 낙하(meteor): 예고 원 → 강타 → 화염 장판(state.fields)
// - 보조: 흡인 소용돌이(pullAround), 파쇄 충격(shatterAt)
import { TICK_MS } from '../../data/balance.js';
import { ABYSS_SKILL_LIMITS } from '../../data/abyssSkills.js';
import { FOG, tileDef, arenaOf } from './AbyssMap.js';

const DT = TICK_MS / 1000;
const len = (x, y) => Math.hypot(x, y);
const norm = (x, y) => {
  const l = len(x, y);
  return l > 1e-6 ? [x / l, y / l] : [0, 0];
};
const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// ── 대상 찾기 ─────────────────────────────────────────

/** 보이는 깨어 있지 않아도 되는 몬스터 중 (x, y)에서 range 안 가장 가까운 것. skip에 있는 것은 뺀다 */
export function nearestMonster(state, x, y, range, skip = null) {
  let best = null;
  let bestD = Infinity;
  for (const m of state.monsters) {
    if (m.dead || m.disguised || skip?.has(m)) continue;
    const d = len(m.x - x, m.y - y) - m.radius;
    if (d > range || d >= bestD) continue;
    if (state.map.fogAt(Math.round(m.x), Math.round(m.y)) !== FOG.VISIBLE) continue;
    best = m;
    bestD = d;
  }
  return best;
}

/** 드러난 암반: 부술 수 있고, 네 이웃 중 하나라도 빈칸이며, 지금 시야 안인 타일. 7G 깨진 틈은 저절로 노리지 않는다 (들통나지 않게) */
export function isExposedTile(state, x, y) {
  const map = state.map;
  if (!map.isBreakable(x, y) || map.crackAt(x, y) || map.fogAt(x, y) !== FOG.VISIBLE) return false;
  return NEIGHBORS.some(([dx, dy]) => map.inside(x + dx, y + dy) && !map.isSolid(x + dx, y + dy));
}

/** (cx, cy)에서 radius 안 가장 가까운 드러난 암반 { x, y }. test로 더 거를 수 있다 */
export function nearestExposedTile(state, cx, cy, radius, test = null) {
  const r = Math.ceil(radius);
  let best = null;
  let bestD = Infinity;
  for (let y = Math.max(0, Math.round(cy) - r); y <= Math.round(cy) + r; y++) {
    for (let x = Math.round(cx) - r; x <= Math.round(cx) + r; x++) {
      const d = len(x - cx, y - cy);
      if (d > radius || d >= bestD || !isExposedTile(state, x, y)) continue;
      if (test && !test(x, y)) continue;
      best = { x, y };
      bestD = d;
    }
  }
  return best;
}

/** 특수 광맥 타일인지 (연쇄 번개가 타고 넘는다) */
const isVein = (state, x, y) => state.map.isBreakable(x, y) && !!tileDef(state.map.get(x, y))?.vein;

// ── 소환물 ────────────────────────────────────────────

/** 소환물 하나를 더한다. 상한을 넘으면 가장 오래된 것부터 지운다 */
export function addSummon(state, s) {
  while (state.summons.length >= ABYSS_SKILL_LIMITS.maxSummons) {
    const old = state.summons.shift();
    state.events.push({ type: 'summonEnd', uid: old.uid, kind: old.kind, x: old.x, y: old.y });
  }
  state.summons.push(s);
}

function baseSummon(state, skill, mul, kind, x, y) {
  return {
    uid: state.nextUid++, kind, slot: skill.slot, gemId: skill.gemId, runeword: skill.runeword,
    x, y, prevX: x, prevY: y, leftMs: skill.durationMs, maxMs: skill.durationMs,
    hitEveryMs: skill.hitEveryMs, damage: skill.damage * mul, blockDamage: skill.blockDamage * mul,
    element: skill.element, art: skill.art ?? null, src: skill, facing: 1, swingMs: 0, pullCdMs: 0,
  };
}

/** 무기 분신술: 영웅 둘레에 환영 count자루 */
export function castClone(state, skill, mul) {
  const h = state.hero;
  const n = skill.count;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const s = baseSummon(state, skill, mul, 'clone', h.x + Math.cos(a) * 0.9, h.y + Math.sin(a) * 0.9);
    s.angle = a;
    s.seekRadius = skill.seekRadius;
    s.nextHitMs = 120 + Math.round((i * skill.hitEveryMs) / n);
    s.trail = skill.trail;
    s.seeker = skill.seeker;
    addSummon(state, s);
  }
  state.events.push({ type: 'summonSpawn', kind: 'clone', count: n, x: h.x, y: h.y, art: skill.art, runeword: skill.runeword });
}

/** 회전 톱날: 고리마다 count개가 영웅 둘레를 돈다 (2중 고리면 안쪽은 반대로 돈다) */
export function castOrbit(state, skill, mul) {
  const h = state.hero;
  const rings = skill.orbitRings > 1 ? [skill.orbitRadius * 0.6, skill.orbitRadius * 1.15] : [skill.orbitRadius];
  rings.forEach((ringR, ri) => {
    for (let i = 0; i < skill.count; i++) {
      const a = (i / skill.count) * Math.PI * 2 + ri * 0.4;
      const s = baseSummon(state, skill, mul, 'saw', h.x + Math.cos(a) * ringR, h.y + Math.sin(a) * ringR);
      s.angle = a;
      s.ringR = ringR;
      s.dir = ri % 2 ? -1 : 1;
      s.spinSpeed = skill.spinSpeed;
      s.knockback = skill.knockback;
      s.nextHitMs = 0;
      addSummon(state, s);
    }
  });
  state.events.push({ type: 'summonSpawn', kind: 'saw', count: rings.length * skill.count, x: h.x, y: h.y, art: skill.art, runeword: skill.runeword });
}

/** 틱마다 소환물을 움직이고 때리게 한다 */
export function stepSummons(state) {
  if (!state.summons.length) return;
  for (const s of [...state.summons]) {
    if (s.dead || !state.summons.includes(s)) continue;
    s.prevX = s.x;
    s.prevY = s.y;
    s.leftMs -= TICK_MS;
    s.swingMs -= TICK_MS;
    s.pullCdMs -= TICK_MS;
    if (s.leftMs <= 0) {
      s.dead = true;
      state.events.push({ type: 'summonEnd', uid: s.uid, kind: s.kind, x: s.x, y: s.y });
      continue;
    }
    if (s.kind === 'clone') stepClone(state, s);
    else stepSaw(state, s);
  }
  state.summons = state.summons.filter((s) => !s.dead);
}

function stepClone(state, s) {
  const h = state.hero;
  s.angle += DT * 1.6;
  s.nextHitMs -= TICK_MS;
  if (s.nextHitMs > 0) {
    // 쉬는 동안은 영웅 둘레 제자리로 미끄러져 돌아온다
    const ix = h.x + Math.cos(s.angle) * 0.9;
    const iy = h.y + Math.sin(s.angle) * 0.9;
    const step = Math.min(len(ix - s.x, iy - s.y), 9 * DT);
    const [nx, ny] = norm(ix - s.x, iy - s.y);
    s.x += nx * step;
    s.y += ny * step;
    return;
  }
  s.nextHitMs = s.hitEveryMs;
  const m = nearestMonster(state, h.x, h.y, s.seekRadius);
  let tile = null;
  if (!m) {
    const mt = state.miningTarget;
    tile = mt && len(mt.tx - h.x, mt.ty - h.y) <= s.seekRadius ? { x: mt.tx, y: mt.ty } : nearestExposedTile(state, h.x, h.y, s.seekRadius);
  }
  if (!m && !tile) return;
  const tx = m ? m.x : tile.x;
  const ty = m ? m.y : tile.y;
  // 대상 바로 옆으로 붙어서 친다 (환영이라 벽은 무시)
  const [ox, oy] = norm(s.x - tx, s.y - ty);
  s.x = tx + (ox || 1) * 0.7;
  s.y = ty + oy * 0.7;
  s.facing = tx >= s.x ? 1 : -1;
  s.swingMs = 160;
  state.events.push({ type: 'summonHit', uid: s.uid, kind: 'clone', x: s.x, y: s.y, tx, ty, trail: !!s.trail, art: s.art });
  if (m) {
    state._hitMonster(m, s.damage, s.x, s.y, { element: s.element, src: s.src });
    if (s.seeker) fireSeeker(state, s, m);
  } else state._hitTile(tile.x, tile.y, s.blockDamage, s.src);
  maybePull(state, s, tx, ty);
}

/** 유령 검무: 분신이 친 뒤 둘레 다른 적에게 유도 검기. 검기는 영웅에게 돌아오며 한 번 더 친다 */
function fireSeeker(state, s, from) {
  const target = nearestMonster(state, from.x, from.y, 3.5, new Set([from])) ?? (from.dead ? null : from);
  if (!target) return;
  state._spawnHeroProjectile({
    x: s.x, y: s.y, angle: Math.atan2(target.y - s.y, target.x - s.x), speed: 9, range: 5,
    damage: s.damage * 0.6, blockDamage: 0, pierce: 0, explodeRadius: 0, chain: 0, element: s.element,
    gemId: 'phantomBlade', radius: 0.3, homing: target, boomerang: 0.8, src: s.src, ghost: true,
  });
}

function stepSaw(state, s) {
  const h = state.hero;
  s.angle += s.spinSpeed * DT * s.dir;
  s.x = h.x + Math.cos(s.angle) * s.ringR;
  s.y = h.y + Math.sin(s.angle) * s.ringR;
  s.nextHitMs -= TICK_MS;
  if (s.nextHitMs > 0) return;
  s.nextHitMs = s.hitEveryMs;
  let hit = false;
  for (const m of [...state.monsters]) {
    if (m.dead || len(m.x - s.x, m.y - s.y) > 0.55 + m.radius) continue;
    hit = true;
    state._hitMonster(m, s.damage, h.x, h.y, { element: s.element, src: s.src });
    if (s.knockback && !m.dead && !m.boss && !m.def.stationary) {
      const [kx, ky] = norm(m.x - h.x, m.y - h.y);
      state._moveCircle(m, kx * s.knockback, ky * s.knockback, m.def.phase);
    }
  }
  const tx = Math.round(s.x);
  const ty = Math.round(s.y);
  if (state.map.isBreakable(tx, ty)) {
    hit = true;
    state._hitTile(tx, ty, s.blockDamage, s.src);
  }
  if (hit) {
    state.events.push({ type: 'summonHit', uid: s.uid, kind: 'saw', x: s.x, y: s.y, tx: s.x, ty: s.y, art: s.art });
    maybePull(state, s, s.x, s.y);
  }
}

/** 소환물의 흡인 소용돌이는 1초에 한 번만 (계속 붙잡아 두지 않게) */
function maybePull(state, s, x, y) {
  const pull = s.src?.pull;
  if (!pull || s.pullCdMs > 0) return;
  s.pullCdMs = 1000;
  pullAround(state, x, y, pull);
}

// ── 흡인 소용돌이 · 파쇄 충격 ─────────────────────────

/**
 * (x, y) 둘레 radius칸 안 몬스터를 가운데로 끌어당기고 느리게 한다. 보스와 움직이지 않는 것은 끌리지 않는다
 * @param pull { radius, slowMul, slowMs, strength(최대 이동 칸, 기본 1) }
 */
export function pullAround(state, x, y, pull) {
  const strength = pull.strength ?? 1;
  let n = 0;
  for (const m of state.monsters) {
    if (m.dead) continue;
    const d = len(m.x - x, m.y - y);
    if (d > pull.radius + m.radius) continue;
    n += 1;
    if (pull.slowMs) {
      m.slowMul = Math.min(m.slowMul ?? 1, pull.slowMul);
      m.slowMs = Math.max(m.slowMs ?? 0, pull.slowMs);
    }
    if (m.boss || m.def.stationary || d < 0.4) continue;
    const [nx, ny] = norm(x - m.x, y - m.y);
    const step = Math.min(d - 0.35, strength);
    state._moveCircle(m, nx * step, ny * step, m.def.phase);
  }
  if (n) state.events.push({ type: 'vortex', x, y, radius: pull.radius, count: n });
  return n;
}

/** 파쇄 충격: 한 방에 쓰러뜨린 자리에서 둘레 폭발 (이 폭발로 쓰러진 것은 다시 터지지 않는다) */
export function shatterAt(state, x, y, src, baseDamage, baseMine) {
  const sh = src.shatter;
  state.events.push({ type: 'shatter', x, y, radius: sh.radius, element: src.element });
  const hit = { element: src.element, src, noShatter: true };
  for (const m of [...state.monsters]) {
    if (!m.dead && len(m.x - x, m.y - y) <= sh.radius + m.radius) state._hitMonster(m, baseDamage * sh.damage, x, y, hit);
  }
  state._hitTilesWhere(x, y, sh.radius, (tx, ty) => tx !== x || ty !== y, baseMine * sh.mine, { ...src, shatter: null });
}

// ── 점멸 난타 ─────────────────────────────────────────

/** 부술 수 없는 벽을 지나지 않고 (x0, y0)에서 (x1, y1)로 건너뛸 수 있는지 */
export function clearFlightPath(state, x0, y0, x1, y1) {
  const d = len(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(d / 0.2));
  for (let i = 1; i <= steps; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / steps);
    const y = Math.round(y0 + ((y1 - y0) * i) / steps);
    if (!state.map.inside(x, y)) return false;
    if (state.map.isSolid(x, y) && !state.map.isBreakable(x, y)) return false;
  }
  return true;
}

/** 보스방·관문 규칙: 닫힌 보스방 안과 밖을 건너뛰지 않는다 */
function sameRegion(state, y0, y1) {
  if (state.map.isDimension) return true;
  const a = arenaOf(Math.floor(y0));
  const b = arenaOf(Math.floor(y1));
  if (a === b) return true;
  const gate = a ?? b;
  return state.map.openGates.has(gate);
}

/** 영웅이 (x, y)에 서도 되는지: 막힌 타일과 겹치지 않고, 건너가는 길에 부술 수 없는 벽이 없다 */
function canLand(state, x, y) {
  const h = state.hero;
  if (y < 0 || x < 0 || x > state.map.width - 1) return false;
  if (state._hitsSolid(x, y, h.radius)) return false;
  return sameRegion(state, h.y, y) && clearFlightPath(state, h.x, h.y, x, y);
}

/** 몬스터 옆 빈자리 중 영웅에게 가장 가까운 곳 */
function landingNear(state, m) {
  const h = state.hero;
  const dist = m.radius + h.radius + 0.06;
  const base = Math.atan2(h.y - m.y, h.x - m.x);
  for (const k of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const a = base + (k * Math.PI) / 4;
    const x = m.x + Math.cos(a) * dist;
    const y = m.y + Math.sin(a) * dist;
    if (canLand(state, x, y)) return { x, y };
  }
  return null;
}

/** 부서지지 않은 암반 옆 빈칸 중 영웅에게 가장 가까운 칸 */
function landingBesideTile(state, tx, ty) {
  const h = state.hero;
  const spots = NEIGHBORS.map(([dx, dy]) => ({ x: tx + dx, y: ty + dy }))
    .filter((p) => canLand(state, p.x, p.y))
    .sort((a, b) => len(a.x - h.x, a.y - h.y) - len(b.x - h.x, b.y - h.y));
  return spots[0] ?? null;
}

/**
 * 점멸 난타. 한 번 시전에 최대 1 + chains번 (chains는 이미 상한 12로 잘려 있다)
 * 반환: 이번 시전 상태 { hits } (연쇄는 pending으로 이어진다)
 */
export function castFlicker(state, skill, mul) {
  // nextAt: 연쇄 예정 시각. 틱(50ms)에 맞춰 밀리지 않도록 예정 시각에서 chainGapMs씩 더해 평균 간격을 지킨다
  const ctx = { hits: 0, maxHits: 1 + skill.chains, visited: new Set(), nextAt: state.timeMs };
  const strike = () => {
    if (state.outcome) return;
    const h = state.hero;
    for (let tries = 0; tries < 6; tries++) {
      const m = nearestMonster(state, h.x, h.y, skill.seekRadius, ctx.visited);
      const tile = m ? null : nearestExposedTile(state, h.x, h.y, skill.seekRadius, (x, y) => !ctx.visited.has(`${x},${y}`) && sameRegion(state, h.y, y));
      if (!m && !tile) break;
      const fromX = h.x;
      const fromY = h.y;
      let oneShot = false;
      if (m) {
        ctx.visited.add(m);
        const spot = landingNear(state, m);
        if (!spot) continue;
        warpHero(state, spot.x, spot.y);
        const r = state._hitMonster(m, skill.damage * mul, h.x, h.y, { element: skill.element, src: skill });
        oneShot = !!r?.killed;
        state.events.push({ type: 'flicker', fromX, fromY, x: h.x, y: h.y, tx: m.x, ty: m.y, n: ctx.hits + 1, art: skill.art });
      } else {
        ctx.visited.add(`${tile.x},${tile.y}`);
        if (!clearFlightPath(state, fromX, fromY, tile.x, tile.y)) continue;
        const r = state._hitTile(tile.x, tile.y, skill.blockDamage * mul, skill);
        oneShot = !!r?.broken;
        const spot = oneShot && canLand(state, tile.x, tile.y) ? { x: tile.x, y: tile.y } : landingBesideTile(state, tile.x, tile.y);
        if (spot) warpHero(state, spot.x, spot.y);
        state.events.push({ type: 'flicker', fromX, fromY, x: h.x, y: h.y, tx: tile.x, ty: tile.y, n: ctx.hits + 1, art: skill.art });
      }
      ctx.hits += 1;
      if (skill.haste) addHaste(state, skill.haste);
      if (oneShot && ctx.hits < ctx.maxHits) {
        ctx.nextAt = Math.max(ctx.nextAt + skill.chainGapMs, state.timeMs + 1);
        state.pending.push({ atMs: ctx.nextAt, run: strike });
      }
      return;
    }
    if (!ctx.hits) state.events.push({ type: 'flickerMiss', x: h.x, y: h.y });
  };
  strike();
  return ctx;
}

/** 영웅을 순간이동시킨다. 잠깐 무적이고, 시야와 깊이 기록을 새로 한다 */
function warpHero(state, x, y) {
  const h = state.hero;
  h.x = x;
  h.y = y;
  h.invulnMs = Math.max(h.invulnMs, 160);
  state._afterMove();
}

/** 섬광 쇄도 가속 중첩 */
export function addHaste(state, haste) {
  const h = state.hero;
  h.haste.stacks = Math.min(haste.max, h.haste.stacks + 1);
  h.haste.ms = haste.ms;
  h.haste.per = haste.stack;
}

// ── 연쇄 번개 ─────────────────────────────────────────

/**
 * 연쇄 번개. 볼트마다 첫 대상(적 → 특수 광맥 → 조준선 끝)에서 시작해 chains번 더 튄다.
 * 볼트 수 = 투사체 수(대마법사 +1), 노바면 360° 방향 6갈래 이상
 */
export function castLightning(state, skill, mul, angle) {
  const h = state.hero;
  const bolts = skill.nova ? Math.max(skill.nova, skill.nova + skill.projectiles - 1) : skill.projectiles;
  const dmg = skill.damage * mul * (skill.nova ? skill.novaDamage : 1);
  const mine = skill.blockDamage * mul * (skill.nova ? skill.novaDamage : 1);
  const hitSet = new Set();
  const tileSet = new Set();
  for (let b = 0; b < bolts; b++) {
    const dir = skill.nova ? angle + (b / bolts) * Math.PI * 2 : angle + (b - (bolts - 1) / 2) * 0.35;
    const points = [{ x: h.x, y: h.y }];
    let cur = firstBoltTarget(state, skill, dir, hitSet, tileSet);
    let last = null;
    for (let c = 0; cur && c <= skill.chains; c++) {
      points.push({ x: cur.x, y: cur.y });
      if (cur.monster) {
        hitSet.add(cur.monster);
        state._hitMonster(cur.monster, dmg * (c ? 0.9 * skill.chainPower : 1), points[points.length - 2].x, points[points.length - 2].y, {
          element: skill.element, src: skill, shock: skill.shock, ...(cur.monster.def.immortal && !c ? { stack: { count: skill.chains } } : {}),
        });
      } else {
        tileSet.add(`${cur.x},${cur.y}`);
        state._hitTile(cur.x, cur.y, mine, skill);
      }
      last = cur;
      cur = nextBoltTarget(state, skill, cur, hitSet, tileSet);
    }
    if (points.length === 1) {
      // 아무것도 없으면 조준선 끝에 번개가 떨어진다
      points.push({ x: h.x + Math.cos(dir) * skill.range * 0.6, y: h.y + Math.sin(dir) * skill.range * 0.6 });
    }
    state.events.push({ type: 'lightning', points, element: skill.element, runeword: skill.runeword });
    if (last && skill.finalStrike) {
      state._explode(last.x, last.y, skill.finalStrike.radius, dmg * skill.finalStrike.damage / 0.7, mine, skill.element, null, skill);
      state.events.push({ type: 'thunderStrike', x: last.x, y: last.y, radius: skill.finalStrike.radius });
    }
  }
}

function firstBoltTarget(state, skill, dir, hitSet, tileSet) {
  const h = state.hero;
  // 조준 방향 ±70° 안을 먼저, 없으면 사거리 안 아무 적
  let best = null;
  let bestD = Infinity;
  for (const m of state.monsters) {
    if (m.dead || hitSet.has(m)) continue;
    const d = len(m.x - h.x, m.y - h.y) - m.radius;
    if (d > skill.range || state.map.fogAt(Math.round(m.x), Math.round(m.y)) !== FOG.VISIBLE) continue;
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(m.y - h.y, m.x - h.x) - dir), Math.cos(Math.atan2(m.y - h.y, m.x - h.x) - dir)));
    const score = d + (off > 1.22 ? 100 : 0);
    if (score < bestD) {
      best = m;
      bestD = score;
    }
  }
  if (best) return { monster: best, x: best.x, y: best.y };
  const vein = nearestVein(state, h.x, h.y, skill.range, tileSet);
  return vein;
}

function nextBoltTarget(state, skill, from, hitSet, tileSet) {
  const m = nearestMonster(state, from.x, from.y, skill.hopRange, hitSet);
  if (m) return { monster: m, x: m.x, y: m.y };
  return nearestVein(state, from.x, from.y, skill.hopRange, tileSet);
}

function nearestVein(state, cx, cy, radius, tileSet) {
  const t = nearestExposedTile(state, cx, cy, radius, (x, y) => isVein(state, x, y) && !tileSet.has(`${x},${y}`));
  return t ? { x: t.x, y: t.y, tile: true } : null;
}

// ── 운석 낙하 · 화염 장판 ─────────────────────────────

/** 운석이 떨어질 곳: 조준 방향 사거리 안 가장 가까운 적, 없으면 조준선 위 4칸 */
export function meteorSpot(state, skill, angle) {
  const h = state.hero;
  let best = null;
  let bestD = Infinity;
  for (const m of state.monsters) {
    if (m.dead) continue;
    const d = len(m.x - h.x, m.y - h.y);
    if (d > skill.range || state.map.fogAt(Math.round(m.x), Math.round(m.y)) !== FOG.VISIBLE) continue;
    const a = Math.atan2(m.y - h.y, m.x - h.x);
    if (Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle))) > 0.8) continue;
    if (d < bestD) {
      best = m;
      bestD = d;
    }
  }
  if (best) return { x: best.x, y: best.y };
  const reach = Math.min(4, skill.range);
  return { x: h.x + Math.cos(angle) * reach, y: Math.max(0, h.y + Math.sin(angle) * reach) };
}

/** 운석 낙하: 예고 → delayMs 뒤 강타 → 화염 장판. 투사체 수가 늘면 둘레에 한 개씩 더 떨어진다 */
export function castMeteor(state, skill, mul, angle) {
  const main = meteorSpot(state, skill, angle);
  const n = Math.max(1, skill.projectiles);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const spot = i === 0 ? main : { x: main.x + Math.cos(a) * skill.radius * 0.9, y: Math.max(0, main.y + Math.sin(a) * skill.radius * 0.9) };
    state.events.push({ type: 'meteorWarn', x: spot.x, y: spot.y, radius: skill.radius, delayMs: skill.delayMs, runeword: skill.runeword });
    const warnUntil = state.timeMs + skill.delayMs;
    if (skill.warnPullRadius) {
      // 종말의 운석: 예고 동안 틱마다 세게 빨아들인다
      for (let t = TICK_MS; t < skill.delayMs; t += TICK_MS) {
        state.pending.push({ atMs: state.timeMs + t, run: () => pullAround(state, spot.x, spot.y, { radius: skill.warnPullRadius, slowMul: 0.6, slowMs: 600, strength: 0.35 }) });
      }
    }
    state.pending.push({ atMs: warnUntil, run: () => meteorImpact(state, skill, mul, spot) });
  }
}

function meteorImpact(state, skill, mul, spot) {
  const dmg = skill.damage * mul;
  const mine = skill.blockDamage * mul;
  const hit = { element: skill.element, src: skill, slow: skill.slow };
  state.events.push({ type: 'meteorImpact', x: spot.x, y: spot.y, radius: skill.radius, element: skill.element, runeword: skill.runeword });
  for (const m of [...state.monsters]) {
    if (!m.dead && len(m.x - spot.x, m.y - spot.y) <= skill.radius + m.radius) state._hitMonster(m, dmg, spot.x, spot.y, { ...hit, stack: { x: spot.x, y: spot.y, radius: skill.radius } });
  }
  state._hitTilesWhere(spot.x, spot.y, skill.radius + skill.blockRadius, () => true, mine, skill);
  if (skill.explodeRadius > 0) state._explode(spot.x, spot.y, skill.radius + skill.explodeRadius, dmg, mine, skill.element, null, skill);
  if (skill.pull) pullAround(state, spot.x, spot.y, skill.pull);
  if (skill.burn) {
    state.fields.push({
      uid: state.nextUid++, kind: 'burn', x: spot.x, y: spot.y, radius: skill.radius * 0.8, leftMs: skill.burn.ms,
      tickMs: skill.burn.tickMs, nextMs: skill.burn.tickMs, damage: dmg * skill.burn.ratio, element: skill.element, src: skill,
    });
  }
}

/** 영웅 쪽 장판(운석 화염): tickMs마다 안의 몬스터에게 피해 */
export function stepFields(state) {
  if (!state.fields.length) return;
  for (const f of state.fields) {
    f.leftMs -= TICK_MS;
    f.nextMs -= TICK_MS;
    if (f.nextMs > 0) continue;
    f.nextMs = f.tickMs;
    for (const m of [...state.monsters]) {
      if (!m.dead && len(m.x - f.x, m.y - f.y) <= f.radius + m.radius) state._hitMonster(m, f.damage, f.x, f.y, { element: f.element, src: f.src, pet: f.pet, noShatter: true, dot: true, stack: { x: f.x, y: f.y, radius: f.radius } });
    }
  }
  state.fields = state.fields.filter((f) => f.leftMs > 0);
}
