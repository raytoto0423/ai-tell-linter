import test from 'node:test';
import assert from 'node:assert/strict';
import { guardChange, fingerprint, jaccard, extractProtected, canAutoApply, type BrandProfile } from './guard.ts';

const brand: BrandProfile = {
  name: 'Mokdong Bakery',
  signature: ['#1a4d2e', 'Pretendard', '매일 새벽 4시'],
  allowed: [],
  forbidden: ['purple', 'indigo'],
};

const BEFORE = `<form action="/api/order" onSubmit={handleOrder}>
  <input id="phone" name="phone" type="email" />
  <button type="submit" data-testid="order-btn" onClick={handleOrder}>주문</button>
  <a href="/menu">메뉴</a>
</form>`;

const GOOD = `<form action="/api/order" onSubmit={handleOrder} className="border-b border-[#1a4d2e]">
  <input id="phone" name="phone" type="email" style={{fontFamily:'Pretendard'}} />
  <button type="submit" data-testid="order-btn" onClick={handleOrder}>주문</button>
  <a href="/menu">메뉴</a><p>매일 새벽 4시 구움</p>
</form>`;

const AI_SLOP = `<div className="bg-gradient-to-br from-purple-600 to-indigo-600 grid grid-cols-3">
 <h1 className="bg-clip-text">Revolutionize</h1>
 <div className="rounded-2xl shadow-xl backdrop-blur-md"></div><div className="rounded-2xl shadow-xl"></div>
 <div className="rounded-2xl shadow-xl"></div><div className="rounded-2xl"></div> ✨🚀⚡ </div>`;

test('통과: 서명 유지 + 기능 보존 + AI 기본값 없음', () => {
  const r = guardChange({ before: BEFORE, after: GOOD, brand });
  assert.equal(r.verdict, 'pass', JSON.stringify(r.violations));
  assert.equal(r.metrics.signatureCoverage, 1);
  assert.ok(canAutoApply(r));
});

test('차단: 브랜드 서명 소실', () => {
  const r = guardChange({ before: BEFORE, after: GOOD.replace('#1a4d2e', '#222222'), brand });
  assert.equal(r.verdict, 'block');
  assert.ok(r.violations.some((x) => x.code === 'BRAND_SIGNATURE_LOST'));
});

test('차단: 브랜드 금지 색(보라) 사용', () => {
  const r = guardChange({ before: BEFORE, after: GOOD + ' from-purple-500', brand });
  assert.ok(r.violations.some((x) => x.code === 'BRAND_FORBIDDEN'));
  assert.equal(r.verdict, 'block');
});

test('차단: 이벤트 핸들러 / 폼 action 삭제', () => {
  const broken = GOOD.replace('onClick={handleOrder}', '').replace('action="/api/order"', '');
  const r = guardChange({ before: BEFORE, after: broken, brand });
  assert.equal(r.verdict, 'block');
  const f = r.violations.find((x) => x.code === 'FUNCTION_REGRESSION');
  assert.ok(f, 'FUNCTION_REGRESSION 필요');
  assert.ok(f.evidence?.includes('form:/api/order'), f.evidence); // handleOrder는 onSubmit에 남아 있어 action 소실이 핵심
});

test('경고: AI 기본값이 남은 결과(서명·기능은 유지)', () => {
  const r = guardChange({ before: BEFORE, after: GOOD + AI_SLOP.replace(/purple|indigo/g, 'teal'), brand });
  assert.equal(r.verdict, 'warn');
  assert.ok(r.violations.some((x) => x.code === 'AI_DEFAULTS_REMAIN'));
  assert.equal(canAutoApply(r), false);
});

test('허용 토큰: 브랜드가 의도한 rounded-2xl·shadow-xl은 AI 기본값으로 세지 않음', () => {
  const code = AI_SLOP;
  const strict = fingerprint(code);
  const lenient = fingerprint(code, ['rounded-2xl', 'shadow-xl']);
  assert.ok(strict.includes('big-radius') && strict.includes('heavy-shadow'));
  assert.ok(!lenient.includes('big-radius') && !lenient.includes('heavy-shadow'));
});

test('획일화: 개선안 3종이 같은 지문이면 경고, 서로 다르면 통과', () => {
  const same = guardChange({ before: BEFORE, after: GOOD + 'rounded-xl rounded-xl rounded-xl rounded-xl grid-cols-3 bg-white/10 backdrop-blur-sm', brand,
    siblingVariants: [GOOD + 'rounded-xl rounded-xl rounded-xl rounded-xl grid-cols-3 bg-white/10 backdrop-blur-sm'] });
  assert.ok(same.violations.some((x) => x.code === 'VARIANTS_TOO_SIMILAR'));
  const diff = guardChange({ before: BEFORE, after: GOOD, brand, siblingVariants: [GOOD + 'grid-cols-3 bg-white/10 backdrop-blur-sm blur-3xl'] });
  assert.ok(!diff.violations.some((x) => x.code === 'VARIANTS_TOO_SIMILAR'));
});

test('획일화: 타 프로젝트 지문과 동일하면 경고', () => {
  const after = GOOD + 'grid-cols-3 bg-white/10 backdrop-blur-sm rounded-xl rounded-xl rounded-xl rounded-xl';
  const fp = fingerprint(after);
  const r = guardChange({ before: BEFORE, after, brand, registry: [{ id: 'project-B', fingerprint: fp }] });
  assert.ok(r.violations.some((x) => x.code === 'CROSS_PROJECT_HOMOGENEITY'));
});

test('오탐 방지: 특징이 거의 없는 두 깨끗한 코드는 "비슷함"으로 보지 않음', () => {
  const r = guardChange({ before: BEFORE, after: GOOD, brand, siblingVariants: [GOOD], registry: [{ id: 'x', fingerprint: [] }] });
  assert.equal(r.verdict, 'pass');
  assert.equal(jaccard([], []), 0);
});

test('extractProtected: 핵심 요소 추출', () => {
  const kinds = new Set(extractProtected(BEFORE).map((i) => i.kind));
  for (const k of ['handler', 'id', 'testid', 'href', 'form', 'input-type']) assert.ok(kinds.has(k), k);
});
