// 원정 보스 고유 패턴 (MVP 6G). GameState가 부르고, 종류와 수치는 data/monsters.js의 skills·quake·shell·sweep·reinforce.
// - quake: 자기 둘레 예고 원 → 지진 강타 (넉백 + 짧은 경직) / shell: 최대 체력 비율의 암석 껍질
// - sweep: 먹잇감 쪽 부채꼴 예고 → 레이저 / reinforce: 진드기 증원
// 토벌전에서 동력 수정이 서 있거나 그로기인 동안은 쉬고, 평상시에 order 순서로 번갈아 쓴다
import { walkDistances, tracePathToStart } from './pathfinding.js';

const angleGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** 예고 범위 안인지. cast: { shape: 'circle', x, y, radius } | { shape: 'cone', x, y, angle, halfRad, range } */
export function inCast(cast, p) {
  const dx = p.x - cast.x;
  const dy = p.y - cast.y;
  const d = Math.hypot(dx, dy);
  if (cast.shape === 'circle') return d <= cast.radius;
  return d <= cast.range && (d < 0.3 || angleGap(Math.atan2(dy, dx), cast.angle) <= cast.halfRad);
}

/** 보스 패턴 한 틱. 예고 중이라 다른 행동을 멈춰야 하면 true */
export function stepBossSkill(state, m, dtSec) {
  if (m.cast) {
    m.attacking = false;
    m.cast.left -= dtSec;
    if (m.cast.left > 1e-9) return true;
    const { cast } = m;
    m.cast = null;
    SKILLS[cast.id].land(state, m, cast);
    return true;
  }
  if (state.crystals.length || !m.prey?.alive) return false;
  m.skillLeft -= dtSec;
  if (m.skillLeft > 1e-9) return false;
  const { everySec, order } = m.def.skills;
  // 지금 쓸 수 없는 차례(껍질이 남아 있음, 증원이 가득 참)는 건너뛴다
  for (let i = 0; i < order.length; i++) {
    const id = order[m.skillIndex++ % order.length];
    if (!SKILLS[id].start(state, m, m.def[id])) continue;
    m.skillLeft = everySec;
    return !!m.cast;
  }
  return false;
}

/** 그로기에 빠지면 예고가 취소된다 */
export function cancelCast(state, m) {
  if (!m.cast) return;
  m.cast = null;
  state._events.push({ type: 'bossCastCanceled', monster: m });
}

function beginCast(state, m, id, sec, area) {
  m.cast = { id, x: m.x, y: m.y, left: sec, sec, boss: m, ...area };
  m.path = [];
  m.attacking = false;
  state._events.push({ type: 'bossCast', monster: m, cast: m.cast });
}

const SKILLS = {
  quake: {
    start(state, m, Q) {
      beginCast(state, m, 'quake', Q.telegraphSec, { shape: 'circle', radius: Q.radius + (m.def.bodyRadius ?? 0) });
      return true;
    },
    land(state, m, cast) {
      const Q = m.def.quake;
      state._events.push({ type: 'bossQuake', monsterId: m.id, x: cast.x, y: cast.y, radius: cast.radius });
      for (const u of state.units) {
        if (!u.alive || !inCast(cast, u)) continue;
        state._damageUnit(u, m.damage * Q.damageMul, m);
        if (u.alive) knockUnit(state, u, cast, Q);
      }
    },
  },
  shell: {
    start(state, m, S) {
      if (m.shell > 0) return false;
      m.shell = m.shellMax = m.maxHp * S.hpRatio;
      state._events.push({ type: 'bossShell', monster: m, x: m.x, y: m.y });
      return true;
    },
  },
  sweep: {
    start(state, m, S) {
      const { prey } = m;
      const angle = Math.atan2(prey.y - m.y, prey.x - m.x);
      beginCast(state, m, 'sweep', S.telegraphSec, { shape: 'cone', angle, halfRad: (S.angleDeg * Math.PI) / 360, range: S.range });
      return true;
    },
    land(state, m, cast) {
      const { boss, ...area } = cast;
      state._events.push({ type: 'bossSweep', monsterId: m.id, ...area });
      for (const u of state.units) if (u.alive && inCast(cast, u)) state._damageUnit(u, m.damage * m.def.sweep.damageMul, m);
    },
  },
  reinforce: {
    start(state, m, R) {
      const alive = state.monsters.filter((o) => o.alive && o.reinforcement).length;
      const count = Math.min(R.count, R.maxAlive - alive);
      if (count <= 0) return false;
      const adds = state._spawnMonsters(Array(count).fill(R.monster), m.cell.x, m.cell.y);
      for (const a of adds) a.reinforcement = true;
      state._events.push({ type: 'bossReinforce', monsterId: m.id, x: m.x, y: m.y, count });
      return true;
    },
  },
};

/** 지진에 맞은 소인: 바깥으로 밀려나고 잠깐 굳는다. 막힌 칸으로는 밀리지 않는다 */
function knockUnit(state, u, from, { knockback, stunSec }) {
  const dx = u.x - from.x;
  const dy = u.y - from.y;
  const d = Math.hypot(dx, dy) || 1;
  const x = u.x + (dx / d) * knockback;
  const y = u.y + (dy / d) * knockback;
  if (state.grid.isOpen(Math.round(x), Math.round(y))) {
    u.x = x;
    u.y = y;
    u.cell = { x: Math.round(x), y: Math.round(y) };
  }
  state._release(u);
  u.path = [];
  u.attacking = false;
  u.repathLeft = 0;
  u.stunLeft = stunSec;
}

/**
 * 암석 껍질이 피해를 먼저 받는다. 곡괭이·망치는 weapons.js의 shellDamageMul배로 깎는다.
 * @returns {{ through, absorbed }} 체력으로 넘어가는 피해와 껍질이 막은 피해 (둘 다 배율 전 기준)
 */
export function absorbShell(state, m, amount, attacker) {
  if (!(m.shell > 0)) return { through: amount, absorbed: 0 };
  const mul = attacker?.weapon?.shellDamageMul ?? 1;
  const absorbed = Math.min(amount, m.shell / mul);
  m.shell -= absorbed * mul;
  if (m.shell > 1e-6) {
    state._events.push({ type: 'bossShellHit', monster: m });
    return { through: 0, absorbed };
  }
  m.shell = 0;
  const { breakShards } = m.def.shell;
  state._events.push({ type: 'bossShellBroken', monster: m, x: m.x, y: m.y, shards: breakShards });
  state._gainShards(breakShards);
  return { through: amount - absorbed, absorbed };
}

/**
 * 집결 핑으로 대피: 예고 범위 안의 소인은 핑이 범위 밖에 있으면 예고가 끝날 때까지 핑 쪽으로 걷는다.
 * 핑이 없거나 범위 안이면 그대로 싸운다. 대피 중이면 true
 */
export function evadeCast(state, unit, dtSec) {
  if (!state.rally) return false;
  const cast = unit.evading && unit.evading.boss.cast === unit.evading ? unit.evading
    : state.monsters.find((m) => m.alive && m.cast && inCast(m.cast, unit))?.cast;
  if (!cast || inCast(cast, state.rally)) {
    unit.evading = null;
    return false;
  }
  if (unit.evading !== cast) {
    unit.evading = cast;
    unit.path = pathToRally(state, unit, cast);
  }
  if (unit.target) state._release(unit); // 길은 아래에서 다시 넣는다
  unit.foe = null;
  unit.attacking = false;
  if (!unit.path.length) unit.path = pathToRally(state, unit, cast);
  unit.walk(unit.stats.speed * dtSec, state.grid);
  return true;
}

/** 핑 칸(막혀 있으면 가장 가까운 열린 칸)까지의 길. 걸음 지도는 예고마다 한 번만 만든다 */
function pathToRally(state, unit, cast) {
  const { grid, rally } = state;
  const key = `${rally.x},${rally.y},${grid.version}`;
  if (cast.fieldKey !== key) {
    cast.fieldKey = key;
    const goal = nearestOpen(grid, rally);
    cast.field = goal && walkDistances(grid, goal.x, goal.y);
  }
  const from = grid.index(unit.cell.x, unit.cell.y);
  if (!cast.field || cast.field.dist[from] === -1) return [];
  return tracePathToStart(grid, cast.field.prev, from);
}

function nearestOpen(grid, { x, y }) {
  const cx = Math.round(x);
  const cy = Math.round(y);
  let best = null;
  let bestD = Infinity;
  for (let ty = cy - 3; ty <= cy + 3; ty++) {
    for (let tx = cx - 3; tx <= cx + 3; tx++) {
      const d = Math.hypot(tx - x, ty - y);
      if (d < bestD && grid.isOpen(tx, ty)) {
        best = { x: tx, y: ty };
        bestD = d;
      }
    }
  }
  return best;
}
