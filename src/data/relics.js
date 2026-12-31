// 유물 24종 (병종별 4종 × 4 + 공통 8종). weapon이 있으면 그 무기에만, 없으면 판 전체(모든 소인)에 적용.
// mods는 ★2 기준 수치이고, 실제 효과는 등급 배율(RELIC_STARS.scale)을 곱한다.
//   이름이 Add로 끝나면 배율을 곱하고, Mul로 끝나면 배율만큼 거듭제곱한다 (core/statCalculator.js의 scaleMods).
// 같은 유물을 여러 번 얻으면(등급이 달라도) 모두 합쳐진다 (mergeMods). 공격 간격·확률 등은 balance.js의 STAT_LIMITS로 막는다.
// 7D 소집 유물 4종은 summonWeightAdd로 그 병종의 소환 가중치를 올린다 (기본 가중치와 상한은 focus.js)
// desc는 등급 배율을 적용한 mods를 받아 설명 문장을 만든다. shortText(7E-3)는 3택 1 카드(약 105px)에 들어갈 한두 줄, 줄바꿈은 \n
const num = (v) => String(Math.round(v * 10) / 10);
const pct = (v, digits = 0) => (v * 100).toFixed(digits);
const more = (mul) => Math.round((mul - 1) * 100);
const cut = (mul) => Math.round((1 - mul) * 100);

export const RELICS = {
  // ── 곡괭이 ──
  diamondEdge: { id: 'diamondEdge', name: '다이아 곡괭이 날', shortText: (m) => `블록 피해 +${num(m.blockDamageAdd)}`, desc: (m) => `곡괭이 블록 피해 +${num(m.blockDamageAdd)}`, weapon: 'pickaxe', mods: { blockDamageAdd: 2 } },
  quickGrip: { id: 'quickGrip', name: '날렵한 손잡이', shortText: (m) => `공격 간격 -${cut(m.attackIntervalMul)}%`, desc: (m) => `곡괭이 공격 간격 ${cut(m.attackIntervalMul)}% 단축`, weapon: 'pickaxe', mods: { attackIntervalMul: 0.85 } },
  chainCrush: { id: 'chainCrush', name: '연쇄 파쇄', shortText: (m) => `블록 연쇄 +${pct(m.chainChanceAdd)}%\n연쇄 피해 +${num(m.chainDamageAdd)}`, desc: (m) => `곡괭이가 옆 블록도 때릴 확률 +${pct(m.chainChanceAdd)}%, 그 피해 +${num(m.chainDamageAdd)}`, weapon: 'pickaxe', mods: { chainChanceAdd: 0.2, chainDamageAdd: 3 } },
  pickaxeMuster: { id: 'pickaxeMuster', name: '곡괭이 동원령', shortText: (m) => `곡괭이 소집↑\n블록·코어 +${more(m.blockDamageMul)}%`, desc: (m) => `곡괭이 소환 가중치 +${num(m.summonWeightAdd)}, 블록·코어 피해 +${more(m.blockDamageMul)}%`, weapon: 'pickaxe', mods: { summonWeightAdd: 120, blockDamageMul: 1.1 } },
  // ── 검/방패 ──
  steelShield: { id: 'steelShield', name: '강철 방패', shortText: (m) => `최대 체력 +${pct(m.hpPctAdd)}%`, desc: (m) => `검/방패 최대 체력 +${pct(m.hpPctAdd)}%`, weapon: 'sword', mods: { hpPctAdd: 0.5 } },
  whetstone: { id: 'whetstone', name: '전투 숫돌', shortText: (m) => `몬스터 피해 +${num(m.monsterDamageAdd)}`, desc: (m) => `검/방패 몬스터 피해 +${num(m.monsterDamageAdd)}`, weapon: 'sword', mods: { monsterDamageAdd: 4 } },
  battleOath: { id: 'battleOath', name: '투지의 서약', shortText: (m) => `받는 피해 -${cut(m.damageTakenMul)}%\n처치 시 회복 +${num(m.healOnKillAdd)}`, desc: (m) => `검/방패 받는 피해 ${cut(m.damageTakenMul)}% 감소, 처치 시 체력 ${num(m.healOnKillAdd)} 회복`, weapon: 'sword', mods: { damageTakenMul: 0.88, healOnKillAdd: 10 } },
  shieldMuster: { id: 'shieldMuster', name: '방패대 소집령', shortText: (m) => `검/방패 소집↑\n최대 체력 +${pct(m.hpPctAdd)}%`, desc: (m) => `검/방패 소환 가중치 +${num(m.summonWeightAdd)}, 최대 체력 +${pct(m.hpPctAdd)}%`, weapon: 'sword', mods: { summonWeightAdd: 120, hpPctAdd: 0.12 } },
  // ── 마법사 ──
  arcaneAmplifier: { id: 'arcaneAmplifier', name: '비전 증폭기', shortText: (m) => `모든 피해 +${pct(m.damagePctAdd)}%`, desc: (m) => `마법사의 모든 피해 +${pct(m.damagePctAdd)}%`, weapon: 'mage', mods: { damagePctAdd: 0.35 } },
  farSight: { id: 'farSight', name: '망원 수정', shortText: (m) => `사거리 +${num(m.rangeAdd)}칸`, desc: (m) => `마법사 사거리 +${num(m.rangeAdd)}칸`, weapon: 'mage', mods: { rangeAdd: 0.8 } },
  blastOrb: { id: 'blastOrb', name: '폭렬 구슬', shortText: (m) => `착탄 폭발 +${pct(m.blastRatioAdd)}%`, desc: (m) => `마법탄 착탄 주변 1칸에 ${pct(m.blastRatioAdd)}% 폭발 피해`, weapon: 'mage', mods: { blastRatioAdd: 0.3 } },
  towerCall: { id: 'towerCall', name: '마탑 지원 요청', shortText: (m) => `마법사 소집↑\n모든 피해 +${pct(m.damagePctAdd)}%`, desc: (m) => `마법사 소환 가중치 +${num(m.summonWeightAdd)}, 모든 피해 +${pct(m.damagePctAdd)}%`, weapon: 'mage', mods: { summonWeightAdd: 120, damagePctAdd: 0.1 } },
  // ── 대형 망치 ──
  quakeCore: { id: 'quakeCore', name: '진동 핵', shortText: (m) => `3×3 피해 +${pct(m.damagePctAdd)}%`, desc: (m) => `대형 망치 3×3 피해 +${pct(m.damagePctAdd)}%`, weapon: 'hammer', mods: { damagePctAdd: 0.3 } },
  overloadHammer: { id: 'overloadHammer', name: '과부하 망치', shortText: (m) => `공격 간격 -${cut(m.attackIntervalMul)}%`, desc: (m) => `대형 망치 공격 간격 ${cut(m.attackIntervalMul)}% 단축`, weapon: 'hammer', mods: { attackIntervalMul: 0.8 } },
  leadWeight: { id: 'leadWeight', name: '납 추', shortText: (m) => `적 둔화 +${pct(m.slowPctAdd)}%\n지속 +${num(m.slowSecAdd)}초`, desc: (m) => `망치에 맞은 몬스터 둔화 +${pct(m.slowPctAdd)}%, 지속 +${num(m.slowSecAdd)}초`, weapon: 'hammer', mods: { slowPctAdd: 0.2, slowSecAdd: 0.5 } },
  hammerRally: { id: 'hammerRally', name: '망치단 집결령', shortText: (m) => `망치 소집↑\n모든 피해 +${pct(m.damagePctAdd)}%`, desc: (m) => `대형 망치 소환 가중치 +${num(m.summonWeightAdd)}, 모든 피해 +${pct(m.damagePctAdd)}%`, weapon: 'hammer', mods: { summonWeightAdd: 120, damagePctAdd: 0.1 } },
  // ── 공통 ──
  shardHunter: { id: 'shardHunter', name: '파편 사냥꾼', shortText: (m) => `얻는 파편 +${pct(m.shardBonusAdd)}%`, desc: (m) => `블록·몬스터 파편 +${pct(m.shardBonusAdd)}% (최소 +1)`, mods: { shardBonusAdd: 0.35 } },
  // 4.5C: 새 확률표(에픽 4.5%, 전설 0.5%)에 맞춰 기존과 같은 상대 증가폭(에픽 약 1/3, 전설 1/2)으로 줄였다
  goldenBlood: { id: 'goldenBlood', name: '황금 혈통', shortText: (m) => `에픽 +${pct(m.rareChanceAdd, 2)}%p\n전설 +${pct(m.legendChanceAdd, 2)}%p`, desc: (m) => `에픽 소인 확률 +${pct(m.rareChanceAdd, 2)}%p, 전설 +${pct(m.legendChanceAdd, 2)}%p`, mods: { rareChanceAdd: 0.015, legendChanceAdd: 0.0025 } },
  windBoots: { id: 'windBoots', name: '바람 장화', shortText: (m) => `이동 속도 +${pct(m.speedMul - 1)}%`, desc: (m) => `모든 소인 이동 속도 +${pct(m.speedMul - 1)}%`, mods: { speedMul: 1.12 } },
  lootCall: { id: 'lootCall', name: '전리품 소집', shortText: (m) => `몬스터 처치 시\n소인 소환 ${pct(m.spawnOnKillChanceAdd)}%`, desc: (m) => `몬스터 처치 시 ${pct(m.spawnOnKillChanceAdd)}% 확률로 무료 소인 소환 (100% 넘으면 여러 명)`, mods: { spawnOnKillChanceAdd: 0.5 } },
  coreDrill: { id: 'coreDrill', name: '코어 천공기', shortText: (m) => `코어 피해 +${pct(m.coreDamagePctAdd)}%`, desc: (m) => `코어 블록에 주는 피해 +${pct(m.coreDamagePctAdd)}%`, mods: { coreDamagePctAdd: 0.3 } },
  supplyLine: { id: 'supplyLine', name: '보급선', shortText: (m) => `파편 보급 +${pct(m.passiveIncomePctAdd)}%`, desc: (m) => `기본 파편 보급 속도 +${pct(m.passiveIncomePctAdd)}%`, mods: { passiveIncomePctAdd: 0.5 } },
  recruitBanner: { id: 'recruitBanner', name: '모집 깃발', shortText: (m) => `소환 비용 -${pct(m.summonDiscountAdd)}%`, desc: (m) => `소인 소환 비용 ${pct(m.summonDiscountAdd)}% 할인 (최소 비용 있음)`, mods: { summonDiscountAdd: 0.1 } },
  giantSlayer: { id: 'giantSlayer', name: '거인 사냥꾼', shortText: (m) => `보스 피해 +${pct(m.bossDamagePctAdd)}%`, desc: (m) => `보스에게 주는 피해 +${pct(m.bossDamagePctAdd)}%`, mods: { bossDamagePctAdd: 0.4 } },
};

/**
 * 유물 등급 ★1(일반) ~ ★5(전설).
 * chances: 기본 등장 확률. 스테이지가 높을수록, 이번 판에 유물을 많이 얻을수록
 * ★1 확률 일부(shift)가 ★2~★5로 shiftTo 비율대로 옮겨 간다. ★1은 minCommon 아래로 내려가지 않는다
 * buried: 바위 속에서 캔 유물. ★1(모자라면 ★2)에서 shift만큼을 ★3~★5로 더 옮긴다
 * caps: 등급별 확률 상한 (0이면 없음). 넘친 만큼은 ★3으로 돌아간다. 7D에서 ★4·★5를 드물게 바꿨다
 */
export const RELIC_STARS = {
  names: ['일반', '고급', '희귀', '영웅', '전설'],
  scale: [0.6, 1, 1.5, 2.2, 3.2],
  chances: [0.58, 0.27, 0.11, 0.032, 0.008],
  shiftPerStage: 0.005,
  shiftPerDraw: 0.004,
  maxShift: 0.22,
  shiftTo: [0.47, 0.33, 0.14, 0.06],
  minCommon: 0.36,
  buried: { shift: 0.08, shiftTo: [0.7, 0.2, 0.1] },
  caps: [0, 0, 0, 0.075, 0.025],
};

export const RELIC_CHOICES = 3; // 한 번에 제시하는 개수

/**
 * 파편으로 살 때의 비용: baseCost에서 시작해 한 번 살 때마다 stepCost씩, steepFrom번을 산 뒤로는 steepCost씩 오른다 (45 → 80 → 115 → 150 → 200 → 250…).
 * 묻힌 유물은 무료이고 횟수에 들어가지 않는다. 7E-1: 한 판에 6~8개를 얻게 올렸다
 */
export const RELIC_SHOP = { baseCost: 45, stepCost: 35, steepFrom: 3, steepCost: 50 };
