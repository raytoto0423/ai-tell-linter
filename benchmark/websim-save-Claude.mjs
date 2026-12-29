// websim 400개(시드 websim-v1, websim.mjs와 동일한 선택 규칙)를 로컬 폴더에 저장하고 원인 진단용 통계를 낸다.
// 사용: node benchmark/websim-save-Claude.mjs <websim.jsonl.zst|-> [--out DIR] [--no-size-check]
// 저장 폴더(기본 benchmark/samples-websim)는 .gitignore 대상이다. CC0 데이터지만 저장소엔 넣지 않는다.
import { createReadStream, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createZstdDecompress } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { analyze } from '../guard/rules.mjs';

const args = process.argv.slice(2);
const opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const source = args.find((a, i) => !a.startsWith('--') && !['--out', '--seed', '--exclude'].includes(args[i - 1]));
// 기본: dev 400개(시드 websim-v1). 새 test: --seed websim-v2-test --exclude <dev 폴더> --out benchmark/samples-websim-test
const outDir = opt('--out') ?? fileURLToPath(new URL('./samples-websim/', import.meta.url));
const seed = opt('--seed') ?? 'websim-v1', count = 400;
const hash = t => createHash('sha256').update(t).digest('hex');
const digest = h => hash(h.trim().replaceAll('\r\n', '\n'));
const manifest = new URL('./manifest.json', import.meta.url);
const seen = new Set(JSON.parse(readFileSync(manifest, 'utf8')).samples.map(s => digest(readFileSync(new URL(s.file, manifest), 'utf8'))));
async function* lines(stream) {
  stream.setEncoding('utf8'); let rest = '';
  for await (const c of stream) { rest += c; let i; while ((i = rest.indexOf('\n')) >= 0) { yield rest.slice(0, i); rest = rest.slice(i + 1); } }
  if (rest) yield rest;
}
// --exclude: 이미 열람한 폴더(index.json)의 표본을 새 추출에서 제외한다.
// 여러 폴더는 쉼표로 구분한다(예: dev,이전 test).
for (const d of (opt('--exclude') ?? '').split(',').filter(Boolean)) for (const r of JSON.parse(readFileSync(d + '/index.json', 'utf8')).rows) seen.add(r.id);
if (!source) throw Error('websim.jsonl.zst 경로 또는 - (stdin)');
const selected = []; let total = 0, eligible = 0;
await pipeline(source === '-' ? process.stdin : createReadStream(source), createZstdDecompress(), async stream => {
  for await (const line of lines(stream)) {
    if (!line.trim()) continue; total++;
    const site = JSON.parse(line).site, html = site?.html;
    if (typeof html !== 'string' || !html.trim()) continue;
    const id = digest(html); if (seen.has(id)) continue; seen.add(id); eligible++;
    const key = hash(seed + id);
    if (selected.length === count && key >= selected.at(-1).key) continue;
    selected.push({ key, id, html, model: site.model ?? null });
    selected.sort((a, b) => a.key < b.key ? -1 : 1);
    if (selected.length > count) selected.pop();
  }
});
if (!args.includes('--no-size-check') && total !== 137452) throw Error('Unexpected dataset size: ' + total);
if (selected.length !== count) throw Error(`표본 ${count}개 필요, ${selected.length}개 선택됨`);
const isTest = seed.includes('test'); // test는 규칙 확정 전 채점·통계를 노출하지 않는다
mkdirSync(outDir, { recursive: true });
const index = selected.map(({ id, html, model }, i) => {
  const file = `ws-${String(i).padStart(3, '0')}-${id.slice(0, 8)}.html`;
  writeFileSync(`${outDir}/${file}`, html);
  const meta = { file, id, model, bytes: Buffer.byteLength(html, 'utf8') };
  if (isTest) return meta;
  const a = analyze(html);
  return { ...meta, score: a.score, rules: a.results.map(r => r.rule.id) };
});
writeFileSync(`${outDir}/index.json`, JSON.stringify({ seed, total, eligible, rows: index }, null, 1));
const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
const ruleCount = {};
for (const r of index) for (const id of r.rules ?? []) ruleCount[id] = (ruleCount[id] ?? 0) + 1;
console.log(JSON.stringify({ saved: index.length, outDir, medianBytes: med(index.map(r => r.bytes)), ...(isTest ? {} : { scoreGt30: index.filter(r => r.score > 30).length,
  scoreGt0: index.filter(r => r.score > 0).length, ruleCount }) }));
