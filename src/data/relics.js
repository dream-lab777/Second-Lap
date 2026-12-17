// 유물 20종 (병종별 3종 × 4 + 공통 8종). weapon이 있으면 그 무기에만, 없으면 판 전체(모든 소인)에 적용.
// mods는 ★2 기준 수치이고, 실제 효과는 등급 배율(RELIC_STARS.scale)을 곱한다.
//   이름이 Add로 끝나면 배율을 곱하고, Mul로 끝나면 배율만큼 거듭제곱한다 (core/statCalculator.js의 scaleMods).
// 같은 유물을 여러 번 얻으면(등급이 달라도) 모두 합쳐진다 (mergeMods). 공격 간격·확률 등은 balance.js의 STAT_LIMITS로 막는다.
// desc는 등급 배율을 적용한 mods를 받아 설명 문장을 만든다
const num = (v) => String(Math.round(v * 10) / 10);
const pct = (v, digits = 0) => (v * 100).toFixed(digits);
const cut = (mul) => Math.round((1 - mul) * 100);

export const RELICS = {
  // ── 곡괭이 ──
  diamondEdge: { id: 'diamondEdge', name: '다이아 곡괭이 날', desc: (m) => `곡괭이 블록 피해 +${num(m.blockDamageAdd)}`, weapon: 'pickaxe', mods: { blockDamageAdd: 2 } },
  quickGrip: { id: 'quickGrip', name: '날렵한 손잡이', desc: (m) => `곡괭이 공격 간격 ${cut(m.attackIntervalMul)}% 단축`, weapon: 'pickaxe', mods: { attackIntervalMul: 0.85 } },
  chainCrush: { id: 'chainCrush', name: '연쇄 파쇄', desc: (m) => `곡괭이가 옆 블록도 때릴 확률 +${pct(m.chainChanceAdd)}%, 그 피해 +${num(m.chainDamageAdd)}`, weapon: 'pickaxe', mods: { chainChanceAdd: 0.2, chainDamageAdd: 3 } },
  // ── 검/방패 ──
  steelShield: { id: 'steelShield', name: '강철 방패', desc: (m) => `검/방패 최대 체력 +${pct(m.hpPctAdd)}%`, weapon: 'sword', mods: { hpPctAdd: 0.5 } },
  whetstone: { id: 'whetstone', name: '전투 숫돌', desc: (m) => `검/방패 몬스터 피해 +${num(m.monsterDamageAdd)}`, weapon: 'sword', mods: { monsterDamageAdd: 4 } },
  battleOath: { id: 'battleOath', name: '투지의 서약', desc: (m) => `검/방패 받는 피해 ${cut(m.damageTakenMul)}% 감소, 처치 시 체력 ${num(m.healOnKillAdd)} 회복`, weapon: 'sword', mods: { damageTakenMul: 0.88, healOnKillAdd: 10 } },
  // ── 마법사 ──
  arcaneAmplifier: { id: 'arcaneAmplifier', name: '비전 증폭기', desc: (m) => `마법사의 모든 피해 +${pct(m.damagePctAdd)}%`, weapon: 'mage', mods: { damagePctAdd: 0.35 } },
  farSight: { id: 'farSight', name: '망원 수정', desc: (m) => `마법사 사거리 +${num(m.rangeAdd)}칸`, weapon: 'mage', mods: { rangeAdd: 0.8 } },
  blastOrb: { id: 'blastOrb', name: '폭렬 구슬', desc: (m) => `마법탄 착탄 주변 1칸에 ${pct(m.blastRatioAdd)}% 폭발 피해`, weapon: 'mage', mods: { blastRatioAdd: 0.3 } },
  // ── 대형 망치 ──
  quakeCore: { id: 'quakeCore', name: '진동 핵', desc: (m) => `대형 망치 3×3 피해 +${pct(m.damagePctAdd)}%`, weapon: 'hammer', mods: { damagePctAdd: 0.3 } },
  overloadHammer: { id: 'overloadHammer', name: '과부하 망치', desc: (m) => `대형 망치 공격 간격 ${cut(m.attackIntervalMul)}% 단축`, weapon: 'hammer', mods: { attackIntervalMul: 0.8 } },
  leadWeight: { id: 'leadWeight', name: '납 추', desc: (m) => `망치에 맞은 몬스터 둔화 +${pct(m.slowPctAdd)}%, 지속 +${num(m.slowSecAdd)}초`, weapon: 'hammer', mods: { slowPctAdd: 0.2, slowSecAdd: 0.5 } },
  // ── 공통 ──
  shardHunter: { id: 'shardHunter', name: '파편 사냥꾼', desc: (m) => `블록·몬스터 파편 +${pct(m.shardBonusAdd)}% (최소 +1)`, mods: { shardBonusAdd: 0.35 } },
  // 4.5C: 새 확률표(에픽 4.5%, 전설 0.5%)에 맞춰 기존과 같은 상대 증가폭(에픽 약 1/3, 전설 1/2)으로 줄였다
  goldenBlood: { id: 'goldenBlood', name: '황금 혈통', desc: (m) => `에픽 소인 확률 +${pct(m.rareChanceAdd, 2)}%p, 전설 +${pct(m.legendChanceAdd, 2)}%p`, mods: { rareChanceAdd: 0.015, legendChanceAdd: 0.0025 } },
  windBoots: { id: 'windBoots', name: '바람 장화', desc: (m) => `모든 소인 이동 속도 +${pct(m.speedMul - 1)}%`, mods: { speedMul: 1.12 } },
  lootCall: { id: 'lootCall', name: '전리품 소집', desc: (m) => `몬스터 처치 시 ${pct(m.spawnOnKillChanceAdd)}% 확률로 무료 소인 소환 (100% 넘으면 여러 명)`, mods: { spawnOnKillChanceAdd: 0.5 } },
  coreDrill: { id: 'coreDrill', name: '코어 천공기', desc: (m) => `코어 블록에 주는 피해 +${pct(m.coreDamagePctAdd)}%`, mods: { coreDamagePctAdd: 0.3 } },
  supplyLine: { id: 'supplyLine', name: '보급선', desc: (m) => `기본 파편 보급 속도 +${pct(m.passiveIncomePctAdd)}%`, mods: { passiveIncomePctAdd: 0.5 } },
  recruitBanner: { id: 'recruitBanner', name: '모집 깃발', desc: (m) => `소인 소환 비용 ${pct(m.summonDiscountAdd)}% 할인 (최소 비용 있음)`, mods: { summonDiscountAdd: 0.1 } },
  giantSlayer: { id: 'giantSlayer', name: '거인 사냥꾼', desc: (m) => `보스에게 주는 피해 +${pct(m.bossDamagePctAdd)}%`, mods: { bossDamagePctAdd: 0.4 } },
};

/**
 * 유물 등급 ★1(일반) ~ ★5(전설).
 * chances: 기본 등장 확률. 스테이지가 높을수록, 이번 판에 유물을 많이 얻을수록
 * ★1 확률 일부(shift)가 ★2~★5로 shiftTo 비율대로 옮겨 간다. ★1은 minCommon 아래로 내려가지 않는다
 */
export const RELIC_STARS = {
  names: ['일반', '고급', '희귀', '영웅', '전설'],
  scale: [0.6, 1, 1.5, 2.2, 3.2],
  chances: [0.5, 0.28, 0.14, 0.06, 0.02],
  shiftPerStage: 0.012,
  shiftPerDraw: 0.01,
  maxShift: 0.3,
  shiftTo: [0.35, 0.3, 0.2, 0.15],
  minCommon: 0.15,
};

export const RELIC_CHOICES = 3; // 한 번에 제시하는 개수

/** 파편으로 살 때의 비용: base + 산 횟수 × step. 묻힌 유물은 무료이고 횟수에 들어가지 않는다 */
export const RELIC_SHOP = { baseCost: 30, stepCost: 20 };
