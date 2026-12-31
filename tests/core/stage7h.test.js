import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { STATUS_IDS, abyssHeroStatuses, abyssMonsterStatuses, expeditionStatuses } from '../../src/core/statusList.js';
import { MIMIC_WAKE, STATUS_VIEW } from '../../src/view/theme.js';
import { Monster } from '../../src/core/Monster.js';
import { MONSTERS } from '../../src/data/monsters.js';
import { ABYSS_MONSTERS } from '../../src/data/abyssMonsters.js';
import { ABYSS_BOSS_SEALS } from '../../src/data/abyssPets.js';

const manifest = JSON.parse(readFileSync(new URL('../../public/assets/manifest.json', import.meta.url), 'utf8'));
const has = (group, name) => existsSync(new URL(`../../public/assets/${manifest[group]?.[name]?.url.split('?')[0]}`, import.meta.url));

describe('7H 상태 이상 배지', () => {
  it('배지마다 이름과 그림이 있다', () => {
    expect(Object.keys(STATUS_VIEW).sort()).toEqual([...STATUS_IDS].sort());
    for (const id of STATUS_IDS) expect(has('icons', `status_${id}`), id).toBe(true);
  });

  it('원정 보스: 처음엔 비어 있고, 걸린 것만 정해진 순서로 나온다', () => {
    const boss = new Monster({ id: 1, def: MONSTERS.golem, x: 0, y: 0, rng: () => 0.5 });
    expect(expeditionStatuses(boss)).toEqual([]);
    boss.chill({ sec: 1, moveMul: 0.8, attackSpeedMul: 0.8 });
    boss.burn = { left: 1 };
    boss.slow({ mul: 0.5, sec: 1 });
    expect(expeditionStatuses(boss)).toEqual(['burn', 'ice', 'void']);
  });

  it('원정 보스: 동력 수정이 있으면 보호막, 그로기면 기절로 바뀐다', () => {
    const boss = new Monster({ id: 1, def: MONSTERS.golem, x: 0, y: 0, rng: () => 0.5 });
    expect(expeditionStatuses(boss, 2)).toEqual(['shield']);
    boss.groggyLeft = 3;
    expect(expeditionStatuses(boss, 2)).toEqual(['stagger']);
  });

  it('심연 몬스터: 감전은 끝나는 시각까지만, 펫이 붙인 불은 화상으로 보인다', () => {
    expect(abyssMonsterStatuses({ slowMs: 0 }, 0)).toEqual([]);
    const m = { shockMs: 500, shockUntil: 1000, poison: { element: 'poison' }, chillMs: 100 };
    expect(abyssMonsterStatuses(m, 900)).toEqual(['poison', 'ice', 'shock']);
    expect(abyssMonsterStatuses(m, 1000)).toEqual(['poison', 'ice']);
    expect(abyssMonsterStatuses({ poison: { element: 'fire' } }, 0)).toEqual(['burn']);
  });

  it('심연 영웅: 재생은 다쳤을 때만 보인다', () => {
    const hero = { hp: 100, maxHp: 100, shield: 0, slowMs: 0, burn: null };
    expect(abyssHeroStatuses({ hero, stats: { regen: {} } })).toEqual([]);
    expect(abyssHeroStatuses({ hero: { ...hero, hp: 50, shield: 10, burn: {}, slowMs: 5 }, stats: { regen: {} } })).toEqual(['shield', 'burn', 'ice', 'heal']);
    expect(abyssHeroStatuses({ hero: { ...hero, hp: 50 }, stats: {} })).toEqual([]);
  });
});

describe('7H 그림과 미믹', () => {
  it('미믹은 원정과 심연 모두 1.5칸 안에서 깨어나고, 두 그림을 차례로 보인다', () => {
    expect(MONSTERS.mimic.disguise.wakeDistance).toBe(1.5);
    expect(ABYSS_MONSTERS.mimic.disguise.wakeDistance).toBe(1.5);
    expect(MIMIC_WAKE.bareMs).toBeGreaterThan(0);
    expect(MIMIC_WAKE.actMs).toBeGreaterThan(MIMIC_WAKE.bareMs);
  });

  it('보스 펫 8종은 초상화와 인장 그림이 있다', () => {
    const ids = Object.keys(ABYSS_BOSS_SEALS);
    expect(ids).toHaveLength(8);
    for (const id of ids) for (const kind of ['pet', 'seal']) expect(has('icons', `${kind}_${id}`), `${kind}_${id}`).toBe(true);
  });

  it('위장한 미믹은 일반 상자와 같은 크기의 그림을 쓴다', () => {
    const { chest_normal: chest, mob_mimic_closed: mimic } = manifest.sprites;
    expect([mimic.bodyHeight, mimic.frameWidth, mimic.anchor]).toEqual([chest.bodyHeight, chest.frameWidth, chest.anchor]);
  });
});

describe('배지 이름', () => {
  it('전투 상태 배지와 원정 화면의 스테이지 배지는 서로 다른 클래스를 쓴다 (같으면 스테이지 이름이 겹친다)', () => {
    const src = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');
    expect(src('view/sortieHtml.js')).toContain('class="st-badge"');
    for (const f of ['view/statusBadges.js', 'hud.css']) expect(src(f), f).not.toMatch(/st-badge/);
  });
});
