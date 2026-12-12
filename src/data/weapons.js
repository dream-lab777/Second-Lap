// 무기 정의. 새 무기는 여기에 추가하면 소환 버튼까지 자동으로 생긴다.
// splash: 타격 지점에서 몇 칸까지 함께 피해를 주는지 (0 = 한 칸, 1 = 3×3)
export const WEAPONS = {
  pickaxe: {
    id: 'pickaxe',
    name: '곡괭이',
    desc: '빠르게 한 칸',
    cost: 10,
    damage: 3,
    attackIntervalSec: 0.5,
    splash: 0,
    speed: 3.4, // 칸/초
    hp: 20, // 2단계(몬스터)부터 사용
  },
  hammer: {
    id: 'hammer',
    name: '대형 망치',
    desc: '느리지만 3×3',
    cost: 40,
    damage: 8,
    attackIntervalSec: 1.4,
    splash: 1,
    speed: 2.5,
    hp: 35,
  },
};
