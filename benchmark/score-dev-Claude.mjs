import { readdirSync, readFileSync } from 'node:fs'; import { join } from 'node:path';
import { analyze } from '../guard/rules.mjs'; import { evaluate } from './score.mjs';
const load = (d, label) => readdirSync(d).filter((f) => f.endsWith('.html')).map((f) => ({ label, score: analyze(readFileSync(join(d, f), 'utf8')).score }));
const rows = [...load(process.argv[2], 'ai'), ...load(process.argv[3], 'human')];
for (const t of [20, 30]) { const e = evaluate(rows, t); console.log(`점수>${t} P=${e.precision.toFixed(3)} R=${e.recall.toFixed(3)} F1=${e.f1.toFixed(3)} 오탐 ${e.fp}/${e.fp + e.tn} CI[${e.falsePositiveCI.map((v) => v.toFixed(3))}] recallCI[${e.recallCI.map((v) => v.toFixed(3))}]`); }
