import { WEAPONS } from '../data/weapons.js';
import { elementIcon } from './elementBadge.js';
import { forgeWeaponElement } from '../core/elementEffects.js';
import { MATERIALS, DROPS } from '../data/materials.js';
import { MONSTERS, NEST_POOLS } from '../data/monsters.js';
import { subBossIds } from '../core/monsterTraits.js';
import { gemBand } from '../core/crossDrops.js';
import { RUNES, FORGE_RUNEWORDS } from '../data/runes.js';
import { ABYSS_GEMS, SKILL_RUNEWORDS } from '../data/abyssSkills.js';
import { LORE_IDS, LORE_LOGS, VILLAGE_STORY } from '../data/abyssStory.js';
import { ABYSS_VILLAGES, VILLAGE_IDS } from '../data/abyssVillages.js';
import { WEAPON_RECIPES, CHARM_RECIPES, ENHANCE } from '../data/forge.js';
import { GEAR_RARITIES, DROP_BANDS, RAID_BANDS, BOSS_BYPRODUCTS } from '../data/gearDrops.js';
import { GROWTH } from '../data/growth.js';
import { stageBand } from '../core/gearDrops.js';
import { planBulkMerge } from '../core/growth.js';
import { stageInfo, unlockedRaids } from '../core/stageProgress.js';
import { RAIDS, SILHOUETTES, THEMES, THEME_CYCLE } from '../data/stages.js';
import { SAVE_SLOTS, PC_AIM_MODES } from '../data/balance.js';
import { ARMORS, GEAR_SLOTS } from '../data/armors.js';
import {
  recipeOf, findItem, equippedAt, canAfford, enhanceChance, enhanceCost, dismantleRefund, dismantleRunes, itemMods, canEquip,
} from '../core/forgeLogic.js';
import {
  socketRune, replaceRune, extractRune, mergeRune, bulkMergeRunes, dismantleItems, dismantleItem, equipItem, unequipItem,
} from '../core/commands.js';
import { THEME_VIEW, UI_VIEW, GRAPHICS, AMBIENT, cssColor } from './theme.js';
import { ELEMENTS, ELEMENT_IDS } from '../data/elements.js';
import { materialIcon, lootName } from './LootView.js';
import { formatDamage } from './numberFormat.js';
import { uiCss, spriteIcon, iconHtml, pictureHtml } from './assetLoader.js';
import { AmbientFx } from './AmbientFx.js';
import { ABYSS_CLASSES, CLASS_REQUIREMENT_NAMES } from '../data/abyssClasses.js';
import { ABYSS_UPGRADES, REBIRTH_LEVEL_CAP } from '../data/abyssBalance.js';
import { ABYSS_BOSSES, ABYSS_MONSTERS } from '../data/abyssMonsters.js';
import {
  expRequired, actInfo, actStartDepth, rebirthCheck, rebirthGain, classRequirementStatus, canChangeClass, upgradeCost, pendingPerks,
  choosePerk, buyUpgrade, mergeGem, bulkMergeGems, rerollAbyssItem, socketGem, unsocketGem, swapAbyssSockets, changeClass, rebirth,
  equipAbyssItem, unequipAbyssItem, dismantleAbyssItem, dismantleAbyssItems, toggleLockAbyssItem, equipAbyssPet, unequipAbyssPet,
} from '../core/abyss/abyssProfile.js';
import { weakAbyssGear, weakGear } from '../core/gearScore.js';
import { ABYSS_EQUIP_TIERS } from '../data/abyssEquipment.js';
import { dismantleValue } from '../core/abyss/abyssEquipment.js';
import { statsHtml, perksHtml, equipmentHtml, petsHtml, miniStatsHtml, elementMulHtml, petMiniHtml, abyssItemModal } from './abyssBoardHtml.js';
import { ItemModal, gridCell, helpButton, itemGrid, itemModalHtml, mergeResultHtml } from './itemModal.js';
import { helpHtml } from './helpText.js';
import {
  pct, weaponColor, modsText, itemName, itemPicture, rarityName,
} from './forgeHtml.js';
import {
  UNITS, slotsOf, slotItems, wornItem, keyOf, wearerName, stripHtml, dollPane, bagPane, gearModal, runeModal, mergeButton, runePopup, gearSummary,
} from './partyHtml.js';
import { wireOverlayDismiss, wirePopoverDismiss } from './overlayDismiss.js';
import { gemPic, gemSlot, tierColorOf, RUNEWORD_SPRITE } from './runeArt.js';
import { SkillBoardUI } from './SkillBoardUI.js';
import { petIcons } from './petArt.js';
import { dropIcon, pictureIcon } from './dropArt.js';
import { artifactBonus } from '../core/abyss/abyssPets.js';
import { ForgeRitualView } from './ForgeRitualView.js';

const $ = (id) => document.getElementById(id);
const NOTICE_MS = 3200;
const KIND_ORDER = ['region', 'byproduct', 'special'];
const ABYSS_TABS = [['go', '출격·특성'], ['board', '6소켓 보드'], ['equip', '장비'], ['pets', '펫·유물'], ['class', '전직·환생']];
const ABYSS_MODALS = { grow: '윤회 트리 · 펫·유물', class: '전직 · 환생' }; // 6F PC: 심연 판 오른쪽 위 버튼으로 여는 창
const GFX_DESC = {
  high: '모든 불꽃·파편과 배경 반짝임을 보여 줍니다',
  medium: '파편을 절반쯤 줄이고 배경 움직임을 옅게 합니다',
  low: '파편과 피해 숫자를 크게 줄이고 배경 움직임·빛 번짐을 끕니다 (오래된 휴대폰용)',
};

const AIM_TEXT = {
  facing: { name: '이동 방향 (기본)', desc: `스킬·공격·대시가 마지막으로 움직인 쪽으로 나갑니다. 발밑 화살표가 그 방향입니다. 키보드만으로 할 수 있고, 마우스를 누르면 그 자리를 캡니다` },
  mouse: { name: '마우스 커서', desc: '스킬·공격이 마우스 커서 쪽으로 나갑니다' },
};

/** 희귀도별 확률 한 줄 */
const rarityOdds = (band) => DROP_BANDS[Math.min(band, DROP_BANDS.length - 1)].gear.map((p, i) => (p ? `${rarityName(i + 1)} ${+(p * 100).toFixed(1)}%` : '')).filter(Boolean).join(' · ');

/** 탭 머리의 낮은 그림 배너 */
const banner = (key, title, sub, extra = '') => `<header class="banner" style="--bg:${uiCss(key)}"><div><h2>${title}</h2><p>${sub}</p></div>${extra}</header>`;
/**
 * 6D 판 하나: 제목과 아래 버튼 줄은 고정이고 가운데(body)만 스크롤된다.
 * @param key 스크롤 위치를 기억할 이름. 같은 이름이면 다시 그려도 보던 곳에 머문다
 */
const pane = ({ key, title = '', body, foot = '', cls = '', style = '' }) => `<section class="card pane ${cls}" ${style ? `style="${style}"` : ''}>${title ? `<h2>${title}</h2>` : ''}<div class="scroll" data-scroll="${key}">${body}</div>${foot ? `<div class="pane-foot">${foot}</div>` : ''}</section>`;
const segments = (action, entries, current) => `<div class="subtabs" role="group">${entries.map(([id, label]) => `<button type="button" data-action="${action}" data-view="${id}" class="${current === id ? 'on' : ''}" aria-pressed="${current === id}">${label}</button>`).join('')}</div>`;

/**
 * 베이스캠프 로비 화면 (HTML). 상태를 읽어 그리고, 버튼은 콜백으로 명령만 보낸다.
 * 6D: 한 화면에 고정된 3단 구조 (위 자원 바 · 가운데 판 · 아래 아이콘 독). 페이지는 스크롤되지 않고 판 안의 목록만 스크롤된다.
 * 탭: 원정 / 부대·장비(6L 페이퍼돌, 룬 합성, 도감) / 심연(MVP 5A 거점)
 */
export class LobbyView {
  constructor({
    onSortie, onRaid, onForge, onSfx, onToggleMute, onExportSave, onImportSave, onSlot, onToggleDamage, onAbyss, onAbyssSortie, onQuality, onAimMode,
  }) {
    this.onAbyss = onAbyss; // 심연 거점 명령 → { ok, reason? }
    this.onAbyssSortie = onAbyssSortie;
    this.onQuality = onQuality;
    this.onAimMode = onAimMode;
    this.abyssAct = null; // 고른 출격 Act
    this.abyssView = 'go'; // 심연 탭 안의 작은 탭
    // 6F PC 한 화면: 넓은 화면이면 대장간·심연을 3단으로 그린다. 폭이 바뀌면 다시 그린다
    this.wideQuery = window.matchMedia(`(min-width: ${UI_VIEW.wideMinPx}px)`);
    this.wideQuery.onchange = () => {
      if (!this.model || this.root.hidden) return;
      if (!this.wide) this._closeModal();
      this.render(this.model);
    };
    this.abyssModal = null; // 열린 심연 창: 'grow' | 'class'
    this.scrolls = {}; // 판 안쪽 스크롤 위치 (data-scroll 이름 → [위, 왼쪽])
    this.sortieView = 'stage';
    this.selectedRaid = null;
    this.party = { who: UNITS[0], slot: 'weapon' }; // 부대·장비 탭: 캐릭터, 칸 (가방은 이 칸의 장비만 보인다)
    this.partyView = 'doll'; // 'doll' 캐릭터·장비 | 'runes' 룬 합성 | 'codex' 도감
    // 6P 누른 것의 팝업: { kind: 'gear', key } 부대 장비 | { kind: 'abyss', uid } 심연 장비 | { kind: 'rune', key } 룬 묶음 | { kind: 'still' } 도움말·결과·아티팩트
    this.item = null;
    this.runePop = null; // 열린 룬 선택 팝업 { item, index }
    this.codexView = 'gear';
    this.codexFilter = { kind: 'all', element: 'all', state: 'all' };
    this.fx = new AmbientFx($('lobby-fx'));
    // 5B 핫픽스: 끌어 놓는 6소켓 보드 (선택 상태를 다시 그려도 유지한다)
    this.skillBoard = new SkillBoardUI({
      send: (command) => this.onAbyss(command),
      commands: { socket: socketGem, unsocket: unsocketGem, swap: swapAbyssSockets, merge: mergeGem, mergeAll: bulkMergeGems },
      notify: (text, kind) => this._notice(text, kind),
      sound: (name) => onSfx?.(name),
    });
    this.onSfx = (name) => onSfx?.(name);
    this.onSortie = onSortie;
    this.onRaid = onRaid;
    this.onSlot = onSlot; // (action: 'save'|'load'|'delete'|'info', slot) → 결과
    this.onToggleDamage = onToggleDamage;
    this.onForge = onForge;
    this.onExportSave = onExportSave;
    this.onImportSave = onImportSave;
    // 체험형 대장간 (4.5B): 강화 버튼은 모루 창을 열고, 연출이 끝나야 명령을 보낸다
    this.ritual = new ForgeRitualView({ send: (command) => this._send(command), sfx: (name) => onSfx?.(name) });
    this.tab = 'sortie';
    this.selectedStage = null;
    this.model = null;

    this.root = $('lobby');
    this.itemModal = new ItemModal(this.root, { before: $('lobby-modal'), onClose: () => { this.item = null; } });
    this.root.onclick = (e) => this._click(e);
    this.root.style.setProperty('--lobby-bg', uiCss('bg_lobby'));
    for (const b of $('lobby-tabs').children) {
      const icon = iconHtml(b.dataset.icon);
      if (icon) b.querySelector('i').outerHTML = icon;
    }
    for (const id of ['lobby-mute', 'title-mute']) $(id).onclick = () => this.setMuted(onToggleMute());
    $('lobby-dmg').onchange = (e) => {
      e.stopPropagation();
      e.target.checked = this.onToggleDamage();
    };
    $('lobby-file').onchange = (e) => {
      e.stopPropagation();
      this._readFile(e.target.files?.[0]);
      e.target.value = '';
    };
  }

  get wide() {
    return this.wideQuery.matches;
  }

  open(model) {
    for (const id of ['result', 'relic-modal', 'mastery-modal']) $(id).hidden = true;
    document.body.classList.add('in-lobby');
    this.root.hidden = false;
    this.selectedStage = model.progress.current;
    this.render(model);
    this.refreshFx();
  }

  close() {
    document.body.classList.remove('in-lobby');
    this.root.hidden = true;
    this.fx.stop();
    this.ritual.close();
    this.skillBoard.closeAll();
    this.itemModal.close();
    this._closeModal();
    this.wideQuery.onchange = null;
    $('lobby-settings').hidden = true;
    $('lobby-confirm').hidden = true;
    $('lobby-res-all').hidden = true;
  }

  setMuted(muted) {
    document.querySelector('#lobby .bar-buttons [data-action=settings]').innerHTML = iconHtml('hud_settings', '⚙');
    for (const id of ['lobby-mute', 'title-mute']) {
      $(id).innerHTML = muted ? iconHtml('ui_sound_off', '🔇') : iconHtml('ui_sound_on', '🔊');
      $(id).setAttribute('aria-pressed', String(muted));
    }
  }

  /** 배경 불씨를 지금 그래픽 품질로 다시 시작한다 */
  refreshFx() {
    this.fx.start(AMBIENT.lobbyMul);
  }

  notify(text, kind) {
    this._notice(text, kind);
  }

  /** @param event 방금 처리한 대장간 결과 (알림·연출용) */
  render(model, event = null) {
    this.model = model;
    this._renderBar();
    for (const button of this.root.querySelectorAll('[data-tab]')) {
      const on = button.dataset.tab === this.tab;
      button.classList.toggle('on', on);
      button.setAttribute('aria-selected', String(on));
    }
    for (const panel of this.root.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== this.tab;
    const panel = this.root.querySelector(`[data-panel="${this.tab}"]`);
    for (const el of this.root.querySelectorAll('[data-scroll]')) if (el.offsetParent) this.scrolls[el.dataset.scroll] = [el.scrollTop, el.scrollLeft];
    // 6F: 지금 보이는 수치를 기억해 두었다가, 다시 그린 뒤 바뀐 칸만 짧게 반짝인다
    const before = new Map([...panel.querySelectorAll('[data-live]')].map((el) => [el.dataset.live, el.textContent]));
    for (const other of this.root.querySelectorAll('[data-panel]')) if (other !== panel) other.replaceChildren();
    const draw = { sortie: () => this._sortie(), party: () => this._party(), abyss: () => this._abyss() };
    panel.innerHTML = draw[this.tab]();
    const board = panel.querySelector('.sb-host');
    if (board) this.skillBoard.mount(board, model.abyss);
    for (const el of panel.querySelectorAll('[data-live]')) {
      const old = before.get(el.dataset.live);
      if (old !== undefined && old !== el.textContent) el.classList.add('sb-flash');
    }
    this._renderModal();
    this._renderItem();
    for (const el of this.root.querySelectorAll('[data-scroll]')) this._restoreScroll(el);
    if (event) this._announce(event);
  }

  /** 보던 위치로 되돌린다. 처음 여는 목록은 고른 항목이 보이게 한다 */
  _restoreScroll(el) {
    const at = this.scrolls[el.dataset.scroll];
    if (at) [el.scrollTop, el.scrollLeft] = at;
    else {
      const on = el.querySelector('button.on');
      if (on && !el.closest('.detail')) el.scrollTop = Math.max(0, on.offsetTop - el.offsetTop - el.clientHeight / 2 + on.offsetHeight / 2);
    }
  }

  // ── 상단 바 ──────────────────────────────────────────

  /** 핵심 자원만 한 줄. 재료·룬 칩을 누르면 종류별 목록이 펼쳐진다 */
  _renderBar() {
    const { materials, progress, abyss, forge } = this.model;
    const all = Object.values(MATERIALS).sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
    const total = all.reduce((n, m) => n + (materials[m.id] ?? 0), 0);
    const depth = Math.max(abyss.classProgress.maxDepth, abyss.bestDepth);
    const chip = (cls, icon, name, value, action = 'res-info') => `<li><button type="button" class="res ${cls}" data-action="${action}" data-text="${name} ${value}" title="${name}" aria-label="${name} ${value}">${icon}<b>${value}</b></button></li>`;
    $('lobby-res').innerHTML = [
      chip('stage', iconHtml('icon_nav_expedition', '⚔'), '최고 스테이지', progress.best),
      chip('depth', iconHtml('icon_nav_abyss', '◈'), '심연 최고 깊이', `${depth}m`),
      chip('essence', dropIcon({ kind: 'essence' }), '심연의 정수', formatDamage(abyss.essence)),
      chip('rebirth', pictureIcon('mat_rebirth_essence', '#c79bff'), '윤회의 정수', formatDamage(abyss.rebirthEssence)),
      chip('mats', materialIcon('rockShard'), '재료 전체 보기', formatDamage(total), 'res-open'),
      chip('runes', dropIcon({ kind: 'rune' }), '룬 전체 보기', formatDamage(forge.runes.length), 'res-open'),
      chip('ticket', dropIcon({ kind: 'ticket' }), '심연 영웅 소환권', abyss.expeditionSummonCharges),
    ].join('');
    $('lobby-res-all').querySelector('ul').innerHTML = `<li${abyss.rebirthEssence ? '' : ' class="none"'}>${pictureIcon('mat_rebirth_essence', '#c79bff')}<span>윤회의 정수</span><b>${formatDamage(abyss.rebirthEssence)}</b></li>` + all.map((m) => `<li class="${m.kind}${materials[m.id] ? '' : ' none'}">${materialIcon(m.id)}<span>${m.name}</span><b>${formatDamage(materials[m.id] ?? 0)}</b></li>`).join('')
      + Object.values(RUNES).map((r) => [r, forge.runes.filter((x) => x.id === r.id).length]).map(([r, n]) => `<li class="rune${n ? '' : ' none'}">${materialIcon(r.id)}<span>${r.name}</span><b>${n}</b></li>`).join('');
  }

  // ── 1) 원정 출격 ─────────────────────────────────────

  /** 5C 원정 아티팩트 요약 배지와 심연 영웅 소환권 */
  _artifactBadge() {
    const a = this.model.abyss;
    const art = artifactBonus(a.pets.captured);
    const icons = petIcons();
    const chips = art.list.map((x) => gridCell({ data: { action: 'artifact', id: x.id }, picture: `<img class="pet-icon" src="${icons[x.id]}" alt="" />`, label: `${x.name} Lv.${x.level}`, lv: `Lv${x.level}` })).join('');
    return `<div class="artifact-badge"><h3>아티팩트 ${art.list.length}/8 <small class="gold">· 소환권 ${a.expeditionSummonCharges}</small>${helpButton('ticket')}</h3>${chips ? `<div class="bag-grid small">${chips}</div>` : ''}</div>`;
  }

  /** 아티팩트 하나의 팝업 */
  _artifactHtml(id) {
    const x = artifactBonus(this.model.abyss.pets.captured).list.find((v) => v.id === id);
    return itemModalHtml({ rank: `Lv.${x.level}`, name: x.name, tier: '#5fffd0', art: `<img class="pet-icon" src="${petIcons()[id]}" alt="" />`, left: '<span class="im-tag">원정</span>', main: ['효과', x.desc] });
  }

  _sortie() {
    const raid = this.sortieView === 'raid';
    const { progress } = this.model;
    return `${banner('banner_expedition', '원정', `최고 스테이지 ${progress.best}`,
      segments('sortie-view', [['stage', '스테이지'], ['raid', '토벌전']], this.sortieView))}
    <div class="split sortie">${raid ? this._raids() : this._stages()}</div>`;
  }

  /** 장착 장비 요약과 원정 아티팩트. 스테이지·토벌전 상세가 같이 쓴다 */
  _sortieGear() {
    return `<h3>장착 장비</h3><ul class="gear-sum">${gearSummary(this.model)}</ul>${this._artifactBadge()}`;
  }

  _stages() {
    const { progress, raids } = this.model;
    const chosen = Math.min(progress.best, this.selectedStage ?? progress.current);
    const info = stageInfo(chosen);
    const accent = cssColor(THEME_VIEW[info.theme.id].accent);
    const stages = Array.from({ length: progress.best }, (_, i) => i + 1).map((n) => {
      const s = stageInfo(n);
      return `<button type="button" data-action="stage" data-stage="${n}" class="${n === chosen ? 'on' : ''}" style="--accent:${cssColor(THEME_VIEW[s.theme.id].accent)}">`
        + `<b>${n}</b><small>${s.theme.name}${s.bosses.length ? ' · 보스' : ''}</small></button>`;
    }).join('');
    const bosses = info.bosses.map((id) => MONSTERS[id].name);
    const subs = subBossIds(raids, info);
    const mobs = [...new Set(['nest', 'eliteNest'].flatMap((n) => Object.keys(NEST_POOLS[n][info.theme.id])))];
    const drops = [
      `${MATERIALS[info.theme.material].name} (클리어 ×4, 중층 블록)`,
      `${info.theme.runes.map(lootName).join('·')} 중 하나 (클리어 ${pct(DROPS.clear.find((d) => d.id === 'theme.rune').chance)})`,
      `무기·부적: 유물 블록·정예·클리어·보스 <small>${rarityOdds(stageBand(chosen))}</small>`,
      `심연 젬·보조 룬: 클리어 ${pct(gemBand(chosen).chance.clear)} <small>보스·정예·유물에서도</small>`,
      ...info.bosses.map((id) => `<b>${MONSTERS[id].name}</b> 처치: ${DROPS.monsters[id].map((d) => `${lootName(d.id)}${d.count > 1 ? ` ×${d.count}` : ''}${d.chance < 1 ? ` (${pct(d.chance)})` : ''}`).join(', ')}`),
      ...(info.bosses.length ? [] : [`${MATERIALS.runeExtractor.name} (클리어 ${pct(DROPS.clearNoBoss[0].chance)})`]),
    ];
    return pane({ key: 'stages', cls: 'list', title: '스테이지 선택', body: `<div class="stage-grid">${stages}</div>` })
      + pane({
        key: `stage-${chosen}`, cls: 'detail stage-detail', style: `--accent:${accent}`, title: `스테이지 ${chosen} · ${info.theme.name}`,
        body: `<p>${info.theme.desc}</p>
          <p class="boss-line">${info.bosses.map((id) => spriteIcon('boss', id, 'big')).join('')}${bosses.length ? `<b class="danger">보스 출현:</b> ${bosses.join(', ')}` : '보스 없음'}${subs.length ? ` <b class="danger">준보스:</b> ${subs.map((id) => MONSTERS[id].name).join(', ')}` : ''}</p>
          <p class="mob-line">${mobs.map((id) => `<span title="${MONSTERS[id].name}">${spriteIcon('mob', id)}</span>`).join('')}<small class="muted">${mobs.map((id) => MONSTERS[id].name).join(', ')}</small></p>
          <p class="muted">블록 체력 ×${info.blockHpMul.toFixed(2)}, 몬스터 체력 ×${info.monsterHpMul.toFixed(2)}</p>
          <p class="muted">${info.map.sizeName} 맵 ${info.map.gridSize}×${info.map.gridSize} · ${SILHOUETTES[info.map.silhouette].name} · 포탑 ${info.map.turrets.join('~')}기</p>
          <h3>주요 드롭</h3><ul class="drops">${drops.map((d) => `<li>${d}</li>`).join('')}</ul>
          ${this._sortieGear()}`,
        foot: `<button type="button" class="primary big" data-action="sortie" data-stage="${chosen}">스테이지 ${chosen} 출격</button>`,
      });
  }

  /** [보스 토벌전] 5·10스테이지를 처음 클리어하면 열린다 */
  _raids() {
    const { progress, raids } = this.model;
    const open = unlockedRaids(progress);
    const list = Object.values(RAIDS);
    const r = RAIDS[this.selectedRaid] ?? list.find((x) => open.includes(x.id)) ?? list[0];
    const unlocked = open.includes(r.id);
    const rows = list.map((x) => `<button type="button" data-action="raid-pick" data-raid="${x.id}" class="raid${x.id === r.id ? ' on' : ''}${open.includes(x.id) ? '' : ' locked'}">
      ${spriteIcon('boss', x.boss, 'big')}<span><b>${x.name} · ${MONSTERS[x.boss].name}</b><small>${open.includes(x.id) ? `클리어 ${raids?.cleared?.[x.id] ?? 0}회` : `${x.unlockStage}스테이지를 처음 클리어하면 열립니다`}</small></span></button>`).join('');
    const reward = [`<li>${lootName(BOSS_BYPRODUCTS[r.boss])} 무기·부적 1개 (확정) <small>${rarityOdds(RAID_BANDS[r.id])}</small></li>`, ...r.drops.map((d) => `<li>${lootName(d.id)}${d.chance < 1 ? ` (${pct(d.chance)})` : ' (확정)'}</li>`)].join('');
    return pane({ key: 'raids', cls: 'list', title: '보스 토벌전', body: `<div class="rows">${rows}</div>` })
      + pane({
        key: `raid-${r.id}`, cls: 'detail', title: `${r.name} · ${MONSTERS[r.boss].name}`,
        body: `<p class="boss-line${unlocked ? '' : ' locked'}">${spriteIcon('boss', r.boss, 'huge')}</p>
          <p>${r.arena}×${r.arena} 경기장 · 포탑 ${r.turrets}기</p>
          <h3>보상</h3><ul class="drops">${reward}</ul>${this._sortieGear()}`,
        foot: `<button type="button" class="primary big" data-action="raid" data-raid="${r.id}" ${unlocked ? '' : 'disabled'}>${unlocked ? '토벌 출격' : `잠김 · ${r.unlockStage}스테이지 클리어 필요`}</button>`,
      });
  }

  // ── 2) 부대 · 장비 (6L): 캐릭터 페이퍼돌 · 룬 3합성 · 도감 ─────

  _party() {
    const merges = planBulkMerge(this.model.forge.runes).merges;
    const tabs = segments('party-view', [['doll', '캐릭터 · 장비'], ['runes', `룬 합성${merges ? ` <em class="ready-dot">${merges}</em>` : ''}`], ['codex', '도감']], this.partyView);
    if (this.partyView === 'runes') return `${tabs}${this._runes(merges)}`;
    if (this.partyView === 'codex') return `${tabs}${this._codex()}`;
    const { model } = this;
    const { who, slot } = this.party;
    return `${tabs}${stripHtml(model, who)}<div class="party">${dollPane(model, who, slot)}${bagPane(model, who, slot, slotItems(model, who, slot))}</div>`;
  }

  // ── 6P 누른 것의 팝업 ─────────────────────────────────

  _openItem(item) {
    this.item = item;
    this._renderItem();
  }

  /** 열린 팝업을 지금 상태로 다시 그린다. 그 물건이 사라졌으면(분해·합성) 닫는다 */
  _renderItem() {
    if (!this.item || this.item.kind === 'still') return;
    const html = this._itemHtml(this.item);
    if (html) this.itemModal.show(html);
    else this.itemModal.close();
  }

  _itemHtml({ kind, key }) {
    const { model } = this;
    if (kind === 'rune') {
      const stack = this._runeStacks().find((s) => s.key === key);
      return stack && runeModal(stack, model.forge.runes);
    }
    if (kind === 'abyss') {
      const it = model.abyss.equipment.inventory.find((x) => x.uid === key);
      return it && abyssItemModal(model.abyss, it);
    }
    const { who, slot } = this.party;
    const it = slotItems(model, who, slot).find((x) => keyOf(who, slot, x) === key);
    return it && gearModal(model, who, slot, it);
  }

  /** 상태와 상관없는 팝업 (도움말, 합성 결과, 아티팩트) */
  _openStill(html) {
    this.item = { kind: 'still' };
    this.itemModal.show(html);
  }

  _bulkMerge(what) {
    const gems = what === 'gems';
    const result = gems ? this._abyssSend(bulkMergeGems()) : this._send(bulkMergeRunes());
    if (!result.ok) return;
    this._openStill(mergeResultHtml(gems ? '젬' : '룬', gems ? result.merged : result.event, (g) => gemSlot(g.id, { tier: g.tier, level: g.level })));
    if (gems) this.onSfx('rareSummon');
  }

  /** 칸을 누르면 그 칸으로 가방을 거르고, 낀 장비가 있으면 팝업도 연다 */
  _pickWorn(slot) {
    const { who } = this.party;
    const worn = wornItem(this.model, who, slot);
    this.item = worn && { kind: 'gear', key: keyOf(who, slot, worn) };
  }

  /** 장비 하나의 팝업을 연다 (강화 창을 닫거나 룬 회수로 돌아올 때도 같은 장비가 보이게) */
  _focusItem(itemId) {
    const item = findItem(this.model.forge, itemId);
    if (!item) return;
    const { slot } = recipeOf(item);
    const { who } = this.party;
    if (!canEquip(item, who, slot)) this.party.who = equippedAt(this.model.forge, itemId)?.classId ?? recipeOf(item).frame ?? who;
    this.party.slot = slot;
    this.item = { kind: 'gear', key: itemId };
  }

  /** 가방의 룬을 종류·등급별로 묶는다. best: 그 묶음에서 가장 많이 키운 룬 */
  _runeStacks() {
    const map = new Map();
    for (const r of this.model.forge.runes) {
      const key = `${r.id}:${r.tier}`;
      const s = map.get(key) ?? { key, id: r.id, tier: r.tier, count: 0, best: r };
      s.count += 1;
      if (r.level > s.best.level || (r.level === s.best.level && r.exp > s.best.exp)) s.best = r;
      map.set(key, s);
    }
    const order = Object.keys(RUNES);
    return [...map.values()].map((s) => ({ ...s, canMerge: s.count >= GROWTH.mergeCount && s.tier < GROWTH.maxTier }))
      .sort((a, b) => b.canMerge - a.canMerge || order.indexOf(a.id) - order.indexOf(b.id) || b.tier - a.tier);
  }

  /** [룬 합성]: 룬 묶음 격자. 누르면 팝업에서 3합성, 위쪽 [일괄 합성]은 한 번에 모두 */
  _runes(merges) {
    const cells = this._runeStacks().map((s) => gridCell({
      data: { action: 'rune-stack', rune: s.key }, picture: gemPic(s.id), label: `${RUNES[s.id].name} T${s.tier} Lv.${s.best.level}`, tier: tierColorOf(s.tier), lv: `T${s.tier}`, count: s.count, cls: s.canMerge ? 'ready' : '',
    }));
    return `<section class="card pane list full rune-pane"><div class="tool-bar"><b class="tool-now">룬 가방 <small>${this.model.forge.runes.length}</small></b>${mergeButton('runes', merges)}${helpButton('runes')}</div>
      <div class="scroll bag-scroll" data-scroll="runes">${itemGrid(cells, '가방에 룬이 없습니다')}</div></section>`;
  }

  // ── 3) 도감 ──────────────────────────────────────────

  _codex() {
    const { forge } = this.model;
    const all = [...Object.values(WEAPON_RECIPES), ...Object.values(CHARM_RECIPES), ...Object.values(ARMORS), ...Object.values(RUNES).map((r) => ({ ...r, kind: 'rune' }))];
    const found = all.filter((r) => forge.codex[r.id]).length;
    const total = all.length;
    const f0 = this.codexFilter;
    const chips = (group, entries) => `<div class="chips" role="group">${entries.map(([id, label, color]) => `<button type="button" data-action="codex-filter" data-group="${group}" data-id="${id}" class="${f0[group] === id ? 'on' : ''}" aria-pressed="${f0[group] === id}" ${color ? `style="--chip:${color}"` : ''}>${label}</button>`).join('')}</div>`;
    const tabs = segments('codex-view', [['gear', '획득 도감'], ['runeword', '히든 룬워드'], ['monster', '몬스터'], ['journal', '탐사 일지']], this.codexView);
    if (this.codexView === 'journal') return `${tabs}${this._codexJournal()}`;
    if (this.codexView === 'monster') return `${tabs}${this._codexMonsters()}`;
    if (this.codexView === 'runeword') return `${tabs}${this._codexRunewords()}`;
    const cell = (recipe) => {
      if (recipe.kind === 'rune') {
        const got = forge.codex[recipe.id];
        return `<li class="${got ? 'found' : 'unknown'}" ><span class="thumb">${gemPic(recipe.id)}</span><div><b>${got ? recipe.name : '[ ? ]'}</b><small>${got ? `${recipe.desc} (T1 기준)` : `룬 · ${recipe.tag}`}</small></div></li>`;
      }
      const el = forgeWeaponElement(recipe);
      const icon = `${itemPicture(recipe)}${el ? elementIcon(el, 'corner') : ''}`;
      const color = recipe.kind === 'weapon' ? ` style="--weapon:${weaponColor(recipe.frame)}"` : '';
      if (forge.codex[recipe.id]) {
        return `<li class="found${recipe.boss ? ' boss' : ''}"${color}><span class="thumb">${icon}</span><div><b>${recipe.name}</b><small>${modsText(itemMods({ recipe: recipe.id, rarity: 1, level: 0, sockets: [], spent: {} }))}</small>${recipe.kind === 'armor' ? `<small class="muted">“${recipe.hint}”</small>` : ''}</div></li>`;
      }
      const boss = recipe.boss && `${MONSTERS[Object.keys(BOSS_BYPRODUCTS).find((id) => BOSS_BYPRODUCTS[id] === recipe.byproduct)].name} 처치`;
      const hint = recipe.kind === 'armor' ? `방어구 · ${boss || (recipe.abyss ? '심연에서만' : `${lootName(recipe.region)} 지역`)}` : recipe.kind === 'charm' ? `부적 · ${lootName(recipe.byproduct)}` : `${WEAPONS[recipe.frame].name} · ${boss || `${lootName(recipe.region)} 지역`}`;
      return `<li class="unknown"${color}><span class="thumb">${icon}</span><div><b>[ ? ]</b><small>${hint}</small></div></li>`;
    };
    const shows = (r) => (f0.kind === 'all' || (r.kind === 'weapon' ? r.frame : r.kind) === f0.kind)
      && (f0.element === 'all' || (r.kind === 'weapon' && forgeWeaponElement(r) === f0.element)) // 부적·룬은 속성이 없다
      && (f0.state === 'all' || !!forge.codex[r.id] === (f0.state === 'found'));
    const list = all.filter(shows);
    return `${tabs}<div class="split codex-split">
      ${pane({
        key: 'codex-filter', cls: 'list codex-top', title: `획득 ${found} / ${total}`,
        body: `<span class="bar"><i style="width:${(found / total) * 100}%"></i></span>
          ${chips('kind', [['all', '전체'], ...UNITS.map((id) => [id, WEAPONS[id].name, weaponColor(id)]), ['charm', '부적'], ['armor', '방어구'], ['rune', '룬']])}
          ${chips('element', [['all', '모든 속성'], ...ELEMENT_IDS.map((id) => [id, `${elementIcon(id)}${ELEMENTS[id].name}`, ELEMENTS[id].color])])}
          ${chips('state', [['all', '모두'], ['found', '획득'], ['unknown', '미획득']])}`,
      })}
      ${pane({ key: `codex-${f0.kind}-${f0.element}-${f0.state}`, cls: 'detail', body: `<ul class="codex">${list.map(cell).join('') || '<li class="muted">조건에 맞는 것이 없습니다</li>'}</ul>` })}</div>`;
  }

  /** 6H 히든 룬워드 도감 (무기 소켓 8종 + 심연 스킬 보드). 발견하기 전에는 효과명과 추리 문구만, 조합은 ??? */
  _codexRunewords() {
    const { forge, abyss } = this.model;
    const row = (rw, found, recipe, text) => `<li class="${found ? 'found' : 'unknown'}"><span class="thumb">${pictureHtml(RUNEWORD_SPRITE, found ? '★' : '?')}</span><div>
      <b>${found ? rw.name : `[${rw.effect}]`}</b>${found ? `<small>${text}</small><small class="gold">${recipe}</small>` : `<small>“${rw.hint}”</small><small class="muted">조합 ???</small>`}</div></li>`;
    const weapon = Object.values(FORGE_RUNEWORDS);
    const skill = Object.values(SKILL_RUNEWORDS);
    const got = (list, rec) => list.filter((r) => rec[r.id]).length;
    return pane({
      key: 'codex-rw', cls: 'full', body: `<h3>무기 소켓 룬워드 ${got(weapon, forge.runewords)}/${weapon.length} ${helpButton('runewords')}</h3><ul class="codex rw">${weapon.map((r) => row(r, forge.runewords[r.id], r.runes.map((id) => `${gemPic(id, 'tiny')}${lootName(id)}`).join(' + '), modsText(r.mods))).join('')}</ul>
        <h3>심연 스킬 룬워드 ${got(skill, abyss.runewords)}/${skill.length}</h3><ul class="codex rw">${skill.map((r) => row(r, abyss.runewords[r.id], [r.active, ...r.supports].map((id) => `${gemPic(id, 'tiny')}${ABYSS_GEMS[id].name}`).join(' + '), r.desc)).join('')}</ul>`,
    });
  }

  /** 6M 탐사 일지: 읽은 고대 석판 10편과 찾은 숨겨진 마을 3곳 */
  _codexJournal() {
    const { storyLogs, discoveredVillages } = this.model.abyss;
    const thumb = (name, on) => `<span class="thumb">${pictureHtml(name, on ? '★' : '?')}</span>`;
    const logs = LORE_IDS.map((id, i) => {
      const got = storyLogs.includes(id);
      return `<li class="${got ? 'found' : 'unknown'}">${thumb('obj_lore_tablet', got)}<div><b>${i + 1}. ${got ? LORE_LOGS[id].title : '???'}</b>${got ? LORE_LOGS[id].lines.map((l) => `<small>${l}</small>`).join('') : '<small class="muted">심연 어딘가의 석판에 새겨져 있다</small>'}</div></li>`;
    });
    const towns = Object.values(ABYSS_VILLAGES).map((v) => {
      const got = discoveredVillages.includes(v.id);
      return `<li class="${got ? 'found' : 'unknown'}">${thumb('obj_village_campfire', got)}<div><b>${got ? v.name : '???'}</b><small${got ? '' : ' class="muted"'}>${got ? VILLAGE_STORY[v.id].note : '어느 층의 벽 끝까지 파고들면 불빛이 보인다고 한다'}</small></div></li>`;
    });
    const count = (list, ids) => ids.filter((id) => list.includes(id)).length;
    return pane({
      key: 'codex-journal', cls: 'full', body: `<h3>숨겨진 마을 ${count(discoveredVillages, VILLAGE_IDS)}/${VILLAGE_IDS.length}</h3><ul class="codex journal">${towns.join('')}</ul>
        <h3>고대 석판 ${count(storyLogs, LORE_IDS)}/${LORE_IDS.length}</h3><ul class="codex journal">${logs.join('')}</ul>`,
    });
  }

  /** 6D 몬스터 도감. 나오는 깊이까지 내려가 봤거나 포획했으면 발견한 것으로 보고, 아니면 그림자로 보인다 (새 기록은 저장하지 않는다) */
  _codexMonsters() {
    const { abyss, progress } = this.model;
    const depth = Math.max(abyss.classProgress.maxDepth, abyss.bestDepth);
    const icons = petIcons();
    const card = (icon, name, found, text) => `<li class="${found ? 'found' : 'unknown'}"><span class="thumb big">${icon}</span><div><b>${found ? name : '???'}</b><small>${text}</small></div></li>`;
    const list = Object.values(ABYSS_MONSTERS).map((m) => {
      const c = abyss.pets.captured[m.id];
      const found = !!c || (depth > 0 && depth >= m.depth[0]);
      return card(spriteIcon('abyssMonster', m.id, 'big') || `<img class="pet-icon" src="${icons[m.id]}" alt="" />`, m.name, found,
        found ? `${m.depth[0]}m~${m.depth[1] ? `${m.depth[1]}m` : ''} · ${m.attack === 'ranged' ? '원거리' : '근접'}${m.digs ? ' · 땅파기' : ''}${m.phase ? ' · 벽 통과' : ''}<br />${c ? `포획 ${c.count} · 펫 Lv.${c.level}` : `미포획 (기본 확률 ${pct(m.baseCaptureRate)})`}` : `${m.depth[0]}m보다 깊은 곳에 있습니다`);
    });
    // 6I 원정 몬스터: 그 테마 스테이지에 한 번이라도 갔으면 보인다
    const mobIds = Object.keys(MONSTERS).filter((id) => !MONSTERS[id].boss);
    const mobs = mobIds.map((id) => {
      const themes = THEME_CYCLE.filter((t) => NEST_POOLS.nest[t][id] || NEST_POOLS.eliteNest[t][id]);
      const first = Math.min(...themes.map((t) => THEME_CYCLE.indexOf(t) + 1));
      const elite = themes.every((t) => NEST_POOLS.eliteNest[t][id]);
      return card(spriteIcon('mob', id, 'big'), MONSTERS[id].name, progress.best >= first,
        progress.best >= first ? `${themes.length === THEME_CYCLE.length ? '모든 지역' : themes.map((t) => THEMES[t].name).join('·')} · ${elite ? '정예 둥지' : '둥지'}${MONSTERS[id].shot ? ' · 원거리' : ''}` : `원정 ${first}스테이지에서 만납니다`);
    });
    const acts = Object.values(ABYSS_BOSSES).map((b) => card(spriteIcon('abyssBoss', b.id, 'big'), b.name, abyss.classProgress.actsCleared >= b.act,
      abyss.classProgress.actsCleared >= b.act ? `Act ${b.act} 보스 · 처치함` : `Act ${b.act} 끝에서 기다립니다`));
    const open = unlockedRaids(progress);
    const raids = Object.values(RAIDS).map((r) => card(spriteIcon('boss', r.boss, 'big'), MONSTERS[r.boss].name, open.includes(r.id),
      open.includes(r.id) ? `원정 보스 · ${r.name}` : `원정 ${r.unlockStage}스테이지에서 만납니다`));
    return pane({ key: 'codex-monster', cls: 'full', body: `<h3>원정 몬스터</h3><ul class="codex">${mobs.join('')}</ul><h3>심연 몬스터</h3><ul class="codex">${list.join('')}</ul><h3>보스</h3><ul class="codex">${[...raids, ...acts].join('')}</ul>` });
  }

  // ── 심연 탐사 거점 (MVP 5A) ─────────────────────────────

  _abyss() {
    if (this.wide) return this._abyssWide();
    const a = this.model.abyss;
    const cls = ABYSS_CLASSES[a.currentClass];
    const need = expRequired(a.level);
    const act = this._chosenAct();
    const acts = Array.from({ length: a.checkpointAct }, (_, i) => i + 1).map((n) => {
      const info = actInfo(n);
      return `<button type="button" data-action="abyss-act" data-act="${n}" class="${n === act ? 'on' : ''}"><b>Act ${n}</b><small>${info.name} · ${actStartDepth(n)}m~</small></button>`;
    }).join('');
    const chosen = actInfo(act);
    const tabs = ABYSS_TABS.map(([id, name]) => `<button type="button" data-action="abyss-view" data-view="${id}" class="${this.abyssView === id ? 'on' : ''}" aria-pressed="${this.abyssView === id}">${name}${id === 'go' && pendingPerks(a).length ? ` <em>${pendingPerks(a).length}</em>` : ''}</button>`).join('');
    const views = {
      go: () => pane({
        key: 'abyss-go', cls: 'list abyss-go', style: `--bg:${uiCss('banner_abyss')}`,
        title: `${spriteIcon('abyssClass', cls.id, 'big')}<b>Lv ${a.level} ${cls.name}</b><span>${a.classProgress.maxDepth}m · 환생 ${a.rebirthCount}회</span>${helpButton('sortie')}`,
        body: `<span class="bar exp" title="경험치 ${a.exp} / ${need}"><i style="width:${(a.exp / need) * 100}%"></i></span>
          <div class="stage-grid acts">${acts}</div>
          <p class="boss-line">${spriteIcon('abyssBoss', chosen.boss, 'big')}<span>${chosen.from}m → ${chosen.to}m 보스방<br /><b class="danger">${ABYSS_BOSSES[chosen.boss].name}</b></span></p>`,
        foot: `<button type="button" class="primary big" data-action="abyss-sortie" data-act="${act}">Act ${act} ${chosen.name} 출격</button>`,
      }) + pane({ key: 'abyss-grow', cls: 'detail abyss-stats', title: '회차 특성 · 스탯 · 윤회 트리', body: `${perksHtml(a)}<h3>기초 스탯 ${helpButton('stats')}</h3>${statsHtml(a)}<h3>윤회 트리 <small>◈${a.rebirthEssence}</small>${helpButton('tree')}</h3>${this._abyssUpgrades(a)}` }),
      board: () => '<section class="card pane full board-pane"><div class="sb-host"></div></section>',
      equip: () => {
        const gear = equipmentHtml(a);
        return `<section class="card pane full abyss-equip">${gear.slots}<div class="tool-bar"><b class="tool-now">가방 <small>${gear.count}</small></b>${gear.weak}${helpButton('equip')}</div><div class="scroll bag-scroll" data-scroll="abyss-bag">${gear.bag}</div></section>`;
      },
      pets: () => pane({ key: 'abyss-pets', cls: 'full abyss-pets', body: petsHtml(a, { icons: petIcons() }) }),
      class: () => `${this._abyssClasses(a)}${this._abyssRebirth(a)}`,
    };
    return `${miniStatsHtml(a)}<div class="subtabs abyss-tabs" role="group">${tabs}</div>
      <div class="split abyss-hub" data-view="${this.abyssView}">${views[this.abyssView]()}</div>`;
  }

  _chosenAct() {
    const a = this.model.abyss;
    return Math.min(a.checkpointAct, this.abyssAct ?? a.checkpointAct);
  }

  /** 6F PC 한 화면: 영웅·스탯·출격 | 장착 3칸·가방 | 6소켓 보드·젬. 전직·환생과 윤회 트리·펫은 창으로 연다 */
  _abyssWide() {
    const a = this.model.abyss;
    const cls = ABYSS_CLASSES[a.currentClass];
    const need = expRequired(a.level);
    const act = this._chosenAct();
    const chosen = actInfo(act);
    const acts = Array.from({ length: a.checkpointAct }, (_, i) => i + 1).map((n) => `<button type="button" data-action="abyss-act" data-act="${n}" class="${n === act ? 'on' : ''}" title="${actInfo(n).name}">Act ${n}<small>${actStartDepth(n)}m</small></button>`).join('');
    const gear = equipmentHtml(a, { selected: this.item?.kind === 'abyss' ? this.item.key : null });
    const buttons = Object.entries(ABYSS_MODALS).map(([id, name]) => `<button type="button" class="aux" data-action="abyss-modal" data-id="${id}">${name}</button>`).join('');
    return `<header class="abyss-head"><h2>심연 탐사</h2><p>최고 ${Math.max(a.classProgress.maxDepth, a.bestDepth)}m · 환생 ${a.rebirthCount}회 · 정수 <b class="gold">◆${formatDamage(a.essence)}</b> · 윤회의 정수 <b class="rebirth">◈${formatDamage(a.rebirthEssence)}</b></p>${buttons}</header>
      <div class="split abyss3">
      ${pane({
        key: 'abyss-hero', cls: 'list abyss-hero', style: `--bg:${uiCss('banner_abyss')}`,
        title: `<span class="hero-face">${spriteIcon('abyssClass', cls.id, 'huge')}</span><span class="hero-name"><b>${cls.name}</b><small>Lv.${a.level} · EXP ${a.exp}/${need}</small><span class="bar exp"><i style="width:${(a.exp / need) * 100}%"></i></span></span>`,
        body: `${pendingPerks(a).length ? perksHtml(a) : ''}${statsHtml(a)}${pendingPerks(a).length ? '' : perksHtml(a)}<h3>속성 배율</h3>${elementMulHtml(a)}<h3>동행 펫</h3>${petMiniHtml(a, { icons: petIcons() })}`,
        foot: `<div class="act-chips" role="group" aria-label="출발 지점">${acts}</div>
          <button type="button" class="primary big" data-action="abyss-sortie" data-act="${act}">심연 출격<small>Act ${act} ${chosen.name} · 보스 ${ABYSS_BOSSES[chosen.boss].name}</small></button>`,
      })}
      <section class="col">${pane({ key: 'abyss-worn', cls: 'detail worn3', title: `<b>장착</b>${helpButton('equip')}`, body: gear.slots })}
        ${pane({ key: 'abyss-bag', cls: 'list bag3', title: `<b>가방</b><span>${gear.count}</span>${gear.weak}`, body: gear.bag })}</section>
      <section class="card pane board-pane"><div class="sb-host"></div></section></div>`;
  }

  /** 창: 심연(전직·환생 / 윤회 트리·펫·유물)과 룬 선택 팝업(6L). 열려 있으면 상태가 바뀔 때마다 다시 그린다 */
  _renderModal() {
    const box = $('lobby-modal');
    const runeItem = this.tab === 'party' && this.runePop ? findItem(this.model.forge, this.runePop.item) : null;
    const abyssOpen = this.abyssModal && this.tab === 'abyss';
    if (!runeItem && !abyssOpen) {
      box.hidden = true;
      return;
    }
    const a = this.model.abyss;
    box.classList.toggle('popup', !!runeItem);
    $('lobby-modal-title').textContent = runeItem ? '룬 선택' : ABYSS_MODALS[this.abyssModal];
    $('lobby-modal-body').className = runeItem ? 'modal-rune' : `split modal-${this.abyssModal}`;
    const views = {
      class: () => `${this._abyssClasses(a)}${this._abyssRebirth(a)}`,
      grow: () => `${pane({ key: 'modal-up', cls: 'list', title: `<b>윤회 트리</b><span>◈${a.rebirthEssence}</span>${helpButton('tree')}`, body: this._abyssUpgrades(a) })}${pane({ key: 'modal-pets', cls: 'detail abyss-pets', title: '펫 · 유물', body: petsHtml(a, { icons: petIcons() }) })}`,
    };
    $('lobby-modal-body').innerHTML = runeItem ? runePopup(this.model, runeItem, this.runePop.index) : views[this.abyssModal]();
    if (box.hidden) {
      box.hidden = false;
      wireOverlayDismiss(box, () => this._closeModal());
      box.querySelector('[data-action="abyss-modal-close"]').focus({ preventScroll: true });
    }
  }

  _closeModal() {
    this.abyssModal = null;
    this.runePop = null;
    $('lobby-modal').hidden = true;
  }

  /** 전직소: 직업 카드와 조건 진행도. 숨은 직업은 조건을 채우기 전까지 이름을 가린다 */
  _abyssClasses(a) {
    const cards = Object.values(ABYSS_CLASSES).filter((c) => c.tier > 0).map((c) => {
      const status = classRequirementStatus(a, c.id);
      const secret = c.hidden && !status.met && !a.unlockedClasses.includes(c.id);
      const can = canChangeClass(a, c.id);
      const current = a.currentClass === c.id;
      const reqs = status.rows.map((r) => `<li class="${r.done ? 'have' : 'lack'}">${CLASS_REQUIREMENT_NAMES[r.key]} ${r.have}/${r.need}</li>`).join('');
      return `<article class="class-card${current ? ' on' : ''}${secret ? ' secret' : ''}">
        <h3>${secret ? '??? (숨은 직업)' : `${spriteIcon('abyssClass', c.id, 'big')}${c.name}`}</h3>
        <p class="small">${secret ? '조건을 채우면 드러납니다' : c.desc}</p>
        <ul class="reqs">${reqs}</ul>
        <button type="button" class="primary" data-action="abyss-class" data-id="${c.id}" ${can.ok ? '' : 'disabled'} title="${can.ok ? '' : can.reason}">${current ? '현재 직업' : can.ok ? '전직' : '잠김'}</button>
      </article>`;
    }).join('');
    return pane({
      key: 'abyss-class', cls: 'list tall', title: `<b>전직소</b>${helpButton('class')}`,
      body: `<div class="class-grid">${cards}</div>`,
    });
  }

  _abyssUpgrades(a) {
    const rows = Object.entries(ABYSS_UPGRADES).map(([key, u]) => {
      const lv = a.upgrades[key];
      const max = lv >= u.max;
      const cost = upgradeCost(key, lv);
      return `<li class="${u.locked ? 'locked' : ''}"><div><b>${u.name}</b> <small>${lv}/${u.max}</small><p class="muted small">${u.desc}</p></div>
        <button type="button" data-action="abyss-upgrade" data-key="${key}" ${u.locked || max || a.rebirthEssence < cost ? 'disabled' : ''}>${u.locked ? '잠김' : max ? '최대' : `◈${cost}`}</button></li>`;
    }).join('');
    return `<ul class="upgrade-list">${rows}</ul>`;
  }

  _abyssRebirth(a) {
    const check = rebirthCheck(a);
    const g = rebirthGain(a);
    return pane({
      key: 'abyss-rebirth', cls: 'detail short', title: `<b>환생</b><span>Lv.${a.level} / ${REBIRTH_LEVEL_CAP}</span>${helpButton('rebirth')}`,
      body: `<p>${check.ok ? '지금 환생하면' : '지금까지 모인 양은'} 윤회의 정수 <b class="rebirth">◈${g.total}</b></p>
        <ul class="gain-list"><li>레벨 ${a.level}<b>+${Math.floor(g.level)}</b></li><li>이번 회차 깊이 ${a.bestDepth}m<b>+${Math.floor(g.depth)}</b></li><li>이번 회차 보스 ${a.cycleBossKills}<b>+${g.boss}</b></li>
          ${g.treeMul > 1 ? `<li>윤회 트리<b>×${g.treeMul.toFixed(2)}</b></li>` : ''}<li class="${g.capped ? 'gold' : 'muted'}">만렙 Lv.${REBIRTH_LEVEL_CAP} 보너스<b>${g.capped ? '×1.25' : '달성하면 +25%'}</b></li></ul>
        ${check.ok ? '' : `<p class="danger">${check.reason}</p>`}`,
      foot: `<button type="button" class="primary big" data-action="abyss-rebirth" ${check.ok ? '' : 'disabled'}>환생하기</button>`,
    });
  }

  _abyssSend(command, success = null) {
    const result = this.onAbyss(command);
    if (!result.ok) this._notice(result.reason, 'error');
    else if (success) this._notice(success, 'craft');
    return result;
  }

  _askClass(classId) {
    const c = ABYSS_CLASSES[classId];
    this._confirm(`${c.name}(으)로 전직`, `${c.desc}. 1차 직업은 환생의 [전직 초기화] 전까지 바꿀 수 없습니다.`, [
      ['ok', '전직하기', () => this._abyssSend(changeClass(classId), `${c.name}(으)로 전직했습니다`)],
    ]);
  }

  _askRebirth() {
    const a = this.model.abyss;
    const gain = rebirthGain(a).total;
    this._confirm('환생', `윤회의 정수 ◈${gain}를 받고 레벨·회차 특성·깊이가 처음으로 돌아갑니다. 장비·젬·펫은 그대로입니다. 직업은 어떻게 할까요?`, [
      ['keep', '전직 유지', () => this._abyssSend(rebirth(true), `환생 완료: 윤회의 정수 +${gain}`)],
      ['reset', '전직 초기화', () => this._abyssSend(rebirth(false), `환생 완료: 윤회의 정수 +${gain}`), 'danger-btn'],
    ]);
  }

  // ── 입력 ─────────────────────────────────────────────

  _click(e) {
    const el = e.target.closest('[data-action], [data-tab]');
    if (el?.dataset.action !== 'res-open' && !e.target.closest('#lobby-res-all')) $('lobby-res-all').hidden = true;
    if (!el || el.disabled) return undefined;
    if (el.dataset.tab) {
      this.tab = el.dataset.tab;
      return this.render(this.model);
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
      case 'sortie-view':
        this.sortieView = d.view;
        return this.render(this.model);
      case 'raid-pick':
        this.selectedRaid = d.raid;
        return this.render(this.model);
      case 'codex-view':
        this.codexView = d.view;
        return this.render(this.model);
      case 'party-view':
        this.partyView = d.view;
        return this.render(this.model);
      case 'party-who': {
        const { slot } = this.party;
        Object.assign(this.party, { who: d.id, slot: slotsOf(d.id).includes(slot) ? slot : 'weapon' });
        return this.render(this.model);
      }
      case 'party-slot':
        this.party.slot = d.id;
        this._pickWorn(d.id);
        return this.render(this.model);
      case 'party-tab':
        this.party.slot = d.id;
        return this.render(this.model);
      case 'party-pick':
        return this._openItem({ kind: 'gear', key: Number(d.key) });
      case 'party-on':
        this.itemModal.close();
        return this._send(equipItem(this.party.who, item));
      case 'party-off':
        this.itemModal.close();
        return this._send(unequipItem(this.party.who, d.slot));
      case 'party-board':
        this.itemModal.close();
        this.tab = 'abyss';
        this.abyssView = 'board';
        return this.render(this.model);
      case 'rune-open':
        this.runePop = { item, index: Number(d.index) };
        return this._renderModal();
      case 'rune-put':
        return this._putRune(item, Number(d.index), Number(d.rune));
      case 'res-open':
        $('lobby-res-all').hidden = !$('lobby-res-all').hidden;
        if (!$('lobby-res-all').hidden) {
          wirePopoverDismiss($('lobby-res-all'), () => { $('lobby-res-all').hidden = true; }, { ignore: [$('lobby-res')] });
        }
        return undefined;
      case 'res-close':
        $('lobby-res-all').hidden = true;
        return undefined;
      case 'res-info':
        return this._notice(d.text, '');
      case 'gfx':
        this.onQuality(d.id);
        return this._renderQuality();
      case 'aim-mode':
        this.onAimMode(d.id);
        return this._renderAim();
      case 'codex-filter':
        this.codexFilter[d.group] = d.id;
        return this.render(this.model);
      case 'abyss-view':
        this.abyssView = d.view;
        return this.render(this.model);
      case 'abyss-modal':
        if (!this.wide) {
          this.abyssView = d.id === 'grow' ? 'pets' : 'class';
          return this.render(this.model);
        }
        this.abyssModal = d.id;
        return this._renderModal();
      case 'abyss-modal-close':
        return this._closeModal();
      case 'abyss-item':
        return this._openItem({ kind: 'abyss', key: Number(d.uid) });
      case 'rune-stack':
        return this._openItem({ kind: 'rune', key: d.rune });
      case 'bulk-merge':
        return this._bulkMerge(d.what);
      case 'artifact':
        return this._openStill(this._artifactHtml(d.id));
      case 'help':
        return this._openStill(helpHtml(d.key));
      case 'rune-merge': {
        const [id, tier] = d.rune.split(':');
        return this._send(mergeRune(id, Number(tier)));
      }
      case 'bulk-open':
        return this._askBulk();
      case 'bulk-abyss':
        return this._askBulkAbyss();
      case 'enhance':
        return this._openEnhance(item);
      case 'extract':
        return this._send(extractRune(item, Number(d.index)));
      case 'dismantle':
        return this._askDismantle(item);
      case 'settings':
        return this.openSettings();
      case 'settings-close':
        $('lobby-settings').hidden = true;
        return undefined;
      case 'save-export':
        return this._exportSave();
      case 'save-import':
        return this._importSave();
      case 'abyss-act':
        this.abyssAct = Number(d.act);
        return this.render(this.model);
      case 'abyss-sortie':
        return this.onAbyssSortie(Number(d.act));
      case 'abyss-perk': {
        const r = this._abyssSend(choosePerk(Number(d.level), d.id));
        if (r.ok) this._notice(`회차 특성 [${r.perk.name}] ${r.perk.desc}`, 'great');
        return r;
      }
      case 'abyss-reroll':
        return this._abyssSend(rerollAbyssItem(Number(d.uid)), '특수 접사를 다시 굴렸습니다');
      case 'abyss-upgrade':
        return this._abyssSend(buyUpgrade(d.key), '윤회 트리를 강화했습니다');
      case 'abyss-class':
        return this._askClass(d.id);
      case 'abyss-rebirth':
        return this._askRebirth();
      case 'abyss-equip':
        this.itemModal.close();
        return this._abyssSend(equipAbyssItem(Number(d.uid)), '장착했습니다');
      case 'abyss-unequip':
        this.itemModal.close();
        return this._abyssSend(unequipAbyssItem(d.slot));
      case 'abyss-lock': {
        const r = this._abyssSend(toggleLockAbyssItem(Number(d.uid)));
        if (r.ok) this._notice(r.locked ? '장비를 잠갔습니다 (분해·자동 분해 제외)' : '잠금을 풀었습니다');
        return r;
      }
      case 'abyss-pet-equip':
        return this._abyssSend(equipAbyssPet(Number(d.slot), d.id), '동행 펫을 정했습니다');
      case 'abyss-pet-unequip':
        return this._abyssSend(unequipAbyssPet(Number(d.slot)));
      case 'abyss-dismantle': {
        const r = this._abyssSend(dismantleAbyssItem(Number(d.uid)));
        if (r.ok) this._notice(`분해: 정수 +${r.gained}`, 'craft');
        return r;
      }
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
    this._focusItem(itemId);
    this.ritual.openEnhance(item, `${itemName(item)} 강화 · 성공률 ${pct(enhanceChance(item))}`, () => this._openEnhance(itemId));
  }

  /** 룬 1클릭 장착. 꽂힌 소켓이면 추출석 1개로 바로 바꿔 끼운다. 빈 소켓이 남았으면 그 칸으로 넘어가고, 없으면 팝업을 닫는다 */
  _putRune(itemId, index, runeUid) {
    const { sockets } = findItem(this.model.forge, itemId);
    const swap = !!sockets[index];
    const next = sockets.findIndex((r, i) => !r && i !== index);
    const before = this.runePop;
    this.runePop = !swap && next >= 0 ? { item: itemId, index: next } : null;
    const result = this._send(swap ? replaceRune(itemId, index, runeUid) : socketRune(itemId, index, runeUid));
    if (!result.ok) this.runePop = before;
    if (!this.runePop) this._closeModal();
    return result;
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
    const refund = refundText(dismantleRefund(item), dismantleRunes(item));
    const doIt = (destroyRunes) => {
      if (at && !this._send(unequipItem(at.classId, at.slot)).ok) return;
      this._send(dismantleItem(itemId, destroyRunes));
    };
    if (runes.length) {
      this._confirm(`${itemName(item)}에 룬이 박혀 있습니다`, `박힌 룬: ${runes.map((r) => `${RUNES[r.id].name} T${r.tier}`).join(', ')}. 먼저 룬 추출석으로 회수할지, 룬과 함께 소멸시키고 분해할지 고르세요.${at ? ' 장착 중인 장비는 해제됩니다.' : ''}`, [
        ['extract', '룬 먼저 회수하기', () => {
          this._focusItem(itemId);
          this.runePop = { item: itemId, index: item.sockets.findIndex(Boolean) };
          this.render(this.model);
        }],
        ['destroy', '룬과 함께 분해', () => doIt(true), 'danger-btn'],
      ]);
      return;
    }
    this._confirm(`${itemName(item)} 분해`, `${at ? `${wearerName(at.classId, this.model)}에게 장착 중입니다. 해제하고 분해합니다. ` : ''}돌려받는 재료: ${refund}`, [
      ['ok', at ? '해제하고 분해' : '분해', () => doIt(false), 'danger-btn'],
    ]);
  }

  /** 6S 약한 장비 일괄 분해: 지금 장비보다 약한 것만 희귀도별로 묻는다. 장착·강화·룬 장착을 한 것과 ▲가 뜨는 것은 늘 남긴다 */
  _askBulk() {
    this._askWeak(weakGear(this.model), (it) => it.rarity, GEAR_RARITIES, '장착·강화·룬 장착을 한 장비, ▲가 뜨는 장비, 키우면 더 좋아질 장비는 남깁니다.',
      (list) => this._send(dismantleItems(list.map((it) => it.id))));
  }

  /** 심연 장비도 같은 방식. 돌려받을 정수를 단추에 적는다 */
  _askBulkAbyss() {
    this._askWeak(weakAbyssGear(this.model.abyss), (it) => it.tier, ABYSS_EQUIP_TIERS, '장착·잠금 장비, ▲가 뜨는 장비, 지금 장비보다 등급이 높은 장비는 남깁니다.', (list) => {
      const r = this._abyssSend(dismantleAbyssItems(list.map((it) => it.uid)));
      if (r.ok) this._notice(`심연 장비 ${r.count}개 분해: 정수 +${r.gained}`, 'craft');
    }, (list) => ` ◆${list.reduce((sum, it) => sum + dismantleValue(it), 0)}`);
  }

  /** 희귀도마다 [일반 3개] [고급 이하 5개] … 단추. 개수가 늘지 않는 단계는 건너뛴다 */
  _askWeak(weak, rankOf, ranks, text, run, extra = () => '') {
    const choices = Object.keys(ranks).map(Number).map((r) => [r, weak.filter((it) => rankOf(it) <= r)])
      .filter(([, list], i, all) => list.length > (all[i - 1]?.[1].length ?? 0))
      .map(([r, list]) => [`r${r}`, `${r > 1 && list.length === weak.length ? '전부' : `${ranks[r].name}${r > 1 ? ' 이하' : ''}`} ${list.length}개${extra(list)}`, () => run(list), 'danger-btn']);
    if (choices.length) this._confirm('약한 장비 분해', text, choices);
  }

  _confirm(title, text, choices) {
    this.pending = Object.fromEntries(choices.map(([key, , fn]) => [key, fn]));
    $('lobby-confirm-title').textContent = title;
    $('lobby-confirm-text').textContent = text;
    $('lobby-confirm-buttons').innerHTML = choices
      .map(([key, label, , cls = 'primary']) => `<button type="button" class="${cls}" data-action="confirm" data-choice="${key}">${label}</button>`)
      .join('') + '<button type="button" data-action="confirm-cancel">취소</button>';
    $('lobby-confirm').hidden = false;
    wireOverlayDismiss($('lobby-confirm'), () => { $('lobby-confirm').hidden = true; });
    $('lobby-confirm-buttons').querySelector('button').focus();
  }

  // ── 알림 ─────────────────────────────────────────────

  _announce(e) {
    switch (e.type) {
      case 'enhanced':
        if (e.result === 'great') return this._notice(`대성공! +${e.from} → +${e.to}`, 'great');
        if (e.result === 'success') return this._notice(`강화 성공 +${e.from} → +${e.to}`, 'craft');
        return this._notice(`강화 실패 (장비는 무사합니다). 다음 성공률 ${pct(enhanceChance(e.item))}`, 'error');
      case 'runeSocketed': {
        if (e.discovered) {
          this.onSfx('runeword');
          return this._notice(`히든 룬워드 발견! [${FORGE_RUNEWORDS[e.discovered].name}] 도감에 기록했습니다`, 'great');
        }
        if (e.runeword) return this._notice(`★ [${FORGE_RUNEWORDS[e.runeword].name}] 룬워드 발동`, 'great');
        return this._notice(`${RUNES[e.rune.id].name}을(를) ${e.index + 1}번 소켓에 박았습니다${e.replaced ? ` (${RUNES[e.replaced.id].name}은(는) 가방으로)` : ''}`, 'craft');
      }
      case 'runeExtracted': return this._notice(`${RUNES[e.rune.id].name}을(를) 꺼냈습니다 (룬 추출석 -1)`, 'craft');
      case 'runeMerged':
        this._openItem({ kind: 'rune', key: `${e.rune.id}:${e.rune.tier}` });
        return this._notice(`${RUNES[e.rune.id].name} T${e.rune.tier} 합성 완료 (Lv.${e.rune.level})`, 'great');
      case 'bulkDismantled':
        return this._notice(`장비 ${e.count}개 분해: ${refundText(e.refund, e.runes)}`, 'craft');
      case 'dismantled':
        return this._notice(`분해 완료: ${refundText(e.refund, e.runes)}${e.lostRunes.length ? ` · 룬 ${e.lostRunes.length}개 소멸` : ''}`, 'craft');
      case 'equipped': return this._notice(`${wearerName(e.classId, this.model)}: ${itemName(e.item)} 장착`, 'craft');
      case 'unequipped': return this._notice(`${wearerName(e.classId, this.model)}: ${GEAR_SLOTS[e.slot].name} 해제`, 'craft');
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

  /** 로비와 타이틀이 같이 쓴다. slots면 저장 슬롯이 보이게 내린다 */
  openSettings(slots = false) {
    $('lobby-save-text').value = '';
    $('lobby-save-status').textContent = '';
    $('lobby-dmg').checked = this.model.showDamageNumbers;
    this._renderSlots();
    this._renderQuality();
    this._renderAim();
    $('lobby-settings').hidden = false;
    wireOverlayDismiss($('lobby-settings'), () => { $('lobby-settings').hidden = true; });
    if (slots) {
      $('lobby-settings').scrollTop = $('slots-box').offsetTop - 60;
      $('lobby-slots').querySelector('button').focus({ preventScroll: true });
    } else {
      $('lobby-settings').scrollTop = 0;
      $('lobby-dmg').focus({ preventScroll: true });
    }
  }

  _renderQuality() {
    const now = this.model.graphicsQuality;
    $('lobby-gfx').innerHTML = Object.entries(GRAPHICS).map(([id, g]) => `<button type="button" data-action="gfx" data-id="${id}" class="${id === now ? 'on' : ''}" aria-pressed="${id === now}">${g.name}</button>`).join('');
    $('lobby-gfx-desc').textContent = GFX_DESC[now];
  }

  /** 6F 심연 PC 조준 방식 */
  _renderAim() {
    const now = this.model.pcAimMode;
    $('lobby-aim').innerHTML = PC_AIM_MODES.map((id) => `<button type="button" data-action="aim-mode" data-id="${id}" class="${id === now ? 'on' : ''}" aria-pressed="${id === now}">${AIM_TEXT[id].name}</button>`).join('');
    $('lobby-aim-desc').textContent = AIM_TEXT[now].desc;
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

/** @param runes 함께 돌려받는 룬 id 목록 */
function refundText(refund, runes = []) {
  const all = { ...refund };
  for (const id of runes) all[id] = (all[id] ?? 0) + 1;
  const list = Object.entries(all).map(([id, n]) => `${lootName(id)} ${n}`);
  return list.length ? list.join(', ') : '없음';
}
