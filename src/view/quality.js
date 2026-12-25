import { GRAPHICS } from './theme.js';

/** 파티클 수 줄이기. 소수점은 다음 요청으로 넘겨, 3개씩 자주 튀는 부스러기도 비율대로 준다 (난수 없음) */
export class ParticleBudget {
  constructor(mul) {
    this.mul = mul;
    this.carry = 0;
  }

  take(count) {
    const want = count * this.mul + this.carry;
    const n = Math.floor(want + 1e-9);
    this.carry = want - n;
    return n;
  }
}

/** 지금 그래픽 품질 (세이브 settings.graphicsQuality). 장면을 새로 만들 때 읽는다 */
export const quality = { id: 'high', ...GRAPHICS.high, budget: new ParticleBudget(GRAPHICS.high.particles) };

export function setQuality(id) {
  const preset = GRAPHICS[id] ?? GRAPHICS.high;
  Object.assign(quality, { id: GRAPHICS[id] ? id : 'high' }, preset, { budget: new ParticleBudget(preset.particles) });
  if (typeof document !== 'undefined') document.documentElement.dataset.gfx = quality.id; // CSS 반짝임·그림자도 따른다
}
