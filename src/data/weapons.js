// 무기(유닛) 정의. 새 무기는 여기에 추가하면 소환 버튼까지 자동으로 생긴다.
// splash: 타격 지점에서 몇 칸까지 함께 피해를 주는지 (0 = 한 칸, 1 = 3×3)
// range: 0이면 근접, 그 외에는 투사체 사거리(칸)
// chasesMonsters: 멀리 있는 몬스터도 쫓아간다. 나머지는 공격이 닿는 몬스터만 상대한다
export const WEAPONS = {
  pickaxe: {
    id: 'pickaxe', name: '곡괭이', desc: '빠르게 한 칸씩 채굴',
    cost: 10, hp: 15, blockDamage: 3, monsterDamage: 2,
    attackIntervalSec: 0.5, range: 0, splash: 0, speed: 3.4,
  },
  sword: {
    id: 'sword', name: '검/방패', desc: '몬스터를 쫓아가 싸움',
    cost: 25, hp: 80, blockDamage: 2, monsterDamage: 10,
    attackIntervalSec: 0.6, range: 0, splash: 0, speed: 3.2, chasesMonsters: true,
  },
  mage: {
    id: 'mage', name: '마법사', desc: '멀리서 마법탄 발사',
    cost: 30, hp: 25, blockDamage: 4, monsterDamage: 7,
    attackIntervalSec: 1.0, range: 3.5, splash: 0, speed: 2.8, projectileSpeed: 9,
  },
  hammer: {
    id: 'hammer', name: '대형 망치', desc: '느리지만 3×3 파괴',
    cost: 40, hp: 45, blockDamage: 8, monsterDamage: 6,
    attackIntervalSec: 1.4, range: 0, splash: 1, speed: 2.5,
  },
};
