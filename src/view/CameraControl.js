import { TILE, CAMERA_VIEW } from './theme.js';

/**
 * 전투 맵 카메라: 한 손가락(마우스) 끌기로 이동, 두 손가락 오므리기·휠로 확대.
 * 끌지 않고 뗀 짧은 누름만 탭으로 보고 onTap을 부른다 (집결 명령).
 * 상태는 바꾸지 않고 카메라만 움직인다
 */
export class CameraControl {
  /**
   * @param scene Phaser 장면
   * @param opts.bounds 덩어리가 놓인 칸 범위 { minX, minY, maxX, maxY }
   * @param opts.field 끌어서 볼 수 있는 칸 범위 (빈 땅까지. 없으면 bounds + pad)
   * @param opts.pad 둘레로 더 보여 줄 칸
   * @param opts.minCellPx 처음 맞출 때 한 칸의 최소 크기(px). 0이면 bounds 전체가 보이게 맞춘다
   * @param opts.onTap (pointer) => void, 왼쪽 탭
   */
  constructor(scene, { bounds, field = null, pad, onTap, minCellPx = CAMERA_VIEW.openTilePx }) {
    this.minCellPx = minCellPx;
    this.scene = scene;
    this.cam = scene.cameras.main;
    this.bounds = bounds;
    this.field = field ?? { minX: bounds.minX - pad, minY: bounds.minY - pad, maxX: bounds.maxX + pad, maxY: bounds.maxY + pad };
    this.pad = pad;
    this.onTap = onTap;
    this.downs = new Map(); // pointer.id → 누른 화면 위치
    this.gesture = null; // { moved, pinched }
    this.pan = null; // { x, y, scrollX, scrollY }
    this.pinch = null; // { dist, zoom }
    this.fitZoom = 1; // 덩어리가 꽉 차는 배율
    this.wholeZoom = 1; // 빈 땅까지 맵 전체가 보이는 배율 (가장 멀리)

    scene.input.addPointer(1); // 두 손가락 오므리기
    const input = scene.input;
    input.on('pointerdown', this._down, this);
    input.on('pointermove', this._move, this);
    input.on('pointerup', this._up, this);
    input.on('pointerupoutside', this._up, this);
    input.on('wheel', this._wheel, this);
    scene.events.once('shutdown', () => {
      input.off('pointerdown', this._down, this);
      input.off('pointermove', this._move, this);
      input.off('pointerup', this._up, this);
      input.off('pointerupoutside', this._up, this);
      input.off('wheel', this._wheel, this);
    });
  }

  /**
   * 덩어리 전체가 보이도록 맞춘다. 넓은 맵은 소인이 알아볼 만한 크기(openTilePx)부터 시작하고, 오므리면 전체가 보인다.
   * 위쪽 단계 이름표와 아래쪽 합체 줄 자리는 비우고 남은 곳 가운데에 놓는다
   * @param insetTop 화면 위에서 가려지는 높이(px)
   */
  fit(insetTop = 0) {
    const { width, height } = this.scene.scale.gameSize;
    const b = this.bounds;
    const w = (b.maxX - b.minX + 1 + this.pad * 2) * TILE;
    const h = (b.maxY - b.minY + 1 + this.pad * 2) * TILE;
    const top = Math.min(insetTop, height * 0.2);
    const bottom = Math.min(CAMERA_VIEW.bottomReservePx, height * 0.15);
    const free = Math.max(1, height - top - bottom);
    this.fitZoom = Math.min(width / w, free / h);
    const f = this.field;
    this.wholeZoom = Math.min(this.fitZoom, width / ((f.maxX - f.minX + 1) * TILE), free / ((f.maxY - f.minY + 1) * TILE));
    this.cam.setZoom(Math.max(this.fitZoom, this.minCellPx / TILE));
    const cx = ((b.minX + b.maxX + 1) / 2) * TILE;
    const cy = ((b.minY + b.maxY + 1) / 2) * TILE;
    this._placeAt(cx, cy, width / 2, top + free / 2);
  }

  _down(pointer) {
    if (pointer.rightButtonDown()) return;
    this.downs.set(pointer.id, { x: pointer.x, y: pointer.y });
    if (this.downs.size === 1) {
      this.gesture = { moved: false, pinched: false };
      this._startPan(pointer);
    } else if (this.downs.size === 2) {
      this.gesture.pinched = true;
      this.pan = null;
      this.pinch = { dist: this._pinchDist(), zoom: this.cam.zoom };
    }
  }

  _move(pointer) {
    const start = this.downs.get(pointer.id);
    if (!start || !this.gesture) return;
    if (this.downs.size >= 2) {
      const dist = this._pinchDist();
      if (this.pinch && this.pinch.dist > 0) {
        const mid = this._pinchMid();
        this._zoomAt(mid.x, mid.y, this.pinch.zoom * (dist / this.pinch.dist));
      }
      return;
    }
    if (!this.gesture.moved && Math.hypot(pointer.x - start.x, pointer.y - start.y) < CAMERA_VIEW.dragPx) return;
    this.gesture.moved = true;
    if (!this.pan) this._startPan(pointer);
    const z = this.cam.zoom;
    this.cam.scrollX = this.pan.scrollX - (pointer.x - this.pan.x) / z;
    this.cam.scrollY = this.pan.scrollY - (pointer.y - this.pan.y) / z;
    this._clamp();
  }

  _up(pointer) {
    if (!this.downs.has(pointer.id)) return;
    this.downs.delete(pointer.id);
    if (this.downs.size === 0) {
      const g = this.gesture;
      this.gesture = null;
      this.pan = null;
      this.pinch = null;
      if (g && !g.moved && !g.pinched) this.onTap(pointer);
      return;
    }
    // 두 손가락에서 하나를 떼면 남은 손가락으로 이어서 끈다
    this.pinch = null;
    const [id] = this.downs.keys();
    const rest = this._pointerById(id);
    if (rest) this._startPan(rest);
  }

  _wheel(pointer, objects, dx, dy) {
    this._zoomAt(pointer.x, pointer.y, this.cam.zoom * Math.exp(-dy * CAMERA_VIEW.wheelStep));
  }

  _startPan(pointer) {
    this.pan = { x: pointer.x, y: pointer.y, scrollX: this.cam.scrollX, scrollY: this.cam.scrollY };
  }

  /** 화면 (sx, sy) 아래의 월드 지점을 그대로 두고 배율을 바꾼다 */
  _zoomAt(sx, sy, zoom) {
    const z = Math.min(this.fitZoom * CAMERA_VIEW.maxZoomMul, Math.max(this.wholeZoom * CAMERA_VIEW.minZoomMul, zoom));
    const { wx, wy } = this._worldAt(sx, sy);
    this.cam.setZoom(z);
    this._placeAt(wx, wy, sx, sy);
    if (this.pan) this._startPan(this._pointerById([...this.downs.keys()][0]) ?? { x: sx, y: sy });
  }

  /** 카메라 원점이 가운데(0.5)일 때 화면 좌표 아래의 월드 좌표 */
  _worldAt(sx, sy) {
    const { width, height } = this.cam;
    const z = this.cam.zoom;
    return { wx: this.cam.scrollX + width / 2 + (sx - width / 2) / z, wy: this.cam.scrollY + height / 2 + (sy - height / 2) / z };
  }

  /** 월드 (wx, wy)가 화면 (sx, sy)에 오도록 스크롤한다 */
  _placeAt(wx, wy, sx, sy) {
    const { width, height } = this.cam;
    const z = this.cam.zoom;
    this.cam.scrollX = wx - width / 2 - (sx - width / 2) / z;
    this.cam.scrollY = wy - height / 2 - (sy - height / 2) / z;
    this._clamp();
  }

  /** 화면 가운데가 맵(빈 땅까지) 밖으로 나가지 않게 한다 */
  _clamp() {
    const { width, height } = this.cam;
    const b = this.field;
    const lo = (v) => v * TILE;
    const hi = (v) => (v + 1) * TILE;
    const cx = Math.min(hi(b.maxX), Math.max(lo(b.minX), this.cam.scrollX + width / 2));
    const cy = Math.min(hi(b.maxY), Math.max(lo(b.minY), this.cam.scrollY + height / 2));
    this.cam.scrollX = cx - width / 2;
    this.cam.scrollY = cy - height / 2;
  }

  _pointerById(id) {
    return this.scene.input.manager.pointers.find((p) => p.id === id);
  }

  _twoPointers() {
    return [...this.downs.keys()].slice(0, 2).map((id) => this._pointerById(id)).filter(Boolean);
  }

  _pinchDist() {
    const [a, b] = this._twoPointers();
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  _pinchMid() {
    const [a, b] = this._twoPointers();
    return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : { x: 0, y: 0 };
  }
}
