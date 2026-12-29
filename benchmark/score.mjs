// 독립 벤치마크 채점기: node benchmark/score.mjs [manifest.json] [--threshold N] [--json]
// 라벨은 "ai"(AI 생성) / "human"(사람 제작). 선택 필드 humanRating(1~5, 높을수록 획일적)이 있으면 순위상관도 계산.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from '../guard/rules.mjs';

export function wilson(k, n, z = 1.96) {
  if (!n) return [0, 1];
  const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
}
function ranks(a) {
  const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]); const r = Array(a.length);
  for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2 + 1; i = j + 1; }
  return r;
}
export function spearman(x, y) {
  if (x.length < 3) return null;
  const a = ranks(x), b = ranks(y), n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  let sab = 0, sa = 0, sb = 0; for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; }
  return sa && sb ? sab / Math.sqrt(sa * sb) : null;
}
export function evaluate(rows, threshold) {
  const pos = (r) => r.score > threshold;
  const tp = rows.filter((r) => r.label === 'ai' && pos(r)).length, fn = rows.filter((r) => r.label === 'ai' && !pos(r)).length;
  const fp = rows.filter((r) => r.label === 'human' && pos(r)).length, tn = rows.filter((r) => r.label === 'human' && !pos(r)).length;
  const precision = tp + fp ? tp / (tp + fp) : 0, recall = tp + fn ? tp / (tp + fn) : 0;
  const f1 = precision + recall ? 2 * precision * recall / (precision + recall) : 0;
  const rated = rows.filter((r) => typeof r.humanRating === 'number');
  return { threshold, n: rows.length, tp, fp, tn, fn, precision, recall, f1,
    recallCI: wilson(tp, tp + fn), falsePositiveRate: fp + tn ? fp / (fp + tn) : 0, falsePositiveCI: wilson(fp, fp + tn),
    spearman: spearman(rated.map((r) => r.score), rated.map((r) => r.humanRating)), ratedN: rated.length };
}
export function loadRows(manifestPath) {
  const base = dirname(resolve(manifestPath));
  const m = JSON.parse(readFileSync(manifestPath, 'utf8'));
  return m.samples.filter((s) => existsSync(resolve(base, s.file))).map((s) => ({ ...s, score: analyze(readFileSync(resolve(base, s.file), 'utf8')).score }));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2); const mf = args.find((a) => a.endsWith('.json')) ?? fileURLToPath(new URL('./manifest.json', import.meta.url));
  const ti = args.indexOf('--threshold'); const rows = loadRows(mf);
  const ths = ti >= 0 ? [Number(args[ti + 1])] : [20, 30, 40, 50];
  const out = ths.map((t) => evaluate(rows, t));
  if (args.includes('--json')) console.log(JSON.stringify(out, null, 2));
  else for (const e of out) console.log(`점수>${e.threshold} n=${e.n} P=${e.precision.toFixed(2)} R=${e.recall.toFixed(2)} F1=${e.f1.toFixed(2)} 오탐률=${e.falsePositiveRate.toFixed(2)} [${e.falsePositiveCI.map((v) => v.toFixed(2))}] 순위상관=${e.spearman?.toFixed(2) ?? '-'}(n=${e.ratedN})`);
}
