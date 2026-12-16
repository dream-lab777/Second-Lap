/**
 * 레이저 포탑 (MVP 4.5A). 중층에 묻힌 포탑 블록 하나에 붙는 상태.
 * 블록이 노출되면 깨어나 사거리 안 가장 가까운 소인을 aimSec 동안 조준한 뒤 광선을 쏜다.
 * 체력은 블록(block.hp)이 들고 있고, 블록이 부서지면 포탑도 멈춘다
 */
export class Turret {
  constructor({ id, block, def, damageMul = 1 }) {
    this.id = id;
    this.block = block;
    this.def = def; // data/turrets.js의 정의
    this.x = block.x;
    this.y = block.y;
    this.damage = def.damage * damageMul;
    this.active = false; // 노출되어 깨어났는지
    this.cooldown = 0; // 다음 조준을 시작할 수 있을 때까지
    this.aim = null; // 조준 중인 소인
    this.aimLeft = 0;
  }

  get alive() {
    return this.block.hp > 0;
  }

  get hp() {
    return this.block.hp;
  }

  get maxHp() {
    return this.block.maxHp;
  }

  distanceTo(point) {
    return Math.hypot(point.x - this.x, point.y - this.y);
  }
}
