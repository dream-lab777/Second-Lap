import regularUrl from 'galmuri/dist/Galmuri11.woff2?url';
import boldUrl from 'galmuri/dist/Galmuri11-Bold.woff2?url';
import { PIXEL } from './theme.js';

/**
 * 도트 한글 글꼴 갈무리11 (SIL OFL 1.1, node_modules/galmuri)을 등록한다 (MVP 4.5B).
 * Phaser 글자는 그릴 때의 글꼴로 굳으므로, 게임을 켜기 전에 읽어 둔다. 늦으면 기다리지 않고 기본 글꼴로 시작한다
 */
export function loadPixelFont() {
  if (typeof FontFace === 'undefined') return Promise.resolve(false);
  const faces = [[regularUrl, '400'], [boldUrl, '700']].map(([url, weight]) => {
    const face = new FontFace('Galmuri11', `url(${url}) format('woff2')`, { weight, display: 'swap' });
    document.fonts.add(face);
    return face.load();
  });
  const timeout = new Promise((resolve) => { setTimeout(() => resolve(false), PIXEL.fontWaitMs); });
  return Promise.race([Promise.all(faces).then(() => true), timeout]).catch(() => false);
}
