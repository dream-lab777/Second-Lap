// MVP 6B 상성 없는 5속성. 속성은 '특징'만 주고, 몬스터·테마·보스에 따른 유불리 배율(상성)은 없다.
// 어느 속성이든 기본 성능은 100%이며 위에 아래 특징이 얹힌다. 해석은 core/elementEffects.js
// 속성은 세이브에 저장하지 않는다 (SAVE_VERSION 5 그대로). 레시피·장비 베이스 id·스킬 id에서 매번 도출한다

/** 속성 id 5종 (표시 순서) */
export const ELEMENT_IDS = ['physical', 'fire', 'ice', 'lightning', 'abyss'];

/**
 * 속성 정의. color(#hex)는 배지·글자, color2는 번개처럼 두 색을 섞는 연출의 보조색
 * 수치(초·칸·비율)는 원정(GameState, 초 단위)과 심연(AbyssState, ms로 환산) 양쪽이 같이 쓴다
 */
export const ELEMENTS = {
  physical: {
    id: 'physical', name: '물리', theme: '파쇄', color: '#e8dfd0', icon: '◆',
    desc: '피해 +8%, 일반·단단한 암반 채굴 +12%',
    damageMul: 1.08, // 무조건 피해 배율 (몬스터·블록 모두)
    rockMineMul: 1.12, // 일반·단단한 암반(원정 외피·중층, 심연 암석·단단한 암석)에 추가
  },
  fire: {
    id: 'fire', name: '화염', theme: '폭발', color: '#ff7840', icon: '▲',
    desc: '적중 시 3초 화상(초당 12%), 4번째 적중마다 반경 1.1칸 소폭발 35%',
    burn: { sec: 3, ratioPerSec: 0.12, tickSec: 0.5 }, // 원래 타격의 12%를 초당, 다시 맞으면 시간 갱신(겹치지 않음)
    explode: { every: 4, radius: 1.1, ratio: 0.35 },
  },
  ice: {
    id: 'ice', name: '빙결', theme: '제어', color: '#7ce0ff', icon: '❄',
    desc: '적중 시 2.5초 감속(이동 -20%, 공격 간격 ÷0.85, 보스 절반), 5번째 적중마다 최대 체력 5% 보호막',
    chill: { sec: 2.5, moveMul: 0.8, attackSpeedMul: 0.85, bossFactor: 0.5 },
    shield: { every: 5, hpPct: 0.05, cooldownSec: 4 },
  },
  lightning: {
    id: 'lightning', name: '번개', theme: '연쇄', color: '#ffe066', color2: '#9be7ff', icon: 'ϟ',
    desc: '공격 속도 +8%, 적중 시 2.5칸 안 다른 적 1명에게 30% 전격',
    attackSpeedMul: 1.08, // 공격 간격 ÷ 이 값
    arc: { range: 2.5, ratio: 0.3 },
  },
  abyss: {
    id: 'abyss', name: '심연', theme: '관통', color: '#c58aff', icon: '✦',
    desc: '피해 감소 보호막 35% 관통, 보스·강적(정예·포탑·히든 보스) 피해 +12%',
    shieldPierce: 0.35, // 피해 감소분(1 - shieldMul)의 35%를 무시한다
    strongMul: 1.12,
  },
};

/** 아무 속성도 정해지지 않았을 때 (무기 미장착 소인 등) */
export const DEFAULT_ELEMENT = 'physical';

/**
 * 원정 대장간 무기 속성: 보스 부산물(골렘 핵·수호자 심장)이면 심연, 아니면 주재료로 정한다.
 * 부적·인챈트는 속성이 없다 (그 병종의 무기 속성을 바꾸지 않는다)
 */
export const FORGE_ELEMENT_RULES = {
  bossByproduct: 'abyss',
  byRegion: { rockShard: 'physical', iceCrystal: 'ice', ancientGear: 'lightning', obsidian: 'fire' },
};

/**
 * 6A 이전 데이터의 옛 속성 id → 5속성. 몬스터 탄 색('crystal' 등)처럼 연출에만 쓰는 id는 그대로 둔다
 * 'weapon'은 [무기] 스킬·기본 공격이 장착 심연 무기의 속성을 이어받는다는 표시
 */
export const LEGACY_ELEMENTS = { neutral: 'physical', earth: 'physical', arcane: 'abyss', void: 'abyss' };
export const INHERIT_WEAPON = 'weapon';
