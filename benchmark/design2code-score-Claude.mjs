// node design2code-score-Claude.mjs <htmlDir> : 사람 제작(C4 2019 크롤) 페이지의 오탐률만 측정. 규칙 수정 없음.
import { readFileSync, readdirSync } from 'node:fs';
import { analyze } from '../guard/rules.mjs';
import { wilson } from './score.mjs';
const dir = process.argv[2];
const files = readdirSync(dir).filter(f => f.endsWith('.html')).sort();
const rows = files.map(f => { const h = readFileSync(`${dir}/${f}`, 'utf8'); const a = analyze(h); return { f, size: Buffer.byteLength(h), score: a.score, rules: a.results.map(x => x.rule.id) }; });
const fp = (rs, t) => ({ n: rs.length, fp: rs.filter(r => r.score > t).length, rate: rs.length ? +(rs.filter(r => r.score > t).length / rs.length).toFixed(3) : null, ci: rs.length ? wilson(rs.filter(r => r.score > t).length, rs.length).map(v => +v.toFixed(3)) : null });
const out = { n: rows.length, sizeMedian: rows.map(r => r.size).sort((a, b) => a - b)[rows.length >> 1] };
for (const t of [20, 30, 40]) out['t' + t] = fp(rows, t);
out.small = fp(rows.filter(r => r.size <= 30000), 30);
out.large = fp(rows.filter(r => r.size > 30000), 30);
const cnt = {}; for (const r of rows) for (const x of r.rules) cnt[x] = (cnt[x] || 0) + 1; out.ruleHits = cnt;
out.flagged = rows.filter(r => r.score > 30).map(r => `${r.f}:${r.size}:${r.score}:${r.rules.join('+')}`);
console.log(JSON.stringify(out, null, 1));
