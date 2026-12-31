// 7E-2 도감 수집 보너스. 원정과 심연에 함께, 영구히 붙는다. 계산은 core/codexProgress.js

/**
 * 전체 도감 달성률(%)이 pct에 닿을 때마다 하나씩 더해진다
 * bonus: damage 모든 피해, hp 최대 체력, mining 블록 피해·채굴력, exp 영웅 경험치와 룬·젬 사용 경험치 (0.02 = +2%)
 */
export const CODEX_STEPS = [
  { pct: 10, bonus: { damage: 0.02 }, text: '모든 피해 +2%' },
  { pct: 25, bonus: { hp: 0.02 }, text: '최대 체력 +2%' },
  { pct: 50, bonus: { mining: 0.02 }, text: '블록·채굴 피해 +2%' },
  { pct: 75, bonus: { exp: 0.05 }, text: '경험치 +5%' },
  { pct: 100, bonus: { damage: 0.03, hp: 0.03, mining: 0.03, exp: 0.03 }, text: '피해·체력·채굴·경험치 +3%' },
];

/** 고대 석판 10편을 모두 읽으면. essence는 심연의 정수를 얻는 모든 곳(탐사·딜 측정·미션·업적)에 붙는다 */
export const ARCHIVIST = { name: '심연의 기록자', bonus: { essence: 0.1 }, text: '모든 정수 획득 +10%' };
