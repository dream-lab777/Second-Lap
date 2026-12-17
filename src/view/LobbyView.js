import { WEAPONS } from '../data/weapons.js';
import { MATERIALS, DROPS } from '../data/materials.js';
import { MONSTERS } from '../data/monsters.js';
import { MASTERY } from '../data/mastery.js';
import { RUNES } from '../data/runes.js';
import {
  FORGE_FRAMES, FORGE_REGIONS, FORGE_BYPRODUCTS, WEAPON_RECIPES, CHARM_RECIPES, SOCKET_CHANCES, ENHANCE,
  RUNE_EXTRACT_COST, weaponRecipeId,
} from '../data/forge.js';
import { stageInfo, unlockedRaids } from '../core/stageProgress.js';
import { RAIDS, SILHOUETTES } from '../data/stages.js';
import { SAVE_SLOTS } from '../data/balance.js';
import { calcUnitStats } from '../core/statCalculator.js';
import {
  recipeOf, findItem, equippedAt, canAfford, enhanceChance, greatChance, enhanceCost, dismantleRefund,
  itemVfxTier, itemMods, buildEquipment, hintUnlocked, canEquip,
} from '../core/forgeLogic.js';
import {
  socketRune, extractRune, dismantleItem, equipItem, unequipItem,
} from '../core/commands.js';
import { WEAPON_COLORS, THEME_VIEW, cssColor } from './theme.js';
import { ForgeRitualView } from './ForgeRitualView.js';

const $ = (id) => document.getElementById(id);
const CLASSES = Object.keys(WEAPONS);
const weaponColor = (id) => cssColor(WEAPON_COLORS[id]);
const pct = (x) => `${Math.round(x * 100)}%`;
const NOTICE_MS = 3200;
const KIND_ORDER = ['region', 'byproduct', 'rune', 'special'];

/** 장비·룬 효과 문장. 키는 statCalculator의 mods 이름 */
const MOD_TEXT = {
  damagePctAdd: (v) => `모든 피해 +${pct(v)}`,
  blockDamageMul: (v) => `블록 피해 +${pct(v - 1)}`,
  monsterDamageMul: (v) => `몬스터 피해 +${pct(v - 1)}`,
  attackIntervalMul: (v) => `공격 간격 -${pct(1 - v)}`,
  speedMul: (v) => `이동 속도 +${pct(v - 1)}`,
  hpPctAdd: (v) => `최대 체력 +${pct(v)}`,
  damageTakenMul: (v) => `받는 피해 -${pct(1 - v)}`,
  breakChainChanceAdd: (v) => `연쇄 파쇄 +${pct(v)}`,
  blastRatioAdd: (v) => `마법 폭발 +${pct(v)}`,
  bossHitPctAdd: (v) => `보스 피해 +${pct(v)}`,
  healOnKillAdd: (v) => `처치 시 체력 +${+v.toFixed(1)}`,
  vfxTier: (v) => `이펙트 Tier ${v}`,
};
export const modsText = (mods) => Object.entries(mods).filter(([k]) => MOD_TEXT[k]).map(([k, v]) => MOD_TEXT[k](v)).join(', ');

const costText = (cost, materials) => Object.entries(cost)
  .map(([id, n]) => `<span class="${(materials[id] ?? 0) >= n ? 'have' : 'lack'}">${MATERIALS[id].name} ${materials[id] ?? 0}/${n}</span>`).join(' ');

const itemName = (item) => `${recipeOf(item).name}${item.level ? ` +${item.level}` : ''}`;
const socketText = (item) => (item.sockets ? item.sockets.map((r) => (r ? MATERIALS[r].name.replace(' 룬', '') : '○')).join(' · ') : '');

/**
 * 베이스캠프 로비 화면 (HTML). 상태를 읽어 그리고, 버튼은 콜백으로 명령만 보낸다.
 * 탭: 원정 출격 / 대장간 / 장비 장착 & 숙련도 / 도감 / 심연 탐사(준비 중)
 */
export class LobbyView {
  constructor({
    onSortie, onRaid, onForge, onSfx, onToggleMute, onExportSave, onImportSave, onSlot, onToggleDamage,
  }) {
    this.onSortie = onSortie;
    this.onRaid = onRaid;
    this.onSlot = onSlot; // (action: 'save'|'load'|'delete'|'info', slot) → 결과
    this.onToggleDamage = onToggleDamage;
    this.onForge = onForge;
    this.onExportSave = onExportSave;
    this.onImportSave = onImportSave;
    // 체험형 대장간 (4.5B): 제작·강화 버튼은 화로·모루 창을 열고, 연출이 끝나야 명령을 보낸다
    this.ritual = new ForgeRitualView({ send: (command) => this._send(command), sfx: (name) => onSfx?.(name) });
    this.tab = 'sortie';
    this.forgeView = 'craft';
    this.craft = { kind: 'weapon', frame: 'pickaxe', region: 'rockShard', byproduct: 'miteJaw', charm: 'charmQuarry' };
    this.selectedItem = null;
    this.selectedStage = null;
    this.model = null;

    this.root = $('lobby');
    this.root.onclick = (e) => this._click(e);
    this.root.onchange = (e) => this._change(e);
    $('lobby-mute').onclick = () => this.setMuted(onToggleMute());
    $('lobby-dmg').onchange = (e) => {
      e.stopPropagation();
      e.target.checked = this.onToggleDamage();
    };
    $('lobby-file').onchange = (e) => {
      e.stopPropagation();
      this._readFile(e.target.files?.[0]);
      e.target.value = '';
    };
    $('lobby-settings').onkeydown = (e) => {
      if (e.key === 'Escape') $('lobby-settings').hidden = true;
    };
  }

  open(model) {
    for (const id of ['result', 'relic-modal', 'mastery-modal']) $(id).hidden = true;
    document.body.classList.add('in-lobby');
    this.root.hidden = false;
    this.selectedStage = model.progress.current;
    this.render(model);
  }

  close() {
    document.body.classList.remove('in-lobby');
    this.root.hidden = true;
    this.ritual.close();
    $('lobby-settings').hidden = true;
    $('lobby-confirm').hidden = true;
  }

  setMuted(muted) {
    $('lobby-mute').textContent = muted ? '🔇' : '🔊';
    $('lobby-mute').setAttribute('aria-pressed', String(muted));
  }

  /** @param event 방금 처리한 대장간 결과 (알림·연출용) */
  render(model, event = null) {
    this.model = model;
    if (this.selectedItem !== null && !findItem(model.forge, this.selectedItem)) this.selectedItem = null;
    this._renderBar();
    for (const button of this.root.querySelectorAll('[data-tab]')) {
      const on = button.dataset.tab === this.tab;
      button.classList.toggle('on', on);
      button.setAttribute('aria-selected', String(on));
    }
    for (const panel of this.root.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== this.tab;
    const panel = this.root.querySelector(`[data-panel="${this.tab}"]`);
    const draw = { sortie: () => this._sortie(), forge: () => this._forge(), gear: () => this._gear(), codex: () => this._codex(), abyss: () => this._abyss() };
    panel.innerHTML = draw[this.tab]();
    if (event) this._announce(event);
  }

  // ── 상단 바 ──────────────────────────────────────────

  _renderBar() {
    const { materials, progress } = this.model;
    $('lobby-best').textContent = `스테이지 ${progress.best}`;
    const chips = Object.values(MATERIALS).sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)).map((m) => {
      const n = materials[m.id] ?? 0;
      return `<li class="${m.kind}${n ? '' : ' none'}" title="${m.name}"><span>${m.name}</span><b>${n}</b></li>`;
    });
    $('lobby-res').innerHTML = chips.join('');
  }

  // ── 1) 원정 출격 ─────────────────────────────────────

  _sortie() {
    const { progress, forge } = this.model;
    const chosen = Math.min(progress.best, this.selectedStage ?? progress.current);
    const info = stageInfo(chosen);
    const stages = Array.from({ length: progress.best }, (_, i) => i + 1).map((n) => {
      const s = stageInfo(n);
      const accent = cssColor(THEME_VIEW[s.theme.id].accent);
      return `<button type="button" data-action="stage" data-stage="${n}" class="${n === chosen ? 'on' : ''}" style="--accent:${accent}">`
        + `<b>${n}</b><small>${s.theme.name}${s.bosses.length ? ' · 보스' : ''}</small></button>`;
    }).join('');
    const bosses = info.bosses.map((id) => MONSTERS[id].name);
    const drops = [
      `${MATERIALS[info.theme.material].name} (클리어 ×4, 중층 블록)`,
      `${MATERIALS[info.theme.rune].name} (클리어 ${pct(DROPS.clear.find((d) => d.id === 'theme.rune').chance)})`,
      ...info.bosses.flatMap((id) => DROPS.monsters[id].map((d) => `${MATERIALS[d.id].name}${d.count > 1 ? ` ×${d.count}` : ''} (${MONSTERS[id].name} 처치 확정)`)),
      ...(info.bosses.length ? [] : [`${MATERIALS.runeExtractor.name} (클리어 ${pct(DROPS.clearNoBoss[0].chance)})`]),
    ];
    const gear = CLASSES.map((id) => {
      const w = findItem(forge, forge.equipped[id].weapon);
      const c = findItem(forge, forge.equipped[id].charm);
      return `<li style="--weapon:${weaponColor(id)}"><b>${WEAPONS[id].name}</b> ${w ? itemName(w) : '<i>무기 없음</i>'} · ${c ? itemName(c) : '<i>부적 없음</i>'}</li>`;
    }).join('');
    return `<div class="sortie">
      <section class="card"><h2>도전할 스테이지</h2><div class="stage-grid">${stages}</div>
        <p class="muted">클리어하면 다음 스테이지가 열립니다 (최고 ${progress.best})</p></section>
      <section class="card stage-detail" style="--accent:${cssColor(THEME_VIEW[info.theme.id].accent)}">
        <h2>스테이지 ${chosen} · ${info.theme.name}</h2>
        <p>${info.theme.desc}</p>
        <p>${bosses.length ? `<b class="danger">보스 출현:</b> ${bosses.join(', ')}` : '보스 없음'}</p>
        <p class="muted">블록 체력 ×${info.blockHpMul.toFixed(2)}, 몬스터 체력 ×${info.monsterHpMul.toFixed(2)}</p>
        <p class="muted">${info.map.sizeName} 맵 ${info.map.gridSize}×${info.map.gridSize} · ${SILHOUETTES[info.map.silhouette].name} · 레이저 포탑 ${info.map.turrets.join('~')}기 · 코어 위치 숨김</p>
        <h3>주요 드롭</h3><ul class="drops">${drops.map((d) => `<li>${d}</li>`).join('')}</ul>
        <h3>장착 장비</h3><ul class="gear-sum">${gear}</ul>
        <button type="button" class="primary big" data-action="sortie" data-stage="${chosen}">출격 시작 — 스테이지 ${chosen}</button>
      </section>
      ${this._raids()}
    </div>`;
  }

  /** [보스 토벌전] 5·10스테이지를 처음 클리어하면 열린다 */
  _raids() {
    const { progress, raids } = this.model;
    const open = unlockedRaids(progress);
    const rows = Object.values(RAIDS).map((r) => {
      const unlocked = open.includes(r.id);
      const reward = r.drops.map((d) => `${MATERIALS[d.id].name}${d.chance < 1 ? ` (${pct(d.chance)})` : ''}`).join(', ');
      const cleared = raids?.cleared?.[r.id] ?? 0;
      return `<article class="raid${unlocked ? '' : ' locked'}">
        <h3>${r.name} · ${MONSTERS[r.boss].name}</h3>
        <p>${unlocked ? `${r.arena}×${r.arena} 경기장, 호위 포탑 ${r.turrets}기 · 클리어 ${cleared}회` : `${r.unlockStage}스테이지를 처음 클리어하면 열립니다`}</p>
        <p class="muted">확정 보상: ${reward}</p>
        <button type="button" class="primary" data-action="raid" data-raid="${r.id}" ${unlocked ? '' : 'disabled'}>${unlocked ? '토벌 출격' : '잠김'}</button>
      </article>`;
    }).join('');
    return `<section class="card raids-card"><h2>보스 토벌전</h2><p class="muted">보스를 쓰러뜨리면 클리어. 스테이지 진행에는 영향이 없습니다</p>
      <div class="raids">${rows}</div></section>`;
  }

  // ── 2) 대장간 ────────────────────────────────────────

  _forge() {
    const sub = [['craft', '제작'], ['items', `보유 장비 (${this.model.forge.items.length})`]]
      .map(([id, name]) => `<button type="button" data-action="forge-view" data-view="${id}" class="${this.forgeView === id ? 'on' : ''}">${name}</button>`).join('');
    return `<div class="subtabs">${sub}</div>${this.forgeView === 'craft' ? this._craftPanel() : this._itemsPanel()}`;
  }

  _craftPanel() {
    const { materials, forge } = this.model;
    const c = this.craft;
    const pick = (group, entries, current) => `<div class="pick" role="group">${entries.map(([id, label, extra = '']) => `<button type="button" data-action="craft-pick" data-group="${group}" data-id="${id}" class="${id === current ? 'on' : ''}">${label}${extra}</button>`).join('')}</div>`;
    const kinds = pick('kind', [['weapon', '무기'], ['charm', '부적·인챈트']], c.kind);
    let body;
    let recipe;
    if (c.kind === 'weapon') {
      recipe = WEAPON_RECIPES[weaponRecipeId(c.frame, c.region, c.byproduct)];
      body = `<h3>무기 틀</h3>${pick('frame', Object.values(FORGE_FRAMES).map((f) => [f.id, `${WEAPONS[f.id].name}`]), c.frame)}
        <h3>지역 주재료 <small>기본 스탯 방향</small></h3>${pick('region', Object.values(FORGE_REGIONS).map((r) => [r.id, MATERIALS[r.id].name, ` <small>${r.role} · ${materials[r.id] ?? 0}</small>`]), c.region)}
        <h3>부산물 <small>부가 옵션</small></h3>${pick('byproduct', Object.values(FORGE_BYPRODUCTS).map((b) => [b.id, MATERIALS[b.id].name, ` <small>${b.option} · ${materials[b.id] ?? 0}</small>`]), c.byproduct)}`;
    } else {
      recipe = CHARM_RECIPES[c.charm];
      body = `<h3>부적·인챈트 <small>어느 병종이든 부적 칸에 장착</small></h3>${pick('charm', Object.values(CHARM_RECIPES).map((r) => [r.id, forge.codex[r.id] ? r.name : '[ ? ]']), c.charm)}`;
    }
    const known = !!forge.codex[recipe.id];
    const affordable = canAfford(materials, recipe.cost);
    const odds = recipe.kind === 'weapon' ? (recipe.boss ? SOCKET_CHANCES.boss : SOCKET_CHANCES.normal) : null;
    const preview = itemMods({ recipe: recipe.id, level: 0, sockets: [], spent: {} });
    return `<div class="craft">
      <section class="card">${kinds}${body}</section>
      <section class="card recipe ${known ? 'known' : 'unknown'}">
        <h2>${known ? recipe.name : '[ ? ] 미발견 조합'}</h2>
        ${known ? '' : `<p class="hint">${hintUnlocked(recipe, materials) ? `힌트: ${recipe.hint}` : '관련 재료를 모으면 힌트가 열립니다'}</p>`}
        <p>${modsText(preview)}</p>
        ${odds ? `<p class="muted">소켓 뽑기: 1개 ${pct(odds[0])} · 2개 ${pct(odds[1])} · 3개 ${pct(odds[2])}${recipe.boss ? ' (보스 무기)' : ''}</p>` : '<p class="muted">소켓 없음 · 강화 가능</p>'}
        <p class="cost">${costText(recipe.cost, materials)}</p>
        <button type="button" class="primary big" data-action="craft" data-recipe="${recipe.id}" ${affordable ? '' : 'disabled'}>제작</button>
      </section>
    </div>`;
  }

  _itemsPanel() {
    const { forge } = this.model;
    if (!forge.items.length) return '<section class="card"><p class="muted">아직 만든 장비가 없습니다. [제작]에서 무기나 부적을 만들어 보세요</p></section>';
    const list = [...forge.items].sort((a, b) => b.level - a.level || b.id - a.id).map((item) => {
      const recipe = recipeOf(item);
      const at = equippedAt(forge, item.id);
      const owner = recipe.kind === 'weapon' ? recipe.frame : at?.classId;
      return `<button type="button" data-action="select-item" data-item="${item.id}" class="${item.id === this.selectedItem ? 'on' : ''}${recipe.boss ? ' boss' : ''}" style="--weapon:${owner ? weaponColor(owner) : '#a9bfb3'}">
        <b>${itemName(item)}</b><small>${recipe.kind === 'weapon' ? `소켓 ${socketText(item)}` : '부적'}${at ? ` · ${WEAPONS[at.classId].name} 장착 중` : ''}</small></button>`;
    }).join('');
    const item = findItem(forge, this.selectedItem);
    return `<div class="items"><section class="card item-list">${list}</section>${item ? this._itemDetail(item) : '<section class="card"><p class="muted">왼쪽에서 장비를 고르세요</p></section>'}</div>`;
  }

  _itemDetail(item) {
    const { materials, forge } = this.model;
    const recipe = recipeOf(item);
    const at = equippedAt(forge, item.id);
    const maxed = item.level >= ENHANCE.maxLevel;
    const cost = maxed ? null : enhanceCost(item);
    const tier = itemVfxTier(item);
    const sockets = item.sockets ? item.sockets.map((runeId, i) => {
      if (runeId) {
        return `<li class="filled"><b>${i + 1}. ${MATERIALS[runeId].name}</b><small>${RUNES[runeId].desc}</small>
          <button type="button" data-action="extract" data-item="${item.id}" data-index="${i}" ${canAfford(materials, RUNE_EXTRACT_COST) ? '' : 'disabled'}>추출 (추출석 1)</button></li>`;
      }
      const owned = Object.keys(RUNES).filter((r) => (materials[r] ?? 0) > 0);
      return `<li><b>${i + 1}. 빈 소켓</b>${owned.length
        ? `<span class="rune-picks">${owned.map((r) => `<button type="button" data-action="socket" data-item="${item.id}" data-index="${i}" data-rune="${r}" title="${RUNES[r].desc}">${MATERIALS[r].name} ${materials[r]}</button>`).join('')}</span>`
        : '<small>박을 룬이 없습니다</small>'}</li>`;
    }).join('') : '';
    return `<section class="card item-detail">
      <h2>${itemName(item)}</h2>
      <p class="muted">${recipe.kind === 'weapon' ? `${WEAPONS[recipe.frame].name} 전용 무기${recipe.boss ? ' · 보스 무기' : ''}` : '부적·인챈트 (어느 병종이든)'}${tier ? ` · 이펙트 Tier ${tier}` : ''}${at ? ` · ${WEAPONS[at.classId].name}에 장착 중` : ''}</p>
      <p>${modsText(itemMods(item))}</p>
      <h3>강화 ${item.level}/${ENHANCE.maxLevel}</h3>
      ${maxed ? '<p class="gold">최대 강화</p>' : `<p>성공률 <b>${pct(enhanceChance(item))}</b>${item.failBonus ? ` <small>(실패 보정 +${pct(item.failBonus)}p)</small>` : ''} · 대성공(+2) ${pct(greatChance(item))} · 실패해도 부서지지 않음</p>
        <p class="cost">${costText(cost, materials)}</p>
        <button type="button" class="primary" data-action="enhance" data-item="${item.id}" ${canAfford(materials, cost) ? '' : 'disabled'}>강화 +${item.level} → +${item.level + 1}</button>`}
      ${item.sockets ? `<h3>룬 소켓 <small>빈 소켓에 박기 무료 · 꺼내기는 룬 추출석 1개 (보유 ${materials.runeExtractor ?? 0})</small></h3><ul class="sockets">${sockets}</ul>` : ''}
      <h3>분해</h3>
      <p class="muted">돌려받는 재료: ${refundText(dismantleRefund(item))}</p>
      <button type="button" class="danger-btn" data-action="dismantle" data-item="${item.id}">분해</button>
    </section>`;
  }

  // ── 3) 장비 장착 & 숙련도 ─────────────────────────────

  _gear() {
    const { forge, mastery } = this.model;
    const equipment = buildEquipment(forge);
    return `<div class="gear">${CLASSES.map((id) => {
      const weapon = WEAPONS[id];
      const info = mastery.info(id);
      const plain = calcUnitStats({ weapon, masteryLevel: info.level });
      const geared = calcUnitStats({ weapon, masteryLevel: info.level, equipment });
      const slot = (slotName, label) => {
        const options = forge.items.filter((it) => canEquip(it, id, slotName));
        const current = forge.equipped[id][slotName];
        return `<label class="slot"><span>${label}</span><select data-action="equip" data-class="${id}" data-slot="${slotName}">
          <option value="">— 비어 있음 —</option>
          ${options.map((it) => {
            const at = equippedAt(forge, it.id);
            const elsewhere = at && at.classId !== id ? ` (${WEAPONS[at.classId].name}에서 옮김)` : '';
            return `<option value="${it.id}" ${it.id === current ? 'selected' : ''}>${itemName(it)}${it.sockets ? ` [${socketText(it)}]` : ''}${elsewhere}</option>`;
          }).join('')}
        </select></label>`;
      };
      const row = (name, a, b, better = (x, y) => y > x) => {
        const cls = b === a ? '' : better(a, b) ? 'up' : 'down';
        return `<tr><th>${name}</th><td>${fmt(a)}</td><td class="${cls}">${fmt(b)}</td></tr>`;
      };
      return `<article class="card class-card" style="--weapon:${weaponColor(id)}">
        <h2>${weapon.name} <span>숙련 Lv.${info.level}/${info.maxLevel}</span></h2>
        <span class="bar"><i style="width:${Math.floor(info.ratio * 100)}%"></i></span>
        <p class="muted">${MASTERY[id].unit} ${Math.floor(info.count).toLocaleString()}${info.next ? ` / ${info.next.toLocaleString()}` : ' (최고 레벨)'}</p>
        ${slot('weapon', '무기')}${slot('charm', '부적')}
        <table><thead><tr><th></th><th>장비 없음</th><th>장착 후</th></tr></thead><tbody>
          ${row('체력', plain.maxHp, geared.maxHp)}
          ${row('블록 피해', plain.blockDamage, geared.blockDamage)}
          ${row('몬스터 피해', plain.monsterDamage, geared.monsterDamage)}
          ${row('공격 간격(초)', plain.attackIntervalSec, geared.attackIntervalSec, (x, y) => y < x)}
          ${row('이동 속도', plain.speed, geared.speed)}
          ${row('보스 피해', plain.bossDamageMul, geared.bossDamageMul)}
          ${row('이펙트 Tier', plain.vfxTier, geared.vfxTier)}
        </tbody></table>
        <p class="muted small">희귀도 일반 기준. 희귀·전설 소인은 체력·피해가 더 높습니다</p>
      </article>`;
    }).join('')}</div>`;
  }

  // ── 4) 도감 ──────────────────────────────────────────

  _codex() {
    const { forge, materials } = this.model;
    const found = Object.keys(forge.codex).length;
    const total = Object.keys(WEAPON_RECIPES).length + Object.keys(CHARM_RECIPES).length;
    const cell = (recipe) => {
      if (forge.codex[recipe.id]) {
        return `<li class="found${recipe.boss ? ' boss' : ''}"><b>${recipe.name}</b><small>${modsText(itemMods({ recipe: recipe.id, level: 0, sockets: [], spent: {} }))}</small></li>`;
      }
      const hint = hintUnlocked(recipe, materials) ? recipe.hint : '관련 재료를 모으면 힌트가 열립니다';
      return `<li class="unknown"><b>[ ? ]</b><small>${hint}</small></li>`;
    };
    const groups = Object.values(FORGE_FRAMES).map((f) => {
      const list = Object.values(WEAPON_RECIPES).filter((r) => r.frame === f.id);
      const n = list.filter((r) => forge.codex[r.id]).length;
      return `<section class="card" style="--weapon:${weaponColor(f.id)}"><h2>${WEAPONS[f.id].name} 무기 <span>${n}/${list.length}</span></h2><ul class="codex">${list.map(cell).join('')}</ul></section>`;
    }).join('');
    const charms = Object.values(CHARM_RECIPES);
    return `<p class="codex-total">발견 ${found} / ${total}</p>${groups}
      <section class="card"><h2>부적·인챈트 <span>${charms.filter((r) => forge.codex[r.id]).length}/${charms.length}</span></h2><ul class="codex">${charms.map(cell).join('')}</ul></section>`;
  }

  _abyss() {
    return `<section class="card abyss"><h2>심연 탐사 (준비 중)</h2>
      <p>소인 한 명이 끝없는 지하로 내려가는 모드입니다. 5단계에서 열립니다.</p></section>`;
  }

  // ── 입력 ─────────────────────────────────────────────

  _click(e) {
    const el = e.target.closest('[data-action], [data-tab]');
    if (!el || el.disabled) return;
    if (el.dataset.tab) {
      if (el.dataset.tab === 'abyss' && el.getAttribute('aria-disabled') === 'true') this.tab = 'abyss';
      else this.tab = el.dataset.tab;
      this.render(this.model);
      return;
    }
    const d = el.dataset;
    const item = d.item ? Number(d.item) : null;
    switch (d.action) {
      case 'stage':
        this.selectedStage = Number(d.stage);
        return this.render(this.model);
      case 'sortie':
        return this.onSortie(Number(d.stage));
      case 'raid':
        return this.onRaid(d.raid);
      case 'slot-save':
        return this._slot('save', Number(d.slot));
      case 'slot-load':
        return this._slot('load', Number(d.slot));
      case 'slot-delete':
        return this._slot('delete', Number(d.slot));
      case 'file-save':
        return this._saveFile();
      case 'file-load':
        $('lobby-file').click();
        return undefined;
      case 'forge-view':
        this.forgeView = d.view;
        return this.render(this.model);
      case 'craft-pick':
        this.craft[d.group] = d.id;
        return this.render(this.model);
      case 'craft':
        return this._openCraft(d.recipe);
      case 'select-item':
        this.selectedItem = item;
        return this.render(this.model);
      case 'enhance':
        return this._openEnhance(item);
      case 'socket':
        return this._send(socketRune(item, Number(d.index), d.rune));
      case 'extract':
        return this._send(extractRune(item, Number(d.index)));
      case 'dismantle':
        return this._askDismantle(item);
      case 'settings':
        return this._openSettings();
      case 'settings-close':
        $('lobby-settings').hidden = true;
        return undefined;
      case 'save-export':
        return this._exportSave();
      case 'save-import':
        return this._importSave();
      case 'confirm-cancel':
        $('lobby-confirm').hidden = true;
        return undefined;
      case 'confirm':
        $('lobby-confirm').hidden = true;
        return this.pending?.[d.choice]?.();
      default:
        return undefined;
    }
  }

  _change(e) {
    const el = e.target;
    if (el.dataset?.action !== 'equip') return;
    const { class: classId, slot } = el.dataset;
    if (el.value === '') this._send(unequipItem(classId, slot));
    else this._send(equipItem(classId, Number(el.value)));
  }

  _openCraft(recipeId) {
    const recipe = WEAPON_RECIPES[recipeId] ?? CHARM_RECIPES[recipeId];
    if (!recipe) return;
    if (!canAfford(this.model.materials, recipe.cost)) {
      this._notice('재료가 모자랍니다', 'error');
      return;
    }
    this.ritual.openCraft(recipe, this.model.forge.codex[recipe.id] ? `${recipe.name} 제작` : '미발견 조합 제작');
  }

  /** 강화 창. 결과 뒤 [한 번 더]는 같은 장비를 다시 연다 (재료가 모자라거나 최대 강화면 알림만) */
  _openEnhance(itemId) {
    const item = findItem(this.model.forge, itemId);
    if (!item) return;
    if (item.level >= ENHANCE.maxLevel) {
      this.ritual.close();
      this._notice('최대 강화입니다', 'craft');
      return;
    }
    if (!canAfford(this.model.materials, enhanceCost(item))) {
      this.ritual.close();
      this._notice('강화 재료가 모자랍니다', 'error');
      return;
    }
    this.selectedItem = itemId;
    this.ritual.openEnhance(item, `${itemName(item)} 강화 · 성공률 ${pct(enhanceChance(item))}`, () => this._openEnhance(itemId));
  }

  _send(command) {
    const result = this.onForge(command);
    if (!result.ok) this._notice(result.reason, 'error');
    return result;
  }

  /** 장착 중이면 해제를, 룬이 박혀 있으면 회수 여부를 먼저 묻는다 */
  _askDismantle(itemId) {
    const { forge } = this.model;
    const item = findItem(forge, itemId);
    if (!item) return;
    const at = equippedAt(forge, itemId);
    const runes = (item.sockets ?? []).filter(Boolean);
    const refund = refundText(dismantleRefund(item));
    const doIt = (destroyRunes) => {
      if (at && !this._send(unequipItem(at.classId, at.slot)).ok) return;
      this._send(dismantleItem(itemId, destroyRunes));
    };
    if (runes.length) {
      this._confirm(`${itemName(item)}에 룬이 박혀 있습니다`, `박힌 룬: ${runes.map((r) => MATERIALS[r].name).join(', ')}. 먼저 룬 추출석으로 회수할지, 룬과 함께 소멸시키고 분해할지 고르세요.${at ? ' 장착 중인 장비는 해제됩니다.' : ''}`, [
        ['extract', '룬 먼저 회수하기', () => { this.selectedItem = itemId; this.render(this.model); }],
        ['destroy', '룬과 함께 분해', () => doIt(true), 'danger-btn'],
      ]);
      return;
    }
    this._confirm(`${itemName(item)} 분해`, `${at ? `${WEAPONS[at.classId].name}에 장착 중입니다. 해제하고 분해합니다. ` : ''}돌려받는 재료: ${refund}`, [
      ['ok', at ? '해제하고 분해' : '분해', () => doIt(false), 'danger-btn'],
    ]);
  }

  _confirm(title, text, choices) {
    this.pending = Object.fromEntries(choices.map(([key, , fn]) => [key, fn]));
    $('lobby-confirm-title').textContent = title;
    $('lobby-confirm-text').textContent = text;
    $('lobby-confirm-buttons').innerHTML = choices
      .map(([key, label, , cls = 'primary']) => `<button type="button" class="${cls}" data-action="confirm" data-choice="${key}">${label}</button>`)
      .join('') + '<button type="button" data-action="confirm-cancel">취소</button>';
    $('lobby-confirm').hidden = false;
    $('lobby-confirm-buttons').querySelector('button').focus();
  }

  // ── 알림 ─────────────────────────────────────────────

  _announce(e) {
    switch (e.type) {
      case 'crafted': {
        const r = recipeOf(e.item);
        const sockets = e.item.sockets ? ` · 소켓 ${e.item.sockets.length}개` : '';
        this.selectedItem = e.item.id;
        return this._notice(`${e.discovered ? '새 조합 발견! ' : ''}${r.name} 완성${sockets}`, e.item.sockets?.length === 3 ? 'great' : 'craft');
      }
      case 'enhanced':
        if (e.result === 'great') return this._notice(`대성공! +${e.from} → +${e.to}`, 'great');
        if (e.result === 'success') return this._notice(`강화 성공 +${e.from} → +${e.to}`, 'craft');
        return this._notice(`강화 실패 (장비는 무사합니다). 다음 성공률 ${pct(enhanceChance(e.item))}`, 'error');
      case 'runeSocketed': return this._notice(`${MATERIALS[e.runeId].name}을(를) ${e.index + 1}번 소켓에 박았습니다`, 'craft');
      case 'runeExtracted': return this._notice(`${MATERIALS[e.runeId].name}을(를) 꺼냈습니다 (룬 추출석 -1)`, 'craft');
      case 'dismantled':
        return this._notice(`분해 완료: ${refundText(e.refund)}${e.lostRunes.length ? ` · 룬 ${e.lostRunes.length}개 소멸` : ''}`, 'craft');
      case 'equipped': return this._notice(`${WEAPONS[e.classId].name}에 ${itemName(e.item)} 장착`, 'craft');
      case 'unequipped': return this._notice(`${WEAPONS[e.classId].name}의 ${e.slot === 'weapon' ? '무기' : '부적'} 해제`, 'craft');
      default: return undefined;
    }
  }

  _notice(text, kind) {
    const box = $('lobby-notice');
    const note = document.createElement('div');
    note.className = `notice ${kind}`;
    note.textContent = text;
    box.replaceChildren(note);
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => note.remove(), NOTICE_MS);
  }

  // ── 설정 (세이브 옮기기) ───────────────────────────────

  _openSettings() {
    $('lobby-save-text').value = '';
    $('lobby-save-status').textContent = '';
    $('lobby-dmg').checked = this.model.showDamageNumbers;
    this._renderSlots();
    $('lobby-settings').hidden = false;
    $('lobby-settings').querySelector('button').focus();
  }

  // ── 저장 슬롯 3개와 파일 저장 (MVP 4.5A) ─────────────────

  _renderSlots() {
    $('lobby-slots').innerHTML = Array.from({ length: SAVE_SLOTS }, (_, i) => {
      const slot = i + 1;
      const info = this.onSlot('info', slot);
      const armed = this.armedSave === slot;
      const body = info
        ? `<p>${info.savedAt ? new Date(info.savedAt).toLocaleString('ko-KR') : '시각 모름'}</p><p>최고 스테이지 ${info.best} · 장비 ${info.items}개</p>`
        : '<p class="muted">빈 슬롯</p>';
      return `<div class="slot"><h4>슬롯 ${slot}</h4>${body}<div class="row">
        <button type="button" data-action="slot-save" data-slot="${slot}">${armed ? '덮어쓰기 확인' : '여기에 저장'}</button>
        <button type="button" data-action="slot-load" data-slot="${slot}" ${info ? '' : 'disabled'}>불러오기</button>
        <button type="button" data-action="slot-delete" data-slot="${slot}" ${info ? '' : 'disabled'}>${this.armedDelete === slot ? '삭제 확인' : '삭제'}</button>
      </div></div>`;
    }).join('');
  }

  /** 덮어쓰기와 삭제는 한 번 더 눌러야 한다 */
  _slot(action, slot) {
    const status = $('lobby-save-status');
    if (action === 'save') {
      if (this.onSlot('info', slot) && this.armedSave !== slot) {
        this.armedSave = slot;
        this._renderSlots();
        status.textContent = `슬롯 ${slot}에 이미 저장이 있습니다. 한 번 더 누르면 덮어씁니다`;
        return;
      }
      this.armedSave = null;
      status.textContent = this.onSlot('save', slot) ? `슬롯 ${slot}에 저장했습니다` : '저장하지 못했습니다 (브라우저 저장소가 막혀 있음)';
    } else if (action === 'delete') {
      if (this.armedDelete !== slot) {
        this.armedDelete = slot;
        this._renderSlots();
        status.textContent = `한 번 더 누르면 슬롯 ${slot}을 지웁니다`;
        return;
      }
      this.armedDelete = null;
      this.onSlot('delete', slot);
      status.textContent = `슬롯 ${slot}을 지웠습니다`;
    } else {
      const result = this.onSlot('load', slot);
      status.textContent = result.ok ? `슬롯 ${slot}을 불러왔습니다${result.warning ? ` (${result.warning})` : ''}` : `불러오지 못했습니다: ${result.reason}`;
    }
    this._renderSlots();
  }

  /** 지금 세이브를 .json 파일로 바로 내려받는다 */
  _saveFile() {
    const text = this.onExportSave();
    const stamp = new Date().toISOString().slice(0, 10).replaceAll('-', '');
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `tiny-breakers-save-${stamp}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $('lobby-save-status').textContent = `${a.download} 파일로 저장했습니다`;
  }

  /** 고른 파일(.json 또는 예전 문자열 백업)을 불러온다 */
  async _readFile(file) {
    if (!file) return;
    const text = await file.text();
    const result = this.onImportSave(text);
    $('lobby-save-status').textContent = result.ok
      ? `${file.name}을 불러왔습니다${result.warning ? ` (${result.warning})` : ''}`
      : `불러오지 못했습니다: ${result.reason}`;
    this._renderSlots();
  }

  async _exportSave() {
    const text = this.onExportSave();
    $('lobby-save-text').value = text;
    $('lobby-save-text').select();
    try {
      await navigator.clipboard.writeText(text);
      $('lobby-save-status').textContent = '복사했습니다. 다른 기기의 같은 칸에 붙여 넣고 [세이브 불러오기]를 누르세요';
    } catch {
      $('lobby-save-status').textContent = '자동 복사가 막혀 있습니다. 위 칸의 글자를 직접 복사하세요';
    }
  }

  _importSave() {
    const result = this.onImportSave($('lobby-save-text').value);
    $('lobby-save-status').textContent = result.ok
      ? `불러왔습니다${result.warning ? ` (${result.warning})` : ''}`
      : `불러오지 못했습니다: ${result.reason}`;
  }
}

function refundText(refund) {
  const list = Object.entries(refund).map(([id, n]) => `${MATERIALS[id].name} ${n}`);
  return list.length ? list.join(', ') : '없음';
}

function fmt(v) {
  return Number.isInteger(v) ? String(v) : (+v.toFixed(2)).toString();
}
