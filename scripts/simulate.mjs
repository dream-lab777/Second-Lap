// 난이도·숙련도 시뮬레이션. 화면 없이 core만 돌린다.
// 사용법: node scripts/simulate.mjs [판 수=20]
// 결과는 PROJECT_CONTEXT.md의 "난이도 시뮬레이션"에 옮겨 적는다
import { GameState } from '../src/core/GameState.js';
import { MasteryTracker } from '../src/core/MasteryTracker.js';
import { summon, buyRelic, chooseRelic, mergeUnits, rallyAt, clearRally } from '../src/core/commands.js';
import { RAIDS } from '../src/data/stages.js';
import { MASTERY } from '../src/data/mastery.js';
import { cleanForge, buildEquipment } from '../src/core/forgeLogic.js';
import { weaponRecipeId } from '../src/data/forge.js';

const RUNS = Number(process.argv[2]) || 20;
const LIMIT_MS = 15 * 60 * 1000; // 15분 안에 못 끝내면 패배로 센다

/** 깨어난 레이저 포탑이 있으면 그쪽으로 집결, 다 부수면 해제 (MVP 4.5A) */
function rallyOnTurret(s) {
  const t = s.turrets.find((x) => x.active && x.alive);
  if (t && (s.rally?.x !== t.x || s.rally?.y !== t.y)) s.applyCommand(rallyAt(t.x, t.y));
  else if (!t && s.rally) s.applyCommand(clearRally());
}
const buyOrSummon = (s) => (s.units.length >= 20 && s.canBuyRelic() ? s.applyCommand(buyRelic()) : s.applyCommand(summon()));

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

function play(stageNumber, seed, strategy, mastery = {}, equipment = undefined, raid = null) {
  const state = new GameState({ stageNumber, seed, mastery, equipment, raid });
  let wait = 0;
  while (!state.isOver && state.elapsedMs < LIMIT_MS) {
    if (state.relicOffer) {
      // 높은 등급을 고른다
      const best = [...state.relicOffer].sort((a, b) => b.star - a.star)[0];
      state.applyCommand(chooseRelic(best.id));
    }
    wait -= 50;
    if (wait <= 0) {
      strategy.act(state);
      wait = strategy.every;
    }
    state.tick();
    state.drainEvents();
  }
  return state;
}

/** 숙련도 레벨 L에 해당하는 누적치 (모든 무기) */
const masteryAt = (level) => Object.fromEntries(Object.entries(MASTERY).map(([id, m]) => [id, level ? m.needs[level - 1] : 0]));

const pct = (n, d) => `${n}/${d}`;
const sec = (ms) => `${Math.round(ms / 1000)}초`;

console.log(`판 수: 조건마다 ${RUNS}판, 제한 ${LIMIT_MS / 60000}분\n`);

// 1) 스테이지 1·5·10·20 승률 (5 = 31×31 대형, 10·20 = 35×35 초대형, 포탑 포함)
console.log('## 스테이지별 승률 (숙련도 0 / 5 / 10)');
for (const stageNumber of [1, 5, 10, 20]) {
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

// 3) 대장간 장비 시나리오: 병종마다 무기(+부적)를 끼우고 10·20스테이지 승률 비교
/** 병종별 무기 주재료. 병종 성격에 맞춘다 */
const REGION_OF = { pickaxe: 'rockShard', sword: 'ancientGear', mage: 'obsidian', hammer: 'obsidian' };
const CHARM_OF = { pickaxe: 'charmQuarry', sword: 'charmBulwark', mage: 'charmEmber', hammer: 'charmShatter' };
function gearSet({ byproduct, level, runes = [], charmLevel = null }) {
  const items = [];
  const equipped = {};
  for (const [i, id] of Object.keys(MASTERY).entries()) {
    const weaponId = i * 2 + 1;
    items.push({ id: weaponId, recipe: weaponRecipeId(id, REGION_OF[id], byproduct), level, sockets: runes.length ? runes : [null] });
    equipped[id] = { weapon: weaponId, charm: null };
    if (charmLevel !== null) {
      items.push({ id: weaponId + 1, recipe: CHARM_OF[id], level: charmLevel });
      equipped[id].charm = weaponId + 1;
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
console.log('\n## 대장간 장비 시나리오 (소환·유물 + 포탑 집결, 숙련도 0 / 5)');
for (const stageNumber of [10, 20]) {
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
for (const stageNumber of [1, 5, 10, 20]) {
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

// 5) 보스 토벌전 승률
console.log('\n## 보스 토벌전 (숙련도 0 / 5 / 10)');
for (const raid of Object.values(RAIDS)) {
  for (const strategy of [STRATEGIES.rally, STRATEGIES.merging]) {
    for (const [name, equipment] of [GEAR[0], GEAR[1]]) {
      const cells = [0, 5, 10].map((level) => {
        let wins = 0;
        let time = 0;
        for (let seed = 1; seed <= RUNS; seed++) {
          const s = play(raid.stage, seed * 31 + raid.stage, strategy, masteryAt(level), equipment, raid.id);
          if (s.result === 'clear') {
            wins++;
            time += s.elapsedMs;
          }
        }
        return `${pct(wins, RUNS)} (${wins ? sec(time / wins) : '-'})`;
      });
      console.log(`${raid.name} | ${strategy.name} | ${name} | ${cells.join(' | ')}`);
    }
  }
}
