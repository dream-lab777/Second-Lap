// 6L 원정 방어구 (소켓 없음). 원정 병종 4종만 입는다 (7E-1부터 심연 영웅은 data/abyssEquipment.js의 심연 방어구를 쓴다). 공격력은 올리지 않고 최대 체력·받는 피해·소소한 저항만 준다
// 세이브에서는 대장간 장비(forge.items)에 섞여 저장되고, id는 그대로 저장되므로 바꾸지 않는다. 계산은 core/forgeLogic.js·statCalculator.js

/**
 * - statPerLevel: 강화 +1마다 기본 스탯 +8% (무기·부적은 15%)
 * - maxReduction: 방어구가 받는 피해 감소를 끌어올릴 수 있는 한도. 다른 장비와 더해 40%까지
 * - minHarmMul: 저항을 아무리 키워도 그 속성 피해의 60%는 받는다
 * - bossShare: 보스·토벌전에서 나온 방어구가 그 보스 방어구일 비율
 */
export const ARMOR_RULES = { statPerLevel: 0.08, maxReduction: 0.4, minHarmMul: 0.6, bossShare: 0.6 };

/**
 * region·byproduct: 강화 재료와 드롭 지역, abyss: 예전에 심연에서 나오던 것. 이제 새로 나오지 않고, 가지고 있던 것만 원정에서 입는다
 * mods(+0, 일반 기준): hpPctAdd 최대 체력, damageTakenMul 받는 피해,
 *   fireTakenMul 화염 피해(지열·화상·용암), iceTakenMul 빙결 피해와 둔화 시간, blastTakenMul 폭발·광역 피해
 */
export const ARMORS = {
  armor_leather_vest: {
    name: '가죽 조끼', region: 'rockShard', byproduct: 'miteJaw', cost: { rockShard: 5, miteJaw: 2 },
    mods: [{ hpPctAdd: 0.08, damageTakenMul: 0.97 }], hint: '갓 들어온 광부에게 나눠 주는 질긴 조끼',
  },
  armor_quarry_plate: {
    name: '채석장 판금', region: 'rockShard', byproduct: 'beetleShell', cost: { rockShard: 6, beetleShell: 2 },
    mods: [{ hpPctAdd: 0.1, damageTakenMul: 0.95, blastTakenMul: 0.92 }], hint: '떨어지는 돌을 튕겨 내는 두꺼운 판',
  },
  armor_frost_cloak: {
    name: '서리 망토', region: 'iceCrystal', byproduct: 'miteJaw', cost: { iceCrystal: 5, miteJaw: 2 },
    mods: [{ hpPctAdd: 0.09, damageTakenMul: 0.96, iceTakenMul: 0.82 }], hint: '눈토끼 털로 안감을 댄 망토',
  },
  armor_clockwork_mail: {
    name: '태엽 갑옷', region: 'ancientGear', byproduct: 'beetleShell', cost: { ancientGear: 6, beetleShell: 2 },
    mods: [{ hpPctAdd: 0.12, damageTakenMul: 0.95, blastTakenMul: 0.88 }], hint: '맞는 순간 태엽이 풀리며 충격을 흘린다',
  },
  armor_obsidian_plate: {
    name: '흑요석 흉갑', region: 'obsidian', byproduct: 'beetleShell', cost: { obsidian: 6, beetleShell: 2 },
    mods: [{ hpPctAdd: 0.1, damageTakenMul: 0.95, fireTakenMul: 0.82 }], hint: '식은 용암을 겹겹이 두드려 만든 흉갑',
  },
  armor_abyss_robe: {
    name: '심연의 로브', region: 'obsidian', byproduct: 'miteJaw', cost: { obsidian: 6, miteJaw: 3 }, abyss: true,
    mods: [{ hpPctAdd: 0.14, damageTakenMul: 0.94, fireTakenMul: 0.92, iceTakenMul: 0.92 }], hint: '깊은 곳의 룬 글자가 천천히 숨을 쉰다',
  },
  armor_golem_fortress: {
    name: '골렘 요새 갑주', region: 'rockShard', byproduct: 'golemCore', cost: { rockShard: 8, golemCore: 1 },
    mods: [{ hpPctAdd: 0.2, damageTakenMul: 0.93, blastTakenMul: 0.86 }], hint: '바위 거인의 가슴판을 사람 크기로 깎았다',
  },
  armor_guardian_plate: {
    name: '수호자의 판금', region: 'ancientGear', byproduct: 'guardianHeart', cost: { ancientGear: 8, guardianHeart: 1 },
    mods: [{ hpPctAdd: 0.18, damageTakenMul: 0.91, fireTakenMul: 0.92, iceTakenMul: 0.92, blastTakenMul: 0.92 }], hint: '수호자가 마지막까지 벗지 않은 날개 갑옷',
  },
};
for (const [id, a] of Object.entries(ARMORS)) Object.assign(a, { id, kind: 'armor', slot: 'armor', sockets: 0, boss: ['golemCore', 'guardianHeart'].includes(a.byproduct) });
export const ARMOR_IDS = Object.keys(ARMORS);

/** 공격의 속성. 방어구 저항(fire·ice·blast)이 듣는 몬스터 id. 여기 없는 공격은 저항이 없다 */
export const HARM_KINDS = {
  emberLizard: 'fire', magmaSnail: 'fire', lavaImp: 'fire', flameScorpion: 'fire',
  icicleHare: 'ice', frostCrab: 'ice', frostSpirit: 'ice', frostWolf: 'ice', crystalQueen: 'ice',
};

/** 캐릭터 화면의 장비 칸. open이 false인 칸은 자리만 잡아 둔 것이라 화면에 그리지 않고 세이브에도 넣지 않는다 */
export const GEAR_SLOTS = {
  weapon: { name: '무기', open: true },
  charm: { name: '부적', open: true },
  armor: { name: '방어구', open: true },
  boots: { name: '신발', open: false },
};
