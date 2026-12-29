// QA-06 빈 토큰 규칙/이중 접두사, QA-07 CLI 인자 검증, CFG-02 npx 안내 회귀 테스트.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { toBrandRules, type Profile } from './brand-policy.mts';
import { evaluate } from './policy.mts';

const CLI = new URL('../bin/ai-tell.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const run = (...a: string[]) => spawnSync(process.execPath, [decodeURIComponent(CLI), ...a], { encoding: 'utf8' });

test('QA-09: reject malformed guard inputs and accept CLI profile output', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aitell-'));
  const f = join(dir, 'source.html');
  writeFileSync(f, '<h1>Hello</h1>');
  const cases = [
    ['--brand', null, '$'], ['--brand', { allowed: 123 }, 'allowed'],
    ['--brand', { signature: [null] }, 'signature'],
    ['--brand', { typography: { requiredFamilies: 'abc' } }, 'typography.requiredFamilies'],
    ['--profile', {}, 'tokens'], ['--profile', null, '$'], ['--profile', [], '$'],
    ['--profile', { tokens: { fonts: [null] } }, 'tokens.fonts[0].v'],
  ] as const;
  for (const [i, [flag, value, key]] of cases.entries()) {
    const path = join(dir, i + '.json');
    writeFileSync(path, JSON.stringify(value));
    const r = run('guard', f, f, flag, path);
    assert.equal(r.status, 1);
    assert.ok(r.stderr.includes(flag + ' JSON') && r.stderr.includes(key), r.stderr);
  }
  const path = join(dir, 'valid.json');
  assert.equal(run('profile', f, '--out', path).status, 0);
  const r = run('guard', f, f, '--profile', path, '--format', 'json');
  assert.ok(JSON.parse(r.stdout).decision, r.stderr);
});

const prof = (gaps: string[]): Profile => ({
  scope: 't', autoApply: false,
  tokens: { fonts: [{ v: 'Inter', n: 1 }], text: [{ v: '#000', n: 1 }], bg: [{ v: '#fff', n: 1 }], radii: [], gaps: gaps.map(v => ({ v, n: 1 })), scale: {} },
});

test('QA-06: gap 토큰이 비면 gap 규칙을 만들지 않는다', () => {
  assert.equal('gap' in toBrandRules(prof([])), false);
  assert.deepEqual(toBrandRules(prof(['8px'])).gap.allowed, ['8px']);
});

test('QA-06: 잘못된 규칙 사유에 policy: 접두사를 중복하지 않는다', () => {
  const r = evaluate({ brand: { x: { allowed: [], weight: 5 } }, axes: [], templates: {}, checks: [] },
    { style: {}, logicDigest: 'a', tests: {} }, { style: {}, logicDigest: 'a', tests: {} });
  assert.ok(r.reviews.includes('invalid-rule:x'));
  assert.ok(!r.reviews.some(x => x.startsWith('policy:')));
});

test('QA-07: --max-score 값 누락·빈값·범위 밖은 오류(종료코드 1)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aitell-'));
  const f = join(dir, 'a.html'); writeFileSync(f, '<h1>hi</h1>');
  for (const args of [['lint', f, '--max-score'], ['lint', f, '--max-score='], ['lint', f, '--max-score=abc'], ['lint', f, '--max-score=-1'], ['lint', f, '--max-score=101']]) {
    const r = run(...args);
    assert.equal(r.status, 1, args.join(' ') + ' → ' + r.stderr);
  }
  assert.notEqual(run('lint', f, '--max-score=100').status, 1 && 99);
});

test('QA-07: 알 수 없는 옵션은 중단한다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aitell-'));
  const f = join(dir, 'a.html'); writeFileSync(f, '<h1>hi</h1>');
  const r = run('lint', f, '--max-scor=3');
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /알 수 없는 옵션/);
});

test('CFG-02: README/HTML은 npx ai-tell-linter를 안내한다', () => {
  for (const p of ['../README.md', '../ai-tell-linter.html']) {
    const t = readFileSync(new URL(p, import.meta.url), 'utf8');
    assert.ok(!/npx ai-tell\s/.test(t), p);
  }
});

test('QA-10: URL 인자와 --out 상위 폴더 오류 처리', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aitell-'));
  const f = join(dir, 'a.html');
  writeFileSync(f, '<h1>Hello</h1>');
  let r = run('guard', 'https://example.com', 'https://example.com', '--render');
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes('URL') && !r.stderr.includes('ENOENT'), r.stderr);
  r = run('profile', 'https://example.com');
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes('--render') && !r.stderr.includes('ENOENT'), r.stderr);
  const out = join(dir, 'no', 'such', 'out.json');
  r = run('profile', f, '--out', out);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(readFileSync(out, 'utf8').includes('autoApply'));
  r = run('profile', f, '--out', dir);
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes('--out'), r.stderr);
});

test('QA-08: reject malformed or ignored viewport lists', () => {
  for (const v of ['', '320,', '0', '768x8193', '1.2', '320x', '1e3']) {
    const r = run('guard', '--render', '--viewports=' + v);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /--viewports/);
  }
  assert.match(run('guard', '--viewports', '320').stderr, /guard --render/);
});

test('QA-08: detect overflow specific to a custom tablet size', async t => {
  const { hasPlaywright } = await import('./render.mjs');
  if (!await hasPlaywright()) return t.skip('Playwright unavailable');
  const dir = mkdtempSync(join(tmpdir(), 'aitell-'));
  const before = join(dir, 'before.html'), after = join(dir, 'after.html');
  const base = '<meta name="viewport" content="width=device-width"><h1>Hello</h1>';
  writeFileSync(before, base);
  writeFileSync(after, base + '<style>@media(width:768px) and (height:1024px){body{min-width:900px}}</style>');
  const r = run('guard', before, after, '--render', '--viewports', '320,768x1024', '--format=json');
  assert.ok(r.stdout, r.stderr);
  const { renderDetails, ...report } = JSON.parse(r.stdout);
  assert.equal(renderDetails.before.width768x1024.overflowPx, 0);
  assert.ok(renderDetails.after.width768x1024.overflowPx > 100);
  for (const key of ['mobile', 'desktop', 'width320']) assert.equal(renderDetails.after[key].overflowPx, 0);
  assert.match(JSON.stringify(report), /width768x1024\.overflow/);
});
