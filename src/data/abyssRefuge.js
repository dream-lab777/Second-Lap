// 8A 320m부터 100m마다 되풀이되는 '심연 너머의 안식처'의 미니 이벤트. 안식처마다 events 가운데 perVillage가지와 봉인된 석문이 선다
// 자리는 VILLAGE_LAYOUT.spots와 같은 기준 (마을 한가운데에서 [바깥쪽 +, 아래 +])

export const REFUGE = {
  events: ['anvil', 'furnace', 'smith', 'supply'], perVillage: 2,
  resting: ['compass'], // 8A-2 히든 장소가 탐사마다 한 곳이라 가리킬 다음 틈이 없다. 새 쓰임이 정해질 때까지 뽑지 않는다
  eventSpots: [[0, 3], [5, 1]], gateSpot: [2, -4],
};

/** 고대 룬 모루: 장착한 심연 장비 하나의 특수 접사를 거점 재굴림 값 × costMul로 다시 굴린다. 모루마다 한 번 */
export const RUNE_ANVIL = { costMul: 0.5 };
/** 룬 화로: 6소켓에 낀 젬 가운데 레벨이 가장 낮은 하나에 사용 경험치. 화로마다 한 번 */
export const RUNE_FURNACE = { exp: 600 };
/** 보급 상자: 체력 회복 비율과 이번 탐사 동안의 시야(칸) */
export const REFUGE_SUPPLY = { heal: 0.6, visionAdd: 1.5 };
/** 떠돌이 대장장이의 기본값(정수). 떠돌이 상인과 같은 깊이 배율이 붙는다. rare: 셋 가운데 두 가지를 판다 */
export const SMITH_SHOP = {
  catalystPrice: 160, rarePrice: 70, keyPrice: 200, rare: ['runeExtractor', 'golemCore', 'guardianHeart'], rareCount: 2,
};
/** 봉인된 석문의 열쇠: 이번 탐사의 히든 장소가 안식처일 때만, 이 깊이부터 문지기 보스가 떨어뜨린다. 이번 탐사에서만 쓴다 */
export const GATE_KEY = { name: '봉인된 석문 열쇠', desc: '안식처의 봉인된 석문을 한 번 연다 (이번 탐사 동안)', fromDepth: 300, bossChance: 0.5 };
/** 석문 너머 고르기. rebirth: 환생해야 고를 수 있다 (차원 포탈과 같은 조건) */
export const GATE_CHOICES = {
  boss: { id: 'boss', name: '히든 보스', desc: '차원 석실에서 다시 겨룬다', rebirth: true },
  chest: { id: 'chest', name: '심연 상자', desc: '석문 안의 상자를 바로 연다' },
};

export const REFUGE_LINES = {
  anvil: ['식지 않은 모루에 룬이 빛난다.', '장착한 장비 하나의 특수 접사를 다시 굴릴 수 있다. (비용 절반)'],
  anvilEmpty: ['모루가 울리지 않는다.', '특수 접사가 있는 심연 장비를 장착하고 다시 오자.'],
  anvilDone: ['망치 소리가 잦아들고, 새 문양이 떠올랐다.'],
  compass: ['바늘이 떨리다가 한쪽을 가리킨다.', '다음 깨진 틈은 {from}~{to}m 사이, {side} 벽에 있다.'],
  furnace: ['푸른 불꽃이 가장 어린 젬을 감싼다.'],
  furnaceEmpty: ['불꽃이 잠잠하다.', '더 자랄 수 있는 젬을 6소켓에 끼우고 다시 오자.'],
  supply: ['먼저 다녀간 탐사대가 남긴 상자다.', '붕대와 등유가 가지런히 들어 있다.'],
  gate: ['열쇠가 맞물리는 소리가 났다.', '문 너머에서 두 갈래 빛이 새어 나온다.'],
  gateLocked: ['문이 단단히 잠겨 있다.', '열쇠는 300m 아래의 문지기가 지니거나, 떠돌이 대장장이가 팔기도 한다.'],
  smith: '쇠는 거짓말을 안 해. 필요한 걸 고르게.',
};
