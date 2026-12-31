// 6V 도감. 획득 도감과 몬스터는 [부대·장비] 가방과 같은 정사각 아이콘 격자로 보이고, 누르면 공용 팝업(itemModal)에 자세히 나온다.
// 아직 못 얻은 칸은 검은 그림자 위에 ?만 보인다. 상태는 읽기만 한다
import { WEAPONS } from '../data/weapons.js';
import { BOSS_BYPRODUCTS } from '../data/gearDrops.js';
import { MONSTERS, NEST_POOLS } from '../data/monsters.js';
import { RAIDS, THEMES, THEME_CYCLE } from '../data/stages.js';
import { ELEMENTS, ELEMENT_IDS } from '../data/elements.js';
import { ABYSS_BOSSES, ABYSS_MONSTERS } from '../data/abyssMonsters.js';
import { ABYSS_BOSS_SEALS } from '../data/abyssPets.js';
import { BOSS_POOL_IDS, MONSTER_POOL_IDS, poolEntry } from '../data/monsterPool.js';
import { petDef } from '../core/abyss/abyssPets.js';
import { bossCaptureRows, bossHome } from './abyssBoardHtml.js';
import { forgeWeaponElement } from '../core/elementEffects.js';
import { itemMods } from '../core/forgeLogic.js';
import { GEAR_ENTRIES, codexBonus, hasGear, mobStage, mobThemes, monsterFinds } from '../core/codexProgress.js';
import { elementIcon } from './elementBadge.js';
import { iconHtml } from './assetLoader.js';
import { pictureIcon } from './dropArt.js';
import { gridCell, itemGrid, itemModalHtml } from './itemModal.js';
import { itemPicture, modLines, pct, weaponColor } from './forgeHtml.js';
import { gemPic } from './runeArt.js';
import { lootName } from './LootView.js';
import { monsterIcon } from './monsterArt.js';
import { MYTHIC_ABYSS, MYTHIC_DROPS } from '../data/mythic.js';
import { mythicInfoHtml, mythicPicture } from './mythicHtml.js';
import { MYTHIC_CSS } from './theme.js';

const KIND_COLOR = { charm: '#e2b65a', armor: '#7fb2ff', rune: '#c79bff' };
const tabOf = (r) => (r.kind === 'weapon' ? r.frame : r.kind);
const colorOf = (r) => (r.mythic ? MYTHIC_CSS : r.kind === 'weapon' ? weaponColor(r.frame) : KIND_COLOR[r.kind]);
const pictureOf = (r) => (r.mythic ? mythicPicture(r.id) : r.kind === 'rune' ? gemPic(r.id) : itemPicture(r));
const elementOf = (r) => (MYTHIC_ABYSS[r.id] ? MYTHIC_ABYSS[r.id].element : r.kind === 'weapon' ? forgeWeaponElement(r) : null);

/** 못 얻은 것의 단서 [종류, 얻는 곳] */
function hintOf(r) {
  if (r.mythic) return ['신화', `심연 ${MYTHIC_DROPS.fromDepth}m 아래 · 토벌전 · 신화 제작`];
  const boss = r.boss && `${MONSTERS[Object.keys(BOSS_BYPRODUCTS).find((id) => BOSS_BYPRODUCTS[id] === r.byproduct)].name} 처치`;
  if (r.kind === 'rune') return ['룬', r.tag];
  if (r.kind === 'armor') return ['방어구', boss || (r.abyss ? '심연에서만' : `${lootName(r.region)} 지역`)];
  if (r.kind === 'charm') return ['부적', `${lootName(r.byproduct)} 부산물`];
  return [WEAPONS[r.frame].name, boss || `${lootName(r.region)} 지역`];
}

/** 종류 탭 8개(그림)와 속성 필터 단추를 한 줄에. 속성 단추를 누르면 고를 속성만 아래에 펼쳐진다 */
function filterBar({ kind, element, open }) {
  const weapon = { pickaxe: 'drop_weapon_pickaxe', sword: 'drop_weapon_sword', mage: 'drop_weapon_staff', hammer: 'drop_weapon_hammer' };
  const kinds = [
    ['all', '전체', '<b>전체</b>'], ...Object.keys(WEAPONS).map((id) => [id, WEAPONS[id].name, pictureIcon(weapon[id], 'transparent')]),
    ['charm', '부적', iconHtml('slot_charm', '부')], ['armor', '방어구', iconHtml('slot_armor', '방')], ['rune', '룬', gemPic('runeStone')],
  ];
  const el = (id) => (id === 'all' ? '<b>속성</b>' : elementIcon(id));
  return `<div class="codex-bar"><div role="group" aria-label="종류">${kinds.map(([id, name, face]) => `<button type="button" data-action="codex-filter" data-group="kind" data-id="${id}" class="${kind === id ? 'on' : ''}" aria-pressed="${kind === id}" title="${name}" aria-label="${name}">${face}</button>`).join('')}</div>
    <button type="button" class="el-toggle${element === 'all' ? '' : ' on'}" data-action="codex-filter" data-group="open" data-id="${open ? '' : '1'}" aria-expanded="${!!open}" title="속성 거르기" aria-label="속성 거르기">${el(element)}<i>${open ? '▲' : '▼'}</i></button></div>
    ${open ? `<div class="codex-bar els" role="group" aria-label="속성">${['all', ...ELEMENT_IDS].map((id) => `<button type="button" data-action="codex-filter" data-group="element" data-id="${id}" class="${element === id ? 'on' : ''}" aria-pressed="${element === id}">${id === 'all' ? '모두' : `${elementIcon(id)}${ELEMENTS[id].name}`}</button>`).join('')}</div>` : ''}`;
}

/** [획득 도감] 한 판 */
export function gearCodexHtml(model, filter) {
  const has = (r) => hasGear(model, r.id);
  const found = GEAR_ENTRIES.filter(has).length;
  const list = GEAR_ENTRIES.filter((r) => (filter.kind === 'all' || tabOf(r) === filter.kind) && (filter.element === 'all' || elementOf(r) === filter.element));
  const cells = list.map((r) => {
    const got = has(r);
    const el = elementOf(r);
    return gridCell({
      data: { action: 'codex-open', kind: 'gear', id: r.id }, picture: pictureOf(r), label: got ? r.name : `미발견 · ${hintOf(r).join(' · ')}`,
      tier: got ? (r.boss && !r.mythic ? '#e9a8ff' : colorOf(r)) : '', element: got && el ? elementIcon(el) : '', cls: got ? '' : 'unknown',
    });
  });
  return `<section class="card pane list full codex-pane">${filterBar(filter)}
    <div class="codex-count"><b>${found}/${GEAR_ENTRIES.length}</b><span class="bar"><i style="width:${(found / GEAR_ENTRIES.length) * 100}%"></i></span></div>
    <div class="scroll bag-scroll" data-scroll="codex-${filter.kind}-${filter.element}">${itemGrid(cells, '조건에 맞는 것이 없습니다')}</div></section>`;
}

/** 획득 도감 한 칸의 팝업. 못 얻은 것은 얻는 곳만 알려 준다 */
export function gearEntryHtml(model, id) {
  const { forge } = model;
  const r = GEAR_ENTRIES.find((x) => x.id === id);
  const [kind, where] = hintOf(r);
  const left = `<span class="im-tag">${kind}</span>`;
  if (r.mythic && hasGear(model, id)) return mythicInfoHtml(model, id);
  if (!forge.codex[id]) return itemModalHtml({ name: '미발견', tier: '#4a5670', left, art: `<span class="im-shadow">${pictureOf(r)}</span>`, main: ['단서', where] });
  const el = elementOf(r);
  const [main, ...rest] = r.kind === 'rune' ? [['T1 효과', r.desc]] : modLines(itemMods({ recipe: id, rarity: 1, level: 0, sockets: [], spent: {} }));
  return itemModalHtml({
    name: r.name, tier: r.boss ? '#e9a8ff' : colorOf(r), art: pictureOf(r), left, main,
    right: el ? `<span class="im-tag" title="${ELEMENTS[el].name}">${elementIcon(el)}</span>` : '',
    effects: [rest.map(([n, v]) => `${n} <b>${v}</b>`).join(' · '), r.kind === 'armor' ? `“${r.hint}”` : '', `<span class="muted">${where}</span>`],
    more: el ? `${ELEMENTS[el].name}: ${ELEMENTS[el].desc}` : '',
  });
}

/**
 * 몬스터 목록. 나오는 깊이·지역까지 가 봤거나 포획했으면 발견한 것으로 본다 (새 기록은 저장하지 않는다)
 * @returns [{ title, list: [{ id, name, art, found, where, facts: [[이름, 값]], text }] }]
 */
function monsterGroups(model) {
  const { abyss } = model;
  const { captured } = abyss.pets;
  const finds = monsterFinds(model);
  const entry = (id, found, more) => ({ id, name: poolEntry(id).name, art: monsterIcon(id, 'big'), found, badge: captured[id] ? `Lv${captured[id].level}` : '', text: `동행: ${petDef(id).utilDesc}`, ...more });
  const mobs = MONSTER_POOL_IDS.map((id) => {
    const themes = mobThemes(id);
    const m = ABYSS_MONSTERS[id];
    const elite = themes.length > 0 && themes.every((t) => NEST_POOLS.eliteNest[t][id]);
    return entry(id, finds.mobs[id], {
      hint: [themes.length ? `원정 ${mobStage(id)}스테이지` : '', `심연 ${m.depth[0]}m 아래`].filter(Boolean).join(' · '),
      facts: [
        ['원정', themes.length === THEME_CYCLE.length ? '모든 지역' : themes.map((t) => THEMES[t].name).join('·') || '없음'], ['심연', `${m.depth[0]}m~${m.depth[1] ? `${m.depth[1]}m` : ''}`], ['등급', elite ? '정예' : '일반'],
        ['공격', `${m.attack === 'ranged' ? '원거리' : '근접'}${m.digs ? ' · 땅파기' : ''}${m.phase ? ' · 벽 통과' : ''}`], ['포획', captured[id] ? `${captured[id].count}마리` : `기본 ${pct(m.baseCaptureRate)}`],
      ],
    });
  });
  const raids = Object.fromEntries(Object.values(RAIDS).map((r) => [r.boss, r]));
  const bosses = BOSS_POOL_IDS.map((id) => entry(id, finds.bosses[id], {
    boss: true, hint: raids[id] ? `원정 ${raids[id].unlockStage}스테이지` : poolEntry(id).home === 'hidden' ? '심연 차원 석실' : `심연 Act ${ABYSS_BOSSES[id].act} 끝`,
    facts: [...bossCaptureRows(abyss, id), ['잡은 수', `${captured[id]?.count ?? 0}마리`]],
    text: `<b>동행</b> ${petDef(id).utilDesc}<br><b>${ABYSS_BOSS_SEALS[id].name}</b> ${ABYSS_BOSS_SEALS[id].desc}<br><span class="muted">${bossHome(id)}</span>`,
  }));
  return [{ title: '일반 · 정예 몬스터', list: mobs }, { title: '보스 몬스터', list: bosses }];
}

export function monsterCodexHtml(model) {
  const cells = monsterGroups(model).flatMap(({ title, list }) => [
    `<h4 class="bag-head">${title} <small>${list.filter((m) => m.found).length}/${list.length}</small></h4>`,
    ...list.map((m) => gridCell({
      data: { action: 'codex-open', kind: 'monster', id: m.id }, picture: m.art, label: m.found ? m.name : `미발견 · ${m.hint}`,
      tier: m.found ? (m.boss ? '#ff6a5a' : '#6fb8ff') : '', lv: m.found ? m.badge ?? '' : '', cls: m.found ? '' : 'unknown',
    })),
  ]);
  return `<section class="card pane list full codex-pane"><div class="scroll bag-scroll" data-scroll="codex-monster">${itemGrid(cells)}</div></section>`;
}

export function monsterEntryHtml(model, id) {
  const m = monsterGroups(model).flatMap((g) => g.list).find((x) => x.id === id);
  if (!m.found) return itemModalHtml({ name: '미발견', tier: '#4a5670', art: `<span class="im-shadow">${m.art}</span>`, main: ['만나는 곳', m.hint] });
  return itemModalHtml({
    name: m.name, tier: m.boss ? '#ff6a5a' : '#6fb8ff', art: m.art, badge: m.badge ?? '',
    effects: [`<ul class="odds-list">${m.facts.map(([k, v]) => `<li><span>${k}</span><b>${v}</b></li>`).join('')}</ul>`, m.text ?? ''],
  });
}
