// 반복 진단 오탐 측정: node benchmark/repetition-measure-Claude.mjs <라벨=폴더>... . 규칙 수정 없음.
// 페이지당 "반복 항목 1개 이상" 비율을 count 임계값(3,4,5,8)·종류별로 계산.
import { readFileSync, readdirSync } from 'node:fs';
import { repetition } from '../guard/rules.mjs';
import { wilson } from './score.mjs';
// ?????? ?? ??? ? ??? ????.
const src = repetition.toString();
if (!src.includes('{20,}') || !src.includes('const W = 4,')) throw Error('?? ?? ??');
const variants = Object.entries({class10:[10,4], class40:[40,4], width2:[20,2], width8:[20,8]}).map(([key,[len,w]]) =>
  [key, new Function('return (' + src.replace('{20,}', '{'+len+',}').replace('const W = 4,', 'const W = '+w+',') + ')')()]);
const out = {};
for (const arg of process.argv.slice(2)) {
  const [label, dir] = arg.split('=');
  const files = readdirSync(dir).filter(f => f.endsWith('.html')).sort();
  const rows = files.map(f => { const h = readFileSync(`${dir}/${f}`, 'utf8'); return { size: Buffer.byteLength(h), rep: repetition(h), hits: Object.fromEntries(variants.map(([key,fn]) => [key, fn(h).length > 0])) }; });
  const rate = (rs, pred) => { const k = rs.filter(pred).length; return rs.length ? { n: rs.length, hit: k, rate: +(k / rs.length).toFixed(3), ci: wilson(k, rs.length).map(v => +v.toFixed(3)) } : null; };
  const o = { n: rows.length, sizeMedian: rows.map(r => r.size).sort((a, b) => a - b)[rows.length >> 1] };
  for (const t of [3, 4, 5, 8]) {
    o['count>=' + t] = rate(rows, r => r.rep.some(x => x.count >= t));
    for (const kind of ['class', 'structure', 'phrase']) o[`count>=${t}:${kind}`] = rate(rows, r => r.rep.some(x => x.kind === kind && x.count >= t));
  }
  o.small_le30k = rate(rows.filter(r => r.size <= 30000), r => r.rep.length > 0);
  o.large_gt30k = rate(rows.filter(r => r.size > 30000), r => r.rep.length > 0);
  for (const [key] of variants) o[key] = rate(rows, r => r.hits[key]);
  o.large8 = rate(rows.filter(r => r.size > 30000), r => r.rep.some(x => x.count >= 8));
  out[label] = o;
}
console.log(JSON.stringify(out, null, 1));
