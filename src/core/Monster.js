import { Mover } from './Mover.js';
import { walkDistances } from './pathfinding.js';

/** 둥지에서 나온 몬스터 또는 보스 한 마리. 체력과 피해는 스테이지 배율을 곱해 정한다 */
export class Monster extends Mover {
  /** speedMul: 5C [수정 그물] 같은 판 전체 이동 배율 */
  constructor({ id, def, x, y, rng, hpMul = 1, damageMul = 1, speedMul = 1 }) {
    super({ id, x, y, hp: def.hp * hpMul });
    this.def = def; // monsters.js의 정의 객체
    this.damage = def.damage * damageMul;
    this.isBoss = !!def.boss;
    this.speedMul = speedMul;
    this.prey = null; // 쫓는 소인
    this.cooldown = rng() * def.attackIntervalSec;
    this.slowLeft = 0;
    this.slowMul = 1;
    // 6B 5속성 상태: 화상 { left, dps, tickSec, tickLeft, attacker }, 빙결 감속(이동·공격 속도 배율)
    this.guardLeft = 0; // 7D 정예 등장 보호막 남은 시간 (data/monsters.js ELITE_GUARD)
    this.burn = null;
    this.chillLeft = 0;
    this.chillMove = 1;
    this.chillAtk = 1;
    this.stunLeft = 0; // [충격파 강화] 기절 남은 시간
    this.stunGuard = 0; // 다시 기절하지 않는 남은 시간
    this.groggyLeft = 0; // 토벌전 그로기 남은 시간 (동력 수정을 모두 부쉈을 때)
    // 6G 보스 고유 패턴 (core/bossSkills.js): 다음 패턴까지 남은 초, 순서, 예고 중인 패턴, 암석 껍질
    this.skillLeft = def.skills?.firstSec ?? 0;
    this.skillIndex = 0;
    this.cast = null;
    this.shell = 0;
    this.shellMax = 0;
    // 6I 특성 (core/monsterTraits.js): 돌진, 짧은 보호막
    this.dashLeft = 0;
    this.dashWait = def.dash ? rng() * def.dash.everySec * 0.5 : 0;
    this.dashHit = false;
    this.barrier = 0;
    this.barrierMax = 0;
    this.barrierLeft = 0;
    this.barrierWait = def.barrier ? rng() * def.barrier.everySec * 0.5 : 0;
    // 7G: 위장 남은 시간, 회복·불씨·순간이동 주기
    this.disguiseLeft = def.disguise?.wakeSec ?? 0;
    this.auraWait = def.healAura?.everySec ?? 0;
    this.trailWait = def.trail?.everySec ?? 0;
    this.blinkWait = def.blink?.everySec ?? 0;
    this._field = null;
  }

  get speed() {
    return this.def.speed * this.speedMul * (this.slowLeft > 0 ? this.slowMul : 1) * (this.chillLeft > 0 ? this.chillMove : 1)
      * (this.dashLeft > 0 ? this.def.dash.speedMul : 1);
  }

  /** 6B 빙결 감속 (다시 맞으면 시간을 새로 쓴다) */
  chill({ sec, moveMul, attackSpeedMul }) {
    this.chillLeft = sec;
    this.chillMove = moveMul;
    this.chillAtk = attackSpeedMul;
  }

  slow({ mul, sec }) {
    this.slowMul = mul;
    this.slowLeft = sec;
  }

  /** 이 몬스터 위치 기준 걸음 수 지도. 칸이나 지형이 바뀔 때만 다시 계산한다 */
  walkField(grid) {
    const cellIndex = grid.index(this.cell.x, this.cell.y);
    if (this._field?.cellIndex !== cellIndex || this._field.version !== grid.version) {
      this._field = { cellIndex, version: grid.version, ...walkDistances(grid, this.cell.x, this.cell.y) };
    }
    return this._field;
  }
}
