// guard/rules.mjs 를 ../ai-tell-linter.html 의 <rules:begin>~<rules:end> 사이에 복사한다.
// 사용: node sync-html.mjs          (복사)   |   node sync-html.mjs --check   (어긋나 있으면 종료코드 1)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url));
const htmlPath = dir + '../ai-tell-linter.html';
export function embedded() {
  const src = readFileSync(dir + 'rules.mjs', 'utf8').replace(/\r\n/g, '\n').replace(/^export /gm, '').replace(/^\/\/.*\n/gm, '').trim();
  return src;
}
export function sync(check = false) {
  const html = readFileSync(htmlPath, 'utf8').replace(/\r\n/g, '\n');
  const re = /(\/\/ <rules:begin>\n)([\s\S]*?)(\/\/ <rules:end>)/;
  if (!re.test(html)) throw new Error('HTML 에 <rules:begin>/<rules:end> 표시가 없습니다');
  const next = html.replace(re, (_, a, _b, c) => a + embedded() + '\n' + c);
  if (check) return next === html;
  writeFileSync(htmlPath, next);
  return true;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const ok = sync(process.argv.includes('--check'));
  console.log(ok ? 'ok' : 'HTML 이 rules.mjs 와 다릅니다 — node sync-html.mjs 를 실행하세요');
  process.exit(ok ? 0 : 1);
}
