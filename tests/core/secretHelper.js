// 7G 테스트 도우미: 깨진 틈을 부수고 숨은 마을에 들어간 판
import { AbyssState } from '../../src/core/abyss/AbyssState.js';
import { TILE_CODES as T } from '../../src/core/abyss/AbyssMap.js';
import { defaultAbyss } from '../../src/core/abyss/abyssProfile.js';
import { ABYSS_MAP } from '../../src/data/abyssBalance.js';
import { VILLAGE_IDS, VILLAGE_LAYOUT } from '../../src/data/abyssVillages.js';
import { TICK_MS } from '../../src/data/balance.js';

export const place = (s, x, y) => Object.assign(s.hero, { x, y, prevX: x, prevY: y });

/** 이번 탐사의 히든 장소를 n번째로 정한다. 이미 만든 청크에도 틈을 새긴다 */
export function useSecret(map, n) {
  map.secrets.chosen = n;
  const secret = map.secrets.at(n);
  map.chunk(Math.floor(secret.row / ABYSS_MAP.chunkRows));
  if (!secret.open) for (let k = 0; k < VILLAGE_LAYOUT.crackRows; k++) map.set(secret.crackX, secret.row + k, T.secretCrack);
  return secret;
}

/** n번째 비밀을 뚫는다 (채굴 경로 그대로) */
export function breakCrack(s, n) {
  const secret = useSecret(s.map, n);
  while (!secret.open) s._hitTile(secret.crackX, secret.row, 50);
  return secret;
}

/** 마을 한가운데에 선 판. 몬스터는 치운다 */
export function inVillage(id, profile = defaultAbyss(), seed = 7) {
  const s = new AbyssState({ profile, seed });
  const v = breakCrack(s, typeof id === 'number' ? id : VILLAGE_IDS.indexOf(id));
  place(s, v.x, v.y + 1);
  s.update(TICK_MS);
  s.monsters = [];
  return { s, v };
}

/** 마을 물건 옆에 선다 */
export function goTo(s, kind) {
  const o = s.activeObjects.find((e) => e.kind === kind && (!s.village || e.secret === s.village));
  place(s, o.x, o.y);
  return o;
}

export const drain = (s, type) => s.drainEvents().filter((e) => e.type === type);
