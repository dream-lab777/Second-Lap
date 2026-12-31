// 6J 심연 보스 벤치마크: 봇이 Act 보스 3종과 히든 보스 3종을 스펙별로 잡아 본다 (simulate.mjs abyss가 부른다)
// 봇은 보스 쪽을 조준해 기본 공격과 Q/E를 쉬지 않고 쓰고, 예고가 뜬 뒤 reactMs가 지나면 안전한 쪽으로 비켜선다
import { AbyssState } from '../src/core/abyss/AbyssState.js';
import { castSkill, moveHero, aimHero, holdAttack, dash } from '../src/core/abyss/abyssCommands.js';
import { defaultAbyss, cleanAbyss, heroStats, settleRun } from '../src/core/abyss/abyssProfile.js';
import { rollAbyssEquipment } from '../src/core/abyss/abyssEquipment.js';
import { createRng } from '../src/core/rng.js';
import { ABYSS_BOSSES, ABYSS_HIDDEN_BOSSES } from '../src/data/abyssMonsters.js';
import { ABYSS_MAP } from '../src/data/abyssBalance.js';

const LIMIT_MS = 180000;
const RAD = Math.PI / 180;

/** Q 칼날 폭풍 + E 유성 폭격이 완성되는 보드와, 보조 룬 하나씩을 흔한 것으로 바꿔 룬워드가 꺼진 보드 */
export const BOARDS = {
  plain: ['spinSlash', 'heavyPower', 'quickCast', 'fireball', 'widerArea', 'heavyPower'],
  runeword: ['spinSlash', 'echo', 'quickCast', 'fireball', 'multiProjectile', 'blastWave'],
};
const PERKS = { 10: 'swiftStep', 20: 'keenEye', 30: 'battleRage', 40: 'giantBane' };

/** 그 깊이에 처음 도전할 때의 적정 스펙. weak은 준비가 모자란 스펙, strong은 환생을 거듭한 스펙 */
export const SPECS = {
  act1: { level: 14, gear: 2, gearDepth: 30, gemTier: 1, gemLevel: 3, tree: 0, rebirths: 0, cls: 'knight' },
  act2: { level: 26, gear: 3, gearDepth: 75, gemTier: 2, gemLevel: 5, tree: 0, rebirths: 0, cls: 'knight' },
  act3: { level: 38, gear: 3, gearDepth: 125, gemTier: 2, gemLevel: 7, tree: 3, rebirths: 1, cls: 'knight' },
  hidden: { level: 30, gear: 3, gearDepth: 75, gemTier: 2, gemLevel: 5, tree: 2, rebirths: 1, cls: 'knight' },
};
const weaker = (s) => ({ ...s, level: Math.round(s.level * 0.65), gear: s.gear - 1, gemTier: 1, gemLevel: Math.max(1, s.gemLevel - 2), tree: 0 });
export const reborn = (s) => ({ ...s, level: Math.min(50, s.level + 8), gear: 4, gemTier: 3, gemLevel: 9, tree: 7, rebirths: s.rebirths + 3 });

export function buildProfile(spec, board, seed) {
  const p = defaultAbyss();
  Object.assign(p, {
    level: spec.level, bestLevel: 50, currentClass: spec.cls, unlockedClasses: ['novice', spec.cls], rebirthCount: spec.rebirths, checkpointAct: 3,
  });
  p.perks = Object.fromEntries(Object.entries(PERKS).filter(([lv]) => spec.level >= Number(lv)));
  if (spec.tree) Object.assign(p.upgrades, { mightLevel: spec.tree, vitalityLevel: spec.tree });
  const rng = createRng(seed);
  p.equipment.inventory = [['weapon', 'boneBlade'], ['charm', 'stoneHeart'], ['enchant', null]]
    .map(([slot, base], i) => ({ ...rollAbyssEquipment(rng, { depth: spec.gearDepth, tier: spec.gear, slot, base }), uid: i + 1 }));
  Object.assign(p.equipment, { weapon: 1, charm: 2, enchant: 3 });
  p.gems = board.map((id, i) => ({ uid: i + 1, id, tier: spec.gemTier, level: spec.gemLevel, exp: 0 }));
  p.skillBoard.sockets = p.gems.map((g) => g.uid);
  return cleanAbyss(p);
}

const segDist = (x, y, l) => {
  const dx = l.tx - l.x;
  const dy = l.ty - l.y;
  const t = Math.max(0, Math.min(1, ((x - l.x) * dx + (y - l.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - l.x - dx * t, y - l.y - dy * t);
};

/** 예고 이벤트 → 위험 판정 함수 */
function dangerOf(e, s) {
  const R = 0.35;
  if (e.type === 'bossTelegraph') return (x, y) => Math.hypot(x - e.x, y - e.y) <= e.radius + R;
  if (e.type === 'chargeTelegraph') return (x, y) => segDist(x, y, e) <= e.width / 2 + R;
  if (e.type === 'lavaTelegraph') return (x, y) => Math.abs(x - e.x) <= e.size / 2 + R && Math.abs(y - e.y) <= e.size / 2 + R;
  if (e.type !== 'bossWarn') return null;
  if (e.shape === 'lines') return (x, y) => e.lines.some((l) => segDist(x, y, l) <= e.width / 2 + R);
  if (e.shape === 'ring') return (x, y) => { const d = Math.hypot(x - e.x, y - e.y); return d >= e.inner - R && d <= e.outer + R; };
  if (e.shape === 'cone') {
    return (x, y) => {
      const a = Math.atan2(y - s.boss.y, x - s.boss.x) - e.angle;
      return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) <= (e.spreadDeg * RAD) / 2 + 0.1;
    };
  }
  return null;
}

/** 장판(용암·불길·연결 빔)과 날아오는 탄 */
function zoneDanger(s, x, y) {
  for (const z of s.hazards) {
    if (z.kind === 'lava' && Math.abs(x - z.x) <= z.size / 2 + 0.2 && Math.abs(y - z.y) <= z.size / 2 + 0.2) return 3;
    if ((z.kind === 'trail' || z.kind === 'beam') && segDist(x, y, z) <= z.width / 2 + 0.3) return 3;
  }
  for (const p of s.projectiles) {
    if (p.owner !== 'monster') continue;
    const line = { x: p.x, y: p.y, tx: p.x + p.vx * 0.45, ty: p.y + p.vy * 0.45 };
    if (segDist(x, y, line) <= p.radius + 0.4) return 1;
  }
  return 0;
}

function fight(where, id, profile, seed, bot) {
  const act = where === 'hidden' ? 2 : ABYSS_BOSSES[id].act;
  const s = new AbyssState({ profile, seed, aimMode: 'mouse' });
  if (where === 'hidden') {
    s._hiddenBossId = () => id;
    s._enterDimension({ id: 'bench', x: s.hero.x, y: s.hero.y, depth: 75 });
  } else {
    const gate = act * ABYSS_MAP.bossEvery;
    Object.assign(s.hero, { x: ABYSS_MAP.startX, prevX: ABYSS_MAP.startX, y: gate - ABYSS_MAP.arenaRows + 2, prevY: gate - ABYSS_MAP.arenaRows + 2 });
    s.monsters = [];
    s._checkArena();
  }
  if (process.env.BLESS) { // 비밀 마을의 샘 축복을 받고 온 것으로 본다 (SPRING_BLESSINGS의 id)
    s.blessing = process.env.BLESS;
    s._refreshStats();
  }
  const { boss } = s;
  const warns = [];
  let patterns = 0;
  let hits = 0;
  let taken = 0;
  const start = s.timeMs;
  s.drainEvents();
  while (!boss.dead && !s.outcome && s.timeMs - start < LIMIT_MS) {
    const h = s.hero;
    const now = s.timeMs;
    for (let i = warns.length - 1; i >= 0; i--) if (warns[i].until < now) warns.splice(i, 1);
    const seen = bot.dodge ? warns.filter((w) => w.from <= now) : [];
    const cost = (x, y) => {
      if (s._hitsSolid(x, y, h.radius)) return 1e6;
      const d = Math.hypot(x - boss.x, y - boss.y);
      let c = Math.abs(d - bot.keep) * 0.6; // 싸우기 좋은 거리
      for (const w of seen) if (w.test(x, y)) c += 10;
      return bot.dodge ? c + zoneDanger(s, x, y) * 2 : c;
    };
    let best = [0, 0];
    let bestC = cost(h.x, h.y) - 0.15;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      for (const step of [0.8, 1.8, 2.8]) {
        if (s._hitsSolid(h.x + Math.cos(a) * 0.5, h.y + Math.sin(a) * 0.5, h.radius)) break;
        const c = cost(h.x + Math.cos(a) * step, h.y + Math.sin(a) * step) + step * 0.25;
        if (c < bestC) {
          bestC = c;
          best = [Math.cos(a), Math.sin(a)];
        }
      }
    }
    s.applyCommand(moveHero(best[0], best[1]));
    // 곧 터질 예고 안에 있으면 대시로 빠져나간다
    const urgent = seen.some((w) => w.until - now < 350 && w.test(h.x, h.y));
    if (urgent && (best[0] || best[1]) && h.dashCdMs <= 0) {
      s.applyCommand(aimHero(best[0], best[1]));
      s.applyCommand(dash());
    }
    s.applyCommand(aimHero(boss.x - h.x, boss.y - h.y));
    s.applyCommand(holdAttack(true));
    if (h.skillCd.q <= 0) s.applyCommand(castSkill('q'));
    if (h.skillCd.e <= 0) s.applyCommand(castSkill('e'));
    s.tick();
    for (const e of s.drainEvents()) {
      if (e.type === 'bossPattern') patterns++;
      if (e.type === 'heroHit') {
        hits++;
        taken += e.amount + e.absorbed;
      }
      const test = dangerOf(e, s);
      if (test) warns.push({ from: s.timeMs + bot.reactMs, until: s.timeMs + e.ms, test });
    }
  }
  return { won: !!boss.dead, dead: s.outcome === 'dead', ms: s.timeMs - start, patterns, hits, taken, hpLeft: Math.max(0, s.hero.hp) / s.hero.maxHp, bossLeft: Math.max(0, boss.hp) / boss.maxHp };
}

export function benchAbyss(runs, picked = () => true) {
  console.log('\n## 6J 심연 보스 벤치마크 (봇: 기본 공격 + Q 회전 베기·E 화염구, 회피는 0.25초 반응)');
  console.log('보스 | 스펙 | 룬워드 | 회피 승률 | 처치 시간 | 패턴 노출 | 맞은 횟수 | 남은 체력 | 회피 안 함 승률 (처치 시간)');
  const targets = [
    ...Object.entries(ABYSS_BOSSES).map(([id, d]) => [id, d.name, `act${d.act}`]),
    ...Object.entries(ABYSS_HIDDEN_BOSSES).map(([id, d]) => [id, d.name, 'hidden']),
  ].filter(([id]) => picked(id));
  for (const [id, name, where] of targets) {
    // GIFT=1: 비밀 마을에서 받은 장비 한 등급, 젬 한 등급, 학자의 가르침까지 얹는다
    const plainSpec = SPECS[where];
    const base = process.env.GIFT ? { ...plainSpec, gear: Math.min(4, plainSpec.gear + 1), gemTier: plainSpec.gemTier + 1, gemLevel: plainSpec.gemLevel + 2 } : plainSpec;
    const rows = [
      ['부족', weaker(base), 'plain', '없음'],
      ['적정', base, 'plain', '없음'],
      ['적정', { ...base, gemTier: 1 }, 'runeword', 'T1 2개'],
      ['적정', { ...base, gemTier: 3 }, 'runeword', 'T3 2개'],
      [`환생 ${base.rebirths + 3}회`, reborn(base), 'runeword', 'T3 2개'],
    ];
    for (const [label, spec, board, rw] of rows) {
      const cells = [{ dodge: true, reactMs: 250, keep: 1.7 }, { dodge: false, reactMs: 0, keep: 1.7 }].map((bot) => {
        const out = [];
        for (let seed = 1; seed <= runs; seed++) out.push(fight(where, id, buildProfile(spec, BOARDS[board], seed * 97 + 5), seed * 7919 + 3, bot));
        return out;
      });
      const avg = (list, f) => (list.length ? list.reduce((n, r) => n + f(r), 0) / list.length : 0);
      const [a, b] = cells;
      const won = (list) => list.filter((r) => r.won);
      const time = (list) => (won(list).length ? `${avg(won(list), (r) => r.ms / 1000).toFixed(0)}초` : `실패, 보스 체력 ${Math.round(avg(list, (r) => r.bossLeft) * 100)}% 남음`);
      const p = buildProfile(spec, BOARDS[board], 102);
      const st = heroStats(p);
      console.log(`${name} | ${label} (Lv.${spec.level}, 공격 ${Math.round(st.atk)}, 체력 ${st.maxHp}) | ${rw} | ${Math.round((won(a).length / runs) * 100)}% | ${time(a)} | `
        + `${avg(a, (r) => r.patterns).toFixed(1)} | ${avg(a, (r) => r.hits).toFixed(1)} | ${Math.round(avg(a, (r) => r.hpLeft) * 100)}% | ${Math.round((won(b).length / runs) * 100)}% (${time(b)})`);
    }
  }
}

/**
 * 첫 보스 전까지의 성장 속도: 새 프로필로 보스방 위(8~38m)를 좌우로 훑으며 캐고 싸운다. 체력이 30% 아래면 귀환해 다시 들어간다
 * (simulate.mjs grow가 부른다). 귀환·재출격에 드는 시간은 판마다 20초로 친다
 */
export function benchGrowth(runs, maxMin = 25) {
  console.log('\n## 심연 레벨 성장 속도 (새 프로필, 보스방 위만 도는 자동 플레이)');
  const marks = [3, 5, 8, 10, 12, 14, 16];
  const all = [];
  for (let seed = 1; seed <= runs; seed++) {
    let profile = defaultAbyss();
    let total = 0;
    let trips = 0;
    let deaths = 0;
    const at = {};
    while (total < maxMin * 60000 && !at[marks.at(-1)]) {
      const s = new AbyssState({ profile, seed: seed * 1000 + trips, aimMode: 'mouse' });
      trips++;
      const b = { dir: seed % 2 ? 1 : -1, row: 8, stuck: 0, x: 0, y: 0 };
      while (!s.outcome) {
        const h = s.hero;
        const foe = s.monsters.filter((m) => !m.dead && Math.hypot(m.x - h.x, m.y - h.y) < 4.5).sort((p, q) => Math.hypot(p.x - h.x, p.y - h.y) - Math.hypot(q.x - h.x, q.y - h.y))[0];
        let [dx, dy] = [0, 0];
        if (foe) {
          [dx, dy] = [foe.x - h.x, foe.y - h.y];
          if (Math.hypot(dx, dy) < 1.2) s.applyCommand(moveHero(0, 0));
          else s.applyCommand(moveHero(Math.sign(Math.round(dx)), Math.sign(Math.round(dy))));
        } else {
          if (h.y < b.row - 0.1) [dx, dy] = [0, 1];
          else [dx, dy] = [b.dir, 0];
          if (Math.hypot(h.x - b.x, h.y - b.y) < 0.02) b.stuck++; else b.stuck = 0;
          if (b.stuck > 60) { // 벽 끝: 두 칸 내려가 되돌아간다
            b.dir *= -1;
            b.row = Math.floor(h.y) + 3;
            b.stuck = 0;
          }
          s.applyCommand(moveHero(dx, dy));
        }
        [b.x, b.y] = [h.x, h.y];
        s.applyCommand(aimHero(dx, dy));
        s.applyCommand(holdAttack(true));
        for (const k of ['q', 'e']) if (s.skills[k] && h.skillCd[k] <= 0) s.applyCommand(castSkill(k));
        s.tick();
        s.drainEvents();
        for (const m of marks) if (!at[m] && s.profile.level >= m) at[m] = total + s.timeMs;
        if (h.hp < h.maxHp * 0.3 || h.y > 38.5 || total + s.timeMs > maxMin * 60000) break;
      }
      deaths += s.outcome === 'dead';
      total += s.timeMs + 20000;
      profile = settleRun(s.profile, {}, { ...s.summary(), outcome: s.outcome ?? 'return' }).profile;
    }
    all.push({ at, trips, deaths });
  }
  const mid = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
  for (const m of marks) {
    const t = all.map((r) => r.at[m]).filter(Boolean);
    console.log(`Lv.${m} | ${t.length}/${runs}판 도달 | 중앙값 ${t.length ? (mid(t) / 60000).toFixed(1) : '-'}분`);
  }
  console.log(`탐사 횟수 중앙값 ${mid(all.map((r) => r.trips))}, 쓰러진 횟수 중앙값 ${mid(all.map((r) => r.deaths))}`);
}
