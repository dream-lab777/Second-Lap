// 6Z 30초 거대 암석 딜 측정: 시간, 준비물, 등급 기준, 일일 보상, 기준 기록 (로직은 core/dpsChallenge.js, services/leaderboardService.js)

export const DPS_MODES = {
  expedition: { id: 'expedition', name: '원정 부대' },
  abyss: { id: 'abyss', name: '심연 영웅' },
};
export const DPS_MODE_IDS = Object.keys(DPS_MODES);

export const DPS_RULES = {
  durationMs: 30_000,
  urgentMs: 5_000, // 이만큼 남으면 붉게 강조한다
  /** 받아들이는 가장 큰 기록. 이보다 크면 비정상 값으로 보고 저장·등록하지 않는다 (docs/leaderboard_setup.sql의 제약과 같게) */
  maxTotal: 1e11,
};

/**
 * 7B 거암은 겉으로 한 덩어리지만 안은 cells×cells칸이고 피해 총량을 같이 쓴다. 넓은 공격은 걸친 칸 수만큼 겹쳐 맞는다.
 * 공격·폭발 한 번이 겹치는 상한: 첫 칸 100% + 가까운 칸 extra개까지 ratio배씩. 더 먼 칸은 맞지 않는다
 * breakEvery: 거암은 부서지지 않으므로 직접 타격 이만큼을 블록 하나 부순 것으로 치고 [연쇄 파쇄]·[균열 파쇄]를 굴린다 (옆 칸으로 한 번만 옮는다)
 */
export const DPS_BOULDER = { cells: 5 };
export const DPS_STACK = { expedition: { extra: 5, ratio: 1, breakEvery: 3 }, abyss: { extra: 4, ratio: 0.2 } };

/** 원정 부문 경기장: 가운데에 size×size 거암. 스테이지 1 테마(암석, 기믹 없음)를 쓴다 */
export const DPS_EXPEDITION = {
  stageNumber: 1, arena: 19, size: DPS_BOULDER.cells, startShards: 3000, // 7D 1,500 → 3,000: 인원 비례 소환 비용으로 줄어든 점수를 예전 등급 기준에 맞춘다
  relicPicks: 2, // 시작하기 전에 무료로 고르는 유물 수 (3택 1)
  /** 가만히 있는 바위를 때릴 때 효과가 없어 후보에서 빼는 유물 */
  relicSkip: ['steelShield', 'whetstone', 'battleOath', 'leadWeight', 'shardHunter', 'lootCall', 'coreDrill', 'supplyLine', 'giantSlayer'],
  startUnits: ['pickaxe', 'sword', 'mage', 'hammer'].map((weapon) => ({ weapon, count: 3, rarity: 1 })),
};

/** 심연 부문 경기장: 닫힌 석실 가운데의 거암. solid: 지나갈 수 없는 칸 수, radius: 맞는 반지름, heroGap: 영웅이 서는 거리 */
export const DPS_ABYSS = {
  arena: { size: 19, top: 1, width: 27 }, solid: DPS_BOULDER.cells, radius: DPS_BOULDER.cells / 2, heroGap: 4,
  boulder: { id: 'ancientBoulder', name: '고대 거암', stationary: true, immortal: true, baseCaptureRate: 0, damage: 0, exp: 0, speed: 0, hp: 1 },
};

/** 등급. min은 부문별 누적 피해량. scripts/simulateDps.mjs로 스펙별 피해를 재서 정했다 (원정 맨손 약 10만, 심연 끝까지 키움 약 170만) */
export const DPS_GRADES = [
  { id: 'D', min: { expedition: 0, abyss: 0 } },
  { id: 'C', min: { expedition: 130_000, abyss: 10_000 } },
  { id: 'B', min: { expedition: 260_000, abyss: 40_000 } },
  { id: 'A', min: { expedition: 450_000, abyss: 120_000 } },
  { id: 'S', min: { expedition: 800_000, abyss: 350_000 } },
  { id: 'SS', min: { expedition: 1_300_000, abyss: 1_000_000 } },
  { id: 'SSS', min: { expedition: 2_500_000, abyss: 2_500_000 } },
];

/** 일일 보상 (부문마다 하루 한 번, 내 최고 등급 기준) */
export const DPS_REWARDS = {
  D: { essence: 10, materials: { rockShard: 4 } },
  C: { essence: 20, materials: { rockShard: 6, iceCrystal: 1 } },
  B: { essence: 35, materials: { rockShard: 9, iceCrystal: 2, ancientGear: 1 } },
  A: { essence: 55, materials: { rockShard: 12, iceCrystal: 3, ancientGear: 2, obsidian: 1 } },
  S: { essence: 80, materials: { rockShard: 16, iceCrystal: 4, ancientGear: 3, obsidian: 2 } },
  SS: { essence: 110, materials: { rockShard: 20, iceCrystal: 5, ancientGear: 4, obsidian: 4 } },
  SSS: { essence: 150, materials: { rockShard: 25, iceCrystal: 6, ancientGear: 6, obsidian: 6, runeExtractor: 1 } },
};

/**
 * 6Z-2 시련의 조각. daily: 부문마다 하루 한 번, 내 최고 등급만큼 (같은 날 등급을 올리면 차액을 더 준다)
 * weekly: 이번 주 두 부문의 최고 등급으로 주마다 한 번 직접 받는다
 */
export const DPS_SHARDS = {
  daily: { D: 5, C: 8, B: 12, A: 16, S: 20, SS: 25, SSS: 30 },
  weekly: { D: 15, C: 20, B: 26, A: 33, S: 41, SS: 50, SSS: 60 },
};

export const NICKNAME = {
  min: 2, max: 12,
  adjectives: ['용감한', '날쌘', '묵직한', '졸린', '반짝이는', '배고픈', '끈질긴', '조용한'],
  nouns: ['광부', '망치꾼', '탐사원', '견습생', '돌깨기', '등불지기'],
};

export const LEADERBOARD = {
  limit: 50,
  timeoutMs: 6_000,
  localBadge: '로컬 기준표 · 온라인 연동 준비됨',
  /** 온라인이 아닐 때의 기준 기록 15명. who: 원정은 주력 병종 id, 심연은 직업 id */
  npcs: [
    { name: '심연의 군주 로드', total: { expedition: 4_000_000, abyss: 5_000_000 }, who: { expedition: 'balanced', abyss: 'voidbreaker' } },
    { name: '파쇄왕 고르단', total: { expedition: 2_700_000, abyss: 3_000_000 }, who: { expedition: 'warrior', abyss: 'earthshaker' } },
    { name: '유성술사 이린', total: { expedition: 1_900_000, abyss: 1_800_000 }, who: { expedition: 'wizard', abyss: 'archmage' } },
    { name: '강철단장 브론', total: { expedition: 1_400_000, abyss: 1_100_000 }, who: { expedition: 'knight', abyss: 'knight' } },
    { name: '쌍곡괭이 미카', total: { expedition: 1_050_000, abyss: 680_000 }, who: { expedition: 'miner', abyss: 'novice' } },
    { name: '수정사냥꾼 렌', total: { expedition: 800_000, abyss: 420_000 }, who: { expedition: 'wizard', abyss: 'archmage' } },
    { name: '골렘잡이 토르가', total: { expedition: 620_000, abyss: 260_000 }, who: { expedition: 'warrior', abyss: 'earthshaker' } },
    { name: '3번 갱도 십장', total: { expedition: 480_000, abyss: 160_000 }, who: { expedition: 'miner', abyss: 'novice' } },
    { name: '떠돌이 검객 하운', total: { expedition: 380_000, abyss: 100_000 }, who: { expedition: 'knight', abyss: 'knight' } },
    { name: '등불지기 세라', total: { expedition: 300_000, abyss: 60_000 }, who: { expedition: 'balanced', abyss: 'archmage' } },
    { name: '광산조합 돌격조', total: { expedition: 230_000, abyss: 36_000 }, who: { expedition: 'miner', abyss: 'novice' } },
    { name: '견습 마법사 피오', total: { expedition: 175_000, abyss: 21_000 }, who: { expedition: 'wizard', abyss: 'archmage' } },
    { name: '취사병 두두', total: { expedition: 130_000, abyss: 12_000 }, who: { expedition: 'balanced', abyss: 'knight' } },
    { name: '신입 해체단원', total: { expedition: 90_000, abyss: 6_500 }, who: { expedition: 'miner', abyss: 'novice' } },
    { name: '길 잃은 소인', total: { expedition: 50_000, abyss: 3_000 }, who: { expedition: 'knight', abyss: 'knight' } },
  ],
};
