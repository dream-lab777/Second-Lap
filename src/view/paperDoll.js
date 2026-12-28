// 6L 로비 페이퍼돌: 빈손 몸통 시트 위에 장착 무기를 HTML로 겹친다. 6N: 손 자리·크기·각도·주먹은 전투와 같은 값(theme.js HANDS·HELD, heldPose.js)을 쓴다
import { HELD, SWING, GEAR_GLOW, ELEMENT_COLORS, cssColor } from './theme.js';
import { sheetInfo, dropUrl, spriteIcon, weaponGrip } from './assetLoader.js';
import { handsOf } from './heldPose.js';
import { fistUrl } from './fistArt.js';

const pct = (v) => `${+(v * 100).toFixed(3)}%`;

/** 페이퍼돌에 넘기는 CSS 변수: 손 자리, 손잡이, 무기 크기, 각도 3개, 주먹 크기 (모두 전투와 같은 값에서 나온다) */
export function dollVars(body, look, grip) {
  const { idle, act } = handsOf(body.name);
  const H = HELD[look.weapon.kind];
  const at = (v) => pct(v / body.frameWidth);
  return [
    `--x0:${at(idle[0])}`, `--y0:${at(idle[1])}`, `--x1:${at(act[0])}`, `--y1:${at(act[1])}`,
    `--r0:${H.idle}rad`, `--r1:${H.raise}rad`, `--r2:${H.strike}rad`,
    `--w:${pct((H.size * body.bodyHeight) / body.frameWidth)}`, `--gx:${pct(grip[0])}`, `--gy:${pct(grip[1])}`, `--fw:${at(SWING.fistDots)}`,
    `--foot:${pct(body.anchor[1])}`, `--breathe:${1 + SWING.breathe * 2}`,
  ];
}

/**
 * @param id 병종 id 또는 심연 직업 id, hero: 심연 영웅인지
 * @param look { weapon, armor } (weaponSpriteMapper)
 * @param moving 무기를 휘두르며 움직일지 (작은 초상화는 가만히)
 */
export function dollHtml(id, look, { hero = false, cls = '', moving = true } = {}) {
  const body = sheetInfo(hero ? 'abyssBase' : 'unitBase', id);
  const gear = dropUrl(look.weapon.key);
  if (!body || !gear) return spriteIcon(hero ? 'abyssClass' : 'unit', id, `doll ${cls}`); // 그림을 못 읽었으면 예전 초상화
  const vars = [...dollVars(body, look, weaponGrip(look.weapon.key) ?? HELD[look.weapon.kind].grip), `--el:${cssColor(ELEMENT_COLORS[look.weapon.element] ?? GEAR_GLOW.gold)}`];
  if (look.armor) vars.push(`--armor:${cssColor(look.armor.color)}`);
  return `<span class="doll glow-${look.weapon.glow}${moving ? ' moving' : ''} ${cls}" style="${vars.join(';')}" data-weapon="${look.weapon.key}" aria-hidden="true">
    ${look.armor ? `<i class="doll-ring lv-${look.armor.glow}"></i>` : ''}<span class="doll-rig"><i class="doll-body" style="background-image:url('${body.url}')"></i>
    <span class="doll-hand"><img src="${gear}" alt="" draggable="false" /></span><img class="doll-fist" src="${fistUrl(body.name)}" alt="" draggable="false" /></span></span>`;
}
