// 7G 심연 일반 몬스터의 특성: 상자 위장·회복 파동·조준 광선·불씨·짧은 순간이동, 그리고 영웅 화상과 펫 재생.
// AbyssState가 틱마다 부른다. 종류와 수치는 data/abyssMonsters.js에 있고, 몬스터 이름이 아니라 특성 값이 있는지만 본다
import { TICK_MS } from '../../data/balance.js';
import { HARM_KINDS } from '../../data/armors.js';
import { FOG } from './AbyssMap.js';

const len = (x, y) => Math.hypot(x, y);

/** 새로 태어난 몬스터가 들고 시작하는 특성 상태 */
export function traitFields({ disguise, healAura, laser, trail, blink }) {
  return {
    ...(disguise ? { disguised: true } : {}),
    ...(healAura ? { auraMs: healAura.everyMs } : {}),
    ...(laser ? { laserMs: laser.everyMs * 0.4, aim: null } : {}),
    ...(trail ? { trailMs: 0 } : {}),
    ...(blink ? { blinkMs: blink.everyMs } : {}),
  };
}

/** 미믹이 정체를 드러낸다 */
export function wakeMimic(state, m) {
  if (!m.disguised) return;
  m.disguised = false;
  m.awake = true;
  m.attackCdMs = Math.max(m.attackCdMs, 350);
  state.events.push({ type: 'mimicWoke', uid: m.uid, id: m.id, x: m.x, y: m.y });
}

/** 위장 중이면 true (아무것도 하지 않는다). 영웅이 다가서면 깨어난다 */
export function stepDisguise(state, m, dist) {
  if (!m.disguised) return false;
  if (dist > m.def.disguise.wakeDistance || state.map.fogAt(Math.round(m.x), Math.round(m.y)) !== FOG.VISIBLE) return true;
  wakeMimic(state, m);
  return true;
}

/** 깨어 있는 몬스터의 특성 한 틱. 이번 틱에 걷거나 때리지 않아야 하면 true */
export function stepTraits(state, m, dist) {
  const { healAura, trail, blink, laser } = m.def;
  if (healAura && (m.auraMs -= TICK_MS) <= 0) healAround(state, m, healAura);
  if (trail && (m.trailMs -= TICK_MS) <= 0) dropEmber(state, m, trail);
  if (blink && (m.blinkMs -= TICK_MS) <= 0) blinkNearHero(state, m, blink);
  return laser ? stepLaser(state, m, laser, dist) : false;
}

/** 다친 아군이 있을 때만 쓴다. 보스와 거암은 회복시키지 않는다 */
function healAround(state, m, { everyMs, radius, hpRatio }) {
  const hurt = state.monsters.filter((o) => !o.dead && !o.boss && !o.def.immortal && o.hp < o.maxHp && len(o.x - m.x, o.y - m.y) <= radius);
  if (!hurt.length) return;
  m.auraMs = everyMs;
  for (const o of hurt) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * hpRatio);
  state.events.push({ type: 'monsterHeal', x: m.x, y: m.y, radius, targets: hurt.map((o) => ({ x: o.x, y: o.y })) });
}

/** 움직인 자리에만 불씨를 남긴다 */
function dropEmber(state, m, { everyMs, ms, radius, ratio, tickMs }) {
  if (m.emberAt && len(m.x - m.emberAt.x, m.y - m.emberAt.y) < radius * 0.7) return;
  m.trailMs = everyMs;
  m.emberAt = { x: m.x, y: m.y };
  state.hazards.push({ kind: 'ember', x: m.x, y: m.y, radius, leftMs: ms, tickMs, nextMs: 0, damage: m.damage * ratio });
}

/** 영웅 둘레 radius칸 안의 빈칸으로 (1.5칸은 띄우고, 벽 속·안전 구역·안 보이는 곳은 뺀다) */
function blinkNearHero(state, m, { everyMs, radius }) {
  const { hero, map } = state;
  const [hx, hy] = [Math.round(hero.x), Math.round(hero.y)];
  const cells = [];
  for (let y = hy - radius; y <= hy + radius; y++) {
    for (let x = hx - radius; x <= hx + radius; x++) {
      const d = len(x - hero.x, y - hero.y);
      if (d < 1.5 || d > radius || map.isSolid(x, y) || map.safeZoneAt(x, y) || map.fogAt(x, y) !== FOG.VISIBLE) continue;
      cells.push({ x, y });
    }
  }
  if (!cells.length) return;
  m.blinkMs = everyMs;
  const to = cells[Math.floor(state.rng() * cells.length)];
  state.events.push({ type: 'monsterBlink', uid: m.uid, id: m.id, fromX: m.x, fromY: m.y, x: to.x, y: to.y });
  m.x = m.prevX = to.x;
  m.y = m.prevY = to.y;
  m.path = null;
}

/** 조준선 예고 → 직선 관통 광선. 사거리 안이고 곧게 보이면 서서 다음 광선을 기다린다 */
function stepLaser(state, m, L, dist) {
  m.laserMs -= TICK_MS;
  if (m.aim) {
    if ((m.aim.leftMs -= TICK_MS) > 0) return true;
    const { line } = m.aim;
    m.aim = null;
    m.laserMs = L.everyMs;
    state.events.push({ type: 'monsterLaser', uid: m.uid, lines: [line], width: L.width });
    const h = state.hero;
    const [dx, dy] = [line.tx - line.x, line.ty - line.y];
    const t = Math.max(0, Math.min(1, ((h.x - line.x) * dx + (h.y - line.y) * dy) / (dx * dx + dy * dy)));
    if (len(h.x - line.x - dx * t, h.y - line.y - dy * t) <= L.width / 2 + h.radius * 0.5) state._hurtHero(m.damage * L.damageMul, m.x, m.y);
    return true;
  }
  if (dist > L.range * 0.95 || !state._clearLine(m)) return false;
  if (m.laserMs > 0) return true;
  const angle = Math.atan2(state.hero.y - m.y, state.hero.x - m.x);
  const line = { x: m.x, y: m.y, tx: m.x + Math.cos(angle) * L.range, ty: m.y + Math.sin(angle) * L.range };
  m.aim = { line, leftMs: L.telegraphMs };
  state.events.push({ type: 'bossWarn', shape: 'lines', lines: [line], width: L.width, ms: L.telegraphMs, uid: m.uid });
  return true;
}

/** 영웅에게 화상을 건다. 겹치지 않고 시간만 새로 쓴다 (피해는 더 센 쪽) */
export function burnHero(state, damage, { ratio, ms, tickMs }) {
  const h = state.hero;
  h.burn = { leftMs: ms, tickMs, nextMs: h.burn?.nextMs ?? tickMs, damage: Math.max((damage * ratio * tickMs) / ms, h.burn?.damage ?? 0) };
}

/** 영웅 쪽: 화상 한 틱, 불씨 장판 대기, 해파리 펫의 재생 */
export function stepHeroTraits(state) {
  const h = state.hero;
  h.emberMs = Math.max(0, (h.emberMs ?? 0) - TICK_MS);
  if (h.burn) {
    h.burn.leftMs -= TICK_MS;
    h.burn.nextMs -= TICK_MS;
    if (h.burn.nextMs <= 0) {
      h.burn.nextMs += h.burn.tickMs;
      state._hurtHero(h.burn.damage, h.x, h.y, undefined, 'fire', true);
    }
    if (h.burn.leftMs <= 0 || state.inSafeZone) h.burn = null;
  }
  const { regen } = state.stats;
  if (!regen) return;
  state.regenMs = (state.regenMs ?? regen.everyMs) - TICK_MS;
  if (state.regenMs > 0) return;
  state.regenMs = regen.everyMs;
  if (h.hp >= h.maxHp || h.hp <= 0) return;
  const amount = Math.max(1, Math.round(h.maxHp * regen.hpRatio));
  h.hp = Math.min(h.maxHp, h.hp + amount);
  state.events.push({ type: 'petRegen', x: h.x, y: h.y, amount });
}

/** 불씨를 밟았다: 여러 개를 겹쳐 밟아도 tickMs마다 한 번만 데인다 */
export function touchEmber(state, z) {
  const h = state.hero;
  if (h.emberMs > 0) return;
  h.emberMs = z.tickMs;
  state._hurtHero(z.damage, z.x, z.y, undefined, HARM_KINDS.flameScorpion, true);
}
