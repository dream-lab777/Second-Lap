// 6L 로비 페이퍼돌: 빈손 몸통 시트 위에 장착 무기를 HTML로 겹쳐, 전투와 같은 손 자리(theme.js HANDS)에서 휘두르게 한다
import { HANDS, HELD, GEAR_GLOW, ELEMENT_COLORS, cssColor } from './theme.js';
import { sheetInfo, dropUrl, spriteIcon } from './assetLoader.js';

const FRAME = 64; // 시트 한 프레임의 도트 수 (HANDS 좌표의 기준)
const at = (v) => `${(v / FRAME) * 100}%`;

/**
 * @param id 병종 id 또는 심연 직업 id, hero: 심연 영웅인지
 * @param look { weapon, armor } (weaponSpriteMapper)
 * @param moving 무기를 휘두르며 움직일지 (작은 초상화는 가만히)
 */
export function dollHtml(id, look, { hero = false, cls = '', moving = true } = {}) {
  const body = sheetInfo(hero ? 'abyssBase' : 'unitBase', id);
  const gear = dropUrl(look.weapon.key);
  if (!body || !gear) return spriteIcon(hero ? 'abyssClass' : 'unit', id, `doll ${cls}`); // 그림을 못 읽었으면 예전 초상화
  const [idle, act] = HANDS[body.name];
  const H = HELD[look.weapon.kind];
  const [gx, gy] = HELD.grip;
  const vars = [
    `--x0:${at(idle[0])}`, `--y0:${at(idle[1])}`, `--x1:${at(act[0])}`, `--y1:${at(act[1])}`,
    `--r0:${H.idle}rad`, `--r1:${H.raise}rad`, `--r2:${H.strike}rad`,
    `--w:${H.size * 100}%`, `--gx:${gx * 100}%`, `--gy:${gy * 100}%`, `--foot:${body.anchor[1] * 100}%`,
    `--el:${cssColor(ELEMENT_COLORS[look.weapon.element] ?? GEAR_GLOW.gold)}`,
  ];
  if (look.armor) vars.push(`--armor:${cssColor(look.armor.color)}`);
  return `<span class="doll glow-${look.weapon.glow}${moving ? ' moving' : ''} ${cls}" style="${vars.join(';')}" data-weapon="${look.weapon.key}" aria-hidden="true">
    ${look.armor ? `<i class="doll-ring lv-${look.armor.glow}"></i>` : ''}<i class="doll-body" style="background-image:url('${body.url}')"></i>
    <span class="doll-hand"><img src="${gear}" alt="" draggable="false" /></span></span>`;
}
