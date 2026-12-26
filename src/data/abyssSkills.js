// MVP 5A 6소켓 스킬 보드의 젬과 룬.
// 액티브 젬(kind: 'active')은 Q/E에 걸리고, 보조 룬(kind: 'support')은 같은 링크의 액티브를 강화한다.
//
// 액티브 shape
//   cone: 앞쪽 부채꼴 (range, arc)   projectile: 날아가는 탄 (range, speed, pierce)
//   circle: 영웅 둘레 원 (radius)     spin: 360° 다단 (radius, hits, hitGapMs)
//   6A clone: 무기 분신 (count, durationMs, hitEveryMs, seekRadius)
//      flicker: 점멸 난타 (seekRadius, chains, chainGapMs)
//      throw: 무기 투척 (range, speed, pierce, spinMs, spinHitEveryMs)
//      orbit: 회전 톱날 (count, durationMs, orbitRadius, hitEveryMs, spinSpeed)
//      lightning: 연쇄 번개 (range, chains, hopRange, shock { takenMul, ms })
//      meteor: 운석 낙하 (range, delayMs, radius, burn { ms, tickMs, ratio })
// 공통: damage(공격력 배율), blockDamage(채굴력 배율), cooldownMs, blockRadius(함께 때리는 타일 반경), slow
// weapon: true면 [무기] 스킬. 장착한 심연 무기의 도트와 희귀도 색을 그대로 쓴다 (미장착이면 곡괭이)
// element(6B): 5속성 id. 'weapon'이면 장착 심연 무기의 속성을 이어받는다 (미장착이면 물리). 룬워드는 액티브 속성을 따른다
//
// 보조 mods (이름이 Mul이면 곱하고 젬 레벨만큼 강해지고, Add면 더한다. 그 밖의 이름은 큰 값을 쓴다)
//   blockMul, radiusMul, cooldownMul, damageMul, projectilesAdd, explodeRadiusAdd, chainAdd, echo(두 번째 시전 피해 비율)
//   6A: nova(방사 방향 수)·novaDamage, pullRadius·pullSlow·pullSlowMs, fork·forkAngleDeg·forkDamage, boomerang(귀환 피해),
//       summonAdd·summonDurationMul, flickerChainAdd·flickerRadiusAdd·lunge, autoCast·autoCooldown, shatterRadius·shatterDamage·shatterMine
// appliesTo: 이 태그가 있는 액티브에만 효과가 있다 ('*'나 없음이면 모두). 효과가 없어도 룬워드 조합에는 센다
// rare: 희귀 보조 룬. 보스가 먼저 주고, 깊은 광맥에서도 드물게 나온다
// 보조 룬 레벨 (수치는 abyssBalance.js의 ABYSS_GEM_LEVEL, 계산은 abyssSkillEngine.supportMods 한 곳)
//   이름이 Mul인 값과 grow에 적은 값은 레벨마다 효과 +10%, linkDamage: true면 링크 스킬 피해 +5%/레벨
//   text(m)은 레벨을 반영한 mods를 받아 설명 문장을 만든다. desc는 Lv.1 기준 짧은 설명
// id는 세이브에 그대로 저장되므로 바꾸지 않는다
const num = (v) => String(Math.round(v * 10) / 10);
const pct = (v) => `${num(v * 100)}%`;

export const ABYSS_GEMS = {
  heavyStrike: {
    id: 'heavyStrike', kind: 'active', name: '강타 채굴', tags: ['melee', 'area'],
    desc: '앞쪽 부채꼴을 크게 내리친다',
    shape: 'cone', range: 2.4, arc: 100, damage: 2.2, blockDamage: 2.6, cooldownMs: 3000, blockRadius: 0,
    element: 'physical', sound: 'hitHammer',
  },
  fireball: {
    id: 'fireball', kind: 'active', name: '화염구', tags: ['projectile', 'magic'],
    desc: '관통하는 불덩이. 끝에서 폭발',
    shape: 'projectile', range: 8, speed: 11, pierce: 1, projectiles: 1, explodeRadius: 1.2,
    damage: 1.8, blockDamage: 1.4, cooldownMs: 2500, element: 'fire', sound: 'hitMage',
  },
  earthSlam: {
    id: 'earthSlam', kind: 'active', name: '대지 강타', tags: ['melee', 'area', 'quake'],
    desc: '둘레를 내리쳐 적을 느리게 한다',
    shape: 'circle', radius: 2.2, damage: 1.9, blockDamage: 2, cooldownMs: 5000, blockRadius: 0,
    slow: { mul: 0.55, ms: 2200 }, element: 'physical', sound: 'thud',
  },
  spinSlash: {
    id: 'spinSlash', kind: 'active', name: '회전 베기', tags: ['melee', 'slash'],
    desc: '제자리에서 세 번 휘몰아 벤다',
    shape: 'spin', radius: 1.8, hits: 3, hitGapMs: 110, damage: 0.9, blockDamage: 0.8, cooldownMs: 4000,
    element: 'physical', sound: 'hitSword',
  },

  miningFocus: { id: 'miningFocus', kind: 'support', name: '채굴 특화', desc: '타일 피해 +80%', text: (m) => `타일 피해 +${pct(m.blockMul - 1)}`, mods: { blockMul: 1.8 } },
  widerArea: { id: 'widerArea', kind: 'support', name: '범위 확대', desc: '범위 +35%', text: (m) => `범위 +${pct(m.radiusMul - 1)}`, mods: { radiusMul: 1.35 } },
  quickCast: { id: 'quickCast', kind: 'support', name: '신속 시전', desc: '재사용 대기 -20%', text: (m) => `재사용 대기 -${pct(1 - m.cooldownMul)}`, mods: { cooldownMul: 0.8 } },
  heavyPower: { id: 'heavyPower', kind: 'support', name: '강력한 위력', desc: '피해 +35%', text: (m) => `피해 +${pct(m.damageMul - 1)}`, mods: { damageMul: 1.35 } },

  // ── 6A 액티브 6종 ([무기] 4종은 장착 무기 도트를 쓴다) ──
  weaponClone: {
    id: 'weaponClone', since: 6, kind: 'active', name: '무기 분신술', tags: ['summon', 'weapon', 'duration'], weapon: true,
    desc: '장착 무기의 환영 2자루가 7초 동안 주변 적과 암반을 쫓아 친다',
    shape: 'clone', count: 2, durationMs: 7000, hitEveryMs: 550, seekRadius: 4,
    damage: 0.85, blockDamage: 1, cooldownMs: 8000, element: 'weapon', sound: 'hitSword',
  },
  flickerStrike: {
    id: 'flickerStrike', since: 6, kind: 'active', name: '점멸 난타', tags: ['melee', 'movement', 'weapon'], weapon: true,
    desc: '6칸 안 가장 가까운 적이나 드러난 암반으로 순간이동해 강타. 한 방에 쓰러뜨리면 다음 대상으로 연쇄',
    shape: 'flicker', seekRadius: 6, chains: 5, chainGapMs: 80,
    damage: 2.1, blockDamage: 2.4, cooldownMs: 3200, element: 'weapon', sound: 'flicker',
  },
  weaponThrow: {
    id: 'weaponThrow', since: 6, kind: 'active', name: '무기 투척', tags: ['projectile', 'weapon'], weapon: true,
    desc: '장착 무기를 돌려 던진다. 2번 관통하고 끝에서 0.35초 제자리 회전',
    shape: 'throw', range: 6.5, speed: 10, pierce: 2, projectiles: 1, spinMs: 350, spinHitEveryMs: 120,
    damage: 1.5, blockDamage: 1.7, cooldownMs: 1800, element: 'weapon', sound: 'whirl',
  },
  orbitSaw: {
    id: 'orbitSaw', since: 6, kind: 'active', name: '회전 톱날', tags: ['summon', 'weapon', 'area'], weapon: true,
    desc: '둘레 1.9칸을 도는 칼날 2개가 6초 동안 닿는 적과 벽을 연달아 깎는다',
    shape: 'orbit', count: 2, durationMs: 6000, orbitRadius: 1.9, hitEveryMs: 350, spinSpeed: 4.2,
    damage: 0.65, blockDamage: 0.85, cooldownMs: 7000, element: 'weapon', sound: 'whirl',
  },
  chainLightning: {
    id: 'chainLightning', since: 6, kind: 'active', name: '연쇄 번개', tags: ['magic', 'chain'],
    desc: '6칸 안 적과 특수 광맥을 타고 5번 지그재그로 튄다. 맞은 적은 2초 감전(받는 피해 +15%)',
    shape: 'lightning', range: 6, chains: 5, hopRange: 3.5, shock: { takenMul: 1.15, ms: 2000 },
    damage: 1.45, blockDamage: 1.1, cooldownMs: 2800, element: 'lightning', sound: 'zap',
  },
  meteorDrop: {
    id: 'meteorDrop', since: 6, kind: 'active', name: '운석 낙하', tags: ['magic', 'area', 'quake'],
    desc: '조준한 곳에 0.45초 예고 뒤 반경 2.6칸 운석이 떨어지고 2초 동안 불이 남는다',
    shape: 'meteor', range: 6, delayMs: 450, radius: 2.6, burn: { ms: 2000, tickMs: 500, ratio: 0.2 },
    damage: 3.4, blockDamage: 3.8, cooldownMs: 6500, blockRadius: 0, element: 'fire', sound: 'meteor',
  },

  multiProjectile: { id: 'multiProjectile', kind: 'support', rare: true, name: '다중 투사체', desc: '투사체 +2', text: (m) => `투사체 +${m.projectilesAdd}`, linkDamage: true, mods: { projectilesAdd: 2 } },
  blastWave: { id: 'blastWave', kind: 'support', rare: true, name: '광역 폭발', desc: '맞은 자리 1칸 폭발', text: (m) => `맞은 자리 ${num(m.explodeRadiusAdd)}칸 폭발`, grow: ['explodeRadiusAdd'], mods: { explodeRadiusAdd: 1 } },
  chainBounce: { id: 'chainBounce', kind: 'support', rare: true, name: '연쇄 튕김', desc: '가까운 적에게 2번 튕김', text: (m) => `가까운 적에게 ${Math.floor(m.chainAdd + 1e-9)}번 튕김 (튕긴 타격 위력 ×${(Math.round(m.chainPower * 100) / 100)})`, grow: ['chainAdd', 'chainPower'], mods: { chainAdd: 2, chainPower: 1 } },
  echo: { id: 'echo', kind: 'support', rare: true, name: '메아리', desc: '한 번 더 시전 (65% 위력)', text: (m) => `한 번 더 시전 (${pct(m.echo)} 위력)`, grow: ['echo'], mods: { echo: 0.65 } },

  // ── 6A 보조 룬 8종 (일반 2 · 희귀 6) ──
  novaCast: {
    id: 'novaCast', since: 6, kind: 'support', name: '노바 발사', appliesTo: ['projectile', 'chain'],
    desc: '앞 대신 360° 6방향으로 방사 (피해 ×0.85, 다중 투사체와 합산)', linkDamage: true, mods: { nova: 6, novaDamage: 0.85 },
  },
  vortexPull: {
    id: 'vortexPull', since: 6, kind: 'support', name: '흡인 소용돌이', appliesTo: ['area', 'quake', 'summon'],
    desc: '맞은 자리 3칸 안 몬스터를 가운데로 끌어당기고 1.5초 30% 둔화',
    text: (m) => `맞은 자리 ${num(m.pullRadius)}칸 안 몬스터를 가운데로 끌어당기고 ${num(m.pullSlowMs / 1000)}초 ${pct(1 - m.pullSlow)} 둔화`,
    grow: ['pullRadius', 'pullSlow'], linkDamage: true, mods: { pullRadius: 3, pullSlow: 0.7, pullSlowMs: 1500 },
  },
  forkSplit: {
    id: 'forkSplit', since: 6, kind: 'support', rare: true, name: '분리', appliesTo: ['projectile'],
    desc: '처음 맞히면 좌우 45°로 2갈래 분열 (분열탄 75%, 1발당 1번)', linkDamage: true, mods: { fork: 2, forkAngleDeg: 45, forkDamage: 0.75 },
  },
  returnBoomerang: {
    id: 'returnBoomerang', since: 6, kind: 'support', rare: true, name: '귀환', appliesTo: ['projectile'],
    desc: '끝이나 벽에 닿으면 영웅에게 돌아오며 한 번 더 친다 (80%)', linkDamage: true, mods: { boomerang: 0.8 },
  },
  extraSummon: {
    id: 'extraSummon', since: 6, kind: 'support', rare: true, name: '추가 소환', appliesTo: ['summon'],
    desc: '분신·톱날 +2개, 지속 시간 +25%',
    text: (m) => `분신·톱날 +${m.summonAdd}개, 지속 시간 +${pct(m.summonDurationMul - 1)}`, linkDamage: true, mods: { summonAdd: 2, summonDurationMul: 1.25 },
  },
  chainHop: {
    id: 'chainHop', since: 6, kind: 'support', rare: true, name: '연쇄 도약', appliesTo: ['movement', 'melee'],
    desc: '점멸 난타 연쇄 +4회, 찾는 반경 +2칸. 다른 근접 스킬은 2칸 앞으로 돌진하며 시전', linkDamage: true, mods: { flickerChainAdd: 4, flickerRadiusAdd: 2, lunge: 2 },
  },
  autoTrigger: {
    id: 'autoTrigger', since: 6, kind: 'support', rare: true, name: '자동 영창', appliesTo: ['*'],
    desc: '연결된 스킬을 재사용 대기마다 저절로 시전 (대기 ×1.15). 상점·지도·창이 열리면 멈춘다', linkDamage: true, mods: { autoCast: 1, autoCooldown: 1.15 },
  },
  shatterBlast: {
    id: 'shatterBlast', since: 6, kind: 'support', rare: true, name: '파쇄 충격', appliesTo: ['*'],
    desc: '적이나 암반을 한 방에 쓰러뜨리면 둘레 1.5칸 연쇄 폭발 (피해 90% · 채굴 80%)',
    text: (m) => `적이나 암반을 한 방에 쓰러뜨리면 둘레 ${num(m.shatterRadius)}칸 연쇄 폭발 (피해 ${pct(m.shatterDamage)} · 채굴 ${pct(m.shatterMine)})`,
    grow: ['shatterDamage', 'shatterMine'], linkDamage: true, mods: { shatterRadius: 1.5, shatterDamage: 0.9, shatterMine: 0.8 },
  },
};

/** 스킬 태그 이름 (보드·도감 표시용) */
export const SKILL_TAG_NAMES = {
  melee: '근접', area: '범위', quake: '지진', projectile: '투사체', magic: '마법', slash: '베기',
  summon: '소환', weapon: '무기', duration: '지속', movement: '이동', chain: '연쇄', '*': '전체',
};

// since: 6이면 6A 확장팩 젬. 얕은 곳 기본 드롭에는 섞지 않고 40m+ 광맥·상자·상인·보스에서 나온다
const ids = (test) => Object.keys(ABYSS_GEMS).filter((id) => test(ABYSS_GEMS[id]));
/** 5A 기본 젬 (얕은 곳 광맥·몬스터·상자 기본 드롭) */
export const ACTIVE_GEM_IDS = ids((g) => g.kind === 'active' && !g.since);
export const COMMON_SUPPORT_IDS = ids((g) => g.kind === 'support' && !g.rare && !g.since);
export const RARE_SUPPORT_IDS = ids((g) => g.kind === 'support' && g.rare && !g.since);
/** 6A 확장팩 젬 */
export const ACTIVE_6A_IDS = ids((g) => g.kind === 'active' && g.since === 6);
export const COMMON_SUPPORT_6A_IDS = ids((g) => g.kind === 'support' && !g.rare && g.since === 6);
export const RARE_SUPPORT_6A_IDS = ids((g) => g.kind === 'support' && g.rare && g.since === 6);
/** 모두 합친 목록 (깊은 곳·상인·보스용) */
export const ALL_ACTIVE_IDS = ids((g) => g.kind === 'active');
export const ALL_COMMON_SUPPORT_IDS = ids((g) => g.kind === 'support' && !g.rare);
export const ALL_RARE_SUPPORT_IDS = ids((g) => g.kind === 'support' && g.rare);

/** 처음 받는 젬: 강타 채굴 하나를 1번 소켓에 */
export const START_GEMS = ['heavyStrike'];

/** 소켓 보드 규칙. 액티브 1개면 나머지 5칸이 모두 Q, 2개면 앞 3칸 Q / 뒤 3칸 E, 3개째는 막힌다 */
export const SKILL_BOARD = { sockets: 6, half: 3, maxActives: 2, echoDelayMs: 300 };

/**
 * 6A 성능 안전 상한
 * - maxHeroProjectiles: 영웅 쪽 투사체(스킬·기본 공격) 동시 최대. 넘치면 새 탄을 만들지 않는다
 * - maxSummons: 분신 + 톱날 합계 최대. 넘치면 가장 오래된 것부터 사라진다
 * - maxFlickerChain: 점멸 난타 1회 시전당 연쇄 최대
 * - autoCastAfterWarpMs: 차원 포탈을 드나든 직후 자동 영창을 쉬는 시간
 */
export const ABYSS_SKILL_LIMITS = {
  maxHeroProjectiles: 48, maxSummons: 8, maxFlickerChain: 12, autoCastAfterWarpMs: 1200,
  // linkDamage 보조 룬(개수·기능이라 레벨 효과가 숫자로 안 드러나는 것)은 레벨마다 링크 스킬 피해 +5%
  flagSupportDamagePerLevel: 0.05,
};

/**
 * 숨은 스킬 룬워드: 한 링크 안에 active와 supports가 모두 있으면 발동한다.
 * mods는 보조 룬과 같은 방식으로 한 번 더 적용되고, 이름과 연출이 바뀐다
 */
export const SKILL_RUNEWORDS = {
  meteorBarrage: {
    id: 'meteorBarrage', name: '유성 폭격', active: 'fireball', supports: ['multiProjectile', 'blastWave'],
    desc: '화염구가 유성이 되어 쏟아진다',
    mods: { damageMul: 1.5, explodeRadiusAdd: 1, projectilesAdd: 1 },
  },
  earthCollapse: {
    id: 'earthCollapse', name: '대지 붕괴', active: 'earthSlam', supports: ['widerArea', 'miningFocus'],
    desc: '대지 강타가 둘레 땅을 통째로 무너뜨린다',
    mods: { blockMul: 2, blockRadiusAdd: 2, radiusMul: 1.2 },
  },
  bladeStorm: {
    id: 'bladeStorm', name: '칼날 폭풍', active: 'spinSlash', supports: ['echo', 'quickCast'],
    desc: '회전 베기가 끊이지 않는 칼날 폭풍이 된다',
    mods: { damageMul: 1.3, hitsAdd: 2, cooldownMul: 0.85 },
  },
  // ── 6A 숨은 룬워드 9종 (모두 액티브 1 + 보조 2라 Q/E 3+3 양쪽에서 동시에 깨어날 수 있다) ──
  thousandBlades: {
    id: 'thousandBlades', name: '천검진', active: 'weaponClone', supports: ['autoTrigger', 'extraSummon'],
    desc: '분신이 한 자루 더 나오고 공격·채굴 속도 +30%. 황금 검기 궤적',
    mods: { summonAdd: 1, summonRateMul: 1.3, trail: 1 },
  },
  flashRush: {
    id: 'flashRush', name: '섬광 쇄도', active: 'flickerStrike', supports: ['shatterBlast', 'chainHop'],
    desc: '점멸 강타 피해 +40%. 연쇄마다 이동·공격 속도 +6% (2초, 최대 5중첩)',
    mods: { damageMul: 1.4, hasteStack: 0.06, hasteMs: 2000, hasteMax: 5 },
  },
  weaponStorm: {
    id: 'weaponStorm', name: '무기 폭풍', active: 'weaponThrow', supports: ['forkSplit', 'returnBoomerang'],
    desc: '분열한 무기까지 모두 돌아오고, 돌아오는 길은 끝없이 관통한다',
    mods: { forkBoomerang: 1, returnPierceAll: 1 },
  },
  endlessSaw: {
    id: 'endlessSaw', name: '무한 톱날진', active: 'orbitSaw', supports: ['extraSummon', 'widerArea'],
    desc: '안쪽·바깥쪽 2중 고리로 돌고, 닿으면 밀쳐 내며 채굴 피해 +30%',
    mods: { orbitRings: 2, knockback: 0.5, blockMul: 1.3 },
  },
  thunderGod: {
    id: 'thunderGod', name: '뇌신 강림', active: 'chainLightning', supports: ['chainBounce', 'echo'],
    desc: '연쇄 +4회, 마지막 대상 자리에 반경 1.8칸 낙뢰 폭발',
    mods: { chainAdd: 4, finalStrikeRadius: 1.8, finalStrikeDamage: 1.5 },
  },
  doomMeteor: {
    id: 'doomMeteor', name: '종말의 운석', active: 'meteorDrop', supports: ['blastWave', 'vortexPull'],
    desc: '예고 0.45초 동안 둘레 적을 세게 빨아들이고 낙하 피해 +35%',
    mods: { damageMul: 1.35, warnPullRadius: 4.5 },
  },
  supernova: {
    id: 'supernova', name: '초신성 탄막', active: 'fireball', supports: ['novaCast', 'forkSplit'],
    desc: '방사한 화염구가 갈라질 때도 그 자리에 반경 1칸 작은 폭발',
    mods: { forkExplode: 1 },
  },
  dimensionDrill: {
    id: 'dimensionDrill', name: '차원 천공기', active: 'heavyStrike', supports: ['miningFocus', 'shatterBlast'],
    desc: '앞으로 6칸 직선 광선이 암반을 꿰뚫고, 특수 광맥 추가 드롭 +15%',
    mods: { beamLength: 6, veinBonus: 0.15 },
  },
  phantomDance: {
    id: 'phantomDance', name: '유령 검무', active: 'weaponClone', supports: ['chainBounce', 'returnBoomerang'],
    desc: '분신이 칠 때마다 둘레 적에게 유도 검기를 쏘고, 검기는 영웅에게 돌아오며 한 번 더 친다',
    mods: { seeker: 1 },
  },
};
