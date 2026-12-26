// 룬 6종의 소켓 장착 효과 (4단계). 룬 아이템 자체(이름, 보유량)는 materials.js
// 무기 소켓에 박으면 그 무기를 장착한 병종 전체에 mods가 더해진다. 같은 룬을 여러 개 박으면 그만큼 겹친다.
// 무기 강화 단계마다 룬 효과가 +5%씩 커진다 (data/forge.js ENHANCE.runePerLevel, 계산은 forgeLogic.runeMods).
// text(m)은 강화를 반영한 mods를 받아 설명 문장을 만든다. desc는 +0 기준
// mods 해석은 core/statCalculator.js (Mul은 곱하기, Add는 더하기)
const num = (v) => String(Math.round(v * 10) / 10);
const pct = (v) => `${num(v * 100)}%`;

export const RUNES = {
  runeStone: {
    id: 'runeStone', desc: '블록 피해 +12%',
    text: (m) => `블록 피해 +${pct(m.blockDamageMul - 1)}`,
    mods: { blockDamageMul: 1.12 },
  },
  runeIron: {
    id: 'runeIron', desc: '최대 체력 +12%, 받는 피해 5% 감소',
    text: (m) => `최대 체력 +${pct(m.hpPctAdd)}, 받는 피해 ${pct(1 - m.damageTakenMul)} 감소`,
    mods: { hpPctAdd: 0.12, damageTakenMul: 0.95 },
  },
  runeWind: {
    id: 'runeWind', desc: '공격 간격 5% 단축, 이동 속도 +6%',
    text: (m) => `공격 간격 ${pct(1 - m.attackIntervalMul)} 단축, 이동 속도 +${pct(m.speedMul - 1)}`,
    mods: { attackIntervalMul: 0.95, speedMul: 1.06 },
  },
  runeFlame: {
    id: 'runeFlame', desc: '옆 블록 연쇄 파쇄 확률 +8%, 마법 폭발 피해 +10%',
    text: (m) => `옆 블록 연쇄 파쇄 확률 +${pct(m.breakChainChanceAdd)}, 마법 폭발 피해 +${pct(m.blastRatioAdd)}`,
    mods: { breakChainChanceAdd: 0.08, blastRatioAdd: 0.1 },
  },
  runeFang: {
    id: 'runeFang', desc: '몬스터 피해 +10%, 처치 시 체력 4 회복',
    text: (m) => `몬스터 피해 +${pct(m.monsterDamageMul - 1)}, 처치 시 체력 ${num(m.healOnKillAdd)} 회복`,
    mods: { monsterDamageMul: 1.1, healOnKillAdd: 4 },
  },
  runeAbyss: {
    id: 'runeAbyss', desc: '모든 피해 +6%, 보스 피해 +15%',
    text: (m) => `모든 피해 +${pct(m.damagePctAdd)}, 보스 피해 +${pct(m.bossHitPctAdd)}`,
    mods: { damagePctAdd: 0.06, bossHitPctAdd: 0.15 },
  },
};
