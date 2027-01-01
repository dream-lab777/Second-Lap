// 공통 규칙 수치. 거리 단위는 "칸"(타일 1개 = 1)
import { TURRETS } from './turrets.js';

export const TICK_MS = 50; // core 고정 틱 간격

// 배속: 전투 화면 버튼으로 1 → 2 → 3배 순환. 틱 간격은 그대로 두고 한 프레임에 더 많은 틱을 돌린다
export const GAME_SPEEDS = [1, 2, 3];

export const START_SHARDS = 0;
export const START_UNITS = [{ weapon: 'pickaxe', count: 5, rarity: 1 }];
export const UNIT_CAP = 150; // 동시에 존재할 수 있는 소인 수 (성능 상한)

export const PASSIVE_SHARDS_PER_SEC = 0.5; // 기본 보급: 블록을 부수지 않아도 들어오는 파편

// 랜덤 소환. 병종 비율은 focus.js(BUILD_RULES)와 가진 유물이 정한다
// 7D 비용은 지금 살아 있는 소인 수를 따라간다: crowdFree명까지 cost, 그 위로 1명마다 +crowdStep, maxCost까지
// (7E-1에서 12명·+2.5를 8명·+3으로 당겨 오르는 것이 바로 보이게 했다).
// 합체하거나 소인이 죽으면 다시 싸진다. 묶음 소환은 한 명씩 차례로 뽑은 합계
// minCost: 할인 유물을 아무리 모아도 1명 비용은 이 아래로 내려가지 않는다
export const SUMMON = { cost: 26, batch: 5, minCost: 14, crowdFree: 8, crowdStep: 4, maxCost: 170 };

// 희귀도 1~4단계 (MVP 4.5C 개편). chance는 직접 소환 확률, 크기와 색은 view/theme.js
// hpMul 최대 체력, damageMul 블록·몬스터 피해, atkSpeedMul 공격 속도(공격 간격을 이 값으로 나눈다)
// 3합체(하위 3명 → 1명)가 손해가 되지 않도록 한 단계 위는 하위 3명 합계 이상의 화력을 갖는다
// chance는 직접 소환 확률. 전설은 직접 나오지 않고 3합체로만 만든다 (황금 혈통 유물 같은 보너스가 있을 때만 조금 나온다)
// 3단계 이상은 무기별 특수 능력이 붙는다 (weapons.js의 abilities)
export const RARITIES = [
  { level: 1, name: '일반', chance: 0.72, hpMul: 1, damageMul: 1, atkSpeedMul: 1, vfxTier: 1 },
  { level: 2, name: '고급', chance: 0.26, hpMul: 3.6, damageMul: 3.3, atkSpeedMul: 1.15, vfxTier: 1 },
  { level: 3, name: '에픽', chance: 0.02, hpMul: 13.5, damageMul: 11.5, atkSpeedMul: 1.25, vfxTier: 2 },
  { level: 4, name: '전설', chance: 0, hpMul: 50, damageMul: 40, atkSpeedMul: 1.35, vfxTier: 2 },
];

// 3합체: 같은 병종·같은 등급 소인 count명 → 한 단계 위 1명
export const MERGE = { count: 3 };

// 유물을 아무리 겹쳐도 넘지 못하는 선
export const STAT_LIMITS = {
  minAttackIntervalSec: 0.15, maxChainChance: 0.8, minCommonChance: 0.2,
  minSlowMul: 0.2, // 둔화로 남는 이동 속도의 하한
  minDamageTakenMul: 0.25, // 받는 피해 감소의 하한
};

// 타격 이펙트 등급 (1~4). 희귀도가 1~2등급을 정하고, 장비가 mods.vfxTier로 3~4등급을 줄 수 있다
export const VFX = { maxTier: 4, defaultElement: 'neutral' };

export const FIELD_MARGIN = 4; // 덩어리 바깥 빈 땅 두께(칸)

// 블록 종류별 수치. shards = 파괴 시 얻는 파편
// buried: 중층에 묻힌 특수 블록. 노출되기 전에는 범위 피해로 부서지지 않는다 (최소 체력 1)
// guarded: 노출되기 전에는 범위 피해로 부서지지 않는다 (6O 코어. 묻힌 힌트 그림은 없다)
// layer: outer 외피, mid 중층(자가 수복·재료 드롭 대상), core 코어. 체력은 스테이지 배율을 곱해 쓴다
export const BLOCK_TYPES = {
  shell: { name: '외피', hp: 12, shards: 1, layer: 'outer' },
  rock: { name: '중층', hp: 70, shards: 3, layer: 'mid' },
  core: { name: '코어', hp: 1500, shards: 43, layer: 'core', guarded: true },
  relic: { name: '유물', hp: 70, shards: 3, layer: 'mid', buried: true },
  nest: { name: '몬스터 둥지', hp: 70, shards: 3, layer: 'mid', buried: true },
  eliteNest: { name: '정예 둥지', hp: 70, shards: 3, layer: 'mid', buried: true },
  // 레이저 포탑 (turrets.js). turret: 포탑 정의 id
  turret: { name: '레이저 포탑', hp: 70 * TURRETS.laser.hpMul, shards: TURRETS.laser.shards, layer: 'mid', buried: true, turret: 'laser' },
  // 보스 토벌전 동력 수정 (MVP 4.5C). 판 도중에 빈칸에 솟아나는 구조물. 체력은 RAID_PHASES.crystalHp × 스테이지 블록 배율
  powerCrystal: { name: '동력 수정', hp: 1, shards: 0, layer: 'crystal' },
  // 6Z 딜 측정용 거암. immortal: 피해를 재기만 하고 닳지 않는다
  boulder: { name: '고대 거암', hp: 1, shards: 0, layer: 'boulder', immortal: true },
};

// 영구 세이브 슬롯 수 (core/saveStorage.js)
export const SAVE_SLOTS = 3;

// 목표 블록 선택 점수 (낮을수록 우선)
export const TARGETING = {
  pathWeight: 1, // 평소: 걸어갈 거리
  crowdWeight: 0.45, // 이미 그 블록을 노리는 소인 1명당 벌점 (한 블록에 다 몰리지 않게)
  rallyWeight: 3, // 집결 핑이 있을 때: 핑까지의 거리
  rallyPathWeight: 0.05,
  turretBonus: 6, // 깨어난 레이저 포탑은 걸음 수 이만큼 가깝게 친다 (근처 소인이 포탑부터 부수게)
};

/** 6W 일회성 집결 핑. holdSec: 핑을 따르는 시간, arriveRadius: 이 거리(칸) 안에 들면 도착으로 본다 */
export const RALLY = { holdSec: 3.5, arriveRadius: 1.75 };

export const COMBAT = {
  meleeReach: 0.95, // 근접 공격이 닿는 거리 (소인, 몬스터 공통)
  splashPad: 0.5, // 범위 피해가 몬스터에게 닿는 거리 = splash + splashPad
  repathSec: 0.25, // 움직이는 상대를 쫓을 때 경로를 다시 찾는 간격
  structureReach: 0.4, // 동력 수정처럼 칸을 차지한 구조물은 공격이 닿는 거리에 이만큼 더한다 (칸 중심까지 재므로)
};

/** 그래픽 품질 단계 (MVP 6C). 단계별 연출 수치는 view/theme.js의 GRAPHICS */
export const GRAPHICS_QUALITIES = ['high', 'medium', 'low'];

/** 심연 PC 조준 방식 (MVP 6F). facing: 가는 쪽(기본), mouse: 마우스 커서 쪽 */
export const PC_AIM_MODES = ['facing', 'mouse'];
