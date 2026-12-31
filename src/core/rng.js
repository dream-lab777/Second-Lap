/** 시드 고정 난수 (mulberry32). 같은 시드면 같은 판이 나온다 */
export function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 글자 → 시드 (FNV-1a). 같은 글자면 늘 같은 난수가 나온다 */
export function seedOf(text) {
  let h = 0x811c9dc5;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 0x01000193);
  return h >>> 0;
}

/** weights의 비율대로 하나를 골라 그 번호를 돌려준다 (합이 1이나 100이 아니어도 된다) */
export function pickWeighted(weights, rng) {
  let roll = rng() * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll < 0) return i;
  }
  return weights.length - 1;
}

/** list에서 n개를 겹치지 않게 뽑는다 */
export function sample(rng, list, n) {
  const left = [...list];
  return Array.from({ length: Math.min(n, left.length) }, () => left.splice(Math.floor(rng() * left.length), 1)[0]);
}
