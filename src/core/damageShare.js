// 7E-1 결과 창의 딜 기여도: 누가 얼마나 때렸는지 모은다. 순수 로직

/** 원정 막대의 심연 영웅 항목 (소환권으로 불러 실제로 때렸을 때만 나온다) */
export const HERO_KEY = 'hero';
/** 심연 막대의 네 항목 */
export const ABYSS_SHARE_KEYS = ['basic', 'q', 'e', 'pet'];

/** 합이 100이 되도록 반올림한 퍼센트 { key: 정수 }. shares는 합이 1인 비율, 모두 0이면 모두 0 */
export function sharePercents(shares) {
  const rows = Object.entries(shares).map(([id, v]) => ({ id, whole: Math.floor(v * 100), rest: (v * 100) % 1 }));
  if (rows.every((r) => shares[r.id] === 0)) return Object.fromEntries(rows.map((r) => [r.id, 0]));
  const left = 100 - rows.reduce((n, r) => n + r.whole, 0);
  [...rows].sort((a, b) => b.rest - a.rest).slice(0, left).forEach((r) => { r.whole += 1; });
  return Object.fromEntries(rows.map((r) => [r.id, r.whole]));
}

export class DamageTally {
  /** @param keys 늘 보이는 항목 (피해가 0이어도 줄이 나온다) */
  constructor(keys) {
    this.amounts = Object.fromEntries(keys.map((key) => [key, 0]));
    this.keys = keys;
  }

  add(key, amount) {
    if (amount > 0) this.amounts[key] = (this.amounts[key] ?? 0) + amount;
  }

  /** @returns {{ rows: [{ key, amount, pct }], mvp }} 많이 때린 순서. mvp는 keys 가운데 가장 많이 때린 항목 (아무도 못 때렸으면 null) */
  result() {
    const total = Object.values(this.amounts).reduce((a, b) => a + b, 0);
    const pct = sharePercents(Object.fromEntries(Object.entries(this.amounts).map(([key, v]) => [key, total ? v / total : 0])));
    const rows = Object.entries(this.amounts).map(([key, amount]) => ({ key, amount: Math.round(amount), pct: pct[key] })).sort((a, b) => b.amount - a.amount);
    return { rows, mvp: rows.find((r) => this.keys.includes(r.key) && r.amount > 0)?.key ?? null };
  }
}
