// 6I 원정 일반 몬스터의 특성. GameState가 부르고, 종류와 수치는 data/monsters.js의 dash·shot·barrier·chillTouch·deathBurst.
// 몬스터 이름으로 나누지 않고 특성 값이 있는지만 본다
import { MONSTERS, SUB_BOSSES } from '../data/monsters.js';

const READY = 1e-9;

/** 두 점 사이가 열린 칸으로만 이어졌는지 (원거리 공격·돌진) */
export function clearLine(grid, a, b) {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.ceil(d / 0.4);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (!grid.isOpen(Math.round(a.x + (b.x - a.x) * t), Math.round(a.y + (b.y - a.y) * t))) return false;
  }
  return true;
}

/** 이 스테이지에 숨을 준보스 id 목록. raids: 토벌전 기록 { cleared: { golem: n } }. 정식 보스가 있으면 하나까지만, 최종급이 있으면 숨지 않는다 */
export function subBossIds(raids, stage) {
  if (stage.raid) return [];
  if (stage.bosses.some((id) => MONSTERS[id].boss === 'final')) return [];
  const ids = Object.entries(SUB_BOSSES)
    .filter(([id, s]) => (raids?.cleared?.[s.raid] ?? 0) >= 1 && stage.number >= s.from && !stage.bosses.includes(id))
    .map(([id]) => id);
  return stage.bosses.length ? ids.slice(-1) : ids;
}

/** 준보스 정의: 원본 보스를 줄이고 정해진 패턴만 남긴다 */
export function subBossDef(id) {
  const base = MONSTERS[id];
  const S = SUB_BOSSES[id];
  const def = {
    ...base, name: `준보스 ${base.name}`, hp: base.hp * S.hpMul, damage: base.damage * S.damageMul, shards: S.shards,
    bodyRadius: base.bodyRadius * S.sizeMul, sizeMul: S.sizeMul, skills: { ...base.skills, order: S.skills },
  };
  for (const skill of base.skills.order) if (!S.skills.includes(skill)) delete def[skill];
  return def;
}

/** 재사용 대기가 있는 특성(돌진·보호막) 한 틱 */
export function stepTraits(state, m, dtSec) {
  const { dash, barrier, healAura, trail, blink } = m.def;
  if (healAura && (m.auraWait -= dtSec) <= READY) stepHealAura(state, m, healAura);
  if (trail && (m.trailWait -= dtSec) <= READY) dropEmber(state, m, trail);
  if (blink && (m.blinkWait -= dtSec) <= READY) blinkToPrey(state, m, blink);
  if (barrier) {
    if (m.barrierLeft > 0) {
      m.barrierLeft -= dtSec;
      if (m.barrierLeft <= READY) m.barrier = 0;
    }
    m.barrierWait -= dtSec;
    if (m.barrierWait <= READY && m.prey?.alive) {
      m.barrierWait = barrier.everySec;
      m.barrierLeft = barrier.sec;
      m.barrier = m.barrierMax = m.maxHp * barrier.hpRatio;
      state._events.push({ type: 'monsterBarrier', monster: m });
    }
  }
  if (dash) {
    m.dashLeft = Math.max(0, m.dashLeft - dtSec);
    m.dashWait -= dtSec;
    if (m.dashWait > READY || !m.prey?.alive || m.attacking) return;
    const d = m.distanceTo(m.prey);
    if (d < dash.min || d > dash.max || !clearLine(state.grid, m, m.prey)) return;
    m.dashWait = dash.everySec;
    m.dashLeft = dash.sec;
    m.dashHit = true; // 돌진 뒤 첫 공격이 더 아프다
    m.cooldown = 0;
    state._events.push({ type: 'monsterDash', monsterId: m.id, x: m.x, y: m.y, tx: m.prey.x, ty: m.prey.y });
  }
}

// ── 7G 새 특성 ───────────────────────────────────────

/** 닫힌 상자로 위장한 미믹이 깨어난다 (시간이 지나거나 맞으면) */
export function wakeMimic(state, m) {
  if (!(m.disguiseLeft > 0)) return;
  m.disguiseLeft = 0;
  state._events.push({ type: 'mimicWoke', monster: m });
}

/** 형광 해파리: 다친 아군이 있을 때만 쓴다. 보스는 회복시키지 않는다 */
function stepHealAura(state, m, { everySec, radius, hpRatio }) {
  const hurt = state.monsters.filter((o) => o.alive && !o.isBoss && o.hp < o.maxHp && o.distanceTo(m) <= radius);
  if (!hurt.length) return;
  m.auraWait = everySec;
  for (const o of hurt) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * hpRatio);
  state._events.push({ type: 'monsterHeal', x: m.x, y: m.y, radius, targets: hurt.map((o) => ({ x: o.x, y: o.y })) });
}

/** 불꽃 전갈: 걷는 동안 발밑에 불씨를 떨어뜨린다 */
function dropEmber(state, m, { everySec, sec, radius, ratio, tickSec }) {
  if (m.attacking || !m.path.length) return;
  m.trailWait = everySec;
  state.embers.push({ x: m.x, y: m.y, left: sec, sec, radius, damage: m.damage * ratio, tickSec });
}

/** 공허 나방: 먹잇감 둘레 radius칸 안 열린 칸 하나로 (너무 붙지 않게 1칸은 띄운다) */
function blinkToPrey(state, m, { everySec, radius }) {
  if (!m.prey?.alive) return;
  const { x: px, y: py } = m.prey.cell;
  const cells = [];
  for (let y = py - radius; y <= py + radius; y++) {
    for (let x = px - radius; x <= px + radius; x++) {
      const d = Math.hypot(x - px, y - py);
      if (d >= 1 && d <= radius && state.grid.isOpen(x, y) && clearLine(state.grid, { x, y }, m.prey)) cells.push({ x, y });
    }
  }
  if (!cells.length) return;
  m.blinkWait = everySec;
  const to = cells[Math.floor(state.rng() * cells.length)];
  state._events.push({ type: 'monsterBlink', monster: m, fromX: m.x, fromY: m.y, x: to.x, y: to.y });
  m.x = m.prevX = to.x;
  m.y = m.prevY = to.y;
  m.cell = { ...to };
  m.path = [];
  m.repathLeft = 0;
}

/** 불씨 장판 한 틱. 겹쳐 밟아도 한 소인은 tickSec마다 한 번만 데인다 */
export function stepEmbers(state, dtSec) {
  if (!state.embers.length) return;
  for (const e of state.embers) e.left -= dtSec;
  state.embers = state.embers.filter((e) => e.left > READY);
  for (const u of state.units) {
    if (!u.alive) continue;
    u.emberWait = Math.max(0, (u.emberWait ?? 0) - dtSec);
    if (u.emberWait > READY) continue;
    const e = state.embers.find((z) => Math.hypot(u.x - z.x, u.y - z.y) <= z.radius);
    if (!e) continue;
    u.emberWait = e.tickSec;
    state._damageUnit(u, e.damage, null, 'fire');
  }
}

/** 멀찍이 서서 쏘는 몬스터가 지금 멈춰 설 자리인지 (고대 감시안) */
export const holdsGround = (state, m) => !!m.def.hold && !!m.prey && m.distanceTo(m.prey) <= m.def.hold && clearLine(state.grid, m, m.prey);

/** 독이나 화상을 건다. 겹치지 않고 시간만 새로 쓴다 (피해는 더 센 쪽) */
export function afflict(unit, damage, { ratio, sec, tickSec }, kind = 'poison') {
  if (!unit.alive) return;
  unit.poison = { kind, left: sec, tickSec, tickLeft: unit.poison?.tickLeft ?? tickSec, dps: Math.max((damage * ratio) / sec, unit.poison?.dps ?? 0) };
}

/** 원거리 공격이 지금 닿는지 */
export function canShoot(state, m) {
  const { shot } = m.def;
  return !!shot && !!m.prey && m.distanceTo(m.prey) <= shot.range && clearLine(state.grid, m, m.prey);
}

/** 먹잇감을 따라가는 탄 하나를 쏜다. 피해는 닿을 때 준다 */
export function shoot(state, m) {
  const { shot } = m.def;
  state.enemyShots.push({
    id: state._nextId++, source: m, target: m.prey, x: m.x, y: m.y, prevX: m.x, prevY: m.y,
    speed: shot.speed, kind: shot.kind, damage: m.damage, dot: shot.dot ?? null, chill: shot.chill ?? null, landed: false,
  });
  state._events.push({ type: 'monsterStrike', monsterId: m.id, x: m.prey.x, y: m.prey.y, splash: 0, ranged: true });
}

export function stepEnemyShot(state, s, dtSec) {
  const { target } = s;
  if (!target.alive) {
    s.landed = true;
    return;
  }
  const dx = target.x - s.x;
  const dy = target.y - s.y;
  const d = Math.hypot(dx, dy);
  const step = s.speed * dtSec;
  if (d > step) {
    s.x += (dx / d) * step;
    s.y += (dy / d) * step;
    return;
  }
  s.x = target.x;
  s.y = target.y;
  s.landed = true;
  state._events.push({ type: 'enemyShotLanded', x: s.x, y: s.y, kind: s.kind });
  state._damageUnit(target, s.damage, s.source);
  if (s.chill && target.alive) chillUnit(target, s.chill); // 7F 서리 정령
  if (s.dot) afflict(target, s.damage, s.dot);
}

/** 소인의 독과 둔화 한 틱 */
export function stepUnitAilments(state, unit, dtSec) {
  unit.chillLeft = Math.max(0, unit.chillLeft - dtSec);
  const p = unit.poison;
  if (!p) return;
  p.left -= dtSec;
  p.tickLeft -= dtSec;
  if (p.tickLeft <= READY) {
    p.tickLeft += p.tickSec;
    state._damageUnit(unit, p.dps * p.tickSec, null, p.kind === 'burn' ? 'fire' : undefined);
  }
  if (p.left <= READY) unit.poison = null;
}

/** 서리 껍질에 닿은 소인은 이동·공격이 느려진다 */
export function chillUnit(unit, { moveMul, attackSpeedMul, sec }) {
  unit.chillLeft = sec * (unit.stats.harmMul?.ice ?? 1); // 6L 방어구 빙결 저항
  unit.chillMove = moveMul;
  unit.chillAtk = attackSpeedMul;
}

/** 보호막이 먼저 받는다. 넘친 피해를 돌려준다 */
export function absorbBarrier(m, amount) {
  if (!(m.barrier > 0)) return amount;
  const taken = Math.min(m.barrier, amount);
  m.barrier -= taken;
  if (m.barrier <= 0) m.barrierLeft = 0;
  return amount - taken;
}

/** 죽을 때 작은 폭발 */
export function deathBurst(state, m) {
  const B = m.def.deathBurst;
  if (!B) return;
  state._events.push({ type: 'monsterBurst', x: m.x, y: m.y, radius: B.radius });
  for (const u of state.units) if (u.alive && u.distanceTo(m) <= B.radius) state._damageUnit(u, m.damage * B.damageMul, null, 'blast');
}
