// MVP 6Q단계: 몸통·무기·주먹 한 덩어리, 컷 단위 자세(대기·걸음 2·준비·타격), 무기 비율과 레이어
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseManifest } from '../../src/view/assetLoader.js';
import { BODY_SNAP, HANDS, HELD, SWING } from '../../src/view/theme.js';
import { arcCells, beatOf, handDot, heldDots, snapPose, stepOf, swingPose } from '../../src/view/heldPose.js';
import { DOLL_VIEW, drawDoll } from '../../src/view/paperDoll.js';
import { HAND_SIZE, handOrigin, inHand } from '../../src/view/handArt.js';
import { WEAPONS } from '../../src/data/weapons.js';

const manifest = parseManifest(JSON.parse(readFileSync(new URL('../../public/assets/manifest.json', import.meta.url), 'utf8')));
const bases = Object.values(manifest.sprites).filter((s) => ['unitBase', 'abyssBase'].includes(s.role));
const kinds = Object.keys(WEAPONS);
const STEPS = ['idle', 'walk0', 'walk1', 'ready', 'strike'];
const range = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);

describe('6Q 컷 단위 자세', () => {
  it('어떤 순간에도 정해진 다섯 각도 가운데 하나만 나온다', () => {
    for (const kind of kinds) {
      const allowed = new Set(STEPS.map((s) => snapPose(kind, s).rot));
      const seen = new Set();
      for (const cast of [false, true]) {
        for (const v of range(200)) {
          seen.add(swingPose(kind, { s: v, cast }).rot);
          seen.add(swingPose(kind, { ready: v }).rot);
          seen.add(swingPose(kind, { moving: true, beat: beatOf(v * 5000, SWING.walkMs) }).rot);
        }
      }
      expect([...seen].every((r) => allowed.has(r)), kind).toBe(true);
      expect(seen.size, kind).toBe(5);
    }
  });

  it('원정은 준비 → 타격 → 대기, 심연 영웅은 동작 안에서 준비 → 타격 → 대기 순서다', () => {
    const order = (list) => list.filter((s, i) => s !== list[i - 1]);
    const exp = [...range(10).slice(1).map((ready) => stepOf({ ready })), ...range(50).map((t) => stepOf({ s: 1 - t }))];
    expect(order(exp)).toEqual(['ready', 'strike', 'idle']);
    expect(order(range(50).map((t) => stepOf({ s: 1 - t, cast: true })))).toEqual(['ready', 'strike', 'idle']);
    expect(order(range(50).map((t) => stepOf({ s: 1 - t, moving: true, beat: 1 })))).toEqual(['strike', 'walk1']);
  });

  it('타격 컷은 60fps로 2프레임 넘게 붙잡고, 베기 잔상은 그보다 먼저 사라진다', () => {
    expect(SWING.strikeUntil * 190).toBeGreaterThan(33); // 가장 짧은 곡괭이 동작 190ms
    expect(SWING.arcUntil).toBeLessThan(SWING.strikeUntil);
    expect(SWING.castArc).toBeLessThan(SWING.castStrike);
    expect(swingPose('sword', { s: 1 }).arc).toBe(true);
    expect(swingPose('sword', { s: 1 - SWING.strikeUntil * 0.95 }).arc).toBe(false);
    expect(swingPose('sword', { s: 0.9, cast: true }).arc).toBe(false);
  });

  it('준비 컷은 뒤로 젖히고 타격 컷은 앞으로 나간다. 걸음은 두 컷이고 1~2도트만 뜬다', () => {
    expect(BODY_SNAP.ready.tilt).toBeLessThan(0);
    expect(BODY_SNAP.ready.push).toBeLessThan(0);
    expect(BODY_SNAP.strike.tilt).toBeGreaterThan(0);
    expect(BODY_SNAP.strike.push).toBeGreaterThan(0);
    expect(Math.abs(BODY_SNAP.walk1.lift - BODY_SNAP.walk0.lift)).toBeLessThanOrEqual(2);
    expect([0, 1, 2, 3].map((i) => beatOf(i * SWING.walkMs + 1, SWING.walkMs))).toEqual([0, 1, 0, 1]);
  });
});

describe('6Q 무기 비율·거치·레이어', () => {
  const size = { pickaxe: [0.62, 0.68], sword: [0.66, 0.72], hammer: [0.66, 0.74], mage: [0.64, 0.72] };

  it('무기 4종의 크기와 컷별 각도, 앞뒤 순서가 정해져 있다', () => {
    for (const kind of kinds) {
      const H = HELD[kind];
      expect(H.size, kind).toBeGreaterThanOrEqual(size[kind][0]);
      expect(H.size, kind).toBeLessThanOrEqual(size[kind][1]);
      expect(H.walk).toHaveLength(2);
      expect(H.ready).toBeLessThan(H.idle);
      expect(H.strike).toBeGreaterThan(H.idle);
      expect(H.front).toContain('strike');
      expect(H.front.every((s) => STEPS.includes(s))).toBe(true);
      // 대기·걸음은 똑바로 선 각도(-45도)에서 ±20도 안: 앞으로 길게 눕지 않는다
      for (const rot of [H.idle, ...H.walk]) expect(Math.abs(rot + Math.PI / 4), kind).toBeLessThan(0.35);
    }
  });

  it('몸통 9종 모두 대기 때 무기 머리가 어깨보다 위에 있고, 몸 앞으로 튀어나오지 않는다', () => {
    expect(bases).toHaveLength(9);
    for (const sheet of bases) {
      expect(HANDS[sheet.name], sheet.name).toBeTruthy();
      const [hx, hy] = handDot(sheet, 0);
      for (const kind of kinds) {
        const { rot } = snapPose(kind, 'idle');
        const reach = heldDots(kind, sheet) * HELD[kind].head;
        const a = rot - Math.PI / 4;
        expect(hy + Math.sin(a) * reach, `${sheet.name} ${kind}`).toBeLessThan(-sheet.bodyHeight * 0.55);
        expect(hx + Math.cos(a) * reach, `${sheet.name} ${kind}`).toBeLessThan(sheet.frameWidth / 2);
      }
    }
  });

  it('손은 몸 그림에서 손 자리를 가운데로 둥글게 오리고, 베기 잔상은 도트 칸에 맞는다', () => {
    const mid = HAND_SIZE >> 1;
    for (const s of bases) {
      for (const f of [0, 1]) {
        const [ox, oy] = handOrigin(s.name, f);
        expect([ox + mid, oy + mid], s.name).toEqual(HANDS[s.name][f ? 'act' : 'idle']);
        expect(inHand(s.name, f, 0, 0)).toBe(true);
        expect(inHand(s.name, f, mid, mid), s.name).toBe(false); // 네모가 아니라 둥글다
        expect(HANDS[s.name].grab[f]).toBeLessThanOrEqual(mid);
      }
    }
    for (const kind of kinds) {
      const cells = arcCells(kind, bases[0]);
      expect(cells.length).toBeGreaterThan(20);
      expect(cells.every(([x, y, a]) => Number.isInteger(x) && Number.isInteger(y) && a > 0 && a <= 1)).toBe(true);
    }
  });
});

describe('6Q 페이퍼돌 캔버스', () => {
  const paint = (kind, cut) => {
    const calls = [];
    const ctx = new Proxy({ getTransform: () => ({ a: 1 }) }, {
      get: (t, k) => t[k] ?? ((...args) => { calls.push([k, ...args]); return { addColorStop() {} }; }),
      set: () => true,
    });
    drawDoll(ctx, { body: 'body', sheet: bases[0], weapon: 'weapon', hands: ['hand', 'hand'], grip: [0.25, 0.75], look: { weapon: { kind, glow: 2, element: 'ice' } } }, cut);
    return { order: calls.filter(([k]) => k === 'drawImage').map(([, img]) => img), calls };
  };

  it('몸통·무기를 한 캔버스에 그리고, 무기가 앞이면 손을 그 위에 얹고 뒤면 몸의 손이 덮는다', () => {
    for (const kind of kinds) {
      expect(paint(kind, 'strike').order).toEqual(['body', 'weapon', 'hand']);
      expect(paint(kind, 'idle').order).toEqual(HELD[kind].front.includes('idle') ? ['body', 'weapon', 'hand'] : ['weapon', 'body']);
    }
  });

  it('되풀이하는 컷이 모두 그려지는 컷이고, 휘두른 무기 끝이 캔버스 안에 들어온다', () => {
    for (const [cut, ms] of SWING.loop) {
      expect(ms).toBeGreaterThan(0);
      expect(paint('sword', cut).order.slice(0, 2).sort()).toEqual(['body', 'weapon']);
    }
    for (const sheet of bases) {
      for (const kind of kinds) {
        const [hx] = handDot(sheet, 1);
        const right = (1 - sheet.anchor[0]) * sheet.frameWidth + DOLL_VIEW.right;
        expect(hx + heldDots(kind, sheet) * HELD[kind].head * 1.2 + DOLL_VIEW.push, `${sheet.name} ${kind}`).toBeLessThan(right);
      }
    }
  });
});
