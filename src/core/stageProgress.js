import { THEMES, THEME_CYCLE, STAGE_SCALING, BOSS_WAVES } from '../data/stages.js';

/**
 * 스테이지 번호(1, 2, 3...) → 그 판의 테마, 체력·피해 배율, 등장 보스.
 * 테마는 1번부터 THEME_CYCLE 순서로 돈다 (1 암반, 2 빙결, 3 기계, 4 화산, 5 암반...)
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
  };
}
