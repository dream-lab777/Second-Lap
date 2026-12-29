import { Mover } from './Mover.js';

/** 소인 한 명 */
export class Unit extends Mover {
  /** @param {{ stats: object }} options stats는 statCalculator의 결과 */
  constructor({ id, weapon, stats, rarity = 1, x, y, rng }) {
    super({ id, x, y, hp: stats.maxHp });
    this.weapon = weapon; // weapons.js의 정의 객체
    this.stats = stats;
    this.rarity = rarity; // 1 일반 ~ 4 전설
    // 같은 칸에 여러 명이 서도 겹쳐 보이지 않게 하는 개인별 위치 차이
    this.spread = { side: (rng() - 0.5) * 0.7, depth: rng() * 0.25 };
    this.cooldown = rng() * stats.attackIntervalSec;
    this.target = null; // 노리는 블록
    this.foe = null; // 싸우는 몬스터
    this.hits = 0; // 지금까지 공격 횟수 ([고속 연타]·[대지 강타] 주기)
    this.shield = 0; // [회전 베기] 보호막. 체력보다 먼저 깎인다
    this.stunLeft = 0; // 6G 골렘 지진에 맞아 굳은 남은 시간
    this.evading = null; // 6G 집결 핑으로 대피 중인 보스 예고
    this.rallyTarget = null; // 6W 일회성 집결 핑 { x, y } (core/rally.js)
    this.rallyTimer = 0; // 핑을 따르는 남은 시간(초)
    // 6I 몬스터 특성에 당한 상태 (core/monsterTraits.js): 독 { left, dps, tickSec, tickLeft }, 서리 둔화
    this.poison = null;
    this.chillLeft = 0;
    this.chillMove = 1;
    this.chillAtk = 1;
    this.counterLeft = 0; // [지휘관 오라] 검기 반격 재사용 대기
  }

  /** 지금 이동 속도 (6I 서리 둔화 반영) */
  get moveSpeed() {
    return this.stats.speed * (this.chillLeft > 0 ? this.chillMove : 1);
  }

  /** 스탯 갱신. 최대 체력이 늘면 늘어난 만큼 회복한다 */
  setStats(stats) {
    this.stats = stats;
    this.hp = Math.min(stats.maxHp, this.hp + Math.max(0, stats.maxHp - this.maxHp));
    this.maxHp = stats.maxHp;
  }

  heal(amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  /** 목표 블록과 이동 경로 지정. 마지막 지점은 블록에 바짝 붙은 자리로 바꾼다 */
  assign({ block, stand, path }) {
    this.target = block;
    this.attacking = false;
    const dx = block.x - stand.x;
    const dy = block.y - stand.y;
    const depth = 0.32 - this.spread.depth;
    this.path = path.slice(0, -1).map((p) => ({ x: p.x + this.spread.side * 0.4, y: p.y + this.spread.side * 0.4 }));
    this.path.push({
      x: stand.x + dx * depth - dy * this.spread.side,
      y: stand.y + dy * depth + dx * this.spread.side,
    });
  }

  clearTarget() {
    this.target = null;
    this.path = [];
    this.attacking = false;
  }
}
