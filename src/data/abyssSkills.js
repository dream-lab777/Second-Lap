// MVP 5A 6소켓 스킬 보드의 젬과 룬.
// 액티브 젬(kind: 'active')은 Q/E에 걸리고, 보조 룬(kind: 'support')은 같은 링크의 액티브를 강화한다.
//
// 액티브 shape
//   cone: 앞쪽 부채꼴 (range, arc)   projectile: 날아가는 탄 (range, speed, pierce)
//   circle: 영웅 둘레 원 (radius)     spin: 360° 다단 (radius, hits, hitGapMs)
// 공통: damage(공격력 배율), blockDamage(채굴력 배율), cooldownMs, blockRadius(함께 때리는 타일 반경), slow
//
// 보조 mods (이름이 Mul이면 곱, Add면 더함)
//   blockMul, radiusMul, cooldownMul, damageMul, projectilesAdd, explodeRadiusAdd, chainAdd, echo(두 번째 시전 피해 비율)
// rare: 희귀 보조 룬. 보스가 먼저 주고, 깊은 광맥에서도 드물게 나온다
// id는 세이브에 그대로 저장되므로 바꾸지 않는다
export const ABYSS_GEMS = {
  heavyStrike: {
    id: 'heavyStrike', kind: 'active', name: '강타 채굴', tags: ['melee', 'area'],
    desc: '앞쪽 부채꼴을 크게 내리친다',
    shape: 'cone', range: 2.4, arc: 100, damage: 2.2, blockDamage: 2.6, cooldownMs: 3000, blockRadius: 0,
    element: 'neutral', sound: 'hitHammer',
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
    slow: { mul: 0.55, ms: 2200 }, element: 'earth', sound: 'thud',
  },
  spinSlash: {
    id: 'spinSlash', kind: 'active', name: '회전 베기', tags: ['melee', 'slash'],
    desc: '제자리에서 세 번 휘몰아 벤다',
    shape: 'spin', radius: 1.8, hits: 3, hitGapMs: 110, damage: 0.9, blockDamage: 0.8, cooldownMs: 4000,
    element: 'neutral', sound: 'hitSword',
  },

  miningFocus: { id: 'miningFocus', kind: 'support', name: '채굴 특화', desc: '타일 피해 +80%', mods: { blockMul: 1.8 } },
  widerArea: { id: 'widerArea', kind: 'support', name: '범위 확대', desc: '범위 +35%', mods: { radiusMul: 1.35 } },
  quickCast: { id: 'quickCast', kind: 'support', name: '신속 시전', desc: '재사용 대기 -20%', mods: { cooldownMul: 0.8 } },
  heavyPower: { id: 'heavyPower', kind: 'support', name: '강력한 위력', desc: '피해 +35%', mods: { damageMul: 1.35 } },

  multiProjectile: { id: 'multiProjectile', kind: 'support', rare: true, name: '다중 투사체', desc: '투사체 +2', mods: { projectilesAdd: 2 } },
  blastWave: { id: 'blastWave', kind: 'support', rare: true, name: '광역 폭발', desc: '맞은 자리 1칸 폭발', mods: { explodeRadiusAdd: 1 } },
  chainBounce: { id: 'chainBounce', kind: 'support', rare: true, name: '연쇄 튕김', desc: '가까운 적에게 2번 튕김', mods: { chainAdd: 2 } },
  echo: { id: 'echo', kind: 'support', rare: true, name: '메아리', desc: '한 번 더 시전 (65% 위력)', mods: { echo: 0.65 } },
};

export const ACTIVE_GEM_IDS = Object.keys(ABYSS_GEMS).filter((id) => ABYSS_GEMS[id].kind === 'active');
export const COMMON_SUPPORT_IDS = Object.keys(ABYSS_GEMS).filter((id) => ABYSS_GEMS[id].kind === 'support' && !ABYSS_GEMS[id].rare);
export const RARE_SUPPORT_IDS = Object.keys(ABYSS_GEMS).filter((id) => ABYSS_GEMS[id].kind === 'support' && ABYSS_GEMS[id].rare);

/** 처음 받는 젬: 강타 채굴 하나를 1번 소켓에 */
export const START_GEMS = ['heavyStrike'];

/** 소켓 보드 규칙. 액티브 1개면 나머지 5칸이 모두 Q, 2개면 앞 3칸 Q / 뒤 3칸 E, 3개째는 막힌다 */
export const SKILL_BOARD = { sockets: 6, half: 3, maxActives: 2, echoDelayMs: 300 };

/**
 * 숨은 스킬 룬워드: 한 링크 안에 active와 supports가 모두 있으면 발동한다.
 * mods는 보조 룬과 같은 방식으로 한 번 더 적용되고, 이름과 연출이 바뀐다
 */
export const SKILL_RUNEWORDS = {
  meteorBarrage: {
    id: 'meteorBarrage', name: '유성 폭격', active: 'fireball', supports: ['multiProjectile', 'blastWave'],
    desc: '화염구가 유성이 되어 쏟아진다',
    mods: { damageMul: 1.5, explodeRadiusAdd: 1, projectilesAdd: 1 }, element: 'fire',
  },
  earthCollapse: {
    id: 'earthCollapse', name: '대지 붕괴', active: 'earthSlam', supports: ['widerArea', 'miningFocus'],
    desc: '대지 강타가 둘레 땅을 통째로 무너뜨린다',
    mods: { blockMul: 2, blockRadiusAdd: 2, radiusMul: 1.2 }, element: 'earth',
  },
  bladeStorm: {
    id: 'bladeStorm', name: '칼날 폭풍', active: 'spinSlash', supports: ['echo', 'quickCast'],
    desc: '회전 베기가 끊이지 않는 칼날 폭풍이 된다',
    mods: { damageMul: 1.3, hitsAdd: 2, cooldownMul: 0.85 }, element: 'neutral',
  },
};
