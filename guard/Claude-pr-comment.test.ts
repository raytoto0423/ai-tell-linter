import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../action/pr-comment.mjs', import.meta.url));
const fixture = fileURLToPath(new URL('./fixtures/before.html', import.meta.url));

test('dry-run: 변경 파일이 있으면 마커와 점수 표를 만든다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aitell-'));
  const list = join(dir, 'files.txt');
  writeFileSync(list, `${fixture}\nREADME.md\n`);
  const r = spawnSync(process.execPath, [script, '--dry-run', '--files', list, '--max-score', '100'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /ai-tell-linter:pr-comment/);
  assert.match(r.stdout, /\| 파일 \| 점수 \|/);
  assert.doesNotMatch(r.stdout, /README\.md/);
});

test('dry-run: 프론트엔드 변경이 없으면 안내 문구', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aitell-'));
  const list = join(dir, 'files.txt');
  writeFileSync(list, 'README.md\n');
  const r = spawnSync(process.execPath, [script, '--dry-run', '--files', list], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /변경이 없습니다/);
});
