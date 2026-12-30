// 6Z 딜 측정 시뮬레이션: 스펙별 30초 누적 피해. node scripts/simulateDps.mjs [판 수=6] [expedition|abyss]
// 등급 기준(data/dpsChallenge.js DPS_GRADES)을 정할 때 쓴다. 원정은 소환·유물·합체를 쉬지 않고, 심연은 평타와 Q·E를 쉬지 않는다
import { GameState } from '../src/core/GameState.js';
import { AbyssState } from '../src/core/abyss/AbyssState.js';
import { DpsMeter, expeditionSetup, gradeOf } from '../src/core/dpsChallenge.js';
import { summon, buyRelic, chooseRelic, mergeUnits } from '../src/core/commands.js';
import { castSkill, holdAttack } from '../src/core/abyss/abyssCommands.js';
import { cleanForge, buildEquipment } from '../src/core/forgeLogic.js';
import { weaponRecipeId } from '../src/data/forge.js';
import { MASTERY } from '../src/data/mastery.js';
import { RELICS } from '../src/data/relics.js';
import { BOARDS, SPECS, buildProfile, reborn } from './simulateAbyss.mjs';

const RUNS = Number(process.argv[2]) || 6;
const PART = process.argv[3] ?? 'all'; // expedition | abyss: 나눠서 동시에 돌릴 때
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const show = (mode, name, results) => {
  const total = median(results.map((r) => r.totalDamage));
  console.log(`${mode.padEnd(10)} ${name.padEnd(26)} 누적 ${total.toLocaleString().padStart(12)}  최고 한 방 ${median(results.map((r) => r.maxHit)).toLocaleString().padStart(9)}  등급 ${gradeOf(mode, total).id}  (${Math.min(...results.map((r) => r.totalDamage)).toLocaleString()} ~ ${Math.max(...results.map((r) => r.totalDamage)).toLocaleString()})`);
};
const seeds = Array.from({ length: RUNS }, (_, i) => 101 + i * 7919);

const REGION_OF = { pickaxe: 'rockShard', sword: 'ancientGear', mage: 'obsidian', hammer: 'obsidian' };
const CHARM_OF = { pickaxe: 'charmQuarry', sword: 'charmBulwark', mage: 'charmEmber', hammer: 'charmShatter' };
function gear({ byproduct, level, rarity, runeTier, runeLevel }) {
  const items = [];
  const equipped = {};
  for (const id of Object.keys(MASTERY)) {
    const socket = (rune, i) => ({ uid: items.length * 10 + i + 1, id: rune, tier: runeTier, level: runeLevel, exp: 0 });
    items.push({ id: items.length + 1, recipe: weaponRecipeId(id, REGION_OF[id], byproduct), level, rarity, sockets: ['runeAbyss', 'runeFlame', 'runeStone'].map(socket) });
    items.push({ id: items.length + 1, recipe: CHARM_OF[id], rarity, level });
    equipped[id] = { weapon: items.length - 1, charm: items.length };
  }
  return buildEquipment(cleanForge({ items, equipped }));
}
const masteryAt = (level) => Object.fromEntries(Object.entries(MASTERY).map(([id, m]) => [id, m.needs[level - 1]]));

const EXPEDITION = [
  ['맨손', {}],
  ['+3 일반 장비', { mastery: masteryAt(2), equipment: gear({ byproduct: 'miteJaw', level: 3, rarity: 1, runeTier: 1, runeLevel: 1 }) }],
  ['+5 고급 장비 T2', { mastery: masteryAt(5), equipment: gear({ byproduct: 'miteJaw', level: 5, rarity: 2, runeTier: 2, runeLevel: 4 }) }],
  ['+8 에픽 T3', { mastery: masteryAt(8), equipment: gear({ byproduct: 'guardianHeart', level: 8, rarity: 3, runeTier: 3, runeLevel: 6 }) }],
  ['+10 전설 T5', { mastery: masteryAt(10), equipment: gear({ byproduct: 'guardianHeart', level: 10, rarity: 4, runeTier: 5, runeLevel: 10 }) }],
];
for (const [name, extra] of PART === 'abyss' ? [] : EXPEDITION) {
  // 7D 빌드: 등급만 보고 고를 때와 한 병종 유물을 먼저 고를 때
  for (const wish of name.startsWith('+8') ? ['', 'pickaxe', 'sword', 'mage', 'hammer'] : ['']) {
    show('expedition', `${name} ${wish}`, seeds.map((seed) => {
      const s = new GameState({ seed, ...extra, ...expeditionSetup() });
      let mergeAt = 0;
      while (!s.isOver) {
        if (s.isPaused) {
          const mine = (r) => (wish && RELICS[r.id].weapon === wish ? 10 : 0);
          s.applyCommand(chooseRelic([...s.relicOffer].sort((a, b) => mine(b) + b.star - mine(a) - a.star)[0].id));
        }
        else {
          if (s.units.length >= 30 && s.canBuyRelic()) s.applyCommand(buyRelic());
          else if (s.canSummon()) s.applyCommand(summon());
          if (s.elapsedMs >= mergeAt) { // 유물을 고르는 틱과 겹쳐도 합체를 거르지 않는다
            s.applyCommand(mergeUnits(null));
            mergeAt = s.elapsedMs + 1000;
          }
        }
        s.tick();
        s.drainEvents();
      }
      return s.challenge.result();
    }));
  }
}

const max = { level: 50, gear: 4, gearDepth: 250, gemTier: 5, gemLevel: 10, tree: 10, rebirths: 10, cls: 'voidbreaker' };
const ABYSS = [
  ['초보 Lv5', { ...SPECS.act1, level: 5, gear: 1, gearDepth: 10, gemLevel: 1, cls: 'novice' }, 'plain'],
  ['Act1', SPECS.act1, 'plain'], ['Act2', SPECS.act2, 'plain'], ['Act3', SPECS.act3, 'plain'], ['Act3 룬워드', SPECS.act3, 'runeword'],
  ['Act3 대마법사', { ...SPECS.act3, cls: 'archmage' }, 'runeword'], ['환생 룬워드', reborn(SPECS.act3), 'runeword'], ['끝까지 키움', max, 'runeword'],
];
for (const [name, spec, board] of PART === 'expedition' ? [] : ABYSS) {
  show('abyss', name, seeds.map((seed) => {
    const s = new AbyssState({ profile: buildProfile(spec, BOARDS[board], seed), seed, challenge: new DpsMeter('abyss') });
    s.applyCommand(holdAttack(true));
    while (!s.outcome) {
      s.applyCommand(castSkill('q'));
      s.applyCommand(castSkill('e'));
      s.tick();
      s.drainEvents();
    }
    return s.challenge.result();
  }));
}
