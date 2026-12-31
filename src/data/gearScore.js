// 6S 장비 종합 비교 (초록 화살표 ▲ · 약한 장비 분해). 계산은 core/gearScore.js
// ratio: 수치가 몇 배가 되는지의 로그에 곱하는 무게. 음수면 낮을수록 좋다 (공격 간격, 받는 피해)
// add: 확률·추가 효과처럼 0에서 시작하는 수치에 곱하는 무게
// 6V byUnit: 병종마다 다른 무게 (블록·몬스터·체력을 더하면 1). 공격 간격은 두 공격 무게의 합과 같고, 받는 피해는 체력과 같은 무게로 본다

export const UNIT_SCORE = {
  ratio: {
    speed: 0.3, bossDamageMul: 0.25, coreHitMul: 0.15, turretDamageMul: 0.1, areaDamageMul: 0.1,
  },
  byUnit: {
    pickaxe: { blockDamage: 0.7, monsterDamage: 0.15, maxHp: 0.15, attackIntervalSec: -0.85, damageTakenMul: -0.15 },
    sword: { blockDamage: 0.2, monsterDamage: 0.35, maxHp: 0.45, attackIntervalSec: -0.55, damageTakenMul: -0.45 },
    mage: { blockDamage: 0.35, monsterDamage: 0.5, maxHp: 0.15, attackIntervalSec: -0.85, damageTakenMul: -0.15 },
    hammer: { blockDamage: 0.5, monsterDamage: 0.35, maxHp: 0.15, attackIntervalSec: -0.85, damageTakenMul: -0.15 },
  },
  harm: -0.08, // 화염·빙결·폭발 피해 배율 하나마다
  add: { bonusShardChance: 0.4, breakChainChance: 0.5, firePower: 0.15, icePower: 0.15, arcPower: 0.15, shieldPierce: 0.15, dropBonus: 0.3 },
  heal: 2, // 처치 회복량 ÷ 최대 체력
  shield: 0.4, // 보호막 ÷ 최대 체력
  blast: 0.5, // 폭발 피해 비율
  slow: 0.2, // 둔화 비율
  // 6Z-1 신화 고유 효과: 켜져 있으면 이만큼 (어림한 화력·생존 증가분)
  unique: { crossBlast: 0.35, thornShield: 0.35, bloodMeteor: 0.35, quakeFan: 0.35 },
  chain: 0.5, // 전격 확률 × (전격 피해 ÷ 몬스터 피해)
};

export const HERO_SCORE = {
  ratio: {
    atk: 0.6, mining: 0.5, attackIntervalMs: -0.6, maxHp: 0.6, damageTaken: -0.6, moveSpeed: 0.3,
    skillDamageMul: 0.65, bossDamageMul: 0.2, expGainMul: 0.25, essenceGainMul: 0.25, captureStat: 0.1, vision: 0.15,
    skillCooldownMul: -0.4,
  },
  skillEcho: 0.65, // 6Z-1 잔상 스킬의 피해 비율에 곱하는 무게 (스킬 피해와 같게 본다)
  invuln: 0.25, // 6Z-1 늘어난 피격 무적(초)
  harm: -0.08,
};

export const GEAR_COMPARE = {
  minGain: 0.005, // 이만큼은 넘게 좋아져야 ▲ (반올림하면 같은 장비에 화살표가 뜨지 않게)
  socket: 0.04, // 키웠을 때를 비교할 때 빈 소켓 하나의 값어치
};

/** 7E-3 가방 정렬 (한 번 누를 때마다 다음 것으로). 첫째가 기본값. 규칙은 core/gearSort.js */
export const GEAR_SORTS = { score: '추천순', rank: '등급순', level: '강화순', recent: '최신순' };
