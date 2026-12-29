import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluate, type Snapshot, type Policy } from './policy.mts';
import { toBrandRules, toPolicy, type Profile } from './brand-policy.mts';

const profiles: Record<string, Profile> = JSON.parse(
  readFileSync(new URL('./measure/Claude-brand-profiles.json', import.meta.url), 'utf8'));

const CHECKS = ['mobile.cta.click', 'desktop.nav.keyboard'];
const AXES = ['font.primary', 'radius.px', 'color.bg', 'h1.size'];
const pass = Object.fromEntries(CHECKS.map(c => [c, 'pass' as const]));

// The brand's own measured values (first = most common) form the baseline snapshot.
function baseline(p: Profile): Snapshot['style'] {
  const t = p.tokens, s = t.scale;
  return {
    'font.primary': t.fonts[0].v, 'color.text': t.text[0].v, 'color.bg': t.bg[0].v,
    'radius.px': t.radii[0]?.v ?? '0px', 'gap': t.gaps[0].v,
    'h1.size': s.h1.size, 'h1.weight': s.h1.weight, 'h2.size': s.h2.size, 'h2.weight': s.h2.weight,
    'p.size': s.p.size, 'p.weight': s.p.weight, 'a.size': s.a.size, 'a.weight': s.a.weight,
  };
}
const snap = (style: Snapshot['style']): Snapshot => ({ style, logicDigest: 'L1', tests: pass });
const policyOf = (p: Profile): Policy => toPolicy(p, { axes: AXES, templates: {}, checks: CHECKS });

for (const [name, p] of Object.entries(profiles)) {
  test(`${name}: 규칙 변환이 policy 형식에 맞음 (자동 적용은 꺼진 상태 유지)`, () => {
    assert.equal(p.autoApply, false);
    const rules = toBrandRules(p);
    for (const [id, r] of Object.entries(rules)) {
      assert.ok(Number.isSafeInteger(r.weight) && r.weight >= 1 && r.weight <= 100, id);
      assert.ok(r.allowed.length > 0 && r.allowed.every(v => v.trim()), id);
    }
    assert.ok(rules['font.primary'].locked && rules['h1.size'].locked);
  });

  test(`${name}: 브랜드 토큰 보존 개선안은 brand 차단 없이 통과 (templates/axes 비교는 별도)`, () => {
    const before = snap(baseline(p));
    // allowed alternate value of the same brand (e.g. second most common bg) + unchanged others
    const style = { ...baseline(p), 'gap': p.tokens.gaps.at(-1)!.v, 'color.bg': p.tokens.bg.at(-1)!.v };
    const r = evaluate(policyOf(p), before, snap(style));
    assert.deepEqual(r.blocks, []);
    assert.equal(r.brandCoverage, 1);
    assert.equal(r.decision, 'review'); // 'comparison:insufficient' (no templates) keeps autoApply off
    assert.equal(r.autoApply, false);
  });

  const mutations: [string, string, string][] = [
    ['font.primary', 'Comic Sans MS', 'locked:font.primary'],
    ['color.bg', 'rgb(255, 0, 255)', 'locked:color.bg'],
    ['h1.size', '13px', 'locked:h1.size'],
    ['radius.px', '37px', 'locked:radius.px'],
  ];
  for (const [key, bad, expected] of mutations) {
    test(`${name}: ${key} 변경 개선안은 차단`, () => {
      const r = evaluate(policyOf(p), snap(baseline(p)), snap({ ...baseline(p), [key]: bad }));
      assert.equal(r.decision, 'block');
      assert.ok(r.blocks.includes(expected), JSON.stringify(r.blocks));
      assert.equal(r.autoApply, false);
    });
  }

  test(`${name}: 비잠금 선호(gap) 변경은 차단이 아니라 검토`, () => {
    const r = evaluate(policyOf(p), snap(baseline(p)), snap({ ...baseline(p), gap: '999px' }));
    assert.deepEqual(r.blocks, []);
    assert.ok(r.reviews.includes('preference:gap'));
  });
}

test('통과 경로: 템플릿 비교·검증이 모두 갖춰지고 브랜드 보존이면 pass', () => {
  const p = profiles.github;
  const tpl = { ...baseline(p), 'font.primary': 'Other', 'radius.px': 'none', 'color.bg': 'x', 'h1.size': '1px' };
  const pol = toPolicy(p, { axes: AXES, templates: { generic: tpl }, checks: CHECKS });
  const r = evaluate(pol, snap(baseline(p)), snap(baseline(p)));
  assert.equal(r.decision, 'pass');
  assert.ok(r.autoApply);
});

test('필수 검증 누락 시 브랜드가 보존돼도 자동 적용 안 됨', () => {
  const p = profiles.stripe;
  const after: Snapshot = { style: baseline(p), logicDigest: 'L1', tests: { 'mobile.cta.click': 'pass' } };
  const r = evaluate(policyOf(p), snap(baseline(p)), after);
  assert.equal(r.autoApply, false);
  assert.ok(r.reviews.includes('unverified:desktop.nav.keyboard'));
});
