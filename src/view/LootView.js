import { MATERIALS } from '../data/materials.js';
import { RUNES } from '../data/runes.js';
import { RECIPES } from '../data/forge.js';
import { ABYSS_GEMS } from '../data/abyssSkills.js';
import { GEAR_RARITIES } from '../data/gearDrops.js';
import { MATERIAL_VIEW, RAID_VIEW, RARITY_VIEW, toWorld, cssColor } from './theme.js';

const $ = (id) => document.getElementById(id);
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 재료·룬·장비·심연 젬 이름 */
export const lootName = (id) => (MATERIALS[id] ?? RUNES[id] ?? RECIPES[id] ?? ABYSS_GEMS[id])?.name ?? id;

/** 재료·룬 아이콘 색과 글자 (이름 첫 글자) */
export function materialIcon(id) {
  const m = MATERIALS[id] ?? (ABYSS_GEMS[id] ? { name: ABYSS_GEMS[id].name, kind: 'gem' } : { ...RUNES[id], kind: 'rune' });
  const color = MATERIAL_VIEW.ids[id] ?? MATERIAL_VIEW.kinds[m.kind];
  return `<i class="mat-icon ${m.kind}" style="--mat:${cssColor(color)}">${m.name[0]}</i>`;
}

const GEAR_KEY = /^gear[1-4]$/;
/** 전리품 칸 아이콘: 재료·룬, 또는 'gear2'처럼 희귀도로 묶은 장비 */
const lootIcon = (id) => (GEAR_KEY.test(id)
  ? `<i class="mat-icon gear" style="--mat:${cssColor(RARITY_VIEW[Number(id.slice(4)) - 1].color)}">장</i>` : materialIcon(id));

/**
 * 이번 판 전리품 표시 (MVP 4.5A).
 * 떨어진 자리에 아이콘이 튀어 올랐다가 popMs 뒤 포물선을 그리며 오른쪽 위 전리품 칸으로 날아간다.
 * 도착하면 그 재료의 숫자가 늘고 통통 튄다. 위치가 없는 보상(클리어 보상)은 바로 더한다
 */
export class LootView {
  constructor(scene) {
    this.scene = scene;
    this.counts = {};
    this.layer = $('loot-fly');
    this.list = $('loot-hud');
    this.layer.replaceChildren();
    this.list.replaceChildren();
  }

  /** @param e core의 lootGained 이벤트 { id, count, x, y, kind?, rarity?, tier? }. 장비는 희귀도별로 한 칸에 모은다 */
  gain(raw) {
    const e = raw.kind === 'gear' ? { ...raw, id: `gear${raw.rarity}` } : raw;
    if (e.x === null || calm) {
      this._add(e.id, e.count);
      return;
    }
    const from = this._screenOf(e.x, e.y);
    const icon = document.createElement('span');
    icon.className = 'loot-drop';
    icon.innerHTML = `${lootIcon(e.id)}${e.count > 1 ? `<b>×${e.count}</b>` : ''}`;
    icon.style.left = `${from.x}px`;
    icon.style.top = `${from.y}px`;
    this.layer.append(icon);
    const to = this._slotOf(e.id);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const lift = -Math.max(60, Math.abs(dx) * 0.25);
    icon.animate([
      { transform: 'translate(-50%, -50%) scale(0.4)', opacity: 0 },
      { transform: 'translate(-50%, -110%) scale(1.15)', opacity: 1, offset: 0.12 },
      { transform: 'translate(-50%, -80%) scale(1)', opacity: 1, offset: 0.4 },
    ], { duration: MATERIAL_VIEW.popMs, easing: 'ease-out', fill: 'forwards' }).finished.then(() => {
      if (!icon.isConnected) return undefined;
      const fly = icon.animate([
        { transform: 'translate(-50%, -80%) scale(1)' },
        { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-80% + ${dy * 0.5 + lift}px)) scale(0.9)`, offset: 0.5 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.6)`, opacity: 0.9 },
      ], { duration: MATERIAL_VIEW.flyMs, easing: 'ease-in', fill: 'forwards' });
      return fly.finished.then(() => {
        icon.remove();
        this._add(e.id, e.count);
      });
    }).catch(() => icon.remove());
  }

  /**
   * 파편 뭉치 (토벌전 페이즈·그로기, MVP 4.5C): 보스 자리에서 사방으로 튀었다가 아래 파편 숫자로 빨려 들어간다.
   * 파편은 core가 이미 더했으므로 화면 연출만 한다
   */
  shardBurst(x, y, amount) {
    const target = $('shards');
    if (calm || !target) return;
    const from = this._screenOf(x, y);
    const to = target.getBoundingClientRect();
    const tx = to.left + to.width / 2;
    const ty = to.top + to.height / 2;
    const n = RAID_VIEW.shardChunks;
    for (let i = 0; i < n; i++) {
      const chunk = document.createElement('span');
      chunk.className = 'shard-chunk';
      if (i === 0) chunk.textContent = `+${amount}`;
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
    this.layer.replaceChildren();
  }

  _add(id, count) {
    this.counts[id] = (this.counts[id] ?? 0) + count;
    let row = this.list.querySelector(`[data-id="${id}"]`);
    if (!row) {
      row = document.createElement('li');
      row.dataset.id = id;
      row.title = GEAR_KEY.test(id) ? `${GEAR_RARITIES[id.slice(4)].name} 장비` : lootName(id);
      row.innerHTML = `${lootIcon(id)}<span>× <b></b></span>`;
      this.list.append(row);
    }
    row.querySelector('b').textContent = this.counts[id];
    row.classList.remove('bump');
    void row.offsetWidth; // 애니메이션 다시 시작
    row.classList.add('bump');
  }

  /** 월드 칸 좌표 → 화면(페이지) 좌표 */
  _screenOf(x, y) {
    const cam = this.scene.cameras.main;
    const rect = this.scene.game.canvas.getBoundingClientRect();
    const sx = (toWorld(x) - cam.worldView.x) * cam.zoom;
    const sy = (toWorld(y) - cam.worldView.y) * cam.zoom;
    return { x: rect.left + sx * (rect.width / cam.width), y: rect.top + sy * (rect.height / cam.height) };
  }

  /** 날아갈 곳: 그 재료 칸, 아직 없으면 전리품 목록 맨 아래 */
  _slotOf(id) {
    const row = this.list.querySelector(`[data-id="${id}"] .mat-icon`);
    const rect = (row ?? this.list).getBoundingClientRect();
    return row ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: rect.left + 16, y: rect.bottom + 14 };
  }
}
