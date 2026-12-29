import { DAMAGE_TEXT, TILE, PIXEL, toWorld, damageTintCss } from './theme.js';
import { formatDamage } from './numberFormat.js';
import { quality } from './quality.js';

/**
 * 떠오르는 피해 숫자. core의 'damage' 이벤트를 받아 그린다.
 * - 글자 객체는 그래픽 품질의 damagePool개만 만들어 돌려 쓴다 (모두 쓰는 중이면 가장 오래된 것을 다시 쓴다)
 * - 같은 대상(key)을 mergeMs 안에 다시 때리면 새 글자를 만들지 않고 숫자를 더한다
 */
export class DamageNumberView {
  constructor(scene) {
    this.scene = scene;
    this.enabled = true;
    this.clockMs = 0;
    this.items = Array.from({ length: quality.damagePool }, () => ({
      text: scene.add.text(0, 0, '', { fontFamily: PIXEL.font, fontStyle: 'bold', stroke: '#1b1418', strokeThickness: 3 })
        .setOrigin(0.5, 1).setDepth(9).setVisible(false),
      key: null, amount: 0, bornMs: 0, lastMs: 0, x: 0, y: 0, style: null,
    }));
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) for (const item of this.items) this._hide(item);
  }

  /** @param e { key, x, y, amount, strong, heavy, element? } */
  add(e) {
    if (!this.enabled) return;
    let style = e.heavy && e.strong ? DAMAGE_TEXT.heavy : e.strong ? DAMAGE_TEXT.strong : DAMAGE_TEXT.normal;
    // 6B: 보통 글자만 속성 색으로 살짝 물들인다 (강타 노랑·보스 주황 강조는 그대로)
    const tint = style === DAMAGE_TEXT.normal ? damageTintCss(e.element) : null;
    if (tint) style = { ...style, color: tint };
    const same = this.items.find((i) => i.key === e.key && this.clockMs - i.lastMs <= DAMAGE_TEXT.mergeMs);
    if (same) {
      same.amount += e.amount;
      same.lastMs = this.clockMs;
      if (style.size > same.style.size) same.style = style;
      this._draw(same);
      return;
    }
    const item = this.items.find((i) => i.key === null)
      ?? this.items.reduce((old, i) => (i.bornMs < old.bornMs ? i : old));
    const jitter = ((this.clockMs * 7 + e.x * 13) % 10) / 10 - 0.5; // 겹치지 않게 살짝 옆으로
    Object.assign(item, {
      key: e.key, note: null, amount: e.amount, bornMs: this.clockMs, lastMs: this.clockMs, style,
      x: toWorld(e.x) + jitter * TILE * 0.5, y: toWorld(e.y) - TILE * 0.3,
    });
    this._draw(item);
  }

  /** 6V 숫자 대신 짧은 글자 하나 ("+30%"). 피해 숫자를 꺼도 뜬다 */
  note({ x, y, text, style = DAMAGE_TEXT.bonus }) {
    const item = this.items.find((i) => i.key === null) ?? this.items.reduce((old, i) => (i.bornMs < old.bornMs ? i : old));
    Object.assign(item, { key: `note${x},${y}`, amount: 0, note: text, bornMs: this.clockMs, lastMs: -Infinity, style, x: toWorld(x), y: toWorld(y) - TILE * 0.5 });
    this._draw(item);
  }

  update(deltaMs) {
    this.clockMs += deltaMs;
    for (const item of this.items) {
      if (item.key === null) continue;
      const t = (this.clockMs - item.bornMs) / DAMAGE_TEXT.riseMs;
      if (t >= 1) {
        this._hide(item);
        continue;
      }
      const pop = t < 0.15 ? 1 + (0.15 - t) * 2 : 1;
      const rise = DAMAGE_TEXT.risePx / this.scene.cameras.main.zoom;
      item.text.setPosition(item.x, item.y - rise * (1 - (1 - t) ** 2))
        .setAlpha(t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4).setScale(pop);
    }
  }

  _draw(item) {
    // 화면에서 같은 크기로 보이도록 카메라 배율로 나눈다 (큰 맵은 많이 축소된다)
    const size = Math.round(item.style.size / this.scene.cameras.main.zoom);
    item.text.setText(item.note ?? formatDamage(item.amount)).setFontSize(size).setColor(item.style.color)
      .setPosition(item.x, item.y).setAlpha(1).setVisible(true);
  }

  _hide(item) {
    item.key = null;
    item.text.setVisible(false);
  }
}
