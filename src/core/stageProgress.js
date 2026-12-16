import {
  STAGES, DEFAULT_STAGE, THEMES, THEME_CYCLE, STAGE_SCALING, BOSS_WAVES, MAP_SIZES, SILHOUETTES, SILHOUETTE_CYCLE, RAIDS,
} from '../data/stages.js';

/**
 * 스테이지 번호(1, 2, 3...) → 그 판의 테마, 체력·피해 배율, 등장 보스, 맵 모양.
 * 테마는 1번부터 THEME_CYCLE 순서로 돈다 (1 암반, 2 빙결, 3 기계, 4 화산, 5 암반...)
 * 실루엣은 SILHOUETTE_CYCLE(6종)을 돌고, 맵 크기는 MAP_SIZES에서 처음 맞는 규칙
 */
export function stageInfo(number) {
  const stage = Number.isInteger(number) && number > 0 ? number : 1;
  const step = stage - 1;
  return {
    number: stage,
    theme: THEMES[THEME_CYCLE[step % THEME_CYCLE.length]],
    blockHpMul: 1 + STAGE_SCALING.blockHpPerStage * step,
    monsterHpMul: 1 + STAGE_SCALING.monsterHpPerStage * step,
    monsterDamageMul: 1 + STAGE_SCALING.monsterDamagePerStage * step,
    bosses: BOSS_WAVES.filter(({ every, offset }) => stage % every === offset).flatMap((wave) => wave.monsters),
    map: mapLayout(stage),
    raid: null,
  };
}

/**
 * 스테이지 생성기(core/stageGenerator.js)에 넘길 맵 정의.
 * 기본 덩어리(STAGES.lump)에 크기·특수 블록 수·실루엣을 덮어쓴다
 */
export function mapLayout(number) {
  const base = STAGES[DEFAULT_STAGE];
  const size = MAP_SIZES.find(({ every, offset }) => number % every === offset) ?? MAP_SIZES[MAP_SIZES.length - 1];
  const silhouette = SILHOUETTES[SILHOUETTE_CYCLE[(number - 1) % SILHOUETTE_CYCLE.length]];
  return {
    ...base,
    sizeName: size.name,
    gridSize: size.gridSize,
    radius: size.gridSize * base.radiusRatio,
    buried: size.buried,
    turrets: size.turrets,
    silhouette: silhouette.id,
  };
}

/** 보스 토벌전 판 정보. 배율은 raid.stage 스테이지의 것을 쓰고, 테마는 raid.theme */
export function raidInfo(raidId) {
  const raid = RAIDS[raidId];
  if (!raid) return null;
  const base = stageInfo(raid.stage);
  return { ...base, theme: THEMES[raid.theme], bosses: [raid.boss], map: null, raid };
}

/** 열린 토벌전 id 목록. unlockStage를 한 번이라도 클리어했으면(최고 도달이 그보다 크면) 열린다 */
export function unlockedRaids(progress) {
  const best = Number.isInteger(progress?.best) ? progress.best : 1;
  return Object.values(RAIDS).filter((r) => best > r.unlockStage).map((r) => r.id);
}
