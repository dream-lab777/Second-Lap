import { SPRITE_VIEW } from './theme.js';

/**
 * 정식 그림 로더 (MVP 6C, 6D 몬스터·오브젝트·아이콘·지형 타일). public/assets/manifest.json에 적힌 것만 읽는다.
 * - 목록에 없거나 못 읽은 그림은 null이 되고, 부르는 쪽이 코드 도트(textures.js)·그라데이션으로 대신한다
 * - manifest는 scripts/build-assets.mjs가 만든다
 */
const GROUPS = ['ui', 'icons', 'sprites', 'tiles', 'drops', 'weapons', 'armors', 'village', 'runes', 'trinkets', 'variants'];
const blank = () => Object.fromEntries(GROUPS.map((g) => [g, {}]));
const EMPTY = Object.freeze(blank());
const ROLES = ['unit', 'abyssClass', 'boss', 'abyssBoss', 'abyssMonster', 'abyssObject', 'mob', 'expObject', 'unitBase', 'abyssBase'];
let assets = EMPTY;

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
// 우리 폴더 안의 상대 경로만 받는다 (바깥 주소·상위 폴더 금지)
const safeUrl = (url) => typeof url === 'string' && /^[\w-]+(\/[\w.-]+)+(\?v=\w+)?$/.test(url) && !url.includes('..');
const isPair = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => n >= 0 && n <= 1);
const positive = (n) => Number.isFinite(n) && n > 0;

/** manifest JSON을 검사해 쓸 수 있는 항목만 남긴다. 모양이 이상한 항목은 하나씩 버린다 (순수 함수) */
export function parseManifest(json) {
  if (!isRecord(json) || json.version !== 1) return blank();
  const images = (group) => Object.fromEntries(Object.entries(isRecord(group) ? group : {})
    .filter(([, u]) => isRecord(u) && safeUrl(u.url)).map(([key, u]) => [key, { url: u.url, width: u.width, height: u.height, ...(isPair(u.grip) ? { grip: u.grip } : {}) }]));
  const sprites = {};
  for (const [name, s] of Object.entries(isRecord(json.sprites) ? json.sprites : {})) {
    if (!isRecord(s) || !safeUrl(s.url) || !ROLES.includes(s.role) || typeof s.id !== 'string') continue;
    if (![s.frameWidth, s.frameHeight, s.bodyHeight].every(positive) || s.frames !== 2) continue;
    const anchor = isPair(s.anchor) ? s.anchor : [0.5, 1];
    sprites[name] = { name, key: `sheet-${name}`, url: s.url, role: s.role, id: s.id, frameWidth: s.frameWidth, frameHeight: s.frameHeight, bodyHeight: s.bodyHeight, anchor };
  }
  return { ...Object.fromEntries(GROUPS.map((g) => [g, g === 'sprites' ? sprites : images(json[g])])) };
}

/** 역할과 게임 id로 시트 찾기. 없으면 null (코드 도트를 쓴다) */
export const findSprite = (list, role, id) => Object.values(list.sprites).find((s) => s.role === role && s.id === id) ?? null;

/** 게임을 켤 때 한 번. 실패하면 빈 목록으로 시작한다 */
export async function loadAssets() {
  try {
    const res = await fetch(assetUrl('manifest.json'), { cache: 'no-cache' });
    assets = res.ok ? parseManifest(await res.json()) : EMPTY;
  } catch {
    assets = EMPTY;
  }
  return assets;
}

const assetUrl = (rel) => new URL(`${import.meta.env.BASE_URL}assets/${rel}`, document.baseURI).href;

export const uiUrl = (key) => (assets.ui[key] ? assetUrl(assets.ui[key].url) : null);

/** 배경 그림 CSS 값. 없으면 none이라 아래 깔린 그라데이션이 보인다 */
export const uiCss = (key) => (uiUrl(key) ? `url('${uiUrl(key)}')` : 'none');

/** 48×48 도트 아이콘 (6D). 그림이 없으면 fallback 글자를 그대로 쓴다 */
export function iconHtml(name, fallback = '', cls = '') {
  const icon = assets.icons[name];
  return icon ? `<i class="px-icon ${cls}" style="background-image:url('${assetUrl(icon.url)}')" aria-hidden="true"></i>` : fallback;
}

// 바닥에 떨어지거나 칸에 그리는 물건 그림: 드롭 아이템(6K), 손 무기·방어구(6L), 숨겨진 마을(6M), 룬·젬과 부적·인챈트(6N), 원정 무기 64종(6R, 전투에서는 낀 것만 읽는다)
const itemArt = (name) => assets.drops[name] ?? assets.armors[name] ?? assets.weapons[name] ?? assets.runes[name] ?? assets.trinkets[name] ?? assets.village[name] ?? assets.variants[name] ?? null;
const allItemArt = () => ({ ...assets.drops, ...assets.weapons, ...assets.armors, ...assets.runes, ...assets.trinkets });

/** 드롭 아이템·손 무기·방어구 그림 주소. 없으면 null */
export const dropUrl = (name) => (itemArt(name) ? assetUrl(itemArt(name).url) : null);

/** 6N 손 무기 그림에서 손이 쥐는 자리 [x, y] (비율). 빌드할 때 그림에서 찾은 값이고, 없으면 null */
export const weaponGrip = (name) => (assets.weapons[name] ?? assets.variants[name])?.grip ?? null;

/** 지형 타일 그림 주소 (HTML 대화창 배경). 없으면 null */
export const tileUrl = (name) => (assets.tiles[name] ? assetUrl(assets.tiles[name].url) : null);

/** 드롭 그림이면 드롭에서, 아니면 아이콘에서 찾는다 (유물·특성 카드가 둘을 섞어 쓴다) */
export function pictureHtml(name, fallback = '', cls = '') {
  const url = dropUrl(name) ?? iconUrl(name);
  return url ? `<i class="px-icon ${cls}" style="background-image:url('${url}')" aria-hidden="true"></i>` : fallback;
}

/** 아이콘 주소. 없으면 null */
export const iconUrl = (name) => (assets.icons[name] ? assetUrl(assets.icons[name].url) : null);

const ICON_FILL = 0.8; // 초상화에서 몸이 칸 높이를 채우는 정도

/** 등록된 시트 정보 { url, name, anchor, … } (로비 페이퍼돌이 손 자리를 맞출 때). 없으면 null */
export function sheetInfo(role, id) {
  const s = findSprite(assets, role, id);
  return s ? { ...s, url: assetUrl(s.url) } : null;
}

/** HTML에 넣는 대기 프레임 초상화. 칸보다 작게 그려진 몬스터는 몸이 칸을 채우게 키운다. 그림이 없으면 빈 문자열 */
export function spriteIcon(role, id, cls = '') {
  // 6L: 병종·심연 직업의 초상화는 전투·페이퍼돌과 같은 빈손 몸통 그림을 쓴다
  const s = findSprite(assets, { unit: 'unitBase', abyssClass: 'abyssBase' }[role] ?? role, id) ?? findSprite(assets, role, id);
  if (!s) return '';
  const z = Math.max(1, Math.min(2, (s.frameHeight * ICON_FILL) / s.bodyHeight));
  const crop = z > 1 ? `;background-size:${200 * z}% ${100 * z}%;background-position:${((z * s.anchor[0] - 0.5) / (2 * z - 1)) * 100}% 100%` : '';
  return `<i class="sprite-icon ${cls}" style="background-image:url('${assetUrl(s.url)}')${crop}" aria-hidden="true"></i>`;
}

/** 장면 preload(): 등록된 시트만, 아직 안 읽은 것만 읽는다. 필터는 pixelArt 설정(가장 가까운 점)을 그대로 써 도트가 번지지 않는다 */
export function preloadSheets(scene, roles) {
  const list = Object.values(assets.sprites).filter((s) => roles.includes(s.role) && !scene.textures.exists(s.key));
  for (const s of list) scene.load.spritesheet(s.key, assetUrl(s.url), { frameWidth: s.frameWidth, frameHeight: s.frameHeight });
}

/** 장면 preload(): 이름이 prefix로 시작하는 지형 타일만 읽는다 */
export function preloadTiles(scene, prefix) {
  for (const [name, t] of Object.entries(assets.tiles)) {
    if (name.startsWith(prefix) && !scene.textures.exists(name)) scene.load.image(name, assetUrl(t.url));
  }
}

/** 장면 preload(): 드롭 아이템 16종 (6K), 손 무기 20종·방어구 8종 (6L), 룬·젬 40종과 부적·인챈트 16종 (6N) */
export function preloadDrops(scene) {
  for (const [name, d] of Object.entries(allItemArt())) if (!scene.textures.exists(name)) scene.load.image(name, assetUrl(d.url));
}

/** 장면 preload(): 이번 판에 낀 원정 무기의 그림만 (64종을 다 읽지 않는다) */
export function preloadWeapons(scene, names) {
  for (const name of names) if (assets.variants[name] && !scene.textures.exists(name)) scene.load.image(name, assetUrl(assets.variants[name].url));
}

/** 장면 preload(): 숨겨진 마을 그림 8종 (6M, 심연에서만) */
export function preloadVillage(scene) {
  for (const [name, d] of Object.entries(assets.village)) if (!scene.textures.exists(name)) scene.load.image(name, assetUrl(d.url));
}

/** 읽어 둔 드롭 그림도 작게 보일 때 자글거리지 않게 (장면 create에서) */
export function smoothDrops(scene) {
  for (const name of Object.keys({ ...allItemArt(), ...assets.village, ...assets.variants })) {
    if (scene.textures.exists(name)) smoothShrink(scene.renderer.gl, scene.textures.get(name).source[0].glTexture);
  }
}

/** 이 장면에서 쓸 수 있는 타일 텍스처 이름. 못 읽었으면 null (부르는 쪽이 코드 도트를 쓴다) */
export const tileKey = (scene, name) => (scene.textures.exists(name) ? name : null);

const isPowerOfTwo = (n) => n > 0 && (n & (n - 1)) === 0;
/** 이 크기의 그림에 밉맵을 쓸 수 있는지 */
export const canMipmap = (width, height) => isPowerOfTwo(width) && isPowerOfTwo(height);

/**
 * 타일은 화면에서 원본(64px)보다 작게 보일 때가 많다. 그대로 두면 도트가 듬성듬성 빠져 자글거리므로
 * 줄일 때만 밉맵으로 고르게 줄이고, 키울 때는 도트를 또렷하게 둔다. Canvas 렌더러면 아무 일도 하지 않는다
 * WebGL1은 한 변이 2의 거듭제곱인 그림만 밉맵을 만든다. 48×48 아이템 그림에 걸면 검은 네모가 되므로 보간만 켠다
 */
export function smoothShrink(gl, texture) {
  if (!gl || !texture?.update) return;
  const filter = canMipmap(texture.width, texture.height) ? gl.LINEAR_MIPMAP_NEAREST : gl.LINEAR;
  if (texture.minFilter === filter) return;
  texture.update(texture.pixels, texture.width, texture.height, texture.flipY, texture.wrapS, texture.wrapT, filter, texture.magFilter, texture.format);
}

/** 읽어 둔 타일 전부에 smoothShrink (장면 create에서) */
export function smoothTiles(scene, prefix) {
  for (const name of Object.keys(assets.tiles)) {
    if (name.startsWith(prefix) && scene.textures.exists(name)) smoothShrink(scene.renderer.gl, scene.textures.get(name).source[0].glTexture);
  }
}

/**
 * 2프레임 그림 하나의 자세 (0 대기·이동, 1 공격·채굴·스킬). 발 기준점을 칸 좌표 아래쪽에 맞춘다
 */
export class SheetPose {
  constructor(sheet, heightPx) {
    this.sheet = sheet;
    this.height = heightPx;
    this.scale = heightPx / sheet.bodyHeight;
    this.foot = heightPx * SPRITE_VIEW.footRatio; // 칸 중심에서 발까지
  }

  /** 칸 중심에서 머리 꼭대기까지 (배지·체력 막대 위치) */
  get head() {
    return this.height - this.foot;
  }

  /** (x, y)는 몸 중심. dir 1 오른쪽, -1 왼쪽. 배율이 바뀌어도 발은 제자리 */
  apply(image, x, y, dir, acting, sx = 1, sy = 1) {
    const [ax, ay] = this.sheet.anchor;
    return image.setFrame(acting ? 1 : 0).setFlipX(dir < 0).setOrigin(dir < 0 ? 1 - ax : ax, ay)
      .setPosition(x, y + this.foot).setScale(this.scale * sx, this.scale * sy);
  }
}

/** 이 장면에서 쓸 수 있는 시트 자세. 못 읽었으면 null */
export function sheetPose(scene, role, id, heightPx) {
  const s = findSprite(assets, role, id);
  return s && heightPx && scene.textures.exists(s.key) ? new SheetPose(s, heightPx) : null;
}
