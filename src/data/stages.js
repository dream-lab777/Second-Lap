// 스테이지(덩어리) 정의. 반지름 단위는 칸
export const STAGES = {
  lump: {
    id: 'lump',
    name: '미확인 덩어리',
    gridSize: 25,
    radius: 11.3, // 평균 반지름
    wobble: 0.9, // 외곽이 울퉁불퉁한 정도 (비정형)
    rockRatio: 0.64, // 중심에서 외곽까지의 비율이 이보다 작으면 중층
    coreHalf: 1, // 1 = 3×3 코어
  },
};

export const DEFAULT_STAGE = 'lump';
