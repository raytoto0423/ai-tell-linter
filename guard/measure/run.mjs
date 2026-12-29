import { readFileSync } from 'node:fs';
import { RULES, analyze, runRule } from '../rules.mjs';
const sites = JSON.parse(readFileSync(new URL('./sites.json', import.meta.url), 'utf8'));
const rows = [];
for (const s of sites) {
  let txt; try { txt = readFileSync(new URL(`./corpus/${s.id}.txt`, import.meta.url), 'utf8'); } catch { continue; }
  const htmlOnly = txt.split('\n/* http')[0];
  const full = analyze(txt), h = analyze(htmlOnly);
  rows.push({ id: s.id, kind: s.kind, full: full.score, html: h.score, rules: full.results.map((r) => `${r.rule.id}(${r.hits.length})`).join(' ') });
}
console.table(rows.map(({ id, kind, full, html, rules }) => ({ id, kind, '전체': full, 'HTML만': html, rules })));
