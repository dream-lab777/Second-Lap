// 4단계 대장간·룬워드용 재료. 판이 끝나면 영구 저장된다 (saveStorage의 'materials' 항목)
// 6H: 룬은 재료가 아니라 하나하나 등급·레벨을 가진 아이템이다 (data/runes.js, 세이브 forge.runes). 장비 드롭은 data/gearDrops.js
// kind: region 지역 주재료, byproduct 몬스터·보스 부산물, special 특수 재화
// boss: 보스 부산물 (대장간 제작 비용·분해 환원 규칙이 다르다)
// grade: 6Z-1 장비와 같은 5단계 등급 (룬·젬의 T1~T5와 다른 말). 색은 view/theme.js GRADE_VIEW
// id는 세이브에 그대로 저장되므로 바꾸지 않는다
/** 재료·재화 등급. short는 아이콘 모서리에 붙는 짧은 배지 */
export const MATERIAL_GRADES = {
  common: { name: '일반', short: '일반', rank: 1 },
  uncommon: { name: '고급', short: '고급', rank: 2 },
  rare: { name: '희귀', short: '희귀', rank: 3 },
  epic: { name: '에픽', short: '에픽', rank: 4 },
  legendary: { name: '전설', short: '전설', rank: 5 },
};
/** 재료가 아닌 재화의 등급 */
export const CURRENCY_GRADES = { shard: 'common', essence: 'rare', rebirthEssence: 'epic', ticket: 'legendary', trialShard: 'epic' }; // trialShard: 6Z-2 시련의 조각 (세이브 dpsChallenge.trialShards)

export const MATERIALS = {
  rockShard: { id: 'rockShard', name: '암석 파편', kind: 'region', grade: 'common' },
  iceCrystal: { id: 'iceCrystal', name: '빙결 수정', kind: 'region', grade: 'uncommon' },
  ancientGear: { id: 'ancientGear', name: '고대 톱니', kind: 'region', grade: 'uncommon' },
  obsidian: { id: 'obsidian', name: '화산 흑요석', kind: 'region', grade: 'rare' },

  miteJaw: { id: 'miteJaw', name: '진드기 턱뼈', kind: 'byproduct', grade: 'common' },
  beetleShell: { id: 'beetleShell', name: '딱정벌레 등갑', kind: 'byproduct', grade: 'uncommon' },
  golemCore: { id: 'golemCore', name: '골렘의 핵', kind: 'byproduct', grade: 'epic', boss: true },
  guardianHeart: { id: 'guardianHeart', name: '수호자의 심장', kind: 'byproduct', grade: 'legendary', boss: true },

  // 무기 소켓에 박힌 룬을 꺼낼 때 1개 쓴다 (4단계 대장간)
  runeExtractor: { id: 'runeExtractor', name: '룬 추출석', kind: 'special', grade: 'rare' },
  // 6Z-1 신화 장비 6종을 확정 제작하는 핵심 재료 (data/mythic.js). 심연 150m 아래와 토벌전에서만 나온다
  mythicCore: { id: 'mythicCore', name: '심연의 적핵', kind: 'special', grade: 'legendary' },
};

/**
 * 드롭 규칙. chance는 0~1, count는 개수(기본 1). 'theme.material', 'theme.rune'은 그 스테이지 테마의 재료와 룬(테마 룬 여러 종 중 무작위)
 * 룬(data/runes.js의 id)은 재료 대신 룬 아이템으로 들어오고, 등급은 gearDrops.js의 구간별 확률로 정한다
 * - midBlock: 중층(유물·둥지 포함) 블록 하나를 부술 때마다
 * - relicBlock: 묻힌 유물 블록을 부술 때 (중층 드롭과 따로 한 번 더)
 * - clear: 스테이지를 클리어했을 때
 * - clearNoBoss: 보스가 나오지 않는 스테이지를 클리어했을 때 추가로
 * - turret: 레이저 포탑을 부술 때
 * - monsters: 몬스터별 처치 보상. 보스 재료는 확정
 * - subBoss: 6I 준보스 처치 보상
 * 6I: 몬스터가 늘고 심연에서도 원정 룬이 나와서 룬 확률을 전의 약 40%로 낮췄다
 */
export const DROPS = {
  midBlock: [{ id: 'theme.material', chance: 0.06 }],
  relicBlock: [{ id: 'theme.rune', chance: 0.06 }, { id: 'runeLuck', chance: 0.03 }],
  clear: [
    { id: 'theme.material', chance: 1, count: 4 },
    { id: 'theme.rune', chance: 0.25 },
  ],
  clearNoBoss: [{ id: 'runeExtractor', chance: 0.15 }],
  // 레이저 포탑을 부술 때: 지역 재료 1~2개 확정 (MVP 4.5A)
  turret: [{ id: 'theme.material', chance: 1 }, { id: 'theme.material', chance: 0.5 }],
  monsters: {
    mite: [{ id: 'miteJaw', chance: 0.22 }, { id: 'runeWind', chance: 0.006 }, { id: 'runeLeech', chance: 0.006 }],
    beetle: [{ id: 'beetleShell', chance: 0.5 }, { id: 'runeIron', chance: 0.032 }, { id: 'runeFang', chance: 0.024 }],
    gravelCrab: [{ id: 'beetleShell', chance: 0.4 }, { id: 'theme.rune', chance: 0.03 }],
    caveShroom: [{ id: 'miteJaw', chance: 0.22 }, { id: 'theme.rune', chance: 0.006 }],
    icicleHare: [{ id: 'miteJaw', chance: 0.22 }, { id: 'theme.rune', chance: 0.006 }],
    frostCrab: [{ id: 'beetleShell', chance: 0.4 }, { id: 'theme.rune', chance: 0.03 }],
    gearBug: [{ id: 'miteJaw', chance: 0.22 }, { id: 'theme.rune', chance: 0.006 }],
    shieldDrone: [{ id: 'beetleShell', chance: 0.4 }, { id: 'theme.rune', chance: 0.03 }],
    emberLizard: [{ id: 'miteJaw', chance: 0.22 }, { id: 'theme.rune', chance: 0.006 }],
    magmaSnail: [{ id: 'beetleShell', chance: 0.4 }, { id: 'theme.rune', chance: 0.03 }],
    // 7F 심연에서 올라온 8종: 같은 둥지 몬스터와 같은 표
    ...Object.fromEntries(['oreSlime', 'sonicBat', 'caveMole', 'crystalSpider', 'frostSpirit', 'lavaImp', 'glowJelly', 'frostWolf'].map((id) => [id, [{ id: 'miteJaw', chance: 0.22 }, { id: 'theme.rune', chance: 0.006 }]])),
    ...Object.fromEntries(['fossilGolem', 'abyssWraith', 'ancientEye', 'flameScorpion', 'voidMoth'].map((id) => [id, [{ id: 'beetleShell', chance: 0.4 }, { id: 'theme.rune', chance: 0.03 }]])),
    mimic: [{ id: 'theme.material', chance: 1 }, { id: 'beetleShell', chance: 0.4 }, { id: 'theme.rune', chance: 0.03 }], // 7G 재료 수는 lootMul(3배)을 곱한다
    golem: [{ id: 'golemCore', chance: 1 }, { id: 'runeAbyss', chance: 0.4 }, { id: 'runeFang', chance: 0.4 }, { id: 'runeExtractor', chance: 1 }],
    guardian: [{ id: 'guardianHeart', chance: 1 }, { id: 'runeAbyss', chance: 0.4, count: 2 }, { id: 'runeExtractor', chance: 1 }],
    // 원정에 올라온 심연 보스: 그 스테이지의 골렘·수호자가 주던 부산물을 그대로 잇는다
    caveLord: [{ id: 'golemCore', chance: 1 }, { id: 'runeStone', chance: 0.4 }, { id: 'runeFang', chance: 0.4 }, { id: 'runeExtractor', chance: 1 }],
    crystalQueen: [{ id: 'guardianHeart', chance: 1 }, { id: 'golemCore', chance: 1 }, { id: 'runeWind', chance: 0.4, count: 2 }, { id: 'runeExtractor', chance: 1, count: 2 }],
    abyssColossus: [{ id: 'golemCore', chance: 1 }, { id: 'runeAbyss', chance: 0.4 }, { id: 'runeFlame', chance: 0.4 }, { id: 'runeExtractor', chance: 1 }],
  },
  subBoss: [{ id: 'theme.material', chance: 1, count: 3 }, { id: 'theme.rune', chance: 0.15 }, { id: 'runeExtractor', chance: 0.12 }],
};
