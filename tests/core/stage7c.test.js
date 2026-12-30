// 7C 화면 전체 단일 스크롤: 휴대폰 규칙이 다시 부분 스크롤로 돌아가지 않게 CSS를 글로 검사한다
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAVE_VERSION } from '../../src/core/saveStorage.js';
import { ABYSS_VIEW } from '../../src/view/theme.js';

const css = (name) => readFileSync(new URL(`../../src/${name}.css`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const scroll = css('scroll');

describe('7C 단일 스크롤', () => {
  it('저장 모양은 그대로다', () => expect(SAVE_VERSION).toBe(7));

  it('휴대폰에서 밀리는 상자는 로비 본문 하나고, 안쪽 목록은 펼쳐진다', () => {
    const phone = scroll.slice(0, scroll.indexOf('#lobby-settings'));
    expect(phone.match(/overflow(-y)?: (hidden )?auto/g)).toHaveLength(1);
    expect(phone).toMatch(/#lobby #lobby-body \{ overflow: hidden auto;[^}]*overscroll-behavior-y: contain/);
    for (const box of ['.pane {', ':is(.scroll, .bag-scroll)', '.dps-ranks']) expect(phone).toContain(`#lobby-body ${box === '.pane {' ? '.pane { overflow: visible' : box.startsWith(':is') ? '.pane > ' + box : box}`);
  });

  it('본문 안에 붙어 있는 줄과 옆으로 미는 젬 보관함이 없다', () => {
    for (const name of ['lobby', 'scroll']) {
      expect(css(name)).not.toMatch(/position: sticky/);
      expect(css(name)).not.toMatch(/pan-x|scroll-snap/);
    }
  });

  it('화면 높이는 주소창을 뺀 dvh로 잰다', () => {
    for (const name of ['style', 'lobby', 'hud', 'itemModal', 'scroll', 'skin']) expect(css(name).replaceAll('height: 100vh; height: 100dvh', '')).not.toMatch(/\d(?<!d)vh/);
  });

  it('손가락은 쓸면 화면을 밀고, 잠깐 누르면 젬을 집는다', () => {
    expect(scroll).toMatch(/:is\(\.sb-tile, \.sb-socket\) \{ touch-action: pan-y/);
    expect(ABYSS_VIEW.board.holdMs).toBeGreaterThan(120);
    expect(ABYSS_VIEW.board.holdMs).toBeLessThan(400);
  });
});
