// 화면에 보이는 숫자 모양. Phaser를 쓰지 않는 순수 함수라 테스트에서 바로 부를 수 있다

/** 소수 첫째 자리까지, .0은 뗀다 (1.0 → 1, 1.25 → 1.3) */
const oneDecimal = (v) => {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
};

/**
 * 떠오르는 피해 숫자 (MVP 5C): 1,000 이상은 1.2k, 1,000,000 이상은 1.2M (원정·심연 공통).
 * 1,000 아래는 예전처럼 10 이상이면 정수, 그 아래는 소수 첫째 자리까지.
 * 반올림해서 단위가 넘어가면 다음 단위로 쓴다 (999.96k → 1M, 999.6 → 1k)
 */
export function formatDamage(amount) {
  const n = Math.abs(Number(amount) || 0);
  const sign = amount < 0 ? '-' : '';
  if (n >= 999950) return `${sign}${oneDecimal(n / 1e6)}M`;
  if (Math.round(n) >= 1000) return `${sign}${oneDecimal(n / 1e3)}k`;
  if (n >= 10) return `${sign}${Math.round(n)}`;
  return `${sign}${oneDecimal(n)}`;
}
