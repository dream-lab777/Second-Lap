import {
  STAGES, DEFAULT_STAGE, THEMES, THEME_CYCLE, STAGE_SCALING, MID_SCALING, HARD_SCALING, NEST_SCALING, BOSS_WAVES, MAP_SIZES, SILHOUETTES, SILHOUETTE_CYCLE, RAIDS,
} from '../data/stages.js';

/**
 * 스테이지 번호(1, 2, 3...) → 그 판의 테마, 체력·피해 배율, 등장 보스, 맵 모양.
 * 테마는 1번부터 THEME_CYCLE 순서로 돈다 (1 암반, 2 빙결, 3 기계, 4 화산, 5 암반...)
 * 실루엣은 SILHOUETTE_CYCLE(6종)을 돌고, 맵 크기는 MAP_SIZES에서 처음 맞는 규칙
 */
export function stageInfo(number) {
  const stage = Number.isInteger(number) && number > 0 ? number : 1;
  const step = stage - 1;
  const scale = stageScaling(stage);
  return {
    number: stage,
    theme: THEMES[THEME_CYCLE[step % THEME_CYCLE.length]],
    ...scale,
    bosses: bossesOf(stage),
    map: mapLayout(stage),
    raid: null,
  };
}

/** 이 스테이지의 보스 id 목록 (없으면 빈 목록) */
function bossesOf(stage) {
  const { every, loopFrom, list } = BOSS_WAVES;
  if (stage % every) return [];
  const n = stage / every - 1;
  return list[n < list.length ? n : loopFrom + ((n - loopFrom) % (list.length - loopFrom))];
}

/**
 * 스테이지 체력·피해 배율. 1스테이지 = ×1, 한 스테이지마다 STAGE_SCALING만큼 더한다.
 * MID_SCALING 구간(11~20)은 완만하게, HARD_SCALING.from을 넘으면 넘은 스테이지 수만큼 (1 + 값)을 거듭 곱한다 (MVP 5C 고난도)
 * turretHpMul·turretDamageMul: 레이저 포탑 체력·광선 배율 (20스테이지까지는 블록 체력·몬스터 피해 배율과 같다)
 */
export function stageScaling(number) {
  const stage = Number.isInteger(number) && number > 0 ? number : 1;
  const step = stage - 1;
  const S = STAGE_SCALING;
  const M = MID_SCALING;
  const H = HARD_SCALING;
  const mid = Math.max(0, Math.min(stage, M.to) - M.from);
  const hard = Math.max(0, stage - H.from);
  const curve = (key) => (1 + M[key]) ** mid * (1 + H[key]) ** hard;
  const blockLinear = 1 + S.blockHpPerStage * step;
  const damageLinear = 1 + S.monsterDamagePerStage * step;
  const N = NEST_SCALING;
  const nest = Math.max(0, Math.min(1, (stage - N.from) / (N.to - N.from))); // 7D
  return {
    nestHpMul: 1 + (N.hpMul - 1) * nest,
    nestDamageMul: 1 + (N.damageMul - 1) * nest,
    blockHpMul: blockLinear * curve('blockHpPerStage'),
    monsterHpMul: (1 + S.monsterHpPerStage * step) * curve('monsterHpPerStage'),
    monsterDamageMul: damageLinear * curve('monsterDamagePerStage'),
    turretHpMul: blockLinear * curve('turretPerStage'),
    turretDamageMul: damageLinear * curve('turretPerStage'),
  };
}

/**
 * 스테이지 생성기(core/stageGenerator.js)에 넘길 맵 정의.
 * 기본 덩어리(STAGES.lump)에 크기·특수 블록 수·실루엣을 덮어쓴다
 */
export function mapLayout(number) {
  const base = STAGES[DEFAULT_STAGE];
  const size = MAP_SIZES.find(({ upTo, every, offset }) => (upTo ? number <= upTo : number % every === offset)) ?? MAP_SIZES[MAP_SIZES.length - 1];
  const silhouette = SILHOUETTES[SILHOUETTE_CYCLE[(number - 1) % SILHOUETTE_CYCLE.length]];
  return {
    ...base,
    sizeName: size.name,
    gridSize: size.gridSize,
    radius: size.gridSize * base.radiusRatio,
    margin: size.margin,
    hpMul: size.hpMul,
    gainMul: size.gainMul,
    boss: size.boss ?? null,
    buried: size.buried,
    pack: size.pack,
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
