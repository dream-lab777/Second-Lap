// 7E-2 전체 도감(획득·룬워드·몬스터·탐사 일지) 달성률과 수집 보너스. 순수 로직
// 새로 저장하는 것은 없다. 이미 있는 기록(대장간 codex, 심연 기록, 스테이지)에서 센다
import { ABYSS_BOSSES, ABYSS_MONSTERS } from '../data/abyssMonsters.js';
import { BOSS_POOL_IDS, MONSTER_POOL_IDS } from '../data/monsterPool.js';
import { SKILL_RUNEWORDS } from '../data/abyssSkills.js';
import { LORE_IDS } from '../data/abyssStory.js';
import { VILLAGE_IDS } from '../data/abyssVillages.js';
import { ARMORS } from '../data/armors.js';
import { ARCHIVIST, CODEX_STEPS } from '../data/codexBonus.js';
import { CHARM_RECIPES, WEAPON_RECIPES } from '../data/forge.js';
import { NEST_POOLS } from '../data/monsters.js';
import { MYTHIC_ABYSS } from '../data/mythic.js';
import { FORGE_RUNEWORDS, RUNES } from '../data/runes.js';
import { RAIDS, THEME_CYCLE } from '../data/stages.js';
import { bossPity } from './abyss/abyssPets.js';
import { unlockedRaids } from './stageProgress.js';

/** 획득 도감의 모든 칸 */
export const GEAR_ENTRIES = [
  ...[...Object.values(WEAPON_RECIPES), ...Object.values(CHARM_RECIPES), ...Object.values(ARMORS).filter((a) => !a.abyss)], // 심연에서 나오던 로브는 7E-1부터 새로 얻지 못한다
  ...Object.entries(MYTHIC_ABYSS).map(([id, m]) => ({ ...m, id, kind: m.slot, frame: 'mage' })), // 6Z-1 심연 신화 2종
  ...Object.values(RUNES).map((r) => ({ ...r, kind: 'rune' })),
];

/** 심연 신화는 원정 도감이 아니라 심연 기록에 남는다 (분해해도 mythicSeen에 있다) */
export const hasGear = ({ forge, abyss }, id) => !!forge.codex[id] || (abyss.mythicSeen ?? []).includes(id) || (!!MYTHIC_ABYSS[id] && abyss.equipment.inventory.some((it) => it.base === id));

/** 지금까지의 최고 깊이. 환생해도 줄지 않는다 */
export const deepest = (abyss) => Math.max(abyss.classProgress.maxDepth, abyss.bestDepth);

/** 원정 몬스터가 나오는 지역 목록 */
export const mobThemes = (id) => THEME_CYCLE.filter((t) => NEST_POOLS.nest[t][id] || NEST_POOLS.eliteNest[t][id]);
/** 처음 만나는 스테이지 */
export const mobStage = (id) => Math.min(...mobThemes(id).map((t) => THEME_CYCLE.indexOf(t) + 1));

/**
 * 몬스터 발견 여부 { mobs 일반·정예 24종, bosses 보스 8종 } 각각 { id: boolean } (7F 원정과 심연을 하나로 센다)
 * 어느 쪽이든 나오는 지역·깊이까지 가 봤거나 포획했으면 발견한 것으로 본다.
 * 히든 보스는 따로 남긴 기록이 없어 포획했거나 천장이 찼으면(쓰러뜨렸으면) 발견이다
 */
export function monsterFinds({ abyss, progress }) {
  const depth = deepest(abyss);
  const open = unlockedRaids(progress);
  const { captured } = abyss.pets;
  const raid = Object.fromEntries(Object.values(RAIDS).map((r) => [r.boss, r.id]));
  const seenBoss = (id) => (raid[id] ? open.includes(raid[id]) : ABYSS_BOSSES[id] ? abyss.classProgress.actsCleared >= ABYSS_BOSSES[id].act : false);
  return {
    mobs: Object.fromEntries(MONSTER_POOL_IDS.map((id) => [id, !!captured[id] || progress.best >= mobStage(id) || (depth > 0 && depth >= ABYSS_MONSTERS[id].depth[0])])),
    bosses: Object.fromEntries(BOSS_POOL_IDS.map((id) => [id, !!captured[id] || bossPity(abyss.pets, id) > 0 || seenBoss(id)])),
  };
}

const tally = (list) => ({ found: list.filter(Boolean).length, total: list.length });

/**
 * 도감 전체의 수집 상태
 * @param model { forge, abyss, progress }
 * @returns {{ found, total, pct 내림 %, parts: { gear, runeword, monster, journal } 각각 { found, total } }}
 */
export function codexProgress(model) {
  const { forge, abyss } = model;
  const parts = {
    gear: tally(GEAR_ENTRIES.map((r) => hasGear(model, r.id))),
    runeword: tally([...Object.keys(FORGE_RUNEWORDS).map((id) => forge.runewords[id]), ...Object.keys(SKILL_RUNEWORDS).map((id) => abyss.runewords[id])]),
    monster: tally(Object.values(monsterFinds(model)).flatMap((g) => Object.values(g))),
    journal: tally([...VILLAGE_IDS.map((id) => abyss.discoveredVillages.includes(id)), ...LORE_IDS.map((id) => abyss.storyLogs.includes(id))]),
  };
  const all = Object.values(parts);
  const found = all.reduce((n, p) => n + p.found, 0);
  const total = all.reduce((n, p) => n + p.total, 0);
  return { found, total, pct: Math.floor((found / total) * 100), parts };
}

/** 이 구간을 여는 데 필요한 개수 */
const needOf = (step, total) => Math.ceil((total * step.pct) / 100);

/**
 * 지금 적용 중인 수집 보너스
 * @returns {{ damage, hp, mining, exp, essence, steps: 열린 구간, archivist, next: { step, left } | null, progress }}
 */
export function codexBonus(model) {
  const progress = codexProgress(model);
  const steps = CODEX_STEPS.filter((s) => progress.found >= needOf(s, progress.total));
  const archivist = LORE_IDS.every((id) => model.abyss.storyLogs.includes(id));
  const sum = { damage: 0, hp: 0, mining: 0, exp: 0, essence: 0 };
  for (const { bonus } of [...steps, ...(archivist ? [ARCHIVIST] : [])]) for (const [key, v] of Object.entries(bonus)) sum[key] += v;
  const step = CODEX_STEPS[steps.length];
  return { ...sum, steps, archivist, progress, next: step ? { step, left: needOf(step, progress.total) - progress.found } : null };
}

/** 원정 GameState의 bonusMods 모양. 보너스가 없으면 null */
export function codexMods({ damage = 0, hp = 0, mining = 0 } = {}) {
  const mods = {};
  if (damage) mods.damagePctAdd = damage;
  if (hp) mods.hpPctAdd = hp;
  if (mining) mods.blockDamageMul = 1 + mining;
  return Object.keys(mods).length ? mods : null;
}

/** 심연의 정수 수량에 [심연의 기록자]를 더한다 */
export const withEssenceBonus = (n, bonus) => Math.round(n * (1 + (bonus?.essence ?? 0)));
