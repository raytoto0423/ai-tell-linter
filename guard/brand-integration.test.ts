// guardAll 통합: 개선 코드에서 브랜드 토큰을 뽑아 policy.brand 규칙에 연결한 판정을 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guardAll, extractStyle, type Policy, type Snapshot } from './guard.ts';
import { extractBrandStyle, toRgb, toPx } from './brand-extract.mts';
import type { Profile } from './brand-policy.mts';

const profiles: Record<string, Profile> = JSON.parse(
  readFileSync(new URL('./measure/Claude-brand-profiles.json', import.meta.url), 'utf8'));

const CHECKS = ['mobile.cta.click', 'desktop.nav.keyboard'];
const pass = Object.fromEntries(CHECKS.map(c => [c, 'pass' as const]));
const AXES = ['font', 'layout', 'radius', 'density', 'surface'];

type O = Partial<{ font: string; bg: string; text: string; radius: string; h1: string; gap: string }>;
// 프로필의 대표값으로 HTML을 만든다. o로 값을 바꿔 개선안을 흉내 낸다.
function page(p: Profile, o: O = {}): string {
  const t = p.tokens, s = t.scale;
  return `<!doctype html><html><head><style>
body { font-family: "${o.font ?? t.fonts[0].v}", sans-serif; color: ${o.text ?? t.text[0].v}; background: ${o.bg ?? t.bg[0].v}; }
h1 { font-size: ${o.h1 ?? s.h1.size}; font-weight: ${s.h1.weight}; }
h2 { font-size: ${s.h2.size}; font-weight: ${s.h2.weight}; }
.card { border-radius: ${o.radius ?? t.radii[0]?.v ?? '0px'}; display: grid; gap: ${o.gap ?? t.gaps[0].v}; }
</style></head><body><h1>t</h1><button id="go" onclick="go()">go</button></body></html>`;
}
const snap = (code: string): Snapshot => ({ style: extractStyle(code), logicDigest: 'L1', tests: pass });
const policy = (withTemplate: boolean): Policy => ({
  brand: {}, axes: AXES, checks: CHECKS,
  templates: withTemplate ? { generic: { font: 'inter', layout: 'grid3', radius: 'round', density: 'airy', surface: 'gradient' } } : {},
});
const run = (name: string, before: string, after: string, withTemplate = true) => guardAll({
  before, after, brand: { name, signature: [], allowed: [], forbidden: [] } as any,
  policy: policy(withTemplate), beforeSnapshot: snap(before), afterSnapshot: snap(after),
  brandProfile: profiles[name],
});

test('추출기: 색·크기 정규화', () => {
  assert.equal(toRgb('#fff'), 'rgb(255, 255, 255)');
  assert.equal(toRgb('#161616'), 'rgb(22, 22, 22)');
  assert.equal(toRgb('rgba(1,2,3,0.5)'), 'rgb(1, 2, 3)');
  assert.equal(toPx('2rem'), 32);
});

test('추출기: HTML <style>, 인라인 style, JSX style 객체', () => {
  const s = extractBrandStyle(`<style>h1{font-size:2rem}</style><h2 style="font-size:24px;font-weight:bold">x</h2><p style={{ fontSize: 18, borderRadius: 6 }}>y</p>`);
  assert.equal(s['h1.size'], '32px');
  assert.equal(s['h2.size'], '24px');
  assert.equal(s['h2.weight'], '700');
  assert.equal(s['p.size'], '18px');
  assert.equal(s['radius.px'], '6px');
});

for (const name of Object.keys(profiles)) {
  const p = profiles[name];
  test(`${name}: 추출값이 프로필 대표값과 일치`, () => {
    const s = extractBrandStyle(page(p), p);
    assert.equal(s['font.primary'], p.tokens.fonts[0].v);
    assert.equal(s['color.bg'], p.tokens.bg[0].v);
    assert.equal(s['h1.size'], p.tokens.scale.h1.size);
    if (p.tokens.radii.length) assert.equal(s['radius.px'], p.tokens.radii[0].v);
  });

  test(`${name}: 브랜드 보존 개선안 — brand 차단 없음, 브랜드 일치율 정책에 반영`, () => {
    const r = run(name, page(p), page(p));
    assert.equal(r.policy!.blocks.filter(b => b.includes('locked')).length, 0, JSON.stringify(r.policy!.blocks));
    assert.ok(!r.reviews.some(x => x.includes('missing:font') || x.includes('missing:h1')), JSON.stringify(r.reviews));
  });

  test(`${name}: 글꼴 변경 개선안은 guardAll에서 차단`, () => {
    const r = run(name, page(p), page(p, { font: 'Comic Sans MS' }));
    assert.equal(r.decision, 'block');
    assert.ok(r.blocks.includes('policy:locked:font.primary'), JSON.stringify(r.blocks));
    assert.equal(r.autoApply, false);
  });

  test(`${name}: 배경색·h1 크기 변경 차단`, () => {
    const r = run(name, page(p), page(p, { bg: '#ff00ff', h1: '13px' }));
    assert.ok(r.blocks.includes('policy:locked:color.bg'));
    assert.ok(r.blocks.includes('policy:locked:h1.size'));
  });

  test(`${name}: 간격만 변경은 차단 아님(검토)`, () => {
    const r = run(name, page(p), page(p, { gap: '999px' }));
    assert.ok(!r.blocks.some(b => b.includes('locked')), JSON.stringify(r.blocks));
    assert.ok(r.reviews.includes('policy:preference:gap'));
  });
}

test('둥글기 변경(Stripe 4px → 37px)은 차단', () => {
  const p = profiles.stripe;
  const r = run('stripe', page(p), page(p, { radius: '37px' }));
  assert.ok(r.blocks.includes('policy:locked:radius.px'), JSON.stringify(r.blocks));
});

test('GitHub pill(≥999px)은 프로필의 pill 값으로 맞춰져 허용', () => {
  const p = profiles.github;
  const s = extractBrandStyle(page(p, { radius: '9999px' }), p);
  assert.equal(s['radius.px'], '9999.01px');
});

test('코드에서 값을 못 뽑으면 자동 통과하지 않고 missing 검토', () => {
  const p = profiles.linear;
  const bare = '<h1>t</h1><button id="go" onclick="go()">go</button>';
  const r = guardAll({ before: bare, after: bare, brand: { name: 'linear', signature: [], allowed: [], forbidden: [] } as any,
    policy: policy(true), beforeSnapshot: snap(bare), afterSnapshot: snap(bare), brandProfile: p });
  assert.ok(r.reviews.includes('policy:missing:font.primary'), JSON.stringify(r.reviews));
  assert.equal(r.autoApply, false);
});

test('brandProfile 없으면 기존 동작 유지(brand 빈 규칙 → 검토)', () => {
  const p = profiles.github, c = page(p);
  const r = guardAll({ before: c, after: c, brand: { name: 'g', signature: [], allowed: [], forbidden: [] } as any,
    policy: policy(true), beforeSnapshot: snap(c), afterSnapshot: snap(c) });
  assert.ok(r.reviews.includes('policy:brand:empty'));
});

test('추출기: CSS 변수(var(--x))를 같은 코드의 정의로 풀어 준다', () => {
  const s = extractBrandStyle(`<style>:root{--f:"Mona Sans",sans-serif;--r:6px} body{font-family:var(--f)} .c{border-radius:var(--r)} .d{border-radius:var(--none,8px)}</style>`);
  assert.equal(s['font.primary'], 'Mona Sans');
  assert.equal(s['radius.px'], '6px');
});

test('기준선: 변경 전 코드의 정적 추출값이 프로필과 달라도, 안 바꾼 값은 차단 없이 검토로 가고 바꾸면 차단된다', () => {
  const p = profiles[Object.keys(profiles)[0]];
  const name = Object.keys(profiles)[0];
  const before = page(p, { font: 'Some Static Font' });
  const keep = run(name, before, before + '\n<!-- x -->');
  assert.equal(keep.blocks.filter(b => b.includes('locked')).length, 0);
  assert.equal(keep.autoApply, false);
  assert.ok(keep.reviews.some(r => r.includes('baseline-unverified:font.primary')));
  const changed = run(name, before, page(p, { font: 'Inter' }));
  assert.ok(changed.blocks.some(b => b.includes('font.primary')));
});
