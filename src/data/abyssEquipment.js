// MVP 5B 심연 전용 장비 4칸 (무기·부적·인챈트, 7E-1 방어구). 생성 로직은 core/abyss/abyssEquipment.js
// id는 세이브(장비 가방)에 저장되므로 바꾸지 않는다

import { MYTHIC_ABYSS } from './mythic.js';

/** 장비 칸 */
export const ABYSS_EQUIP_SLOTS = {
  weapon: { name: '무기' },
  charm: { name: '부적' },
  enchant: { name: '인챈트' },
  armor: { name: '방어구' }, // 7E-1 원정 방어구(data/armors.js)와 따로 쓴다
};
export const ABYSS_EQUIP_SLOT_IDS = Object.keys(ABYSS_EQUIP_SLOTS);

/**
 * 희귀도 1~5 (일반·고급·에픽·전설·신화). 색은 원정 RARITY_VIEW를 그대로 쓴다
 * statMul: 기본 스탯 배율, affixes: 붙는 특수 접사 수, dismantle: 분해 정수(0m 기준)
 */
export const ABYSS_EQUIP_TIERS = {
  1: { name: '일반', statMul: 1, affixes: 0, affixMul: 1, dismantle: 3 },
  2: { name: '고급', statMul: 1.6, affixes: 1, affixMul: 1, dismantle: 8 },
  3: { name: '에픽', statMul: 2.4, affixes: 2, affixMul: 1.4, dismantle: 20 },
  4: { name: '전설', statMul: 3.5, affixes: 3, affixMul: 1.9, dismantle: 50 },
  5: { name: '신화', statMul: 4.6, affixes: 3, affixMul: 2.3, dismantle: 150 }, // 6Z-1 신화 2종만
};

/**
 * 생성 규칙
 * - 스탯은 '스탯 포인트'로 붙는다 (레벨업으로 배분한 포인트와 같은 값어치)
 *   포인트 = round(템플릿 값 × statMul × (1 + 깊이 × statPerMeter)), 최소 1
 * - 접사 값 = 범위 안 무작위 × affixMul. Mul 접사는 1 + 값으로 곱하고, Add·damageReduction은 더한다
 * - 분해 정수 = floor(dismantle × (1 + 깊이 × dismantlePerMeter))
 * - 가방은 bagMax개까지(장착 중 제외). 넘치면 새 장비를 바로 정수로 분해한다
 */
export const ABYSS_EQUIP_RULES = {
  statPerMeter: 0.012,
  dismantlePerMeter: 0.01,
  bagMax: 40,
  damageReductionCap: 0.4,
  // 7E-1 방어구: 스탯 포인트 대신 mods를 준다. 세기 = 희귀도(gearDrops.GEAR_RARITIES.statMul) × (1 + 깊이 × armorPerMeter), 깊이는 armorDepthCap까지만 센다
  armorPerMeter: 0.005,
  armorDepthCap: 200,
};

/**
 * 특수 접사. range: [최소, 최대] (고급 기준, 에픽·전설은 affixMul 곱)
 * Mul로 끝나면 (1 + 값)을 곱하고, Add는 더한다. damageReduction은 받는 피해 감소(더한 뒤 상한)
 */
export const ABYSS_AFFIXES = {
  skillDamageMul: { name: '스킬 피해', range: [0.06, 0.12], fmt: 'pct' },
  bossDamageMul: { name: '보스 피해', range: [0.08, 0.15], fmt: 'pct' },
  visionAdd: { name: '시야', range: [0.5, 1], fmt: 'cells' },
  expGainMul: { name: '경험치 획득', range: [0.05, 0.1], fmt: 'pct' },
  essenceGainMul: { name: '정수 획득', range: [0.06, 0.12], fmt: 'pct' },
  damageReduction: { name: '받는 피해 감소', range: [0.03, 0.06], fmt: 'pct' },
};

const ARMOR_AFFIXES = ['damageReduction', 'visionAdd', 'expGainMul', 'essenceGainMul'];
/**
 * 7E-1 심연 전용 방어구 8종. look: 그림과 오라 색(armor_* 그림), region: 이 재료가 나오는 Act에서 잘 나온다
 * boss: 보스·황금 상자에서만 나온다, deep: 심연 어디서나 deepShare로 따로 뽑는다
 * mods(0m·일반 기준): hpPctAdd 최대 체력, damageTakenMul 받는 피해, fire·ice·blastTakenMul 저항
 */
const armor = (look, element, region, name, mods, extra = {}) => ({ slot: 'armor', element, name, look, region, stats: {}, mods, affixPool: ARMOR_AFFIXES, ...extra });
export const ABYSS_ARMORS = {
  delverVest: armor('armor_leather_vest', 'physical', 'rockShard', '탐광꾼 조끼', { hpPctAdd: 0.08, damageTakenMul: 0.97 }),
  shaftPlate: armor('armor_quarry_plate', 'physical', 'rockShard', '갱도 판금', { hpPctAdd: 0.1, damageTakenMul: 0.95, blastTakenMul: 0.92 }),
  rimeCloak: armor('armor_frost_cloak', 'ice', 'iceCrystal', '심층 서리 망토', { hpPctAdd: 0.09, damageTakenMul: 0.96, iceTakenMul: 0.82 }),
  gearMail: armor('armor_clockwork_mail', 'lightning', 'ancientGear', '심층 태엽 갑옷', { hpPctAdd: 0.12, damageTakenMul: 0.95, blastTakenMul: 0.88 }),
  magmaPlate: armor('armor_obsidian_plate', 'fire', 'obsidian', '용암 흉갑', { hpPctAdd: 0.1, damageTakenMul: 0.95, fireTakenMul: 0.82 }),
  abyssRobe: armor('armor_abyss_robe', 'abyss', 'obsidian', '심연의 로브', { hpPctAdd: 0.14, damageTakenMul: 0.94, fireTakenMul: 0.92, iceTakenMul: 0.92 }, { deep: true }),
  titanShell: armor('armor_golem_fortress', 'physical', 'rockShard', '거신의 외피', { hpPctAdd: 0.2, damageTakenMul: 0.93, blastTakenMul: 0.86 }, { boss: 'golemCore' }),
  wardenPlate: armor('armor_guardian_plate', 'lightning', 'ancientGear', '심연 파수 판금', { hpPctAdd: 0.18, damageTakenMul: 0.91, fireTakenMul: 0.92, iceTakenMul: 0.92, blastTakenMul: 0.92 }, { boss: 'guardianHeart' }),
};

/**
 * 베이스 템플릿 21종 (무기·부적·인챈트 7씩)과 방어구 8종. stats는 0m·일반 기준 스탯 포인트, affixPool은 붙을 수 있는 접사
 * element(6B): 5속성 (data/elements.js). 공허·심연 계열 베이스는 심연, 나머지는 고르게 나눴다.
 * 효과는 무기 칸 속성만 낸다 (기본 공격·[무기] 스킬). 부적·인챈트 속성은 표시용 (세이브에는 저장하지 않고 베이스 id로 조회)
 */
export const ABYSS_EQUIPMENT = {
  // 무기
  rustyPick: { slot: 'weapon', element: 'physical', name: '녹슨 곡괭이', stats: { mining: 3, atk: 1 }, affixPool: ['skillDamageMul', 'expGainMul', 'visionAdd'] },
  minerDrill: { slot: 'weapon', element: 'lightning', name: '광부 드릴', stats: { mining: 4, atkSpeed: 1 }, affixPool: ['expGainMul', 'essenceGainMul', 'skillDamageMul'] },
  boneBlade: { slot: 'weapon', element: 'physical', name: '뼈 칼날', stats: { atk: 4 }, affixPool: ['bossDamageMul', 'skillDamageMul', 'damageReduction'] },
  emberStaff: { slot: 'weapon', element: 'fire', name: '잔불 지팡이', stats: { atk: 3, atkSpeed: 1 }, affixPool: ['skillDamageMul', 'bossDamageMul', 'visionAdd'] },
  quakeMaul: { slot: 'weapon', element: 'physical', name: '지진 망치', stats: { atk: 3, mining: 2 }, affixPool: ['bossDamageMul', 'damageReduction', 'skillDamageMul'] },
  crystalSpear: { slot: 'weapon', element: 'ice', name: '수정 창', stats: { atk: 3, moveSpeed: 1 }, affixPool: ['skillDamageMul', 'expGainMul', 'bossDamageMul'] },
  voidEdge: { slot: 'weapon', element: 'abyss', name: '공허의 날', stats: { atk: 5 }, affixPool: ['bossDamageMul', 'skillDamageMul', 'essenceGainMul'] },
  // 부적
  lanternCharm: { slot: 'charm', element: 'fire', name: '등불 부적', stats: { hp: 2, mining: 1 }, affixPool: ['visionAdd', 'expGainMul', 'damageReduction'] },
  ironWard: { slot: 'charm', element: 'physical', name: '쇠 수호부', stats: { hp: 4 }, affixPool: ['damageReduction', 'bossDamageMul', 'visionAdd'] },
  swiftFeather: { slot: 'charm', element: 'lightning', name: '날쌘 깃털', stats: { moveSpeed: 2, atkSpeed: 1 }, affixPool: ['visionAdd', 'expGainMul', 'skillDamageMul'] },
  hunterFang: { slot: 'charm', element: 'physical', name: '사냥꾼 송곳니', stats: { atk: 2, captureRate: 2 }, affixPool: ['bossDamageMul', 'expGainMul', 'essenceGainMul'] },
  luckyCoin: { slot: 'charm', element: 'ice', name: '행운 동전', stats: { captureRate: 3, hp: 1 }, affixPool: ['essenceGainMul', 'expGainMul', 'visionAdd'] },
  stoneHeart: { slot: 'charm', element: 'physical', name: '돌 심장', stats: { hp: 3, atk: 1 }, affixPool: ['damageReduction', 'skillDamageMul', 'bossDamageMul'] },
  echoBell: { slot: 'charm', element: 'lightning', name: '메아리 종', stats: { atkSpeed: 2 }, affixPool: ['skillDamageMul', 'expGainMul', 'damageReduction'] },
  // 인챈트 (특수 덩어리)
  goldLump: { slot: 'enchant', element: 'physical', name: '금 덩어리', stats: { mining: 2, captureRate: 1 }, affixPool: ['essenceGainMul', 'expGainMul', 'visionAdd'] },
  crystalCore: { slot: 'enchant', element: 'ice', name: '수정 핵', stats: { atk: 2, hp: 1 }, affixPool: ['skillDamageMul', 'visionAdd', 'damageReduction'] },
  obsidianShard: { slot: 'enchant', element: 'fire', name: '흑요 조각', stats: { atk: 2, mining: 2 }, affixPool: ['bossDamageMul', 'skillDamageMul', 'essenceGainMul'] },
  abyssPearl: { slot: 'enchant', element: 'abyss', name: '심연 진주', stats: { hp: 2, captureRate: 1 }, affixPool: ['damageReduction', 'essenceGainMul', 'expGainMul'] },
  stormSigil: { slot: 'enchant', element: 'lightning', name: '폭풍 인장', stats: { moveSpeed: 1, atkSpeed: 2 }, affixPool: ['skillDamageMul', 'visionAdd', 'bossDamageMul'] },
  voidEmber: { slot: 'enchant', element: 'abyss', name: '공허 불씨', stats: { atk: 3 }, affixPool: ['bossDamageMul', 'skillDamageMul', 'expGainMul'] },
  deepAmber: { slot: 'enchant', element: 'abyss', name: '심층 호박', stats: { mining: 1, hp: 2 }, affixPool: ['expGainMul', 'essenceGainMul', 'damageReduction'] },
  ...ABYSS_ARMORS,
  ...MYTHIC_ABYSS,
};
/** 무작위로 나오는 27종 (신화와 보스 방어구 제외) */
export const ABYSS_EQUIPMENT_IDS = Object.keys(ABYSS_EQUIPMENT).filter((id) => !ABYSS_EQUIPMENT[id].mythic && !ABYSS_EQUIPMENT[id].boss);

/**
 * 탐사 전용 소모품 (떠돌이 상인이 판다). 산 판에서만 효과가 있다
 * heal: 최대 체력 비율 회복 / buff: 이번 판 내내 visionAdd(칸), miningMul(배율)
 */
export const ABYSS_CONSUMABLES = {
  healPotion: { name: '심연 치유 물약', desc: '체력 100% 즉시 회복', price: 25, heal: 1 },
  minerLantern: { name: '탐광 등불', desc: '이번 판 시야 +2칸, 채굴력 +25%', price: 35, buff: { visionAdd: 2, miningMul: 1.25 } },
};
