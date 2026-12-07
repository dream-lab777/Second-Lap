import { EDGE_COLOR } from '../config/gameConfig.js';

/** 도시 사이 연결 경로. 경로 수가 바뀔 때만 다시 그림 (우회로 추가 대비) */
export class EdgeView {
  constructor(scene, state) {
    this.state = state;
    this.graphics = scene.add.graphics();
    this._drawnCount = -1;
  }

  sync() {
    const { edges } = this.state;
    if (edges.length === this._drawnCount) return;
    this._drawnCount = edges.length;

    const g = this.graphics;
    g.clear();
    g.lineStyle(6, EDGE_COLOR, 1);
    for (const e of edges) {
      const a = this.state.getCity(e.a);
      const b = this.state.getCity(e.b);
      g.lineBetween(a.x, a.y, b.x, b.y);
    }
  }
}
