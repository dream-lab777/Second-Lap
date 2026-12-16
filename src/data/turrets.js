// 레이저 포탑 (MVP 4.5A). 중층에 묻혀 있다가 노출되면 깨어나 가장 가까운 소인을 쏜다.
// 블록 체력·파편은 balance.js의 BLOCK_TYPES.turret (중층 블록 체력 × hpMul)
// damage는 스테이지 피해 배율(monsterDamageMul)을 곱해 쓴다
export const TURRETS = {
  laser: {
    id: 'laser', name: '레이저 포탑',
    hpMul: 3, // 중층 블록 체력의 배수 (기획 2.5~3.5배)
    shards: 12, // 파괴 보너스 파편
    range: 4.8, // 조준 사거리(칸)
    aimSec: 0.5, // 붉은 조준선 경고 시간
    intervalSec: 1.6, // 발사 간격 (조준 포함)
    damage: 16, // 광선 한 발 (일반 곡괭이는 한 방, 마법사 두 방, 검/방패 다섯 방. 스테이지 배율 적용)
    lockLeeway: 0.8, // 조준 중 목표가 사거리 밖으로 이만큼까지 벗어나도 쏜다
    burst: { radius: 1, damage: 30 }, // 파괴될 때 주변 블록 연쇄 피해 (체력 배율 적용 전 수치)
  },
};
