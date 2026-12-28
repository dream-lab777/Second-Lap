// 원정 룬 12종 (4단계 6종 + 6H 6종). 무기 소켓에 박으면 그 무기를 장착한 병종 전체에 mods가 더해진다
// 룬은 하나하나가 등급(tier 1~5)과 사용 레벨(level 1~10)을 가진다 (data/growth.js). 세이브에서는 forge.runes와 무기 sockets에 들어 있다
// mods와 desc는 1등급 Lv.1 기준. text(m)은 등급·레벨을 반영한 mods로 설명 문장을 만든다 (계산은 forgeLogic.runeMods)
// mods 해석은 core/statCalculator.js (Mul은 곱하기, Add는 더하기). 5속성 특징을 키우는 룬은 그 속성 무기에 박아야 온전히 산다 (상성 표는 없다)
// id는 세이브에 그대로 저장되므로 바꾸지 않는다
const num = (v) => String(Math.round(v * 10) / 10);
const pct = (v) => `${num(v * 100)}%`;

export const RUNES = {
  runeStone: {
    id: 'runeStone', name: '돌 룬', tag: '채굴', desc: '블록 피해 +12%',
    text: (m) => `블록 피해 +${pct(m.blockDamageMul - 1)}`,
    mods: { blockDamageMul: 1.12 },
  },
  runeIron: {
    id: 'runeIron', name: '철 룬', tag: '방어', desc: '최대 체력 +12%, 받는 피해 5% 감소',
    text: (m) => `최대 체력 +${pct(m.hpPctAdd)}, 받는 피해 ${pct(1 - m.damageTakenMul)} 감소`,
    mods: { hpPctAdd: 0.12, damageTakenMul: 0.95 },
  },
  runeWind: {
    id: 'runeWind', name: '바람 룬', tag: '속도', desc: '공격 간격 5% 단축, 이동 속도 +6%',
    text: (m) => `공격 간격 ${pct(1 - m.attackIntervalMul)} 단축, 이동 속도 +${pct(m.speedMul - 1)}`,
    mods: { attackIntervalMul: 0.95, speedMul: 1.06 },
  },
  runeFlame: {
    id: 'runeFlame', name: '불꽃 룬', tag: '폭발', desc: '옆 블록 연쇄 파쇄 확률 +8%, 마법 폭발 피해 +10%',
    text: (m) => `옆 블록 연쇄 파쇄 확률 +${pct(m.breakChainChanceAdd)}, 마법 폭발 피해 +${pct(m.blastRatioAdd)}`,
    mods: { breakChainChanceAdd: 0.08, blastRatioAdd: 0.1 },
  },
  runeFang: {
    id: 'runeFang', name: '송곳니 룬', tag: '치명/처치', desc: '몬스터 피해 +10%, 처치 시 체력 4 회복',
    text: (m) => `몬스터 피해 +${pct(m.monsterDamageMul - 1)}, 처치 시 체력 ${num(m.healOnKillAdd)} 회복`,
    mods: { monsterDamageMul: 1.1, healOnKillAdd: 4 },
  },
  runeAbyss: {
    id: 'runeAbyss', name: '심연 룬', tag: '보스 전용', desc: '모든 피해 +6%, 보스 피해 +15%',
    text: (m) => `모든 피해 +${pct(m.damagePctAdd)}, 보스 피해 +${pct(m.bossHitPctAdd)}`,
    mods: { damagePctAdd: 0.06, bossHitPctAdd: 0.15 },
  },
  // ── 6H 6종 ──
  runeEmber: {
    id: 'runeEmber', name: '화염 각인 룬', tag: '화염', desc: '모든 피해 +3%, 화염 무기의 화상·소폭발 피해 +25%',
    text: (m) => `모든 피해 +${pct(m.damagePctAdd)}, 화염 무기의 화상·소폭발 피해 +${pct(m.firePowerAdd)}`,
    mods: { damagePctAdd: 0.03, firePowerAdd: 0.25 },
  },
  runeFrost: {
    id: 'runeFrost', name: '빙결 서리 룬', tag: '빙결', desc: '시작 보호막(최대 체력 4%), 빙결 무기의 감속·보호막 +20%',
    text: (m) => `시작 보호막(최대 체력 ${pct(m.shieldPctAdd)}), 빙결 무기의 감속·보호막 +${pct(m.icePowerAdd)}`,
    mods: { shieldPctAdd: 0.04, icePowerAdd: 0.2 },
  },
  runeBolt: {
    id: 'runeBolt', name: '번개 축전 룬', tag: '번개', desc: '공격 간격 4% 단축, 번개 무기의 전격 피해 +25%',
    text: (m) => `공격 간격 ${pct(1 - m.attackIntervalMul)} 단축, 번개 무기의 전격 피해 +${pct(m.arcPowerAdd)}`,
    mods: { attackIntervalMul: 0.96, arcPowerAdd: 0.25 },
  },
  runeLeech: {
    id: 'runeLeech', name: '흡혈 고동 룬', tag: '흡혈', desc: '처치 시 체력 7 회복, 최대 체력 +7%',
    text: (m) => `처치 시 체력 ${num(m.healOnKillAdd)} 회복, 최대 체력 +${pct(m.hpPctAdd)}`,
    mods: { healOnKillAdd: 7, hpPctAdd: 0.07 },
  },
  runePierce: {
    id: 'runePierce', name: '파쇄 관통 룬', tag: '관통', desc: '보스 보호막 10% 관통, 코어 피해 +12%',
    text: (m) => `보스 보호막 ${pct(m.shieldPierceAdd)} 관통, 코어 피해 +${pct(m.coreHitPctAdd)}`,
    mods: { shieldPierceAdd: 0.1, coreHitPctAdd: 0.12 },
  },
  runeLuck: {
    id: 'runeLuck', name: '행운 유물 룬', tag: '행운', desc: '블록마다 파편 +1 확률 +6%, 재료·룬·장비 드롭 확률 ×1.05',
    text: (m) => `블록마다 파편 +1 확률 +${pct(m.bonusShardChanceAdd)}, 재료·룬·장비 드롭 확률 ×${(Math.round((1 + m.dropBonusAdd) * 100) / 100)}`,
    mods: { bonusShardChanceAdd: 0.06, dropBonusAdd: 0.05 },
  },
};
export const RUNE_IDS = Object.keys(RUNES);

/**
 * 6H 무기 소켓 히든 룬워드 8종. 한 무기 안에 runes가 모두 박히면(순서 무관) 켜지고 mods가 그 병종에 더해진다
 * 한 무기에 여러 개가 맞으면 룬을 많이 쓰는 것, 같으면 앞의 것 하나만. 효과는 조합에 쓴 룬 중 가장 낮은 등급을 따른다 (growth.js)
 * hint: 발견하기 전 도감에 보이는 추리 문구 (조합은 ???)
 */
export const FORGE_RUNEWORDS = {
  rockfall: {
    id: 'rockfall', name: '암반 붕괴', effect: '블록 피해·연쇄 파쇄', runes: ['runeStone', 'runePierce'],
    hint: '산을 무너뜨리는 건 단단함, 그리고 가장 깊은 곳까지 꿰뚫는 한 점.',
    mods: { blockDamageMul: 1.2, breakChainChanceAdd: 0.1 },
  },
  hellfire: {
    id: 'hellfire', name: '업화', effect: '화상·소폭발·마법 폭발', runes: ['runeEmber', 'runeFlame'],
    hint: '새겨진 불씨와 타오르는 불꽃이 만나면 재만 남는다.',
    mods: { damagePctAdd: 0.06, firePowerAdd: 0.5, blastRatioAdd: 0.2 },
  },
  absoluteZero: {
    id: 'absoluteZero', name: '절대 영도', effect: '보호막·피해 감소', runes: ['runeFrost', 'runeIron'],
    hint: '얼어붙은 쇠는 부러지지 않는다. 서리를 갑옷처럼 둘러라.',
    mods: { shieldPctAdd: 0.12, damageTakenMul: 0.9, icePowerAdd: 0.3 },
  },
  thunderclap: {
    id: 'thunderclap', name: '뇌명', effect: '공격 속도·전격', runes: ['runeBolt', 'runeWind'],
    hint: '구름을 몰고 오는 것과 구름 속에 쌓이는 것.',
    mods: { attackIntervalMul: 0.88, arcPowerAdd: 0.5 },
  },
  bloodOath: {
    id: 'bloodOath', name: '피의 맹세', effect: '흡혈·체력·몬스터 피해', runes: ['runeLeech', 'runeFang', 'runeIron'],
    hint: '물어뜯고, 마시고, 버텨라. 세 짐승의 맹세.',
    mods: { healOnKillAdd: 14, hpPctAdd: 0.22, monsterDamageMul: 1.18 },
  },
  abyssHunter: {
    id: 'abyssHunter', name: '심연 사냥꾼', effect: '보스 피해·보호막 관통', runes: ['runeAbyss', 'runePierce', 'runeFang'],
    hint: '보스에게서 얻은 어둠에, 방패를 꿰는 송곳과 이빨을 더하라.',
    mods: { bossHitPctAdd: 0.4, shieldPierceAdd: 0.25, damagePctAdd: 0.08 },
  },
  goldenVein: {
    id: 'goldenVein', name: '황금 광맥', effect: '파편·드롭 확률', runes: ['runeLuck', 'runeStone', 'runeWind'],
    hint: '행운은 돌을 많이, 그리고 빨리 두드리는 이의 편.',
    mods: { bonusShardChanceAdd: 0.18, dropBonusAdd: 0.15, blockDamageMul: 1.1 },
  },
  cataclysm: {
    id: 'cataclysm', name: '천지개벽', effect: '모든 피해·폭발·전격', runes: ['runeFlame', 'runeBolt', 'runeAbyss'],
    hint: '하늘의 번쩍임, 땅의 불길, 그리고 아래에서 올라오는 어둠.',
    mods: { damagePctAdd: 0.2, blastRatioAdd: 0.25, arcPowerAdd: 0.3, firePowerAdd: 0.3 },
  },
};
