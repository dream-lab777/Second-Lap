/**
 * 도트 그림 도구 (MVP 4.5B). 작은 격자에 점을 찍고, 정수 배로 키워 Phaser 캔버스 텍스처로 굽는다.
 * 도형은 모두 칸의 중심으로 판정하므로 원도 계단 모양이 된다
 */
export class PixelArt {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.px = new Array(w * h).fill(null); // [색, 투명도] 또는 null
  }

  set(x, y, color, alpha = 1) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    this.px[y * this.w + x] = color === null ? null : [color, alpha];
    return this;
  }

  get(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.px[y * this.w + x];
  }

  /** 조건을 만족하는 칸을 모두 칠한다 (칸 중심 좌표로 판정) */
  fill(test, color, alpha = 1) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) if (test(x + 0.5, y + 0.5)) this.set(x, y, color, alpha);
    }
    return this;
  }

  rect(x, y, w, h, color, alpha = 1) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, color, alpha);
    return this;
  }

  disc(cx, cy, r, color, alpha = 1) {
    return this.fill((x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r, color, alpha);
  }

  ellipse(cx, cy, rx, ry, color, alpha = 1) {
    return this.fill((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, color, alpha);
  }

  /** 두께 t인 고리 (바깥 반지름 r) */
  ring(cx, cy, r, t, color, alpha = 1) {
    return this.fill((x, y) => {
      const d = Math.hypot(x - cx, y - cy);
      return d <= r && d >= r - t;
    }, color, alpha);
  }

  /** 다각형 채우기 (짝수-홀수 규칙). points는 [[x, y], ...] */
  poly(points, color, alpha = 1) {
    return this.fill((x, y) => {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    }, color, alpha);
  }

  /** 브레젠험 직선. t는 붓 굵기 (칸 수) */
  line(x0, y0, x1, y1, color, alpha = 1, t = 1) {
    [x0, y0, x1, y1] = [x0, y0, x1, y1].map(Math.round);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    const half = Math.floor((t - 1) / 2);
    let err = dx + dy;
    for (;;) {
      this.rect(x0 - half, y0 - half, t, t, color, alpha);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return this;
  }

  /** 문자 격자로 찍기. '.'와 ' '는 빈칸, 나머지 글자는 palette의 색 */
  grid(rows, palette, ox = 0, oy = 0) {
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch in palette) this.set(ox + x, oy + y, palette[ch]);
    }));
    return this;
  }

  /** 불투명한 점에 4방향으로 닿은 빈칸을 테두리 색으로 칠한다 */
  outline(color) {
    const edge = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y)) continue;
        const solid = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => this.get(x + dx, y + dy)?.[1] === 1);
        if (solid) edge.push([x, y]);
      }
    }
    for (const [x, y] of edge) this.set(x, y, color);
    return this;
  }

  /** 오른쪽 아래 가장자리를 어둡게 (빛이 왼쪽 위에서 온다) */
  shadeEdge(from, to) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const p = this.get(x, y);
        if (p?.[0] !== from) continue;
        const right = this.get(x + 1, y);
        const below = this.get(x, y + 1);
        if (!right || !below || right[0] !== from || below[0] !== from) this.set(x, y, to, p[1]);
      }
    }
    return this;
  }
}

/** 0xRRGGBB 색을 k배 밝기로 */
export function shade(color, k) {
  const ch = (shift) => Math.max(0, Math.min(255, Math.round(((color >> shift) & 0xff) * k)));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** 도트 그림을 scale배로 키워 텍스처로 굽는다 (pixelArt 설정이라 확대해도 번지지 않는다) */
export function bakeArt(scene, key, art, scale = 2) {
  const texture = scene.textures.createCanvas(key, art.w * scale, art.h * scale);
  paint(texture.context, art, scale);
  texture.refresh();
  return texture;
}

/** 도트 그림을 DOM용 이미지 주소로 (로비 HTML 화면의 화로·모루 그림) */
export function artToDataUrl(art, scale = 4) {
  const canvas = document.createElement('canvas');
  canvas.width = art.w * scale;
  canvas.height = art.h * scale;
  paint(canvas.getContext('2d'), art, scale);
  return canvas.toDataURL();
}

function paint(ctx, art, scale) {
  art.px.forEach((p, i) => {
    if (!p) return;
    const [color, alpha] = p;
    ctx.fillStyle = `rgba(${(color >> 16) & 0xff}, ${(color >> 8) & 0xff}, ${color & 0xff}, ${alpha})`;
    ctx.fillRect((i % art.w) * scale, Math.floor(i / art.w) * scale, scale, scale);
  });
}
