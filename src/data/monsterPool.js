// 7F 원정과 심연이 함께 쓰는 몬스터 목록: 일반·정예 24종과 보스 8종.
// 이름·도감·그림은 하나로 쓰고, 싸움 수치는 모드마다 따로 둔다 (원정 data/monsters.js, 심연 data/abyssMonsters.js).
// sheet: 도트 시트 역할 (public/assets/manifest.json의 role). 새 몬스터는 여기 한 줄 + 두 수치 파일 + 등장 자리 + 펫(data/abyssPets.js)
import { ABYSS_BOSSES, ABYSS_HIDDEN_BOSSES, ABYSS_MONSTERS } from './abyssMonsters.js';
import { MONSTERS } from './monsters.js';

const named = (ids, sheet, from) => ids.map((id) => [id, { id, name: from[id].name, sheet }]);

/** 일반·정예 24종 */
export const MONSTER_POOL = Object.fromEntries([
  ...named(['mite', 'beetle', 'gravelCrab', 'caveShroom', 'icicleHare', 'frostCrab', 'gearBug', 'shieldDrone', 'emberLizard', 'magmaSnail',
    'mimic', 'glowJelly', 'frostWolf', 'ancientEye', 'flameScorpion', 'voidMoth'], 'mob', MONSTERS),
  ...named(['oreSlime', 'sonicBat', 'caveMole', 'crystalSpider', 'frostSpirit', 'lavaImp', 'fossilGolem', 'abyssWraith'], 'abyssMonster', ABYSS_MONSTERS),
]);
export const MONSTER_POOL_IDS = Object.keys(MONSTER_POOL);

/** 보스 8종. home: 'raid' 원정 보스와 토벌전, 'act' 심연 Act 보스, 'hidden' 차원 포탈 히든 보스 */
export const BOSS_POOL = Object.fromEntries([
  ...named(['golem', 'guardian'], 'boss', MONSTERS).map(([id, b]) => [id, { ...b, home: 'raid' }]),
  ...named(Object.keys(ABYSS_BOSSES), 'abyssBoss', ABYSS_BOSSES).map(([id, b]) => [id, { ...b, home: 'act' }]),
  ...named(Object.keys(ABYSS_HIDDEN_BOSSES), 'abyssBoss', ABYSS_HIDDEN_BOSSES).map(([id, b]) => [id, { ...b, home: 'hidden' }]),
]);
export const BOSS_POOL_IDS = Object.keys(BOSS_POOL);

/** 몬스터·보스 하나 { id, name, sheet, home? }. 모르는 id면 null */
export const poolEntry = (id) => MONSTER_POOL[id] ?? BOSS_POOL[id] ?? null;
