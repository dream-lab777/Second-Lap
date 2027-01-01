// 8A-2: 히든 장소는 탐사마다 장소별로 한 번만, 단서는 50m 구간으로만. 보상 알림 줄이기
import { describe, expect, it } from 'vitest';
import { AbyssMap, TILE_CODES as T } from '../../src/core/abyss/AbyssMap.js';
import { AbyssSecrets } from '../../src/core/abyss/abyssSecrets.js';
import { CRACK_HINT_SPAN } from '../../src/data/abyssVillages.js';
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
    const map = new AbyssMap(7);
    const signs = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].flatMap((i) => map.chunk(i).objects).filter((o) => o.kind === 'signpost');
    expect(signs.map((o) => o.hint)).toEqual([[0, 50], [100, 150], [200, 250], [300, 350]]);
    expect(signs.every((o) => !('rows' in o))).toBe(true);
  });
});

describe('히든 장소는 탐사마다 한 번', () => {
  it('깊이 450m까지 같은 장소의 틈이 두 번 나오지 않는다', () => {
    for (const seed of SEEDS.slice(0, 8)) {
      const map = new AbyssMap(seed);
      const rows = [];
      for (let i = 0; i < 18; i++) map.chunk(i);
      for (let n = 0; n < 5; n++) {
        const s = map.secrets.at(n);
        rows.push(s.row);
        expect(map.get(s.crackX, s.row)).toBe(T.secretCrack);
      }
      let cracks = 0;
      for (let y = 0; y < 450; y++) for (let x = -5; x < 80; x++) if (map.get(x, y) === T.secretCrack) cracks++;
      expect(cracks).toBe(5 * 2); // 장소 5곳 × 세로 2칸
      expect(new Set(rows).size).toBe(5);
    }
  });

  it('한 번 연 틈은 다시 열리지 않는다', () => {
    const map = new AbyssMap(11);
    const s = map.secrets.at(0);
    map.chunk(1);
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
