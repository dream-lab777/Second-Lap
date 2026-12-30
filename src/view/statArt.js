// 6P 스탯 도트 아이콘 12×12 (체력·블록·몬스터·피해 감소…). 글자 이름표 대신 쓴다. 같은 그림은 한 번만 그린다
import { PixelArt, artToDataUrl } from './pixelArt.js';
import { elementIcon } from './elementBadge.js';

const O = 0x10141f;
const DRAW = {
  hp: (a) => a.disc(3.5, 4, 2.6, 0xff5f6d).disc(8.5, 4, 2.6, 0xff5f6d).poly([[1, 5], [11, 5], [6, 11]], 0xff5f6d).rect(3, 3, 1, 1, 0xffffff),
  block: (a) => a.rect(1, 2, 10, 8, 0x8b97ab).rect(1, 2, 10, 2, 0xc3ccdb).line(6, 3, 5, 6, O).line(5, 6, 8, 9, O),
  monster: (a) => a.line(3, 8, 10, 1, 0xe3ebf2, 1, 2).line(1, 6, 5, 10, 0xe2b65a, 1, 1).line(1, 10, 2, 9, 0x9a6a3a, 1, 2),
  guard: (a) => a.poly([[1, 1], [11, 1], [11, 6], [6, 11.5], [1, 6]], 0x5f9fe8).poly([[6, 1], [11, 1], [11, 6], [6, 11.5]], 0x3a6fb4).rect(5, 3, 2, 5, 0xe8f3ff),
  speed: (a) => a.ring(6, 6, 5.2, 1.6, 0xffd57a).line(6, 6, 6, 3, 0xffffff).line(6, 6, 8, 6, 0xffffff),
  move: (a) => a.rect(3, 1, 4, 7, 0xb27a45).rect(3, 7, 8, 3, 0xd59a5c).rect(3, 10, 8, 1, 0x6b4526),
  skill: (a) => a.poly([[6, 0], [7.5, 4.5], [12, 6], [7.5, 7.5], [6, 12], [4.5, 7.5], [0, 6], [4.5, 4.5]], 0xb79cff).rect(5, 5, 2, 2, 0xffffff),
  boss: (a) => a.poly([[1, 10], [1, 2], [4, 5.5], [6, 1], [8, 5.5], [11, 2], [11, 10]], 0xffc93f).rect(1, 9, 10, 1, 0xa9742a).rect(5, 6, 2, 2, 0xff5f6d),
  vision: (a) => a.ellipse(6, 6, 5.6, 3.6, 0xe8f3ff).disc(6, 6, 2.2, 0x3f9f8f).rect(5, 5, 1, 1, 0xffffff),
  capture: (a) => a.disc(6, 6, 5, 0xff5f6d).rect(1, 6, 10, 5, 0xe8f3ff).rect(1, 5, 10, 2, O).disc(6, 6, 1.6, 0xffffff),
  exp: (a) => a.poly([[6, 0.5], [11, 6], [6, 11.5], [1, 6]], 0x7fe39a).poly([[6, 0.5], [6, 11.5], [1, 6]], 0xc4ffd2),
  essence: (a) => a.poly([[6, 0.5], [10, 6], [6, 11.5], [2, 6]], 0xffb84a).poly([[6, 0.5], [6, 11.5], [2, 6]], 0xffe6a8),
};
const cache = new Map();

/** 화면 이름 → 아이콘. 저항 셋은 속성 아이콘을 빌린다 */
export const ICON_OF = {
  체력: 'hp', '최대 체력': 'hp', '공격 속도': 'speed', '포획 확률': 'capture', '블록 피해': 'block', 채굴력: 'block', '몬스터 피해': 'monster', 공격력: 'monster', '피해 감소': 'guard', '공격 간격': 'speed', '이동 속도': 'move',
  '보스 피해': 'boss', '스킬 피해': 'skill', 시야: 'vision', 경험치: 'exp', 정수: 'essence',
};
export const RESIST = { '화염 저항': 'fire', '빙결 저항': 'ice', '폭발 저항': 'physical' };

/** 스탯 이름의 도트 아이콘 (이름은 title·alt로 남긴다) */
export function statIcon(name) {
  if (RESIST[name]) return elementIcon(RESIST[name], 'stat-pic');
  const kind = ICON_OF[name];
  if (!kind) return '';
  if (!cache.has(kind)) {
    const art = new PixelArt(12, 12);
    DRAW[kind](art);
    art.outline(O);
    cache.set(kind, artToDataUrl(art, 2));
  }
  return `<img class="stat-pic" src="${cache.get(kind)}" alt="${name}" draggable="false" />`;
}
