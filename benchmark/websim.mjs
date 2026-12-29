import { createReadStream, readFileSync, writeFileSync, openSync, closeSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createZstdDecompress } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { analyze } from '../guard/rules.mjs';
import { evaluate } from './score.mjs';

const seed = 'websim-v1', count = 400, threshold = 30;
const hash = text => createHash('sha256').update(text).digest('hex');
const digest = html => hash(html.trim().replaceAll('\r\n', '\n'));
const manifest = new URL('./manifest.json', import.meta.url);
const seen = new Set(JSON.parse(readFileSync(manifest, 'utf8')).samples.map(
  s => digest(readFileSync(new URL(s.file, manifest), 'utf8'))));
// readline은 U+2028/2029에서도 줄을 끊어 JSON이 잘리므로 \n에서만 나눈다.
async function* lines(stream) {
  stream.setEncoding('utf8');
  let rest = '';
  for await (const chunk of stream) {
    rest += chunk;
    let i;
    while ((i = rest.indexOf('\n')) >= 0) { yield rest.slice(0, i); rest = rest.slice(i + 1); }
  }
  if (rest) yield rest;
}
const selected = [];
let total = 0, eligible = 0;
const source = process.argv[2];
if (!source) throw Error('Provide websim.jsonl.zst or - for compressed stdin');
const input = source === '-' ? process.stdin : createReadStream(source);
await pipeline(input, createZstdDecompress(), async stream => {
  for await (const line of lines(stream)) {
    if (!line.trim()) continue;
    total++;
    const site = JSON.parse(line).site;
    const html = site?.html;
    if (typeof html !== 'string' || !html.trim()) continue;
    const id = digest(html);
    if (seen.has(id)) continue;
    seen.add(id);
    eligible++;
    const key = hash(seed + id);
    if (selected.length === count && key >= selected.at(-1).key) continue;
    selected.push({key, id, html, model: site.model ?? null});
    selected.sort((a,b) => a.key < b.key ? -1 : 1);
    if (selected.length > count) selected.pop();
  }
});
if (selected.length < count) throw Error('Insufficient unique HTML: ' + eligible);
if (source !== '-' && total !== 137452) throw Error('Unexpected dataset size: ' + total);
const fd = source === '-' ? null : openSync(new URL('./websim-result.json', manifest), 'wx');
try {
  const rows = selected.map(({id, html, model}) => ({id, model, label:'ai', score:analyze(html).score}));
  const {tp, fn, recall, recallCI} = evaluate(rows, threshold);
  const summary = {seed, total, eligible, count, threshold, tp, fn, recall, recallCI};
  if (fd !== null) writeFileSync(fd, JSON.stringify({...summary, rows}, null, 2));
  console.log(JSON.stringify(summary));
} finally {
  if (fd !== null) closeSync(fd);
}
