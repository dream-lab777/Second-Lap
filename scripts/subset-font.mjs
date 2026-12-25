// 갈무리11 글꼴을 게임에 필요한 글자만 남긴 woff2로 만든다 (MVP 6C): npm run fonts:build
// 글자 = KS X 1001 한글 2,350자 + ASCII + src/·index.html에 나오는 모든 글자
// 서브셋 도구가 없거나 실패하면 원본 woff2를 그대로 복사해 게임은 항상 같은 경로에서 글꼴을 읽는다
import { readFile, writeFile, mkdir, readdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FROM = path.join(ROOT, 'node_modules/galmuri/dist');
const OUT = path.join(ROOT, 'public/fonts');
export const FACES = ['Galmuri11', 'Galmuri11-Bold'];

/** KS X 1001 완성형 한글 2,350자 (EUC-KR 0xB0A1~0xC8FE) */
export function ksx1001Hangul() {
  const bytes = [];
  for (let hi = 0xb0; hi <= 0xc8; hi++) for (let lo = 0xa1; lo <= 0xfe; lo++) bytes.push(hi, lo);
  return new TextDecoder('euc-kr').decode(Uint8Array.from(bytes));
}

/** 프로젝트 소스에 나오는 글자 */
export async function projectChars(root = ROOT) {
  const files = (await readdir(path.join(root, 'src'), { recursive: true })).filter((f) => /\.(js|css|html)$/.test(f)).map((f) => path.join(root, 'src', f));
  const texts = await Promise.all([...files, path.join(root, 'index.html')].map((f) => readFile(f, 'utf8')));
  return [...new Set(texts.join(''))].filter((c) => c > ' ').sort().join('');
}

export async function charset(root = ROOT) {
  const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
  return [...new Set(ascii + ksx1001Hangul() + await projectChars(root))].sort().join('');
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const text = await charset();
  console.log(`글자 ${[...text].length}개`);
  for (const face of FACES) {
    const source = path.join(FROM, `${face}.woff2`);
    const before = (await readFile(source)).length;
    const target = path.join(OUT, `${face}.woff2`);
    try {
      const { default: subsetFont } = await import('subset-font');
      const out = await subsetFont(await readFile(path.join(FROM, `${face}.ttf`)), text, { targetFormat: 'woff2' });
      await writeFile(target, out);
      console.log(`${face}: ${(before / 1024).toFixed(1)} KB → ${(out.length / 1024).toFixed(1)} KB (-${Math.round((1 - out.length / before) * 100)}%)`);
    } catch (error) {
      await copyFile(source, target);
      console.warn(`${face}: 서브셋 실패, 원본을 복사했습니다 (${error.message})`);
    }
  }
  await copyFile(path.join(FROM, 'LICENSE.txt'), path.join(OUT, 'LICENSE.txt'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
