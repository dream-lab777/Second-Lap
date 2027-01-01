// MVP 5A 심연 Act 구성. 50m마다 Act가 바뀌고 Act 끝(50/100/150m)에 보스방이 있다.
// 150m 너머는 마지막 Act의 생태가 이어지며 50m마다 세 보스가 차례로 돌아가며 더 강해져 나온다 (무한 깊이)
// material: 그 Act에서 나오는 원정 대장간 지역 재료 (data/materials.js id)
export const ABYSS_ACTS = [
  { act: 1, name: '석회 동굴', from: 0, to: 50, boss: 'caveLord', material: 'rockShard' },
  { act: 2, name: '수정 심층', from: 50, to: 100, boss: 'crystalQueen', material: 'iceCrystal' },
  { act: 3, name: '화산 심연', from: 100, to: 150, boss: 'abyssColossus', material: 'obsidian' },
];

/** 마지막 Act 너머의 무한 구간 이름 */
export const ABYSS_ENDLESS_NAME = '끝없는 심연';

/** MVP 5B 차원 아레나 이름 (포탈 너머). 크기는 abyssBalance.js의 ABYSS_PORTAL.arena */
export const ABYSS_DIMENSION_NAME = '차원 석실';
