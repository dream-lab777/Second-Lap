// 난이도·숙련도 시뮬레이션. 화면 없이 core만 돌린다.
// 사용법: node scripts/simulate.mjs [판 수=20]
// 결과는 PROJECT_CONTEXT.md의 "난이도 시뮬레이션"에 옮겨 적는다
import { GameState } from '../src/core/GameState.js';
import { MasteryTracker } from '../src/core/MasteryTracker.js';
import { summon, buyRelic, chooseRelic } from '../src/core/commands.js';
import { STAGES, DEFAULT_STAGE } from '../src/data/stages.js';
import { MASTERY } from '../src/data/mastery.js';

const RUNS = Number(process.argv[2]) || 20;
const LIMIT_MS = 15 * 60 * 1000; // 15분 안에 못 끝내면 패배로 센다

/** 플레이 방식. 매 틱 불린다 */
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
};

function play(stageNumber, seed, strategy, mastery = {}) {
  const state = new GameState({ stage: STAGES[DEFAULT_STAGE], stageNumber, seed, mastery });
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

// 1) 스테이지 1·5·10 승률
console.log('## 스테이지별 승률 (숙련도 0 / 5 / 10)');
for (const stageNumber of [1, 5, 10]) {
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
      const boss = stageNumber % 5 === 0 ? `, 보스 처치 평균 ${(bosses / RUNS).toFixed(1)}` : '';
      return `${pct(wins, RUNS)} (${wins ? sec(time / wins) : '-'}${boss})`;
    });
    console.log(`스테이지 ${stageNumber} | ${strategy.name} | ${cells.join(' | ')}`);
  }
}

// 2) 숙련도 성장 속도: 1~10스테이지를 고르게 돌며 판당 평균 점수
console.log('\n## 숙련도 성장 속도 (숙련도 0, 소환하면서 유물도 구매, 스테이지 1~10 평균)');
const totals = Object.fromEntries(Object.keys(MASTERY).map((id) => [id, 0]));
let games = 0;
const loot = {};
for (let stageNumber = 1; stageNumber <= 10; stageNumber++) {
  for (let seed = 1; seed <= RUNS; seed++) {
    const s = play(stageNumber, seed * 104729 + stageNumber, STRATEGIES.balanced);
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
