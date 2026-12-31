import Phaser from 'phaser';
import { BOSS_VIEW, MOB_FX, TILE, toWorld } from './theme.js';
import { drawLaser, drawWarning } from './bossShapes.js';
import { quality } from './quality.js';

/**
 * 원정 보스 고유 패턴 그림 (MVP 6G): 골렘 지진 예고 원·암석 껍질, 수호자 부채꼴 예고선·레이저 스윕.
 * 예고는 core의 monster.cast, 껍질은 monster.shell을 읽어 그린다
 */
export class BossPatternView {
  constructor(scene) {
    this.ground = scene.add.graphics().setDepth(2.4);
    this.front = scene.add.graphics().setDepth(4.6);
    this.glow = scene.add.graphics().setDepth(6.4).setBlendMode(Phaser.BlendModes.ADD);
    this.sweeps = []; // { x, y, angle, halfRad, range, leftMs, ms }
    this.flash = 0;
    this.beams = []; // 7G 고대 감시안의 직선 광선 { lines, width, leftMs }
  }

  beam({ lines, width }) {
    this.beams.push({ lines, width, leftMs: MOB_FX.laserMs });
  }

  /** 레이저가 부채꼴 한쪽 끝에서 다른 끝으로 쓸고 지나간다 */
  sweep(e) {
    this.sweeps.push({ ...e, leftMs: BOSS_VIEW.sweepMs, ms: BOSS_VIEW.sweepMs });
  }

  shellHit() {
    this.flash = BOSS_VIEW.shellFlashMs;
  }

  update(monsters, alpha, time, deltaMs) {
    const { ground, front, glow } = this;
    for (const g of [ground, front, glow]) g.clear();
    this.flash = Math.max(0, this.flash - deltaMs);
    for (const m of monsters) {
      if (!m.alive) continue;
      if (m.cast) drawWarning(ground, { ...m.cast, leftMs: m.cast.left, ms: m.cast.sec });
      if (m.shell > 0) this._shell(m, alpha, time);
    }
    this.beams = this.beams.filter((b) => (b.leftMs -= deltaMs) > 0);
    for (const b of this.beams) for (const l of b.lines) drawLaser(glow, l, b.width, b.leftMs / MOB_FX.laserMs);
    this.sweeps = this.sweeps.filter((s) => (s.leftMs -= deltaMs) > 0);
    for (const s of this.sweeps) {
      const t = 1 - s.leftMs / s.ms;
      const a = s.angle - s.halfRad + s.halfRad * 2 * t;
      const beam = (angle) => ({ x: s.x, y: s.y, tx: s.x + Math.cos(angle) * s.range, ty: s.y + Math.sin(angle) * s.range });
      drawLaser(glow, beam(a), 0.55, 1);
      if (quality.ambient > 0) for (const back of [0.12, 0.24]) if (t > back) drawLaser(glow, beam(a - s.halfRad * 2 * back), 0.4, 0.45);
    }
  }

  /** 암석 껍질: 남은 양만큼 바위 판이 보스를 두른다. 맞으면 살짝 밝아진다 */
  _shell(m, alpha, time) {
    const V = BOSS_VIEW;
    const x = toWorld(m.prevX + (m.x - m.prevX) * alpha);
    const y = toWorld(m.prevY + (m.y - m.prevY) * alpha) - TILE * 0.5;
    const r = ((m.def.bodyRadius ?? 0.5) + 1.05) * TILE;
    const ratio = m.shell / m.shellMax;
    const plates = Math.ceil(V.shellPlates * ratio);
    const lit = this.flash > 0;
    this.ground.fillStyle(V.shellLight, 0.14).fillEllipse(x, y + TILE * 0.5, r * 2.3, r * 2);
    for (let i = 0; i < plates; i++) {
      const a = (i / V.shellPlates) * Math.PI * 2 + time / 2600;
      const px = Math.round(x + Math.cos(a) * r);
      const py = Math.round(y + Math.sin(a) * r * 0.92);
      const s = 9 + (i % 3) * 2;
      this.front.fillStyle(V.shellDark, 1).fillRect(px - s, py - s, s * 2, s * 2);
      this.front.fillStyle(lit ? V.shellHit : V.shell, 1).fillRect(px - s + 2, py - s + 2, s * 2 - 4, s * 2 - 4);
      this.front.fillStyle(V.shellLight, 1).fillRect(px - s + 2, py - s + 2, s * 2 - 4, 4);
    }
  }
}
