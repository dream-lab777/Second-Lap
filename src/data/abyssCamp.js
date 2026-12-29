// 6Y 심연 0m 입구 캠프와 고대 차원문. 탐사는 언제나 여기서 시작한다
// 칸 단위. 자리는 출발 지점(ABYSS_MAP.startX, y)에서의 거리

/**
 * rx·ry: 안전 구역 타원 반지름, y: 한가운데 줄이자 출발 지점, spawnGap: 둘레 이만큼은 몬스터가 태어나지 않는다
 * spots: 모닥불·천막·횃불은 장식, warpgate 차원문과 guide 안내인은 말을 걸 수 있다
 * path: 돌길 [x0, y0, x1, y1] (양 끝 포함). 출발 지점에서 차원문과 아래쪽 굴 입구로 이어진다
 */
export const ABYSS_CAMP = {
  rx: 7, ry: 5, y: 1, spawnGap: 3,
  spots: {
    campfire: [[-3, 1]], tent: [[-5, 0]], warpgate: [[3, 0]], guide: [[5, 1]], torch: [[-2, 4], [2, 4]],
  },
  path: [[-2, 0, 3, 0], [0, 0, 0, 5]],
};

/**
 * 차원문. approach: 이 거리 안에 들어서면 창이 저절로 열린다, rearm: 이만큼 멀어져야 다시 저절로 열린다
 * tap: 이 거리 안의 차원문·안내인은 눌러서도 연다, landing: 관문 아래 내려서는 줄
 */
export const ABYSS_WARP = { approach: 1.2, rearm: 2.4, tap: 8, landing: 2 };
