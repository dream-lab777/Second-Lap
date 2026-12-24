// 6소켓 스킬 보드 규칙과 스킬 최종 수치 계산. 순수 함수만 둔다
//
// 링크 규칙 (data/abyssSkills.js의 SKILL_BOARD)
// - 액티브 1개: 나머지 5칸의 보조 룬이 모두 Q에 연결
// - 액티브 2개: 1~3번 소켓은 Q, 4~6번 소켓은 E. 두 액티브는 서로 다른 쪽에 있어야 한다
// - 액티브 3개째는 넣을 수 없다
import { skillElement } from '../elementEffects.js';
import { ABYSS_GEMS, SKILL_BOARD, SKILL_RUNEWORDS, ABYSS_SKILL_LIMITS } from '../../data/abyssSkills.js';
import { ABYSS_GEM_LEVEL } from '../../data/abyssBalance.js';

const halfOf = (index) => (index < SKILL_BOARD.half ? 0 : 1);
const gemByUid = (gems, uid) => gems.find((g) => g.uid === uid) ?? null;
const isActive = (gem) => gem && ABYSS_GEMS[gem.id]?.kind === 'active';

/** 소켓에 놓인 젬 목록 [{ index, gem }] */
function socketed(sockets, gems) {
  return sockets
    .map((uid, index) => ({ index, gem: uid == null ? null : gemByUid(gems, uid) }))
    .filter((s) => s.gem);
}

/**
 * index 소켓에 gem을 넣을 수 있는지. 그 소켓에 있던 젬은 빠진다고 보고 판단한다
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function canSocketGem(sockets, gems, index, gem) {
  if (!Number.isInteger(index) || index < 0 || index >= SKILL_BOARD.sockets) return { ok: false, reason: '없는 소켓입니다' };
  if (!isActive(gem)) return { ok: true };
  const others = socketed(sockets, gems).filter((s) => s.index !== index && s.gem.uid !== gem.uid && isActive(s.gem));
  if (others.length >= SKILL_BOARD.maxActives) return { ok: false, reason: '액티브 젬은 2개까지 넣을 수 있습니다' };
  if (others.length === 1 && halfOf(others[0].index) === halfOf(index)) {
    return { ok: false, reason: '두 번째 액티브는 반대쪽 3칸(1~3 / 4~6)에 넣어야 합니다' };
  }
  return { ok: true };
}

/**
 * 5B 핫픽스: 두 소켓의 젬을 맞바꿀 수 있는지. 바꾼 뒤 액티브 두 개가 같은 쪽 3칸에 모이면 안 된다
 * @returns {{ ok: true, sockets } | { ok: false, reason }}
 */
export function swapSockets(sockets, gems, a, b) {
  const bad = (i) => !Number.isInteger(i) || i < 0 || i >= SKILL_BOARD.sockets;
  if (bad(a) || bad(b)) return { ok: false, reason: '없는 소켓입니다' };
  if (a === b) return { ok: false, reason: '같은 소켓입니다' };
  const next = [...sockets];
  [next[a], next[b]] = [next[b], next[a]];
  const actives = socketed(next, gems).filter((s) => isActive(s.gem));
  if (actives.length === 2 && halfOf(actives[0].index) === halfOf(actives[1].index)) {
    return { ok: false, reason: '두 액티브는 서로 다른 쪽 3칸(1~3 / 4~6)에 있어야 합니다' };
  }
  return { ok: true, sockets: next };
}

/**
 * 소켓 배치를 Q/E 링크로 푼다
 * @returns {{ q: Link|null, e: Link|null, mode: 0|1|2 }}
 *   Link = { slot, active: gem, activeIndex, supports: gem[], indices: number[] }
 */
export function resolveLinks(sockets, gems) {
  const placed = socketed(sockets, gems);
  const actives = placed.filter((s) => isActive(s.gem));
  const supports = placed.filter((s) => !isActive(s.gem));
  const link = (slot, a, group) => ({
    slot, active: a.gem, activeIndex: a.index,
    supports: group.map((s) => s.gem), indices: [a.index, ...group.map((s) => s.index)].sort((x, y) => x - y),
  });
  if (actives.length === 0) return { q: null, e: null, mode: 0 };
  if (actives.length === 1) return { q: link('q', actives[0], supports), e: null, mode: 1 };
  // 2개: 쪽마다 하나씩. 같은 쪽에 몰려 있으면(규칙상 생기지 않지만) 앞의 것만 쓴다
  const [a, b] = actives;
  if (halfOf(a.index) === halfOf(b.index)) {
    return { q: link('q', a, supports.filter((s) => halfOf(s.index) === halfOf(a.index))), e: null, mode: 2 };
  }
  const qa = halfOf(a.index) === 0 ? a : b;
  const ea = qa === a ? b : a;
  return {
    q: link('q', qa, supports.filter((s) => halfOf(s.index) === 0)),
    e: link('e', ea, supports.filter((s) => halfOf(s.index) === 1)),
    mode: 2,
  };
}

/** 링크 안에서 발동하는 숨은 룬워드 (없으면 null) */
export function findRuneword(activeId, supportIds) {
  const have = new Set(supportIds);
  return Object.values(SKILL_RUNEWORDS).find((rw) => rw.active === activeId && rw.supports.every((id) => have.has(id))) ?? null;
}

/**
 * mods 하나를 누적 보정에 더한다. 이름이 Mul이면 곱(power만큼 강해짐), Add면 더하고,
 * 그 밖의 이름(echo, 6A 기능 값)은 큰 값을 쓴다
 */
function applyMods(acc, mods, power = 1) {
  for (const [key, value] of Object.entries(mods)) {
    if (key.endsWith('Mul')) acc[key] = (acc[key] ?? 1) * (1 + (value - 1) * power);
    else if (key.endsWith('Add')) acc[key] = (acc[key] ?? 0) + value;
    else acc[key] = Math.max(acc[key] ?? 0, value);
  }
}

const tagMatch = (passiveTags, skillTags) => passiveTags.includes('*') || passiveTags.some((t) => skillTags.includes(t));

/** 6A: 보조 룬이 이 액티브에 효과가 있는지 (appliesTo가 없거나 '*'면 모두) */
export function supportApplies(supportId, activeId) {
  const sd = ABYSS_GEMS[supportId];
  const ad = ABYSS_GEMS[activeId];
  if (!sd?.appliesTo || !ad) return !!ad;
  return tagMatch(sd.appliesTo, ad.tags);
}

/** 6A 보조 룬 중 Mul·Add 없이 기능 값만 가진 것: 레벨 효과는 링크 스킬 피해로 준다 */
const isFlagSupport = (sd) => !!sd.since && !Object.keys(sd.mods).some((k) => k.endsWith('Mul') || k.endsWith('Add'));

/**
 * 링크 하나를 실제 스킬 수치로 바꾼다
 * @param link resolveLinks의 q 또는 e
 * @param classDef data/abyssClasses.js의 직업
 * @param stats abyssProfile.heroStats()
 */
export function buildSkill(link, classDef, stats) {
  if (!link) return null;
  const def = ABYSS_GEMS[link.active.id];
  const acc = {};
  const inert = []; // 이 링크에서 효과가 없는 보조 룬 uid (룬워드 조합에는 센다)
  for (const s of link.supports) {
    const sd = ABYSS_GEMS[s.id];
    if (!supportApplies(s.id, def.id)) {
      inert.push(s.uid);
      continue;
    }
    applyMods(acc, sd.mods, 1 + ABYSS_GEM_LEVEL.supportPowerPerLevel * (s.level - 1));
    if (isFlagSupport(sd)) applyMods(acc, { damageMul: 1 + ABYSS_SKILL_LIMITS.flagSupportDamagePerLevel * (s.level - 1) });
  }
  const runeword = findRuneword(def.id, link.supports.map((s) => s.id));
  if (runeword) applyMods(acc, runeword.mods);
  let shield = 0;
  for (const p of classDef.passive) {
    if (!tagMatch(p.tags, def.tags)) continue;
    if (p.shieldOnCast) shield = Math.max(shield, p.shieldOnCast);
    const { tags, shieldOnCast, ...mods } = p;
    applyMods(acc, mods);
  }
  // 젬 레벨과 심연 장비 접사 '스킬 피해'(5B)
  const levelMul = 1 + ABYSS_GEM_LEVEL.activeDamagePerLevel * (link.active.level - 1);
  const gearMul = stats.skillDamageMul ?? 1;
  const radiusMul = acc.radiusMul ?? 1;
  const L = ABYSS_SKILL_LIMITS;
  const durMul = acc.summonDurationMul ?? 1;
  return {
    slot: link.slot, gemId: def.id, uid: link.active.uid, level: link.active.level,
    name: runeword ? runeword.name : def.name, runeword: runeword?.id ?? null,
    // 6B: 5속성. [무기] 스킬('weapon')은 장착 무기 속성, 룬워드는 액티브 속성을 따른다
    tags: def.tags, shape: def.shape, element: skillElement(def.id, stats.weaponElement), sound: def.sound,
    weapon: !!def.weapon, inert,
    damage: stats.atk * def.damage * levelMul * (acc.damageMul ?? 1) * gearMul,
    blockDamage: stats.mining * def.blockDamage * levelMul * (acc.blockMul ?? 1) * (acc.damageMul ?? 1),
    cooldownMs: Math.round(def.cooldownMs * (acc.cooldownMul ?? 1) * (acc.autoCast ? acc.autoCooldown ?? 1 : 1)),
    range: (def.range ?? 0) * (def.shape === 'cone' ? radiusMul : 1),
    arc: def.arc ?? 360,
    radius: (def.radius ?? 0) * radiusMul,
    speed: def.speed ?? 0,
    projectiles: (def.projectiles ?? 1) + (acc.projectilesAdd ?? 0),
    pierce: def.pierce ?? 0,
    explodeRadius: ((def.explodeRadius ?? 0) + (acc.explodeRadiusAdd ?? 0)) * (def.explodeRadius ? radiusMul : 1),
    chain: acc.chainAdd ?? 0,
    echo: acc.echo ?? 0,
    hits: (def.hits ?? 1) + (acc.hitsAdd ?? 0),
    hitGapMs: def.hitGapMs ?? 0,
    blockRadius: (def.blockRadius ?? 0) + (acc.blockRadiusAdd ?? 0),
    slow: def.slow ?? null,
    shield,
    // ── 6A ──
    // 소환물(분신·톱날): 수는 기본 + 추가 소환 + 룬워드, 다만 소환물 상한을 넘지 않는다
    count: def.count ? Math.min(L.maxSummons, def.count + (acc.summonAdd ?? 0)) : 0,
    durationMs: Math.round((def.durationMs ?? 0) * durMul),
    hitEveryMs: def.hitEveryMs ? Math.round(def.hitEveryMs / (acc.summonRateMul ?? 1)) : 0,
    seekRadius: (def.seekRadius ?? 0) + (def.shape === 'flicker' ? acc.flickerRadiusAdd ?? 0 : 0),
    orbitRadius: (def.orbitRadius ?? 0) * radiusMul,
    orbitRings: acc.orbitRings ?? 1,
    spinSpeed: def.spinSpeed ?? 0,
    knockback: acc.knockback ?? 0,
    // 점멸 난타: 연쇄 수(1회 시전당 상한), 연쇄 간격
    chains: def.shape === 'flicker' ? Math.min(L.maxFlickerChain, (def.chains ?? 0) + (acc.flickerChainAdd ?? 0))
      : def.shape === 'lightning' ? (def.chains ?? 0) + (acc.chainAdd ?? 0) : 0,
    chainGapMs: def.chainGapMs ?? 0,
    hopRange: def.hopRange ?? 0,
    lunge: def.shape !== 'flicker' ? acc.lunge ?? 0 : 0,
    haste: acc.hasteStack ? { stack: acc.hasteStack, ms: acc.hasteMs, max: acc.hasteMax } : null,
    // 무기 투척·투사체
    spinMs: def.spinMs ?? 0,
    spinHitEveryMs: def.spinHitEveryMs ?? 0,
    nova: acc.nova ?? 0,
    novaDamage: acc.novaDamage ?? 1,
    fork: acc.fork ?? 0,
    forkAngle: ((acc.forkAngleDeg ?? 45) * Math.PI) / 180,
    forkDamage: acc.forkDamage ?? 1,
    forkExplode: acc.forkExplode ? 1 : 0,
    boomerang: acc.boomerang ?? 0,
    forkBoomerang: !!acc.forkBoomerang,
    returnPierceAll: !!acc.returnPierceAll,
    // 연쇄 번개·운석
    shock: def.shock ?? null,
    finalStrike: acc.finalStrikeRadius ? { radius: acc.finalStrikeRadius, damage: acc.finalStrikeDamage ?? 1 } : null,
    delayMs: def.delayMs ?? 0,
    burn: def.burn ?? null,
    warnPullRadius: acc.warnPullRadius ?? 0,
    // 보조 기능
    pull: acc.pullRadius ? { radius: acc.pullRadius, slowMul: acc.pullSlow ?? 1, slowMs: acc.pullSlowMs ?? 0 } : null,
    autoCast: !!acc.autoCast,
    shatter: acc.shatterRadius ? { radius: acc.shatterRadius, damage: acc.shatterDamage ?? 1, mine: acc.shatterMine ?? 1 } : null,
    beamLength: acc.beamLength ?? 0,
    veinBonus: acc.veinBonus ?? 0,
    seeker: !!acc.seeker,
    trail: !!acc.trail,
  };
}

/** 프로필의 보드로 Q/E 스킬을 만든다 */
export function buildSkills(sockets, gems, classDef, stats) {
  const links = resolveLinks(sockets, gems);
  return { q: buildSkill(links.q, classDef, stats), e: buildSkill(links.e, classDef, stats), links };
}
