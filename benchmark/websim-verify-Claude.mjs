// test/dev 표본 무결성·중복 검증. 사용: node benchmark/websim-verify-Claude.mjs <devDir> <testDir>
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const [dev, test] = process.argv.slice(2);
const load = d => JSON.parse(readFileSync(d + '/index.json', 'utf8'));
const sha = s => createHash('sha256').update(s).digest('hex');
const D = load(dev), T = load(test);
const files = d => readdirSync(d).filter(f => f.endsWith('.html'));
const hashes = d => new Set(files(d).map(f => sha(readFileSync(d + '/' + f))));
const dh = hashes(dev), th = hashes(test);
const out = {
  devSeed: D.seed, testSeed: T.seed, devRows: D.rows.length, testRows: T.rows.length,
  devFiles: files(dev).length, testFiles: files(test).length,
  idOverlap: T.rows.filter(r => new Set(D.rows.map(x => x.id)).has(r.id)).length,
  contentOverlap: [...th].filter(h => dh.has(h)).length,
  testUniqueContent: th.size,
  emptyTest: files(test).filter(f => readFileSync(test + '/' + f, 'utf8').trim().length === 0).length,
  rowFileMismatch: T.rows.filter(r => !files(test).includes(r.file)).length,
};
console.log(JSON.stringify(out));
