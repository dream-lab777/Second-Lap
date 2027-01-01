// 8A-2: 히든 장소는 탐사마다 전체 깊이에서 한 곳만, 단서는 50m 구간으로만. 보상 알림 줄이기
import { describe, expect, it } from 'vitest';
import { AbyssMap, TILE_CODES as T } from '../../src/core/abyss/AbyssMap.js';
import { AbyssSecrets } from '../../src/core/abyss/abyssSecrets.js';
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { defaultAbyss } from '../../src/core/abyss/abyssProfile.js';
import { ABYSS_BOSSES } from '../../src/data/abyssMonsters.js';
import { CRACK_HINT_SPAN, HIDDEN_PLACE_POOL } from '../../src/data/abyssVillages.js';
import { useSecret } from './secretHelper.js';
import { rewardNotice } from '../../src/view/missionHtml.js';

const SEEDS = Array.from({ length: 40 }, (_, i) => i * 977 + 3);

describe('깨진 틈의 단서', () => {
  it('50m 구간 하나만 말하고, 틈은 언제나 그 구간 안에 있다', () => {
    for (const seed of SEEDS) {
      const secrets = new AbyssSecrets(seed);
      for (let n = 0; n < 6; n++) {
        const { hint: [from, to], row } = secrets.at(n);
        expect(from % CRACK_HINT_SPAN).toBe(0);
        expect(to - from).toBe(50);
        expect(row).toBeGreaterThanOrEqual(from);
        expect(row + 1).toBeLessThan(to);
      }
    }
  });

  it('이정표는 실제 층대(35~39m 등)를 담지 않고 구간만 담는다', () => {
    const hints = [[0, 50], [100, 150], [200, 250], [300, 350], [400, 450]];
    for (const seed of SEEDS.slice(0, 12)) {
      const map = new AbyssMap(seed);
      const signs = Array.from({ length: 20 }, (_, i) => map.chunk(i).objects).flat().filter((o) => o.kind === 'signpost');
      expect(signs.map((o) => o.hint)).toEqual([hints[map.secrets.chosen]]);
      expect('rows' in signs[0]).toBe(false);
    }
  });
});

describe('히든 장소는 탐사마다 한 곳', () => {
  it('0~600m 전체에서 틈은 한 곳뿐이고 그 자리는 뽑힌 장소다', () => {
    for (const seed of SEEDS.slice(0, 8)) {
      const map = new AbyssMap(seed);
      const { crackX, row } = map.secrets.current;
      const cracks = [];
      for (let i = 0; i < 24; i++) map.chunk(i);
      for (let y = 0; y < 600; y++) for (let x = 0; x < map.width; x++) if (map.get(x, y) === T.secretCrack) cracks.push([x, y]);
      expect(cracks).toEqual([[crackX, row], [crackX, row + 1]]);
    }
  });

  it('다시 입장하면 다섯 곳 가운데 고르게 새로 뽑고, 같은 시드면 같다', () => {
    const count = Array(HIDDEN_PLACE_POOL).fill(0);
    for (let seed = 1; seed <= 1000; seed++) count[new AbyssSecrets(seed).chosen] += 1;
    for (const c of count) {
      expect(c).toBeGreaterThan(150);
      expect(c).toBeLessThan(250);
    }
    expect(new AbyssSecrets(77).chosen).toBe(new AbyssSecrets(77).chosen);
  });

  it('가 본 최고 깊이 안에서만 뽑는다. 처음 온 사람에게는 늘 첫 장소가 나온다', () => {
    const places = (reach) => {
      const seen = new Set();
      for (let seed = 1; seed <= 200; seed++) seen.add(new AbyssSecrets(seed, reach).chosen);
      return [...seen].sort();
    };
    expect(places(0)).toEqual([0]);
    expect(places(138)).toEqual([0]);
    expect(places(139)).toEqual([0, 1]);
    expect(places(262)).toEqual([0, 1, 2]);
    expect(places(339)).toEqual([0, 1, 2, 3]);
    expect(places(900)).toEqual([0, 1, 2, 3, 4]);
  });

  it('탐사는 세이브의 최고 깊이로 뽑고, 환생으로 한쪽이 0이 되어도 다른 기록을 본다', () => {
    const chosen = (bestDepth, maxDepth) => {
      const base = defaultAbyss();
      const profile = { ...base, bestDepth, classProgress: { ...base.classProgress, maxDepth } };
      return new Set(Array.from({ length: 30 }, (_, i) => new AbyssState({ profile, seed: i + 1 }).map.secrets.chosen));
    };
    expect(chosen(60, 60)).toEqual(new Set([0]));
    expect(chosen(0, 150)).toEqual(new Set([0, 1]));
    expect(chosen(150, 0)).toEqual(new Set([0, 1]));
  });

  it('안식처가 없는 탐사에서는 쓸 데 없는 석문 열쇠가 떨어지지 않는다', () => {
    const def = Object.values(ABYSS_BOSSES)[0];
    const keys = (chosen) => {
      let n = 0;
      for (let seed = 1; seed <= 30; seed++) {
        const s = new AbyssState({ profile: defaultAbyss(), seed });
        s.map.secrets.chosen = chosen;
        s.map.openGate = () => {};
        s._bossDown(s._addMonster(def, 5, 5, { boss: true, act: 1, gateY: 350 }));
        n += s.gateKeys;
      }
      return n;
    };
    expect(keys(0)).toBe(0);
    expect(keys(3)).toBeGreaterThan(5);
  });

  it('한 번 연 틈은 다시 열리지 않는다', () => {
    const map = new AbyssMap(11);
    const s = useSecret(map, 0);
    expect(map.openSecret(s.row)).toBeTruthy();
    expect(map.openSecret(s.row)).toBeNull();
  });
});

describe('보상 알림', () => {
  it('네 가지까지는 모두, 더 많으면 나머지를 종류 수로 줄인다', () => {
    const four = { essence: 10, rebirthEssence: 2, trialShards: 5, materials: { rockShard: 3 } };
    expect(rewardNotice(four).split(' · ')).toHaveLength(4);
    expect(rewardNotice(four)).not.toContain('외');
    expect(rewardNotice({ ...four, materials: { rockShard: 3, iceCrystal: 1, obsidian: 1 } })).toMatch(/ 외 \d종$/);
  });
});
