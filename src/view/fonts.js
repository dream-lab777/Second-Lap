import fullRegular from 'galmuri/dist/Galmuri11.woff2?url';
import fullBold from 'galmuri/dist/Galmuri11-Bold.woff2?url';
import { PIXEL } from './theme.js';

/**
 * 도트 한글 글꼴 갈무리11 (SIL OFL 1.1)을 등록한다 (MVP 4.5B).
 * 6C: 필요한 글자만 남긴 public/fonts/를 먼저 읽고 (npm run fonts:build), 실패하면 galmuri 패키지의 전체 글꼴을 읽는다.
 * Phaser 글자는 그릴 때의 글꼴로 굳으므로, 게임을 켜기 전에 읽어 둔다. 늦으면 기다리지 않고 기본 글꼴로 시작한다
 */
export function loadPixelFont() {
  if (typeof FontFace === 'undefined') return Promise.resolve(false);
  const load = async (url, weight) => {
    const face = await new FontFace('Galmuri11', `url(${url}) format('woff2')`, { weight, display: 'swap' }).load();
    document.fonts.add(face);
  };
  const base = new URL(`${import.meta.env.BASE_URL}fonts/`, document.baseURI).href;
  const faces = [['Galmuri11.woff2', fullRegular, '400'], ['Galmuri11-Bold.woff2', fullBold, '700']]
    .map(([file, full, weight]) => load(base + file, weight).catch(() => load(full, weight)));
  const timeout = new Promise((resolve) => { setTimeout(() => resolve(false), PIXEL.fontWaitMs); });
  return Promise.race([Promise.all(faces).then(() => true), timeout]).catch(() => false);
}
