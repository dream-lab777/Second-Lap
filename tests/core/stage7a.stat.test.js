import { describe, it, expect } from 'vitest';
import { STAT_INFO } from '../../src/data/statInfo.js';
import { ABYSS_CHESTS, ABYSS_STATS } from '../../src/data/abyssBalance.js';
import { ICON_OF, RESIST } from '../../src/view/statArt.js';
import { placeTip, statAttrs, statTipHtml } from '../../src/view/statTooltip.js';
import { GameState } from '../../src/core/GameState.js';
import { chooseRelic } from '../../src/core/commands.js';
import { expeditionSetup } from '../../src/core/dpsChallenge.js';

describe('7A 스탯 설명', () => {
  it('화면에 나오는 모든 스탯에 한 줄 설명이 있다', () => {
    const names = [...Object.keys(ICON_OF), ...Object.keys(RESIST), ...Object.values(ABYSS_STATS).map((s) => s.name)];
    for (const name of names) {
      expect(STAT_INFO[name]?.length, name).toBeGreaterThan(8);
      expect(STAT_INFO[name].length, name).toBeLessThanOrEqual(45);
    }
  });

  it('비교 중이면 지금 값과 바꾼 값을 같이 보여 준다', () => {
    expect(statAttrs('없는 스탯')).toBe('');
    expect(statAttrs('체력', { value: '30', from: '22', good: true })).toContain('data-stat-diff="22 → 30"');
    expect(statTipHtml({ stat: '체력' })).not.toContain('비교');
    expect(statTipHtml({ stat: '체력', statDiff: '22 → 30', statGood: '1' })).toContain('class="up"');
  });

  it('말풍선은 어느 칩에서든 화면 밖으로 나가지 않고, 위가 좁으면 아래에 뜬다', () => {
    const view = { width: 390, height: 844 };
    const tip = { width: 250, height: 64 };
    for (const left of [0, 60, 180, 340]) for (const top of [0, 40, 400, 815]) {
      const at = placeTip({ left, top, width: 48, height: 26 }, tip, view);
      expect(at.left).toBeGreaterThanOrEqual(0);
      expect(at.left + tip.width).toBeLessThanOrEqual(view.width);
      expect(at.top).toBeGreaterThanOrEqual(0);
      expect(at.top + tip.height).toBeLessThanOrEqual(view.height);
    }
    expect(placeTip({ left: 180, top: 10, width: 48, height: 26 }, tip, view).below).toBe(true);
    expect(placeTip({ left: 180, top: 400, width: 48, height: 26 }, tip, view).below).toBe(false);
  });
});

describe('7A 연락장 확정 수치', () => {
  it('금색 상자는 0m 25%에서 250m 35%로 오른다', () => {
    const { normal, golden } = ABYSS_CHESTS.tiers;
    const share = (y) => {
      const [n, g] = [normal, golden].map((t) => t.weight.base + t.weight.perMeter * y);
      return g / (n + g);
    };
    expect(share(0)).toBeCloseTo(0.25, 2);
    expect(share(250)).toBeCloseTo(0.35, 2);
  });

  it('딜 측정 원정의 시작 유물 후보는 같은 주에는 같고 다른 주에는 다르다', () => {
    const offers = (date, seed) => {
      const s = new GameState({ seed, ...expeditionSetup(date) });
      const seen = [];
      while (s.relicOffer) {
        seen.push(s.relicOffer.map((o) => `${o.id}★${o.star}`).join());
        s.applyCommand(chooseRelic(s.relicOffer[0].id));
      }
      return seen;
    };
    const mon = offers('2026-12-28', 1);
    expect(mon).toHaveLength(2);
    expect(offers('2027-01-03', 99)).toEqual(mon); // 같은 ISO 주의 일요일, 다른 판
    expect(offers('2027-01-04', 1)).not.toEqual(mon);
  });
});
