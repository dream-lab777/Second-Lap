// 7F 보스 포획 알림 칩: 원정과 심연이 함께 쓴다 (왼쪽 위 PickToast에 금빛·진홍으로)
import { monsterIcon } from './monsterArt.js';

/** @param r recordCapture의 결과 + name */
export const bossCaptureChip = ({ id, name, first, level, levelUp, essence }) => ({
  id: `boss-pet-${id}`, icon: monsterIcon(id), title: first ? '보스 포획!' : name, cls: 'boss-pet', color: '#ffc93f',
  text: first ? `${name}` : levelUp ? `펫 Lv.${level}` : `또 포획${essence ? ` · 정수 +${essence}` : ''}`,
});
