import { ABYSS_VIEW, cssColor, PIXEL } from './theme.js';
import { lootName } from './LootView.js';
import { ABYSS_GEMS } from '../data/abyssSkills.js';
import { ABYSS_KEY_LABELS as KEY } from '../data/abyssControls.js';
import { ABYSS_BOSS_RULES } from '../data/abyssMonsters.js';
import { ABYSS_DEATH, ABYSS_MAP } from '../data/abyssBalance.js';
import { HERO, expRequired, actInfo, actOfDepth, deathLootLoss, pendingPerks, preferredWarp, warpDepths } from '../core/abyss/abyssProfile.js';
import { TILE_CODES as T, FOG } from '../core/abyss/AbyssMap.js';
import { bindLootGrid, dropIcon, lootGrid, lootSlot, perkIconName, pictureIcon, skillIconName, slotColor, stackSlots } from './dropArt.js';
import { CardGuard } from './cardGuard.js';
import { PickToast } from './pickToast.js';
import { AbyssMinimapView } from './AbyssMinimapView.js';
import { petSlotCount } from '../core/abyss/abyssPets.js';
import { statsHtml, perksHtml, rebirthChip, gemKindClass, equipmentHtml, equipmentStatsText, petsHtml, petModal, abyssItemFace, abyssItemModal } from './abyssBoardHtml.js';
import { ItemModal, gridCell, helpButton, itemModalHtml, modalButton } from './itemModal.js';
import { helpHtml } from './helpText.js';
import { damageShareHtml } from './damageShareHtml.js';
import { formatGemEffect } from '../core/abyss/abyssSkillEngine.js';
import { SkillBoardUI } from './SkillBoardUI.js';
import { socketInRun, unsocketInRun, unsocketAllInRun, swapSocketsInRun, mergeGemInRun, bulkMergeGemsInRun, selectPresetInRun } from '../core/abyss/abyssCommands.js';
import { autoEquipPlan, navAt, navStep, navWorn, nextGearSort } from '../core/gearSort.js';
import { petIcon } from './monsterArt.js';
import { poolEntry } from '../data/monsterPool.js';
import { elementIcon } from './elementBadge.js';
import { statusBadges } from './statusBadges.js';
import { abyssHeroStatuses, abyssMonsterStatuses } from '../core/statusList.js';
import { dropUrl, iconHtml, spriteIcon } from './assetLoader.js';
import { DialogueBox, TALK_ART } from './DialogueBox.js';
import { GATE_KEY, REFUGE_LINES } from '../data/abyssRefuge.js';
import { TRIAL_SHOP } from '../data/trialShop.js';
import { ABYSS_VILLAGES, FAR_VILLAGE, KEEPER_SHOP, SPRING_BLESSINGS } from '../data/abyssVillages.js';
import { VILLAGE_STORY } from '../data/abyssStory.js';
import { ABYSS_CONSUMABLES } from '../data/abyssEquipment.js';
import { closeButton, wireOverlayDismiss } from './overlayDismiss.js';
import { gemPic, tierColorOf } from './runeArt.js';
import { PointerOwner, ActionGate, acceptsClick } from '../core/inputGate.js';

const TOAST_COLORS = { gold: '#e0a94c', danger: '#ff5a5a', big: '#5fc8f0' };
const SKULL = '<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M2 0h5v1h1v1h1v4H8v1H7v2H6V8H5v1H4V8H3v1H2V7H1V6H0V2h1V1h1zM2 3v2h2V3zM5 3v2h2V3z"/></svg>';
const ACTION_KEYS = ['q', 'e', 'dash', 'interact']; // 누르는 순간 발동하는 행동 버튼
const STICK_RADIUS = 46; // 가상 조이스틱이 움직이는 반경(px)
// [F] 안내 버튼 글자 (가까운 오브젝트 종류별)
const INTERACT_LABEL = { chest: '상자 열기', merchant: '상인과 거래', portal: '포탈 진입', retreat: '후퇴 포탈', exit: '복귀 포탈',
  tablet: '석판 읽기', signpost: '이정표 읽기', elder: '장로와 대화', scholar: '학자와 대화', keeper: '암시장 거래', spring: '샘물 마시기', warpgate: '차원문 열기', guide: '차원문 안내',
  anvil: '모루 쓰기', compass: '나침반 보기', furnace: '화로에 담금질', smith: '대장장이와 거래', supply: '보급 상자 열기', gate: '석문 살피기' };
const CONSUMABLE_ART = { healPotion: 'item_heal_potion', minerLantern: 'item_miner_lantern' }; // 상인 소모품 그림
const MAP_ART = { ...TALK_ART, village: 'obj_village_campfire' }; // 6M 지도 아이콘

/**
 * 심연 탐사 HUD (HTML, MVP 5A). 상태를 읽어 그리고 입력은 콜백으로만 보낸다
 * - 왼쪽 위: 직업 초상화·체력·경험치·펫·깊이 / 오른쪽 위: 전리품 / 위 가운데: 지도·정비·귀환·일시정지 아이콘 (6K, 7E-1)
 * - 아래: 장착한 스킬 아이콘이 보이는 Q·E·대시 칸 / 터치 기기: 왼쪽 가상 조이스틱, 오른쪽 공격·대시 버튼
 * - 창: 스탯/스킬, 전체 지도(끌어서 이동), 귀환 확인, 결과
 */
export class AbyssHudView {
  constructor(callbacks) {
    this.cb = callbacks;
    // 5B 핫픽스: 탐사 중에도 로비와 같은 끌어 놓는 6소켓 보드
    this.skillBoard = new SkillBoardUI({
      send: (command) => {
        const r = this.cb.onBoard(command);
        if (r.ok) this._renderPanel();
        return r;
      },
      commands: { socket: socketInRun, unsocket: unsocketInRun, unsocketAll: unsocketAllInRun, swap: swapSocketsInRun, merge: mergeGemInRun, mergeAll: bulkMergeGemsInRun, preset: selectPresetInRun },
      notify: (text, kind) => this.toast(text, { error: 'danger', craft: 'gold' }[kind] ?? kind),
      sound: (name) => this.cb.onSfx?.(name),
    });
    this.root = document.getElementById('abyss-hud');
    this.root.innerHTML = TEMPLATE;
    this.root.hidden = false;
    for (const el of this.root.querySelectorAll('[data-hud-icon]')) el.innerHTML = iconHtml(el.dataset.hudIcon, el.textContent);
    bindLootGrid(this.root.querySelector('.ab-result-body'));
    document.body.classList.add('in-abyss');
    this.q = (sel) => this.root.querySelector(sel);
    this.picks = new PickToast(() => [this.q('.ab-status'), this.q('.ab-boss'), ...this.root.querySelectorAll('.fx-badges'), document.querySelector('#dps-hud .dps-panel')]);
    this.minimap = new AbyssMinimapView(this.root, { collapsed: callbacks.minimapCollapsed, onFold: callbacks.onMinimapFold }); // 7F
    this.perkGuard = new CardGuard(); // 7E-3 회차 특성 카드
    this.cache = {};
    this.modal = null;
    this.itemModal = new ItemModal(this.root, { onClose: () => { this.item = null; }, onNav: (dir) => this._navItem(dir) });
    this.gearKeys = []; // 7E-3 정비 창 가방에 놓인 순서의 uid
    this.item = null; // 팝업에 띄운 것 { uid, nav? } 장비 (nav: 가방에서의 자리) | { index } 상점 상품
    this.touch = window.matchMedia('(pointer: coarse)').matches;
    this.root.classList.toggle('touch', this.touch);
    this.talk = new DialogueBox(this.q('[data-modal="talk"]'), {
      onChoose: (id, kind) => {
        this.closeModal();
        this.cb.onTalkChoice(id, kind);
      },
      onClose: () => this.closeModal(),
      onPage: () => this.cb.onSfx?.('click'),
    });
    this.mapIcons = Object.fromEntries(Object.entries(MAP_ART).filter(([, name]) => dropUrl(name)).map(([kind, name]) => {
      const img = new Image();
      img.src = dropUrl(name);
      return [kind, img];
    }));
    this.root.onclick = (e) => this._click(e);
    // 6B 멀티터치: 조이스틱·[공격]은 각자 손가락 하나(pointerId)를 독점하고, Q·E·대시·[F]는 누르는 순간 발동
    this.stickPointer = new PointerOwner();
    this.attackPointer = new PointerOwner();
    this.gate = new ActionGate(ABYSS_VIEW.actionDedupMs);
    this._bindHold('[data-ab="attack"]', this.attackPointer, (held) => this.cb.onAttack(held));
    this._bindActions();
    this._bindStick();
    this._bindMapDrag();
    // 손가락으로 처음 만지면 터치 조작을 보여 준다
    this.onFirstTouch = () => {
      if (this.touch) return;
      this.touch = true;
      this.root.classList.add('touch');
    };
    window.addEventListener('touchstart', this.onFirstTouch, { passive: true });
    // 누름이 시작된 때. 창을 연 바로 그 손가락의 click이 새 창의 단추까지 누르지 않게 견준다
    this.pressAt = 0;
    this.modalAt = -1;
    this.onPress = () => { this.pressAt = performance.now(); };
    window.addEventListener('pointerdown', this.onPress, { capture: true, passive: true });
  }

  destroy() {
    this.picks.destroy();
    this.perkGuard.destroy();
    this.skillBoard.closeAll();
    window.removeEventListener('touchstart', this.onFirstTouch);
    window.removeEventListener('pointerdown', this.onPress, { capture: true });
    this.root.hidden = true;
    this.root.innerHTML = '';
    this.root.onclick = null;
    document.body.classList.remove('in-abyss');
  }

  get isPaused() {
    return this.modal !== null;
  }

  // ── 입력 ─────────────────────────────────────────────

  _click(e) {
    const el = e.target.closest('[data-ab], [data-action]');
    if (!el || el.disabled) return;
    if (e.detail > 0 && this.pressAt <= this.modalAt && el.closest('.ab-modal')) return; // 창이 열리기 전에 시작한 누름
    if (el.dataset.action === 'run-perk') {
      if (!this.perkGuard.allows(e)) return; // 7E-3 뜬 지 450ms가 지나 새로 누른 것만
      this.cb.onPerk(Number(el.dataset.level), el.dataset.id);
      this._renderPanel();
      return;
    }
    if (['run-equip', 'run-unequip', 'run-dismantle', 'run-lock', 'run-pet-equip', 'run-pet-unequip'].includes(el.dataset.action)) {
      if (this.item?.nav !== undefined) this.item.worn = el.dataset.action === 'run-equip' || (this.item.worn && el.dataset.action !== 'run-dismantle'); // 방금 낀 것은 계속 보인다
      this.cb.onEquipment(el.dataset.action, el.dataset);
      if (el.dataset.action === 'run-unequip' || (['run-equip', 'run-dismantle'].includes(el.dataset.action) && this.item?.nav === undefined)) this.itemModal.close();
      this._renderPanel();
      return;
    }
    switch (el.dataset.action) {
      case 'run-item':
        this.item = { uid: Number(el.dataset.uid) };
        if (this.gearKeys.includes(this.item.uid)) this.item.nav = this.gearKeys.indexOf(this.item.uid);
        return void this._renderItem();
      case 'run-sort':
        this.cb.onSort(nextGearSort(this.cb.gearSort()));
        return void this._renderPanel();
      case 'run-auto':
        this.cb.onEquipment('run-auto', { uids: autoEquipPlan({ abyss: this.state.profile }, HERO).map((p) => p.item.uid) });
        return void this._renderPanel();
      case 'run-pet':
        this.item = { pet: el.dataset.id };
        return void this._renderItem();
      case 'shop-item':
        this.item = { index: Number(el.dataset.index) };
        return void this._renderItem();
      case 'shop-buy':
        this.cb.onBuy(Number(el.dataset.index));
        this.itemModal.close();
        return void this._renderShop();
      case 'help':
        return void this.itemModal.show(helpHtml(el.dataset.key));
      default:
    }
    if (ACTION_KEYS.includes(el.dataset.ab)) {
      // 손가락·마우스로 누른 버튼은 pointerdown에서 이미 발동했다. 키보드(Enter·Space)·보조 기기 click만 받는다
      if (acceptsClick(e.detail)) this.fireAction(el.dataset.ab, 'click');
      return undefined;
    }
    switch (el.dataset.ab) {
      case 'talk-next':
        el.blur(); // 뒤이어 누르는 Space가 버튼까지 누르지 않게
        return this.talk.next();
      case 'bless':
        return this.talk.choose(el.dataset.id);
      case 'panel':
        return this.toggleModal('panel');
      case 'mini-fold':
        el.blur(); // 뒤이어 누르는 Space(공격)가 단추까지 누르지 않게
        return this.minimap.toggle();
      case 'map':
        el.blur();
        return this.toggleModal('map');
      case 'return':
        return this.toggleModal('confirm');
      case 'return-yes':
        this.closeModal();
        return this.cb.onReturn();
      case 'close':
        return this.closeModal();
      case 'portal-yes':
        this.closeModal();
        return this.cb.onEnterPortal();
      case 'warp-go':
        this.closeModal();
        return this.cb.onWarp(Number(el.dataset.depth));
      case 'pause':
        return this.cb.onPauseMenu();
      case 'auto':
        el.blur(); // 뒤이어 누르는 Space(공격)가 칩까지 누르지 않게
        return this.cb.onAutoCast(el.dataset.slot);
      case 'to-hub':
        return this.cb.onToHub();
      default:
        return undefined;
    }
  }

  /**
   * 행동 하나를 발동한다. source가 다른 경로(키보드·버튼 click·버튼 pointerdown)에서 같은 동작이
   * actionDedupMs 안에 또 오면 무시한다. AbyssScene의 키보드 단축키(data/abyssControls.js)도 이 문을 지난다
   */
  fireAction(key, source) {
    if (!this.gate.fire(key, source, performance.now())) return false;
    if (key === 'q' || key === 'e') this.cb.onSkill(key);
    else if (key === 'dash') this.cb.onDash();
    else if (key === 'interact') this.cb.onInteract();
    return true;
  }

  /** Q·E·대시·[F]: 손가락이 닿는 순간(pointerdown) 발동. 조이스틱을 쥔 채 다른 손가락으로 눌러도 바로 나간다 */
  _bindActions() {
    for (const key of ACTION_KEYS) {
      const el = this.q(`[data-ab="${key}"]`);
      el.addEventListener('pointerdown', (e) => {
        if (e.button > 0 || el.disabled || el.hidden) return;
        e.preventDefault(); // 초점·길게 누르기 메뉴·뒤따르는 마우스 흉내 이벤트를 막는다
        e.stopPropagation();
        this.fireAction(key, 'pointer');
      });
    }
  }

  /** 누르고 있는 동안 true (마우스·터치 모두). owner가 쥔 손가락의 해제만 받는다 */
  _bindHold(sel, owner, fn) {
    const el = this.q(sel);
    const on = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!owner.claim(e.pointerId)) return;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // 캡처를 못 해도 pointerId 비교로 다른 손가락은 걸러진다
      }
      el.classList.add('held');
      fn(true);
    };
    const off = (e) => {
      if (!owner.release(e.pointerId)) return;
      el.classList.remove('held');
      fn(false);
    };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('lostpointercapture', off);
  }

  /** 왼쪽 아래 가상 조이스틱: 누른 곳에서 끄는 방향과 거리로 이동 (쥔 손가락 하나만 따른다) */
  _bindStick() {
    const zone = this.q('.ab-stick-zone');
    const base = this.q('.ab-stick');
    const knob = this.q('.ab-stick i');
    const owner = this.stickPointer;
    let ox = 0;
    let oy = 0;
    const move = (e) => {
      if (!owner.owns(e.pointerId)) return;
      let dx = e.clientX - ox;
      let dy = e.clientY - oy;
      const len = Math.hypot(dx, dy);
      if (len > STICK_RADIUS) {
        dx = (dx / len) * STICK_RADIUS;
        dy = (dy / len) * STICK_RADIUS;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      // 데드존(반경의 10%) 안의 손떨림은 무시하고, 바깥은 0부터 다시 1까지 늘린다
      const dz = STICK_RADIUS * ABYSS_VIEW.stickDeadzone;
      const k = len < dz ? 0 : (Math.min(len, STICK_RADIUS) - dz) / (STICK_RADIUS - dz) / Math.max(1, Math.min(len, STICK_RADIUS));
      this.cb.onStick(dx * k, dy * k);
    };
    const end = (e) => {
      if (!owner.release(e.pointerId)) return;
      knob.style.transform = '';
      base.classList.remove('on');
      this.cb.onStick(0, 0);
    };
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!owner.claim(e.pointerId)) return; // 두 번째 손가락은 조이스틱을 빼앗지 않는다
      try {
        zone.setPointerCapture(e.pointerId);
      } catch {
        // 캡처 실패는 무시 (pointerId 비교로 충분)
      }
      const r = zone.getBoundingClientRect();
      ox = e.clientX;
      oy = e.clientY;
      base.style.left = `${e.clientX - r.left}px`;
      base.style.top = `${e.clientY - r.top}px`;
      base.classList.add('on');
    });
    zone.addEventListener('pointermove', move);
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    zone.addEventListener('lostpointercapture', end);
  }

  /** 지도 창: 끌어서 위아래로 움직인다 (휠·스크롤 막대도 된다) */
  _bindMapDrag() {
    const box = this.q('.ab-map-scroll');
    let drag = null;
    box.addEventListener('pointerdown', (e) => {
      drag = { id: e.pointerId, y: e.clientY, x: e.clientX, top: box.scrollTop, left: box.scrollLeft };
      box.setPointerCapture(e.pointerId);
    });
    box.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      box.scrollTop = drag.top - (e.clientY - drag.y);
      box.scrollLeft = drag.left - (e.clientX - drag.x);
    });
    const end = () => {
      drag = null;
    };
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', end);
  }

  // ── 창 ───────────────────────────────────────────────

  toggleModal(name) {
    if (document.body.classList.contains('dps-mode') && ['map', 'panel'].includes(name)) return; // 6Z 측정 중에는 세팅을 바꾸지 않는다
    if (this.modal === name) return this.closeModal();
    this.closeModal();
    this.modal = name;
    this.modalAt = performance.now();
    this.q(`[data-modal="${name}"]`).hidden = false;
    this._backdrop(name);
    if (name === 'panel') this._renderPanel();
    if (name === 'map') this._renderMap();
    this.cb.onPause?.(true);
    return undefined;
  }

  /** 창 뒤를 덮는 막. 바깥을 누르거나 ESC면 닫힌다 (결과 창만 단추로 나간다) */
  _backdrop(name) {
    this.picks.clear();
    const el = this.q('.ab-backdrop');
    const free = name !== 'result';
    el.hidden = false;
    wireOverlayDismiss(el, () => this.closeModal(), { closeOnBackdrop: free, closeOnEsc: free });
  }

  closeModal() {
    if (!this.modal || this.modal === 'result') return;
    this.skillBoard.closeAll();
    this.itemModal.close();
    this.q('.ab-backdrop').hidden = true;
    const was = this.modal;
    this.perkGuard.sync(null);
    this.q(`[data-modal="${this.modal}"]`).hidden = true;
    this.modal = null;
    this.cb.onPause?.(false);
    if (was === 'shop') this.cb.onCloseShop?.();
    if (was === 'talk') this.talk.finish();
  }

  /** 6M 대화창. 다른 창이 열려 있으면 닫고 연다 (결과 창 위에는 열지 않는다) */
  openTalk(talk) {
    if (this.modal === 'result') return;
    this.closeModal();
    this.toggleModal('talk');
    this.talk.open(talk);
  }

  /** 대화창이 열려 있으면 다음 장으로 넘기고 true (F·Space·Enter) */
  talkNext() {
    if (this.modal !== 'talk') return false;
    this.talk.next();
    return true;
  }

  /** 떠돌이 상인 창 (core가 shopOpen을 보냈을 때) */
  openShop() {
    if (this.modal !== 'shop') this.toggleModal('shop');
    this._renderShop();
  }

  /** 차원 포탈 확인 창 */
  askPortal(depth) {
    if (this.modal === 'portal') return;
    this.toggleModal('portal');
    this.q('.ab-portal-body').textContent = `${depth}m의 차원 석실로 들어갑니다. 히든 보스가 기다립니다. 한 번만 들어갈 수 있고, 위쪽 포탈로 나옵니다.`;
  }

  /** 6Y 고대 차원문 창: 열린 깊이를 한 번 눌러 바로 이동한다. 열린 곳이 없으면 짧은 안내만 */
  openWarp() {
    if (this.modal) return;
    const p = this.state.profile;
    const open = warpDepths(p);
    if (!open.length) {
      this.toast(`${ABYSS_MAP.bossEvery}m를 돌파하면 차원문이 열립니다`, 'gold');
      return;
    }
    this.toggleModal('warp');
    const last = preferredWarp(p);
    this.q('.ab-warp-body').innerHTML = open.map((d) => {
      const { name } = actInfo(actOfDepth(d));
      const on = d === last;
      return `<button type="button" data-ab="warp-go" data-depth="${d}" class="${on ? 'on' : ''}"><b>${d}m</b><span>${name}</span>${on ? `<em>${p.lastWarpDepth === d ? '최근' : '최고'}</em>` : ''}</button>`;
    }).join('');
    const hit = this.q('.ab-warp-body .on');
    hit.scrollIntoView({ block: 'nearest' });
    hit.focus({ preventScroll: true });
  }

  _renderShop() {
    const state = this.state;
    const stock = state?.shopStock;
    if (!stock) return;
    const avail = state.availableEssence;
    const shop = state.objects.find((o) => o.id === state.shop.id);
    const camp = shop.kind === 'keeper';
    const smith = shop.kind === 'smith';
    this.q('.ab-shop h2').textContent = smith ? '떠돌이 대장장이' : camp ? `${(ABYSS_VILLAGES[shop.village] ?? FAR_VILLAGE).name} · 암시장` : '떠돌이 상인';
    this.q('.ab-shop-say').textContent = `"${smith ? REFUGE_LINES.smith : camp ? VILLAGE_STORY[shop.village].keeper : '깊은 곳에서 건진 물건이라네. 정수만 있으면 뭐든 팔지.'}"`;
    const cells = stock.map((e, i) => {
      const f = this._goods(e);
      return `<li class="${e.sold ? 'sold' : e.price > avail ? 'poor' : ''}">${gridCell({ data: { action: 'shop-item', index: i }, picture: f.art, label: `${f.name} ◆${e.price}`, tier: f.tier, count: e.count ?? 0 })}${e.list && !e.sold ? `<s>◆${e.list}</s>` : ''}<b>${e.sold ? '판매 완료' : `◆${e.price}`}</b></li>`;
    }).join('');
    this.q('.ab-shop-body').innerHTML = `<p class="shop-purse">보유 <b class="gold">◆${avail}</b>${camp ? `<em class="sale">전 상품 -${KEEPER_SHOP.discount * 100}%</em>` : ''}${helpButton('shop')}</p><ul class="shop-grid">${cells}</ul>`;
    if (this.item?.index !== undefined) this._renderItem();
  }

  /** 상점 상품을 팝업 내용으로 (itemModalHtml의 값들) */
  _goods(e) {
    if (e.kind === 'equip') return abyssItemFace(this.state.profile, e.item);
    if (e.kind === 'gem') {
      const g = ABYSS_GEMS[e.id];
      return { rank: `T${e.tier ?? 1}`, name: g.name, tier: tierColorOf(e.tier ?? 1), art: gemPic(e.id), left: `<span class="im-tag">${g.rare ? '희귀 룬' : g.kind === 'active' ? '액티브' : '보조 룬'}</span>`,
        main: ['효과', formatGemEffect(e.id, 1, e.tier)], more: g.kind === 'active' ? g.desc : '' };
    }
    if (e.kind === 'material') return { name: lootName(e.id), art: dropIcon({ id: e.id }), badge: `×${e.count}`, effects: ['원정 강화 재료'] };
    if (e.kind === 'gateKey') return { name: GATE_KEY.name, art: pictureIcon('item_gate_key', '#8fe3ff'), effects: [GATE_KEY.desc] };
    if (e.kind === 'bundle') return { name: TRIAL_SHOP[e.id].name, art: pictureIcon(TRIAL_SHOP[e.id].sprite, '#5fc8f0'), effects: [Object.entries(e.materials).map(([id, n]) => `${lootName(id)} ×${n}`).join(' · ')] };
    const c = ABYSS_CONSUMABLES[e.id];
    return { name: c.name, art: pictureIcon(CONSUMABLE_ART[e.id], '#8fe3ff'), effects: [c.desc] };
  }

  /** 누른 장비·상품의 팝업 */
  _renderItem() {
    const { state, item } = this;
    if (item.index !== undefined) {
      const e = state.shopStock[item.index];
      const poor = e.price > state.availableEssence;
      this.itemModal.show(itemModalHtml({
        ...this._goods(e), cost: `<span class="${poor ? 'lack' : 'have'}">값 ${e.list ? `<s>◆${e.list}</s> ` : ''}◆${e.price}</span><span class="have">보유 ◆${state.availableEssence}</span>`,
        buttons: modalButton('shop-buy', e.sold ? '판매 완료' : '구매', { cls: 'primary', data: { index: item.index }, off: e.sold || poor }),
      }));
      return;
    }
    if (item.pet) {
      this.itemModal.show(petModal(state.profile, item.pet, { action: 'run' }));
      return;
    }
    let nav = null;
    if (item.nav !== undefined) {
      nav = (item.worn && navWorn(this.gearKeys, item.uid, item.nav)) || navAt(this.gearKeys, item.uid, item.nav);
      if (nav) Object.assign(item, { uid: nav.key, nav: nav.index, worn: !!nav.worn });
    }
    const it = (item.nav === undefined || nav) && state.profile.equipment.inventory.find((x) => x.uid === item.uid);
    if (it) this.itemModal.show(abyssItemModal(state.profile, it, { action: 'run' }), { nav });
    else this.itemModal.close();
  }

  /** 7E-3 장비 팝업의 ◀ ▶ */
  _navItem(dir) {
    if (this.item?.nav === undefined) return;
    const nav = navStep(this.gearKeys, this.item.nav, dir, this.item.worn);
    if (!nav) return;
    this.item = { uid: nav.key, nav: nav.index };
    this._renderItem();
  }

  _renderPanel() {
    const state = this.state;
    if (!state) return;
    const p = state.profile;
    const gear = equipmentHtml(p, { action: 'run', sort: this.cb.gearSort() });
    this.gearKeys = gear.keys;
    this.q('.ab-panel-body').innerHTML = `<section>${perksHtml(p, { action: 'run-perk' })}<h3>스탯 (Lv ${p.level} ${state.classDef.name})${helpButton('stats')}</h3>${rebirthChip(p)}${statsHtml(p)}</section>
      <section class="abyss-equip"><h3>심연 장비 <small>${gear.count}</small>${helpButton('equip')}</h3>${gear.slots}${gear.tools}<div class="bag-scroll">${gear.bag}</div></section>
      <section><h3>스킬 보드</h3><div class="sb-host"></div></section>
      <section class="abyss-pets"><h3>펫 & 아티팩트</h3>${petsHtml(p, { action: 'run' })}</section>`;
    this.skillBoard.mount(this.q('.ab-panel-body .sb-host'), p, state.stats);
    this.perkGuard.sync(this.modal === 'panel' ? this.q('.perk-cards') : null);
    if (this.item?.uid !== undefined || this.item?.pet) this._renderItem();
  }

  /** 전체 지도: 탐사한 칸만 색으로, 영웅·광맥·보스방 표시 */
  _renderMap() {
    const state = this.state;
    const map = state.map;
    const V = ABYSS_VIEW.minimap;
    const px = V.cellPx;
    const rows = Math.max(map.generatedRows, Math.ceil(state.hero.y) + 30);
    const canvas = this.q('.ab-map canvas');
    canvas.width = map.width * px;
    canvas.height = rows * px;
    canvas.style.width = `${canvas.width * 2}px`; // 도트가 번지지 않게 정수 배로 키운다
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = V.unseen;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const colors = {
      [T.empty]: V.empty, [T.rock]: V.rock, [T.hard]: V.hard, [T.goldVein]: V.gold, [T.crystalVein]: V.crystal,
      [T.gate]: V.gate, [T.wall]: V.wall, [T.secretCrack]: V.wall, [T.arena]: V.arena,
    };
    for (let y = 0; y < map.generatedRows; y++) {
      for (let x = 0; x < map.width; x++) {
        const f = map.fogAt(x, y);
        if (f === FOG.UNSEEN) continue;
        ctx.globalAlpha = f === FOG.VISIBLE ? 1 : 1 - V.explored * 0.5;
        ctx.fillStyle = colors[map.get(x, y)];
        ctx.fillRect(x * px, y * px, px, px);
      }
    }
    ctx.globalAlpha = 1;
    // 보스방 위치는 처음부터 안다 (50m마다). 차원 석실 안에서는 생략
    ctx.font = `${px * 2}px ${PIXEL.font}`;
    for (let g = ABYSS_MAP.bossEvery; !map.isDimension && g < rows; g += ABYSS_MAP.bossEvery) {
      ctx.strokeStyle = map.openGates.has(g) ? '#7fe3b0' : '#ff5a5a';
      ctx.lineWidth = 1;
      ctx.strokeRect((ABYSS_MAP.startX - ABYSS_MAP.arenaHalf) * px + 0.5, (g - ABYSS_MAP.arenaRows) * px + 0.5, (ABYSS_MAP.arenaHalf * 2 + 1) * px - 1, ABYSS_MAP.arenaRows * px);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fillText(`${g}m`, map.boundsOf(g - 1).left * px + 2, g * px - 2);
    }
    // 상자·상인·포탈 아이콘 (탐사한 칸에 있는 것만)
    const O = ABYSS_VIEW.minimapObjects;
    for (const o of state.activeObjects) {
      if (['campfire', 'tent', 'spring', 'elder', 'scholar', 'keeper', 'guide', 'torch', 'anvil', 'compass', 'furnace', 'smith', 'supply', 'gate'].includes(o.kind)) continue; // 마을은 아이콘 하나로
      if (map.fogAt(o.x, o.y) === FOG.UNSEEN || (o.kind === 'exit' && !o.active)) continue;
      const cx = (o.x + 0.5) * px;
      const cy = (o.y + 0.5) * px;
      if (o.kind === 'tablet' || o.kind === 'signpost') {
        ctx.globalAlpha = o.logId ? 0.55 : 1;
        this._mapIcon(ctx, o.kind, cx, cy);
        ctx.globalAlpha = 1;
      } else if (o.kind === 'chest') {
        ctx.fillStyle = o.opened ? O.chestOpened : O.chest;
        ctx.fillRect(cx - px * 0.8, cy - px * 0.6, px * 1.6, px * 1.2);
        if (!o.opened) {
          ctx.strokeStyle = '#000';
          ctx.strokeRect(cx - px * 0.8 + 0.5, cy - px * 0.6 + 0.5, px * 1.6 - 1, px * 1.2 - 1);
        }
      } else if (o.kind === 'merchant') {
        ctx.fillStyle = O.merchant;
        ctx.beginPath();
        ctx.moveTo(cx, cy - px * 1.2);
        ctx.lineTo(cx + px, cy + px * 0.8);
        ctx.lineTo(cx - px, cy + px * 0.8);
        ctx.fill();
      } else {
        ctx.strokeStyle = o.kind === 'portal' && o.used ? O.portalUsed : O.portal;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, px * 1.1, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1;
      }
    }
    // 7G 이번 탐사에서 틈을 뚫은 숨은 마을만 (뚫기 전에는 아무 표시도 없다)
    const L = ABYSS_VIEW.minimapVillage;
    if (!map.isDimension) {
      ctx.textAlign = 'center';
      for (const v of map.secrets.list) {
        if (!v?.open) continue;
        this._mapIcon(ctx, 'village', (v.x + 0.5) * px, (v.y + 0.5) * px, 1.5);
        for (const [color, off] of [[L.shadow, 1], [L.text, 0]]) {
          ctx.fillStyle = color;
          ctx.fillText(v.name, Math.min(canvas.width - px * 11, Math.max(px * 11, (v.x + 0.5) * px)) + off, (v.y - 5) * px + off);
        }
      }
      ctx.textAlign = 'left';
    }
    ctx.fillStyle = V.hero;
    ctx.beginPath();
    ctx.arc((state.hero.x + 0.5) * px, (state.hero.y + 0.5) * px, px * 1.1, 0, Math.PI * 2);
    ctx.fill();
    const box = this.q('.ab-map-scroll');
    requestAnimationFrame(() => {
      box.scrollTop = (state.hero.y + 0.5) * px * 2 - box.clientHeight / 2;
      box.scrollLeft = (state.hero.x + 0.5) * px * 2 - box.clientWidth / 2;
    });
    this.q('.ab-map-info').textContent = map.isDimension
      ? `차원 석실 (${state.depth}m 포탈) · 위쪽 파란 포탈로 후퇴`
      : `지금 ${floorName(state)} ${state.depth}m · 최고 ${state.profile.bestDepth}m · ■상자 ▲상인 ○포탈 · 끌어서 이동`;
  }

  _mapIcon(ctx, kind, cx, cy, mul = 1) {
    const img = this.mapIcons[kind];
    const s = ABYSS_VIEW.minimapVillage.iconPx * mul;
    if (img?.complete && img.naturalWidth) ctx.drawImage(img, cx - s / 2, cy - s / 2, s, s);
    else {
      ctx.fillStyle = ABYSS_VIEW.minimapVillage.text;
      ctx.fillRect(cx - 4, cy - 4, 8, 8);
    }
  }

  /** 판이 끝났을 때 결과 창 */
  showResult({ outcome, summary, settled, levelBefore }) {
    this.closeModal();
    this.modal = 'result';
    const dead = outcome === 'dead';
    const kept = settled.kept;
    // 6K 인벤토리 칸: 장비 → 젬·룬 → 재료 순서. 이름은 올리거나 누르면 뜬다
    const equips = (kept.equipment ?? []).map((uid) => settled.profile.equipment.inventory.find((x) => x.uid === uid)).filter(Boolean);
    const slots = [
      ...equips.map((it) => lootSlot({ kind: 'equip', base: it.base, tier: it.tier }, { note: equipmentStatsText(it) })),
      ...(kept.gear ?? []).map((g) => lootSlot({ kind: 'gear', id: g.recipe, rarity: g.rarity }, { note: '원정 장비' })),
      ...stackSlots('gem', kept.gems),
      ...stackSlots('rune', kept.runes ?? [], '원정 룬'),
      ...(kept.essence ? [lootSlot({ kind: 'essence' }, { count: kept.essence })] : []),
      ...Object.entries(kept.materials).map(([id, n]) => lootSlot({ kind: 'material', id }, { count: n })),
      ...Object.entries(kept.banked ?? {}).map(([id, n]) => lootSlot({ kind: 'material', id }, { count: n, note: '강화 재료' })),
    ];
    const ledger = summary.ledger;
    const spent = ledger && ledger.purchases.length
      ? `<h3>상인 거래</h3><p>${ledger.purchases.length}건 · 정수 ◆${ledger.spentRunEssence + ledger.spentProfileEssence} (이번 판 ${ledger.spentRunEssence} + 보유 ${ledger.spentProfileEssence})</p>` : '';
    const lost = dead ? [
      summary.loot.essence - kept.essence ? `정수 -${summary.loot.essence - kept.essence}` : null,
      ...Object.entries(summary.loot.materials).map(([id, n]) => (n - (kept.materials[id] ?? 0) ? `${lootName(id)} -${n - (kept.materials[id] ?? 0)}` : null)),
      settled.expLost ? `경험치 -${settled.expLost}` : null,
    ].filter(Boolean) : [];
    const slain = summary.slainBy && summary.slainBy.level < summary.slainBy.need ? summary.slainBy : null;
    const box = this.q('[data-modal="result"]');
    box.querySelector('h2').textContent = dead ? '쓰러졌습니다' : '무사히 귀환했습니다';
    box.querySelector('.ab-result-body').innerHTML = `
      <dl><div><dt>최대 깊이</dt><dd>${summary.maxDepth}m</dd></div><div><dt>처치</dt><dd>${summary.kills}</dd></div>
      <div><dt>부순 타일</dt><dd>${summary.blocks}</dd></div><div><dt>레벨</dt><dd>${levelBefore} → ${settled.profile.level}</dd></div>
      <div><dt>연 상자</dt><dd>${summary.chests ?? 0}</dd></div><div><dt>히든 보스</dt><dd>${summary.hiddenBossKills ?? 0}</dd></div></dl>
      ${slain ? `<p class="ab-advice"><b>${slain.name}</b> 권장 Lv ${slain.need} · 지금 Lv ${slain.level}<br><span class="small">보스방 위에서 레벨과 장비를 먼저 갖추면 수월합니다</span></p>` : ''}
      ${damageShareHtml(summary.share)}
      <h3>가져온 것</h3>${lootGrid(slots) || '<p>없음</p>'}${spent}
      ${dead ? `<h3 class="danger">잃은 것</h3><p>${lost.length ? lost.join(', ') : '없음'} <span class="muted small">(쌓이는 재료·정수 ${Math.round(deathLootLoss(summary.maxDepth) * 100)}%, 이번 레벨 경험치 ${Math.round(ABYSS_DEATH.expLoss * 100)}% · 젬·룬·장비·레벨은 지킴)</span></p>` : ''}`;
    box.hidden = false;
    this._backdrop('result');
    box.querySelector('button').focus();
  }

  /** 7B 회차 특성을 골랐다: 왼쪽 위 작은 칩 */
  pickedPerk({ id, name }) {
    this.picks.show({ id: `perk-${id}`, icon: pictureIcon(perkIconName(id), 'transparent'), text: `${name} 적용` });
  }

  /** 왼쪽 위 작은 알림 한 칩 (7E-1). 같은 말은 쌓지 않고 다시 띄운다. @param icon 그림 HTML */
  toast(text, kind = '', icon = '') {
    this.picks.show({ id: text, icon: icon || (kind === 'danger' ? pictureIcon('drop_boss_trophy', '#ff5a5a') : ''), text, color: TOAST_COLORS[kind] ?? '#4a5670' });
  }

  // ── 매 프레임 ───────────────────────────────────────

  update(state) {
    this.state = state;
    this.minimap.update(state);
    this.picks.place();
    const h = state.hero;
    const p = state.profile;
    const need = expRequired(p.level);
    const act = actInfo(state.act);
    this._set('.ab-bar.hp i', 'style.width', `${Math.max(0, (h.hp / h.maxHp) * 100)}%`);
    this._set('.ab-bar.hp s', 'style.width', `${Math.min(100, (h.shield / h.maxHp) * 100)}%`);
    // 6K: 맞은 만큼은 흰 막대가 늦게 따라 내려간다 (.ab-bar.hp u의 transition)
    this._set('.ab-bar.hp u', 'style.width', `${Math.max(0, (h.hp / h.maxHp) * 100)}%`);
    this._set('.ab-bar.hp span', 'textContent', `${Math.max(0, Math.ceil(h.hp))}/${h.maxHp}${h.shield ? ` +${h.shield}` : ''}`);
    this._set('.ab-bar.exp i', 'style.width', `${(p.exp / need) * 100}%`);
    this._set('.ab-bar.exp', 'title', `경험치 ${p.exp} / ${need}`);
    this._set('.ab-face u', 'innerHTML', spriteIcon('abyssClass', state.classDef.id) || state.classDef.name.slice(0, 1));
    this._set('.ab-face', 'title', `Lv ${p.level} ${state.classDef.name}`);
    this._set('.ab-level', 'textContent', `Lv${p.level}`);
    this._set('.ab-depth b', 'textContent', `${state.depth}m`);
    this._set('.ab-depth small', 'textContent', state.floor ? `${state.floor}층` : '');
    this._set('.ab-depth', 'title', `${state.dimension ? '차원 석실' : `Act ${state.act} ${act.name}`} · 지도 열기 (M)`);
    this._set('.ab-status > .fx-badges', 'innerHTML', statusBadges(abyssHeroStatuses(state))); // 7H
    // 6M 샘의 축복
    const bless = SPRING_BLESSINGS[state.blessing];
    this._set('.ab-bless', 'hidden', !bless);
    if (bless) this._set('.ab-bless', 'textContent', bless.desc);
    // 8A 나침반이 알려 준 틈 (열거나 지나치면 사라진다)과 석문 열쇠
    const { needle, gateKeys } = state;
    const pointing = needle && state.depth <= needle.to && !state.map.secrets?.at(needle.no).open;
    const notes = [pointing ? needle.side < 0 ? `◀ 틈 ${needle.from}~${needle.to}m` : `틈 ${needle.from}~${needle.to}m ▶` : '', gateKeys ? `석문 열쇠 ×${gateKeys}` : ''].filter(Boolean).join('\n');
    this._set('.ab-note', 'hidden', !notes);
    this._set('.ab-note', 'textContent', notes);
    this._showPets(p);
    // 6H: 고를 회차 특성이 있으면 정비 버튼에 배지만 단다 (전투를 멈추지 않는다)
    const perks = pendingPerks(p).length;
    this._set('[data-ab="panel"]', 'className', perks ? 'ico-btn alert' : 'ico-btn');
    this._set('[data-ab="panel"] .perk-badge', 'textContent', perks ? `특성 ${perks}` : '');
    this._set('[data-ab="panel"] .perk-badge', 'hidden', !perks);
    // 전리품
    const loot = state.loot;
    const chip = (cls, icon, name, n) => `<li class="${cls}" title="${name}">${icon}<b>${n}</b></li>`;
    const extra = loot.runes.length + loot.gear.length;
    const chips = [
      loot.essence ? chip('essence', dropIcon({ kind: 'essence' }), '심연의 정수', loot.essence) : '',
      ...[...Object.entries(loot.materials), ...Object.entries(loot.banked)].map(([id, n]) => chip('', dropIcon({ kind: 'material', id }), lootName(id), n)),
      ...Object.entries(countBy(loot.gems.map((g) => g.id))).map(([id, n]) => chip(`gem ${gemKindClass(id)}`, dropIcon({ kind: 'gem', id }), ABYSS_GEMS[id].name, n)),
      loot.equipment.length ? chip('equip', pictureIcon('hud_bag', slotColor({ kind: 'equip', tier: 3 })), '장비', loot.equipment.length) : '',
      extra ? chip('rune', dropIcon({ kind: 'rune' }), '원정 룬·장비', extra) : '',
    ].join('');
    const lossPct = Math.round(deathLootLoss(state.runStats.maxDepth) * 100);
    const risk = loot.essence || Object.keys(loot.materials).length
      ? `<li class="risk" title="지금 쓰러지면 재료·정수의 ${lossPct}%를 잃습니다">${SKULL}<b>-${lossPct}%</b></li>` : '';
    this._set('.ab-loot', 'innerHTML', chips + risk);
    if (this.lossPct && lossPct > this.lossPct) this.toast(`쓰러질 때 손실 ${lossPct}%로 증가`, 'danger');
    this.lossPct = lossPct;
    this._set('.ab-risk', 'textContent', `더 내려가다 쓰러지면 재료·정수 ${lossPct}%와 이번 레벨 경험치 ${Math.round(ABYSS_DEATH.expLoss * 100)}%를 잃습니다`);
    // 스킬 칸
    for (const s of state.skillSlots()) {
      const el = this.q(`[data-ab="${s.key}"]`);
      const ready = !s.cdMs;
      this._set(`[data-ab="${s.key}"] span`, 'textContent', s.name ?? '비어 있음');
      this._set(`[data-ab="${s.key}"]`, 'title', s.name ?? '비어 있음');
      this._set(`[data-ab="${s.key}"] .ic`, 'innerHTML', s.key === 'dash' ? iconHtml('hud_dash', '»') : s.gemId ? iconHtml(skillIconName(s.gemId), s.name?.slice(0, 2)) : '');
      // 커튼은 위 끝이 아래로 내려가며 그림을 드러낸다
      this._set(`[data-ab="${s.key}"] .cd`, 'style.height', `${s.maxMs ? (s.cdMs / s.maxMs) * 100 : 0}%`);
      if (ready && this.cache[`cool-${s.key}`]) this._flashSlot(el);
      this.cache[`cool-${s.key}`] = !ready;
      // 6C: 속성 색 테두리와 남은 초
      const element = s.key === 'dash' ? null : state.skills[s.key]?.element;
      const color = element ? cssColor(ABYSS_VIEW.elements[element] ?? 0xe2b65a) : '#8fe3ff';
      if (this.cache[`el-${s.key}`] !== color) {
        this.cache[`el-${s.key}`] = color;
        el.style.setProperty('--el', color);
      }
      if (s.key !== 'dash') {
        this._set(`[data-ab="${s.key}"] .ab-el`, 'innerHTML', element ? iconHtml(`icon_elem_${element}`) : '');
        // 7E-1 자동 영창 칩: 켜짐 금색, 꺼짐 회색, 안전 구역·창에서 쉬는 동안은 옅은 금색
        const chip = `.ab-auto[data-slot="${s.key}"]`;
        this._set(chip, 'hidden', typeof s.auto !== 'boolean');
        this._set(chip, 'ariaPressed', String(!!s.auto));
        this._set(chip, 'title', `자동 영창 ${!s.auto ? '꺼짐' : state.inSafeZone ? '대기 중 (안전 구역)' : '켜짐'}`);
        this._set(chip, 'className', `ab-auto${s.auto ? ' lit' : ''}${s.auto && state.inSafeZone ? ' rest' : ''}`);
      }
      this._set(`[data-ab="${s.key}"] em`, 'textContent', ready ? '' : s.cdMs >= 1000 ? String(Math.ceil(s.cdMs / 1000)) : (s.cdMs / 1000).toFixed(1));
      el.classList.toggle('cooling', !ready);
      el.classList.toggle('ready', ready && !!s.name);
      el.classList.toggle('empty', !s.name);
      el.classList.toggle('runeword', !!s.runeword);
    }
    const basic = cssColor(ABYSS_VIEW.elements[state.stats.basicElement] ?? 0xe2b65a);
    if (this.cache.basic !== basic) {
      this.cache.basic = basic;
      this.q('[data-ab="attack"]').style.setProperty('--el', basic);
    }
    this._set('[data-ab="attack"] .ab-el', 'innerHTML', elementIcon(state.stats.basicElement));
    // [F] 안내 버튼: 가까이 쓸 수 있는 것이 있을 때만
    const near = state.nearbyInteractable();
    this._set('[data-ab="interact"]', 'hidden', !near);
    if (near) this._set('[data-ab="interact"] span', 'textContent', INTERACT_LABEL[near.kind] ?? '상호작용');
    // 보스 막대
    const boss = state.boss;
    this._set('.ab-boss', 'hidden', !boss);
    if (boss) {
      this._set('.ab-boss b', 'innerHTML', `<i>${boss.hidden ? '히든 보스' : `Act ${boss.act} 보스`} · </i>${boss.def.name}`);
      this._set('.ab-boss', 'className', boss.phase2 ? 'ab-boss phase2' : 'ab-boss');
      this._set('.ab-boss em', 'hidden', !boss.phase2);
      this._set('.ab-boss .face', 'innerHTML', spriteIcon('abyssBoss', boss.def.id));
      this._set('.ab-boss .fx-badges', 'innerHTML', statusBadges(abyssMonsterStatuses(boss, state.timeMs)));
      this._set('.ab-bar.boss i', 'style.width', `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`);
    }
  }

  /** 동행 펫 3칸 미니 초상화. 잠긴 칸은 어둡게, 빈 칸은 테두리만 */
  _showPets(profile) {
    const open = petSlotCount(profile);
    const { activeSlots, captured } = profile.pets;
    const key = `${open}|${activeSlots.map((id) => `${id}${captured[id]?.level ?? ''}`)}`;
    if (this.cache.pets === key) return;
    this.cache.pets = key;
    this.q('.ab-pets').innerHTML = activeSlots.map((id, i) => {
      if (i >= open) return '<li class="locked" title="잠긴 동행 칸"></li>';
      if (!id) return '<li title="빈 동행 칸"></li>';
      return `<li class="on" title="${poolEntry(id).name} Lv.${captured[id].level}">${petIcon(id, '')}</li>`;
    }).join('');
  }

  /** 재사용 대기가 끝난 순간 금색 테두리를 한 번 번쩍인다 */
  _flashSlot(el) {
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }

  /** 바뀐 값만 DOM에 쓴다 */
  _set(sel, prop, value) {
    const key = `${sel}|${prop}`;
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    const el = this.q(sel);
    if (!el) return;
    if (prop.startsWith('style.')) el.style[prop.slice(6)] = value;
    else el[prop] = value;
  }
}

const floorName = (state) => (state.floor ? `${state.floor}층` : '입구');
const countBy = (list) => list.reduce((acc, id) => ({ ...acc, [id]: (acc[id] || 0) + 1 }), {});

const TEMPLATE = `
  <div class="ab-status">
    <div class="ab-face"><u></u><b class="ab-level"></b></div>
    <div class="ab-vitals">
      <div class="ab-bar hp"><u></u><i></i><s></s><span></span></div>
      <div class="ab-bar exp"><i></i></div>
      <div class="ab-line"><ul class="ab-pets" aria-label="동행 펫"></ul><button type="button" class="ab-depth" data-ab="map" aria-label="지도 열기"><span data-hud-icon="hud_map">깊이</span><small></small><b></b></button></div>
      <p class="ab-bless" hidden></p>
      <p class="ab-bless ab-note" hidden></p>
    </div>
    <span class="fx-badges"></span>
  </div>
  <nav class="ab-top" aria-label="메뉴">
    <button type="button" class="ico-btn" data-ab="map" title="전체 지도 (M)" aria-label="전체 지도"><span data-hud-icon="hud_map">지도</span><kbd>M</kbd></button>
    <button type="button" class="ico-btn" data-ab="panel" title="회차 특성·장비·스킬 보드 (Tab)" aria-label="정비"><span data-hud-icon="hud_bag">정비</span><kbd>Tab</kbd><b class="perk-badge" hidden></b></button>
    <button type="button" class="ico-btn" data-ab="return" title="귀환: 전리품을 모두 들고 거점으로" aria-label="귀환"><span data-hud-icon="hud_portal">귀환</span></button>
    <button type="button" class="ico-btn pause-btn" data-ab="pause" title="일시정지 (Esc)" aria-label="일시정지"></button>
  </nav>
  <div class="ab-mini"><button type="button" class="ab-mini-map" data-ab="map" title="전체 지도 (M)" aria-label="미니맵, 누르면 전체 지도"><canvas></canvas></button><button type="button" class="ab-mini-fold" data-ab="mini-fold"><span data-hud-icon="hud_map">지도</span></button></div>
  <div class="ab-mid">
    <div class="ab-boss" hidden><span class="face"></span><div><span class="ab-boss-name"><b></b><em hidden>2페이즈</em></span><div class="ab-bar boss"><i></i><s style="left:${ABYSS_BOSS_RULES.phase2At * 100}%"></s></div></div><span class="fx-badges"></span></div>
  </div>
  <ul class="ab-loot" aria-label="이번 탐사 전리품"></ul>
  <div class="ab-skills">
    ${['q', 'e', 'dash'].map((key) => `<div class="ab-slot">${key === 'dash' ? '' : `<button type="button" class="ab-auto" data-ab="auto" data-slot="${key}" aria-label="${key.toUpperCase()} 자동 영창" hidden><small>AUTO</small></button>`}<button type="button" data-ab="${key}"><u class="ic"></u><s class="cd"></s>${key === 'dash' ? '' : '<u class="ab-el"></u>'}<em></em><b data-touch="${{ q: 'Q', e: 'E', dash: '대시' }[key]}">${KEY[key]}</b><span></span></button></div>`).join('')}
  </div>
  <div class="ab-stick-zone" aria-hidden="true"><div class="ab-stick"><i></i></div></div>
  <div class="ab-touch-buttons">
    <button type="button" data-ab="attack" class="big" aria-label="공격"><u class="ic" data-hud-icon="hud_attack">공격</u><u class="ab-el"></u></button>
  </div>
  <button type="button" class="ab-interact" data-ab="interact" hidden><b>F</b><span></span></button>
  <p class="ab-help">WASD·방향키 이동 · ${KEY.attack} 공격·채굴 (마우스 누르기도 됨) · ${KEY.q} ${KEY.e} 스킬 · ${KEY.dash} 대시 · F 상호작용 · M 지도 · Tab 스탯</p>
  <div class="ab-backdrop" hidden></div>
  <section class="ab-modal" data-modal="panel" role="dialog" aria-label="스탯과 스킬" hidden>
    <header class="box-head"><h2>스탯 / 스킬</h2>${closeButton('data-ab="close"')}</header><div class="ab-scroll"><div class="ab-panel-body"></div></div>
    <div class="foot"><button type="button" data-ab="close">닫기</button></div>
  </section>
  <section class="ab-modal ab-map" data-modal="map" role="dialog" aria-label="전체 지도" hidden>
    <header class="box-head"><h2>심연 지도</h2>${closeButton('data-ab="close"')}</header><p class="ab-map-info muted"></p>
    <div class="ab-map-scroll"><canvas></canvas></div>
    <div class="foot"><button type="button" data-ab="close">닫기</button></div>
  </section>
  <section class="ab-modal ab-shop" data-modal="shop" role="dialog" aria-label="떠돌이 상인" hidden>
    <header class="box-head"><h2>떠돌이 상인</h2>${closeButton('data-ab="close"')}</header><div class="ab-scroll"><p class="muted small ab-shop-say"></p><div class="ab-shop-body"></div></div>
    <div class="foot"><button type="button" data-ab="close">거래 끝내기</button></div>
  </section>
  <section class="ab-modal ab-talk" data-modal="talk" role="dialog" aria-label="대화" hidden></section>
  <section class="ab-modal" data-modal="portal" role="alertdialog" aria-label="차원 포탈" hidden>
    <header class="box-head"><h2>차원 포탈에 들어갈까요?</h2>${closeButton('data-ab="close"')}</header><p class="ab-portal-body"></p>
    <div class="foot"><button type="button" data-ab="close">그만두기</button><button type="button" class="primary" data-ab="portal-yes">진입</button></div>
  </section>
  <section class="ab-modal ab-warp" data-modal="warp" role="dialog" aria-label="고대 차원문" hidden>
    <header class="box-head"><h2>고대 차원문</h2>${closeButton('data-ab="close"')}</header><div class="ab-scroll"><div class="ab-warp-body"></div></div>
  </section>
  <section class="ab-modal" data-modal="confirm" role="alertdialog" aria-label="귀환 확인" hidden>
    <header class="box-head"><h2>거점으로 귀환할까요?</h2>${closeButton('data-ab="close"')}</header><p>이번 탐사의 전리품을 모두 가져갑니다</p><p class="ab-risk"></p>
    <div class="foot"><button type="button" data-ab="close">계속 탐사</button><button type="button" class="primary" data-ab="return-yes">귀환</button></div>
  </section>
  <section class="ab-modal" data-modal="result" role="dialog" aria-label="탐사 결과" hidden>
    <h2></h2><div class="ab-scroll"><div class="ab-result-body"></div></div>
    <div class="foot"><button type="button" class="primary" data-ab="to-hub">거점으로</button></div>
  </section>`;
