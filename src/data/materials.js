// 4단계 대장간·룬워드용 재료. 판이 끝나면 영구 저장된다 (saveStorage의 'materials' 항목)
// kind: region 지역 주재료, byproduct 몬스터·보스 부산물, rune 기초 룬, special 특수 재화
// boss: 보스 부산물 (대장간 제작 비용·분해 환원 규칙이 다르다)
// id는 세이브에 그대로 저장되므로 바꾸지 않는다
export const MATERIALS = {
  rockShard: { id: 'rockShard', name: '암석 파편', kind: 'region' },
  iceCrystal: { id: 'iceCrystal', name: '빙결 수정', kind: 'region' },
  ancientGear: { id: 'ancientGear', name: '고대 톱니', kind: 'region' },
  obsidian: { id: 'obsidian', name: '화산 흑요석', kind: 'region' },

  miteJaw: { id: 'miteJaw', name: '진드기 턱뼈', kind: 'byproduct' },
  beetleShell: { id: 'beetleShell', name: '딱정벌레 등갑', kind: 'byproduct' },
  golemCore: { id: 'golemCore', name: '골렘의 핵', kind: 'byproduct', boss: true },
  guardianHeart: { id: 'guardianHeart', name: '수호자의 심장', kind: 'byproduct', boss: true },

  runeStone: { id: 'runeStone', name: '돌 룬', kind: 'rune', tag: '채굴' },
  runeIron: { id: 'runeIron', name: '철 룬', kind: 'rune', tag: '방어' },
  runeWind: { id: 'runeWind', name: '바람 룬', kind: 'rune', tag: '속도' },
  runeFlame: { id: 'runeFlame', name: '불꽃 룬', kind: 'rune', tag: '폭발' },
  runeFang: { id: 'runeFang', name: '송곳니 룬', kind: 'rune', tag: '치명/처치' },
  runeAbyss: { id: 'runeAbyss', name: '심연 룬', kind: 'rune', tag: '보스 전용' },

  // 무기 소켓에 박힌 룬을 꺼낼 때 1개 쓴다 (4단계 대장간)
  runeExtractor: { id: 'runeExtractor', name: '룬 추출석', kind: 'special' },
};

/**
 * 드롭 규칙. chance는 0~1, count는 개수(기본 1). 'theme.material', 'theme.rune'은 그 스테이지 테마의 재료와 룬
 * - midBlock: 중층(유물·둥지 포함) 블록 하나를 부술 때마다
 * - relicBlock: 묻힌 유물 블록을 부술 때 (중층 드롭과 따로 한 번 더)
 * - clear: 스테이지를 클리어했을 때
 * - clearNoBoss: 보스가 나오지 않는 스테이지를 클리어했을 때 추가로
 * - turret: 레이저 포탑을 부술 때
 * - monsters: 몬스터별 처치 보상. 보스는 확정 드롭
 */
export const DROPS = {
  midBlock: [{ id: 'theme.material', chance: 0.06 }],
  relicBlock: [{ id: 'theme.rune', chance: 0.15 }],
  clear: [
    { id: 'theme.material', chance: 1, count: 4 },
    { id: 'theme.rune', chance: 0.6 }, // 3단계 40% → 4단계 60% (돌·불꽃 룬 부족 보정)
  ],
  clearNoBoss: [{ id: 'runeExtractor', chance: 0.15 }],
  // 레이저 포탑을 부술 때: 지역 재료 1~2개 확정 (MVP 4.5A)
  turret: [{ id: 'theme.material', chance: 1 }, { id: 'theme.material', chance: 0.5 }],
  monsters: {
    mite: [{ id: 'miteJaw', chance: 0.3 }, { id: 'runeWind', chance: 0.02 }],
    beetle: [{ id: 'beetleShell', chance: 0.6 }, { id: 'runeIron', chance: 0.08 }, { id: 'runeFang', chance: 0.06 }],
    golem: [{ id: 'golemCore', chance: 1 }, { id: 'runeAbyss', chance: 1 }, { id: 'runeFang', chance: 1 }, { id: 'runeExtractor', chance: 1 }],
    guardian: [{ id: 'guardianHeart', chance: 1 }, { id: 'runeAbyss', chance: 1, count: 2 }, { id: 'runeExtractor', chance: 1 }],
  },
};
