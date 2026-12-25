import { AMBIENT } from './theme.js';
import { quality } from './quality.js';

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * 타이틀·로비 배경의 불씨와 수정 반짝임 (캔버스 2D). 화면 1/3 해상도로 그려 도트처럼 보이고 가볍다.
 * 위치는 번호와 시간으로만 정해 난수를 쓰지 않는다. 품질 '낮음'이나 움직임 줄이기 설정이면 그리지 않는다
 */
export class AmbientFx {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.frame = 0;
    this.mul = 1;
  }

  /** @param mul 개수 배율 (로비는 옅게) */
  start(mul = 1) {
    this.stop();
    this.mul = mul * quality.ambient;
    if (this.mul <= 0 || calm) return;
    let last = 0;
    const loop = (now) => {
      this.frame = requestAnimationFrame(loop);
      if (now - last < 1000 / AMBIENT.fps) return;
      last = now;
      this._draw(now / 1000);
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  _draw(sec) {
    const { canvas, ctx } = this;
    const w = Math.ceil(canvas.clientWidth / 3);
    const h = Math.ceil(canvas.clientHeight / 3);
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    ctx.clearRect(0, 0, w, h);
    const spread = (i, k) => (i * k) % 1;
    for (let i = 0; i < AMBIENT.embers * this.mul; i++) {
      const life = 5 + spread(i, 0.37) * 6;
      const t = (sec / life + spread(i, 0.618)) % 1;
      ctx.globalAlpha = Math.min(1, t * 6) * (1 - t) * 0.9;
      ctx.fillStyle = AMBIENT.emberColors[i % AMBIENT.emberColors.length];
      const size = i % 5 === 0 ? 2 : 1;
      ctx.fillRect(Math.round(spread(i, 0.754) * w + Math.sin(sec * 0.8 + i) * 6), Math.round(h * (1.02 - t * 0.9)), size, size);
    }
    for (let i = 0; i < AMBIENT.sparkles * this.mul; i++) {
      const pulse = Math.sin(sec * (0.8 + spread(i, 0.29)) + i * 2.1);
      if (pulse < 0.55) continue;
      ctx.globalAlpha = (pulse - 0.55) * 1.8;
      ctx.fillStyle = AMBIENT.sparkleColors[i % AMBIENT.sparkleColors.length];
      const x = Math.round(spread(i, 0.531) * w);
      const y = Math.round((0.15 + spread(i, 0.823) * 0.75) * h);
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillRect(x, y - 1, 1, 3);
    }
    ctx.globalAlpha = 1;
  }
}
