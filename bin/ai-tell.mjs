#!/usr/bin/env node
// AI-Tell Linter & Brand Guard CLI v1.0.0
import { readFileSync, writeFileSync, statSync, readdirSync, mkdirSync } from 'node:fs';
import { join, extname, resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RULES,
  analyze,
  verdict,
  repetition,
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

const HELP = `ai-tell-linter v${PKG.version} — 디자인 획일성 진단 · 브랜드 의도 보존 · 기능/접근성 회귀 차단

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
    --viewports <목록>     --render 추가 가로 넘침 검사 (예: 320,768x1024, 기본 높이 800px)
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

참고: 점수는 '획일적 기본값 신호'이며 AI 생성 여부 판별기가 아닙니다(실험 기능, 독립 검증 전).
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

const VALUE_FLAGS = ['viewports', 'allow', 'disable', 'max-score', 'format', 'brand', 'profile', 'signature', 'forbidden', 'fail-on', 'scope', 'out'];
const KNOWN_FLAGS = new Set([...VALUE_FLAGS, 'render', 'help', 'version']);
function requireValues(flags) {
  const unknown = Object.keys(flags).filter((k) => !KNOWN_FLAGS.has(k));
  if (unknown.length) throw new Error(`알 수 없는 옵션: ${unknown.map((k) => '--' + k).join(', ')} (오타면 금지·서명 조건이 조용히 빠질 수 있어 중단합니다. --help 참고)`);
  for (const k of VALUE_FLAGS) {
    if (flags[k] === true || flags[k] === '') throw new Error(`--${k} 옵션에는 값이 필요합니다. 예: --${k}=<값>`);
  }
}

const isUrl = (v) => /^https?:\/\//i.test(String(v));

function readText(path, label) {
  try {
    return readFileSync(resolve(path), 'utf8');
  } catch (e) {
    throw new Error(`${label} 파일을 읽을 수 없습니다: ${path} (${e.code || e.message})`);
  }
}

function readJson(path, label) {
  let raw;
  const text = readText(path, label);
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (e) {
    throw new Error(`${label} JSON 형식이 올바르지 않습니다: ${path} (${e.message})`);
  }
  const check = (ok, key, expected) => {
    if (!ok) throw new Error(`${label} JSON 오류 (${path}) ${key}에 ${expected} 필요합니다.`);
  };
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const string = v => typeof v === 'string' && v.trim().length > 0;
  check(object(raw), '$', '객체가');
  if (label === '--profile') {
    const t = raw.tokens;
    check(object(t), 'tokens', '객체가');
    for (const key of ['fonts', 'text', 'bg', 'radii', 'gaps']) {
      check(Array.isArray(t[key]), 'tokens.' + key, '배열이');
      t[key].forEach((item, i) => {
        const field = `tokens.${key}[${i}]`;
        check(string(item?.v), field + '.v', '문자열이');
        check(Number.isFinite(item.n) && item.n > 0, field + '.n', '양수가');
      });
    }
    check(object(t.scale), 'tokens.scale', '객체가');
    for (const [tag, style] of Object.entries(t.scale)) {
      for (const key of ['size', 'weight', 'lh', 'ls'])
        check(string(style?.[key]), `tokens.scale.${tag}.${key}`, '문자열이');
    }
    return raw;
  }
  for (const key of ['name', 'brandName'])
    if (key in raw) check(string(raw[key]), key, '문자열이');
  if ('minSignatureCoverage' in raw) {
    const n = raw.minSignatureCoverage;
    check(Number.isFinite(n) && n >= 0 && n <= 1, 'minSignatureCoverage', '0~1 숫자가');
  }
  for (const key of ['geometry', 'typography', 'density', 'voiceAndOrnament', 'structuralConstraints', 'a11yAndFunctional', 'lockedColors'])
    if (key in raw) check(object(raw[key]), key, '객체가');
  if (raw.lockedColors) check(Object.values(raw.lockedColors).every(string), 'lockedColors', '문자열 값이');
  for (const key of ['signature', 'allowed', 'forbidden', 'forbiddenPatterns', 'typography.requiredFamilies',
    'voiceAndOrnament.hypeKeywords', 'a11yAndFunctional.requiredSemanticControls']) {
    const v = key.split('.').reduce((o, k) => o?.[k], raw);
    if (v !== undefined) check(Array.isArray(v) && v.every(string), key, '문자열 배열이');
  }
  return raw;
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
  const rawMax = flags['max-score'];
  const maxScore = rawMax !== undefined ? Number(rawMax) : null;
  if (maxScore !== null && (!/^\s*\d+(\.\d+)?\s*$/.test(String(rawMax)) || maxScore < 0 || maxScore > 100)) {
    console.error('오류: --max-score 는 0~100 사이의 숫자여야 합니다 (입력: ' + rawMax + ').');
    return 1;
  }
  const format = getFormat(flags);
  const cwd = process.cwd();

  const reports = files.map((file) => {
    const code = readText(file, '검사 대상');
    const { results, score } = analyze(code, allowed, disabled);
    return {
      file: relative(cwd, file) || file,
      score,
      verdict: verdict(score),
      ruleCount: results.length,
      repetition: repetition(code),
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
      const KIND = { class: '같은 클래스 묶음', structure: '같은 구조 반복', phrase: '같은 문구 시작' };
      for (const p of r.repetition) console.log(`   · 반복(점수 제외) ${KIND[p.kind]} ×${p.count} (L${p.lines.join(', L')}): ${p.sample}`);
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
  if (isUrl(beforePath) || isUrl(afterPath)) {
    console.error('오류: guard 는 URL을 지원하지 않습니다. 페이지를 HTML 파일로 저장해 파일 경로를 지정하세요.');
    return 1;
  }
  const before = readText(beforePath, 'before');
  const after = readText(afterPath, 'after');

  let brand = {
    name: 'project',
    signature: csv(flags.signature),
    allowed: csv(flags.allow),
    forbidden: csv(flags.forbidden),
  };
  let brandRules = undefined;
  let referenceTemplates = undefined;

  if (flags.brand) {
    const raw = readJson(flags.brand, '--brand');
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

  const brandProfile = flags.profile ? readJson(flags.profile, '--profile') : undefined;

  let policy = undefined;
  let beforeSnapshot = undefined;
  let afterSnapshot = undefined;
  let renderDetails = null;

  if (flags.render) {
    const [bAudit, aAudit] = await Promise.all([
      renderAudit(resolve(beforePath), { extraViewports: flags.viewports }),
      renderAudit(resolve(afterPath), { extraViewports: flags.viewports }),
    ]);
    renderDetails = { before: bAudit.details, after: aAudit.details };
    const activeChecks = [...AUDIT_TEST_IDS, ...Object.keys(bAudit.tests).filter(id => id.startsWith('width'))].filter(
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
  if (isUrl(target) && !flags.render) {
    console.error('오류: URL 대상은 --render 옵션이 필요합니다. 예: ai-tell profile https://example.com --render');
    return 1;
  }
  let profile;
  if (flags.render) {
    profile = await extractRenderedBrandProfile(target, { scope: flags.scope });
  } else {
    const code = readText(target, '프로필 대상');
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
    try {
      mkdirSync(dirname(resolve(flags.out)), { recursive: true });
      writeFileSync(resolve(flags.out), json + '\n', 'utf8');
    } catch (e) {
      console.error(`오류: --out 파일을 저장할 수 없습니다: ${flags.out} (${e.code || e.message})`);
      return 1;
    }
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
  requireValues(flags);
  const [cmd, ...rest] = positionals;
  if (flags.viewports !== undefined) {
    if (cmd !== 'guard' || !flags.render) throw new Error('--viewports는 guard --render에서만 사용할 수 있습니다.');
    flags.viewports = [...new Set(flags.viewports.split(',').map(v => v.trim()))].map(v => {
      const [width, height = 800] = v.split('x').map(Number);
      if (!/^\d+(x\d+)?$/.test(v) || width < 1 || width > 8192 || height < 1 || height > 8192)
        throw new Error('--viewports에는 1~8192 정수로 너비 또는 너비x높이를 입력하세요. 예: 320,768x1024');
      return { width, height };
    });
  }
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
