// 6V [원정] 출격 카드. 글 대신 배지·도트 아이콘 줄로 보여 주고, 확률과 배율은 누를 때만 팝업으로 연다. 상태는 읽기만 한다
import { DROPS } from '../data/materials.js';
import { MONSTERS, NEST_POOLS, SUB_BOSSES } from '../data/monsters.js';
import { RAIDS, SILHOUETTES } from '../data/stages.js';
import { DROP_BANDS, RAID_BANDS, BOSS_BYPRODUCTS, GEAR_RARITIES, GEAR_DROPS } from '../data/gearDrops.js';
import { EXPEDITION_GEMS } from '../data/crossDrops.js';
import { WEAPONS } from '../data/weapons.js';
import { GEAR_SLOTS } from '../data/armors.js';
import { RUNES } from '../data/runes.js';
import { stageBand } from '../core/gearDrops.js';
import { gemBand } from '../core/crossDrops.js';
import { subBossIds } from '../core/monsterTraits.js';
import { recipeOf } from '../core/forgeLogic.js';
import { spriteIcon } from './assetLoader.js';
import { dropIcon, pictureIcon, slotColor } from './dropArt.js';
import { gridCell, itemModalHtml, statChips } from './itemModal.js';
import { lootName } from './LootView.js';
import { itemName, itemPicture, rarityColor, weaponColor } from './forgeHtml.js';
import { UNITS, wornItem } from './partyHtml.js';
import { dollHtml } from './paperDoll.js';
import { forgeLoadout } from './weaponSpriteMapper.js';

/** 6칸 줄에서 쓰는 특수 드롭 (종류 하나로 묶은 칸) */
const GEAR = 'gear';
const GEM = 'gem';

/** 테마 설명 '[한기] …'에서 이름만. 기믹이 없는 테마는 null */
export const gimmickName = (theme) => (theme.gimmick ? /\[(.+?)\]/.exec(theme.desc)?.[1] ?? null : null);

const odds = (p) => `${+(p * 100).toFixed(1)}%`; // 0.6%를 1%로 올려 적지 않는다
const oddsRows = (list) => `<ul class="odds-list">${list.map(([name, p]) => `<li><span>${name}</span><b>${typeof p === 'number' ? odds(p) : p}</b></li>`).join('')}</ul>`;
const bandAt = (band) => DROP_BANDS[Math.min(band, DROP_BANDS.length - 1)];
const rarityRows = (band) => bandAt(band).gear.map((p, i) => [`<i style="color:${rarityColor(i + 1)}">${GEAR_RARITIES[i + 1].name}</i>`, p]).filter(([, p]) => p);

/** 이 스테이지에서 만나는 몬스터: 보스 → 준보스 → 둥지 순 */
export function stageMobs(info, raids) {
  const nests = [...new Set(['nest', 'eliteNest'].flatMap((n) => Object.keys(NEST_POOLS[n][info.theme.id])))];
  return [
    ...info.bosses.map((id) => ({ id, kind: 'boss' })),
    ...subBossIds(raids, info).map((id) => ({ id, kind: 'sub' })),
    ...nests.map((id) => ({ id, kind: NEST_POOLS.eliteNest[info.theme.id][id] ? 'elite' : 'mob' })),
  ];
}
const MOB_KIND = { boss: ['보스', '#ff6a5a'], sub: ['준보스', '#ff9a4a'], elite: ['정예', '#c58bff'], mob: ['둥지', '#6f7d98'] };

const mobCell = ({ id, kind }) => gridCell({
  data: { action: 'mob-info', id, kind }, picture: spriteIcon(kind === 'boss' || kind === 'sub' ? 'boss' : 'mob', id), label: `${MOB_KIND[kind][0]} ${MONSTERS[id].name}`,
  tier: MOB_KIND[kind][1], tag: kind === 'mob' ? '' : MOB_KIND[kind][0],
});

/** 이 스테이지의 주요 드롭: 재료 · 룬 · 장비 · 젬 · 보스 재료 */
export function stageDrops(info) {
  return [
    info.theme.material, ...info.theme.runes, GEAR, GEM,
    ...[...new Set(info.bosses.flatMap((id) => DROPS.monsters[id].map((d) => d.id)))].filter((id) => !info.theme.runes.includes(id)),
    ...(info.bosses.length ? [] : [DROPS.clearNoBoss[0].id]),
  ];
}

const DROP_FACE = {
  [GEAR]: () => ({ name: '무기 · 부적', art: pictureIcon('drop_weapon_sword', slotColor({ kind: 'gear', rarity: 2 })), tier: rarityColor(2) }),
  [GEM]: () => ({ name: '심연 젬', art: dropIcon({ kind: 'gem', id: 'fireball' }), tier: '#8fe3ff' }),
};
const faceOf = (id) => DROP_FACE[id]?.() ?? { name: lootName(id), art: dropIcon({ id }), tier: slotColor({ id }) };
const dropCell = (id, extra = {}) => {
  const f = faceOf(id);
  return gridCell({ data: { action: 'drop-info', id, ...extra }, picture: f.art, label: f.name, tier: f.tier });
};

const row = (label, cells) => `<div class="icon-row"><small>${label}</small><div>${cells.join('')}</div></div>`;

/** 병종 네 명의 얼굴과 낀 장비 그림. 누르면 [부대·장비]의 그 병종으로 간다 */
export function squadHtml(model) {
  const looks = forgeLoadout(model.forge, model.abyss);
  const slots = Object.keys(GEAR_SLOTS).filter((s) => GEAR_SLOTS[s].open);
  return `<div class="squad">${UNITS.map((id) => {
    const items = slots.map((s) => wornItem(model, id, s));
    const text = `${WEAPONS[id].name}: ${items.map((it, i) => (it ? itemName(it) : `${GEAR_SLOTS[slots[i]].name} 없음`)).join(' · ')}`;
    return `<button type="button" data-action="goto-party" data-id="${id}" style="--weapon:${weaponColor(id)}" title="${text}" aria-label="${text}">${dollHtml(id, looks[id], { cls: 'mini', portrait: true })}<span>${items.map((it) => (it ? `<i style="--tier:${rarityColor(it.rarity)}">${itemPicture(recipeOf(it))}</i>` : '<i class="none"></i>')).join('')}</span></button>`;
  }).join('')}</div>`;
}

/** 스테이지 상세 카드 { title, body } */
export function stageCard(model, info) {
  const gimmick = gimmickName(info.theme);
  return {
    title: `<b>스테이지 ${info.number}</b><span class="st-badge">${dropIcon({ id: info.theme.material })}${info.theme.name}</span>${gimmick ? `<span class="st-badge gim">${gimmick}</span>` : ''}${info.bosses.length ? '<span class="st-badge boss">BOSS</span>' : ''}<button type="button" class="q-btn" data-action="stage-help" aria-label="스테이지 정보" title="스테이지 정보">?</button>`,
    body: row('출현', stageMobs(info, model.raids).map(mobCell)) + row('드롭', stageDrops(info).map((id) => dropCell(id))),
  };
}

/** [?] 스테이지 정보 팝업: 기믹 설명과 배율 */
export function stageHelpHtml(info) {
  const { map } = info;
  return `<div class="im-ribbon"><em>${info.number}</em><b>${info.theme.name}</b></div><div class="im-body"><p class="im-fx">${info.theme.desc}</p>${oddsRows([
    ['블록 체력', `×${info.blockHpMul.toFixed(2)}`], ['몬스터 체력', `×${info.monsterHpMul.toFixed(2)}`], ['몬스터 공격', `×${info.monsterDamageMul.toFixed(2)}`],
    ['맵', `${map.sizeName} ${map.gridSize}×${map.gridSize}`], ['모양', SILHOUETTES[map.silhouette].name], ['레이저 포탑', `${map.turrets.join('~')}기`],
  ])}</div>`;
}

/** 몬스터 칸 팝업 */
export function mobInfoHtml(id, kind, info) {
  const m = MONSTERS[id];
  const boss = kind === 'boss' || kind === 'sub';
  const mul = (key, stage) => stage * (kind === 'sub' ? SUB_BOSSES[id][key] : 1);
  const drops = kind === 'sub' ? DROPS.subBoss : DROPS.monsters[id] ?? [];
  return itemModalHtml({
    rank: MOB_KIND[kind][0], name: m.name, tier: MOB_KIND[kind][1], art: spriteIcon(boss ? 'boss' : 'mob', id, 'huge'),
    chips: statChips({ rows: [['체력', Math.round(m.hp * mul('hpMul', info.monsterHpMul)), 0, ''], ['공격력', m.damage * mul('damageMul', info.monsterDamageMul), 1, ''], ['이동 속도', m.speed, 1, '']] }),
    effects: [m.shot ? '멀리서 쏘는 원거리 몬스터' : '', drops.length ? oddsRows(drops.map((d) => [`${d.id.startsWith('theme.') ? (d.id === 'theme.rune' ? '지역 룬' : '지역 재료') : lootName(d.id)}${d.count > 1 ? ` ×${d.count}` : ''}`, d.chance])) : ''],
  });
}

/**
 * 드롭 칸 팝업: 어디서 몇 %로 나오는지
 * @param raidId 토벌전이면 그 id
 */
export function dropInfoHtml(id, info, raidId = null) {
  const face = faceOf(id);
  const band = raidId ? RAID_BANDS[raidId] : stageBand(info.number);
  let rows;
  if (id === GEAR) {
    rows = raidId ? [['클리어', '1개 확정'], ...rarityRows(band)] : [['클리어', GEAR_DROPS.clear.chance], ['유물 블록', GEAR_DROPS.relicBlock.chance], ['정예', GEAR_DROPS.elite.chance], ...rarityRows(band)];
  } else if (id === GEM) {
    rows = raidId ? [['클리어', EXPEDITION_GEMS.raids[raidId].chance]] : [['클리어', gemBand(info.number).chance.clear], ...(info.bosses.length ? [['보스', gemBand(info.number).chance.boss]] : [])];
  } else if (raidId) rows = RAIDS[raidId].drops.filter((d) => d.id === id).map((d) => ['클리어', d.chance]);
  else {
    const same = (d) => d.id === id || (d.id === 'theme.material' && id === info.theme.material) || (d.id === 'theme.rune' && info.theme.runes.includes(id));
    const from = [['클리어', DROPS.clear], ['중층 블록', DROPS.midBlock], ['유물 블록', DROPS.relicBlock], ['레이저 포탑', DROPS.turret.slice(0, 1)],
      ...(info.bosses.length ? [] : [['클리어', DROPS.clearNoBoss]]), ...info.bosses.map((b) => [MONSTERS[b].name, DROPS.monsters[b]])];
    rows = from.flatMap(([name, list]) => list.filter(same).map((d) => [`${name}${d.count > 1 ? ` ×${d.count}` : ''}`, d.chance]));
  }
  const text = RUNES[id] ? `${RUNES[id].desc} (T1 기준)` : '';
  const both = !raidId && info.theme.runes.includes(id);
  return itemModalHtml({ name: face.name, tier: face.tier, art: face.art, effects: [text, oddsRows(rows), both ? '지역 룬 두 종 가운데 하나가 나옵니다' : ''] });
}

/** 토벌전 상세 몸통 */
export function raidCard(r, unlocked) {
  return `<p class="boss-line${unlocked ? '' : ' locked'}">${spriteIcon('boss', r.boss, 'huge')}</p>
    ${row('보상', [GEAR, GEM, ...new Set([BOSS_BYPRODUCTS[r.boss], ...r.drops.map((d) => d.id)])].map((id) => dropCell(id, { raid: r.id })))}`;
}

/** 토벌전 [?] */
export const raidHelpHtml = (r) => `<div class="im-ribbon"><b>${r.name}</b></div><div class="im-body">${oddsRows([['경기장', `${r.arena}×${r.arena}`], ['레이저 포탑', `${r.turrets}기`], ['시작 파편', `${r.startShards}`], ['보스 체력', `×${r.bossHpMul}`]])}</div>`;
