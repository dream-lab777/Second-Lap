import { DROP_FX, DROP_VIEW, toWorld } from './theme.js';
import { dropColor, dropSpriteName, dropTier, dropTint } from './dropArt.js';

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * 바닥에 떨어지는 실물 드롭 (MVP 6K). 원정과 심연이 함께 쓴다.
 * 포물선으로 튀어나와 한 번 튕기고, 등급만큼 바닥에 머문 뒤 흡수된다.
 * - 심연: target()이 돌려주는 영웅 자리로 빨려 든다
 * - 원정: target이 없고, onAbsorb가 화면 위 전리품 칸으로 날리는 일을 맡는다 (LootView)
 * 얻은 것은 core가 이미 더했으므로 여기서는 그림만 그린다
 */
export class DropView {
  constructor(scene, { vfx, sfx, target = null, onAbsorb = null }) {
    this.scene = scene;
    this.vfx = vfx;
    this.sfx = sfx;
    this.target = target;
    this.onAbsorb = onAbsorb;
    this.items = [];
    this.count = 0;
    this.shadows = scene.add.graphics().setDepth(1.9);
  }

  /** @param e 드롭 이벤트 { id, kind, tier, rarity, base, x, y } (칸 좌표) */
  spawn(e) {
    const tier = dropTier(e);
    if (calm || this.items.length >= DROP_VIEW.max) {
      this.sfx.play(DROP_FX[tier].sound);
      this.onAbsorb?.(e, e.x, e.y);
      return;
    }
    const name = dropSpriteName(e);
    const has = this.scene.textures.exists(name);
    const color = dropColor(e);
    const image = this.scene.add.image(0, 0, has ? name : 'orb').setDepth(5.6);
    if (!has) image.setTint(color);
    else if (dropTint(e) !== null) image.setTint(dropTint(e));
    const size = Math.max(DROP_VIEW.size, DROP_VIEW.minScreenPx / this.scene.cameras.main.zoom) * DROP_VIEW.grow[tier];
    // 여러 개가 함께 떨어져도 겹치지 않게 차례로 돌려 가며 흩는다 (난수 없음)
    const n = this.count++;
    const angle = n * 2.4;
    const spread = DROP_VIEW.spreadPx * (0.45 + (n % 3) * 0.28);
    const x0 = toWorld(e.x);
    const y0 = toWorld(e.y);
    this.items.push({
      e, tier, color, image, size, scale: size / image.width, k: size / DROP_VIEW.size, age: 0, landed: false,
      x0, y0, x1: x0 + Math.cos(angle) * spread, y1: y0 + Math.sin(angle) * spread * 0.6,
    });
  }

  update(deltaMs) {
    const V = DROP_VIEW;
    this.shadows.clear();
    for (let i = this.items.length - 1; i >= 0; i--) {
      const d = this.items[i];
      d.age += deltaMs;
      const rest = V.restMs[d.tier];
      const absorbAt = V.popMs + rest;
      let x = d.x1;
      let y = d.y1;
      let lift = 0;
      let scale = d.scale;
      if (d.age < V.popMs) {
        const t = d.age / V.popMs;
        x = d.x0 + (d.x1 - d.x0) * t;
        y = d.y0 + (d.y1 - d.y0) * t;
        lift = Math.sin(Math.PI * t) * V.popPx * d.k;
        scale *= 0.5 + 0.5 * Math.min(1, t * 2.5);
      } else {
        if (!d.landed) this._land(d, rest + V.absorbMs);
        const b = d.age - V.popMs;
        if (b < V.bounceMs) lift = Math.sin((Math.PI * b) / V.bounceMs) * V.bouncePx * d.k;
      }
      if (d.age >= absorbAt) {
        const goal = this.target?.();
        const t = goal ? (d.age - absorbAt) / V.absorbMs : 1;
        if (t >= 1) {
          d.image.destroy();
          this.items.splice(i, 1);
          this.onAbsorb?.(d.e, (x - toWorld(0)) / (toWorld(1) - toWorld(0)), (y - toWorld(0)) / (toWorld(1) - toWorld(0)));
          continue;
        }
        const ease = t * t;
        x += (toWorld(goal.x) - x) * ease;
        y += (toWorld(goal.y) - y) * ease;
        lift = Math.sin(Math.PI * t) * 10;
        scale *= 1 - 0.6 * ease;
      }
      this.shadows.fillStyle(0x000000, 0.32).fillEllipse(x, y + d.size * 0.42, d.size * (0.7 - lift * 0.006), d.size * 0.24);
      d.image.setPosition(x, y - lift).setScale(scale);
    }
  }

  _land(d, holdMs) {
    d.landed = true;
    this.vfx.dropLanded({ x: d.x1, y: d.y1, tier: d.tier, color: d.color, holdMs, k: d.k });
    this.sfx.play(DROP_FX[d.tier].sound);
  }
}
