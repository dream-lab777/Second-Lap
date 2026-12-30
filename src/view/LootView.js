import { MATERIALS } from '../data/materials.js';
import { RUNES } from '../data/runes.js';
import { RECIPES } from '../data/forge.js';
import { ABYSS_GEMS } from '../data/abyssSkills.js';
import { GEAR_RARITIES } from '../data/gearDrops.js';
import { ToastStack } from './toastStack.js';
import { LOOT_TOAST, MATERIAL_VIEW, RAID_VIEW, toWorld } from './theme.js';
import { dropIcon, gradeOf, gradeTag, pictureIcon, slotColor } from './dropArt.js';

const $ = (id) => document.getElementById(id);
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 재료·룬·장비·심연 젬 이름 */
export const lootName = (id) => (MATERIALS[id] ?? RUNES[id] ?? RECIPES[id] ?? ABYSS_GEMS[id])?.name ?? id;

/** 재료·룬·젬 아이콘 (6K: 글자 약칭 대신 드롭 그림) */
export const materialIcon = (id) => dropIcon({ id });

const GEAR_KEY = /^gear[1-5]$/;
/** 전리품 칸 아이콘: 재료·룬, 또는 'gear2'처럼 희귀도로 묶은 장비 */
const lootIcon = (id) => (GEAR_KEY.test(id) ? pictureIcon('hud_attack', slotColor({ kind: 'gear', rarity: Number(id.slice(4)) })) : materialIcon(id));

/**
 * 이번 판 전리품 표시 (MVP 4.5A, 6O 획득 칩).
 * 바닥에 떨어진 드롭(DropView)이 흡수될 때 그 자리에서 포물선을 그리며 오른쪽 위 전리품 칸으로 날아간다 (6K).
 * 도착하면 작은 획득 칩이 잠깐 떴다 사라진다 (6O). 이번 판에 모은 전부는 유물 창의 [이번 판 전리품] 탭에서 본다
 */
export class LootView {
  constructor(scene) {
    this.scene = scene;
    this.stack = new ToastStack({ ttlMs: LOOT_TOAST.ms, max: window.innerWidth < LOOT_TOAST.phonePx ? LOOT_TOAST.maxPhone : LOOT_TOAST.max });
    this.timer = null;
    this.layer = $('loot-fly');
    this.list = $('loot-hud');
    this.layer.replaceChildren();
    this.list.replaceChildren();
  }

  /** @param raw core의 lootGained 이벤트 { id, count, x, y, kind?, rarity?, tier? }. x·y는 날아가기 시작하는 칸. 장비는 희귀도별로 한 칸에 모은다 */
  gain(raw) {
    const e = raw.kind === 'gear' ? { ...raw, id: `gear${raw.rarity}` } : raw;
    if (e.x === null || calm()) {
      this._add(e.id, e.count);
      return;
    }
    const from = this._screenOf(e.x, e.y);
    const icon = document.createElement('span');
    icon.className = 'loot-drop';
    icon.innerHTML = `${dropIcon(raw)}${e.count > 1 ? `<b>×${e.count}</b>` : ''}`;
    icon.style.left = `${from.x}px`;
    icon.style.top = `${from.y}px`;
    this.layer.append(icon);
    const to = this._slotOf(e.id);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const lift = -Math.max(60, Math.abs(dx) * 0.25);
    icon.animate([
      { transform: 'translate(-50%, -50%) scale(1)' },
      { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 + lift}px)) scale(0.95)`, offset: 0.5 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.7)`, opacity: 0.9 },
    ], { duration: MATERIAL_VIEW.flyMs, easing: 'ease-in', fill: 'forwards' }).finished.then(() => {
      icon.remove();
      this._add(e.id, e.count);
    }).catch(() => icon.remove());
  }

  /**
   * 파편 뭉치 (토벌전 페이즈·그로기, MVP 4.5C): 보스 자리에서 사방으로 튀었다가 아래 파편 숫자로 빨려 들어간다.
   * 파편은 core가 이미 더했으므로 화면 연출만 한다
   */
  shardBurst(x, y, amount) {
    const target = $('shards');
    if (calm() || !target) return;
    const from = this._screenOf(x, y);
    const to = target.getBoundingClientRect();
    const tx = to.left + to.width / 2;
    const ty = to.top + to.height / 2;
    const n = RAID_VIEW.shardChunks;
    for (let i = 0; i < n; i++) {
      const chunk = document.createElement('span');
      chunk.className = 'shard-chunk';
      chunk.innerHTML = `${dropIcon({ kind: 'shard' })}${i === 0 ? `<b>+${amount}</b>` : ''}`;
      chunk.style.left = `${from.x}px`;
      chunk.style.top = `${from.y}px`;
      this.layer.append(chunk);
      const angle = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const out = 40 + Math.random() * 40;
      const ox = Math.cos(angle) * out;
      const oy = Math.sin(angle) * out - 20;
      chunk.animate([
        { transform: 'translate(-50%, -50%) scale(0.3)', opacity: 0 },
        { transform: `translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px)) scale(1.1)`, opacity: 1, offset: 0.3 },
        { transform: `translate(calc(-50% + ${ox}px), calc(-50% + ${oy + 8}px)) scale(1)`, opacity: 1, offset: 0.45 },
        { transform: `translate(calc(-50% + ${tx - from.x}px), calc(-50% + ${ty - from.y}px)) scale(0.5)`, opacity: 0.8 },
      ], { duration: 900 + i * 35, easing: 'ease-in', fill: 'forwards' }).finished.then(() => {
        chunk.remove();
        if (i !== n - 1) return;
        target.classList.remove('bump');
        void target.offsetWidth;
        target.classList.add('bump');
      }).catch(() => chunk.remove());
    }
  }

  /** 판이 끝나 장면을 떠날 때 날아가던 아이콘을 지운다 */
  clear() {
    clearTimeout(this.timer);
    this.layer.replaceChildren();
    this.list.replaceChildren();
  }

  _add(id, count) {
    const { row, dropped } = this.stack.add(id, count, performance.now());
    for (const old of dropped) this._row(old)?.remove();
    let el = this._row(id);
    if (!el) {
      el = document.createElement('li');
      el.dataset.id = id;
      el.title = GEAR_KEY.test(id) ? `${GEAR_RARITIES[id.slice(4)].name} 장비` : lootName(id);
      const grade = GEAR_KEY.test(id) ? null : gradeOf({ id });
      el.className = grade ? `g-${grade}` : id === 'gear5' ? 'mythic' : '';
      el.innerHTML = `${lootIcon(id)}${gradeTag(grade)}<b></b>`;
      this.list.append(el);
    }
    el.querySelector('b').textContent = `×${row.count}`;
    el.classList.remove('bump');
    void el.offsetWidth; // 애니메이션 다시 시작
    el.classList.add('bump');
    this._schedule();
  }

  _row(id) {
    return this.list.querySelector(`[data-id="${id}"]:not(.out)`);
  }

  /** 다음 칩이 사라질 때에 맞춰 한 번만 깨어난다 */
  _schedule() {
    clearTimeout(this.timer);
    const wait = this.stack.nextIn(performance.now());
    if (wait === null) return;
    this.timer = setTimeout(() => {
      for (const id of this.stack.expire(performance.now())) {
        const el = this._row(id);
        el?.classList.add('out');
        setTimeout(() => el?.remove(), LOOT_TOAST.fadeMs);
      }
      this._schedule();
    }, wait + 1);
  }

  /** 월드 칸 좌표 → 화면(페이지) 좌표 */
  _screenOf(x, y) {
    const cam = this.scene.cameras.main;
    const rect = this.scene.game.canvas.getBoundingClientRect();
    const sx = (toWorld(x) - cam.worldView.x) * cam.zoom;
    const sy = (toWorld(y) - cam.worldView.y) * cam.zoom;
    return { x: rect.left + sx * (rect.width / cam.width), y: rect.top + sy * (rect.height / cam.height) };
  }

  /** 날아갈 곳: 떠 있는 같은 재료 칩, 없으면 칩 줄 맨 아래 */
  _slotOf(id) {
    const row = this._row(id)?.querySelector('.mat-icon');
    const rect = (row ?? this.list).getBoundingClientRect();
    return row ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: rect.right - 24, y: rect.bottom + 14 };
  }
}
