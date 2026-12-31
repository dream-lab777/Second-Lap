// 심연 Act 보스·히든 보스의 패턴 선택과 2페이즈 (MVP 6G). AbyssState가 매 틱 stepBoss를 부른다.
// 패턴 종류와 수치는 data/abyssMonsters.js에만 두고, 여기에는 id → 하는 일(PATTERNS)만 둔다.
// state.pending(예고 뒤 판정)·hazards(장판)·projectiles(탄)는 AbyssState의 것을 그대로 쓴다
import { touchEmber } from './abyssTraits.js';
import { pickWeighted } from '../rng.js';
import { TICK_MS } from '../../data/balance.js';
import { ABYSS_BOSS_RULES, ABYSS_MONSTERS, ABYSS_MIRROR_CRYSTAL } from '../../data/abyssMonsters.js';
import { arenaOf } from './AbyssMap.js';

const DT = TICK_MS / 1000;
const RAD = Math.PI / 180;
const len = (x, y) => Math.hypot(x, y);
const lerp = (a, b, t) => a + (b - a) * t;

// ── 판정 도우미 ───────────────────────────────────────

/** 점 (px, py)와 선분 사이 거리 */
export function segmentDistance(px, py, { x, y, tx, ty }) {
  const dx = tx - x;
  const dy = ty - y;
  const t = Math.max(0, Math.min(1, ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy || 1)));
  return len(px - (x + dx * t), py - (y + dy * t));
}

/** 도넛 폭발: 안쪽 원(안전지대)과 바깥은 맞지 않는다 */
export const inRing = (px, py, { x, y, inner, outer }) => {
  const d = len(px - x, py - y);
  return d >= inner && d <= outer;
};

// ── 패턴 선택기 ───────────────────────────────────────

/** 영웅이 가까울수록(0) near, 멀수록(1) far 가중치에 가까워진다 */
export function patternWeight({ near, far }, dist) {
  const { nearDist, farDist } = ABYSS_BOSS_RULES;
  const t = Math.max(0, Math.min(1, (dist - nearDist) / (farDist - nearDist)));
  return lerp(near, far, t);
}

/**
 * 다음 패턴 id. 직전 패턴은 고르지 않고(그것뿐일 때만 예외), 거리 가중치로 뽑는다.
 * @param patterns { id: { near, far, phase2Only? } }  @param can 지금 쓸 수 있는지 (예: 연결 빔은 수정 2개 필요)
 */
export function pickPattern(patterns, { last = null, dist, phase2 = false, rng, can = () => true }) {
  const usable = Object.keys(patterns).filter((id) => (phase2 || !patterns[id].phase2Only) && can(id));
  const fresh = usable.filter((id) => id !== last);
  const pool = fresh.length ? fresh : usable;
  if (!pool.length) return null;
  return pool[pickWeighted(pool.map((id) => patternWeight(patterns[id], dist)), rng)];
}

/** 패턴 수치. 2페이즈면 phase2 변형을 덮어쓴다 */
export function patternParams(m, id) {
  const { phase2, ...base } = m.def[id];
  return m.phase2 ? { ...base, ...phase2 } : base;
}

// ── 매 틱 ─────────────────────────────────────────────

/** 보스를 처음 놓을 때의 패턴 상태 */
export function bossFields(def) {
  const S = ABYSS_BOSS_RULES.firstDelay;
  return {
    phase2: false, lastPattern: null, busyMs: 0, patternMs: def.patternGapMs * S, turnSign: 1, barrageAngle: 0, leap: null, pull: null,
    timers: Object.fromEntries(['summon', 'mirrors'].filter((k) => def[k]).map((k) => [k, def[k].everyMs * (k === 'mirrors' ? S : 1)])),
  };
}

/** 보스 한 틱: 2페이즈 전환 → 도약·흡인 진행 → 소환 → 다음 패턴. m.busyMs > 0이면 자리에 멈춰 있다 */
export function stepBoss(s, m, dist) {
  if (!m.phase2 && m.hp <= m.maxHp * ABYSS_BOSS_RULES.phase2At) enterPhase2(s, m);
  stepLeap(m);
  stepPull(s, m);
  for (const k of Object.keys(m.timers)) m.timers[k] -= TICK_MS;
  if (m.busyMs > 0) {
    m.busyMs = Math.max(0, m.busyMs - TICK_MS);
    return;
  }
  for (const k of Object.keys(m.timers)) {
    if (m.timers[k] > 0) continue;
    m.timers[k] = m.def[k].everyMs * cooldownMul(m);
    if (k === 'summon') summonAdds(s, m);
    else raiseMirrors(s, m);
  }
  m.patternMs -= TICK_MS;
  if (m.patternMs > 0) return;
  const id = pickPattern(m.def.patterns, { last: m.lastPattern, dist, phase2: m.phase2, rng: s.rng, can: (p) => PATTERNS[p].can?.(s, m) ?? true });
  if (id) startPattern(s, m, id);
}

/** 패턴 하나를 시작한다. 다음 패턴까지의 간격은 이 패턴이 끝난 뒤부터 센다 */
export function startPattern(s, m, id) {
  m.lastPattern = id;
  m.patternMs = m.def.patternGapMs * cooldownMul(m);
  s.events.push({ type: 'bossPattern', id, bossId: m.id, phase2: m.phase2, x: m.x, y: m.y });
  PATTERNS[id].run(s, m, patternParams(m, id));
}

/**
 * 6J 몰아치기 저항: 보스가 실제로 받을 피해. 최근 windowSec초의 피해 속도 r(최대 체력 비율/초)이 freeRate(F)를 넘으면
 * 받는 비율 = (F / r) × (1 + ln(r / F)). r은 줄이기 전 피해로 재고, 시간이 지나면 저절로 풀린다
 */
export function resistBurst(m, amount, timeMs) {
  const { windowSec, freeRate } = ABYSS_BOSS_RULES.burstResist;
  const decay = Math.exp(-(timeMs - (m.heatAt ?? timeMs)) / (windowSec * 1000));
  m.heat = (m.heat ?? 0) * decay + amount / m.maxHp;
  m.heatAt = timeMs;
  const over = m.heat / windowSec / freeRate;
  return over <= 1 ? amount : (amount * (1 + Math.log(over))) / over;
}

/** 2페이즈면 공격 쿨타임 -15% */
export const cooldownMul = (m) => (m.phase2 ? ABYSS_BOSS_RULES.phase2CooldownMul : 1);

function enterPhase2(s, m) {
  m.phase2 = true;
  m.busyMs = Math.max(m.busyMs, ABYSS_BOSS_RULES.roarMs);
  m.patternMs = Math.min(m.patternMs, m.def.patternGapMs * ABYSS_BOSS_RULES.phase2FirstDelay);
  s.events.push({ type: 'bossPhase2', id: m.id, uid: m.uid, name: m.def.name, x: m.x, y: m.y, ms: ABYSS_BOSS_RULES.roarMs });
}

/** ms 뒤에 run. 그 사이 보스가 죽으면 취소된다 */
function after(s, m, ms, run) {
  s.pending.push({ atMs: s.timeMs + ms, run: () => { if (!m.dead) run(); } });
}

const hold = (m, ms) => { m.busyMs = Math.max(m.busyMs, ms); };
const aimAt = (s, m) => Math.atan2(s.hero.y - m.y, s.hero.x - m.x);

/** 예고 원 → 강타 */
function circleStrike(s, m, x, y, { radius, telegraphMs, damageMul }, onHit = null) {
  s.events.push({ type: 'bossTelegraph', x, y, radius, ms: telegraphMs });
  after(s, m, telegraphMs, () => {
    onHit?.();
    s.events.push({ type: 'bossSlam', x, y, radius });
    if (len(s.hero.x - x, s.hero.y - y) <= radius) s._hurtHero(m.damage * damageMul, x, y, undefined, 'blast');
  });
}

/** (x, y)로 가는 길에서 보스가 설 수 있는 가장 먼 자리. Act 보스는 보스방을 벗어나지 않는다 */
function landingSpot(s, m, x, y) {
  for (let t = 1; t > 0; t -= 0.05) {
    const px = lerp(m.x, x, t);
    const py = lerp(m.y, y, t);
    if (!s._hitsSolid(px, py, m.radius) && (m.hidden || arenaOf(Math.round(py)) !== null)) return { x: px, y: py };
  }
  return { x: m.x, y: m.y };
}

function stepLeap(m) {
  const L = m.leap;
  if (!L) return;
  L.waitMs -= TICK_MS;
  if (L.waitMs > 0) return;
  L.t = Math.min(1, L.t + TICK_MS / L.airMs);
  m.x = lerp(L.fromX, L.x, L.t);
  m.y = lerp(L.fromY, L.y, L.t);
  if (L.t >= 1) m.leap = null;
}

/** 중력 흡인: 반경 안의 영웅을 보스 쪽으로 끌어당긴다 (벽은 통과하지 않는다) */
function stepPull(s, m) {
  const P = m.pull;
  if (!P) return;
  const h = s.hero;
  const d = len(m.x - h.x, m.y - h.y);
  const step = Math.min(P.speed * DT, Math.max(0, d - P.stopAt));
  if (d <= P.radius && step > 0) s._moveCircle(h, ((m.x - h.x) / d) * step, ((m.y - h.y) / d) * step, false);
  if ((P.leftMs -= TICK_MS) <= 0) m.pull = null;
}

// ── 소환 ──────────────────────────────────────────────

function summonAdds(s, m) {
  const { adds, count } = m.def.summon;
  for (let i = 0; i < count; i++) {
    const def = ABYSS_MONSTERS[adds[Math.floor(s.rng() * adds.length)]];
    const a = (i / count) * Math.PI * 2 + s.rng();
    const x = Math.round(m.x + Math.cos(a) * 2);
    const y = Math.round(m.y + Math.sin(a) * 2);
    if (s.map.isSolid(x, y)) continue;
    const add = s._addMonster(def, x, y, { awake: true });
    s.events.push({ type: 'summon', uid: add.uid, x, y });
  }
}

const livingMirrors = (s) => s.monsters.filter((o) => o.def.stationary && !o.dead);

/** 반사 수정을 count개까지 채운다. 이미 있는 수정의 반대편에 세워 연결 빔이 방을 가로지르게 한다 */
function raiseMirrors(s, m) {
  const M = m.def.mirrors;
  const alive = livingMirrors(s);
  const base = alive.length ? Math.atan2(alive[0].y - m.y, alive[0].x - m.x) + Math.PI : s.rng() * Math.PI * 2;
  for (let i = alive.length, n = 0; i < M.count; i++, n++) {
    const a = base + (n * Math.PI * 2) / M.count;
    const x = Math.round(m.x + Math.cos(a) * M.distance);
    const y = Math.round(m.y + Math.sin(a) * M.distance);
    if (s.map.isSolid(x, y)) continue;
    const C = ABYSS_MIRROR_CRYSTAL;
    const add = s._addMonster(C, x, y, { awake: true, hp: M.hp, maxHp: M.hp, damage: m.damage * C.damageMul, exp: C.exp, attackCdMs: 1200 });
    s.events.push({ type: 'summon', uid: add.uid, x, y, mirror: true });
  }
}

// ── 패턴 ──────────────────────────────────────────────

/** 각도 부채꼴로 탄 count발 */
function fan(s, m, aim, V, extra = {}) {
  for (let i = 0; i < V.count; i++) {
    s._monsterShot(m, aim + (i - (V.count - 1) / 2) * V.spreadDeg * RAD, {
      speed: V.speed, range: V.range, damage: m.damage * V.damageMul, id: V.id, ...extra,
    });
  }
  s.events.push({ type: 'bossVolley', id: m.id, x: m.x, y: m.y });
}

/** 보스를 지나는 선 여러 개. offset 0이면 +, 45°면 X */
function crossLines(m, length, offset) {
  return [0, 1].map((k) => {
    const a = offset + (k * Math.PI) / 2;
    const dx = Math.cos(a) * length;
    const dy = Math.sin(a) * length;
    return { x: m.x - dx, y: m.y - dy, tx: m.x + dx, ty: m.y + dy };
  });
}

function laser(s, m, lines, { width, damageMul }, ms) {
  s.events.push({ type: 'bossWarn', shape: 'lines', lines, width, ms });
  after(s, m, ms, () => {
    s.events.push({ type: 'bossLaser', lines, width });
    if (lines.some((l) => segmentDistance(s.hero.x, s.hero.y, l) <= width / 2 + s.hero.radius * 0.5)) s._hurtHero(m.damage * damageMul, m.x, m.y);
  });
}

function chargeOnce(s, m, C, n) {
  const a = aimAt(s, m) + (n % 2 ? -1 : 1) * C.zigzagDeg * RAD;
  const dx = Math.cos(a) * C.length;
  const dy = Math.sin(a) * C.length;
  s.events.push({ type: 'chargeTelegraph', x: m.x, y: m.y, tx: m.x + dx, ty: m.y + dy, width: C.width, ms: C.telegraphMs });
  hold(m, C.telegraphMs + TICK_MS);
  after(s, m, C.telegraphMs, () => {
    const from = { x: m.x, y: m.y };
    s._moveCircle(m, dx, dy, false);
    const path = { ...from, tx: m.x, ty: m.y };
    s.events.push({ type: 'bossCharge', ...path });
    if (segmentDistance(s.hero.x, s.hero.y, path) <= C.width / 2 + s.hero.radius) s._hurtHero(m.damage * C.damageMul, from.x, from.y);
    if (C.trail) {
      const T = C.trail;
      s.hazards.push({ kind: 'trail', ...path, width: T.width, leftMs: T.durationMs, tickMs: T.tickMs, nextMs: T.tickMs, damage: m.damage * T.damageMul });
      s.events.push({ type: 'fireTrail', ...path, ms: T.durationMs });
    }
    if (n + 1 < C.count) chargeOnce(s, m, C, n + 1);
  });
}

function leapOnce(s, m, L, n) {
  const { x, y } = s.hero;
  const to = len(x - m.x, y - m.y) <= L.maxDistance ? landingSpot(s, m, x, y) : { x: m.x, y: m.y };
  m.leap = { fromX: m.x, fromY: m.y, x: to.x, y: to.y, waitMs: L.telegraphMs - L.airMs, airMs: L.airMs, t: 0 };
  hold(m, L.telegraphMs + TICK_MS);
  circleStrike(s, m, x, y, L);
  if (n + 1 < L.count) after(s, m, L.telegraphMs, () => leapOnce(s, m, L, n + 1));
}

/** 낙석 자리: 하나는 영웅 발밑, 나머지는 둘레에 서로 떨어뜨려 무작위로 */
function rockSpots(s, R) {
  const [lo, hi] = R.count;
  const want = lo + Math.floor(s.rng() * (hi - lo + 1));
  const spots = [{ x: s.hero.x, y: s.hero.y }];
  let gap = R.minGap;
  for (let tries = 0; spots.length < want && tries < 200; tries++) {
    if (tries && tries % 40 === 0) gap *= 0.7; // 좁은 곳에서는 간격을 줄여 개수를 채운다
    const a = s.rng() * Math.PI * 2;
    const d = Math.sqrt(s.rng()) * R.spread;
    const x = s.hero.x + Math.cos(a) * d;
    const y = s.hero.y + Math.sin(a) * d;
    if (s.map.isSolid(Math.round(x), Math.round(y)) || spots.some((p) => len(p.x - x, p.y - y) < gap)) continue;
    spots.push({ x, y });
  }
  return spots;
}

/** 영웅이 바라보는 쪽의 반대편(등 뒤) 빈칸. 막혀 있으면 좌우로 돌아가며 찾는다 */
function spotBehindHero(s, m, dist) {
  const h = s.hero;
  const [fx, fy] = s.aimDir;
  const back = Math.atan2(-fy, -fx);
  for (const turn of [0, 30, -30, 60, -60, 90, -90, 135, -135, 180]) {
    const x = h.x + Math.cos(back + turn * RAD) * dist;
    const y = h.y + Math.sin(back + turn * RAD) * dist;
    if (!s._hitsSolid(x, y, m.radius)) return { x, y };
  }
  return null;
}

/** id → { run(state, boss, 수치), can?(state, boss) } */
export const PATTERNS = {
  slam: { run: (s, m, P) => circleStrike(s, m, s.hero.x, s.hero.y, P) },

  // ── Act 1 동굴 군주 ──
  leapSlam: { run: (s, m, L) => leapOnce(s, m, L, 0) },
  webField: {
    run: (s, m, W) => {
      const h = s.hero;
      const base = s.rng() * Math.PI * 2;
      for (let i = 0; i < W.count; i++) {
        const a = base + (i / W.count) * Math.PI * 2;
        const d = lerp(W.spread[0], W.spread[1], s.rng());
        const x = h.x + Math.cos(a) * d;
        const y = h.y + Math.sin(a) * d;
        s.events.push({ type: 'bossWarn', shape: 'web', x, y, radius: W.radius, ms: W.telegraphMs });
        after(s, m, W.telegraphMs, () => {
          s.hazards.push({ kind: 'web', x, y, radius: W.radius, leftMs: W.durationMs, slowMul: W.slowMul });
          s.events.push({ type: 'webZone', x, y, radius: W.radius, ms: W.durationMs });
        });
      }
    },
  },
  venomFan: {
    run: (s, m, V) => {
      const angle = aimAt(s, m);
      s.events.push({ type: 'bossWarn', shape: 'cone', x: m.x, y: m.y, angle, spreadDeg: V.spreadDeg * V.count, length: V.range * 0.6, ms: V.telegraphMs });
      hold(m, V.telegraphMs + TICK_MS);
      after(s, m, V.telegraphMs, () => fan(s, m, angle, V, { element: 'earth' }));
    },
  },

  // ── Act 2 수정 여왕 ──
  crystalCross: {
    run: (s, m, C) => {
      hold(m, C.telegraphMs + (C.diagonal ? C.diagonalMs : 0) + TICK_MS);
      laser(s, m, crossLines(m, C.length, 0), C, C.telegraphMs);
      if (C.diagonal) after(s, m, C.telegraphMs, () => laser(s, m, crossLines(m, C.length, Math.PI / 4), C, C.diagonalMs));
    },
  },
  homingShards: {
    run: (s, m, H) => {
      hold(m, H.telegraphMs + TICK_MS);
      s.events.push({ type: 'bossWarn', shape: 'gather', x: m.x, y: m.y, radius: m.radius + 0.8, ms: H.telegraphMs });
      after(s, m, H.telegraphMs, () => fan(s, m, aimAt(s, m), H, { element: 'crystal', turn: H.turnDegPerSec * RAD, turnMs: H.homingMs }));
    },
  },
  frostRing: {
    run: (s, m, R) => {
      const ring = { x: m.x, y: m.y, inner: R.inner, outer: R.outer };
      hold(m, R.telegraphMs + TICK_MS);
      s.events.push({ type: 'bossWarn', shape: 'ring', ...ring, ms: R.telegraphMs });
      after(s, m, R.telegraphMs, () => {
        s.events.push({ type: 'ringBlast', ...ring });
        if (inRing(s.hero.x, s.hero.y, ring)) s._hurtHero(m.damage * R.damageMul, ring.x, ring.y, R.slow);
      });
    },
  },

  // ── Act 3 심연의 거신 ──
  quakeWave: {
    run: (s, m, Q) => {
      const a = aimAt(s, m);
      hold(m, Q.telegraphMs + TICK_MS);
      for (let i = 0; i < Q.steps; i++) {
        const d = Q.firstDistance + i * Q.stepDistance;
        circleStrike(s, m, m.x + Math.cos(a) * d, m.y + Math.sin(a) * d, { ...Q, telegraphMs: Q.telegraphMs + i * Q.stepMs });
      }
    },
  },
  gravityPull: {
    run: (s, m, G) => {
      m.pull = { leftMs: G.pullMs, speed: G.speed, radius: G.pullRadius, stopAt: m.radius };
      hold(m, G.pullMs + TICK_MS);
      s.events.push({ type: 'bossWarn', shape: 'pull', x: m.x, y: m.y, radius: G.pullRadius, ms: G.pullMs });
      circleStrike(s, m, m.x, m.y, { ...G, telegraphMs: G.pullMs });
    },
  },
  rockfall: {
    run: (s, m, R) => {
      for (let w = 0; w < R.waves; w++) {
        const drop = () => { for (const p of rockSpots(s, R)) circleStrike(s, m, p.x, p.y, R); };
        if (w === 0) drop();
        else after(s, m, w * R.waveGapMs, drop);
      }
    },
  },

  // ── 히든 보스 ──
  volley: { run: (s, m, V) => fan(s, m, aimAt(s, m), V) },
  shadowBlink: {
    run: (s, m, B) => {
      const { x, y } = s.hero;
      const to = spotBehindHero(s, m, B.behind);
      const from = { fromX: m.x, fromY: m.y };
      if (to) {
        m.x = m.prevX = to.x;
        m.y = m.prevY = to.y;
      }
      s.events.push({ type: 'bossBlink', uid: m.uid, ...from, x: m.x, y: m.y });
      hold(m, B.telegraphMs + TICK_MS);
      circleStrike(s, m, x, y, B);
    },
  },
  barrage: {
    run: (s, m, B) => {
      const turn = B.turnDeg * RAD * m.turnSign;
      if (B.alternate) m.turnSign *= -1;
      const burst = () => {
        m.barrageAngle += turn;
        for (let i = 0; i < B.count; i++) {
          s._monsterShot(m, m.barrageAngle + (i / B.count) * Math.PI * 2, { speed: B.speed, range: B.range, damage: m.damage * B.damageMul, element: 'crystal' });
        }
        s.events.push({ type: 'bossVolley', id: m.id, x: m.x, y: m.y });
      };
      burst();
      for (let w = 1; w < B.waves; w++) after(s, m, w * B.waveMs, burst);
    },
  },
  linkBeam: {
    can: (s) => livingMirrors(s).length >= 2,
    run: (s, m, B) => {
      const [a, b] = livingMirrors(s);
      const line = { x: a.x, y: a.y, tx: b.x, ty: b.y };
      s.events.push({ type: 'bossWarn', shape: 'lines', lines: [line], width: B.width, ms: B.telegraphMs });
      after(s, m, B.telegraphMs, () => {
        if (a.dead || b.dead) return;
        s.hazards.push({ kind: 'beam', ...line, links: [a, b], width: B.width, leftMs: B.durationMs, tickMs: B.tickMs, nextMs: 0, damage: m.damage * B.damageMul });
        s.events.push({ type: 'linkBeam', ...line, ms: B.durationMs });
      });
    },
  },
  charge: { run: (s, m, C) => chargeOnce(s, m, C, 0) },
  lava: {
    run: (s, m, L) => {
      const x = Math.round(s.hero.x);
      const y = Math.round(s.hero.y);
      s.events.push({ type: 'lavaTelegraph', x, y, size: L.size, ms: L.telegraphMs });
      after(s, m, L.telegraphMs, () => {
        s.hazards.push({ kind: 'lava', x, y, size: L.size, leftMs: L.durationMs, tickMs: L.tickMs, nextMs: 0, damage: m.damage * L.damageMul });
        s.events.push({ type: 'lavaZone', x, y, size: L.size, ms: L.durationMs });
      });
    },
  },
};

// ── 장판 ──────────────────────────────────────────────

const HAZARD_HIT = {
  ember: (h, z) => len(h.x - z.x, h.y - z.y) <= z.radius, // 7G 불꽃 전갈이 흘린 불씨
  lava: (h, z) => Math.abs(h.x - z.x) <= z.size / 2 && Math.abs(h.y - z.y) <= z.size / 2,
  web: (h, z) => len(h.x - z.x, h.y - z.y) <= z.radius,
  trail: (h, z) => segmentDistance(h.x, h.y, z) <= z.width / 2,
  beam: (h, z) => segmentDistance(h.x, h.y, z) <= z.width / 2 + h.radius * 0.5,
};

/** 용암·불길·연결 빔은 tickMs마다 피해, 거미줄은 안에 있는 동안 이동 속도만 줄인다 */
export function stepHazards(s) {
  if (!s.hazards.length) return;
  const h = s.hero;
  for (const z of s.hazards) {
    z.leftMs -= TICK_MS;
    if (z.links?.some((o) => o.dead)) z.leftMs = 0; // 수정이 깨지면 연결 빔도 끊긴다
    if (z.leftMs <= 0) continue;
    const inside = HAZARD_HIT[z.kind](h, z);
    if (z.slowMul) {
      // 더 강한 둔화가 걸려 있으면 그대로 둔다
      if (inside && (h.slowMs <= 0 || h.slowMul >= z.slowMul)) {
        h.slowMul = z.slowMul;
        h.slowMs = Math.max(h.slowMs, ABYSS_BOSS_RULES.webLingerMs);
      }
      continue;
    }
    if (z.kind === 'ember') {
      if (inside) touchEmber(s, z);
      continue;
    }
    z.nextMs -= TICK_MS;
    if (inside && z.nextMs <= 0) {
      z.nextMs = z.tickMs;
      s._hurtHero(z.damage, z.x, z.y, undefined, z.kind === 'lava' ? 'fire' : undefined);
    }
  }
  s.hazards = s.hazards.filter((z) => z.leftMs > 0);
}
