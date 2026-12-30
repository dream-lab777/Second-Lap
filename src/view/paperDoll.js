// 로비 페이퍼돌: 빈손 몸통 + 장착 무기 + 손을 캔버스 한 장에 그린다. 손 자리·크기·컷은 전투와 같은 값(theme.js HANDS·HELD·BODY_SNAP, heldPose.js)
// 6Q: 겹친 HTML 그림을 없앴다. 문자열로 끼워 넣어도 스스로 그리도록 사용자 정의 요소 <tiny-doll>로 만들었다
import { HELD, MYTHIC_CSS, SWING, GEAR_GLOW, ELEMENT_COLORS, cssColor } from './theme.js';
import { sheetInfo, dropUrl, spriteIcon, weaponGrip } from './assetLoader.js';
import { arcCells, armOf, armPose, heldDots, snapPose } from './heldPose.js';
import { fistTurn, gripParts, HAND_SIZE } from './handArt.js';
import { elementIcon } from './elementBadge.js';

/** 캔버스가 담는 범위(몸 도트). 휘두른 무기 끝까지 들어가게 64×64 프레임보다 넓다 */
export const DOLL_VIEW = { left: 26, right: 54, top: 22, bottom: 14, zoom: 4, push: 4 };
/** 작은 썸네일이 오려 내는 얼굴·어깨 크기(몸 도트) */
export const PORTRAIT_DOTS = 40;

const images = new Map();
function image(url) {
  if (!images.has(url)) {
    images.set(url, new Promise((done) => {
      const img = new Image();
      img.onload = () => done(img);
      img.onerror = () => done(null);
      img.src = url;
    }));
  }
  return images.get(url);
}

/** 컷 하나를 그린다. (0, 0)은 발 기준점, 단위는 몸 도트 */
export function drawDoll(ctx, { body, sheet, weapon, grip, uppers, fores, fist, look }, cut) {
  const step = { dip: 'idle', arc: 'strike' }[cut] ?? cut;
  const { kind, glow, element, mythic } = look.weapon;
  const halo = mythic ? MYTHIC_CSS : cssColor(GEAR_GLOW.gold); // 6Z-1 신화는 붉은 기운
  const pose = snapPose(kind, step);
  const color = ELEMENT_COLORS[element] ?? 0xffffff;
  const arm = armPose(sheet, pose.frame, pose.arm);
  const joint = armOf(sheet.name, pose.frame);
  const [hx, hy] = arm.hand;
  const { frameWidth: fw, frameHeight: fh, anchor } = sheet;
  const zoom = ctx.getTransform().a;
  ctx.save();
  ctx.translate(pose.push * DOLL_VIEW.push, -pose.lift);
  ctx.rotate(pose.tilt);
  ctx.scale(pose.sx, pose.sy * (cut === 'dip' ? SWING.idleDip : 1));
  const drawWeapon = () => {
    const size = heldDots(kind, sheet);
    if (glow > 1 || mythic) {
      const a = pose.rot - Math.PI / 4;
      const r = size * 0.42;
      const cx = hx + Math.cos(a) * size * HELD[kind].head;
      const cy = hy + Math.sin(a) * size * HELD[kind].head;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, `${halo}99`);
      g.addColorStop(1, `${halo}00`);
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(pose.rot);
    if (glow || mythic) {
      ctx.shadowColor = glow > 1 || mythic ? halo : cssColor(color);
      ctx.shadowBlur = zoom * (glow > 1 || mythic ? 2.4 : 1.6);
    }
    ctx.drawImage(weapon, -grip[0] * size, -grip[1] * size, size, size);
    ctx.restore();
  };
  if (!pose.front) drawWeapon();
  ctx.drawImage(body, pose.frame * fw, 0, fw, fh, -anchor[0] * fw, -anchor[1] * fh, fw, fh);
  if (pose.front) drawWeapon();
  // 관절을 축으로 돌려 그린다 (전투의 HeldGear._snap과 같다)
  const hang = (image, at, pivot, angle) => {
    ctx.save();
    ctx.translate(at[0] + 0.5, at[1] + 0.5);
    ctx.rotate(angle);
    ctx.drawImage(image, -pivot[0] - 0.5, -pivot[1] - 0.5);
    ctx.restore();
  };
  hang(uppers[pose.frame], arm.shoulder, joint.shoulder, arm.up);
  hang(fores[pose.frame], arm.elbow, joint.elbow, arm.fore);
  if (cut === 'arc') {
    ctx.fillStyle = mythic ? MYTHIC_CSS : cssColor(element === 'physical' ? 0xffffff : color);
    for (const [x, y, alpha] of arcCells(kind, sheet)) {
      ctx.globalAlpha = alpha;
      ctx.fillRect(hx + x - 0.5, hy + y - 0.5, 1, 1);
    }
    ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(fistTurn(pose.rot));
  ctx.drawImage(fist, -HAND_SIZE / 2, -HAND_SIZE / 2);
  ctx.restore();
  ctx.restore();
}

/** 6R 무기마다 다른 그림이 있으면 그것, 없으면 속성 그림 */
const weaponArt = ({ art, key }) => (dropUrl(art) ? art : key);

const specs = new Map(); // data-doll → { hero, id, look }

if (globalThis.customElements && !customElements.get('tiny-doll')) {
  customElements.define('tiny-doll', class extends HTMLElement {
    async connectedCallback() {
      const { hero, id, look, moving, portrait } = specs.get(this.dataset.doll);
      const sheet = sheetInfo(hero ? 'abyssBase' : 'unitBase', id);
      const art = weaponArt(look.weapon);
      const [body, weapon] = await Promise.all([image(sheet.url), image(dropUrl(art))]);
      if (!this.isConnected || !body || !weapon) return;
      const canvas = this.querySelector('canvas');
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      if (portrait) {
        const n = PORTRAIT_DOTS;
        const top = Math.max(0, sheet.anchor[1] * sheet.frameHeight - sheet.bodyHeight - 1);
        canvas.width = canvas.height = n * 2;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(body, sheet.anchor[0] * sheet.frameWidth - n / 2, top, n, n, 0, 0, n * 2, n * 2);
        return;
      }
      const V = DOLL_VIEW;
      const parts = { ...gripParts(body, sheet), sheet, weapon, look, grip: weaponGrip(art) ?? HELD[look.weapon.kind].grip };
      const paint = (cut) => {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(V.zoom, 0, 0, V.zoom, (V.left + sheet.anchor[0] * sheet.frameWidth) * V.zoom, (V.top + sheet.anchor[1] * sheet.frameHeight) * V.zoom);
        drawDoll(ctx, parts, cut);
        this.dataset.cut = cut;
      };
      const loop = moving && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? SWING.loop : [['idle', 0]];
      // 화면을 다시 그려도 동작이 처음으로 돌아가지 않게 시계에서 지금 컷을 구한다
      const total = loop.reduce((sum, [, ms]) => sum + ms, 0);
      const tick = () => {
        let at = total ? performance.now() % total : 0;
        const [cut, ms] = loop.find(([, len]) => (at -= len) < 0) ?? loop[0];
        paint(cut);
        if (ms && this.isConnected) this.timer = setTimeout(tick, Math.max(16, -at));
      };
      tick();
    }

    disconnectedCallback() {
      clearTimeout(this.timer);
    }
  });
}

/**
 * @param id 병종 id 또는 심연 직업 id, hero: 심연 영웅인지
 * @param look { weapon, armor } (weaponSpriteMapper)
 * @param portrait 작은 썸네일: 얼굴·어깨만 오려 그리고 무기는 속성 배지로 대신한다
 * @param moving 컷을 되풀이하며 움직일지
 */
export function dollHtml(id, look, { hero = false, cls = '', moving = true, portrait = false } = {}) {
  const body = sheetInfo(hero ? 'abyssBase' : 'unitBase', id);
  if (!body || !dropUrl(look.weapon.key)) return spriteIcon(hero ? 'abyssClass' : 'unit', id, `doll ${cls}`); // 그림을 못 읽었으면 예전 초상화
  const key = JSON.stringify([hero, id, look, moving, portrait]);
  specs.set(key, { hero, id, look, moving, portrait });
  const attr = key.replace(/"/g, '&quot;');
  if (portrait) return `<tiny-doll class="doll portrait ${cls}" data-doll="${attr}" aria-hidden="true"><canvas></canvas>${elementIcon(look.weapon.element)}</tiny-doll>`;
  const V = DOLL_VIEW;
  const box = [V.left + body.frameWidth + V.right, V.top + body.frameHeight + V.bottom];
  const at = (v, of) => `${+((v / of) * 100).toFixed(2)}%`;
  const place = `left:${at(-V.left, body.frameWidth)};top:${at(-V.top, body.frameHeight)};width:${at(box[0], body.frameWidth)};height:${at(box[1], body.frameHeight)}`;
  const armor = look.armor ? `<i class="doll-ring lv-${look.armor.glow}" style="--armor:${cssColor(look.armor.color)}"></i>` : '';
  return `<tiny-doll class="doll ${cls}" style="--foot:${at(body.anchor[1], 1)}" data-doll="${attr}" data-weapon="${look.weapon.key}" aria-hidden="true">${armor}<canvas width="${box[0] * V.zoom}" height="${box[1] * V.zoom}" style="${place}"></canvas></tiny-doll>`;
}
