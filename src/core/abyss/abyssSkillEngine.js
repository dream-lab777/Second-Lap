// 6소켓 스킬 보드 규칙과 스킬 최종 수치 계산. 순수 함수만 둔다
//
// 링크 규칙 (data/abyssSkills.js의 SKILL_BOARD)
// - 액티브 1개: 나머지 5칸의 보조 룬이 모두 Q에 연결
// - 액티브 2개: 1~3번 소켓은 Q, 4~6번 소켓은 E. 두 액티브는 서로 다른 쪽에 있어야 한다
// - 액티브 3개째는 넣을 수 없다
import { skillElement } from '../elementEffects.js';
import { GEM_GROWTH } from '../../data/growth.js';
import { runewordPower } from '../growth.js';
import { ABYSS_GEMS, SKILL_BOARD, SKILL_RUNEWORDS, RUNEWORD_FLAGS, RUNEWORD_COUNTS, ABYSS_SKILL_LIMITS } from '../../data/abyssSkills.js';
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
 * 6H: 룬워드 효과를 조합에 쓴 젬의 가장 낮은 등급만큼 키우거나 줄인다 (T3가 데이터 값 그대로)
 * 켜짐/꺼짐 값은 그대로, 개수(투사체·연쇄 …)는 반올림(최소 1), Mul은 1에서 벌어진 만큼
 */
export function runewordMods(runeword, tier) {
  const k = runewordPower([tier]);
  return Object.fromEntries(Object.entries(runeword.mods).map(([key, v]) => {
    if (RUNEWORD_FLAGS.includes(key)) return [key, v];
    if (RUNEWORD_COUNTS.includes(key)) return [key, Math.max(1, Math.round(v * k))];
    return [key, key.endsWith('Mul') ? 1 + (v - 1) * k : v * k];
  }));
}

/** 링크에서 룬워드 조합에 쓰인 젬들의 가장 낮은 등급 (같은 보조가 둘이면 높은 쪽) */
export function runewordTier(runeword, link) {
  const best = (id) => Math.max(...link.supports.filter((g) => g.id === id).map((g) => g.tier ?? 1));
  return Math.min(link.active.tier ?? 1, ...runeword.supports.map(best));
}

/**
 * mods 하나를 누적 보정에 더한다. 이름이 Mul이면 곱, Add면 더하고,
 * 그 밖의 이름(echo, 6A 기능 값)은 큰 값을 쓴다 (둔화 pullSlow는 작을수록 세므로 작은 값)
 */
function applyMods(acc, mods) {
  for (const [key, value] of Object.entries(mods)) {
    if (key.endsWith('Mul')) acc[key] = (acc[key] ?? 1) * value;
    else if (key.endsWith('Add')) acc[key] = (acc[key] ?? 0) + value;
    else if (key === 'pullSlow') acc[key] = Math.min(acc[key] ?? 1, value);
    else acc[key] = Math.max(acc[key] ?? 0, value);
  }
}

/** 액티브 젬 등급·레벨의 피해·채굴 배율 */
const activeLevelMul = (level, tier = 1) => (1 + ABYSS_GEM_LEVEL.activeDamagePerLevel * (level - 1)) * GEM_GROWTH.activeTierPower[tier - 1];
/** linkDamage 보조 룬이 더하는 링크 스킬 피해 (0.15 = +15%): 레벨마다, 등급 한 단계는 레벨 둘만큼 */
const linkBonus = (level, tier = 1) => ABYSS_SKILL_LIMITS.flagSupportDamagePerLevel * (level - 1 + (tier - 1) * 2);

/**
 * 보조 룬이 이 레벨에서 실제로 주는 mods. 스킬 계산과 설명 문장이 모두 이 값을 쓴다
 * 배율(1이 기준인 값)은 1에서 벌어진 만큼, 나머지 grow 값은 값 자체가 레벨마다 +6%, 등급 배율(growth.js)만큼 커진다
 */
export function supportMods(gemId, level = 1, tier = 1) {
  const sd = ABYSS_GEMS[gemId];
  const power = (1 + ABYSS_GEM_LEVEL.supportPowerPerLevel * (level - 1)) * GEM_GROWTH.supportTierPower[tier - 1];
  const out = {};
  for (const [key, value] of Object.entries(sd.mods)) {
    if (key.endsWith('Mul') || (key === 'pullSlow' && sd.grow?.includes(key))) out[key] = 1 + (value - 1) * power;
    else out[key] = sd.grow?.includes(key) ? value * power : value;
  }
  if (out.echo) out.echo = Math.min(GEM_GROWTH.echoCap, out.echo);
  if (out.cooldownMul) out.cooldownMul = Math.max(GEM_GROWTH.minCooldownMul, out.cooldownMul);
  if (sd.linkDamage) out.damageMul = (out.damageMul ?? 1) * (1 + linkBonus(level, tier));
  return out;
}

const tagMatch = (passiveTags, skillTags) => passiveTags.includes('*') || passiveTags.some((t) => skillTags.includes(t));

/** 6A: 보조 룬이 이 액티브에 효과가 있는지 (appliesTo가 없거나 '*'면 모두) */
export function supportApplies(supportId, activeId) {
  const sd = ABYSS_GEMS[supportId];
  const ad = ABYSS_GEMS[activeId];
  if (!sd?.appliesTo || !ad) return !!ad;
  return tagMatch(sd.appliesTo, ad.tags);
}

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
    if (!supportApplies(s.id, def.id)) {
      inert.push(s.uid);
      continue;
    }
    applyMods(acc, supportMods(s.id, s.level, s.tier));
  }
  const runeword = findRuneword(def.id, link.supports.map((s) => s.id));
  const wordTier = runeword ? runewordTier(runeword, link) : 0;
  if (runeword) applyMods(acc, runewordMods(runeword, wordTier));
  let shield = 0;
  for (const p of classDef.passive) {
    if (!tagMatch(p.tags, def.tags)) continue;
    if (p.shieldOnCast) shield = Math.max(shield, p.shieldOnCast);
    const { tags, shieldOnCast, ...mods } = p;
    applyMods(acc, mods);
  }
  // 젬 레벨과 심연 장비 접사 '스킬 피해'(5B)
  const levelMul = activeLevelMul(link.active.level, link.active.tier);
  const chainAdd = Math.floor((acc.chainAdd ?? 0) + 1e-9); // 튕김 횟수는 정수
  const gearMul = stats.skillDamageMul ?? 1;
  const radiusMul = acc.radiusMul ?? 1;
  const L = ABYSS_SKILL_LIMITS;
  const durMul = acc.summonDurationMul ?? 1;
  return {
    slot: link.slot, gemId: def.id, uid: link.active.uid, level: link.active.level, tier: link.active.tier ?? 1, uids: [link.active.uid, ...link.supports.map((g) => g.uid)],
    name: runeword ? runeword.name : def.name, runeword: runeword?.id ?? null, runewordTier: wordTier,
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
    chain: chainAdd,
    chainPower: acc.chainPower ?? 1, // 튕긴 타격 위력 배율 (연쇄 튕김 레벨)
    echo: Math.min(GEM_GROWTH.echoCap, acc.echo ?? 0),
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
      : def.shape === 'lightning' ? (def.chains ?? 0) + chainAdd : 0,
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

// ── 레벨을 반영한 설명과 미리보기 (화면 글, 순수 함수) ──────────────

const num = (v, d = 1) => String(Math.round(v * 10 ** d) / 10 ** d);
const pct = (v) => `${num(v * 100)}%`;

/**
 * 젬 설명 조각
 * @returns {{ main: string, bonus: string }} main: 현재 레벨의 실제 수치 문장, bonus: 링크 피해 보너스 (없으면 '')
 */
export function gemEffectParts(gemId, level = 1, tier = 1) {
  const def = ABYSS_GEMS[gemId];
  if (def.kind === 'active') {
    const k = activeLevelMul(level, tier);
    return { main: `공격 ×${Math.round(def.damage * k * 100)}% · 채굴 ×${Math.round(def.blockDamage * k * 100)}%`, bonus: '' };
  }
  const main = def.text ? def.text(supportMods(gemId, level, tier)) : def.desc;
  if (!def.linkDamage) return { main, bonus: '' };
  const per = `링크 스킬 피해 +${pct(ABYSS_SKILL_LIMITS.flagSupportDamagePerLevel)}/Lv`;
  return { main, bonus: level > 1 || tier > 1 ? `${per} · 지금 링크 피해 +${pct(linkBonus(level, tier))}` : `${per} (Lv.2부터)` };
}

/** 젬 설명 한 줄: 'Lv.3: 공격 ×273% · 채굴 ×322%' */
export function formatGemEffect(gemId, level = 1, tier = 1) {
  const { main, bonus } = gemEffectParts(gemId, level, tier);
  return `Lv.${level}: ${main}${bonus ? ` · ${bonus}` : ''}`;
}

/** 미리보기 줄 이름과 값 쓰는 법 (보조 룬 mods 이름 기준) */
const MOD_ROWS = {
  blockMul: ['타일 피해', (v) => `+${pct(v - 1)}`],
  radiusMul: ['범위', (v) => `+${pct(v - 1)}`],
  cooldownMul: ['재사용 대기', (v) => `-${pct(1 - v)}`],
  explodeRadiusAdd: ['폭발 반경', (v) => `${num(v)}칸`],
  chainAdd: ['튕김 횟수', (v) => `${Math.floor(v + 1e-9)}번`],
  chainPower: ['튕긴 타격 위력', (v) => `×${num(v, 2)}`],
  echo: ['메아리 위력', pct],
  pullRadius: ['끌어당김 반경', (v) => `${num(v)}칸`],
  pullSlow: ['둔화', (v) => pct(1 - v)],
  shatterDamage: ['파쇄 피해', pct],
  shatterMine: ['파쇄 채굴', pct],
  summonDurationMul: ['지속 시간', (v) => `+${pct(v - 1)}`],
  damageMul: ['링크 피해', (v) => `+${pct(v - 1)}`],
};

/** 다음 등급으로 합성하면 바뀌는 수치 [{ label, from, to }] (레벨은 그대로). 최고 등급이면 빈 목록 */
export function gemTierPreview(gemId, level, tier) {
  if (tier >= GEM_GROWTH.activeTierPower.length) return [];
  const def = ABYSS_GEMS[gemId];
  if (def.kind === 'active') {
    const row = (label, base) => ({
      label, from: `×${Math.round(base * activeLevelMul(level, tier) * 100)}%`, to: `×${Math.round(base * activeLevelMul(level, tier + 1) * 100)}%`,
    });
    return [row('공격', def.damage), row('채굴', def.blockDamage)];
  }
  const now = supportMods(gemId, level, tier);
  const next = supportMods(gemId, level, tier + 1);
  return Object.keys(now).filter((key) => MOD_ROWS[key])
    .map((key) => ({ label: MOD_ROWS[key][0], from: MOD_ROWS[key][1](now[key]), to: MOD_ROWS[key][1](next[key]) }))
    .filter((r) => r.from !== r.to);
}

/**
 * Q/E 최종 수치 요약 [{ label, text }]. 그 모양의 스킬이 실제로 쓰는 값만 넣는다
 * @param cooldownMul 스킬 밖의 재사용 대기 배율 (서리 정령 동행)
 */
export function skillSummary(skill, { cooldownMul = 1 } = {}) {
  const shot = skill.shape === 'projectile' || skill.shape === 'throw';
  const rows = [
    ['피해', num(skill.damage)],
    ['채굴', num(skill.blockDamage)],
    ['쿨타임', `${num((skill.cooldownMs * cooldownMul) / 1000, 2)}초`],
    ['타격', skill.hits > 1 ? `${skill.hits}번` : null],
    ['투사체', (shot || skill.shape === 'meteor' || skill.shape === 'lightning') && skill.projectiles > 1 ? `${skill.projectiles}개` : null],
    ['소환', skill.count ? `${skill.count}개 · ${num(skill.durationMs / 1000)}초` : null],
    ['범위', skill.shape === 'cone' ? `${num(skill.range, 2)}칸` : skill.radius || skill.orbitRadius ? `${num(skill.radius || skill.orbitRadius, 2)}칸` : null],
    ['폭발', (shot || skill.shape === 'meteor') && skill.explodeRadius ? `${num(skill.explodeRadius, 2)}칸` : null],
    ['연쇄', skill.chains ? `${skill.chains}번` : null],
    ['튕김', skill.chain && (shot || ['cone', 'circle', 'spin'].includes(skill.shape)) ? `${skill.chain}번` : null],
    ['튕김 위력', skill.chain && skill.chainPower > 1 && (shot || ['cone', 'circle', 'spin', 'lightning'].includes(skill.shape)) ? `×${num(skill.chainPower, 2)}` : null],
    ['메아리', skill.echo ? pct(skill.echo) : null],
    ['흡인', skill.pull ? `${num(skill.pull.radius)}칸 · 둔화 ${pct(1 - skill.pull.slowMul)}` : null],
    ['파쇄', skill.shatter ? `피해 ${pct(skill.shatter.damage)} · 채굴 ${pct(skill.shatter.mine)}` : null],
  ];
  return rows.filter(([, text]) => text != null).map(([label, text]) => ({ label, text }));
}
