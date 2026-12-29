#!/usr/bin/env node
// PR 점수 댓글: 변경된 프론트엔드 파일을 ai-tell lint --format json 으로 검사하고
// 한 개의 고정(sticky) 댓글로 게시/갱신한다. --dry-run 이면 본문만 출력한다.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MARKER = '<!-- ai-tell-linter:pr-comment -->';
const EXT = new Set(['.html', '.htm', '.jsx', '.tsx', '.css', '.vue', '.svelte']);

export function filterFiles(list) {
  return list.filter((f) => EXT.has(extname(f).toLowerCase()));
}

export function buildBody(report, maxScore) {
  const files = report.files || [];
  const lines = [MARKER, '## AI-Tell 린트 결과', ''];
  if (!files.length) {
    lines.push('이 PR에서 검사할 프론트엔드 파일(html/jsx/tsx/css/vue/svelte) 변경이 없습니다.');
    return lines.join('\n');
  }
  const worst = Math.max(...files.map((f) => f.score));
  const over = maxScore != null && files.some((f) => f.score > maxScore);
  lines.push(
    over ? `❌ 기준 ${maxScore}점 초과 파일이 있습니다 (최고 ${worst}/100).` : `✅ 최고 ${worst}/100` + (maxScore != null ? ` (기준 ${maxScore} 이내)` : ''),
    '', '| 파일 | 점수 | 걸린 규칙 | 판정 |', '|---|---:|---:|---|',
  );
  for (const f of files) lines.push(`| \`${f.file}\` | ${f.score}/100 | ${f.ruleCount} | ${f.verdict} |`);
  for (const f of files.filter((x) => x.findings.length)) {
    lines.push('', `<details><summary>${f.file} (${f.score}/100)</summary>`, '');
    for (const r of f.findings.slice(0, 8)) {
      const at = r.samples.map((s) => `L${s.line}`).join(', ');
      lines.push(`- **${r.name}** (-${r.weight}, ${r.count}곳${at ? ', ' + at : ''}): ${r.fix}`);
    }
    lines.push('', '</details>');
  }
  lines.push('', '_브랜드 고유 의도는 `--brand` / `--allow`로 보호할 수 있습니다._');
  return lines.join('\n');
}

async function gh(path, token, init = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', ...(init.headers || {}) },
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

export async function upsertComment({ repo, pr, token, body }) {
  const list = await gh(`/repos/${repo}/issues/${pr}/comments?per_page=100`, token);
  const mine = list.find((c) => c.body && c.body.includes(MARKER));
  if (mine) return gh(`/repos/${repo}/issues/comments/${mine.id}`, token, { method: 'PATCH', body: JSON.stringify({ body }) });
  return gh(`/repos/${repo}/issues/${pr}/comments`, token, { method: 'POST', body: JSON.stringify({ body }) });
}

async function main() {
  const a = process.argv.slice(2);
  const opt = (n) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : undefined; };
  const dry = a.includes('--dry-run');
  const maxScore = opt('--max-score') !== undefined ? Number(opt('--max-score')) : null;
  const filesArg = opt('--files'); // 줄바꿈/쉼표 구분 목록 파일 경로 또는 직접 목록
  const raw = filesArg ? (a.includes('--files-inline') ? filesArg : readFileSync(filesArg, 'utf8')) : '';
  const files = filterFiles(raw.split(/[\n,]/).map((s) => s.trim()).filter(Boolean));
  let report = { files: [] };
  if (files.length) {
    const cli = fileURLToPath(new URL('../bin/ai-tell.mjs', import.meta.url));
    const args = [cli, 'lint', ...files, '--format', 'json'];
    if (maxScore != null) args.push('--max-score', String(maxScore));
    const r = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    try { report = JSON.parse(r.stdout); } catch { throw new Error('린트 결과를 해석할 수 없습니다: ' + (r.stderr || r.stdout)); }
  }
  const body = buildBody(report, maxScore);
  if (dry) { console.log(body); return; }
  const token = process.env.GITHUB_TOKEN, repo = process.env.GITHUB_REPOSITORY, pr = opt('--pr');
  if (!token || !repo || !pr) throw new Error('GITHUB_TOKEN, GITHUB_REPOSITORY, --pr 가 필요합니다.');
  await upsertComment({ repo, pr, token, body });
  console.log('PR 댓글을 게시/갱신했습니다.');
  if (maxScore != null && report.failed) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error('오류:', e.message); process.exit(1); });
