// 난이도·숙련도 시뮬레이션. 화면 없이 core만 돌린다.
// 사용법: node scripts/simulate.mjs [판 수=20] [구역=all] [스테이지·대상만, 쉼표로] (구역이 첫 자리여도 된다: simulate.mjs abyss)
//   구역: all(전부) | ab(3합체 A/B) | raid(보스 토벌전) | base(스테이지·숙련도·장비·합체 통계)
//         | c5(5C 고난도: 아티팩트·심연 영웅) | mastery(숙련도 성장 속도만) | el(6B 5속성 무기 세트 비교)
//         | target(6J 권장 목표: 스테이지별 장비·룬·회피, 준보스 포함, 보스 패턴 피해 통계)
//         | build(7D 인게임 빌드: 한 병종 유물만 고를 때 vs 등급만 볼 때, 세 번째 자리는 `5,pickaxe`처럼 스테이지·병종)
//         | d7(7D 목표: 1·5·10·14·15·20·25·30과 토벌전 × 장비 4단계. 승률·시간·최대 인원·몬스터 생존 시간, 세 번째 자리는 `14,g5`처럼 대상·장비. STYLE=spam이면 합체 없이 ×5 연타)
//         | abyss(6J 심연 보스 벤치마크: 스펙별 처치 시간·패턴 노출·생존, 룬워드 T1/T3)
//         | grow(심연 레벨 성장 속도: 첫 보스 전까지)
// 코어 비교(6O): 환경 변수 CORES=개수 CORE_HP=체력 CORE_DEPTH=깊이 비율로 원정 코어 수치를 바꿔 돌린다
// 결과는 PROJECT_CONTEXT.md의 "난이도 시뮬레이션"에 옮겨 적는다
import { GameState } from '../src/core/GameState.js';
import { MasteryTracker } from '../src/core/MasteryTracker.js';
import { summon, buyRelic, chooseRelic, mergeUnits, rallyAt, summonAbyssHero } from '../src/core/commands.js';
import { artifactBonus, PET_IDS } from '../src/core/abyss/abyssPets.js';
import { buildAbyssHero } from '../src/core/abyssHero.js';
import { defaultAbyss, cleanAbyss } from '../src/core/abyss/abyssProfile.js';
import { rollAbyssEquipment } from '../src/core/abyss/abyssEquipment.js';
import { createRng } from '../src/core/rng.js';
import { inCast } from '../src/core/bossSkills.js';
import { benchAbyss, benchGrowth } from './simulateAbyss.mjs';
import { MAP_SIZES, NEST_SCALING, RAIDS, STAGES } from '../src/data/stages.js';
import { BLOCK_TYPES, RARITIES, SUMMON } from '../src/data/balance.js';
import { MASTERY } from '../src/data/mastery.js';
import { cleanForge, buildEquipment } from '../src/core/forgeLogic.js';
import { weaponRecipeId } from '../src/data/forge.js';
import { MYTHIC_WEAPONS } from '../src/data/mythic.js';
import { WEAPONS } from '../src/data/weapons.js';
import { RELICS } from '../src/data/relics.js';
import { summonShares } from '../src/core/focus.js';
import { ELEMENTS } from '../src/data/elements.js';

if (process.env.CORES) STAGES.lump.cores.count = Number(process.env.CORES);
if (process.env.CORE_DEPTH) STAGES.lump.cores.depth = Number(process.env.CORE_DEPTH);
if (process.env.NEST) [NEST_SCALING.hpMul, NEST_SCALING.damageMul] = process.env.NEST.split(',').map(Number); // 7D 둥지 몬스터 배율 비교
if (process.env.BIGBOSS) [MAP_SIZES[1].boss.hpMul, MAP_SIZES[1].boss.damageMul] = process.env.BIGBOSS.split(',').map(Number); // 초대형 맵 보스 배율 비교
if (process.env.CORE_HP) BLOCK_TYPES.core.hp = Number(process.env.CORE_HP);

const argv = process.argv.slice(2);
if (argv[0] && !Number(argv[0])) argv.unshift('20');
const RUNS = Number(argv[0]) || 20;
const PART = argv[1] ?? 'all';
const ONLY = argv[2]?.split(',') ?? null; // 여러 프로세스로 나눠 돌릴 때 쓴다
const GEAR_ONLY = process.env.GEAR?.split(',') ?? null; // target 구역에서 볼 장비만 (g5,g8t1 등)
const SEED0 = Number(process.env.SEED0) || 0; // target 구역의 시작 시드. 같은 조건을 여러 프로세스로 나눌 때 겹치지 않게 한다
const picked = (id) => !ONLY || ONLY.includes(String(id));
const runs = (part) => PART === 'all' || PART === part;
// 소환 규칙 비교용: SUMMON='{"crowdStep":5}' CHANCES=0.8,0.18,0.02,0
if (process.env.SUMMON) Object.assign(SUMMON, JSON.parse(process.env.SUMMON));
if (process.env.CHANCES) process.env.CHANCES.split(',').forEach((c, i) => { RARITIES[i].chance = Number(c); });
const LIMIT_MS = 15 * 60 * 1000; // 15분 안에 못 끝내면 패배로 센다

/** 6W 핑은 한 번 부르면 끝나므로, 위협이 남아 있으면 사람처럼 REPING_MS마다 다시 찍는다 */
const REPING_MS = 4500;
const pings = new WeakMap(); // 판 → { x, y, at }
function pingAt(s, { x, y }) {
  const last = pings.get(s);
  if (last && last.x === x && last.y === y && s.elapsedMs - last.at < REPING_MS) return;
  pings.set(s, { x, y, at: s.elapsedMs });
  s.applyCommand(rallyAt(x, y));
}

/** 깨어난 레이저 포탑이 있으면 그쪽으로 집결 (MVP 4.5A) */
function rallyOnTurret(s) {
  const t = s.turrets.find((x) => x.active && x.alive);
  if (t) pingAt(s, t);
}
const buyOrSummon = (s) => (s.units.length >= 20 && s.canBuyRelic() ? s.applyCommand(buyRelic()) : s.applyCommand(summon()));

/** 깨어난 포탑이나 동력 수정이 있으면 그쪽으로 집결 (MVP 4.5C: 토벌전 동력 수정 포함) */
function rallyOnThreat(s) {
  const crystal = (s.crystals ?? [])[0];
  if (crystal) {
    pingAt(s, crystal);
    return;
  }
  rallyOnTurret(s);
}

/** 합체해도 경제 판단이 같도록, 소인 수 대신 일반 소인 기준 머릿수(등급마다 3배)로 유물 구매를 정한다 */
const headcount = (s) => s.units.reduce((n, u) => n + 3 ** (u.rarity - 1), 0);
const spend = (s) => (headcount(s) >= 20 && s.canBuyRelic() ? s.applyCommand(buyRelic()) : s.applyCommand(summon()));

/** 3합체 A/B 비교용 (MVP 4.5C). 합체만 다르고 집결·소환·유물 규칙은 같다 */
const AB = {
  noMerge: { name: '합체 안 함', every: 1500, act: (s) => { rallyOnThreat(s); spend(s); } },
  eagerMerge: {
    name: '3합체 적극 사용', every: 1500,
    act: (s) => {
      rallyOnThreat(s);
      if (s.canMerge()) s.applyCommand(mergeUnits());
      spend(s);
    },
  },
};

/** 토벌전: 3합체에 더해 동력 수정이 없을 때는 보스에게 집결을 찍는다 (곡괭이·마법사는 스스로 보스를 쫓지 않는다) */
const RALLY_BOSS = {
  name: '3합체 + 보스 집결', every: 1500,
  act: (s) => {
    AB.eagerMerge.act(s);
    if (!s.crystals.length && s.bosses[0]) pingAt(s, { x: Math.round(s.bosses[0].x), y: Math.round(s.bosses[0].y) });
  },
};

/** 6J 권장 목표 플레이: 3합체·집결·유물에 더해 예고를 보고 피한다 / 피하지 않는다 */
const SKILLED = { ...AB.eagerMerge, name: '회피', dodge: true };
const CARELESS = { ...AB.eagerMerge, name: '회피 안 함' };

/** 7D ×5 연타: 합체하지 않고 5명을 살 수 있을 때마다 바로 소환하고, 남는 파편이 소환비보다 싼 유물에 닿으면 유물을 산다 */
const SPAM = {
  name: '×5 연타', every: 400, dodge: true,
  act: (s) => {
    rallyOnThreat(s);
    if (s.canSummon(5)) s.applyCommand(summon(5));
    else if (s.canBuyRelic() && s.relicCost < (s.summonPrice?.(5) ?? s.summonCost * 5)) s.applyCommand(buyRelic());
  },
};

/** 플레이 방식. every ms마다 불린다 */
const STRATEGIES = {
  // 1.5초마다 소환할 수 있으면 소환, 유물이 나오면 첫 번째
  summonOnly: { name: '1.5초마다 소환만', every: 1500, act: (s) => s.applyCommand(summon()) },
  // 소인이 20명 이상이면 유물을 사고, 아니면 소환
  balanced: {
    name: '소환하면서 유물도 구매', every: 1500,
    act: (s) => (s.units.length >= 20 && s.canBuyRelic() ? s.applyCommand(buyRelic()) : s.applyCommand(summon())),
  },
  // 5초에 1명
  lazy: { name: '5초에 1명씩 느긋하게', every: 5000, act: (s) => s.applyCommand(summon()) },
  // 소환·유물 구매 + 깨어난 포탑에 집결 (MVP 4.5A)
  rally: { name: '소환·유물 + 포탑 집결', every: 1500, act: (s) => { rallyOnTurret(s); buyOrSummon(s); } },
  // 위에 더해 소인이 30명 이상이면 일괄 합체
  merging: {
    name: '소환·유물 + 포탑 집결 + 30명부터 일괄 합체', every: 1500,
    act: (s) => {
      rallyOnTurret(s);
      if (s.units.length >= 30 && s.canMerge()) s.applyCommand(mergeUnits());
      buyOrSummon(s);
    },
  },
};

/**
 * 6J 예고 회피: 예고가 뜨고 DODGE_REACT_MS 뒤, 범위 안에 소인이 있으면 범위 밖 가장 가까운 열린 칸에 집결 핑을 찍는다.
 * 예고가 끝나면 소인들이 알아서 풀린다 (6W)
 */
const DODGE_REACT_MS = 300;
function dodgeCasts(s, memo) {
  const boss = s.monsters.find((m) => m.alive && m.cast);
  if (!boss) {
    memo.cast = null;
    return;
  }
  const { cast } = boss;
  if (memo.cast === cast || (cast.sec - cast.left) * 1000 < DODGE_REACT_MS) return;
  const inside = s.units.filter((u) => u.alive && inCast(cast, u));
  if (inside.length < s.units.length * 0.2) return; // 몇 명뿐이면 떼 전체를 물리지 않는다
  memo.cast = cast;
  const cx = inside.reduce((n, u) => n + u.x, 0) / inside.length;
  const cy = inside.reduce((n, u) => n + u.y, 0) / inside.length;
  const wide = { ...cast, radius: (cast.radius ?? 0) + 0.6, range: (cast.range ?? 0) + 0.6, halfRad: (cast.halfRad ?? 0) + 0.15 };
  let best = null;
  let bestD = Infinity;
  for (let y = Math.round(cy) - 6; y <= Math.round(cy) + 6; y++) {
    for (let x = Math.round(cx) - 6; x <= Math.round(cx) + 6; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d < bestD && s.grid.isOpen(x, y) && !inCast(wide, { x, y })) {
        best = { x, y };
        bestD = d;
      }
    }
  }
  if (best) s.applyCommand(rallyAt(best.x, best.y));
}

/** 6J 보스 피해 통계: 피해량으로 패턴(강타·레이저)과 평타를 가른다. stats: { casts, patternHits, patternDamage, normalDamage, otherDamage } */
function watchDamage(state, stats) {
  const hurt = state._damageUnit;
  state._damageUnit = function watched(unit, amount, source = null) {
    if (unit.alive) {
      const def = source?.def?.boss ? source.def : null;
      if (def && def.skills?.order.some((k) => Math.abs(amount - source.damage * def[k].damageMul) < 1e-6)) {
        stats.patternHits++;
        stats.patternDamage += amount;
      } else if (def) stats.normalDamage += amount;
      else stats.otherDamage += amount;
    }
    return hurt.call(this, unit, amount, source);
  };
}

const NOW = { ms: 0 }; // play가 돌리고 있는 판의 시각 (이벤트 통계용)
function play(stageNumber, seed, strategy, mastery = {}, equipment = undefined, raid = null, onEvent = null, extra = {}) {
  const { stats, wish, ...options } = extra; // wish: 모으려는 병종 (7D 빌드)
  const state = new GameState({ stageNumber, seed, mastery, equipment, raid, ...options });
  if (stats) watchDamage(state, stats);
  const dodge = {};
  let wait = 0;
  while (!state.isOver && state.elapsedMs < LIMIT_MS) {
    if (state.relicOffer) {
      // 높은 등급을 고른다. 모으려는 병종이 있으면 그 병종 유물이 먼저
      const mine = (r) => (wish && RELICS[r.id].weapon === wish ? 10 : 0);
      const best = [...state.relicOffer].sort((a, b) => mine(b) + b.star - mine(a) - a.star)[0];
      state.applyCommand(chooseRelic(best.id));
    }
    wait -= 50;
    if (wait <= 0 && !dodge.cast) { // 대피 핑을 찍은 동안은 원래 집결로 덮어쓰지 않는다
      strategy.act(state);
      wait = strategy.every;
    }
    if (strategy.dodge) dodgeCasts(state, dodge);
    state.tick();
    NOW.ms = state.elapsedMs;
    const events = state.drainEvents();
    if (stats) for (const e of events) if (e.type === 'bossCast') stats.casts++;
    if (onEvent) events.forEach(onEvent);
  }
  return state;
}

/** 숙련도 레벨 L에 해당하는 누적치 (모든 무기) */
const masteryAt = (level) => Object.fromEntries(Object.entries(MASTERY).map(([id, m]) => [id, level ? m.needs[level - 1] : 0]));

const pct = (n, d) => `${n}/${d}`;
const sec = (ms) => `${Math.round(ms / 1000)}초`;

console.log(`판 수: 조건마다 ${RUNS}판, 제한 ${LIMIT_MS / 60000}분\n`);

// 0) 3합체 A/B (MVP 4.5C): 5·10·20스테이지, 숙련도 5, 장비 없음
if (runs('ab')) {
  console.log('## 3합체 A/B (숙련도 5, 장비 없음, 소환·유물 + 포탑 집결)');
  console.log('스테이지 | 조건 | 승률 | 평균 클리어 시간 | 끝날 때 소인 수(평균) | 끝날 때 머릿수 | 판당 합체');
  for (const stageNumber of [5, 10, 20].filter(picked)) {
    for (const strategy of Object.values(AB)) {
      let wins = 0;
      let time = 0;
      let left = 0;
      let heads = 0;
      let merges = 0;
      for (let seed = 1; seed <= RUNS; seed++) {
        const s = play(stageNumber, seed * 7919 + stageNumber, strategy, masteryAt(5), undefined, null, (e) => { if (e.type === 'unitsMerged') merges++; });
        if (s.result === 'clear') {
          wins++;
          time += s.elapsedMs;
        }
        left += s.units.length;
        heads += headcount(s);
      }
      console.log(`${stageNumber} | ${strategy.name} | ${pct(wins, RUNS)} | ${wins ? sec(time / wins) : '-'} | ${(left / RUNS).toFixed(1)} | ${(heads / RUNS).toFixed(1)} | ${(merges / RUNS).toFixed(1)}`);
    }
  }
}

// 1) 스테이지 1·5·10·20 승률 (5 = 31×31 대형, 10·20 = 35×35 초대형, 포탑 포함)
// 장비 묶음: 대장간 시나리오(base)와 토벌전(raid)이 함께 쓴다
/** 병종별 무기 주재료. 병종 성격에 맞춘다 */
const REGION_OF = { pickaxe: 'rockShard', sword: 'ancientGear', mage: 'obsidian', hammer: 'obsidian' };
const CHARM_OF = { pickaxe: 'charmQuarry', sword: 'charmBulwark', mage: 'charmEmber', hammer: 'charmShatter' };
const MYTHIC_OF = Object.fromEntries(Object.values(MYTHIC_WEAPONS).map((w) => [w.frame, w.id]));
function gearSet({ byproduct, level, runes = [], charmLevel = null, rarity = 1, runeTier = 1, runeLevel = 1, armor = null, mythic = false }) {
  const items = [];
  const equipped = {};
  for (const [i, id] of Object.keys(MASTERY).entries()) {
    const weaponId = i * 2 + 1;
    const own = mythic ? MYTHIC_OF[id] : null; // 신화 무기는 병종마다 하나 (data/mythic.js)
    items.push({ id: weaponId, recipe: own ?? weaponRecipeId(id, REGION_OF[id], byproduct), rarity: own ? 5 : rarity, level, sockets: runes.length ? runes.map((r) => ({ id: r, tier: runeTier, level: runeLevel })) : [null] });
    equipped[id] = { weapon: weaponId, charm: null };
    if (charmLevel !== null) {
      items.push({ id: weaponId + 1, recipe: CHARM_OF[id], rarity, level: charmLevel });
      equipped[id].charm = weaponId + 1;
    }
    if (armor) {
      items.push({ id: 100 + i, recipe: armor, rarity, level });
      equipped[id].armor = 100 + i;
    }
  }
  return buildEquipment(cleanForge({ items, equipped }));
}
const GEAR = [
  ['장비 없음', undefined],
  ['일반 +5 (턱니)', gearSet({ byproduct: 'miteJaw', level: 5 })],
  ['일반 +5 + 부적 +5', gearSet({ byproduct: 'miteJaw', level: 5, charmLevel: 5 })],
  ['보스 +8 (수호자) + 룬 3개 + 부적 +8', gearSet({ byproduct: 'guardianHeart', level: 8, runes: ['runeAbyss', 'runeFlame', 'runeStone'], charmLevel: 8 })],
];

/** 6J 드롭 장비 단계: 희귀도·강화·룬 등급이 함께 오른다 (룬은 흔한 돌·불꽃·심연) */
const DROP_RUNES = ['runeStone', 'runeFlame', 'runeAbyss'];
const DROP_GEAR = {
  none: ['무장비', undefined],
  g0: ['+0 일반 · 룬 T1 1개', gearSet({ byproduct: 'miteJaw', level: 0, runes: DROP_RUNES.slice(0, 1) })],
  g5: ['+5 고급 · 룬 T1 2개 · 부적 +5', gearSet({ byproduct: 'miteJaw', level: 5, charmLevel: 5, rarity: 2, runes: DROP_RUNES.slice(0, 2), runeLevel: 2 })],
  g5t3: ['+5 고급 · 룬 T3 2개 · 부적 +5', gearSet({ byproduct: 'miteJaw', level: 5, charmLevel: 5, rarity: 2, runes: DROP_RUNES.slice(0, 2), runeTier: 3, runeLevel: 5 })],
  g8t1: ['+8 에픽 · 룬 T1 3개 · 부적 +8', gearSet({ byproduct: 'guardianHeart', level: 8, charmLevel: 8, rarity: 3, runes: DROP_RUNES, runeLevel: 2 })],
  g8: ['+8 에픽 · 룬 T3 3개 · 부적 +8', gearSet({ byproduct: 'guardianHeart', level: 8, charmLevel: 8, rarity: 3, runes: DROP_RUNES, runeTier: 3, runeLevel: 5 })],
  g10: ['+10 전설 · 룬 T4 3개 · 부적·방어구 +10', gearSet({ byproduct: 'guardianHeart', level: 10, charmLevel: 10, rarity: 4, runes: DROP_RUNES, runeTier: 4, runeLevel: 8, armor: 'armor_quarry_plate' })],
  g10m: ['+10 신화 · 룬 T5 3개 · 부적·방어구 +10', gearSet({ byproduct: 'guardianHeart', level: 10, charmLevel: 10, rarity: 4, runes: DROP_RUNES, runeTier: 5, runeLevel: 10, armor: 'armor_quarry_plate', mythic: true })],
};

if (runs('base')) {
console.log('\n## 스테이지별 승률 (숙련도 0 / 5 / 10)');
for (const stageNumber of [1, 5, 10, 20].filter(picked)) {
  for (const strategy of Object.values(STRATEGIES)) {
    const cells = [0, 5, 10].map((level) => {
      let wins = 0;
      let time = 0;
      let bosses = 0;
      for (let seed = 1; seed <= RUNS; seed++) {
        const s = play(stageNumber, seed * 7919 + stageNumber, strategy, masteryAt(level));
        if (s.result === 'clear') {
          wins++;
          time += s.elapsedMs;
        }
        bosses += s.bossesKilled;
      }
      const boss = stageNumber % 5 === 0 ? `, 보스 ${(bosses / RUNS).toFixed(1)}` : '';
      return `${pct(wins, RUNS)} (${wins ? sec(time / wins) : '-'}${boss})`;
    });
    console.log(`스테이지 ${stageNumber} | ${strategy.name} | ${cells.join(' | ')}`);
  }
}

}

if ((runs('base') || runs('mastery')) && picked('mastery')) {
// 2) 숙련도 성장 속도: 1~10스테이지를 고르게 돌며 판당 평균 점수
console.log('\n## 숙련도 성장 속도 (숙련도 0, 소환·유물 + 포탑 집결, 스테이지 1~10 평균)');
const totals = Object.fromEntries(Object.keys(MASTERY).map((id) => [id, 0]));
let games = 0;
const loot = {};
for (let stageNumber = 1; stageNumber <= 10; stageNumber++) {
  for (let seed = 1; seed <= RUNS; seed++) {
    const s = play(stageNumber, seed * 104729 + stageNumber, STRATEGIES.rally);
    const fresh = new MasteryTracker({});
    for (const id of Object.keys(totals)) totals[id] += s.mastery.counts[id] - fresh.counts[id];
    for (const [id, n] of Object.entries(s.loot)) loot[id] = (loot[id] ?? 0) + n;
    games++;
  }
}
for (const [id, m] of Object.entries(MASTERY)) {
  const perGame = totals[id] / games;
  console.log(`${id} | 판당 ${Math.round(perGame)} (${m.unit}) | Lv.10(${m.needs.at(-1)})까지 약 ${Math.round(m.needs.at(-1) / perGame)}판`);
}
console.log('\n## 판당 평균 재료 (위와 같은 판)');
console.log(Object.entries(loot).map(([id, n]) => `${id} ${(n / games).toFixed(2)}`).join(', '));
}

if (runs('base')) {
// 3) 대장간 장비 시나리오: 병종마다 무기(+부적)를 끼우고 10·20스테이지 승률 비교
console.log('\n## 대장간 장비 시나리오 (소환·유물 + 포탑 집결, 숙련도 0 / 5)');
for (const stageNumber of [10, 20].filter(picked)) {
  for (const [name, equipment] of GEAR) {
    const cells = [0, 5].map((level) => {
      let wins = 0;
      let time = 0;
      for (let seed = 1; seed <= RUNS; seed++) {
        const s = play(stageNumber, seed * 7919 + stageNumber, STRATEGIES.rally, masteryAt(level), equipment);
        if (s.result === 'clear') {
          wins++;
          time += s.elapsedMs;
        }
      }
      return `${pct(wins, RUNS)} (${wins ? sec(time / wins) : '-'})`;
    });
    console.log(`스테이지 ${stageNumber} | ${name} | ${cells.join(' | ')}`);
  }
}

// 4) 합체·특수 능력 통계: 합체 전략에서 판당 합체 횟수와 등급 분포
console.log('\n## 합체 통계 (소환·유물 + 포탑 집결 + 30명부터 일괄 합체, 숙련도 5)');
for (const stageNumber of [1, 5, 10, 20].filter(picked)) {
  let merges = 0;
  let turrets = 0;
  let turretKills = 0;
  const tiers = [0, 0, 0, 0];
  for (let seed = 1; seed <= RUNS; seed++) {
    const state = new GameState({ stageNumber, seed: seed * 7919 + stageNumber, mastery: masteryAt(5) });
    turrets += state.turrets.length;
    const start = state.turrets.length;
    let wait = 0;
    while (!state.isOver && state.elapsedMs < LIMIT_MS) {
      if (state.relicOffer) state.applyCommand(chooseRelic([...state.relicOffer].sort((a, b) => b.star - a.star)[0].id));
      wait -= 50;
      if (wait <= 0) {
        STRATEGIES.merging.act(state);
        wait = STRATEGIES.merging.every;
      }
      state.tick();
      for (const e of state.drainEvents()) if (e.type === 'unitsMerged') merges++;
    }
    turretKills += start - state.turrets.length;
    for (const u of state.units) tiers[u.rarity - 1]++;
  }
  console.log(`스테이지 ${stageNumber} | 판당 합체 ${(merges / RUNS).toFixed(1)}회 | 포탑 ${(turrets / RUNS).toFixed(1)}기 중 파괴 ${(turretKills / RUNS).toFixed(1)} | 끝날 때 등급 분포 ${tiers.join('/')}`);
}

}

/** 6L 방어구 세트까지 갖춘 마지막 단계 (7D) */
const withArmor = (rarity, level) => {
  const ids = Object.keys(MASTERY);
  return buildEquipment(cleanForge({
    items: ids.map((_, i) => ({ id: i + 1, recipe: 'armor_quarry_plate', rarity, level })),
    equipped: Object.fromEntries(ids.map((id, i) => [id, { weapon: null, charm: null, armor: i + 1 }])),
  }));
};

// 7D 인게임 빌드: 한 병종 유물을 우선 고를 때 소환 확률이 얼마나 쏠리고 승률이 어떻게 되는지
if (PART === 'build') {
  console.log('\n## 7D 인게임 빌드 (3합체 + 핑 + 회피)');
  console.log('대상 | 모으는 병종 | 승률 | 평균 클리어 시간 | 끝날 때 그 병종 소환 확률 | 유물 수');
  const CASES = { 5: [5, 0, 'g0', null], 10: [10, 3, 'g5', null], 20: [20, 5, 'g8t1', null], golem: [RAIDS.golem.stage, 3, 'g5', 'golem'] };
  const wanted = (keys) => { const own = ONLY?.filter((x) => keys.includes(x)); return own?.length ? own : keys; };
  for (const key of wanted(Object.keys(CASES))) {
    const [stageNumber, level, gear, raid] = CASES[key];
    for (const id of wanted(['none', ...Object.keys(WEAPONS)])) {
      const wish = id === 'none' ? null : id;
      let wins = 0;
      let time = 0;
      let share = 0;
      let relics = 0;
      for (let seed = 1; seed <= RUNS; seed++) {
        const s = play(stageNumber, seed * 7919 + stageNumber, SKILLED, masteryAt(level), DROP_GEAR[gear][1], raid, null, { wish });
        if (s.result === 'clear') {
          wins++;
          time += s.elapsedMs;
        }
        const shares = summonShares(s.relics);
        share += wish ? shares[wish] : Math.max(...Object.values(shares));
        relics += s.relics.length;
      }
      console.log(`${key} | ${wish ? WEAPONS[wish].name : '등급만 봄'} | ${pct(wins, RUNS)} | ${wins ? sec(time / wins) : '-'} | ${Math.round((share / RUNS) * 100)}% | ${(relics / RUNS).toFixed(1)}`);
    }
  }
}

// 7D 목표 표
if (PART === 'd7') {
  const allPets = artifactBonus(Object.fromEntries(PET_IDS.map((id) => [id, { count: 1 }])));
  const STEPS = {
    none: ['장비 없음', undefined, {}],
    g5: ['+5 고급', DROP_GEAR.g5[1], {}],
    g8: ['+8 에픽', DROP_GEAR.g8t1[1], {}],
    full: ['+8 + 아티팩트 + 방어구', { ...DROP_GEAR.g8[1], ...withArmor(3, 8) }, { artifacts: allPets }],
  };
  const LEVEL = { 1: 0, 5: 0, 10: 3, 12: 4, 14: 4, 15: 4, 17: 5, 18: 5, 20: 5, 25: 7, 30: 8, golem: 3, guardian: 4 }; // 그 스테이지에 처음 닿을 때쯤의 숙련도
  const wanted = (keys) => { const own = ONLY?.filter((x) => keys.includes(x)); return own?.length ? own : keys; };
  const style = process.env.STYLE === 'spam' ? SPAM : SKILLED;
  console.log('대상 | 숙련도 | 장비 | 승률 | 시간 | 최대 인원(중앙값) | 끝날 때 유물 | 일반 몬스터 생존 | 정예 생존 | 판당 잃은 소인 | 판당 소환 | 끝날 때 에픽+ | 진 까닭');
  for (const key of ONLY?.some((x) => x in LEVEL) ? ONLY.filter((x) => x in LEVEL) : ['1', '5', '10', '14', '15', '20', '25', '30', 'golem', 'guardian']) {
    const raid = RAIDS[key]?.id ?? null;
    const stage = raid ? RAIDS[raid].stage : Number(key);
    for (const g of wanted(Object.keys(STEPS))) {
      const [name, equipment, extra] = STEPS[g];
      let wins = 0;
      let time = 0;
      let lost = 0;
      let relics = 0;
      let timeout = 0;
      let drawn = 0;
      let high = 0;
      const peaks = [];
      const lives = { normal: [], elite: [] };
      for (let seed = 1; seed <= RUNS; seed++) {
        const born = new Map();
        let peak = 0;
        const act = (st) => {
          peak = Math.max(peak, st.units.length);
          style.act(st);
        };
        const watch = (e) => {
          if (e.type === 'monsterSpawned') born.set(e.monster.id, NOW.ms);
          else if (e.type === 'monsterDied' && !e.monster.isBoss) lives[e.monster.elite ? 'elite' : 'normal'].push(NOW.ms - born.get(e.monster.id));
          else if (e.type === 'unitDied') lost++;
          else if (e.type === 'unitSpawned') drawn++;
          else if (e.type === 'unitsMerged') drawn--;
        };
        const s = play(stage, seed * 7919 + stage, { ...style, act }, masteryAt(LEVEL[key]), equipment, raid, watch, { ...extra, raids: stage >= 6 ? { cleared: { golem: 1, guardian: 1 } } : null });
        peaks.push(peak);
        high += s.units.filter((u) => u.rarity >= 3).length;
        relics += s.relics.length;
        if (s.result === 'clear') {
          wins++;
          time += s.elapsedMs;
        } else if (s.result === null) timeout++;
      }
      const mean = (l) => (l.length ? `${(l.reduce((a, b) => a + b, 0) / l.length / 1000).toFixed(1)}초` : '-');
      console.log(`${RAIDS[key]?.name ?? key} | ${LEVEL[key]} | ${name} | ${Math.round((wins / RUNS) * 100)}% | ${wins ? sec(time / wins) : '-'} | ${peaks.sort((a, b) => a - b)[Math.floor(RUNS / 2)]} | ${(relics / RUNS).toFixed(1)} | ${mean(lives.normal)} | ${mean(lives.elite)} | ${(lost / RUNS).toFixed(0)} | ${(drawn / RUNS).toFixed(0)} | ${(high / RUNS).toFixed(1)} | ${timeout ? `시간 초과 ${timeout}` : wins < RUNS ? '전멸' : '-'}`);
    }
  }
}

// 5) 보스 토벌전 승률
if (runs('raid')) {
console.log('\n## 보스 토벌전 (숙련도 0 / 5 / 10)');
for (const raid of Object.values(RAIDS).filter((x) => picked(x.id))) {
  for (const strategy of [AB.noMerge, AB.eagerMerge, RALLY_BOSS]) {
    for (const [name, equipment] of [GEAR[0], GEAR[1]]) {
      const cells = [0, 5, 10].map((level) => {
        let wins = 0;
        let time = 0;
        const left = []; // 진 판에 남은 보스 체력 %
        for (let seed = 1; seed <= RUNS; seed++) {
          const s = play(raid.stage, seed * 31 + raid.stage, strategy, masteryAt(level), equipment, raid.id);
          if (s.result === 'clear') {
            wins++;
            time += s.elapsedMs;
          } else if (s.bosses[0]) left.push((s.bosses[0].hp / s.bosses[0].maxHp) * 100);
        }
        return `${pct(wins, RUNS)} (${wins ? sec(time / wins) : '-'}, 진 판 보스 ${left.length ? Math.round(left.sort((a, b) => a - b)[left.length >> 1]) : '-'}%)`;
      });
      console.log(`${raid.name} | ${strategy.name} | ${name} | ${cells.join(' | ')}`);
    }
  }
}
}

// 6) MVP 5C 고난도 (21스테이지+ 배율): 무장비 / 보스+8 / 보스+8 + 아티팩트 8종 + 심연 영웅 1회 소환
if (runs('c5')) {
  // 심연을 꾸준히 한 중반 영웅: Lv.40 기사(6H 회차 특성 3개), 윤회 트리 힘·육신 5단계, 에픽 장비 3칸, 액티브 젬 2개 (영웅 전투력 약 4)
  const heroProfile = (() => {
    const p = defaultAbyss();
    Object.assign(p, { level: 40, currentClass: 'knight', unlockedClasses: ['novice', 'knight'] });
    p.perks = { 20: 'keenEye', 30: 'battleRage', 40: 'giantBane' };
    Object.assign(p.upgrades, { mightLevel: 5, vitalityLevel: 5 });
    const rng = createRng(5);
    p.equipment.inventory = ['weapon', 'charm', 'enchant'].map((slot, i) => ({ ...rollAbyssEquipment(rng, { depth: 100, tier: 3, slot }), uid: i + 1 }));
    p.equipment.weapon = 1;
    p.equipment.charm = 2;
    p.equipment.enchant = 3;
    p.gems.push({ uid: 9, id: 'spinSlash', tier: 2, level: 5 });
    p.skillBoard.sockets = [p.gems[0].uid, null, null, 9, null, null];
    return cleanAbyss(p);
  })();
  const hero = buildAbyssHero(heroProfile);
  const allPets = (count) => artifactBonus(Object.fromEntries(PET_IDS.map((id) => [id, { count }])));
  const boss8 = GEAR[3][1];
  // 영웅은 시작 10초 뒤 한 번 부른다 (그 뒤는 소환·유물 + 포탑 집결과 같다)
  const withHero = {
    name: '소환·유물 + 포탑 집결 + 10초에 심연 영웅', every: 1500,
    act: (s) => {
      if (s.elapsedMs >= 10000 && s.canSummonAbyssHero()) s.applyCommand(summonAbyssHero());
      STRATEGIES.rally.act(s);
    },
  };
  const C5 = [
    ['무장비', undefined, {}, STRATEGIES.rally],
    ['보스 +8 풀세트', boss8, {}, STRATEGIES.rally],
    ['보스 +8 + 아티팩트 8종 Lv.1', boss8, { artifacts: allPets(1) }, STRATEGIES.rally],
    ['보스 +8 + 아티팩트 8종 Lv.1 + 심연 영웅', boss8, { artifacts: allPets(1), abyssHero: hero, summonCharges: 1 }, withHero],
    ['보스 +8 + 아티팩트 8종 Lv.5 + 심연 영웅', boss8, { artifacts: allPets(15), abyssHero: hero, summonCharges: 1 }, withHero],
  ];
  console.log(`\n## 5C 고난도 (숙련도 10, 소환·유물 + 포탑 집결) · 심연 영웅 체급 ×${hero.power} (전투력 ${hero.heroPower})`);
  console.log('스테이지 | 조건 | 승률 | 평균 클리어 시간');
  for (const stageNumber of [20, 25, 30].filter(picked)) {
    for (const [name, equipment, extra, strategy] of C5) {
      let wins = 0;
      let time = 0;
      for (let seed = 1; seed <= RUNS; seed++) {
        const s = play(stageNumber, seed * 7919 + stageNumber, strategy, masteryAt(10), equipment, null, null, extra);
        if (s.result === 'clear') {
          wins++;
          time += s.elapsedMs;
        }
      }
      console.log(`${stageNumber} | ${name} | ${pct(wins, RUNS)} | ${wins ? sec(time / wins) : '-'}`);
    }
  }
}

// 7) MVP 6B 5속성: 4병종이 모두 같은 속성의 +5 무기를 낄 때 (주재료가 속성을 정한다, 심연은 보스 부산물)
//    주재료·부산물마다 기본 스탯도 조금 달라서 순수한 속성 차이만은 아니다
if (runs('el')) {
  const SETS = [
    ['장비 없음 (물리)', undefined],
    ...[['physical', 'rockShard', 'miteJaw'], ['fire', 'obsidian', 'miteJaw'], ['ice', 'iceCrystal', 'miteJaw'], ['lightning', 'ancientGear', 'miteJaw'], ['abyss', 'rockShard', 'golemCore']]
      .map(([el, region, byproduct]) => {
        const items = [];
        const equipped = {};
        for (const [i, id] of Object.keys(MASTERY).entries()) {
          items.push({ id: i + 1, recipe: weaponRecipeId(id, region, byproduct), level: 5, sockets: [null] });
          equipped[id] = { weapon: i + 1, charm: null };
        }
        return [`${ELEMENTS[el].name} +5 (${region}·${byproduct})`, buildEquipment(cleanForge({ items, equipped }))];
      }),
  ];
  console.log('\n## 6B 5속성 무기 세트 (숙련도 5, 3합체 적극 + 집결)');
  console.log('세트 | 스테이지 20 | 스테이지 25 | 스테이지 30 | 골렘 토벌전 | 수호자 토벌전');
  for (const [name, equipment] of SETS) {
    const cells = [20, 25, 30, ...Object.values(RAIDS).map((r) => r.id)].map((target) => {
      const raid = typeof target === 'string' ? RAIDS[target] : null;
      let wins = 0;
      let time = 0;
      for (let seed = 1; seed <= RUNS; seed++) {
        const stage = raid ? raid.stage : target;
        const s = play(stage, seed * 131 + stage, AB.eagerMerge, masteryAt(5), equipment, raid?.id ?? null);
        if (s.result === 'clear') {
          wins++;
          time += s.elapsedMs;
        }
      }
      return `${pct(wins, RUNS)} (${wins ? sec(time / wins) : '-'})`;
    });
    console.log(`${name} | ${cells.join(' | ')}`);
  }
}

// 8) MVP 6J 권장 목표. 숙련도는 그 스테이지에 처음 닿을 때쯤 값, 6스테이지부터는 토벌전을 깬 것으로 보고 준보스 포함
if (runs('target')) {
  const allPets = artifactBonus(Object.fromEntries(PET_IDS.map((id) => [id, { count: 1 }])));
  const ALL = ['none', 'g0', 'g5', 'g5t3', 'g8t1', 'g8'];
  // [대상, 숙련도, 볼 장비들, { 장비: 목표 승률 }, 아티팩트]
  const TARGETS = [
    [1, 0, ['none', 'g0'], { none: '75~90' }], [2, 0, ['none', 'g0'], { none: '75~90' }], [3, 0, ['none', 'g0'], { none: '75~90' }],
    [4, 0, ['none', 'g0'], { none: '75~90' }], [5, 0, ['none', 'g0'], { none: '75~90' }],
    [10, 3, ['none', 'g0', 'g5'], { none: '35~55', g5: '75~85' }],
    [15, 4, ['none', 'g0', 'g5'], {}],
    [20, 5, ALL, { g5: '50~70' }],
    [25, 7, ['g5', 'g8t1', 'g8'], { g8: '60~80' }, true],
    [30, 8, ['g5', 'g8t1', 'g8'], { g8: '60~80' }, true],
    [35, 9, ['g8', 'g10', 'g10m'], {}, true], [40, 10, ['g8', 'g10', 'g10m'], {}, true], [45, 10, ['g8', 'g10', 'g10m'], {}, true],
    ['golem', 3, ['none', 'g5'], { g5: '50~75' }], ['guardian', 4, ['none', 'g5'], { g5: '50~75' }],
  ];
  console.log('\n## 6J 권장 목표 (3합체 적극 + 집결 + 유물)');
  console.log('대상 | 숙련도 | 장비 | 목표 | 회피 승률 (시간) | 회피 안 함 (시간) | 패턴/판 | 패턴 맞은 횟수 회피:안함 | 보스 피해 중 패턴 비중 회피:안함');
  for (const [target, level, gears, goals, artifacts] of TARGETS.filter(([t]) => picked(t))) {
    const raid = RAIDS[target] ?? null;
    const stage = raid ? raid.stage : target;
    for (const g of gears.filter((x) => !GEAR_ONLY || GEAR_ONLY.includes(x))) {
      const [name, equipment] = DROP_GEAR[g];
      const cells = [SKILLED, CARELESS].map((strategy) => {
        const stats = { casts: 0, patternHits: 0, patternDamage: 0, normalDamage: 0, otherDamage: 0 };
        const extra = { stats, raids: stage >= 6 ? { cleared: { golem: 1, guardian: 1 } } : null };
        if (artifacts) extra.artifacts = allPets;
        let wins = 0;
        let time = 0;
        for (let seed = SEED0 + 1; seed <= SEED0 + RUNS; seed++) {
          const s = play(stage, seed * 7919 + stage, strategy, masteryAt(level), equipment, raid?.id ?? null, null, extra);
          if (s.result === 'clear') {
            wins++;
            time += s.elapsedMs;
          }
        }
        return { text: `${Math.round((wins / RUNS) * 100)}% (${wins ? sec(time / wins) : '-'})`, stats };
      });
      const [a, b] = cells.map((c) => c.stats);
      const share = (x) => `${Math.round((x.patternDamage / Math.max(1, x.patternDamage + x.normalDamage)) * 100)}%`;
      console.log(`${raid?.name ?? target} | ${level} | ${name}${artifacts ? ' · 아티팩트 8종' : ''} | ${goals[g] ?? '-'} | ${cells[0].text} | ${cells[1].text} | `
        + `${(a.casts / RUNS).toFixed(1)} | ${(a.patternHits / RUNS).toFixed(1)}:${(b.patternHits / RUNS).toFixed(1)} | ${share(a)}:${share(b)}`);
    }
  }
}

// 9) MVP 6J 심연 보스 벤치마크
if (runs('abyss')) benchAbyss(RUNS, picked);

// 10) 심연 첫 보스 전까지의 성장 속도
if (PART === 'grow') benchGrowth(RUNS);
