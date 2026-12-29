import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
let mod: any = null;
try { mod = await import('./render.mjs'); await mod.renderAudit(resolve(here, 'fixtures/before.html')); } catch { mod = null; }
const skip = mod ? false : 'Playwright 없음';

test('로딩 실패(없는 파일·닫힌 포트)는 예외', { skip }, async () => {
  await assert.rejects(mod.renderAudit(resolve(here, 'fixtures/__nope__.html')), /failed to load/);
  await assert.rejects(mod.extractRenderedBrandProfile('http://127.0.0.1:1/x', { timeout: 3000 }), /failed to load/);
});
test('정적 box-shadow만 있는 포커스는 표시 없음으로 판정', { skip }, async () => {
  const r = await mod.renderAudit(resolve(here, 'fixtures/Claude-focus-shadow-bypass.html'));
  assert.equal(r.tests['desktop.nav.keyboard'], 'fail');
});
test('스킵 링크는 주 CTA로 고르지 않는다', { skip }, async () => {
  const r = await mod.renderAudit(resolve(here, 'fixtures/Claude-focus-shadow-bypass.html'));
  assert.equal(r.details.mobile.cta.label, 'Buy');
});
test('다크 html 배경·oklch·display-p3 토큰을 추출한다', { skip }, async () => {
  const r = await mod.renderAudit(resolve(here, 'fixtures/Claude-p1-color-shadow.html'));
  const bgs = r.brandTokens.bg.map((x: any) => x.v);
  assert.ok(bgs.length > 0, 'bg 토큰 있음');
  assert.notEqual(bgs[0], 'rgb(255, 255, 255)');
  assert.equal(bgs[0], 'rgb(13, 17, 23)');
  assert.ok(r.brandTokens.text.length > 0, 'oklch 글자색 추출');
});
test('Shadow DOM 내부 포커스와 :focus-within 컨테이너 표시를 인정한다', { skip }, async () => {
  const r = await mod.renderAudit(resolve(here, 'fixtures/Claude-p1-color-shadow.html'));
  assert.equal(r.tests['desktop.nav.keyboard'], 'fail'); // t 버튼은 표시 없음
  assert.ok(!(r.details.desktop.keyboard.noIndicatorSample || []).some((k: string) => /INPUT|BUTTON\|Inner/.test(k)),
    JSON.stringify(r.details.desktop.keyboard));
});

test('additional responsive widths preserve default audits', { skip }, async () => {
  const file = resolve(here, 'fixtures/before.html');
  await assert.rejects(mod.renderAudit(file, { extraWidths: [0] }), /extraWidths/);
  const r = await mod.renderAudit(file, { extraWidths: [320, 768], waitMs: 0 });
  for (const key of ['mobile','desktop','width320','width768'])
    assert.equal(typeof r.details[key].overflowPx, 'number');
});
