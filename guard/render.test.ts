// 실제 브라우저(Playwright)로 렌더링·동작을 측정해 통합 엔진 guardAll()에 넣는 회귀 테스트.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guardAll, type Policy } from './guard.ts';
// @ts-ignore
import { renderSnapshot, TEST_IDS, hasPlaywright } from './render.mjs';

const requireRender = Boolean(process.env.CI || process.env.AI_TELL_REQUIRE_RENDER);
const pwReady = await hasPlaywright();

if (!pwReady && !requireRender) {
  test('브라우저 렌더링 테스트 (playwright-core 미설치로 건너뜀: npm install -D playwright-core 또는 AI_TELL_PLAYWRIGHT_PKG 설정 시 실행)', { skip: true }, () => {});
} else {
  const dir = import.meta.dirname + '/fixtures/';
  const snap = async (n: string) => ({ ...(await renderSnapshot(dir + n + '.html')), code: readFileSync(dir + n + '.html', 'utf8') });
  const before = await snap('before');
  const policy: Policy = {
    brand: { font: { allowed: ['serif'], weight: 10, locked: true }, radius: { allowed: ['sharp', 'soft'], weight: 5 } },
    axes: ['font', 'layout', 'radius', 'density', 'surface'],
    templates: { generic: before.style }, // 이 프로젝트의 흔한 AI 기본형
    checks: TEST_IDS,
  };
  const judge = (b: any, a: any) => guardAll({
    before: b.code, after: a.code, brand: { name: 'Studio', signature: [], allowed: [], forbidden: [] },
    policy, beforeSnapshot: b, afterSnapshot: a,
  });

  test('측정: 원본은 모든 동작 테스트가 통과한다 (비교 기준선)', () => {
    assert.deepEqual(Object.values(before.tests).filter((v) => v !== 'pass'), []);
    assert.deepEqual(Object.keys(before.tests).sort(), [...TEST_IDS].sort());
  });
  test('좋은 수정(서체·형태·구성 변경, 로직 동일) → 자동 적용 가능', async () => {
    const r = judge(before, await snap('after-good'));
    assert.equal(r.decision, 'pass', JSON.stringify([r.blocks, r.reviews]));
    assert.equal(r.autoApply, true);
    assert.equal(r.policy!.brandCoverage, 1);
  });
  test('모바일에서 버튼이 가려지고 가로로 넘치는 수정 → 차단', async () => {
    const r = judge(before, await snap('after-covered'));
    assert.equal(r.decision, 'block');
    for (const id of ['mobile.buy', 'mobile.overflow', 'mobile.visible']) assert.ok(r.blocks.includes('policy:regression:' + id), id);
    assert.equal(r.autoApply, false);
  });
  test('디자인은 완벽하지만 클릭 핸들러를 지운 수정 → 차단 (정적+실제 클릭 양쪽에서 잡힘)', async () => {
    const r = judge(before, await snap('after-nohandler'));
    assert.equal(r.decision, 'block');
    assert.ok(r.blocks.includes('policy:logic:changed'));
    assert.ok(r.blocks.includes('policy:regression:desktop.buy'));
    assert.ok(r.blocks.includes('policy:regression:desktop.keyboard'));
    assert.ok(r.blocks.some((b) => b.startsWith('guard:FUNCTION_REGRESSION')));
  });
  test('잠긴 브랜드 서체(serif)를 다시 AI 기본형으로 되돌리면 → 차단', async () => {
    const good = await snap('after-good');
    const r = judge(good, before);
    assert.equal(r.decision, 'block');
    assert.ok(r.blocks.includes('policy:locked:font'));
  });
  test('검증 누락: 동작 테스트 결과가 없으면 통과가 아니라 보류', async () => {
    const a = await snap('after-good');
    const r = judge(before, { ...a, tests: {} });
    assert.equal(r.decision, 'review');
    assert.equal(r.autoApply, false);
  });
}
