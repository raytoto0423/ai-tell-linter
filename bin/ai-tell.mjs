#!/usr/bin/env node
// AI-Tell Linter & Brand Guard CLI v1.0.0
import { readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { join, extname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RULES,
  analyze,
  verdict,
  guardAll,
  extractBrandStyle,
  renderAudit,
  extractRenderedBrandProfile,
  AUDIT_TEST_IDS,
} from '../dist/index.mjs';

const PKG = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const SUPPORTED_EXT = new Set(['.html', '.htm', '.jsx', '.tsx', '.css', '.vue', '.svelte']);
const IGNORE_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'coverage']);

const DEFAULT_TEMPLATES = {
  aiHeroCenter: { font: 'inter', layout: 'center', radius: 'round', density: 'airy', surface: 'gradient' },
  aiCardGrid: { font: 'inter', layout: 'grid3', radius: 'round', density: 'airy', surface: 'shadow' },
};
const AXES = ['font', 'layout', 'radius', 'density', 'surface'];

const HELP = `ai-tell-linter v${PKG.version} — AI 기본값 탐지 · 브랜드 의도 보존 · 기능/접근성 회귀 차단

사용법:
  ai-tell lint <파일|폴더...> [옵션]
    --allow <a,b>          브랜드 허용 토큰 (쉼표 구분)
    --disable <id,id>      비활성화할 규칙 id (쉼표 구분)
    --max-score <점수>     이 점수를 초과하는 파일이 있으면 종료코드 1 (CI용)
    --format <형식>        text (기본) | json | markdown

  ai-tell guard <before> <after> [옵션]
    --brand <파일.json>    브랜드 프로필/규칙 JSON (signature, allowed, forbidden 또는 brandRules)
    --profile <파일.json>  측정된 브랜드 토큰 프로필 JSON (ai-tell profile 결과)
    --signature <a,b>      반드시 유지해야 할 브랜드 서명 (색상 hex, 폰트명 등)
    --allow <a,b>          브랜드 허용 토큰
    --forbidden <a,b>      브랜드 금지 토큰
    --render               Playwright로 모바일/PC 렌더링·접근성·동작 회귀까지 검증
    --fail-on <수준>       block (기본, 종료코드 1) | review (review 시 종료코드 2)
    --format <형식>        text (기본) | json | markdown

  ai-tell profile <파일|URL> [옵션]
    --render               실제 브라우저 렌더링으로 브랜드 토큰 추출 (미지정 시 정적 추출)
    --scope <이름>         프로필 범위 라벨 (기본: static-tokens 또는 rendered-static-tokens)
    --out <파일.json>      JSON 파일로 저장 (미지정 시 표준출력)

  ai-tell rules [--format text|json|markdown]
    15개 AI-Tell 규칙 목록과 가중치·수정 가이드 출력

  ai-tell --help | --version
`;

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') flags.help = true;
    else if (a === '--version' || a === '-v') flags.version = true;
    else if (a === '--render') flags.render = true;
    else if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) {
        flags[a.slice(2, eq)] = a.slice(eq + 1);
      } else {
        const key = a.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positionals.push(a);
    }
  }
  return { positionals, flags };
}

const csv = (v) => (typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);

function collectFiles(targets) {
  const out = [];
  const walk = (p) => {
    const abs = resolve(p);
    const st = statSync(abs);
    if (st.isFile()) {
      out.push(abs);
      return;
    }
    if (st.isDirectory()) {
      for (const entry of readdirSync(abs, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          if (!IGNORE_DIRS.has(entry.name)) walk(join(abs, entry.name));
        } else if (entry.isFile() && SUPPORTED_EXT.has(extname(entry.name).toLowerCase())) {
          out.push(join(abs, entry.name));
        }
      }
    }
  };
  for (const t of targets) walk(t);
  return [...new Set(out)];
}

function getFormat(flags) {
  const f = flags.format || 'text';
  if (!['text', 'json', 'markdown'].includes(f)) {
    console.error('오류: --format 은 text | json | markdown 중 하나여야 합니다 (입력: ' + f + ')');
    process.exit(1);
  }
  return f;
}

function cmdRules(flags) {
  const format = getFormat(flags);
  if (format === 'json') {
    const list = RULES.map(({ id, fid, name, w, min, why, fix }) => ({ id, fid, name, weight: w, min, why, fix }));
    console.log(JSON.stringify({ version: PKG.version, count: list.length, rules: list }, null, 2));
    return 0;
  }
  if (format === 'markdown') {
    const lines = [`# AI-Tell 규칙 (${RULES.length}개)`, '', `| ID | 규칙 | 가중치 | 최소 | 수정 가이드 |`, `|---|---|---:|---:|---|`];
    for (const r of RULES) lines.push(`| \`${r.id}\` | ${r.name} | ${r.w} | ${r.min} | ${r.fix} |`);
    console.log(lines.join('\n'));
    return 0;
  }
  console.log(`AI-Tell 규칙 (${RULES.length}개)\n`);
  for (const r of RULES) {
    console.log(`- [${r.id}] ${r.name} (가중치 ${r.w}, 최소 ${r.min}건, fid=${r.fid})`);
    console.log(`  이유: ${r.why}`);
    console.log(`  수정: ${r.fix}`);
  }
  return 0;
}

function cmdLint(targets, flags) {
  if (!targets.length) {
    console.error('오류: 검사할 파일 또는 폴더 경로를 지정하세요. 예: ai-tell lint src/');
    return 1;
  }
  const files = collectFiles(targets);
  if (!files.length) {
    console.error('오류: 검사할 대상 파일이 없습니다.');
    return 1;
  }
  const allowed = csv(flags.allow);
  const disabled = new Set(csv(flags.disable));
  const maxScore = flags['max-score'] !== undefined ? Number(flags['max-score']) : null;
  if (maxScore !== null && !Number.isFinite(maxScore)) {
    console.error('오류: --max-score 는 숫자여야 합니다.');
    return 1;
  }
  const format = getFormat(flags);
  const cwd = process.cwd();

  const reports = files.map((file) => {
    const code = readFileSync(file, 'utf8');
    const { results, score } = analyze(code, allowed, disabled);
    return {
      file: relative(cwd, file) || file,
      score,
      verdict: verdict(score),
      ruleCount: results.length,
      exceedsMax: maxScore !== null && score > maxScore,
      findings: results
        .sort((a, b) => b.rule.w - a.rule.w)
        .map(({ rule, hits }) => ({
          id: rule.id,
          fid: rule.fid,
          name: rule.name,
          weight: rule.w,
          why: rule.why,
          fix: rule.fix,
          count: hits.length,
          samples: hits.slice(0, 3).map((h) => ({ line: h.line, text: h.text })),
        })),
    };
  });

  const failed = reports.some((r) => r.exceedsMax);

  if (format === 'json') {
    console.log(JSON.stringify({ version: PKG.version, maxScore, failed, files: reports }, null, 2));
  } else if (format === 'markdown') {
    const lines = [`# AI-Tell 린트 리포트`, '', `| 파일 | 점수 | 걸린 규칙 | 판정 |`, `|---|---:|---:|---|`];
    for (const r of reports) lines.push(`| \`${r.file}\` | ${r.score}/100 | ${r.ruleCount} | ${r.verdict} |`);
    for (const r of reports.filter((x) => x.findings.length)) {
      lines.push('', `## ${r.file} (${r.score}/100)`);
      for (const f of r.findings) {
        lines.push(`- **${f.name}** (-${f.weight}, ${f.count}곳): ${f.fix}`);
      }
    }
    console.log(lines.join('\n'));
  } else {
    for (const r of reports) {
      const mark = r.exceedsMax ? '[FAIL]' : r.score <= 25 ? '[OK]' : '[WARN]';
      console.log(`${mark} ${r.file} — ${r.score}/100 (${r.verdict}, 규칙 ${r.ruleCount}개)`);
      for (const f of r.findings) {
        const locs = f.samples.map((s) => `L${s.line}`).join(', ');
        console.log(`   - [${f.id}] ${f.name} (-${f.weight}, ${locs}): ${f.fix}`);
      }
    }
  }
  return failed ? 1 : 0;
}

async function cmdGuard(args, flags) {
  if (args.length < 2) {
    console.error('오류: before 파일과 after 파일을 모두 지정하세요. 예: ai-tell guard before.html after.html');
    return 1;
  }
  const format = getFormat(flags);
  const failOn = flags['fail-on'] || 'block';
  if (!['block', 'review'].includes(failOn)) {
    console.error('오류: --fail-on 은 block | review 중 하나여야 합니다 (입력: ' + failOn + ')');
    return 1;
  }
  const [beforePath, afterPath] = args;
  const before = readFileSync(resolve(beforePath), 'utf8');
  const after = readFileSync(resolve(afterPath), 'utf8');

  let brand = {
    name: 'project',
    signature: csv(flags.signature),
    allowed: csv(flags.allow),
    forbidden: csv(flags.forbidden),
  };
  let brandRules = undefined;
  let referenceTemplates = undefined;

  if (flags.brand) {
    const raw = JSON.parse(readFileSync(resolve(flags.brand), 'utf8'));
    if (raw.lockedColors || raw.geometry || raw.typography || raw.density || raw.a11yAndFunctional) {
      brandRules = raw;
      brand = {
        name: raw.brandName || brand.name,
        signature: [...brand.signature, ...Object.values(raw.lockedColors || {})],
        allowed: [...brand.allowed, ...(raw.allowed || [])],
        forbidden: [...brand.forbidden, ...(raw.forbidden || [])],
        minSignatureCoverage: raw.minSignatureCoverage ?? 0.65,
      };
    } else {
      brand = {
        name: raw.name || brand.name,
        signature: [...brand.signature, ...(raw.signature || [])],
        allowed: [...brand.allowed, ...(raw.allowed || [])],
        forbidden: [...brand.forbidden, ...(raw.forbidden || [])],
        minSignatureCoverage: raw.minSignatureCoverage,
      };
    }
    if (Array.isArray(raw.referenceTemplates)) referenceTemplates = raw.referenceTemplates;
  }

  const brandProfile = flags.profile ? JSON.parse(readFileSync(resolve(flags.profile), 'utf8')) : undefined;

  let policy = undefined;
  let beforeSnapshot = undefined;
  let afterSnapshot = undefined;
  let renderDetails = null;

  if (flags.render) {
    const [bAudit, aAudit] = await Promise.all([
      renderAudit(resolve(beforePath)),
      renderAudit(resolve(afterPath)),
    ]);
    renderDetails = { before: bAudit.details, after: aAudit.details };
    const activeChecks = AUDIT_TEST_IDS.filter(
      (id) => bAudit.tests[id] !== 'skipped' || aAudit.tests[id] !== 'skipped'
    );
    policy = {
      brand: {},
      axes: AXES,
      templates: DEFAULT_TEMPLATES,
      checks: activeChecks.length ? activeChecks : ['mobile.overflow', 'desktop.overflow'],
    };
    beforeSnapshot = { style: bAudit.style, logicDigest: bAudit.logicDigest, tests: bAudit.tests };
    afterSnapshot = { style: aAudit.style, logicDigest: aAudit.logicDigest, tests: aAudit.tests };
  } else if (brandProfile) {
    // 정적 프로필 비교만 수행: tests/logicDigest 미검증이므로 autoApply는 절대 true가 되지 않는다.
    policy = { brand: {}, axes: AXES, templates: {}, checks: [] };
    beforeSnapshot = { style: {}, logicDigest: '', tests: {} };
    afterSnapshot = { style: {}, logicDigest: '', tests: {} };
  }

  const report = guardAll({
    before,
    after,
    brand,
    brandRules,
    referenceTemplates,
    policy,
    beforeSnapshot,
    afterSnapshot,
    brandProfile,
  });

  if (format === 'json') {
    console.log(JSON.stringify({ version: PKG.version, before: beforePath, after: afterPath, render: !!flags.render, ...report, renderDetails }, null, 2));
  } else if (format === 'markdown') {
    const lines = [
      `# AI-Tell 변경 가드 판정: \`${report.decision.toUpperCase()}\``,
      `- **자동 적용 가능(autoApply)**: \`${report.autoApply}\``,
      `- **브랜드 서명 유지율**: ${(report.guard.metrics.signatureCoverage * 100).toFixed(0)}%`,
      `- **AI 기본값 비율**: ${(report.guard.metrics.aiDefaultRatio * 100).toFixed(0)}%`,
      `- **손실된 기능 요소**: ${report.guard.metrics.protectedLost}개`,
    ];
    if (report.blocks.length) lines.push('', '## 차단 사유 (Blocks)', ...report.blocks.map((b) => `- \`${b}\``));
    if (report.reviews.length) lines.push('', '## 검토 필요 (Reviews)', ...report.reviews.map((r) => `- \`${r}\``));
    console.log(lines.join('\n'));
  } else {
    console.log(`판정: ${report.decision.toUpperCase()} | autoApply: ${report.autoApply}`);
    console.log(
      `지표: 서명유지 ${(report.guard.metrics.signatureCoverage * 100).toFixed(0)}% | ` +
      `AI기본값 ${(report.guard.metrics.aiDefaultRatio * 100).toFixed(0)}% | ` +
      `기능손실 ${report.guard.metrics.protectedLost}개`
    );
    if (report.blocks.length) {
      console.log('차단(block):');
      for (const b of report.blocks) console.log(`  - ${b}`);
    }
    if (report.reviews.length) {
      console.log('검토(review):');
      for (const r of report.reviews) console.log(`  - ${r}`);
    }
    if (report.guard.violations.length) {
      console.log('상세:');
      for (const v of report.guard.violations) {
        console.log(`  - [${v.severity}] ${v.code}: ${v.message}${v.evidence ? ` (${v.evidence})` : ''}`);
      }
    }
  }

  if (report.decision === 'block') return 1;
  if (report.decision === 'review' && failOn === 'review') return 2;
  return 0;
}

async function cmdProfile(args, flags) {
  if (!args.length) {
    console.error('오류: 브랜드 프로필을 추출할 HTML/CSS 파일 또는 URL을 지정하세요.');
    return 1;
  }
  const target = args[0];
  let profile;
  if (flags.render) {
    profile = await extractRenderedBrandProfile(target, { scope: flags.scope });
  } else {
    const code = readFileSync(resolve(target), 'utf8');
    const s = extractBrandStyle(code);
    const tok = (k) => (s[k] ? [{ v: s[k], n: 1 }] : []);
    const scale = {};
    for (const el of ['h1', 'h2', 'p', 'a']) {
      if (s[`${el}.size`] || s[`${el}.weight`]) {
        scale[el] = { size: s[`${el}.size`] || '16px', weight: s[`${el}.weight`] || '400', lh: 'normal', ls: 'normal' };
      }
    }
    profile = {
      scope: flags.scope || 'static-tokens',
      autoApply: false,
      source: target,
      tokens: {
        fonts: tok('font.primary'),
        text: tok('color.text'),
        bg: tok('color.bg'),
        radii: s['radius.px'] && s['radius.px'] !== '0px' ? [{ v: s['radius.px'], n: 1 }] : [],
        gaps: tok('gap'),
        scale,
      },
    };
  }
  const json = JSON.stringify(profile, null, 2);
  if (flags.out) {
    writeFileSync(resolve(flags.out), json + '\n', 'utf8');
    console.log(`저장 완료: ${resolve(flags.out)} (autoApply: false)`);
  } else {
    console.log(json);
  }
  return 0;
}

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  if (flags.version) {
    console.log(PKG.version);
    return 0;
  }
  if (flags.help || !positionals.length) {
    console.log(HELP);
    return 0;
  }
  const [cmd, ...rest] = positionals;
  if (cmd === 'rules') return cmdRules(flags);
  if (cmd === 'lint') return cmdLint(rest, flags);
  if (cmd === 'guard') return await cmdGuard(rest, flags);
  if (cmd === 'profile') return await cmdProfile(rest, flags);
  console.error(`알 수 없는 명령어: ${cmd}\n--help 로 사용법을 확인하세요.`);
  return 1;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(`오류: ${err?.message || err}`);
    process.exit(1);
  });
