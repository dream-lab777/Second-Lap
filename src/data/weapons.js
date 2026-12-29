// 무기(유닛) 정의. summonWeight는 균형 편성의 랜덤 소환 비율(%). 주력 병종을 고르면 focus.js의 비율을 쓴다
// splash: 타격 지점에서 몇 칸까지 함께 피해를 주는지 (0 = 한 칸, 1 = 3×3)
// range: 0이면 근접, 그 외에는 투사체 사거리(칸)
// chasesMonsters: 멀리 있는 몬스터도 쫓아간다. 나머지는 공격이 닿는 몬스터만 상대한다
// shellDamageMul: 6G 암석 골렘의 암석 껍질에 주는 피해 배율 (없으면 1)
// huntsTurrets: 노출된 레이저 포탑을 몬스터 다음으로 먼저 노린다
//
// abilities: 희귀도 3(에픽)·4(전설)에 붙는 특수 능력 (MVP 4.5A). 전설은 에픽 능력도 함께 가진다.
//   mods는 core/statCalculator.js가 스탯으로 바꾼다 (Mul은 곱, Add는 합, 객체는 나중 것이 우선)
//   - extraShotsAdd / shotDamageMul: 한 번에 쏘는 투사체 추가 수와 한 발 피해 배율
//   - blastRatioAdd: 착탄 주변 1칸 폭발 (유물 폭렬 구슬과 같은 규칙)
//   - combo { every, hits?, splashAdd? }: every번째 공격마다 hits번 연타하거나 범위를 splashAdd칸 넓힌다
//   - shatter { count, ratio }: 블록을 부수면 맞닿은 노출 블록 count개에 블록 피해 × ratio
//   - stun { sec, knockback, guardSec }: 맞은 몬스터 기절과 넉백(칸). 기절이 끝난 뒤 guardSec 동안은 다시 기절하지 않는다
//   - turretDamageMul / bossHitPctAdd: 포탑·보스 추가 피해
//   - cleave { count, reach }: 몬스터·포탑을 칠 때 reach칸 안의 적 count개까지 함께 벤다
//   - shieldPctAdd: 소환·합체 때 최대 체력 비율만큼 보호막
//   - aura { radius, damageTakenMul }: 주변 아군(자신 제외)이 받는 피해 감소
//   - counter { ratio, range, cooldownSec }: 맞으면 공격한 적에게 몬스터 피해 × ratio 검기 반격
export const WEAPONS = {
  pickaxe: {
    id: 'pickaxe', name: '곡괭이', summonWeight: 25,
    hp: 15, blockDamage: 3, monsterDamage: 2,
    attackIntervalSec: 0.5, range: 0, splash: 0, speed: 3.4, shellDamageMul: 1.8,
    abilities: {
      3: { name: '고속 연타', desc: '3번째 공격마다 2연타, 블록 피해 +50%', mods: { combo: { every: 3, hits: 2 }, blockDamageMul: 1.5 } },
      4: { name: '균열 파쇄', desc: '블록을 부수면 맞닿은 노출 블록 2개에 충격파, 30% 확률로 파편 +1', mods: { shatter: { count: 2, ratio: 1 }, bonusShardChanceAdd: 0.3 } },
    },
  },
  sword: {
    id: 'sword', name: '검/방패', summonWeight: 25,
    hp: 80, blockDamage: 2, monsterDamage: 10,
    attackIntervalSec: 0.6, range: 0, splash: 0, speed: 3.2, chasesMonsters: true, huntsTurrets: true,
    abilities: {
      3: { name: '회전 베기', desc: '주변 적 3체까지 함께 베기, 소환·합체 때 최대 체력 30% 보호막', mods: { cleave: { count: 3, reach: 1.4 }, shieldPctAdd: 0.3 } },
      4: { name: '지휘관 오라', desc: '2.5칸 안 아군이 받는 피해 -20%, 맞으면 검기 반격', mods: { aura: { radius: 2.5, damageTakenMul: 0.8 }, counter: { ratio: 1, range: 3.5, cooldownSec: 0.8 } } },
    },
  },
  mage: {
    id: 'mage', name: '마법사', summonWeight: 25,
    hp: 25, blockDamage: 4, monsterDamage: 7,
    attackIntervalSec: 1.0, range: 3.5, splash: 0, speed: 2.8, projectileSpeed: 9,
    abilities: {
      3: { name: '이중 영창', desc: '마법탄 2발 (한 발 피해 75%), 옆 목표로 갈라진다', mods: { extraShotsAdd: 1, shotDamageMul: 0.75 } },
      4: { name: '연쇄 폭렬', desc: '마법탄이 착탄 주변 1칸에 50% 폭발', mods: { blastRatioAdd: 0.5 } },
    },
  },
  hammer: {
    id: 'hammer', name: '대형 망치', summonWeight: 25,
    hp: 45, blockDamage: 8, monsterDamage: 6,
    attackIntervalSec: 1.4, range: 0, splash: 1, speed: 2.5, shellDamageMul: 1.8,
    abilities: {
      3: { name: '충격파 강화', desc: '맞은 몬스터 0.5초 기절과 짧은 넉백', mods: { stun: { sec: 0.5, knockback: 0.4, guardSec: 0.6 } } },
      4: { name: '대지 강타', desc: '3번째 공격마다 5×5 지진, 포탑·보스 피해 +40%', mods: { combo: { every: 3, splashAdd: 1 }, turretDamageMul: 1.4, bossHitPctAdd: 0.4 } },
    },
  },
};
