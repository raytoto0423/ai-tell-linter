import { readFileSync } from 'node:fs';
import { analyze, RULES } from '../rules.mjs';
const sites = JSON.parse(readFileSync(new URL('./sites.json', import.meta.url), 'utf8'));
const DS = new Set(['tailwindcss', 'shadcn', 'vercel']); // 기본 디자인시스템을 브랜드로 쓰는 사이트
const rows = sites.map((s) => { const t = readFileSync(new URL(`./corpus/${s.id}.txt`, import.meta.url), 'utf8'); const a = analyze(t); return { id: s.id, grp: s.kind === 'ai-tool-site' ? 'AI도구' : DS.has(s.id) ? '기본DS' : '사람', score: a.score, feats: a.results.length }; });
console.table(rows);
for (const g of ['사람', '기본DS', 'AI도구']) { const r = rows.filter((x) => x.grp === g); console.log(g, 'n=' + r.length, '점수', r.map((x) => x.score).sort((a, b) => a - b).join(','), '| 특징수', r.map((x) => x.feats).sort((a, b) => a - b).join(',')); }
// 임계값 후보 평가: 사람 사이트 중 경고(≥N 특징)에 걸리는 비율 vs 샘플
const human = rows.filter((x) => x.grp === '사람');
for (const n of [2, 3, 4, 5]) console.log(`특징≥${n}: 사람 오탐 ${human.filter((x) => x.feats >= n).length}/${human.length}, 기본DS+AI도구 탐지 ${rows.filter((x) => x.grp !== '사람' && x.feats >= n).length}/${rows.length - human.length}`);
for (const n of [20, 30, 45]) console.log(`점수>${n}: 사람 오탐 ${human.filter((x) => x.score > n).length}/${human.length}, 기본DS+AI도구 탐지 ${rows.filter((x) => x.grp !== '사람' && x.score > n).length}/${rows.length - human.length}`);
