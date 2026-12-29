import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { wilson, spearman, evaluate, loadRows } from '../benchmark/score.mjs';

test('wilson 구간: 0/13이어도 상한이 0보다 크다', () => {
  const [lo, hi] = wilson(0, 13);
  assert.equal(lo, 0); assert.ok(hi > 0.2 && hi < 0.27);
});
test('spearman: 단조 증가는 1, 반대는 -1', () => {
  assert.equal(spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1);
  assert.equal(spearman([1, 2, 3, 4], [4, 3, 2, 1]), -1);
});
test('evaluate: 혼동행렬과 F1', () => {
  const rows = [{ label: 'ai', score: 60 }, { label: 'ai', score: 10 }, { label: 'human', score: 5 }, { label: 'human', score: 50 }];
  const e = evaluate(rows, 30);
  assert.deepEqual([e.tp, e.fn, e.fp, e.tn], [1, 1, 1, 1]);
  assert.equal(e.f1, 0.5);
});
test('시드 매니페스트가 로드되고 채점된다', () => {
  const rows = loadRows(fileURLToPath(new URL('../benchmark/manifest.json', import.meta.url)));
  assert.ok(rows.length >= 2 && rows.every((r) => typeof r.score === 'number'));
});
