// 원정 보스 고유 패턴 (MVP 6G). GameState가 부르고, 종류와 수치는 data/monsters.js의 skills·quake·shell·sweep·reinforce.
// - quake: 자기 둘레 예고 원 → 지진 강타 (넉백 + 짧은 경직) / shell: 최대 체력 비율의 암석 껍질
// - laser (7G 고대 감시안): 먹잇감 쪽 조준선 예고 → 직선 관통
// - sweep: 먹잇감 쪽 부채꼴 예고 → 레이저 / reinforce: 진드기 증원
// - leap (동굴 군주): 먹잇감 자리 예고 원 → 뛰어올라 덮침 / cross (수정 여왕): 자기 둘레 십자 광선 → 둔화 / rockfall (심연의 거신): 소인들 머리 위 낙석
// 토벌전에서 동력 수정이 서 있거나 그로기인 동안은 쉬고, 평상시에 order 순서로 번갈아 쓴다
import { pathToRally } from './rally.js';
import { chillUnit, clearLine } from './monsterTraits.js';

/** 점에서 선분까지 거리 */
function segmentGap({ x, y, tx, ty }, p) {
  const [dx, dy] = [tx - x, ty - y];
  const t = Math.max(0, Math.min(1, ((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - x - dx * t, p.y - y - dy * t);
}

const angleGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** 예고 범위 안인지. cast: { shape: 'circle', x, y, radius } | { shape: 'cone', x, y, angle, halfRad, range } | { shape: 'circles', spots: [{ x, y }], radius } | { shape: 'lines', lines: [{ x, y, tx, ty }], width } */
export function inCast(cast, p) {
  if (cast.shape === 'lines') return cast.lines.some((l) => segmentGap(l, p) <= cast.width / 2);
  if (cast.shape === 'circles') return cast.spots.some((s) => Math.hypot(p.x - s.x, p.y - s.y) <= cast.radius);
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

/** 분노: 체력이 def.enrage 비율 아래 */
const enraged = (m) => m.hp <= m.maxHp * (m.def.enrage ?? 0);

/** 예고 범위 안의 소인을 때리고 밀어낸다. from: 밀려나는 중심 */
function crush(state, m, cast, S, from = () => cast) {
  for (const u of state.units) {
    if (!u.alive || !inCast(cast, u)) continue;
    state._damageUnit(u, m.damage * S.damageMul, m);
    if (u.alive) knockUnit(state, u, from(u), S);
  }
}

const SKILLS = {
  leap: {
    start(state, m, L, again = false) {
      const { prey } = m;
      if (!prey?.alive || m.distanceTo(prey) > L.range) return false;
      const { x, y } = prey.cell;
      beginCast(state, m, 'leap', again ? L.againSec : L.telegraphSec, { shape: 'circle', x, y, radius: L.radius, again });
      return true;
    },
    land(state, m, cast) {
      const L = m.def.leap;
      if (state.grid.isOpen(cast.x, cast.y)) {
        m.x = cast.x;
        m.y = cast.y;
        m.cell = { x: cast.x, y: cast.y };
        m.path = [];
        m.repathLeft = 0;
      }
      state._events.push({ type: 'bossQuake', monsterId: m.id, x: cast.x, y: cast.y, radius: cast.radius });
      crush(state, m, cast, L);
      if (!cast.again && enraged(m)) SKILLS.leap.start(state, m, L, true);
    },
  },
  cross: {
    start(state, m, C) {
      const n = enraged(m) ? 8 : 4;
      const lines = Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        return { x: m.x, y: m.y, tx: m.x + Math.cos(a) * C.length, ty: m.y + Math.sin(a) * C.length };
      });
      beginCast(state, m, 'cross', C.telegraphSec, { shape: 'lines', lines, width: C.width });
      return true;
    },
    land(state, m, cast) {
      const C = m.def.cross;
      state._events.push({ type: 'monsterLaser', monsterId: m.id, lines: cast.lines, width: cast.width });
      for (const u of state.units) {
        if (!u.alive || !inCast(cast, u)) continue;
        state._damageUnit(u, m.damage * C.damageMul, m);
        if (u.alive) chillUnit(u, C.chill);
      }
    },
  },
  rockfall: {
    start(state, m, R) {
      const near = state.units.filter((u) => u.alive && m.distanceTo(u) <= R.range);
      const spots = [];
      for (let left = enraged(m) ? R.enrageCount : R.count; left > 0 && near.length; left--) {
        const [u] = near.splice(Math.floor(state.rng() * near.length), 1);
        spots.push({ x: u.x, y: u.y });
      }
      if (!spots.length) return false;
      beginCast(state, m, 'rockfall', R.telegraphSec, { shape: 'circles', spots, radius: R.radius });
      return true;
    },
    land(state, m, cast) {
      state._events.push({ type: 'bossRockfall', monsterId: m.id, spots: cast.spots, radius: cast.radius });
      crush(state, m, cast, m.def.rockfall, (u) => cast.spots.find((s) => Math.hypot(u.x - s.x, u.y - s.y) <= cast.radius));
    },
  },
  quake: {
    start(state, m, Q) {
      beginCast(state, m, 'quake', Q.telegraphSec, { shape: 'circle', radius: Q.radius + (m.def.bodyRadius ?? 0) });
      return true;
    },
    land(state, m, cast) {
      const Q = m.def.quake;
      state._events.push({ type: 'bossQuake', monsterId: m.id, x: cast.x, y: cast.y, radius: cast.radius });
      crush(state, m, cast, Q);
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
  laser: {
    start(state, m, L) {
      const { prey } = m;
      if (m.distanceTo(prey) > L.range || !clearLine(state.grid, m, prey)) return false;
      const angle = Math.atan2(prey.y - m.y, prey.x - m.x);
      const line = { x: m.x, y: m.y, tx: m.x + Math.cos(angle) * L.range, ty: m.y + Math.sin(angle) * L.range };
      beginCast(state, m, 'laser', L.telegraphSec, { shape: 'lines', lines: [line], width: L.width });
      return true;
    },
    land(state, m, cast) {
      state._events.push({ type: 'monsterLaser', monsterId: m.id, lines: cast.lines, width: cast.width });
      for (const u of state.units) if (u.alive && inCast(cast, u)) state._damageUnit(u, m.damage * m.def.laser.damageMul, m);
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
 * 집결 핑으로 대피: 핑을 받은 소인이 예고 범위 안이고 핑이 범위 밖이면 예고가 끝날 때까지 핑 쪽으로 걷고 그 자리에서 기다린다.
 * 핑을 받지 않았거나 핑이 범위 안이면 그대로 싸운다. 대피 중이면 true
 */
export function evadeCast(state, unit, dtSec) {
  if (!unit.rallyTarget) return false;
  const cast = unit.evading && unit.evading.boss.cast === unit.evading ? unit.evading
    : state.monsters.find((m) => m.alive && m.cast && inCast(m.cast, unit))?.cast;
  if (!cast || inCast(cast, unit.rallyTarget)) {
    unit.evading = null;
    return false;
  }
  unit.evading = cast;
  if (unit.target) {
    state._release(unit);
    unit.path = [];
  }
  unit.foe = null;
  unit.attacking = false;
  if (!unit.path.length) unit.path = pathToRally(state.grid, unit);
  unit.walk(unit.moveSpeed * dtSec, state.grid);
  return true;
}
