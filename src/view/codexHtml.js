// 6V 도감. 획득 도감과 몬스터는 [부대·장비] 가방과 같은 정사각 아이콘 격자로 보이고, 누르면 공용 팝업(itemModal)에 자세히 나온다.
// 아직 못 얻은 칸은 검은 그림자 위에 ?만 보인다. 상태는 읽기만 한다
import { WEAPONS } from '../data/weapons.js';
import { WEAPON_RECIPES, CHARM_RECIPES } from '../data/forge.js';
import { ARMORS } from '../data/armors.js';
import { RUNES } from '../data/runes.js';
import { BOSS_BYPRODUCTS } from '../data/gearDrops.js';
import { MONSTERS, NEST_POOLS } from '../data/monsters.js';
import { RAIDS, THEMES, THEME_CYCLE } from '../data/stages.js';
import { ELEMENTS, ELEMENT_IDS } from '../data/elements.js';
import { ABYSS_BOSSES, ABYSS_MONSTERS } from '../data/abyssMonsters.js';
import { ABYSS_PETS } from '../data/abyssPets.js';
import { forgeWeaponElement } from '../core/elementEffects.js';
import { itemMods } from '../core/forgeLogic.js';
import { unlockedRaids } from '../core/stageProgress.js';
import { elementIcon } from './elementBadge.js';
import { iconHtml, spriteIcon } from './assetLoader.js';
import { pictureIcon } from './dropArt.js';
import { gridCell, itemGrid, itemModalHtml } from './itemModal.js';
import { itemPicture, modLines, pct, weaponColor } from './forgeHtml.js';
import { gemPic } from './runeArt.js';
import { lootName } from './LootView.js';
import { petIcons } from './petArt.js';
import { MYTHIC_ABYSS, MYTHIC_DROPS } from '../data/mythic.js';
import { hasMythic, mythicInfoHtml, mythicPicture } from './mythicHtml.js';
import { MYTHIC_CSS } from './theme.js';

const ENTRIES = [
  ...[...Object.values(WEAPON_RECIPES), ...Object.values(CHARM_RECIPES), ...Object.values(ARMORS)],
  ...Object.entries(MYTHIC_ABYSS).map(([id, m]) => ({ ...m, id, kind: m.slot, frame: 'mage' })), // 6Z-1 심연 신화 2종
  ...Object.values(RUNES).map((r) => ({ ...r, kind: 'rune' })),
];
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
  const has = (r) => (r.mythic ? hasMythic(model, r.id) : !!model.forge.codex[r.id]);
  const found = ENTRIES.filter(has).length;
  const list = ENTRIES.filter((r) => (filter.kind === 'all' || tabOf(r) === filter.kind) && (filter.element === 'all' || elementOf(r) === filter.element));
  const cells = list.map((r) => {
    const got = has(r);
    const el = elementOf(r);
    return gridCell({
      data: { action: 'codex-open', kind: 'gear', id: r.id }, picture: pictureOf(r), label: got ? r.name : `미발견 · ${hintOf(r).join(' · ')}`,
      tier: got ? (r.boss && !r.mythic ? '#e9a8ff' : colorOf(r)) : '', element: got && el ? elementIcon(el) : '', cls: got ? '' : 'unknown',
    });
  });
  return `<section class="card pane list full codex-pane">${filterBar(filter)}
    <div class="codex-count"><b>${found}/${ENTRIES.length}</b><span class="bar"><i style="width:${(found / ENTRIES.length) * 100}%"></i></span></div>
    <div class="scroll bag-scroll" data-scroll="codex-${filter.kind}-${filter.element}">${itemGrid(cells, '조건에 맞는 것이 없습니다')}</div></section>`;
}

/** 획득 도감 한 칸의 팝업. 못 얻은 것은 얻는 곳만 알려 준다 */
export function gearEntryHtml(model, id) {
  const { forge } = model;
  const r = ENTRIES.find((x) => x.id === id);
  const [kind, where] = hintOf(r);
  const left = `<span class="im-tag">${kind}</span>`;
  if (r.mythic && hasMythic(model, id)) return mythicInfoHtml(model, id);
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
function monsterGroups({ abyss, progress }) {
  const depth = Math.max(abyss.classProgress.maxDepth, abyss.bestDepth);
  const icons = petIcons();
  const mobs = Object.values(MONSTERS).filter((m) => !m.boss).map((m) => {
    const themes = THEME_CYCLE.filter((t) => NEST_POOLS.nest[t][m.id] || NEST_POOLS.eliteNest[t][m.id]);
    const first = Math.min(...themes.map((t) => THEME_CYCLE.indexOf(t) + 1));
    return {
      id: m.id, name: m.name, art: spriteIcon('mob', m.id, 'big'), found: progress.best >= first, hint: `원정 ${first}스테이지`,
      facts: [['지역', themes.length === THEME_CYCLE.length ? '모든 지역' : themes.map((t) => THEMES[t].name).join('·')], ['둥지', themes.every((t) => NEST_POOLS.eliteNest[t][m.id]) ? '정예' : '일반'], ['공격', m.shot ? '원거리' : '근접']],
    };
  });
  const abyssMobs = Object.values(ABYSS_MONSTERS).map((m) => {
    const c = abyss.pets.captured[m.id];
    return {
      id: m.id, name: m.name, art: spriteIcon('abyssMonster', m.id, 'big') || `<img class="pet-icon" src="${icons[m.id]}" alt="" />`,
      found: !!c || (depth > 0 && depth >= m.depth[0]), hint: `심연 ${m.depth[0]}m 아래`, badge: c ? `Lv${c.level}` : '',
      facts: [['깊이', `${m.depth[0]}m~${m.depth[1] ? `${m.depth[1]}m` : ''}`], ['공격', `${m.attack === 'ranged' ? '원거리' : '근접'}${m.digs ? ' · 땅파기' : ''}${m.phase ? ' · 벽 통과' : ''}`], ['포획', c ? `${c.count}마리` : `기본 ${pct(m.baseCaptureRate)}`]],
      text: ABYSS_PETS[m.id]?.utilDesc ? `동행: ${ABYSS_PETS[m.id].utilDesc}` : '',
    };
  });
  const open = unlockedRaids(progress);
  const bosses = [
    ...Object.values(RAIDS).map((r) => ({ id: r.boss, name: MONSTERS[r.boss].name, art: spriteIcon('boss', r.boss, 'big'), found: open.includes(r.id), hint: `원정 ${r.unlockStage}스테이지`, facts: [['토벌전', r.name]] })),
    ...Object.values(ABYSS_BOSSES).map((b) => ({ id: b.id, name: b.name, art: spriteIcon('abyssBoss', b.id, 'big'), found: abyss.classProgress.actsCleared >= b.act, hint: `심연 Act ${b.act} 끝`, facts: [['보스', `Act ${b.act}`]] })),
  ].map((m) => ({ ...m, boss: true }));
  return [{ title: '원정', list: mobs }, { title: '심연', list: abyssMobs }, { title: '보스', list: bosses }];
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
