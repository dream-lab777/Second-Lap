// MVP 5C 동행 펫 AI. AbyssState가 틱마다 stepPets(state)를 부른다 (상태를 받아 바꾸는 순수 로직, Phaser 없음)
//
// - 따라가기: 영웅 뒤쪽 둘레에 칸마다 다른 자리. 영웅과 warpDistance칸 이상 벌어지면 영웅 옆 빈칸으로 순간 이동 (굴 끼임 방지)
// - 전투: 영웅에게서 aggro칸 안의 깨어 있는 몬스터를 노린다. melee는 달려가 물고, ranged는 탄을 쏜다
// - 채굴: 싸울 상대가 없으면 영웅이 캐는 타일, 없으면 영웅 진행 방향(두더지는 앞·아래 우선)의 타일을 함께 캔다
// - 7F 보스 펫: 광역 강타, 여러 발·관통 탄, 뛰어들기, 독, 광역 굴착, 불 장판. 종류가 아니라 정의의 값(shots·leap·mineArea…)으로 갈린다
// - 탱커(화석 골렘 등): 가까운 근접 몬스터의 공격을 대신 받고, 쓰러지면 reviveMs 뒤 영웅 옆에서 다시 일어선다
import { TICK_MS } from '../../data/balance.js';
import { ABYSS_PET_AI } from '../../data/abyssPets.js';
import { poolEntry } from '../../data/monsterPool.js';
import { activePets, isBossPet, petDef, petPower } from './abyssPets.js';
import { FOG } from './AbyssMap.js';

const DT = TICK_MS / 1000;
const len = (x, y) => Math.hypot(x, y);
const norm = (x, y) => {
  const l = len(x, y);
  return l > 1e-6 ? [x / l, y / l] : [0, 0];
};

/** 프로필의 동행 칸으로 펫 객체를 만든다 (이미 있던 펫은 위치를 이어 쓴다) */
export function buildPets(state) {
  const h = state.hero;
  const old = new Map((state.pets ?? []).map((p) => [p.id, p]));
  return activePets(state.profile).map(({ slot, id, level }) => {
    const def = petDef(id);
    const prev = old.get(id);
    const power = petPower(level);
    const maxHp = def.tank ? Math.round(state.stats.maxHp * def.tank.hpMul * power) : 0;
    return {
      uid: prev?.uid ?? state.nextUid++, id, slot, level, def, boss: isBossPet(id), name: poolEntry(id).name,
      x: prev?.x ?? h.x, y: prev?.y ?? h.y, prevX: prev?.prevX ?? h.x, prevY: prev?.prevY ?? h.y,
      radius: ABYSS_PET_AI.radius, power, facing: prev?.facing ?? 1,
      attackCdMs: prev?.attackCdMs ?? 300 * (slot + 1), leapCdMs: prev?.leapCdMs ?? 0, spin: prev?.spin ?? 0, moving: false, target: null,
      hp: prev ? Math.min(prev.hp, maxHp) : maxHp, maxHp, downMs: prev?.downMs ?? 0, flashMs: 0,
    };
  });
}

/** 영웅 둘레 따라올 자리 (칸마다 다른 각도, 영웅이 바라보는 반대쪽) */
function followSpot(state, pet) {
  const h = state.hero;
  const back = h.facing > 0 ? Math.PI : 0;
  const a = back + (pet.slot - 1) * 0.9;
  const d = ABYSS_PET_AI.follow.distance;
  return { x: h.x + Math.cos(a) * d, y: h.y + Math.sin(a) * d * 0.7 };
}

/** 영웅 옆 걸을 수 있는 빈칸으로 순간 이동 (없으면 영웅 자리) */
export function warpToHero(state, pet) {
  const h = state.hero;
  const spots = [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  let to = { x: h.x, y: h.y };
  for (const [dx, dy] of spots) {
    const x = Math.round(h.x) + dx;
    const y = Math.round(h.y) + dy;
    if (!state._hitsSolid(x, y, pet.radius)) {
      to = { x, y };
      break;
    }
  }
  pet.x = pet.prevX = to.x;
  pet.y = pet.prevY = to.y;
  pet.target = null;
  state.events.push({ type: 'petWarp', uid: pet.uid, id: pet.id, x: to.x, y: to.y });
}

/** 노릴 몬스터: 영웅에게서 aggro칸 안, 깨어 있고 시야 안. 펫에 가까운 쪽 */
function pickTarget(state, pet) {
  const h = state.hero;
  let best = null;
  let bestD = Infinity;
  for (const m of state.monsters) {
    if (m.dead || !m.awake) continue;
    if (len(m.x - h.x, m.y - h.y) > ABYSS_PET_AI.aggro + m.radius) continue;
    if (state.map.fogAt(Math.round(m.x), Math.round(m.y)) !== FOG.VISIBLE) continue;
    const d = len(m.x - pet.x, m.y - pet.y);
    if (d < bestD) {
      best = m;
      bestD = d;
    }
  }
  return best;
}

/**
 * 함께 캘 타일 (펫 손이 닿아야 한다)
 * - 영웅이 움직이거나 캐는 중: 영웅이 캐는 타일 → 영웅 진행·조준 방향 바로 앞 타일
 * - 두더지(miner): 진행 방향 앞 → 아래쪽 → 영웅이 캐는 타일. 영웅이 서 있으면 아래쪽만 판다
 */
function pickTile(state, pet) {
  const h = state.hero;
  const inp = state.input;
  const busy = h.moving || inp.attack;
  const ok = (t) => t && state.map.isBreakable(t.x, t.y) && len(t.x - pet.x, t.y - pet.y) <= ABYSS_PET_AI.mineReach;
  const [mx, my] = norm(inp.mx, inp.my);
  const dir = mx || my ? [mx, my] : state.workDir;
  const ahead = { x: Math.round(h.x + dir[0]), y: Math.round(h.y + dir[1]) };
  const below = { x: Math.round(h.x), y: Math.round(h.y) + 1 };
  const t = state.miningTarget;
  const heroTile = t ? { x: t.tx, y: t.ty } : null; // 영웅이 지금 캐는 칸 (조준 브래킷과 같은 칸)
  let order;
  if (pet.def.kind === 'miner') order = busy ? [ahead, below, heroTile] : [below];
  else order = busy ? [heroTile, ahead] : [];
  return order.find(ok) ?? null;
}

/** 원거리 공격: 한 발, 부채꼴 여러 발, 또는 쏠 때마다 조금씩 도는 고리 */
function shootAll(state, pet, angle, atk) {
  const { shots } = pet.def;
  if (!shots) return void state._spawnPetProjectile(pet, angle, atk);
  const rad = Math.PI / 180;
  if (shots.ring) pet.spin += shots.turnDeg * rad;
  for (let i = 0; i < shots.count; i++) {
    const a = shots.ring ? angle + pet.spin + (i / shots.count) * Math.PI * 2 : angle + (i - (shots.count - 1) / 2) * shots.spreadDeg * rad;
    // 벽을 지나는 부채꼴은 가운데 한 발만 노린 적을 따라가야 갈래가 모이지 않는다
    state._spawnPetProjectile(pet, a, atk, { homing: !shots.ring && i === Math.floor(shots.count / 2) });
  }
}

/** 멀리 있는 적에게 한 번에 뛰어든다 (벽에서는 멈춘다). 뛰었으면 true */
function leapAt(state, pet, t, d) {
  const { leap, trail } = pet.def;
  if (!leap || pet.leapCdMs > 0 || d <= ABYSS_PET_AI.meleeReach || d > leap.range) return false;
  pet.leapCdMs = leap.everyMs;
  const [nx, ny] = norm(t.x - pet.x, t.y - pet.y);
  const from = { x: pet.x, y: pet.y };
  state._moveCircle(pet, nx * d, ny * d, false);
  state.events.push({ type: 'petLeap', uid: pet.uid, id: pet.id, fromX: from.x, fromY: from.y, x: pet.x, y: pet.y });
  if (trail) {
    state.fields.push({
      uid: state.nextUid++, kind: 'burn', x: pet.x, y: pet.y, radius: trail.radius, leftMs: trail.ms, tickMs: trail.tickMs, nextMs: trail.tickMs,
      damage: state.stats.atk * pet.def.atkMul * pet.power * trail.ratio * (state.stats.burnBlastMul ?? 1), element: 'fire', pet: true,
    });
  }
  return true;
}

/** 펫 한 마리의 공격·채굴 */
function act(state, pet) {
  if (pet.attackCdMs > 0) return;
  const def = pet.def;
  const atk = state.stats.atk * def.atkMul * pet.power;
  const mine = state.stats.mining * def.mineMul * pet.power;
  const t = pet.target;
  if (t && !t.dead) {
    const d = len(t.x - pet.x, t.y - pet.y) - t.radius;
    if (def.kind === 'ranged') {
      if (d > def.range) return;
      pet.attackCdMs = def.attackMs;
      const angle = Math.atan2(t.y - pet.y, t.x - pet.x);
      shootAll(state, pet, angle, atk);
      state.events.push({ type: 'petAttack', uid: pet.uid, id: pet.id, x: pet.x, y: pet.y, tx: t.x, ty: t.y, ranged: true });
      return;
    }
    if (d > ABYSS_PET_AI.meleeReach && !(leapAt(state, pet, t, d) && len(t.x - pet.x, t.y - pet.y) - t.radius <= ABYSS_PET_AI.meleeReach)) return;
    pet.attackCdMs = def.attackMs;
    state.events.push({ type: 'petAttack', uid: pet.uid, id: pet.id, x: pet.x, y: pet.y, tx: t.x, ty: t.y, ranged: false });
    const hit = { slow: def.onHit, poison: def.poison, element: def.element, pet: true };
    const at = { x: t.x, y: t.y };
    state._hitMonster(t, atk, pet.x, pet.y, hit);
    if (def.splash) {
      state.events.push({ type: 'petSlam', uid: pet.uid, id: pet.id, x: at.x, y: at.y, radius: def.splash, element: def.element });
      for (const o of [...state.monsters]) if (o !== t && !o.dead && len(o.x - at.x, o.y - at.y) <= def.splash + o.radius) state._hitMonster(o, atk * ABYSS_PET_AI.splashMul, pet.x, pet.y, hit);
    }
    if (def.venom) state._spawnPetProjectile(pet, Math.atan2(at.y - pet.y, at.x - pet.x), atk * def.venom.mul, { range: def.venom.range, speed: def.venom.projSpeed, element: 'poison' });
    return;
  }
  const tile = pickTile(state, pet);
  if (!tile) return;
  pet.attackCdMs = def.attackMs;
  state.events.push({ type: 'petMine', uid: pet.uid, id: pet.id, x: pet.x, y: pet.y, tx: tile.x, ty: tile.y });
  state._hitTile(tile.x, tile.y, mine, null, null, false, 'pet');
  const area = def.mineArea ?? 0;
  for (let dy = -area; dy <= area; dy++) {
    for (let dx = -area; dx <= area; dx++) if (dx || dy) state._hitTile(tile.x + dx, tile.y + dy, mine * ABYSS_PET_AI.splashMul, null, null, false, 'pet');
  }
}

/** 매 틱: 쓰러진 탱커 부활, 따라가기·순간 이동, 노릴 적 고르기, 공격·채굴 */
export function stepPets(state) {
  const h = state.hero;
  const speed = state.stats.moveSpeed * ABYSS_PET_AI.speedMul;
  for (const pet of state.pets) {
    pet.prevX = pet.x;
    pet.prevY = pet.y;
    pet.attackCdMs -= TICK_MS;
    pet.leapCdMs -= TICK_MS;
    pet.flashMs -= TICK_MS;
    if (pet.downMs > 0) {
      pet.downMs -= TICK_MS;
      if (pet.downMs <= 0) {
        pet.hp = pet.maxHp;
        warpToHero(state, pet);
        state.events.push({ type: 'petRevive', uid: pet.uid, id: pet.id, x: pet.x, y: pet.y });
      }
      continue;
    }
    if (len(pet.x - h.x, pet.y - h.y) >= ABYSS_PET_AI.follow.warpDistance) warpToHero(state, pet);
    if (!pet.target || pet.target.dead || len(pet.target.x - h.x, pet.target.y - h.y) > ABYSS_PET_AI.aggro + 1) pet.target = pickTarget(state, pet);

    // 가야 할 곳: 근접은 노리는 적, 원거리는 사거리 밖이면 다가가고 아니면 영웅 곁
    let goal = followSpot(state, pet);
    let stopAt = 0.15;
    const t = pet.target;
    if (t) {
      const d = len(t.x - pet.x, t.y - pet.y) - t.radius;
      if (pet.def.kind !== 'ranged') {
        goal = { x: t.x, y: t.y };
        stopAt = ABYSS_PET_AI.meleeReach * 0.8 + t.radius;
      } else if (d > pet.def.range) {
        goal = { x: t.x, y: t.y };
        stopAt = pet.def.range * 0.9 + t.radius;
      }
    }
    const dx = goal.x - pet.x;
    const dy = goal.y - pet.y;
    const dist = len(dx, dy);
    pet.moving = dist > stopAt;
    if (pet.moving) {
      const [nx, ny] = norm(dx, dy);
      const step = Math.min(dist - stopAt, speed * DT);
      state._moveCircle(pet, nx * step, ny * step, !!pet.def.phase);
      if (nx) pet.facing = nx > 0 ? 1 : -1;
    } else if (t) {
      pet.facing = t.x >= pet.x ? 1 : -1;
    }
    act(state, pet);
  }
}

/** 근접 몬스터가 영웅 대신 칠 탱커 펫 (몬스터에게 영웅보다 taunt배 이상 가깝지 않으면 영웅) */
export function tauntTarget(state, m) {
  const h = state.hero;
  const dHero = len(h.x - m.x, h.y - m.y);
  for (const pet of state.pets) {
    if (!pet.def.tank || pet.downMs > 0 || pet.hp <= 0) continue;
    const d = len(pet.x - m.x, pet.y - m.y);
    if (d * pet.def.tank.taunt <= dHero) return pet;
  }
  return null;
}

/** 탱커 펫이 맞는다. 쓰러지면 reviveMs 뒤 부활 */
export function hurtPet(state, pet, amount) {
  pet.hp = Math.max(0, pet.hp - Math.max(1, Math.round(amount)));
  pet.flashMs = 120;
  state.events.push({ type: 'petHit', uid: pet.uid, id: pet.id, x: pet.x, y: pet.y, amount: Math.round(amount) });
  if (pet.hp > 0) return;
  pet.downMs = pet.def.tank.reviveMs;
  pet.target = null;
  state.events.push({ type: 'petDown', uid: pet.uid, id: pet.id, name: pet.name, x: pet.x, y: pet.y, reviveMs: pet.downMs });
}
