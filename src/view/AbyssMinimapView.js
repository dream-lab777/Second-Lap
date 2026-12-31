// 7F 심연 미니맵: 오른쪽 위에 늘 떠 있는 작은 지도. 무엇을 보일지는 core/abyss/minimap.js가 정하고 여기서는 그리기만 한다
// 몸체를 누르면 전체 지도(M)가 열리고, 모서리 단추로 접고 편다
import { MINIMAP_HALF, minimapMarks, minimapTiles } from '../core/abyss/minimap.js';
import { ABYSS_VIEW } from './theme.js';

const V = ABYSS_VIEW.hudMinimap;

export class AbyssMinimapView {
  /** @param root 심연 HUD @param collapsed 접어 둔 채로 시작할지 @param onFold (접었는지) => 설정 저장 */
  constructor(root, { collapsed = false, onFold } = {}) {
    this.root = root;
    this.onFold = onFold;
    this.canvas = root.querySelector('.ab-mini canvas');
    this.canvas.width = (MINIMAP_HALF.cols * 2 + 1) * V.cellPx;
    this.canvas.height = (MINIMAP_HALF.rows * 2 + 1) * V.cellPx;
    this.foldButton = root.querySelector('[data-ab="mini-fold"]');
    this.drawnAt = -Infinity;
    this._apply(collapsed);
  }

  toggle() {
    this._apply(!this.collapsed);
    this.onFold?.(this.collapsed);
  }

  _apply(collapsed) {
    this.collapsed = collapsed;
    this.root.classList.toggle('mini-off', collapsed);
    this.foldButton.setAttribute('aria-label', collapsed ? '미니맵 펴기' : '미니맵 접기');
    this.foldButton.setAttribute('aria-expanded', String(!collapsed));
    this.drawnAt = -Infinity; // 펴자마자 바로 그린다
  }

  /** 화면을 고칠 때마다 부르지만 refreshMs마다 한 번만 그린다. 접었거나 딜 측정 중이면 그리지 않는다 */
  update(state, now = performance.now()) {
    if (this.collapsed || state.challenge || now - this.drawnAt < V.refreshMs) return;
    this.drawnAt = now;
    this._draw(state, now);
  }

  _draw(state, now) {
    const ctx = this.canvas.getContext('2d');
    const px = V.cellPx;
    const { hero } = state;
    const left = (x) => Math.round((x - hero.x + MINIMAP_HALF.cols) * px);
    const top = (y) => Math.round((y - hero.y + MINIMAP_HALF.rows) * px);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const t of minimapTiles(state)) {
      ctx.globalAlpha = t.lit ? 1 : V.exploredAlpha;
      ctx.fillStyle = V.tiles[t.kind];
      ctx.fillRect(left(t.x), top(t.y), left(t.x + 1) - left(t.x), top(t.y + 1) - top(t.y));
    }
    const on = Math.floor(now / V.blinkMs) % 2 === 0;
    for (const m of minimapMarks(state)) {
      ctx.globalAlpha = m.pulse && !on ? V.blinkAlpha : 1;
      this._dot(ctx, left(m.x) + px / 2, top(m.y) + px / 2, V.markCells[m.kind] ?? V.markCells.base, V.marks[m.kind]);
    }
    ctx.globalAlpha = 1;
    // 영웅: 숨 쉬는 점과 바라보는 쪽의 짧은 눈금
    const cx = (MINIMAP_HALF.cols + 0.5) * px;
    const cy = (MINIMAP_HALF.rows + 0.5) * px;
    const [fx, fy] = state.aimDir;
    const d = Math.hypot(fx, fy) || 1;
    this._dot(ctx, cx + (fx / d) * px * V.tickAt, cy + (fy / d) * px * V.tickAt, V.markCells.tick, V.marks.tick);
    this._dot(ctx, cx, cy, on ? V.markCells.hero : V.markCells.heroSmall, on ? V.marks.hero : V.marks.heroDim);
  }

  /** 어두운 테두리를 두른 네모 점 (cells칸 크기) */
  _dot(ctx, x, y, cells, color) {
    const s = cells * V.cellPx;
    const e = V.edgePx;
    ctx.fillStyle = V.edge;
    ctx.fillRect(Math.round(x - s / 2 - e), Math.round(y - s / 2 - e), Math.round(s + e * 2), Math.round(s + e * 2));
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), Math.round(s), Math.round(s));
  }
}
