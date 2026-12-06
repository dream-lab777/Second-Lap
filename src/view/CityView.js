import { OWNER_COLORS, CITY_RADIUS } from '../config/gameConfig.js';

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
    this.highlighted = false;
    this._lastKey = '';
  }

  setHighlight(on) {
    if (this.highlighted === on) return;
    this.highlighted = on;
    this._lastKey = ''; // 강제 재그리기
  }

  sync() {
    const { city } = this;
    this.label.setText(String(city.displayTroops));

    // 소유자·등급·강조 상태가 바뀔 때만 도형 재그리기
    const key = `${city.owner}|${city.tier}|${this.highlighted}`;
    if (key === this._lastKey) return;
    this._lastKey = key;

    const r = CITY_RADIUS[city.tier];
    const color = OWNER_COLORS[city.owner];
    const g = this.graphics;
    g.clear();
    g.fillStyle(color, 0.35);
    g.fillCircle(city.x, city.y, r);
    g.lineStyle(this.highlighted ? 5 : 3, this.highlighted ? 0xffffff : color, 1);
    g.strokeCircle(city.x, city.y, r);
  }
}
