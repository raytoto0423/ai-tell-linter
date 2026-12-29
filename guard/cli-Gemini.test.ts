// CLI 및 빌드 산출물(dist/index.mjs) 종단 간(E2E) 테스트
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
// @ts-ignore
import { hasPlaywright } from './render.mjs';

const requireRender = Boolean(process.env.CI || process.env.AI_TELL_REQUIRE_RENDER);
const pwReady = await hasPlaywright();

const guardDir = dirname(fileURLToPath(import.meta.url));
const rootDir = dirname(guardDir);
const cli = join(rootDir, 'bin', 'ai-tell.mjs');
const fixtures = join(guardDir, 'fixtures');

function runCli(args: string[]): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(process.execPath, [cli, ...args], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, stdout, stderr: '' };
  } catch (e: any) {
    return {
      status: e.status ?? 1,
      stdout: String(e.stdout ?? ''),
      stderr: String(e.stderr ?? ''),
    };
  }
}

test('CLI: --version 및 rules --format json 출력', () => {
  const v = runCli(['--version']);
  assert.equal(v.status, 0);
  assert.match(v.stdout.trim(), /^\d+\.\d+\.\d+$/);

  const r = runCli(['rules', '--format', 'json']);
  assert.equal(r.status, 0);
  const data = JSON.parse(r.stdout);
  assert.equal(data.count, 17);
  assert.equal(data.rules.length, 17);
});

test('CLI: lint 정상 파일 통과 및 --max-score 초과 시 종료코드 1', () => {
  const good = runCli(['lint', join(fixtures, 'after-good.html'), '--max-score', '25', '--format', 'json']);
  assert.equal(good.status, 0, good.stderr);
  const g = JSON.parse(good.stdout);
  assert.equal(g.failed, false);
  assert.ok(g.files[0].score <= 25);

  const bad = runCli(['lint', join(fixtures, 'before.html'), '--max-score', '0', '--format', 'json']);
  const b = JSON.parse(bad.stdout);
  assert.equal(b.files.length, 1);
  if (b.files[0].score > 0) assert.equal(bad.status, 1);
});

test('CLI: guard 기능 핸들러 삭제 시 block(종료코드 1) 및 autoApply=false', () => {
  const r = runCli([
    'guard',
    join(fixtures, 'before.html'),
    join(fixtures, 'after-nohandler.html'),
    '--format',
    'json',
  ]);
  assert.equal(r.status, 1);
  const out = JSON.parse(r.stdout);
  assert.equal(out.decision, 'block');
  assert.equal(out.autoApply, false);
  assert.ok(out.blocks.some((b: string) => b.includes('FUNCTION_REGRESSION')));
});

test('CLI: guard 정적 검증만으로는 autoApply=false (review 유지)', () => {
  const r = runCli([
    'guard',
    join(fixtures, 'before.html'),
    join(fixtures, 'after-good.html'),
    '--format',
    'json',
    '--fail-on',
    'review',
  ]);
  assert.equal(r.status, 2);
  const out = JSON.parse(r.stdout);
  assert.equal(out.decision, 'review');
  assert.equal(out.autoApply, false);
});

test('CLI: guard --render 로 실제 브라우저 검증(가로 넘침/가림 차단 + 정상안 측정)', { skip: !pwReady && !requireRender }, () => {
  const blocked = runCli([
    'guard',
    join(fixtures, 'before.html'),
    join(fixtures, 'after-covered.html'),
    '--render',
    '--format',
    'json',
  ]);
  assert.equal(blocked.status, 1);
  const bOut = JSON.parse(blocked.stdout);
  assert.equal(bOut.decision, 'block');
  assert.equal(bOut.autoApply, false);
  assert.ok(bOut.blocks.some((b: string) => b.includes('regression:mobile.overflow')));
});

test('CLI: profile 추출 시 autoApply는 항상 false', () => {
  const r = runCli(['profile', join(fixtures, 'after-good.html')]);
  assert.equal(r.status, 0, r.stderr);
  const p = JSON.parse(r.stdout);
  assert.equal(p.autoApply, false);
  assert.ok(p.tokens);
});

test('CLI: 잘못된 --format / --fail-on 인자는 오류(종료코드 1)로 거부하고 rules --format markdown을 지원한다', () => {
  const badFmt = runCli(['lint', join(fixtures, 'after-good.html'), '--format', 'xml']);
  assert.equal(badFmt.status, 1);
  assert.match(badFmt.stderr, /--format/);

  const badFail = runCli(['guard', join(fixtures, 'before.html'), join(fixtures, 'after-good.html'), '--fail-on', 'invalid']);
  assert.equal(badFail.status, 1);
  assert.equal(badFail.stdout.trim(), '');
  assert.match(badFail.stderr, /--fail-on/);

  const md = runCli(['rules', '--format', 'markdown']);
  assert.equal(md.status, 0, md.stderr);
  assert.match(md.stdout, /\| `gradient` \|/);
});

test('빌드 산출물 dist/index.mjs 공용 API 동작·타입 일치·로컬 개인경로 부재 확인', async () => {
  const mod = await import(new URL('../dist/index.mjs', import.meta.url).href);
  assert.equal(typeof mod.analyze, 'function');
  assert.equal(typeof mod.guardChange, 'function');
  assert.equal(typeof mod.guardAll, 'function');
  assert.equal(typeof mod.renderAudit, 'function');
  const res = mod.analyze(':root{--ink:#1d1b17} body{font-family:Pretendard}');
  assert.equal(res.score, 0);

  const dts = readFileSync(join(rootDir, 'dist', 'index.d.ts'), 'utf8');
  for (const name of Object.keys(mod)) {
    assert.match(dts, new RegExp(`export\\s+declare\\s+(?:const|function)\\s+${name}\\b`), `dist/index.d.ts 누락: ${name}`);
  }
  const renderDist = readFileSync(join(rootDir, 'dist', 'render.mjs'), 'utf8');
  assert.doesNotMatch(renderDist, /C:\/Users\/|C:\\Users\\|ai-roundtable/i);
});
