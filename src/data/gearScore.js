// 6S 장비 종합 비교 (초록 화살표 ▲ · 약한 장비 분해). 계산은 core/gearScore.js
// ratio: 수치가 몇 배가 되는지의 로그에 곱하는 무게. 음수면 낮을수록 좋다 (공격 간격, 받는 피해)
// add: 확률·추가 효과처럼 0에서 시작하는 수치에 곱하는 무게
// 기준: 공격 두 배와 공격 간격 절반이 같은 값어치이고, 생존은 공격의 6할로 본다

export const UNIT_SCORE = {
  ratio: {
    blockDamage: 0.5, monsterDamage: 0.5, attackIntervalSec: -1, maxHp: 0.6, damageTakenMul: -0.6, speed: 0.3,
    bossDamageMul: 0.25, coreHitMul: 0.15, turretDamageMul: 0.1, areaDamageMul: 0.1,
  },
  harm: -0.08, // 화염·빙결·폭발 피해 배율 하나마다
  add: { bonusShardChance: 0.4, breakChainChance: 0.5, firePower: 0.15, icePower: 0.15, arcPower: 0.15, shieldPierce: 0.15, dropBonus: 0.3 },
  heal: 2, // 처치 회복량 ÷ 최대 체력
  shield: 0.4, // 보호막 ÷ 최대 체력
  blast: 0.5, // 폭발 피해 비율
  slow: 0.2, // 둔화 비율
  chain: 0.5, // 전격 확률 × (전격 피해 ÷ 몬스터 피해)
};

export const HERO_SCORE = {
  ratio: {
    atk: 0.6, mining: 0.5, attackIntervalMs: -0.6, maxHp: 0.6, damageTaken: -0.6, moveSpeed: 0.3,
    skillDamageMul: 0.4, bossDamageMul: 0.2, expGainMul: 0.25, essenceGainMul: 0.25, captureStat: 0.1, vision: 0.15,
  },
  harm: -0.08,
};

export const GEAR_COMPARE = {
  minGain: 0.005, // 이만큼은 넘게 좋아져야 ▲ (반올림하면 같은 장비에 화살표가 뜨지 않게)
  socket: 0.04, // 키웠을 때를 비교할 때 빈 소켓 하나의 값어치
};
