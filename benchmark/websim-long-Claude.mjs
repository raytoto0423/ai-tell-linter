// 긴 AI 페이지(>30000 바이트) 별도 세트. 시드 websim-v7-long, 모델 무관, 최대 400. 규칙 수정 없음.
// 사용: node benchmark/websim-long-Claude.mjs <websim.jsonl.zst> <outDir>
import { createReadStream, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createZstdDecompress } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { analyze } from '../guard/rules.mjs';
import { wilson } from './score.mjs';
const [source, outDir] = process.argv.slice(2);
const seed = 'websim-v7-long', count = 400;
const hash = t => createHash('sha256').update(t).digest('hex');
const digest = h => hash(h.trim().replaceAll('\r\n', '\n'));
const manifest = new URL('./manifest.json', import.meta.url);
const seen = new Set(JSON.parse(readFileSync(manifest, 'utf8')).samples.map(s => digest(readFileSync(new URL(s.file, manifest), 'utf8'))));
for (const d of ['samples-websim-test', 'samples-websim-test3', 'samples-websim-test4', 'samples-websim-test5']) for (const r of JSON.parse(readFileSync(new URL(d + '/index.json', import.meta.url), 'utf8')).rows) seen.add(r.id);
async function* lines(s) { s.setEncoding('utf8'); let rest = ''; for await (const c of s) { rest += c; let i; while ((i = rest.indexOf('\n')) >= 0) { yield rest.slice(0, i); rest = rest.slice(i + 1); } } if (rest) yield rest; }
const sel = []; let total = 0, eligible = 0;
await pipeline(createReadStream(source), createZstdDecompress(), async stream => {
  for await (const line of lines(stream)) {
    if (!line.trim()) continue; total++;
    const site = JSON.parse(line).site, html = site?.html;
    if (typeof html !== 'string' || !html.trim() || Buffer.byteLength(html) <= 30000) continue;
    const id = digest(html); if (seen.has(id)) continue; seen.add(id); eligible++;
    const key = hash(seed + id);
    if (sel.length === count && key >= sel.at(-1).key) continue;
    sel.push({ key, id, html, model: site.model ?? null }); sel.sort((a, b) => a.key < b.key ? -1 : 1); if (sel.length > count) sel.pop();
  }
});
mkdirSync(outDir, { recursive: true });
const rows = sel.map(({ id, html, model }, i) => { const file = `wl-${String(i).padStart(3, '0')}-${id.slice(0, 8)}.html`; writeFileSync(`${outDir}/${file}`, html); const a = analyze(html); return { file, id, model, bytes: Buffer.byteLength(html), score: a.score, rules: a.results.map(x => x.rule.id) }; });
writeFileSync(`${outDir}/index.json`, JSON.stringify({ seed, total, eligible, rows }, null, 1));
const by = {}; for (const r of rows) { const m = r.model || '(빈)'; (by[m] ??= { n: 0, hit: 0 }).n++; if (r.score > 30) by[m].hit++; }
const cnt = {}; for (const r of rows) for (const x of r.rules) cnt[x] = (cnt[x] || 0) + 1;
const hit = rows.filter(r => r.score > 30).length;
const s = rows.map(r => r.score).sort((a, b) => a - b);
console.log(JSON.stringify({ total, eligible, n: rows.length, hit, recall: +(hit / rows.length).toFixed(3), ci: wilson(hit, rows.length).map(v => +v.toFixed(3)), t20: rows.filter(r => r.score > 20).length, scoreMedian: s[s.length >> 1], p90: s[Math.floor(s.length * .9)], sizeMedian: rows.map(r => r.bytes).sort((a, b) => a - b)[rows.length >> 1], by, ruleHits: cnt }));
