// 대장간 데이터: 무기 64종 매트릭스, 부적·인챈트 10종, 강화, 분해, 이펙트 등급
// 6H부터 만들지 않고 드롭으로만 얻는다 (data/gearDrops.js). RECIPES는 장비 종류 표이고, cost는 분해할 때 돌려주는 재료의 기준이다
// 방어구 8종은 data/armors.js에 있고 RECIPES에 함께 들어간다. 로직은 core/forgeLogic.js. 재료 id는 materials.js와 같다 (세이브에 그대로 저장되므로 바꾸지 않는다)

import { ARMORS } from './armors.js';
import { MYTHIC_WEAPONS } from './mythic.js';

/** 무기 틀 4종 = 병종. 무기는 같은 병종 슬롯에만 낄 수 있다 */
export const FORGE_FRAMES = {
  pickaxe: { id: 'pickaxe', noun: '곡괭이' },
  sword: { id: 'sword', noun: '검' },
  mage: { id: 'mage', noun: '지팡이' },
  hammer: { id: 'hammer', noun: '망치' },
};

/**
 * 지역 주재료 4종: 무기의 기본 스탯 방향과 등급(1~4, 표시용)을 정한다.
 * mods는 +0 기준이며 강화할 때마다 ENHANCE.statPerLevel만큼 커진다
 */
export const FORGE_REGIONS = {
  rockShard: {
    id: 'rockShard', prefix: '암석', grade: 1, role: '채굴',
    mods: { blockDamageMul: 1.15, damagePctAdd: 0.05 }, hint: '거칠게 깨진 암석 조각',
  },
  iceCrystal: {
    id: 'iceCrystal', prefix: '빙결', grade: 2, role: '속도',
    mods: { attackIntervalMul: 0.9, speedMul: 1.05, damagePctAdd: 0.04 }, hint: '녹지 않는 차가운 수정',
  },
  ancientGear: {
    id: 'ancientGear', prefix: '고대', grade: 3, role: '방어',
    mods: { hpPctAdd: 0.25, damageTakenMul: 0.92, damagePctAdd: 0.04 }, hint: '멈춰 버린 기계의 톱니',
  },
  obsidian: {
    id: 'obsidian', prefix: '흑요석', grade: 4, role: '공격',
    mods: { damagePctAdd: 0.14 }, hint: '화산에서 식은 검은 돌',
  },
};

/** 부산물 4종: 고유 부가 옵션. boss면 보스 무기 (소켓이 잘 나오고, 이펙트 등급이 높다) */
export const FORGE_BYPRODUCTS = {
  miteJaw: {
    id: 'miteJaw', prefix: '턱니', option: '공격 속도', boss: false,
    mods: { attackIntervalMul: 0.94 }, hint: '땅굴 진드기의 날카로운 턱',
  },
  beetleShell: {
    id: 'beetleShell', prefix: '갑각', option: '체력', boss: false,
    mods: { hpPctAdd: 0.18 }, hint: '바위 딱정벌레의 단단한 등',
  },
  golemCore: {
    id: 'golemCore', prefix: '골렘', option: '연쇄·폭발', boss: true,
    mods: { breakChainChanceAdd: 0.12, blastRatioAdd: 0.2, damagePctAdd: 0.08 }, hint: '바위 거인의 뜨거운 심장부',
  },
  guardianHeart: {
    id: 'guardianHeart', prefix: '수호자의', option: '보스 피해', boss: true,
    mods: { bossHitPctAdd: 0.3, damagePctAdd: 0.1 }, hint: '심연을 지키던 존재의 심장',
  },
};

/** 무기의 재료 값어치 (분해 환원 기준) */
export const WEAPON_COST = {
  normal: { region: 6, byproduct: 3 },
  boss: { region: 10, byproduct: 1 },
};

/** 무기 소켓은 많아야 3칸 */
export const MAX_SOCKETS = 3;

/** 받침이 있으면 을, 없으면 를 */
const eul = (word) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (code >= 0 && code < 11172 && code % 28 !== 0 ? '을' : '를');
};

/** 무기 id: w_틀_주재료_부산물 */
export const weaponRecipeId = (frame, region, byproduct) => `w_${frame}_${region}_${byproduct}`;

/** 무기 64종 (틀 4 × 주재료 4 × 부산물 4). 이름과 힌트는 조합에서 만든다 */
export const WEAPON_RECIPES = Object.fromEntries(
  Object.values(FORGE_FRAMES).flatMap((frame) => Object.values(FORGE_REGIONS).flatMap((region) => Object.values(FORGE_BYPRODUCTS).map((by) => {
    const id = weaponRecipeId(frame.id, region.id, by.id);
    const cost = by.boss ? WEAPON_COST.boss : WEAPON_COST.normal;
    return [id, {
      id, kind: 'weapon', slot: 'weapon', frame: frame.id, region: region.id, byproduct: by.id, boss: by.boss,
      name: `${region.prefix} ${by.prefix} ${frame.noun}`,
      hint: `${region.hint}에 ${eul(by.hint)} 더해 ${eul(frame.noun)} 벼린다`,
      cost: { [region.id]: cost.region, [by.id]: cost.byproduct },
      mods: [region.mods, by.mods],
    }];
  }))),
);

/**
 * 부적·인챈트 10종. 어느 병종 슬롯에나 낄 수 있고(그 병종에만 적용), 소켓은 없고 강화는 된다.
 * region / byproduct: 드롭 지역·부산물 (강화 비용 계산에도 쓴다)
 */
export const CHARM_RECIPES = {
  charmQuarry: {
    id: 'charmQuarry', name: '채석공의 부적', region: 'rockShard', byproduct: 'miteJaw',
    cost: { rockShard: 5, miteJaw: 2 }, mods: [{ blockDamageMul: 1.1 }], hint: '암석 조각에 진드기 턱을 꿰어 단 부적',
  },
  charmFrost: {
    id: 'charmFrost', name: '서리 손목띠', region: 'iceCrystal', byproduct: 'miteJaw',
    cost: { iceCrystal: 5, miteJaw: 2 }, mods: [{ attackIntervalMul: 0.94 }], hint: '차가운 수정을 엮어 손목에 감는다',
  },
  charmCog: {
    id: 'charmCog', name: '톱니 흉갑 인챈트', region: 'ancientGear', byproduct: 'beetleShell',
    cost: { ancientGear: 5, beetleShell: 2 }, mods: [{ hpPctAdd: 0.15 }], hint: '톱니로 등갑을 조여 붙인다',
  },
  charmEmber: {
    id: 'charmEmber', name: '잉걸불 부적', region: 'obsidian', byproduct: 'beetleShell',
    cost: { obsidian: 5, beetleShell: 2 }, mods: [{ damagePctAdd: 0.08 }], hint: '흑요석 안에 불씨를 가둔다',
  },
  charmGale: {
    id: 'charmGale', name: '질풍 인챈트', region: 'iceCrystal', byproduct: 'beetleShell',
    cost: { iceCrystal: 4, beetleShell: 2 }, mods: [{ speedMul: 1.1 }], hint: '가벼운 등갑에 얼음 바람을 새긴다',
  },
  charmLeech: {
    id: 'charmLeech', name: '흡혈 인챈트', region: 'obsidian', byproduct: 'miteJaw',
    cost: { obsidian: 4, miteJaw: 3 }, mods: [{ healOnKillAdd: 6 }], hint: '검은 돌에 턱뼈의 굶주림을 묻힌다',
  },
  charmBulwark: {
    id: 'charmBulwark', name: '보루 인챈트', region: 'ancientGear', byproduct: 'miteJaw',
    cost: { ancientGear: 4, miteJaw: 3 }, mods: [{ damageTakenMul: 0.9 }], hint: '톱니 사이에 턱뼈를 끼워 막는다',
  },
  charmShatter: {
    id: 'charmShatter', name: '파쇄 인챈트', region: 'rockShard', byproduct: 'beetleShell',
    cost: { rockShard: 4, beetleShell: 3 }, mods: [{ breakChainChanceAdd: 0.1 }], hint: '등갑으로 암석을 내리쳐 금을 낸다',
  },
  charmGolem: {
    id: 'charmGolem', name: '골렘 심장 부적', region: 'rockShard', byproduct: 'golemCore',
    cost: { rockShard: 8, golemCore: 1 }, mods: [{ hpPctAdd: 0.2, damagePctAdd: 0.08 }], hint: '거인의 심장부를 암석으로 감싼다',
  },
  charmWarden: {
    id: 'charmWarden', name: '수호자의 인장', region: 'obsidian', byproduct: 'guardianHeart',
    cost: { obsidian: 8, guardianHeart: 1 }, mods: [{ bossHitPctAdd: 0.25, damageTakenMul: 0.92 }], hint: '심연의 심장을 흑요석에 봉인한다',
  },
};
for (const charm of Object.values(CHARM_RECIPES)) Object.assign(charm, { kind: 'charm', slot: 'charm', boss: !!FORGE_BYPRODUCTS[charm.byproduct].boss });

/** 장비 종류 전체. 신화 4종(6Z-1)은 여기에만 있고 무작위 드롭 목록(WEAPON_RECIPES)에는 없다 */
export const RECIPES = { ...WEAPON_RECIPES, ...CHARM_RECIPES, ...ARMORS, ...MYTHIC_WEAPONS };

/**
 * 강화 +0 ~ +10. steps[현재 단계] = { chance 성공률, great 대성공(+2) 확률 }.
 * 실패해도 장비는 부서지지 않고 재료만 쓴다. 실패할 때마다 그 장비의 failBonus가 failBonusStep만큼 쌓여
 * 다음 성공률에 더해지고, 성공하면 0으로 돌아간다. +8에서 대성공하면 +10으로 바로 간다
 */
export const ENHANCE = {
  maxLevel: 10,
  statPerLevel: 0.15, // +1마다 장비 기본 스탯 +15%
  failBonusStep: 0.1,
  greatJump: 2,
  steps: [
    { chance: 1, great: 0.15 }, { chance: 1, great: 0.15 }, { chance: 1, great: 0.15 },
    { chance: 1, great: 0.15 }, { chance: 1, great: 0.15 },
    { chance: 0.65, great: 0.12 }, { chance: 0.55, great: 0.12 }, { chance: 0.45, great: 0.12 },
    { chance: 0.35, great: 0.1 }, { chance: 0.3, great: 0 },
  ],
  // 6H: 강화는 기본 스탯만 키운다. 룬은 자기 등급과 사용 레벨로 큰다 (data/growth.js)
  // 비용: 장비의 주재료 (regionBase + 현재 단계 × regionPerLevel) + 일반 부산물 (byproductBase + 단계 ÷ byproductEvery)
  // 보스 장비는 보스 부산물 대신 bossSubstitute를 쓰고, 현재 +bossFrom 이상부터는 그 보스 부산물 1개를 쓴다 (6H: 제작이 없어진 뒤의 쓰임새)
  cost: { regionBase: 2, regionPerLevel: 1, byproductBase: 1, byproductEvery: 3, bossSubstitute: 'miteJaw', bossFrom: 7 },
};

/** 분해: 장비 재료 값어치의 baseRatio × 희귀도 배율 + 강화에 들인 재료의 enhanceRatio를 내림해서 돌려준다 */
export const DISMANTLE = {
  baseRatio: 0.55,
  enhanceRatio: 0.3,
  // 보스 부산물은 그대로 돌려주지 않고 개수만큼 이 룬(1등급)으로 바꿔 준다
  bossRefund: 'runeAbyss',
};

/** 룬 꺼내기 비용 (빈 소켓에 박는 것은 무료) */
export const RUNE_EXTRACT_COST = { runeExtractor: 1 };

/**
 * 장착 무기에 따른 타격 이펙트 등급. 강화 단계 minLevel 이상이면 tier.
 * 일반 무기 +0~4 → 2, +5~7 → 3, +8~10 → 4 / 보스 무기 +0~4 → 3, +5 이상 → 4
 */
export const WEAPON_VFX_TIERS = {
  normal: [{ minLevel: 0, tier: 2 }, { minLevel: 5, tier: 3 }, { minLevel: 8, tier: 4 }],
  boss: [{ minLevel: 0, tier: 3 }, { minLevel: 5, tier: 4 }],
  mythic: [{ minLevel: 0, tier: 4 }], // 6Z-1 신화는 처음부터 가장 센 이펙트
};

/**
 * 체험형 대장간 (MVP 4.5B). 판정은 바꾸지 않는 손맛 연출이다 (성공률은 위 표 그대로).
 * 강화: 모루를 anvilHits번 두드리면 강화 명령을 보낸다. skip이 켜져 있으면 언제든 바로 결과를 볼 수 있다 (6H: 화로 제작은 없앴다)
 */
export const FORGE_RITUAL = {
  anvilHits: 3,
  skip: true,
};
