import { OWNER_COLORS, CITY_RADIUS, BG_COLOR_HEX } from '../config/gameConfig.js';

/**
 * 등급별 도시 도형. 나중에 이미지 에셋으로 바꿀 때는 이 표의 함수만
 * 스프라이트 교체 로직으로 바꾸면 된다.
 * 각 함수: (graphics, x, y, radius, color) => void
 */
const TIER_SHAPES = {
  1: drawVillage,
  2: drawFortress,
  3: drawMetropolis,
};

/** 1단계 마을: 작은 원 */
function drawVillage(g, x, y, r, color) {
  g.fillStyle(color, 0.35);
  g.fillCircle(x, y, r);
  g.lineStyle(3, color, 1);
  g.strokeCircle(x, y, r);
}

/** 2단계 중형 성채: 이중 원 */
function drawFortress(g, x, y, r, color) {
  g.fillStyle(color, 0.35);
  g.fillCircle(x, y, r);
  g.lineStyle(3, color, 1);
  g.strokeCircle(x, y, r);
  g.lineStyle(2, color, 0.9);
  g.strokeCircle(x, y, r - 7);
}

/** 3단계 대도시: 빛나는 테두리 + 육각형 */
function drawMetropolis(g, x, y, r, color) {
  for (let i = 3; i >= 1; i--) {
    g.fillStyle(color, 0.08 * (4 - i));
    g.fillCircle(x, y, r + i * 5);
  }
  const hex = hexagonPoints(x, y, r);
  g.fillStyle(color, 0.45);
  g.fillPoints(hex, true);
  g.lineStyle(4, color, 1);
  g.strokePoints(hex, true);
  g.lineStyle(2, 0xffffff, 0.5);
  g.strokePoints(hexagonPoints(x, y, r - 7), true);
}

function hexagonPoints(x, y, r) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    pts.push({ x: x + r * Math.cos(a), y: y + r * Math.sin(a) });
  }
  return pts;
}

// 드래그 중 강조 표시: source(출발) / target(놓을 곳) / option(연결된 도시)
const HIGHLIGHT_STYLE = {
  source: { width: 4, alpha: 1 },
  target: { width: 4, alpha: 1 },
  option: { width: 2, alpha: 0.35 },
};

/** 도시 하나를 그리는 뷰. core City를 읽기만 함 */
export class CityView {
  constructor(scene, city) {
    this.scene = scene;
    this.city = city;
    this.graphics = scene.add.graphics();
    this.label = scene.add
      .text(city.x, city.y, '', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.highlight = null;
    this._lastKey = '';
  }

  /** @param {null|'source'|'target'|'option'} mode */
  setHighlight(mode) {
    this.highlight = mode;
  }

  sync() {
    const { city } = this;
    this.label.setText(String(city.displayTroops));

    // 소유자·등급·강조 상태가 바뀔 때만 다시 그림
    const key = `${city.owner}|${city.tier}|${this.highlight}`;
    if (key === this._lastKey) return;
    this._lastKey = key;

    const g = this.graphics;
    g.clear();
    this.drawShape(g, city.tier, OWNER_COLORS[city.owner]);
    this.drawHighlight(g);
  }

  /** 등급별 도형. 이미지 교체 시 이 메서드만 바꾸면 됨 */
  drawShape(g, tier, color) {
    // 불투명 바탕: 반투명 도형 뒤로 경로선이 비치지 않게
    g.fillStyle(BG_COLOR_HEX, 1);
    g.fillCircle(this.city.x, this.city.y, CITY_RADIUS[tier]);
    TIER_SHAPES[tier](g, this.city.x, this.city.y, CITY_RADIUS[tier], color);
  }

  drawHighlight(g) {
    const style = HIGHLIGHT_STYLE[this.highlight];
    if (!style) return;
    const r = CITY_RADIUS[this.city.tier] + (this.city.tier === 3 ? 18 : 8);
    g.lineStyle(style.width, 0xffffff, style.alpha);
    g.strokeCircle(this.city.x, this.city.y, r);
  }
}
