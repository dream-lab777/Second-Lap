import { CURRENCY_GRADES, MATERIALS } from '../data/materials.js';
import { MONSTERS } from '../data/monsters.js';
import { RUNES, FORGE_RUNEWORDS } from '../data/runes.js';
import { ABYSS_GEMS, SKILL_RUNEWORDS } from '../data/abyssSkills.js';
import { LORE_IDS, LORE_LOGS, VILLAGE_STORY } from '../data/abyssStory.js';
import { ABYSS_VILLAGES, VILLAGE_IDS } from '../data/abyssVillages.js';
import { ENHANCE } from '../data/forge.js';
import { GEAR_RARITIES } from '../data/gearDrops.js';
import { GROWTH } from '../data/growth.js';
import { planBulkMerge } from '../core/growth.js';
import { stageInfo, unlockedRaids } from '../core/stageProgress.js';
import { RAIDS } from '../data/stages.js';
import { SAVE_SLOTS, PC_AIM_MODES } from '../data/balance.js';
import { GEAR_SLOTS } from '../data/armors.js';
import { recipeOf, findItem, equippedAt, canAfford, enhanceChance, enhanceCost, dismantleRefund, dismantleRunes, canEquip } from '../core/forgeLogic.js';
import {
  lockItem, socketRune, replaceRune, extractRune, extractAllRunes, mergeRune, bulkMergeRunes, dismantleItems, dismantleItem, equipItem, unequipItem, autoEquipItems,
} from '../core/commands.js';
import { THEME_VIEW, UI_VIEW, GRAPHICS, AMBIENT, cssColor } from './theme.js';
import { materialIcon, lootName } from './LootView.js';
import { formatDamage } from './numberFormat.js';
import { uiCss, spriteIcon, iconHtml, pictureHtml } from './assetLoader.js';
import { AmbientFx } from './AmbientFx.js';
import { ABYSS_CLASSES, CLASS_REQUIREMENT_NAMES } from '../data/abyssClasses.js';
import { ABYSS_UPGRADES, REBIRTH_LEVEL_CAP } from '../data/abyssBalance.js';
import { ABYSS_MAP } from '../data/abyssBalance.js';
import {
  HERO, autoEquipAbyss, expRequired, warpDepths, rebirthCheck, rebirthGain, classRequirementStatus, classGateStatus, canChangeClass, upgradeCost, pendingPerks,
  choosePerk, buyUpgrade, mergeGem, bulkMergeGems, rerollAbyssItem, socketGem, unsocketGem, unsocketAllGems, swapAbyssSockets, changeClass, rebirth,
  equipAbyssItem, unequipAbyssItem, dismantleAbyssItem, dismantleAbyssItems, toggleLockAbyssItem, equipAbyssPet, unequipAbyssPet, selectAbyssPreset,
} from '../core/abyss/abyssProfile.js';
import { weakAbyssGear, weakGear } from '../core/gearScore.js';
import { autoEquipPlan, gearSortOf, navAt, navStep, navWorn, nextGearSort } from '../core/gearSort.js';
import { ABYSS_EQUIP_SLOTS, ABYSS_EQUIP_TIERS } from '../data/abyssEquipment.js';
import { dismantleValue } from '../core/abyss/abyssEquipment.js';
import { statsHtml, perksHtml, petsHtml, rebirthChip, rebirthText, miniStatsHtml, elementMulHtml, petMiniHtml, petModal } from './abyssBoardHtml.js';
import { resourceInfo } from '../core/resourceInfo.js';
import { ItemModal, gridCell, helpButton, itemGrid, itemModalHtml, mergeResultHtml } from './itemModal.js';
import { MENU_UNLOCKS } from '../data/unlocks.js';
import { HELP, helpHtml } from './helpText.js';
import { itemPicture, rarityColor, pct, modsText, itemName } from './forgeHtml.js';
import { UNITS, slotsOf, slotItems, wornItem, keyOf, wearerName, stripHtml, dollPane, bagPane, gearModal, runeModal, mergeButton, runePopup } from './partyHtml.js';
import { wireOverlayDismiss, wirePopoverDismiss } from './overlayDismiss.js';
import { gemPic, gemSlot, tierColorOf, RUNEWORD_SPRITE } from './runeArt.js';
import { CardGuard } from './cardGuard.js';
import { SkillBoardUI } from './SkillBoardUI.js';
import { artifactIcon } from './monsterArt.js';
import { dropIcon, gradeOf, gradeTag } from './dropArt.js';
import { ARTIFACT_TOTAL, artifactBonus } from '../core/abyss/abyssPets.js';
import { ForgeRitualView } from './ForgeRitualView.js';
import { tabState } from '../core/sceneEntry.js';
import { tabHasNews } from '../core/unlocks.js';
import { dpsScreen } from './dpsBoardHtml.js';
import { mythicPickHtml, shardIcon, trialGotHtml, trialShopHtml } from './trialShopHtml.js';
import { TITLES, TRIAL_SHOP } from '../data/trialShop.js';
import { dropInfoHtml, mobInfoHtml, raidCard, raidHelpHtml, squadHtml, stageCard, stageHelpHtml } from './sortieHtml.js';
import { mythicInfoHtml, mythicPane } from './mythicHtml.js';
import { MYTHIC_WEAPONS, mythicDef } from '../data/mythic.js';
import { codexBonusHtml, missionHtml, rewardNotice } from './missionHtml.js';
import { gearCodexHtml, gearEntryHtml, monsterCodexHtml, monsterEntryHtml } from './codexHtml.js';
import { foldSave } from './saveFold.js';
import { audioPatch, audioSettingsHtml, creditsHtml, replayGuide, switchesHtml } from './settingsHtml.js';

const $ = (id) => document.getElementById(id);
const NOTICE_MS = 3200;
const COARSE = window.matchMedia('(pointer: coarse)');
const KIND_ORDER = ['region', 'byproduct', 'special'];
const ABYSS_TABS = [['go', '출격·특성'], ['board', '6소켓 보드'], ['equip', '장비'], ['pets', '펫·유물'], ['class', '전직·환생']];
const ABYSS_MODALS = { grow: '윤회 트리 · 펫·유물', class: '전직 · 환생' }; // 6F PC: 심연 판 오른쪽 위 버튼으로 여는 창
const GFX_DESC = {
  high: '모든 불꽃·파편과 배경 반짝임을 보여 줍니다',
  medium: '파편을 절반쯤 줄이고 배경 움직임을 옅게 합니다',
  low: '파편과 피해 숫자를 크게 줄이고 배경 움직임·빛 번짐을 끕니다 (오래된 휴대폰용)',
};

const AIM_TEXT = {
  facing: { name: '이동 방향 (기본)', desc: '마지막으로 움직인 쪽으로 공격합니다' },
  mouse: { name: '마우스 커서', desc: '마우스 커서 쪽으로 공격합니다' },
};

/** 탭 머리의 낮은 그림 배너 */
const banner = (key, title, sub, extra = '') => `<header class="banner" style="--bg:${uiCss(key)}"><div><h2>${title}</h2><p>${sub}</p></div>${extra}</header>`;
/**
 * 6D 판 하나: 제목과 아래 버튼 줄은 고정이고 가운데(body)만 스크롤된다.
 * @param key 스크롤 위치를 기억할 이름. 같은 이름이면 다시 그려도 보던 곳에 머문다
 */
const pane = ({ key, title = '', body, foot = '', cls = '', style = '' }) => `<section class="card pane ${cls}" ${style ? `style="${style}"` : ''}>${title ? `<h2>${title}</h2>` : ''}<div class="scroll" data-scroll="${key}">${body}</div>${foot ? `<div class="pane-foot">${foot}</div>` : ''}</section>`;
/** 6Z 심연 거점에서 딜 측정(심연 영웅)으로 가는 단추 */
const TROPHY = () => `<button type="button" class="trophy-btn" data-action="dps-open" data-mode="abyss" aria-label="딜 측정" title="30초 딜 측정">${iconHtml('dps_trophy', '🏆')}</button>`;
/** 단계별로 열리는 메뉴: 작은 탭 id → 메뉴 id (없으면 언제나 열려 있다) */
const MENU_OF = { raid: 'raid', dps: 'dps', runes: 'runes', mythic: 'mythic', codex: 'codex', board: 'abyssBoard', equip: 'abyssEquip', pets: 'abyssPets', class: 'abyssClass', grow: 'abyssPets', party: 'party', abyss: 'abyss' };
const segments = (action, entries, current) => `<div class="subtabs" role="group">${entries.map(([id, label]) => `<button type="button" data-action="${action}" data-view="${id}" class="${current === id ? 'on' : ''}" aria-pressed="${current === id}">${label}</button>`).join('')}</div>`;

/**
 * 베이스캠프 로비 화면 (HTML). 상태를 읽어 그리고, 버튼은 콜백으로 명령만 보낸다.
 * 6D: 한 화면에 고정된 3단 구조 (위 자원 바 · 가운데 판 · 아래 아이콘 독). 페이지는 스크롤되지 않고 판 안의 목록만 스크롤된다.
 * 탭: 원정 / 부대·장비(6L 페이퍼돌, 룬 합성, 도감) / 심연(MVP 5A 거점)
 */
export class LobbyView {
  constructor({
    onSortie, onRaid, onForge, onSfx, onToggleMute, onAudio, onExportSave, onImportSave, onSlot, onSwitch, onGuide, onAbyss, onAbyssSortie, onQuality, onMission, onAimMode, onSort, onDps, onCraft,
  }) {
    this.onDps = onDps; // 6Z 딜 측정 { start(mode), rename(name), board(mode, scope) }
    this.dps = { mode: 'expedition', scope: 'all', boards: {}, naming: false }; // boards: 받아 온 순위표 '부문:기간'
    this.onCraft = onCraft; // 6Z-1 신화 제작 (id) → { ok, event? }
    this.onAbyss = onAbyss; // 심연 거점 명령 → { ok, reason? }
    this.onAbyssSortie = onAbyssSortie;
    this.onQuality = onQuality;
    this.onAimMode = onAimMode;
    this.onSort = onSort; // 7E-3 가방 정렬 저장
    this.onMission = onMission;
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
    this.seenTabs = new Set(); // 이번 로비에서 들어가 본 탭 (새 메뉴 점을 뗀다)
    this.sortieView = 'stage';
    this.selectedRaid = null;
    this.party = { who: UNITS[0], slot: 'weapon' }; // 부대·장비 탭: 캐릭터, 칸 (가방은 이 칸의 장비만 보인다)
    this.hero = { who: HERO, slot: 'weapon' }; // 6X 심연 탭의 장비 화면에서 고른 칸
    this.partyView = 'doll'; // 'doll' 캐릭터·장비 | 'runes' 룬 합성 | 'codex' 도감
    // 6P 누른 것의 팝업: { kind: 'gear', key, index? } 장비 (index: 7E-3 가방에서의 자리. 없으면 낀 장비) | { kind: 'rune', key, index } 룬 묶음 | { kind: 'still' } 도움말·결과·아티팩트
    this.item = null;
    this.runePop = null; // 열린 룬 선택 팝업 { item, index }
    this.codexView = 'gear';
    this.missionTab = 'daily'; // 7E-2 미션/업적 창에서 보던 탭
    this.codexFilter = { kind: 'all', element: 'all', open: '' }; // open: 속성 줄을 펼쳤는지
    this.fx = new AmbientFx($('lobby-fx'));
    // 5B 핫픽스: 끌어 놓는 6소켓 보드 (선택 상태를 다시 그려도 유지한다)
    this.skillBoard = new SkillBoardUI({
      send: (command) => this.onAbyss(command),
      commands: { socket: socketGem, unsocket: unsocketGem, unsocketAll: unsocketAllGems, swap: swapAbyssSockets, merge: mergeGem, mergeAll: bulkMergeGems, preset: selectAbyssPreset },
      notify: (text, kind) => this._notice(text, kind),
      sound: (name) => onSfx?.(name),
    });
    this.onSfx = (name) => onSfx?.(name);
    this.onSortie = onSortie;
    this.onRaid = onRaid;
    this.onSlot = onSlot; // (action: 'save'|'load'|'delete'|'info', slot) → 결과
    this.onForge = onForge;
    this.onExportSave = onExportSave;
    this.onImportSave = onImportSave;
    // 체험형 대장간 (4.5B): 강화 버튼은 모루 창을 열고, 연출이 끝나야 명령을 보낸다
    this.ritual = new ForgeRitualView({ send: (command) => this._send(command), sfx: (name) => onSfx?.(name) });
    this.tab = 'sortie';
    this.selectedStage = null;
    this.model = null;

    this.root = $('lobby');
    this.itemModal = new ItemModal(this.root, {
      // 심연 창(윤회 트리·펫, 전직·환생) 안에서 연 팝업은 그 창 위에, 나머지는 룬 소켓 창 아래에 놓는다
      before: () => (this.abyssModal ? $('lobby-modal').nextSibling : $('lobby-modal')),
      onClose: () => { this.item = null; },
      onNav: (dir) => this._navItem(dir),
    });
    this.root.onclick = (e) => this._click(e);
    this.perkGuard = new CardGuard(); // 7E-3 회차 특성 카드의 오입력 방지
    this.root.style.setProperty('--lobby-bg', uiCss('bg_lobby'));
    for (const b of $('lobby-tabs').children) {
      const icon = iconHtml(b.dataset.icon);
      if (icon) b.querySelector('i').outerHTML = icon;
    }
    for (const id of ['lobby-mute', 'title-mute']) $(id).onclick = () => this.setAudio(onToggleMute());
    $('lobby-audio').onclick = (e) => {
      const patch = audioPatch(e.target, this.audio);
      if (patch) this.setAudio(onAudio(patch));
    };
    $('lobby-switches').onclick = (e) => {
      const el = e.target.closest('[data-switch]');
      if (el) el.setAttribute('aria-checked', String(onSwitch(el.dataset.switch)[el.dataset.switch]));
    };
    $('lobby-credits').onclick = (e) => {
      if (e.target.closest('[data-guide-replay]')) replayGuide(e.target.closest('[data-guide-replay]'), onGuide);
    };
    $('lobby-file').onchange = (e) => {
      e.stopPropagation();
      this._readFile(e.target.files?.[0]);
      e.target.value = '';
    };
  }

  /** 이 탭·작은 탭이 열렸는지 */
  _menuOpen(id) {
    return !MENU_OF[id] || this.model.menus.open.includes(MENU_OF[id]);
  }

  /** 열린 작은 탭만 남기고, 이번에 새로 열린 것에는 점을 단다. 하나뿐이면 탭 줄을 그리지 않는다 */
  _openTabs(entries) {
    const open = entries.filter(([id]) => this._menuOpen(id));
    return open.length > 1 ? open.map(([id, label]) => [id, `${label}${this.model.menus.fresh.includes(MENU_OF[id]) ? '<i class="dot"></i>' : ''}`]) : [];
  }

  /** 잠긴 메뉴를 눌렀을 때의 안내 */
  _lockedNotice(id) {
    const m = MENU_UNLOCKS.find((x) => x.id === MENU_OF[id]);
    this._notice(m.clear ? `${m.clear}스테이지를 깨면 열립니다` : '심연을 탐사하면 열립니다', '');
  }

  /** 지금 화면의 장비 주인과 고른 칸: 심연 탭이면 심연 영웅, 아니면 고른 원정 병종 */
  get wearer() {
    return this.tab === 'abyss' ? this.hero : this.party;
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
    this.perkGuard.destroy(); // window에 단 리스너를 떼지 않으면 로비 화면이 오갈 때마다 메모리에 남는다
    this._closeModal();
    this.wideQuery.onchange = null;
    $('lobby-settings').hidden = true;
    $('lobby-confirm').hidden = true;
    $('lobby-res-all').hidden = true;
  }

  /** 소리 설정이 바뀔 때마다: 상단 스피커(전체 음소거)와 설정 창을 함께 맞춘다. 배경음·효과음이 둘 다 꺼져도 음소거로 보인다 */
  setAudio(audio) {
    this.audio = audio;
    const muted = audio.muted || (!audio.bgmOn && !audio.sfxOn);
    const focused = document.activeElement?.closest?.('#lobby-audio [data-audio]');
    $('lobby-audio').innerHTML = audioSettingsHtml(audio);
    if (focused) $('lobby-audio').querySelector(`${focused.dataset.volume === undefined ? '.dot-switch' : focused.textContent === '+' ? '.vol-btn:last-child' : '.vol-btn'}[data-audio="${focused.dataset.audio}"]`)?.focus();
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
    // 다른 세이브를 불러와 보던 메뉴가 잠겼으면 처음 화면으로
    if (!this._menuOpen(this.tab)) this.tab = 'sortie';
    if (!this._menuOpen(this.sortieView)) this.sortieView = 'stage';
    if (!this._menuOpen(this.partyView)) this.partyView = 'doll';
    if (!this._menuOpen(this.abyssView)) this.abyssView = 'go';
    this._renderBar();
    for (const button of this.root.querySelectorAll('[data-tab]')) {
      const on = button.dataset.tab === this.tab;
      button.classList.toggle('on', on);
      button.setAttribute('aria-selected', String(on));
      const open = this._menuOpen(button.dataset.tab);
      const { clear } = MENU_UNLOCKS.find((m) => m.id === button.dataset.tab) ?? {};
      button.classList.toggle('locked', !open);
      button.querySelector('b').dataset.lock = open ? '' : `${clear}스테이지 클리어`;
      if (on) this.seenTabs.add(button.dataset.tab);
      button.classList.toggle('fresh', !this.seenTabs.has(button.dataset.tab) && tabHasNews(button.dataset.tab, model.menus.fresh));
    }
    for (const panel of this.root.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== this.tab;
    const panel = this.root.querySelector(`[data-panel="${this.tab}"]`);
    // 휴대폰은 본문 전체가 한 번에 밀린다: 화면마다 보던 높이를 따로 기억한다
    const body = $('lobby-body');
    if (this.pageKey) this.scrolls[this.pageKey] = [body.scrollTop, 0];
    this.pageKey = `page-${this.tab}-${{ sortie: this.sortieView, party: this.partyView, abyss: this.abyssView }[this.tab]}`;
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
    this.perkGuard.sync(panel.querySelector('.perk-cards'));
    this._renderModal();
    this._renderItem();
    for (const el of this.root.querySelectorAll('[data-scroll]')) this._restoreScroll(el);
    [body.scrollTop] = this.scrolls[this.pageKey] ?? [0];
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
    const { materials, progress, abyss, forge, ready } = this.model;
    const waiting = ready.daily.length + ready.achievement.length;
    const quest = document.querySelector('#lobby .bar-buttons [data-action=missions]');
    quest.hidden = !this.model.menus.open.includes('missions');
    quest.innerHTML = `${iconHtml('hud_quest', '📜')}${waiting ? '<i class="dot"></i>' : ''}`;
    quest.setAttribute('aria-label', waiting ? `미션과 업적, 받을 보상 ${waiting}개` : '미션과 업적');
    const all = Object.values(MATERIALS).sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
    const total = all.reduce((n, m) => n + (materials[m.id] ?? 0), 0);
    const depth = Math.max(abyss.classProgress.maxDepth, abyss.bestDepth);
    const chip = (id, icon, name, value, action = 'res-use') => `<li><button type="button" class="res ${id}" data-action="${action}" data-id="${id}" title="${name}" aria-label="${name} ${value}">${icon}<b>${value}</b></button></li>`;
    const cell = (cls, id, icon, name, n) => `<li class="${cls}${n ? '' : ' none'}"><button type="button" data-action="res-use" data-id="${id}" aria-label="${name} ${n}">${icon}${gradeTag(gradeOf({ id, kind: CURRENCY_GRADES[id] ? id : undefined }))}<span>${name}</span><b>${formatDamage(n)}</b></button></li>`;
    const abyssOpen = this._menuOpen('abyss');
    $('lobby-res').innerHTML = [
      chip('stage', iconHtml('icon_nav_expedition', '⚔'), '최고 스테이지', progress.best),
      abyssOpen && chip('depth', iconHtml('icon_nav_abyss', '◈'), '심연 최고 깊이', `${depth}m`),
      abyssOpen && chip('essence', dropIcon({ kind: 'essence' }), '심연의 정수', formatDamage(abyss.essence)),
      this._menuOpen('pets') && chip('rebirthEssence', dropIcon({ kind: 'rebirthEssence' }), '윤회의 정수', formatDamage(abyss.rebirthEssence)),
      chip('materials', materialIcon('rockShard'), '재료 전체 보기', formatDamage(total), 'res-open'),
      chip('runes', dropIcon({ kind: 'rune' }), '룬 전체 보기', formatDamage(forge.runes.length), 'res-open'),
      abyssOpen && chip('ticket', dropIcon({ kind: 'ticket' }), '심연 영웅 소환권', abyss.expeditionSummonCharges),
    ].filter(Boolean).join('');
    $('lobby-res-all').querySelector('ul').innerHTML = [
      cell('essence', 'essence', dropIcon({ kind: 'essence' }), '심연의 정수', abyss.essence),
      cell('rebirth', 'rebirthEssence', dropIcon({ kind: 'rebirthEssence' }), '윤회의 정수', abyss.rebirthEssence),
      cell('ticket', 'ticket', dropIcon({ kind: 'ticket' }), '영웅 소환권', abyss.expeditionSummonCharges),
      cell('trial', 'trialShard', shardIcon(), '시련의 조각', this.model.dps.trialShards),
      ...all.map((m) => cell(m.kind, m.id, materialIcon(m.id), m.name, materials[m.id] ?? 0)),
      ...Object.values(RUNES).map((r) => cell('rune', r.id, materialIcon(r.id), r.name, forge.runes.filter((x) => x.id === r.id).length)),
    ].join('');
  }

  /** 6X 자원 하나의 보유량 · 사용처 태그 · 주요 획득처 팝업. 주머니(재료·룬)에서는 종류별 목록으로 이어진다 */
  _resourceHtml(id) {
    const info = resourceInfo(id);
    if (!info) return '';
    const { materials, progress, abyss, forge } = this.model;
    const amount = {
      stage: progress.best, depth: `${Math.max(abyss.classProgress.maxDepth, abyss.bestDepth)}m`, essence: abyss.essence, rebirthEssence: abyss.rebirthEssence, ticket: abyss.expeditionSummonCharges, trialShard: this.model.dps.trialShards,
    }[id] ?? (RUNES[id] ? forge.runes.filter((r) => r.id === id).length : materials[id] ?? 0);
    const icon = {
      stage: () => iconHtml('icon_nav_expedition', '⚔'), depth: () => iconHtml('icon_nav_abyss', '◈'), essence: () => dropIcon({ kind: 'essence' }),
      rebirthEssence: () => dropIcon({ kind: 'rebirthEssence' }), ticket: () => dropIcon({ kind: 'ticket' }), trialShard: shardIcon,
    }[id]?.() ?? materialIcon(id);
    const grade = gradeOf({ id, kind: CURRENCY_GRADES[id] ? id : undefined });
    return `<div class="im-ribbon">${grade ? gradeTag(grade) : ''}<b>${info.name}</b></div><div class="im-body res-use"><p class="ru-have">${icon}<span>보유</span><b>${typeof amount === 'number' ? amount.toLocaleString() : amount}</b></p>
      <div class="ru-row"><small>사용처</small><p>${info.uses.map((t) => `<em>${t}</em>`).join('')}</p></div>
      <div class="ru-row"><small>획득처</small><ul>${info.from.map((t) => `<li>${t}</li>`).join('')}</ul></div></div>`;
  }

  // ── 1) 원정 출격 ─────────────────────────────────────

  /** 원정 아티팩트 목록 팝업. 칸을 누르면 하나씩 자세히 */
  _artifactsHtml() {
    const { list } = artifactBonus(this.model.abyss.pets.captured);
    const cells = list.map((x) => gridCell({ data: { action: 'artifact', id: x.id }, picture: artifactIcon(x.id), label: `${x.name} Lv.${x.level}`, lv: `Lv${x.level}` }));
    return `<div class="im-ribbon"><em>${list.length}/${ARTIFACT_TOTAL}</em><b>원정 아티팩트</b></div><div class="im-body">${itemGrid(cells, '심연 몬스터나 보스를 포획하면 생깁니다')}${HELP.ticket[1].map((t) => `<p class="im-help">${t}</p>`).join('')}</div>`;
  }

  /** 아티팩트 하나의 팝업 */
  _artifactHtml(id) {
    const x = artifactBonus(this.model.abyss.pets.captured).list.find((v) => v.id === id);
    return itemModalHtml({ rank: `Lv.${x.level}`, name: x.name, tier: x.seal ? '#ffc93f' : '#5fffd0', art: artifactIcon(id), left: `<span class="im-tag">${x.seal ? '보스 인장' : '원정'}</span>`, main: ['효과', x.desc] });
  }

  _sortie() {
    const raid = this.sortieView === 'raid';
    const { progress } = this.model;
    if (this.sortieView === 'dps') this._loadBoard();
    const { next } = this.model.menus;
    const tabs = this._openTabs([['stage', '스테이지'], ['raid', '토벌전'], ['dps', '딜 측정']]);
    return `${banner('banner_expedition', '원정', next ? `${next.clear}스테이지 → ${next.name}` : `최고 스테이지 ${progress.best}`,
      tabs.length ? segments('sortie-view', tabs, this.sortieView) : '')}
    <div class="split sortie${this.sortieView === 'dps' ? ' dps' : ''}">${this.sortieView === 'dps' ? dpsScreen(this.model, this.dps) : raid ? this._raids() : this._stages()}</div>`;
  }

  /** 병종 네 명의 장비 줄과 원정 아티팩트. 스테이지·토벌전 상세가 같이 쓴다 */
  _sortieGear() {
    if (!this._menuOpen('party')) return '';
    if (!this._menuOpen('abyss')) return squadHtml(this.model);
    const list = artifactBonus(this.model.abyss.pets.captured).list;
    return `${squadHtml(this.model)}<button type="button" class="art-chip" data-action="artifacts">${list.length ? list.slice(0, 5).map((x) => artifactIcon(x.id)).join('') : ''}<b>아티팩트 ${list.length}/${ARTIFACT_TOTAL}</b><span>${dropIcon({ kind: 'ticket' })}${this.model.abyss.expeditionSummonCharges}</span></button>`;
  }

  _stages() {
    const { progress } = this.model;
    const chosen = this._chosenStage();
    const info = stageInfo(chosen);
    const accent = cssColor(THEME_VIEW[info.theme.id].accent);
    const stages = Array.from({ length: progress.best }, (_, i) => i + 1).map((n) => {
      const s = stageInfo(n);
      return `<button type="button" data-action="stage" data-stage="${n}" class="${n === chosen ? 'on' : ''}" style="--accent:${cssColor(THEME_VIEW[s.theme.id].accent)}" aria-label="스테이지 ${n} ${s.theme.name}${s.bosses.length ? ' 보스' : ''}">`
        + `<b>${n}</b><small>${s.theme.name}</small>${s.bosses.length ? '<em class="boss-tag">BOSS</em>' : ''}</button>`;
    }).join('');
    const card = stageCard(this.model, info);
    return pane({ key: 'stages', cls: 'list', body: `<div class="stage-grid">${stages}</div>` })
      + pane({
        key: 'stage-detail', cls: 'detail stage-detail', style: `--accent:${accent}`, title: card.title, body: `${card.body}${this._sortieGear()}`,
        foot: `<button type="button" class="primary big" data-action="sortie" data-stage="${chosen}">스테이지 ${chosen} 출격</button>`,
      });
  }

  /** 순위표를 (처음 한 번) 받아 온다. 오면 다시 그린다 */
  async _loadBoard() {
    const { mode, scope, boards } = this.dps;
    const key = `${mode}:${scope}`;
    if (key in boards) return;
    boards[key] = null;
    boards[key] = await this.onDps.board(mode, scope);
    if (this.root.hidden || this.tab !== 'sortie' || this.sortieView !== 'dps') return;
    this.render(this.model);
    // 내 줄이 보이게 순위표만 굴린다
    const me = this.root.querySelector('.dps-ranks .me');
    if (me) me.parentElement.scrollTop += me.getBoundingClientRect().bottom - me.parentElement.getBoundingClientRect().bottom + me.parentElement.clientHeight / 2 - me.offsetHeight / 2;
  }

  /** 6Z 딜 측정 화면을 연다 (심연 거점의 트로피 단추, 측정이 끝난 뒤) */
  openDps(mode) {
    Object.assign(this.dps, { mode, boards: {}, naming: false });
    this.sortieView = 'dps';
    this.tab = 'sortie';
  }

  _chosenStage() {
    const { progress } = this.model;
    return Math.min(progress.best, this.selectedStage ?? progress.current);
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
    return pane({ key: 'raids', cls: 'list', title: '보스 토벌전', body: `<div class="rows">${rows}</div>` })
      + pane({
        key: `raid-${r.id}`, cls: 'detail', title: `<b>${r.name}</b><button type="button" class="q-btn" data-action="raid-help" data-raid="${r.id}" aria-label="토벌전 정보" title="토벌전 정보">?</button>`,
        body: `${raidCard(r, unlocked)}${this._sortieGear()}`,
        foot: `<button type="button" class="primary big" data-action="raid" data-raid="${r.id}" ${unlocked ? '' : 'disabled'}>${unlocked ? '토벌 출격' : `잠김 · ${r.unlockStage}스테이지 클리어 필요`}</button>`,
      });
  }

  // ── 2) 부대 · 장비 (6L): 캐릭터 페이퍼돌 · 룬 3합성 · 도감 ─────

  _party() {
    const merges = planBulkMerge(this.model.forge.runes).merges;
    const views = this._openTabs([['doll', '캐릭터 · 장비'], ['runes', `룬 합성${merges ? ` <em class="ready-dot">${merges}</em>` : ''}`], ['mythic', '신화 제작'], ['codex', '도감']]);
    const tabs = views.length ? segments('party-view', views, this.partyView) : '';
    if (this.partyView === 'runes') return `${tabs}${this._runes(merges)}`;
    if (this.partyView === 'mythic') return `${tabs}${mythicPane(this.model)}`;
    if (this.partyView === 'codex') return `${tabs}${this._codex()}`;
    const { model } = this;
    const { who, slot } = this.party;
    return `${tabs}<div class="party with-strip">${stripHtml(model, who)}${dollPane(model, who, slot)}${bagPane(model, who, slot, slotItems(model, who, slot))}</div>`;
  }

  /** 6X 심연 영웅의 페이퍼돌·장착 칸·스탯과 가방. 부대·장비 탭과 같은 조각을 쓴다 */
  _heroGear() {
    const { who, slot } = this.hero;
    return `${dollPane(this.model, who, slot)}${bagPane(this.model, who, slot, slotItems(this.model, who, slot))}`;
  }

  // ── 6P 누른 것의 팝업 ─────────────────────────────────

  _openItem(item) {
    this.item = item;
    this._renderItem();
  }

  /** 열린 팝업을 지금 상태로 다시 그린다. 그 물건이 사라졌으면(분해·합성) 닫는다 */
  _renderItem() {
    if (!this.item || this.item.kind === 'still') return;
    // 7E-3 목록에서 연 것은 그 자리를 따라간다: 분해·합성으로 사라졌으면 같은 자리의 다음 것을, 방금 꼈으면 낀 것을 그대로 보인다
    let nav = null;
    if (this.item.index !== undefined) {
      const keys = this._navKeys(this.item.kind);
      nav = (this.item.worn && navWorn(keys, this.item.key, this.item.index)) || navAt(keys, this.item.key, this.item.index);
      if (nav) Object.assign(this.item, { key: nav.key, index: nav.index, worn: !!nav.worn });
    }
    const html = (this.item.index === undefined || nav) && this._itemHtml(this.item);
    if (html) this.itemModal.show(html, { nav });
    else this.itemModal.close();
  }

  /** 7E-3 팝업이 넘길 목록: 지금 화면에 놓인 순서 그대로 */
  _navKeys(kind) {
    if (kind === 'rune') return this._runeStacks().map((s) => s.key);
    const { who, slot } = this.wearer;
    return kind === 'gear' ? slotItems(this.model, who, slot).map((it) => keyOf(who, slot, it)) : [];
  }

  /** ◀ ▶ */
  _navItem(dir) {
    if (this.item?.index === undefined) return;
    const nav = navStep(this._navKeys(this.item.kind), this.item.index, dir, this.item.worn);
    if (!nav) return;
    this.onSfx('click');
    this._openItem({ kind: this.item.kind, key: nav.key, index: nav.index });
  }

  /** 목록에서 누른 것을 연다 */
  _openListed(kind, key) {
    this._openItem({ kind, key, index: Math.max(0, this._navKeys(kind).indexOf(key)) });
  }

  _itemHtml({ kind, key }) {
    const { model } = this;
    if (kind === 'rune') {
      const stack = this._runeStacks().find((s) => s.key === key);
      return stack && runeModal(stack, model.forge.runes);
    }
    if (kind === 'pet') return petModal(model.abyss, key);
    const { who, slot } = this.wearer;
    const worn = wornItem(model, who, slot);
    const it = worn && keyOf(who, slot, worn) === key ? worn : slotItems(model, who, slot).find((x) => keyOf(who, slot, x) === key);
    return it && gearModal(model, who, slot, it);
  }

  /** 상태와 상관없는 팝업 (도움말, 합성 결과, 아티팩트, 자원 안내) */
  _openStill(html) {
    this.item = { kind: 'still' };
    this.itemModal.show(html);
  }

  _bulkMerge(what) {
    const gems = what === 'gems';
    const result = gems ? this._abyssSend(bulkMergeGems()) : this._send(bulkMergeRunes());
    if (!result.ok) return;
    if (this.runePop) { // 룬 선택 팝업 위에는 창을 더 얹지 않는다
      this._notice(`${result.event.merges}번 합성했습니다`, 'great');
      return;
    }
    this._openStill(mergeResultHtml(gems ? '젬' : '룬', gems ? result.merged : result.event, (g) => gemSlot(g.id, { tier: g.tier, level: g.level })));
    if (gems) this.onSfx('rareSummon');
  }

  /** 칸을 누르면 그 칸으로 가방을 거르고, 낀 장비가 있으면 팝업도 연다 */
  _pickWorn(slot) {
    const { who } = this.wearer;
    const worn = wornItem(this.model, who, slot);
    this.item = worn && { kind: 'gear', key: keyOf(who, slot, worn) };
  }

  /** 보던 것을 분해하면 가방에서 빠진다: 팝업은 열어 둔 채 같은 자리의 다음 장비를 보인다 (남은 것이 없으면 닫힌다) */
  _leaveItem() {
    if (this.item?.index === undefined) this.itemModal.close();
    else Object.assign(this.item, { key: null, worn: false });
  }

  /** 보던 것을 끼면 낀 것을 계속 보인다: 이어서 [강화]를 눌렀을 때 옆 장비가 강화되지 않게 */
  _wearItem() {
    if (this.item?.index === undefined) this.itemModal.close();
    else this.item.worn = true;
  }

  /** 7E-3 [자동 장착]: 원정은 고른 병종의 3칸, 심연은 영웅의 4칸 */
  _autoEquip() {
    const { who } = this.wearer;
    const plan = autoEquipPlan(this.model, who);
    const result = who === HERO ? this.onAbyss(autoEquipAbyss(plan.map((p) => p.item.uid))) : this.onForge(autoEquipItems(who, plan.map((p) => p.item.id)));
    if (!result.ok) return this._notice(result.reason, result.code === 'best' ? '' : 'error');
    if (who === HERO) this._notice(`자동 장착: ${plan.map((p) => ABYSS_EQUIP_SLOTS[p.slot].name).join('·')} 교체`, 'great');
    return result;
  }

  /** 장비 하나의 팝업을 연다 (강화 창을 닫거나 룬 회수로 돌아올 때도 같은 장비가 보이게) */
  _focusItem(itemId) {
    const item = findItem(this.model.forge, itemId);
    if (!item) return;
    const { slot } = recipeOf(item);
    const { wearer } = this;
    if (!canEquip(item, wearer.who, slot)) wearer.who = equippedAt(this.model.forge, itemId)?.classId ?? recipeOf(item).frame ?? wearer.who;
    wearer.slot = slot;
    const at = this._navKeys('gear').indexOf(itemId);
    this.item = { kind: 'gear', key: itemId, ...(at >= 0 ? { index: at } : {}) };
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
    const tabs = segments('codex-view', [['gear', '획득 도감'], ['runeword', '히든 룬워드'], ['monster', '몬스터'], ['journal', '탐사 일지']], this.codexView);
    const views = {
      gear: () => gearCodexHtml(this.model, this.codexFilter), runeword: () => this._codexRunewords(), monster: () => monsterCodexHtml(this.model), journal: () => this._codexJournal(),
    };
    return `${codexBonusHtml(this.model.codex)}${tabs}${views[this.codexView]()}`;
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
      return `<li class="${got ? 'found' : 'unknown'}">${thumb('obj_village_campfire', got)}<div><b>${got ? v.name : '???'}</b><small${got ? '' : ' class="muted"'}>${got ? VILLAGE_STORY[v.id].note : '지도 가장자리 어딘가, 금 간 벽 너머에 있다고 한다'}</small></div></li>`;
    });
    const count = (list, ids) => ids.filter((id) => list.includes(id)).length;
    return pane({
      key: 'codex-journal', cls: 'full', body: `<h3>숨겨진 마을 ${count(discoveredVillages, VILLAGE_IDS)}/${VILLAGE_IDS.length}</h3><ul class="codex journal">${towns.join('')}</ul>
        <h3>고대 석판 ${count(storyLogs, LORE_IDS)}/${LORE_IDS.length}</h3><ul class="codex journal">${logs.join('')}</ul>`,
    });
  }

  // ── 심연 탐사 거점 (MVP 5A) ─────────────────────────────

  _abyss() {
    if (this.wide) return this._abyssWide();
    const a = this.model.abyss;
    const cls = ABYSS_CLASSES[a.currentClass];
    const need = expRequired(a.level);
    const tabs = this._openTabs(ABYSS_TABS).map(([id, name]) => `<button type="button" data-action="abyss-view" data-view="${id}" class="${this.abyssView === id ? 'on' : ''}" aria-pressed="${this.abyssView === id}">${name}${id === 'go' && pendingPerks(a).length ? ` <em>${pendingPerks(a).length}</em>` : ''}</button>`).join('');
    const views = {
      go: () => pane({
        key: 'abyss-go', cls: 'list abyss-go', style: `--bg:${uiCss('banner_abyss')}`,
        title: `${spriteIcon('abyssClass', cls.id, 'big')}<b>Lv ${a.level} ${cls.name}</b><span>${a.classProgress.maxDepth}m · 환생 ${a.rebirthCount}회</span>${helpButton('sortie')}`,
        body: `<span class="bar exp" title="경험치 ${a.exp} / ${need}"><i style="width:${(a.exp / need) * 100}%"></i></span>
          ${rebirthChip(a)}${this._warpLine(a)}`,
        foot: `<div class="go-row"><button type="button" class="primary big" data-action="abyss-sortie">심연 출격</button>${this._menuOpen('dps') ? TROPHY() : ''}</div>`,
      }) + pane({ key: 'abyss-grow', cls: 'detail abyss-stats', title: '회차 특성 · 스탯 · 윤회 트리', body: `${perksHtml(a)}<h3>기초 스탯 ${helpButton('stats')}</h3>${statsHtml(a)}<h3>윤회 트리 <small>◈${a.rebirthEssence}</small>${helpButton('tree')}</h3>${this._abyssUpgrades(a)}` }),
      board: () => '<section class="card pane full board-pane"><div class="sb-host"></div></section>',
      equip: () => `<div class="party">${this._heroGear()}</div>`,
      pets: () => pane({ key: 'abyss-pets', cls: 'full abyss-pets', body: petsHtml(a) }),
      class: () => `${this._abyssClasses(a)}${this._abyssRebirth(a)}`,
    };
    return `${this.abyssView === 'equip' ? '' : miniStatsHtml(a)}${tabs ? `<div class="subtabs abyss-tabs" role="group">${tabs}</div>` : ''}
      <div class="split abyss-hub" data-view="${this.abyssView}">${views[this.abyssView]()}</div>`;
  }

  _saveDpsName() {
    const r = this.onDps.rename($('dps-name').value);
    if (!r.ok) return this._notice(r.reason, 'error');
    Object.assign(this.dps, { naming: false, boards: {} });
    return this.render({ ...this.model, dps: r.saved });
  }

  /** 6Z-2 시련 교환소 팝업 */
  openTrialShop() {
    this._openStill(trialShopHtml(this.model));
  }

  /** 7E-2 [미션/업적] 창. 탭을 바꾸면 목록을 처음부터 보인다 */
  openMissions(tab = this.missionTab) {
    const moved = tab !== this.missionTab;
    this.missionTab = tab;
    this._openStill(missionHtml(this.model, tab));
    if (moved) this.itemModal.el.querySelector('.trial-scroll').scrollTop = 0;
  }

  /** 신화 상자는 먼저 고르고, 비싼 것은 한 번 묻고 산다 */
  _askTrial(id, pick = null) {
    const item = TRIAL_SHOP[id];
    if (item.give.type === 'mythic' && !pick) return this._openStill(mythicPickHtml());
    const buy = () => {
      const r = this.onDps.buy(id, pick);
      if (!r.ok) return this._notice(r.reason, 'error');
      if (pick) {
        this._openStill(mythicInfoHtml(this.model, pick, { born: '✦ 신화 장비 획득 ✦' }));
        return this._notice(`✦ 신화 장비 [${mythicDef(pick).name}] 획득 ✦`, 'mythic');
      }
      if (item.give.type === 'title') {
        this.dps.boards = {};
        this.render(this.model);
      }
      return this._openStill(trialGotHtml(id, r.got));
    };
    if (item.limit.per === 'week') return buy();
    const what = pick ? mythicDef(pick).name : TITLES[item.give.id].name;
    return this._confirm(`${what}`, `시련의 조각 ${item.price}개를 씁니다. ${pick ? '이번 달에는 다시 살 수 없습니다.' : '산 칭호는 계속 남습니다.'}`, [['ok', '교환', buy]]);
  }

  /** 6Y 열린 차원문 한 줄. 이동은 출격한 뒤 0m 캠프의 차원문에서 한다 */
  _warpLine(a) {
    const open = warpDepths(a);
    const text = open.length ? `${open.length > 1 ? `${open[0]}m ~ ` : ''}${open.at(-1)}m <small>${open.length}곳</small>` : `<small>${ABYSS_MAP.bossEvery}m 돌파 시 첫 차원문</small>`;
    return `<p class="warp-line">${pictureHtml('hud_portal', '◎')}<span>차원문</span><b>${text}</b></p>`;
  }

  /** 6F PC 한 화면: 영웅·스탯·출격 | 장착 3칸·가방 | 6소켓 보드·젬. 전직·환생과 윤회 트리·펫은 창으로 연다 */
  _abyssWide() {
    const a = this.model.abyss;
    const cls = ABYSS_CLASSES[a.currentClass];
    const need = expRequired(a.level);
    const buttons = Object.entries(ABYSS_MODALS).filter(([id]) => this._menuOpen(id)).map(([id, name]) => `<button type="button" class="aux" data-action="abyss-modal" data-id="${id}">${name}</button>`).join('');
    return `<header class="abyss-head"><h2>심연 탐사</h2><p>최고 ${Math.max(a.classProgress.maxDepth, a.bestDepth)}m · 환생 ${a.rebirthCount}회 · 정수 <b class="gold">◆${formatDamage(a.essence)}</b> · 윤회의 정수 <b class="rebirth">◈${formatDamage(a.rebirthEssence)}</b></p>${buttons}</header>
      <div class="split abyss3">
      ${pane({
        key: 'abyss-hero', cls: 'list abyss-hero', style: `--bg:${uiCss('banner_abyss')}`,
        title: `<span class="hero-face">${spriteIcon('abyssClass', cls.id, 'huge')}</span><span class="hero-name"><b>${cls.name}</b><small>Lv.${a.level} · EXP ${a.exp}/${need}</small><span class="bar exp"><i style="width:${(a.exp / need) * 100}%"></i></span></span>`,
        body: `${rebirthChip(a)}${pendingPerks(a).length ? perksHtml(a) : ''}${statsHtml(a)}${pendingPerks(a).length ? '' : perksHtml(a)}<h3>속성 배율</h3>${elementMulHtml(a)}<h3>동행 펫</h3>${petMiniHtml(a)}`,
        foot: `${this._warpLine(a)}<div class="go-row"><button type="button" class="primary big" data-action="abyss-sortie">심연 출격</button>${this._menuOpen('dps') ? TROPHY() : ''}</div>`,
      })}
      <section class="col">${this._heroGear()}</section>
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
      grow: () => `${pane({ key: 'modal-up', cls: 'list', title: `<b>윤회 트리</b><span>◈${a.rebirthEssence}</span>${helpButton('tree')}`, body: this._abyssUpgrades(a) })}${pane({ key: 'modal-pets', cls: 'detail abyss-pets', title: '펫 · 유물', body: petsHtml(a) })}`,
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
      // 화면에 없던 조건(전직 레벨, 1차 직업은 하나만)도 줄로 보여 준다. 그래야 줄이 모두 초록일 때만 [전직]이 켜진다
      const gates = current ? '' : classGateStatus(a, c.id).map((g) => `<li class="${g.done ? 'have' : 'lack'}">${g.key === 'level' ? `레벨 ${g.have}/${g.need}` : g.done ? '전직 가능한 상태' : '환생에서 [전직 초기화] 필요'}</li>`).join('');
      const reqs = status.rows.map((r) => `<li class="${r.done ? 'have' : 'lack'}">${CLASS_REQUIREMENT_NAMES[r.key]} ${r.have}/${r.need}</li>`).join('');
      return `<article class="class-card${current ? ' on' : ''}${secret ? ' secret' : ''}">
        <h3>${secret ? '??? (숨은 직업)' : `${spriteIcon('abyssClass', c.id, 'big')}${c.name}`}</h3>
        <p class="small">${secret ? '조건을 채우면 드러납니다' : c.desc}</p>
        <ul class="reqs">${reqs}${gates}</ul>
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
      body: `${rebirthChip(a, { preview: true })}<p>${check.ok ? '지금 환생하면' : '지금까지 모인 양은'} 윤회의 정수 <b class="rebirth">◈${g.total}</b></p>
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
    ], { chip: `${a.rebirthCount ? `<small>지금</small><b>${rebirthText(a.rebirthCount)}</b>` : ''}<small>환생하면</small><b class="up">${rebirthText(a.rebirthCount + 1)}</b>` });
  }

  // ── 입력 ─────────────────────────────────────────────

  _click(e) {
    const el = e.target.closest('[data-action], [data-tab]');
    if (el?.dataset.action !== 'res-open' && !e.target.closest('#lobby-res-all')) $('lobby-res-all').hidden = true;
    if (!el || el.disabled) return undefined;
    if (el.dataset.tab) {
      if (!this._menuOpen(el.dataset.tab)) return this._lockedNotice(el.dataset.tab);
      Object.assign(this, tabState(this, el.dataset.tab)); // 딜 측정 화면은 탭을 옮기면 닫힌다
      this.dps.naming = false;
      return this.render(this.model);
    }
    const d = el.dataset;
    const item = d.item ? Number(d.item) : null;
    switch (d.action) {
      case 'stage':
        this.selectedStage = Number(d.stage);
        $('lobby-body').scrollTop = 0; // 휴대폰: 고른 스테이지의 상세가 위에 있다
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
        $('lobby-body').scrollTop = 0;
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
        this.wearer.slot = d.id;
        this._pickWorn(d.id);
        return this.render(this.model);
      case 'party-tab':
        this.wearer.slot = d.id;
        return this.render(this.model);
      case 'party-pick':
        return this._openListed('gear', Number(d.key));
      case 'party-on':
        this._wearItem();
        return this._send(equipItem(this.wearer.who, item));
      case 'gear-sort':
        this.onSort(nextGearSort(gearSortOf(this.model)));
        return this.render(this.model);
      case 'auto-equip':
        return this._autoEquip();
      case 'party-off':
        this.itemModal.close();
        return this._send(unequipItem(this.wearer.who, d.slot));
      case 'party-board':
        this.itemModal.close();
        if (!this._menuOpen('board')) return this._lockedNotice('board');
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
      case 'res-use':
        return this._openStill(this._resourceHtml(d.id));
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
        if (d.group === 'element') this.codexFilter.open = '';
        return this.render(this.model);
      case 'codex-open':
        return this._openStill((d.kind === 'monster' ? monsterEntryHtml : gearEntryHtml)(this.model, d.id));
      case 'stage-help':
        return this._openStill(stageHelpHtml(stageInfo(this._chosenStage())));
      case 'raid-help':
        return this._openStill(raidHelpHtml(RAIDS[d.raid]));
      case 'mob-info':
        return this._openStill(mobInfoHtml(d.id, d.kind, stageInfo(this._chosenStage())));
      case 'drop-info':
        return this._openStill(dropInfoHtml(d.id, stageInfo(this._chosenStage()), d.raid ?? null));
      case 'goto-party':
        this.tab = 'party';
        this.partyView = 'doll';
        this.party.who = d.id;
        return this.render(this.model);
      case 'artifacts':
        return this._openStill(this._artifactsHtml());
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
      case 'rune-stack':
        return this._openListed('rune', d.rune);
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
      case 'forge-lock':
        return this._send(lockItem(item, !findItem(this.model.forge, item).locked));
      case 'mythic-info':
        return this._openStill(mythicInfoHtml(this.model, d.id));
      case 'mythic-craft':
        return this._askCraft(d.id);
      case 'mythic-goto':
        return this._gotoMythic(d.id);
      case 'bulk-open':
        return this._askBulk();
      case 'bulk-abyss':
        return this._askBulkAbyss();
      case 'enhance':
        return this._openEnhance(item);
      case 'extract':
        return this._send(extractRune(item, Number(d.index)));
      case 'extract-all':
        return this._send(extractAllRunes(item));
      case 'dismantle':
        return this._askDismantle(item);
      case 'settings':
        return this.openSettings();
      case 'settings-close':
        $('lobby-settings').hidden = true;
        return undefined;
      case 'save-fold':
        return foldSave('lobby-save-fold', $('lobby-save-fold').hidden);
      case 'save-export':
        return this._exportSave();
      case 'save-import':
        return this._importSave();
      case 'dps-open':
        this.openDps(d.mode);
        return this.render(this.model);
      case 'dps-mode':
        this.dps.mode = d.view;
        return this.render(this.model);
      case 'dps-scope':
        this.dps.scope = d.view;
        return this.render(this.model);
      case 'dps-start':
        return this.onDps.start(this.dps.mode);
      case 'dps-name':
        this.dps.naming = true;
        this.render(this.model);
        return $('dps-name')?.select();
      case 'dps-weekly': {
        const r = this.onDps.weekly();
        return this._notice(r.ok ? `주간 보상: 시련의 조각 +${r.shards}` : r.reason, r.ok ? 'great' : 'error');
      }
      case 'trial-shop':
        return this.openTrialShop();
      case 'missions':
        return this.openMissions(d.view ?? (this.model.ready.daily.length || !this.model.ready.achievement.length ? 'daily' : 'achievement'));
      case 'mission-claim': {
        const r = this.onMission(d.id ? { kind: d.kind, id: d.id } : null);
        if (!r.ok) return this._notice(r.reason, 'error');
        this.openMissions();
        return this._notice(rewardNotice(r.got), 'great');
      }
      case 'trial-buy':
        return this._askTrial(d.id);
      case 'trial-pick':
        return this._openStill(mythicPickHtml(d.id));
      case 'trial-take':
        return this._askTrial('mythicBox', d.id);
      case 'trial-title': {
        const r = this.onDps.title(d.id || null);
        if (!r.ok) return this._notice(r.reason, 'error');
        this.dps.boards = {};
        this.render(this.model);
        return this.openTrialShop();
      }
      case 'dps-name-save':
        return this._saveDpsName();
      case 'abyss-sortie':
        return this.onAbyssSortie();
      case 'abyss-perk': {
        if (!this.perkGuard.allows(e)) return undefined; // 7E-3 뜬 지 450ms가 지나 새로 누른 것만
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
        this._wearItem();
        return this._abyssSend(equipAbyssItem(Number(d.uid)), '장착했습니다');
      case 'abyss-unequip':
        this.itemModal.close();
        return this._abyssSend(unequipAbyssItem(d.slot));
      case 'abyss-lock': {
        const r = this._abyssSend(toggleLockAbyssItem(Number(d.uid)));
        if (r.ok) this._notice(r.locked ? '장비를 잠갔습니다 (분해·자동 분해 제외)' : '잠금을 풀었습니다');
        return r;
      }
      case 'abyss-pet':
        return this._openItem({ kind: 'pet', key: d.id });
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
    this.ritual.openEnhance({ id: itemId, level: item.level, picture: itemPicture(recipeOf(item)), color: rarityColor(item.rarity) }, `${itemName(item)} 강화 · 성공률 ${pct(enhanceChance(item))}`, () => this._openEnhance(itemId));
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

  /** 6Z-1 신화 확정 제작: 큰 재료가 드니 한 번 묻는다 */
  _askCraft(id) {
    this._confirm(`${mythicDef(id).name} 제작`, '재료와 심연의 정수를 써서 반드시 신화 장비 하나를 만듭니다.', [['ok', '제작', () => {
      const result = this.onCraft(id);
      if (!result.ok) this._notice(result.reason, 'error');
      else {
        this._openStill(mythicInfoHtml(this.model, id, { born: true }));
        this._notice(`✦ 신화 장비 [${mythicDef(id).name}] 제작 ✦`, 'mythic');
      }
    }]]);
  }

  /** 만든 신화가 들어간 가방으로 */
  _gotoMythic(id) {
    const weapon = MYTHIC_WEAPONS[id];
    this.itemModal.close();
    this.tab = weapon ? 'party' : 'abyss';
    if (weapon) {
      this.partyView = 'doll';
      Object.assign(this.party, { who: weapon.frame, slot: 'weapon' });
    } else {
      this.abyssView = 'equip';
      this.hero.slot = mythicDef(id).slot;
    }
    this.render(this.model);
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

  /** @param chip 글 아래에 보일 강조 칩 (HTML) */
  _confirm(title, text, choices, { chip = '' } = {}) {
    this.pending = Object.fromEntries(choices.map(([key, , fn]) => [key, fn]));
    $('lobby-confirm-title').textContent = title;
    $('lobby-confirm-text').textContent = text;
    $('lobby-confirm-chip').innerHTML = chip;
    $('lobby-confirm-chip').hidden = !chip;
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
      case 'runesExtracted': return this._notice(`룬 ${e.runes.length}개를 꺼냈습니다 (룬 추출석 -${e.runes.length})${e.left ? ` · 추출석이 모자라 ${e.left}개는 남았습니다` : ''}`, e.left ? '' : 'craft');
      case 'runeMerged':
        this._openListed('rune', `${e.rune.id}:${e.rune.tier}`);
        return this._notice(`${RUNES[e.rune.id].name} T${e.rune.tier} 합성 완료 (Lv.${e.rune.level})`, 'great');
      case 'bulkDismantled':
        return this._notice(`장비 ${e.count}개 분해: ${refundText(e.refund, e.runes)}`, 'craft');
      case 'dismantled':
        return this._notice(`분해 완료: ${refundText(e.refund, e.runes)}${e.lostRunes.length ? ` · 룬 ${e.lostRunes.length}개 소멸` : ''}`, 'craft');
      case 'equipped': return this._notice(`${wearerName(e.classId, this.model)}: ${itemName(e.item)} 장착`, 'craft');
      case 'autoEquipped': return this._notice(`자동 장착: ${e.slots.map((s) => GEAR_SLOTS[s].name).join('·')} 교체`, 'great');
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
    $('lobby-credits').innerHTML = creditsHtml();
    $('lobby-switches').innerHTML = switchesHtml(this.model.switches);
    foldSave('lobby-save-fold', false);
    $('lobby-aim-box').open = !COARSE.matches; // 손가락 기기에는 쓸 일이 없어 접어 둔다
    this._renderSlots();
    this._renderQuality();
    this._renderAim();
    $('lobby-settings').hidden = false;
    wireOverlayDismiss($('lobby-settings'), () => { $('lobby-settings').hidden = true; });
    if (slots) {
      { const box = $('lobby-settings').querySelector('.set-scroll'); box.scrollTop = $('slots-box').offsetTop - box.offsetTop; }
      $('lobby-slots').querySelector('button').focus({ preventScroll: true });
    } else {
      $('lobby-settings').querySelector('.set-scroll').scrollTop = 0;
      $('lobby-switches').querySelector('button').focus({ preventScroll: true });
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
        <button type="button" class="pos" data-action="slot-save" data-slot="${slot}">${armed ? '덮어쓰기 확인' : '여기에 저장'}</button>
        <button type="button" data-action="slot-load" data-slot="${slot}" ${info ? '' : 'disabled'}>불러오기</button>
        <button type="button" class="danger-btn" data-action="slot-delete" data-slot="${slot}" ${info ? '' : 'disabled'}>${this.armedDelete === slot ? '삭제 확인' : '삭제'}</button>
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
      $('lobby-save-status').textContent = '복사했습니다. 다른 기기의 같은 칸에 붙여 넣고 [불러오기]를 누르세요';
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
