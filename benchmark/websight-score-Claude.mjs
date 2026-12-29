// node websight-score-Claude.mjs <dir>... : 규칙 수정 없이 재현율만 측정 (전부 AI 생성)
import { readFileSync } from 'node:fs';
import { analyze } from '../guard/rules.mjs';
import { evaluate } from './score.mjs';
for (const dir of process.argv.slice(2)) {
  const idx = JSON.parse(readFileSync(`${dir}/index.json`, 'utf8'));
  const rows = idx.files.map(f => { const h = readFileSync(`${dir}/${f}`, 'utf8'); const a = analyze(h); return { f, label: 'ai', score: a.score, size: h.length, rules: a.results.map(x => x.rule.id) }; });
  const out = { dir, n: rows.length };
  for (const t of [20, 30, 40]) { const e = evaluate(rows, t); out['t' + t] = { tp: e.tp, fn: e.fn, recall: +e.recall.toFixed(3), ci: e.recallCI.map(v => +v.toFixed(3)) }; }
  const s = rows.map(r => r.score).sort((a, b) => a - b);
  out.scoreMedian = s[s.length >> 1]; out.scoreP90 = s[Math.floor(s.length * .9)]; out.sizeMedian = rows.map(r => r.size).sort((a, b) => a - b)[rows.length >> 1];
  const sm = rows.filter(r => r.size <= 30000), lg = rows.filter(r => r.size > 30000);
  out.small = { n: sm.length, recall: sm.length ? +(sm.filter(r => r.score > 30).length / sm.length).toFixed(3) : null };
  out.large = { n: lg.length, recall: lg.length ? +(lg.filter(r => r.score > 30).length / lg.length).toFixed(3) : null };
  const cnt = {}; for (const r of rows) for (const x of r.rules ?? []) cnt[x] = (cnt[x] || 0) + 1;
  out.ruleHits = cnt;
  console.log(JSON.stringify(out));
}
