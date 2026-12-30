import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PIXEL } from '../../src/view/theme.js';

const read = (name) => readFileSync(new URL(`../../src/${name}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const layouts = ['style.css', 'lobby.css', 'hud.css', 'itemModal.css', 'scroll.css'];

describe('디자인 시스템 (skin.css)', () => {
  it('DOM과 캔버스가 같은 글꼴 하나만 쓴다', () => {
    expect(read('style.css')).toContain(`--font-game: ${PIXEL.font};`);
    for (const file of [...layouts, 'skin.css']) {
      const families = [...read(file).matchAll(/font-family:\s*([^;}]+)/g)].map((m) => m[1].trim());
      expect(families.every((f) => f === 'var(--font-game)'), file).toBe(true);
    }
  });

  it('글자 크기는 토큰으로, 굵기는 글꼴에 있는 400·700만 쓴다', () => {
    for (const file of layouts) {
      const css = read(file);
      expect(css.match(/font-size:\s*[\d.]+px/g), file).toBeNull();
      const weights = [...css.matchAll(/font-weight:\s*(\w+)/g)].map((m) => m[1]);
      expect(weights.every((w) => w === '400' || w === '700'), file).toBe(true);
    }
  });

  it('배치 파일은 base 층에 있고 모서리를 따로 정하지 않는다', () => {
    const ui = read('ui.css');
    for (const file of layouts) {
      expect(ui).toContain(`@import './${file}' layer(base);`);
      expect(read(file).match(/border-radius:(?! 50%)/g), file).toBeNull();
    }
  });
});
