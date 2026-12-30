// 6Z-1 신화 장비 6종 (희귀도 5). 스탯보다 싸우는 방식을 바꾸는 고유 효과가 핵심이다
// 원정 무기 4종은 data/forge.js의 RECIPES에, 심연 2종은 data/abyssEquipment.js의 ABYSS_EQUIPMENT에 합쳐진다 (무작위 드롭 목록에는 들어가지 않는다)
// id는 세이브에 저장되므로 바꾸지 않는다

/** 신화 희귀도 번호 (원정 rarity, 심연 tier 공용) */
export const MYTHIC_RARITY = 5;

/**
 * 고유 효과 수치. 원정 무기는 mods로 스탯에 실려 GameState가, 심연 장비는 unique로 heroStats에 실려 AbyssState가 읽는다
 * crossBlast: 블록 타격마다 chance로 십자 5칸에 블록 피해 × ratio
 * thornShield: 맞으면 최대 체력 × shieldPct 보호막(cooldownSec마다)과 반경 radius 충격파(몬스터 피해 × ratio)
 * bloodMeteor: every번째 공격마다 노린 자리 반경 radius칸에 피해 × ratio
 * quakeFan: every번째 공격마다 앞쪽 부채꼴(reach칸, arcDeg도)에 피해 × ratio + 둔화
 */
export const MYTHIC_EFFECTS = {
  crossBlast: { chance: 0.25, ratio: 1.4 },
  thornShield: { shieldPct: 0.15, cooldownSec: 4, radius: 2, ratio: 1.2 },
  bloodMeteor: { every: 3, radius: 1, ratio: 0.9 },
  quakeFan: { every: 3, reach: 3, arcDeg: 100, ratio: 0.8, slow: { mul: 0.6, sec: 1.5 } },
};

const FX = MYTHIC_EFFECTS;
const pct = (v) => `${Math.round(v * 100)}%`;

/** 원정 신화 무기 4종. region·byproduct는 강화 비용과 분해 환원의 기준 */
export const MYTHIC_WEAPONS = {
  mythicPickaxe: {
    id: 'mythicPickaxe', frame: 'pickaxe', name: '심연의 파쇄곡괭이', region: 'rockShard', byproduct: 'golemCore',
    mods: [{ blockDamageMul: 1.2, damagePctAdd: 0.16, breakChainChanceAdd: 0.1 }, { crossBlast: FX.crossBlast }],
    effect: { name: '심연 파쇄', text: `블록 타격 시 ${pct(FX.crossBlast.chance)} 확률로 십자 폭발 (블록 피해 ${pct(FX.crossBlast.ratio)})` },
    hint: '한 번 내리치면 심연이 함께 갈라진다',
  },
  mythicSword: {
    id: 'mythicSword', frame: 'sword', name: '불멸의 성채검', region: 'ancientGear', byproduct: 'guardianHeart',
    mods: [{ hpPctAdd: 0.3, damagePctAdd: 0.16, damageTakenMul: 0.92 }, { thornShield: FX.thornShield }],
    effect: { name: '불멸의 성채', text: `피격 시 최대 체력 ${pct(FX.thornShield.shieldPct)} 보호막과 붉은 충격파 (${FX.thornShield.cooldownSec}초마다)` },
    hint: '무너지지 않는 성벽을 칼날에 새겼다',
  },
  mythicStaff: {
    id: 'mythicStaff', frame: 'mage', name: '별부수기 지팡이', region: 'obsidian', byproduct: 'guardianHeart',
    mods: [{ damagePctAdd: 0.26, blastRatioAdd: 0.15 }, { bloodMeteor: FX.bloodMeteor }],
    effect: { name: '붉은 유성', text: `공격 ${FX.bloodMeteor.every}회마다 목표에 유성 낙하 (광역 ${pct(FX.bloodMeteor.ratio)})` },
    hint: '부서진 별의 심장이 끝에서 타오른다',
  },
  mythicHammer: {
    id: 'mythicHammer', frame: 'hammer', name: '거신 분쇄추', region: 'rockShard', byproduct: 'golemCore',
    mods: [{ damagePctAdd: 0.22, bossHitPctAdd: 0.2 }, { quakeFan: FX.quakeFan }],
    effect: { name: '거신의 발걸음', text: `${FX.quakeFan.every}타마다 전방 부채꼴 지진파 (광역 ${pct(FX.quakeFan.ratio)} + 둔화)` },
    hint: '쓰러진 거신의 주먹을 그대로 떼어 냈다',
  },
};
for (const w of Object.values(MYTHIC_WEAPONS)) {
  Object.assign(w, { kind: 'weapon', slot: 'weapon', boss: true, mythic: true, cost: { [w.region]: 20, [w.byproduct]: 2 } });
}

/** 심연 신화 2종. unique는 장착하면 heroStats에 그대로 실린다 */
export const MYTHIC_ABYSS = {
  crimsonStaff: {
    slot: 'weapon', element: 'fire', name: '적월의 대지팡이', stats: { atk: 5, atkSpeed: 1 }, affixPool: ['skillDamageMul', 'bossDamageMul', 'essenceGainMul'],
    mythic: true, unique: { skillEcho: { delayMs: 250, ratio: 0.45 } },
    effect: { name: '적월의 잔상', text: 'Q/E 시전 0.25초 뒤 붉은 잔상이 한 번 더 시전 (피해 45%)' }, hint: '붉은 달이 뜨면 주문이 두 번 울린다',
  },
  titanHeart: {
    slot: 'charm', element: 'physical', name: '고대 거신의 심장', stats: { hp: 5, atk: 1 }, affixPool: ['damageReduction', 'skillDamageMul', 'bossDamageMul'],
    mythic: true, unique: { hitInvulnAddMs: 400, skillCooldownMul: 0.85 },
    effect: { name: '거신의 고동', text: '피격 무적 +0.4초, 모든 액티브 스킬 재사용 대기 -15%' }, hint: '아직도 느리게 뛰고 있다',
  },
};

/** 신화 6종의 순서 (제작 목록·도감) */
export const MYTHIC_IDS = [...Object.keys(MYTHIC_WEAPONS), ...Object.keys(MYTHIC_ABYSS)];
export const mythicDef = (id) => MYTHIC_WEAPONS[id] ?? MYTHIC_ABYSS[id] ?? null;

/**
 * [신화 제작] 확정 제작 비용. materials는 원정 재료, essence는 심연의 정수
 * craftDepth: 만들어진 심연 신화의 깊이 (스탯은 깊이를 따른다. 최고 깊이가 더 깊으면 그쪽)
 */
export const MYTHIC_CRAFT = {
  craftDepth: 150,
  sockets: 3,
  cost: {
    mythicPickaxe: { materials: { mythicCore: 12, golemCore: 8, rockShard: 60 }, essence: 800 },
    mythicSword: { materials: { mythicCore: 12, guardianHeart: 6, ancientGear: 60 }, essence: 800 },
    mythicStaff: { materials: { mythicCore: 12, guardianHeart: 6, obsidian: 60 }, essence: 800 },
    mythicHammer: { materials: { mythicCore: 12, golemCore: 8, obsidian: 60 }, essence: 800 },
    crimsonStaff: { materials: { mythicCore: 12, guardianHeart: 6, iceCrystal: 60 }, essence: 1200 },
    titanHeart: { materials: { mythicCore: 12, golemCore: 8, beetleShell: 60 }, essence: 1200 },
  },
};

/**
 * 드롭. gear: 신화 장비 확률, core: 심연의 적핵 확률, count: 적핵 개수
 * golden·abyss(상자)·actBoss·hiddenBoss는 fromDepth부터, 토벌전은 보스 id로 고른다
 */
export const MYTHIC_DROPS = {
  fromDepth: 150,
  abyss: {
    golden: { gear: 0.03, core: 0.5, count: 1 },
    abyss: { gear: 0.04, core: 0.75, count: 1 },
    actBoss: { gear: 0.04, core: 1, count: 1 },
    hiddenBoss: { gear: 0.05, core: 1, count: 2 },
  },
  raid: {
    golem: { gear: 0.03, core: 0.6, count: 1 },
    guardian: { gear: 0.05, core: 1, count: 1 },
  },
};
