import Phaser from 'phaser';
import { ELITE_GUARD } from '../data/monsters.js';
import { drawHazard } from './bossShapes.js';
import { MOB_FX, PIXEL, TILE, toWorld } from './theme.js';

/**
 * 6I 원정 일반 몬스터의 특성 그림: 몬스터가 쏜 탄(독포자·빔·불똥), 방패 드론 보호막,
 * 소인의 독·서리 둔화 표시, 준보스 이름표. core 상태를 읽어 매 프레임 그린다
 */
export class MobFxView {
  constructor(scene) {
    this.scene = scene;
    this.glow = scene.add.graphics().setDepth(6).setBlendMode(Phaser.BlendModes.ADD);
    this.front = scene.add.graphics().setDepth(6.1);
    this.ground = scene.add.graphics().setDepth(2.3); // 7G 불씨 장판
    this.tags = new Map(); // 준보스 id → 글자
  }

  update({ units, monsters, enemyShots, embers, isOver }, alpha, time) {
    const { glow, front, ground } = this;
    ground.clear();
    for (const e of isOver ? [] : embers) drawHazard(ground, { ...e, kind: 'ember', leftMs: e.left * 1000 }, time);
    glow.clear();
    front.clear();
    const at = (o) => [toWorld(o.prevX + (o.x - o.prevX) * alpha), toWorld(o.prevY + (o.y - o.prevY) * alpha)];
    const live = isOver ? [] : monsters.filter((m) => m.alive);
    for (const s of isOver ? [] : enemyShots) this._shot(s, at(s));
    for (const m of live) {
      if (m.barrier > 0) this._hex(at(m), time, MOB_FX.barrier, m.barrier / m.barrierMax);
      if (m.guardLeft > 0) this._hex(at(m), time, MOB_FX.eliteGuard, m.guardLeft / ELITE_GUARD.sec, 1 + 0.35 * (m.guardLeft / ELITE_GUARD.sec)); // 7D 정예 등장 보호막: 조여들며 사라진다
    }
    for (const u of isOver ? [] : units) if (u.alive && (u.poison || u.chillLeft > 0)) this._ailments(u, at(u), time);
    this._tags(live.filter((m) => m.sub), at);
  }

  _shot(s, [x, y]) {
    const V = MOB_FX.shots[s.kind];
    const len = Math.hypot(s.x - s.prevX, s.y - s.prevY) || 1;
    const dx = (s.x - s.prevX) / len;
    const dy = (s.y - s.prevY) / len;
    for (let i = V.trail; i > 0; i--) {
      const r = V.size * (1 - i / (V.trail + 2));
      this.glow.fillStyle(V.glow, 0.55 * (1 - i / (V.trail + 1))).fillRect(Math.round(x - dx * i * 5 - r), Math.round(y - dy * i * 5 - r), r * 2, r * 2);
    }
    this.glow.fillStyle(V.glow, 0.5).fillCircle(x, y, V.size * 2);
    this.front.fillStyle(V.glow, 1).fillRect(Math.round(x - V.size), Math.round(y - V.size), V.size * 2, V.size * 2);
    this.front.fillStyle(V.core, 1).fillRect(Math.round(x - V.size / 2), Math.round(y - V.size / 2), V.size, V.size);
  }

  /** 육각 보호막: 남은 양(left 0~1)만큼 진하다 */
  _hex([x, y], time, color, left, scale = 1) {
    const r = TILE * 0.72 * scale;
    const a = 0.35 + 0.45 * left;
    const points = Array.from({ length: 6 }, (_, i) => {
      const t = (i / 6) * Math.PI * 2 + time / 2400;
      return { x: x + Math.cos(t) * r, y: y - 3 + Math.sin(t) * r };
    });
    this.glow.fillStyle(color, 0.14).fillPoints(points, true);
    this.front.lineStyle(2, color, a).strokePoints(points, true);
  }

  /** 독: 보라 방울(화상은 주황 불티)이 떠오른다 / 둔화: 발밑 서리 */
  _ailments(u, [x, y], time) {
    if (u.poison) {
      for (let i = 0; i < 2; i++) {
        const t = (time / 700 + i / 2 + u.id * 0.37) % 1;
        this.front.fillStyle(u.poison.kind === 'burn' ? MOB_FX.burn : MOB_FX.poison, 1 - t).fillRect(Math.round(x + (i ? 6 : -8)), Math.round(y - 6 - t * 16), 3, 3);
      }
    }
    if (u.chillLeft > 0) this.front.lineStyle(2, MOB_FX.chill, 0.7).strokeEllipse(x, y + 10, 22, 9);
  }

  _tags(subs, at) {
    const alive = new Set(subs.map((m) => m.id));
    for (const m of subs) {
      let tag = this.tags.get(m.id);
      if (!tag) {
        tag = this.scene.add.text(0, 0, MOB_FX.subLabel, { fontFamily: PIXEL.font, fontSize: '12px', fontStyle: 'bold', color: '#ffd0d0', stroke: '#1b1418', strokeThickness: 4 })
          .setOrigin(0.5, 1).setDepth(7);
        this.tags.set(m.id, tag);
      }
      const [x, y] = at(m);
      tag.setPosition(x, y - TILE * 2.05);
    }
    for (const [id, tag] of this.tags) {
      if (alive.has(id)) continue;
      tag.destroy();
      this.tags.delete(id);
    }
  }
}
