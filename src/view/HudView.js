import { WEAPONS } from '../data/weapons.js';
import { ARTIFACT_TOTAL } from '../core/abyss/abyssPets.js';
import { damageShareHtml } from './damageShareHtml.js';
import { foldSave } from './saveFold.js';
import { wireOverlayDismiss, wirePopoverDismiss, closeButton } from './overlayDismiss.js';
import { ItemModal, gridCell, itemGrid, itemModalHtml } from './itemModal.js';
import { RELICS, RELIC_STARS } from '../data/relics.js';
import { MASTERY, MASTERY_PER_LEVEL } from '../data/mastery.js';
import { lootName } from './LootView.js';
import { CardGuard } from './cardGuard.js';
import { PickToast } from './pickToast.js';
import { bindLootGrid, emphasize, lootGrid, lootSlot, pictureIcon, relicIconName, stackSlots } from './dropArt.js';
import { formatDamage } from './numberFormat.js';
import { statusBadges } from './statusBadges.js';
import { expeditionStatuses } from '../core/statusList.js';
import { iconHtml, spriteIcon } from './assetLoader.js';
import { monsterIcon } from './monsterArt.js';
import { oddsRow, weaponIcon } from './focusHtml.js';
import { sharePercents } from '../core/damageShare.js';
import { mainWeapon, summonShares } from '../core/focus.js';
import { MERGE, RARITIES, SUMMON } from '../data/balance.js';
import { MONSTERS } from '../data/monsters.js';
import { EXPEDITION_BOSS, RAID_PHASES } from '../data/stages.js';
import { relicMods, abilitiesOf } from '../core/statCalculator.js';
import { elementIcon } from './elementBadge.js';
import { ELEMENTS } from '../data/elements.js';
import { RARITY_VIEW, WEAPON_COLORS, STAR_COLORS, THEME_VIEW, cssColor } from './theme.js';

const RESET_CONFIRM_MS = 4000;

const $ = (id) => document.getElementById(id);
const weaponColor = (id) => cssColor(WEAPON_COLORS[id]);
const starColor = (star) => cssColor(STAR_COLORS[star - 1]);
const rankColor = (rarity) => cssColor(RARITY_VIEW[rarity - 1].color);
const stars = (star) => '★'.repeat(star);
const BOSS_ICON = () => pictureIcon('drop_boss_trophy', '#ff5d5d');
const CORE_ICON = () => pictureIcon('drop_lava_core', '#ffd75e');

/** 유물 설명 (등급 수치 반영) */
export const relicText = ({ id, star }) => RELICS[id].desc(relicMods(id, star));

/** 7E-3 카드에 적는 짧은 핵심 수치 (한 줄 또는 두 줄) */
export const relicShort = ({ id, star }) => RELICS[id].shortText(relicMods(id, star));

/** 화면 위아래 UI와 모달 (HTML). 상태를 읽어 표시하고, 버튼은 콜백만 호출한다 */
export class HudView {
  constructor({
    onSummon, onBuyRelic, onChooseRelic, onNextStage, onRetry, onLobby, onGear, onResetMastery, onExportSave, onImportSave,
    onMerge, onPause, onCycleSpeed, onSummonHero, onRally,
  }) {
    this.onChooseRelic = onChooseRelic;
    this.onResetMastery = onResetMastery;
    this.onExportSave = onExportSave;
    this.onImportSave = onImportSave;
    this.shownOffer = null;
    this.shownRelics = 0;
    this.shownBosses = '';
    this.mastery = null;
    for (const id of ['result', 'relic-modal', 'mastery-modal']) $(id).hidden = true;
    this.closePops();
    this.run = null;
    this.relicTab = 'relics';
    this.picks = new PickToast(() => [$('relic-open'), $('boss-bars').firstElementChild, $('boss-bars').querySelector('.fx-badges'), document.querySelector('#dps-hud .dps-panel')]); // 가방 단추 바로 아래
    this.cards = new CardGuard();
    this.lootKey = '';
    setText($('relic-open').querySelector('b'), 0);
    $('relic-open').onclick = () => this._openRelics();
    $('stage-label').onclick = () => this._openStage();
    $('boss-bars').replaceChildren();
    for (const el of document.querySelectorAll('[data-hud-icon]')) el.innerHTML = iconHtml(el.dataset.hudIcon, el.dataset.word ??= el.textContent);
    this.summonButtons = [[$('summon-one'), 1], [$('summon-many'), SUMMON.batch]];
    for (const [button, count] of this.summonButtons) button.onclick = () => onSummon(count);
    $('summon-many').querySelector('b').textContent = `×${SUMMON.batch}`;
    $('summon-many').title = `소인 ${SUMMON.batch}명 소환`;
    $('buy-relic').onclick = onBuyRelic;
    $('buy-relic').title = '유물 뽑기: 세 장 중 하나를 고릅니다';
    // 6W 집결 칸: 누를 때마다 한 번 부른다. 켜진 상태는 없고 눌린 순간만 반짝인다
    $('rally-call').onclick = () => {
      onRally();
      pulse($('rally-call'));
    };
    $('hud-pause').onclick = onPause;
    this.shownBuild = null;
    this.shownCore = '';
    $('core-gauge').querySelector('span').replaceChildren();
    bindLootGrid($('result-loot'));
    $('restart').onclick = onRetry;
    $('next-stage').onclick = onNextStage;
    $('result-lobby').onclick = onLobby;
    $('result-gear').onclick = onGear;
    $('speed').onclick = () => this.setSpeed(onCycleSpeed());

    // 3합체: 병종별 버튼과 일괄 합체. 합칠 수 있을 때만 보인다
    $('merge-all').onclick = () => onMerge(null);
    // 5C 심연 영웅 소환 · 원정 아티팩트 배지
    $('summon-hero').onclick = () => onSummonHero?.();
    this.shownCall = '';
    this.mergeButtons = Object.values(WEAPONS).map(({ id, name }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.style.setProperty('--weapon', weaponColor(id));
      button.innerHTML = `${spriteIcon('unit', id) || `<b>${name}</b>`}<span></span>`;
      button.title =
        `${name} 같은 등급 3명 → 한 단계 위 1명`;
      button.onclick = () => onMerge(id);
      return { id, button, count: button.querySelector('span') };
    });
    $('merge-bar').replaceChildren(...this.mergeButtons.map((m) => m.button));
    this.shownMerge = '';
    $('mastery-close').onclick = () => this._closeMastery();
    $('mastery-x').onclick = () => this._closeMastery();
    $('mastery-reset').onclick = () => this._askReset();
    $('save-title').onclick = () => foldSave('save-fold', $('save-fold').hidden);
    $('save-export').onclick = () => this._exportSave();
    $('save-import').onclick = () => this._importSave();

    this.chips = Object.values(WEAPONS).map(({ id, name }) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.setAttribute('aria-haspopup', 'dialog');
      chip.style.setProperty('--weapon', weaponColor(id));
      chip.innerHTML = `<b><span class="el"></span>${name}</b><span class="count"></span><span class="ranks"></span><span class="bar"><i></i></span>`;
      chip.onclick = () => this._openRanks(id);
      const part = (selector) => chip.querySelector(selector);
      return { id, name, chip, el: part('.el'), element: null, count: part('.count'), ranks: part('.ranks'), shown: null, fill: part('.bar i') };
    });
    $('mastery-open').replaceChildren(...this.chips.map((c) => c.chip));
    this.onMerge = onMerge;
    this.rankPop = null; // 7E-2 등급별 인원 창을 연 병종 id
  }

  /** 숙련도 창을 보는 동안에는 게임을 멈춘다 */
  get isMasteryOpen() {
    return !$('mastery-modal').hidden;
  }

  /** 스테이지 배지: 번호와 기믹 그림만. 설명은 배지를 누르면 뜬다 (6O). 테마 색을 바탕에 입힌다 */
  setStage(stage) {
    this.stage = stage;
    const { number, theme, raid } = stage;
    const { accent, ground, gimmickArt } = THEME_VIEW[theme.id];
    $('stage-name').textContent = raid ? '토벌' : `S${number}`;
    $('stage-gimmick').innerHTML = gimmickArt ? pictureIcon(gimmickArt, cssColor(accent)) : '';
    $('stage-label').style.setProperty('--accent', cssColor(accent));
    $('stage-label').setAttribute('aria-label', `${raid ? raid.name : `스테이지 ${number}`} 정보`);
    document.body.style.setProperty('--ground', cssColor(ground));
  }

  /** 7D 이번 판의 빌드: 한 병종의 소환 확률이 40%를 넘으면 스테이지 배지 옆에 그 병종을 띄운다. 유물이 늘 때만 다시 그린다 */
  _showBuild({ relics }) {
    if (this.shownBuild === relics.length) return;
    this.shownBuild = relics.length;
    const shares = summonShares(relics);
    const main = mainWeapon(relics);
    const text = main ? `${WEAPONS[main].name} 소환 확률 ${sharePercents(shares)[main]}%` : '';
    const badge = $('focus-badge');
    badge.hidden = !main;
    badge.innerHTML = main ? weaponIcon(main) : '';
    badge.style.setProperty('--weapon', main ? weaponColor(main) : '');
    badge.title = text;
    badge.setAttribute('aria-label', text);
    $('summon-one').title = oddsText(shares);
  }

  /** 배지를 누르면 뜨는 짧은 스테이지·기믹 안내 */
  _openStage() {
    const { number, theme, bosses, raid, map } = this.stage;
    const { accent, gimmickArt } = THEME_VIEW[theme.id];
    const [, tag, text] = theme.desc.match(/^\[(.+?)\] (.+)$/) ?? [null, null, theme.desc];
    const rows = [
      raid ? ['drop_boss_trophy', '목표', '보스를 쓰러뜨리면 클리어. 호위 포탑 주의']
        : ['drop_lava_core', '목표', `흩어진 코어 ${this.coreTotal ?? ''}개를 모두 부수기`],
      gimmickArt && [gimmickArt, tag, text],
      !raid && bosses.length && ['drop_boss_trophy', '보스', `코어 근처를 파면 ${bosses.map((id) => MONSTERS[id].name).join(', ')} 출현`],
    ].filter(Boolean);
    this._popover($('stage-info'), $('stage-label'), raid ? raid.name : `스테이지 ${number} · ${map ? `${map.sizeName} ` : ''}${theme.name}`,
      rows.map(([art, name, note]) => `<p class="info-row">${pictureIcon(art, cssColor(accent))}<span><b>${name}</b> ${emphasize(note)}</span></p>`).join(''));
  }

  /** 상단 바 아래 작은 창 하나를 여닫는다 (✕·바깥·ESC). 단추를 다시 누르면 닫힌다 */
  _popover(pop, opener, title, html, ignore = []) {
    const close = () => { pop.hidden = true; };
    if (!pop.hidden) return close();
    pop.innerHTML = `<header><b>${title}</b>${closeButton('data-close')}</header><div class="pop-body">${html}</div>`;
    pop.hidden = false;
    pop.querySelector('[data-close]').onclick = close;
    return wirePopoverDismiss(pop, close, { ignore: [opener, ...ignore] });
  }

  closePops() {
    for (const id of ['stage-info', 'relic-pop', 'rank-pop']) $(id).hidden = true;
    this.relicModal?.close();
  }

  /** 배속 버튼 글자와 색 (2배 초록, 3배 주황) */
  setSpeed(speed) {
    const button = $('speed');
    button.querySelector('em').textContent = `${speed}×`;
    button.classList.toggle('fast', speed === 2);
    button.classList.toggle('fastest', speed >= 3);
    button.title = `지금 ${speed}배속 · 눌러서 바꾸기`;
  }

  update(state) {
    this.picks.place();
    this.mastery = state.mastery;
    setText($('shards'), state.shards >= 10000 ? formatDamage(state.shards) : state.shards);
    setText($('units'), state.units.length);
    const fallen = $('fallen');
    fallen.hidden = state.unitsLost === 0;
    setText(fallen.querySelector('i'), state.unitsLost);
    fallen.title = `쓰러진 소인 ${state.unitsLost}명`;
    this._showCore(state);
    setText($('income'), `+${+state.globals.passivePerSec.toFixed(2)}/초`);
    for (const [button, count] of this.summonButtons) {
      const cost = button.querySelector('.cost');
      setText(cost, state.summonPrice(count)); // 7D 소환·합체·사망으로 인원이 바뀌면 바로 달라진다
      cost.classList.toggle('crowded', state.isSummonCrowded(count)); // 7E-1 인원이 많아 비싸졌으면 금빛
      setDisabled(button, !state.canSummon(count));
    }
    setText($('relic-cost'), state.relicCost);
    setDisabled($('buy-relic'), !state.canBuyRelic());

    this.ranks = state.rarityCounts();
    this.canMerge = !state.isOver && !state.isPaused;
    for (const chip of this.chips) {
      const { id, count, fill } = chip;
      // 6D: 이 병종이 때리는 속성 (장착 무기에서 온다)
      const element = state.equipment[`${id}:weapon`]?.mods.element ?? 'physical';
      if (chip.element !== element) {
        chip.element = element;
        chip.el.innerHTML = elementIcon(element);
        chip.chip.title = `${ELEMENTS[element].name} · ${ELEMENTS[element].desc}`;
      }
      const info = state.mastery.info(id);
      setText(count, `${this.ranks[id].reduce((n, r) => n + r.count, 0)}명`);
      this._showRanks(chip, this.ranks[id]);
      const width = `${Math.floor(info.ratio * 100)}%`;
      if (fill.style.width !== width) fill.style.width = width;
    }
    this._drawRankPop();
    this._showBuild(state);
    this._showMerge(state);
    this._showAbyssCall(state);
    if (state.relicOffer !== this.shownOffer) this._showOffer(state);
    this._showRelics(state);
    this._showBosses(state.isOver ? [] : state.bosses, state.crystals.length, state.isRaid);
  }

  /** 7E-2 병종 카드의 등급별 인원 한 줄: 한 명이라도 있는 등급만 등급색 점과 숫자로. 3명 이상이면 합칠 수 있다고 밝게 두른다 */
  _showRanks(chip, rows) {
    const key = rows.map((r) => r.count).join();
    if (chip.shown === key) return;
    chip.shown = key;
    const has = rows.filter((r) => r.count);
    chip.ranks.innerHTML = has.map((r) => `<span class="rk${r.canMerge ? ' ready' : ''}" style="--r:${rankColor(r.rarity)}"><i></i>${r.count}</span>`).join('') || '<span class="rk none">-</span>';
    chip.ranks.classList.toggle('tight', has.reduce((n, r) => n + String(r.count).length, 0) >= 6);
    chip.chip.setAttribute('aria-label', `${chip.name} ${has.map((r) => `${RARITIES[r.rarity - 1].name} ${r.count}명${r.canMerge ? ' 합체 가능' : ''}`).join(', ') || '없음'}`);
  }

  /** 병종 카드를 누르면 카드 바로 위에 뜨는 작은 창. 같은 카드를 다시 누르거나 바깥을 누르면 닫히고, 다른 카드를 누르면 옮겨 간다 */
  _openRanks(id) {
    const pop = $('rank-pop');
    if (!pop.hidden && this.rankPop === id) {
      pop.hidden = true;
      return;
    }
    this.closePops();
    this.rankPop = id;
    this.rankKey = null;
    pop.hidden = false;
    this._drawRankPop();
    const card = this.chips.find((c) => c.id === id).chip.getBoundingClientRect();
    const left = card.left + card.width / 2 - pop.offsetWidth / 2;
    const hud = $('hud').getBoundingClientRect(); // 아래 바가 화면 폭과 바닥의 기준이다 (휴대폰의 window.innerWidth는 실제 폭과 다를 때가 있다)
    pop.style.left = `${Math.round(Math.max(6, Math.min(hud.right - pop.offsetWidth - 6, left)))}px`;
    pop.style.bottom = `${Math.round(hud.bottom - card.top + 6)}px`;
    pop.onclick = (e) => {
      const action = e.target.closest('[data-rank]')?.dataset.rank;
      if (action === 'close') pop.hidden = true;
      else if (action === 'merge') this.onMerge(this.rankPop);
      else if (action === 'mastery') {
        pop.hidden = true;
        this._openMastery();
      }
    };
    wirePopoverDismiss(pop, () => { pop.hidden = true; }, { ignore: this.chips.map((c) => c.chip) });
  }

  /** 열려 있는 동안 소환·합체·사망이 바로 보이게, 수가 바뀔 때만 다시 그린다 */
  _drawRankPop() {
    const pop = $('rank-pop');
    if (pop.hidden || !this.ranks) return;
    const id = this.rankPop;
    const rows = this.ranks[id];
    const level = this.mastery.info(id).level;
    const key = `${id}:${rows.map((r) => r.count).join()}:${level}:${this.canMerge}`;
    if (this.rankKey === key) return;
    this.rankKey = key;
    const merges = rows.reduce((n, r) => n + r.merges, 0);
    const list = rows.filter((r) => r.count).map((r) => `<li class="${r.canMerge ? 'ready' : ''}" style="--r:${rankColor(r.rarity)}"><i></i><b>${RARITIES[r.rarity - 1].name}</b><small>${r.rarity}단계</small><span>${r.count}명</span><em>${r.canMerge ? `합체 ${r.merges}회` : r.rarity === RARITIES.length ? '최고 등급' : `${MERGE.count - (r.count % MERGE.count)}명 더`}</em></li>`).join('');
    pop.innerHTML = `<header><b>${WEAPONS[id].name}</b>${closeButton('data-rank="close"')}</header><ul class="rank-list">${list || '<li class="none">살아 있는 소인이 없습니다</li>'}</ul>
      <div class="rank-foot"><button type="button" data-rank="mastery">숙련 Lv.${level}</button><button type="button" class="pos" data-rank="merge" ${merges && this.canMerge ? '' : 'disabled'}>합체${merges ? ` ${merges}회` : ''}</button></div>`;
  }

  /** 6O 코어 표시: 부순 수 / 전체와 코어마다 점 하나. 드러난 코어는 밝게, 부서지면 반짝이고 어두워진다 (토벌전에는 코어가 없다) */
  _showCore({ cores, coresLeft }) {
    const gauge = $('core-gauge');
    const total = cores.length;
    this.coreTotal = total;
    if (gauge.hidden !== !total) gauge.hidden = !total;
    const key = cores.map((c) => (c.block.hp <= 0 ? 'x' : c.revealed ? 'o' : '.')).sort().join('');
    if (!total || this.shownCore === key) return;
    const pips = gauge.querySelector('span');
    const first = pips.children.length !== total;
    if (first) pips.replaceChildren(...cores.map(() => document.createElement('i')));
    this.shownCore = key;
    const down = total - coresLeft;
    const seen = down + cores.filter((c) => c.revealed && c.block.hp > 0).length;
    [...pips.children].forEach((pip, i) => {
      if (i < down && !pip.classList.contains('gone')) pip.classList.add('gone', ...(first ? [] : ['spark']));
      pip.classList.toggle('seen', i >= down && i < seen);
    });
    gauge.querySelector('b').textContent = `${down}/${total}`;
    gauge.title = `부순 코어 ${down}/${total}`;
    gauge.setAttribute('aria-label', gauge.title);
  }

  // ── 5C 원정 아티팩트 배지 · 심연 영웅 소환 ─────────────

  _showAbyssCall(state) {
    const n = state.artifactList.length;
    const show = !state.isOver && n > 0;
    const can = state.canSummonAbyssHero();
    const key = `${show}|${n}|${state.summonCharges}|${can}|${state.abyssHeroUsed}`;
    if (key === this.shownCall) return;
    this.shownCall = key;
    $('abyss-call').hidden = !show;
    $('artifact-badge').textContent = n ? `◆ 원정 아티팩트 ${n}/${ARTIFACT_TOTAL}` : '';
    $('artifact-badge').title = state.artifactList.map((a) => `${a.name} Lv.${a.level}: ${a.desc}`).join('\n');
    const button = $('summon-hero');
    button.hidden = !state.abyssHeroDef || (state.summonCharges <= 0 && !state.abyssHeroUsed);
    button.disabled = !can;
    button.querySelector('em').textContent = state.abyssHeroUsed ? '✓' : state.summonCharges;
  }

  /** 심연 영웅 도착 알림 */
  toastAbyssHero({ name, chargesLeft }) {
    this._toast('#ffd23f', iconHtml('hud_portal', ''), '심연 영웅 강림!', `${name} · 소환권 ${chargesLeft}`);
  }

  // ── 3합체 ────────────────────────────────────────────

  _showMerge(state) {
    const counts = state.canMerge() ? state.mergeCounts() : {};
    const key = this.mergeButtons.map((m) => counts[m.id] ?? 0).join();
    if (key === this.shownMerge) return;
    this.shownMerge = key;
    $('merge-bar').hidden = !state.canMerge();
    const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
    $('merge-all').disabled = !total;
    $('merge-all').querySelector('em').textContent = total || '';
    document.body.style.setProperty('--hud-h', `${$('hud').offsetHeight}px`);
    for (const { id, button, count } of this.mergeButtons) {
      const n = counts[id] ?? 0;
      button.hidden = n === 0;
      count.textContent = n > 1 ? `×${n}` : '';
    }
  }

  toastMerge({ unit }) {
    const ability = abilitiesOf(unit.weapon, unit.rarity).at(-1);
    this._toast(rankColor(unit.rarity), spriteIcon('unit', unit.weapon.id), `${RARITIES[unit.rarity - 1].name} ${unit.weapon.name} 합체!`, ability ? `[${ability.name}]` : '');
  }

  toastCore(left) {
    this._toast('#ffd75e', CORE_ICON(), '코어 발견!', `남은 코어 ${left}개`);
  }

  toastCoreDown({ left, total }) {
    this._toast('#ffb347', CORE_ICON(), `코어 파괴 ${total - left}/${total}`, left <= 2 ? '남은 코어가 반짝입니다' : '');
  }

  /** 토벌전 페이즈·그로기 알림 (MVP 4.5C) */
  toastRaid(color, title, text) {
    this._toast(color, BOSS_ICON(), title, text);
  }

  // ── 보스 체력 바 ─────────────────────────────────────

  /** @param crystals 살아 있는 동력 수정 수 (토벌전). 있으면 [보호막], 보스가 그로기면 [GROGGY], 6G 껍질이 남았으면 [암석 껍질] 표시 */
  _showBosses(bosses, crystals = 0, raid = false) {
    const key = bosses.map((b) => b.id).join();
    if (key !== this.shownBosses) {
      this.shownBosses = key;
      $('boss-bars').replaceChildren(...bosses.map((b) => {
        const bar = document.createElement('div');
        bar.className = `boss-bar ${b.def.boss}`;
        bar.dataset.id = b.id;
        // 6K: 왼쪽 도트 얼굴, 토벌전은 페이즈가 바뀌는 자리에 눈금
        const ticks = raid ? RAID_PHASES.thresholds.map((at) => `<s style="left:${at * 100}%"></s>`).join('') : '';
        bar.innerHTML = `<span class="face">${spriteIcon('boss', b.def.id) || monsterIcon(b.def.id)}</span><b>${b.def.name} <em class="tag"></em></b><span class="hp"><i></i>${ticks}</span><span class="fx-badges"></span>`;
        return bar;
      }));
    }
    for (const b of bosses) {
      const fill = $('boss-bars').querySelector(`[data-id="${b.id}"] .hp i`);
      const width = `${Math.max(0, (b.hp / b.maxHp) * 100).toFixed(1)}%`;
      if (fill && fill.style.width !== width) fill.style.width = width;
      const bar = $('boss-bars').querySelector(`[data-id="${b.id}"]`);
      if (!bar) continue;
      const mode = b.groggyLeft > 0 ? 'groggy' : crystals > 0 ? 'shield' : b.shell > 0 ? 'shell' : '';
      const text = {
        groggy: `GROGGY · 받는 피해 +${Math.round((RAID_PHASES.groggyDamageMul - 1) * 100)}%`,
        shield: `동력 수정 ${crystals} · 받는 피해 -${Math.round((1 - RAID_PHASES.shieldMul) * 100)}%`,
        shell: `암석 껍질 ${Math.ceil((b.shell / b.shellMax) * 100)}%`,
        '': '',
      }[mode];
      bar.dataset.state = mode;
      const tag = bar.querySelector('.tag');
      if (tag.textContent !== text) tag.textContent = text;
      const statuses = expeditionStatuses(b, crystals); // 7H 체력 바 밑 상태 이상 배지
      if (bar.dataset.status !== statuses.join()) {
        bar.dataset.status = statuses.join();
        bar.querySelector('.fx-badges').innerHTML = statusBadges(statuses);
      }
    }
  }

  // ── 유물 ─────────────────────────────────────────────

  _showOffer({ relicOffer, offerIsFree, relics, opening }) {
    this.shownOffer = relicOffer;
    $('relic-modal').hidden = !relicOffer;
    if (!relicOffer) return void this.cards.sync(null);
    wireOverlayDismiss($('relic-modal'), () => {}, { closeOnBackdrop: false, closeOnEsc: false }); // 3택 1은 골라야 닫힌다
    $('relic-title').textContent = opening ? `시작 유물 ${opening.now}/${opening.total} · 하나를 고르세요` : offerIsFree ? '묻힌 유물 발견! 하나를 고르세요' : '유물 뽑기! 하나를 고르세요';
    const box = $('relic-cards');
    box.replaceChildren(...relicOffer.map((offer) => {
      const { id, star } = offer;
      const { name, weapon } = RELICS[id];
      const owned = relics.filter((r) => r.id === id).length;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `star-${star}`;
      card.style.setProperty('--star', starColor(star));
      if (weapon) card.style.setProperty('--weapon', weaponColor(weapon));
      card.title = relicText(offer);
      card.setAttribute('aria-label', `${RELIC_STARS.names[star - 1]} ${name}: ${relicText(offer)}${owned ? `, 보유 ${owned}개` : ''}`);
      card.innerHTML = `<span class="rc-top"><em>★${star}</em><small>${weapon ? WEAPONS[weapon].name : '공통'}</small></span>`
        + `${pictureIcon(relicIconName(id), starColor(star), 'card-art')}<b>${name}</b><span class="rc-fx">${relicShort(offer).split('\n').map((line) => `<i>${line}</i>`).join('')}</span>${owned ? `<small class="rc-own">보유 ×${owned}</small>` : ''}`;
      // 7E-3 창이 뜬 뒤 450ms가 지나 새로 누른 것만 고르기로 친다
      card.onclick = (e) => {
        if (this.cards.allows(e)) this.onChooseRelic(id);
      };
      return card;
    }));
    box.dataset.pick = `${relics.length}:${relicOffer.map((r) => r.id).join()}`;
    this.cards.sync(box);
    $('relic-odds').innerHTML = oddsRow(summonShares(relics), mainWeapon(relics));
    $('relic-modal').focus();
  }

  /** 6O 유물은 단추 하나로 접어 둔다. 새 유물을 얻으면 단추가 금빛으로 맥동하고, 창이 열려 있으면 내용도 새로 그린다 */
  _showRelics(state) {
    const n = state.relics.length;
    if (n !== this.shownRelics) {
      const button = $('relic-open');
      setText(button.querySelector('b'), n);
      button.classList.remove('pulse');
      for (const { id, star } of state.relics.slice(this.shownRelics)) {
        this.picks.show({ id: `relic-${id}`, icon: pictureIcon(relicIconName(id), starColor(star)), text: RELICS[id].name, count: 1, color: starColor(star) });
      }
      if (n > this.shownRelics) {
        void button.offsetWidth;
        button.classList.add('pulse');
      }
      this.shownRelics = n;
    }
    this.run = state;
    if ($('relic-pop').hidden) return;
    const key = this._relicKey();
    if (key !== this.lootKey) this._renderRelics();
  }

  _relicKey() {
    const { relics, loot, gearLoot, runeLoot, gemLoot } = this.run;
    return [relics.length, gearLoot.length, runeLoot.length, gemLoot.length, ...Object.values(loot)].join();
  }

  _openRelics() {
    if (!this.run) return;
    this._popover($('relic-pop'), $('relic-open'), '전투 가방',
      '<p class="odds-row" role="group" aria-label="지금 소환 확률"></p><div class="pop-tabs" role="tablist"><button type="button" role="tab" data-tab="relics">보유 유물</button><button type="button" role="tab" data-tab="loot">이번 판 전리품</button></div><div class="pop-list"></div>',
      [{ contains: (el) => !!this.relicModal?.el?.contains(el) }]); // 유물 팝업을 누르는 것은 바깥 누름이 아니다
    if ($('relic-pop').hidden) return;
    for (const tab of $('relic-pop').querySelectorAll('[data-tab]')) {
      tab.onclick = () => {
        this.relicTab = tab.dataset.tab;
        this._renderRelics();
      };
    }
    const list = $('relic-pop').querySelector('.pop-list');
    bindLootGrid(list);
    list.addEventListener('click', (e) => {
      const cell = e.target.closest('[data-action="relic"]');
      if (!cell) return;
      this.relicModal ??= new ItemModal(document.body);
      this.relicModal.show(relicModalHtml(this.run.relics.filter((x) => x.id === cell.dataset.id)));
    });
    this._renderRelics();
  }

  _renderRelics() {
    const pop = $('relic-pop');
    const tab = this.relicTab ?? 'relics';
    this.lootKey = this._relicKey();
    for (const b of pop.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    pop.querySelector('.odds-row').innerHTML = oddsRow(summonShares(this.run.relics), mainWeapon(this.run.relics));
    const empty = (text) => `<p class="pop-empty">${text}</p>`;
    pop.querySelector('.pop-list').innerHTML = tab === 'loot'
      ? lootGrid(lootSlots(this.run)) || empty('아직 얻은 전리품이 없습니다')
      : relicGrid(this.run.relics) || empty('아직 유물이 없습니다');
  }

  // ── 숙련도 창과 세이브 ────────────────────────────────

  _openMastery() {
    if (!this.mastery || !$('result').hidden || !$('relic-modal').hidden) return;
    this._cancelReset();
    this._renderMastery();
    $('save-status').textContent = '';
    $('save-text').value = '';
    foldSave('save-fold', false);
    $('mastery-modal').hidden = false;
    wireOverlayDismiss($('mastery-modal'), () => this._closeMastery());
    $('mastery-close').focus({ preventScroll: true });
    $('mastery-modal').scrollTop = 0;
  }

  _closeMastery() {
    this._cancelReset();
    $('mastery-modal').hidden = true;
    this.chips[0].chip.focus({ preventScroll: true });
  }

  _renderMastery() {
    $('mastery-list').innerHTML = Object.values(WEAPONS).map(({ id, name }) => {
      const { count, level, maxLevel, next, ratio } = this.mastery.info(id);
      const { unit, milestones } = MASTERY[id];
      const damage = Math.round(MASTERY_PER_LEVEL.damagePct * level * 100);
      const interval = ((1 - MASTERY_PER_LEVEL.attackIntervalMul ** level) * 100).toFixed(1);
      const rows = Object.entries(milestones)
        .map(([need, { text }]) => `<li class="${level >= need ? 'on' : ''}"><b>Lv.${need}</b> ${text}</li>`).join('');
      return `<article style="--weapon:${weaponColor(id)}">
        <h3>${name} <span>Lv.${level}/${maxLevel}</span></h3>
        <p>${unit} ${count.toLocaleString()}${next ? ` / ${next.toLocaleString()}` : ' (최고 레벨)'}</p>
        <span class="bar"><i style="width:${Math.floor(ratio * 100)}%"></i></span>
        <p>피해 +${damage}%, 공격 간격 -${interval}%</p>
        <ul>${rows}</ul>
      </article>`;
    }).join('');
  }

  async _exportSave() {
    const text = this.onExportSave();
    $('save-text').value = text;
    $('save-text').select();
    try {
      await navigator.clipboard.writeText(text);
      $('save-status').textContent = '복사했습니다. 다른 기기의 같은 칸에 붙여 넣고 [불러오기]를 누르세요';
    } catch {
      $('save-status').textContent = '자동 복사가 막혀 있습니다. 위 칸의 글자를 직접 복사하세요';
    }
  }

  _importSave() {
    const text = $('save-text').value;
    const result = this.onImportSave(text);
    $('save-status').textContent = result.ok
      ? `불러왔습니다. 로비로 돌아갑니다${result.warning ? ` (${result.warning})` : ''}`
      : `불러오지 못했습니다: ${result.reason}`;
  }

  /** 되돌릴 수 없으므로 한 번 더 눌러야 지운다 */
  _askReset() {
    const button = $('mastery-reset');
    if (!button.classList.contains('armed')) {
      button.classList.add('armed');
      button.textContent = '한 번 더 누르면 영구 삭제됩니다';
      this.resetTimer = setTimeout(() => this._cancelReset(), RESET_CONFIRM_MS);
      return;
    }
    this._cancelReset();
    this.onResetMastery();
    this._renderMastery();
  }

  _cancelReset() {
    clearTimeout(this.resetTimer);
    $('mastery-reset').classList.remove('armed');
    $('mastery-reset').textContent = '숙련도 기록 초기화 (테스트용)';
  }

  // ── 알림과 결과 ──────────────────────────────────────

  toastMastery({ weaponId, level, text }) {
    this.picks.show({ id: `mastery-${weaponId}-${level}`, icon: weaponIcon(weaponId), text: `${WEAPONS[weaponId].name} 숙련 Lv.${level} · ${text ?? '피해·공격 속도 증가'}`, color: weaponColor(weaponId) });
  }

  toastUnit({ rarity, weapon }) {
    const ability = abilitiesOf(weapon, rarity).at(-1);
    this._toast(rankColor(rarity), spriteIcon('unit', weapon.id), `${RARITIES[rarity - 1].name} 등장!`, `${weapon.name}${ability ? ` [${ability.name}]` : ''}`);
  }

  toastBoss(monsters) {
    const help = this.stage.raid ? '' : ` 파편 +${EXPEDITION_BOSS.alertShards}`;
    this._toast('#ff5d5d', BOSS_ICON(), '보스 출현!', `${monsters.map((m) => m.def.name).join(', ')}${help}`);
  }

  destroy() {
    this.picks.destroy();
    this.cards.destroy();
  }

  /** 왼쪽 위 작은 알림 한 칩 (7E-1). title 굵은 앞말, text 짧은 뒷말 */
  _toast(color, icon, title, text = '') {
    this.picks.show({ id: title, icon, title, text, color });
  }

  /**
   * @param totals 판이 끝난 뒤의 재료 총 보유량
   * @param canGear 졌을 때 [장비 갖추기]를 보인다 ([부대·장비] 메뉴가 열려 있을 때만)
   * @param growth 6H { discovered: 처음 얻은 장비·룬 id, levelUps: 사용 레벨이 오른 룬 }
   */
  showResult(state, totals, { discovered = [], levelUps = [] } = {}, canGear = false) {
    this.closePops();
    const won = state.result === 'clear';
    const { raid } = state.stage;
    $('mastery-modal').hidden = true;
    $('merge-bar').hidden = true;
    $('abyss-call').hidden = true;
    $('result').classList.toggle('defeat', !won);
    const [boss] = won ? [] : state.bosses; // 얼마나 남기고 졌는지
    $('result-title').textContent = raid
      ? (won ? `${raid.name} 성공!` : '토벌 실패')
      : (won ? `스테이지 ${state.stage.number} 해체 완료!` : '해체단 전멸');
    $('result-lead').textContent = won
      ? `소인 ${state.units.length}명이 살아남았습니다`
      : '소인이 모두 쓰러졌습니다';
    const stats = [
      [won ? '걸린 시간' : '생존 시간', formatTime(state.elapsedMs)],
      ['파괴 블록', state.blocksDestroyed],
      ['처치 몬스터', state.monstersKilled],
      ['쓰러진 소인', state.unitsLost],
    ];
    if (boss) stats.push(['보스 체력', `${Math.max(1, Math.ceil((boss.hp / boss.maxHp) * 100))}%`]);
    else if (state.stage.bosses.length) stats.push(['처치 보스', `${state.bossesKilled}/${state.stage.bosses.length}`]);
    $('result-stats').innerHTML = stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');

    $('result-share').innerHTML = damageShareHtml(state.tally.result());
    const slots = lootSlots(state, { totals, fresh: (id) => discovered.includes(id) });
    const grown = levelUps.map((r) => `<li>${lootName(r.id)} <small>사용 레벨 ${r.from} → ${r.to}</small></li>`).join('');
    $('result-loot').innerHTML = `<h3>이번 판 획득</h3>${lootGrid(slots) || '<p>얻은 재료가 없습니다</p>'}${grown ? `<ul>${grown}</ul>` : ''}`;

    $('next-stage').hidden = !won || !!raid;
    $('next-stage').textContent = `다음 스테이지 (${state.stage.number + 1})`;
    $('result-gear').hidden = won || !canGear;
    $('restart').textContent = raid ? '토벌전 다시 도전' : won ? '현재 스테이지 재도전' : '다시 도전하기';
    $('result').hidden = false;
    wireOverlayDismiss($('result'), () => {}, { closeOnBackdrop: false, closeOnEsc: false }); // 결과 창은 단추로만 나간다
    (won ? $('next-stage') : $('restart')).focus();
  }
}

/** 이번 판 전리품 칸 (6K 인벤토리 칸: 귀한 것부터. 이름은 올리거나 누르면 뜬다). 결과 창과 전투 가방이 같이 쓴다 */
function lootSlots({ loot, gearLoot, runeLoot, gemLoot }, { totals = null, fresh = () => false } = {}) {
  const gear = [...gearLoot].sort((a, b) => b.rarity - a.rarity)
    .map((g) => lootSlot({ kind: 'gear', id: g.recipe, rarity: g.rarity }, { note: g.sockets ? `소켓 ${g.sockets}` : '', fresh: fresh(g.recipe) }));
  const mats = Object.entries(loot).filter(([, n]) => n > 0)
    .map(([id, n]) => lootSlot({ kind: 'material', id }, { count: n, note: totals ? `보유 ${totals[id] ?? n}` : '' }));
  return [...gear, ...stackSlots('gem', gemLoot, '심연 젬'), ...stackSlots('rune', runeLoot, '', fresh), ...mats];
}

/** 보유 유물 격자: 같은 유물은 한 칸에 겹치고 가장 높은 등급 색을 쓴다. 누르면 relicModalHtml */
function relicGrid(relics) {
  const groups = new Map();
  for (const r of relics) groups.set(r.id, [...(groups.get(r.id) ?? []), r]);
  if (!groups.size) return '';
  return itemGrid([...groups].map(([id, list]) => {
    const best = Math.max(...list.map((r) => r.star));
    return gridCell({ data: { action: 'relic', id }, picture: pictureIcon(relicIconName(id), starColor(best)), label: RELICS[id].name, tier: starColor(best), lv: `★${best}`, count: list.length });
  }));
}

/** 유물 하나의 팝업. 등급이 섞이면 등급마다 효과 한 줄 */
function relicModalHtml(list) {
  const [{ id }] = list;
  const byStar = [...new Set(list.map((r) => r.star))].sort((a, b) => b - a);
  const color = starColor(byStar[0]);
  return itemModalHtml({
    rank: stars(byStar[0]), name: RELICS[id].name, tier: color, art: pictureIcon(relicIconName(id), color), badge: list.length > 1 ? `×${list.length}` : '', left: '<span class="im-tag">유물</span>',
    effects: byStar.map((star) => `${byStar.length > 1 ? `<b>★${star}×${list.filter((r) => r.star === star).length}</b> ` : ''}${emphasize(relicText({ id, star }))}`),
  });
}

/** 눌림 표시를 한 번만 재생한다 */
function pulse(button) {
  button.classList.remove('pulse');
  void button.offsetWidth; // 연달아 눌러도 처음부터 다시
  button.classList.add('pulse');
  button.onanimationend = () => button.classList.remove('pulse');
}

/** 소환 버튼에 마우스를 올렸을 때의 지금 확률 안내 */
function oddsText(shares) {
  const odds = sharePercents(shares);
  const weapons = Object.values(WEAPONS).map((w) => `${w.name} ${odds[w.id]}%`);
  const rarities = RARITIES.map((r) => `${r.name} ${+(r.chance * 100).toFixed(1)}%`);
  // 같은 병종·같은 등급 3명을 합치면 한 단계 위가 된다 (에픽·전설은 특수 능력)
  return `${weapons.join(', ')}\n기본 희귀도: ${rarities.join(', ')}`;
}

function formatTime(ms) {
  const sec = Math.round(ms / 1000);
  return sec >= 60 ? `${Math.floor(sec / 60)}분 ${sec % 60}초` : `${sec}초`;
}

function setText(el, value) {
  const text = String(value);
  if (el.textContent !== text) el.textContent = text;
}

function setDisabled(button, disabled) {
  if (button.disabled !== disabled) button.disabled = disabled;
}
