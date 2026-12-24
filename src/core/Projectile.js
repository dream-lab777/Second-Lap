/**
 * 마법탄. 발사 순간의 스탯을 들고 날아가므로 쏜 소인이 죽어도 그대로 맞는다.
 * 몬스터를 노리면 따라가고, 도중에 죽으면 마지막 위치에 떨어진다.
 * damageMul: [이중 영창]처럼 여러 발로 나눌 때 한 발의 피해 배율. spread: 출발 위치를 옆으로 벌리는 칸 수
 */
export class Projectile {
  constructor({ id, shooter, aim, damageMul = 1, spread = 0 }) {
    this.id = id;
    this.weapon = shooter.weapon;
    this.rarity = shooter.rarity;
    this.isAbyssHero = !!shooter.isAbyssHero; // 5C 심연 영웅의 마법탄 (숙련도를 쌓지 않는다)
    this.owner = shooter; // 6B: 속성 적중 횟수(화염 폭발·빙결 보호막 주기)는 쏜 소인에게 센다
    this.stats = damageMul === 1 ? shooter.stats : {
      ...shooter.stats,
      blockDamage: shooter.stats.blockDamage * damageMul,
      monsterDamage: shooter.stats.monsterDamage * damageMul,
    };
    const dx = aim.x - shooter.x;
    const dy = aim.y - shooter.y;
    const len = Math.hypot(dx, dy) || 1;
    this.x = shooter.x - (dy / len) * spread;
    this.y = shooter.y + (dx / len) * spread;
    this.prevX = this.x;
    this.prevY = this.y;
    this.aim = aim; // 블록 또는 몬스터
    this.goal = { x: aim.x, y: aim.y };
    this.landed = false;
  }

  move(dtSec) {
    if (this.aim.hp > 0) this.goal = { x: this.aim.x, y: this.aim.y };
    const step = this.weapon.projectileSpeed * dtSec;
    const dx = this.goal.x - this.x;
    const dy = this.goal.y - this.y;
    const len = Math.hypot(dx, dy);
    if (len <= step) {
      this.x = this.goal.x;
      this.y = this.goal.y;
      this.landed = true;
    } else {
      this.x += (dx / len) * step;
      this.y += (dy / len) * step;
    }
  }
}
