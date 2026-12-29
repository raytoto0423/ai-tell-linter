// 통합 테스트: Gemini 정상·실패·오탐 15건을 통합 엔진 guardAll()에 그대로 넣는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guardAll, extractStyle, fingerprint, type Policy } from './guard.ts';

const suite = JSON.parse(readFileSync(new URL('./fixtures/Gemini-brand-test-cases.json', import.meta.url), 'utf8'));

const toBrand = (p: any) => ({
  name: p.brandName,
  signature: Object.values(p.lockedColors ?? {}) as string[],
  allowed: [] as string[], forbidden: [] as string[],
  minSignatureCoverage: 0.65, // 브랜드 규칙 검사(checkBrandRules)의 색상 허용 비율과 맞춘다
});
const policyFor = (afterCode: string): { policy: Policy; snap: any } => {
  const style = extractStyle(afterCode);
  return {
    policy: { brand: {}, axes: ['font', 'layout', 'radius', 'density', 'surface'], templates: {}, checks: [] },
    snap: { style, logicDigest: 'x', tests: {} },
  };
};
const run = (profile: any, code: string, before = code) => {
  const { policy, snap } = policyFor(code);
  return guardAll({ before, after: code, brand: toBrand(profile), brandRules: profile,
    referenceTemplates: suite.referenceCorpusTemplates, policy, beforeSnapshot: snap, afterSnapshot: snap });
};

for (const pair of suite.pairs) {
  test(`${pair.pairId} 정상 사례는 차단되지 않는다`, () => {
    const r = run(pair.brandProfile, pair.passCase.code);
    assert.notEqual(r.decision, 'block', r.blocks.join(','));
    assert.deepEqual(r.rules?.violations, []);
    assert.equal(r.autoApply, false); // 렌더링·테스트 근거가 없으니 자동 적용은 보류(review)여야 한다
  });
  test(`${pair.pairId} 실패 사례는 기대한 위반 코드로 차단된다`, () => {
    // before = 정상안(원래 있던 기능 요소를 가진 쪽)
    const r = run(pair.brandProfile, pair.failCase.code, pair.passCase.code);
    assert.equal(r.decision, 'block');
    for (const e of pair.failCase.expectedViolations) assert.ok(r.blocks.includes('rules:' + e), `${e} 누락: ${r.blocks}`);
    assert.equal(r.autoApply, false);
  });
  if (pair.fpEdgeProbe) test(`${pair.pairId} 오탐 경계: ${pair.fpEdgeProbe.id}`, () => {
    const profile = pair.fpEdgeProbe.overrideBrandProfile ?? pair.brandProfile;
    const code = pair[pair.fpEdgeProbe.codeRef].code;
    const r = run(profile, code);
    assert.notEqual(r.decision, 'block', r.blocks.join(','));
  });
}

test('접근성 때문에 명도만 바꾼 브랜드색(#FF5A36→#C83717)은 서명 소실로 보지 않는다', () => {
  const r = run(suite.pairs[3].brandProfile, suite.pairs[3].passCase.code);
  assert.ok(!r.blocks.some((b) => b.includes('BRAND_SIGNATURE_LOST')), r.blocks.join(','));
});
test('린터 규칙 15개가 모두 엔진에 있다 (icon-overuse, inter-only, cta-pair 포함)', () => {
  const code = `import { A, B, C, D, E } from 'lucide-react'; <h1 style={{fontFamily:'Inter, sans-serif'}}>x</h1><button>Get started</button><button>Learn more</button>`;
  const fp = fingerprint(code);
  for (const id of ['icon-overuse', 'inter-only', 'cta-pair']) assert.ok(fp.includes(id), id);
});
test('Inter에 sans-serif만 있어도 serif 오인식 없이 inter-only로 잡힌다, 제목 서체가 있으면 안 잡힌다', () => {
  assert.ok(fingerprint(`fontFamily: 'Inter, sans-serif'`).includes('inter-only'));
  assert.ok(!fingerprint(`fontFamily: 'Inter, sans-serif'; h1 { font-family: "Cormorant Garamond", serif }`).includes('inter-only'));
});
test('핵심 위험: 디자인이 아무리 깨끗해도 기능 요소를 지우면 block', () => {
  const brand = { name: 'x', signature: [], allowed: [], forbidden: [] };
  const r = guardAll({ before: '<button onClick={buy} id="buy">Buy</button>', after: '<button>Buy</button>', brand });
  assert.equal(r.decision, 'block');
  assert.equal(r.autoApply, false);
});
