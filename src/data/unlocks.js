// 로비 메뉴가 열리는 순서. 새 게임에서는 할 수 있는 것만 보이고, 진행하면 하나씩 열린다. id는 세이브(menus)에 저장되므로 바꾸지 않는다
// clear: 이 스테이지를 깨면 열린다. or: 먼저 가진 기록이 있으면 그때 열린다 (core/unlocks.js FACTS)
// tab: 아래쪽 어느 탭 안에 있는지 (없으면 탭 자신이거나 위쪽 단추)
export const LOBBY_TABS = { sortie: '원정', party: '부대 · 장비', abyss: '심연' };

export const MENU_UNLOCKS = [
  { id: 'party', name: '부대 · 장비', clear: 1, or: 'gear' },
  { id: 'missions', name: '미션 / 업적', clear: 1 },
  { id: 'abyss', name: '심연 탐사', clear: 2, or: 'abyss' },
  { id: 'codex', name: '도감', tab: 'party', clear: 3 },
  { id: 'dps', name: '딜 측정', tab: 'sortie', clear: 4 },
  { id: 'raid', name: '보스 토벌전', tab: 'sortie', clear: 5 },
  { id: 'runes', name: '룬 합성', tab: 'party', clear: 6, or: 'runes' },
  { id: 'mythic', name: '신화 제작', tab: 'party', clear: 10 },
  // 심연 안쪽: 스테이지가 아니라 심연 기록으로 열린다
  { id: 'abyssEquip', name: '심연 장비', tab: 'abyss', or: 'abyssGear' },
  { id: 'abyssBoard', name: '6소켓 보드', tab: 'abyss', or: 'gem' },
  { id: 'abyssPets', name: '펫 · 유물', tab: 'abyss', or: 'pet' },
  { id: 'abyssClass', name: '전직 · 환생', tab: 'abyss', or: 'class' },
];

/** 전직·환생 메뉴는 전직 레벨보다 이만큼 먼저 보인다 (무엇을 향해 크는지 미리 알게) */
export const CLASS_MENU_LEAD = 3;
