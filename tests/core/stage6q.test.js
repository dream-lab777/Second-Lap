// MVP 6Q단계: 몸통·무기·주먹 한 덩어리, 컷 단위 자세(대기·걸음 2·준비·타격), 무기 비율과 레이어
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseManifest, smoothShrink } from '../../src/view/assetLoader.js';
import { ARMS, BODY_SNAP, HANDS, HELD, SWING } from '../../src/view/theme.js';
import { arcCells, armOf, armPose, beatOf, handDot, heldDots, snapPose, stepOf, swingPose } from '../../src/view/heldPose.js';
import { DOLL_VIEW, drawDoll } from '../../src/view/paperDoll.js';
import { HAND_SIZE, dropCrumbs, fistDots, fistTurn, partOf } from '../../src/view/handArt.js';
import { WEAPONS } from '../../src/data/weapons.js';

const manifest = parseManifest(JSON.parse(readFileSync(new URL('../../public/assets/manifest.json', import.meta.url), 'utf8')));
const bases = Object.values(manifest.sprites).filter((s) => ['unitBase', 'abyssBase'].includes(s.role));
const kinds = Object.keys(WEAPONS);
const STEPS = ['idle', 'walk0', 'walk1', 'lift', 'ready', 'swing', 'strike', 'follow'];
const range = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);

describe('6Q 컷 단위 자세', () => {
  it('어떤 순간에도 정해진 여덟 각도 가운데 하나만 나온다', () => {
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
      expect(seen.size, kind).toBe(new Set(allowed).size);
    }
  });

  it('원정은 들기 → 젖히기 → 내려치기 → 타격 → 따라가기 → 대기, 심연 영웅은 들기 없이 같은 순서다', () => {
    const order = (list) => list.filter((s, i) => s !== list[i - 1]);
    const exp = [...range(10).slice(1).map((ready) => stepOf({ ready })), ...range(50).map((t) => stepOf({ s: 1 - t }))];
    expect(order(exp)).toEqual(['lift', 'ready', 'swing', 'strike', 'follow', 'idle']);
    expect(order(range(50).map((t) => stepOf({ s: 1 - t, cast: true })))).toEqual(['ready', 'swing', 'strike', 'follow', 'idle']);
    expect(order(range(50).map((t) => stepOf({ s: 1 - t, moving: true, beat: 1 })))).toEqual(['strike', 'follow', 'walk1']);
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
      // 6T: 서 있을 때는 무기가 몸 앞, 휘두를 때는 팔 뒤. 주먹은 늘 무기 앞이다
      expect(H.front).toEqual(['idle', 'walk0', 'walk1']);
      expect(H.front.every((s) => STEPS.includes(s))).toBe(true);
      // 대기·걸음은 바깥으로 기울되 45도를 넘게 눕지 않는다 (머리가 넓은 곡괭이·망치가 얼굴을 가리지 않게)
      for (const rot of [H.idle, ...H.walk]) {
        expect(rot, kind).toBeGreaterThan(-Math.PI / 4);
        expect(rot, kind).toBeLessThanOrEqual(0);
      }
    }
  });

  it('몸통 9종 모두 대기 때 무기 머리가 허리보다 위에 있고, 몸 앞으로 지나치게 튀어나오지 않는다', () => {
    expect(bases).toHaveLength(9);
    for (const sheet of bases) {
      expect(HANDS[sheet.name], sheet.name).toBeTruthy();
      const [hx, hy] = handDot(sheet, 0);
      for (const kind of kinds) {
        const { rot } = snapPose(kind, 'idle');
        const reach = heldDots(kind, sheet) * HELD[kind].head;
        const a = rot - Math.PI / 4;
        expect(hy + Math.sin(a) * reach, `${sheet.name} ${kind}`).toBeLessThan(-sheet.bodyHeight * 0.48);
        expect(hx + Math.cos(a) * reach, `${sheet.name} ${kind}`).toBeLessThan(sheet.frameWidth * 0.6);
      }
    }
  });

  it('주먹은 손잡이와 직각으로 감고 손 자리가 가운데이며, 베기 잔상은 도트 칸에 맞는다', () => {
    const half = HAND_SIZE >> 1;
    for (const { name } of bases) {
      const dots = fistDots(name);
      expect(dots.some(([x, y]) => x === 0 && y === 0)).toBe(true);
      expect(dots.every(([x, y]) => Math.abs(x) <= half && Math.abs(y) <= half), name).toBe(true);
    }
    expect(fistTurn(-Math.PI / 4)).toBe(0); // 무기를 똑바로 세운 각도에서 그림 그대로
    for (const kind of kinds) {
      const cells = arcCells(kind, bases[0]);
      expect(cells.length).toBeGreaterThan(20);
      expect(cells.every(([x, y, a]) => Number.isInteger(x) && Number.isInteger(y) && a > 0 && a <= 1)).toBe(true);
    }
  });
});

describe('6U 어깨에서 무기까지 이어진 팔', () => {
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  it('몸통 9종 모두 팔 자리가 있고, 어떤 컷에서도 위팔과 아래팔의 길이가 그대로다', () => {
    for (const sheet of bases) {
      expect(ARMS[sheet.name], sheet.name).toBeTruthy();
      for (const kind of kinds) for (const step of STEPS) {
        const { frame, arm } = snapPose(kind, step);
        const joint = armOf(sheet.name, frame);
        const pose = armPose(sheet, frame, arm);
        expect(far(pose.shoulder, pose.elbow)).toBeCloseTo(far(joint.shoulder, joint.elbow));
        expect(far(pose.elbow, pose.hand)).toBeCloseTo(far(joint.elbow, joint.hand));
      }
      const still = armPose(sheet, 1, [0, 0]).hand;
      handDot(sheet, 1).forEach((v, i) => expect(still[i]).toBeCloseTo(v));
    }
  });

  it('손과 무기가 함께 움직인다: 젖히면 손이 올라가고, 내려칠수록 손과 무기 각도가 같이 내려간다', () => {
    for (const sheet of bases) for (const kind of kinds) {
      const down = ['ready', 'swing', 'strike', 'follow'].map((step) => {
        const { frame, arm, rot } = snapPose(kind, step);
        return { y: armPose(sheet, frame, arm).hand[1], rot };
      });
      for (let i = 1; i < down.length; i++) {
        expect(down[i].y, `${sheet.name} ${kind} ${i}`).toBeGreaterThan(down[i - 1].y);
        expect(down[i].rot).toBeGreaterThan(down[i - 1].rot);
      }
    }
  });

  it('도트마다 몸·위팔·아래팔 가운데 적어도 한 곳에 들어가고, 관절에서는 겹친다', () => {
    for (const { name } of bases) for (const frame of [0, 1]) {
      const joint = armOf(name, frame);
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
        const part = partOf(joint, x, y);
        if (!(part.body || part.upper || part.fore)) throw new Error(`${name} ${x},${y}`);
      }
      expect(partOf(joint, ...joint.shoulder)).toMatchObject({ body: true, upper: true });
      expect(partOf(joint, ...joint.elbow)).toMatchObject({ upper: true, fore: true });
      expect(partOf(joint, ...joint.hand)).toEqual({ body: false, upper: false, fore: true });
    }
  });

  it('떼어 낸 자리의 부스러기 도트만 지운다', () => {
    const data = new Uint8ClampedArray(5 * 1 * 4);
    for (const x of [0, 1, 4]) data[x * 4 + 3] = 255;
    dropCrumbs(data, 5, 1);
    expect([0, 1, 4].map((x) => data[x * 4 + 3])).toEqual([255, 255, 0]);
  });
});

describe('6T 줄여 그리는 그림의 필터', () => {
  it('밉맵은 한 변이 2의 거듭제곱인 그림에만 건다 (48×48에 걸면 검은 네모가 된다)', () => {
    const gl = { LINEAR: 'linear', LINEAR_MIPMAP_NEAREST: 'mip' };
    const filterOf = (size) => {
      let used = null;
      smoothShrink(gl, { width: size, height: size, update: (...args) => { used = args[6]; } });
      return used;
    };
    expect(filterOf(64)).toBe('mip');
    expect(filterOf(48)).toBe('linear');
  });
});

describe('6Q 페이퍼돌 캔버스', () => {
  const paint = (kind, cut) => {
    const calls = [];
    const ctx = new Proxy({ getTransform: () => ({ a: 1 }) }, {
      get: (t, k) => t[k] ?? ((...args) => { calls.push([k, ...args]); return { addColorStop() {} }; }),
      set: () => true,
    });
    drawDoll(ctx, { body: 'body', sheet: bases[0], weapon: 'weapon', uppers: ['upper', 'upper'], fores: ['fore', 'fore'], fist: 'hand', grip: [0.25, 0.75], look: { weapon: { kind, glow: 2, element: 'ice' } } }, cut);
    return { order: calls.filter(([k]) => k === 'drawImage').map(([, img]) => img), calls };
  };

  it('몸통·무기를 한 캔버스에 그리고, 주먹은 늘 맨 위에서 손잡이를 덮는다', () => {
    for (const kind of kinds) {
      expect(paint(kind, 'strike').order).toEqual(['weapon', 'body', 'upper', 'fore', 'hand']);
      expect(paint(kind, 'idle').order).toEqual(['body', 'weapon', 'upper', 'fore', 'hand']);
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
