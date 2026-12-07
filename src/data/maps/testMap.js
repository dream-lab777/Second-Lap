// MVP 테스트 맵 (1280x720 기준 좌표)
// - cities: 거점 목록. type은 특수 거점 확장용 (MVP는 모두 'city')
// - edges: 양방향 연결 경로 [도시 id, 도시 id]. 출병은 연결된 도시로만 가능.
//   게임 중 GameState.addEdge()로 경로를 추가할 수 있음 (MVP 6단계 우회로 개척)
export const testMap = {
  id: 'test',
  cities: [
    { id: 'p1', type: 'city', x: 160, y: 360, owner: 'player', troops: 40 },
    { id: 'e1', type: 'city', x: 1120, y: 360, owner: 'enemy', troops: 40 },
    { id: 'n1', type: 'city', x: 400, y: 170, owner: 'neutral', troops: 25 },
    { id: 'n2', type: 'city', x: 400, y: 550, owner: 'neutral', troops: 30 },
    { id: 'n3', type: 'city', x: 640, y: 360, owner: 'neutral', troops: 60 },
    { id: 'n4', type: 'city', x: 880, y: 170, owner: 'neutral', troops: 30 },
    { id: 'n5', type: 'city', x: 880, y: 550, owner: 'neutral', troops: 25 },
  ],
  edges: [
    ['p1', 'n1'],
    ['p1', 'n2'],
    ['n1', 'n3'],
    ['n2', 'n3'],
    ['n1', 'n4'],
    ['n2', 'n5'],
    ['n3', 'n4'],
    ['n3', 'n5'],
    ['n4', 'e1'],
    ['n5', 'e1'],
  ],
};
