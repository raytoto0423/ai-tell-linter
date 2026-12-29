// 사람 제작 소형 HTML·인라인 CSS 대조군 자동 수집·정규화·분할 파이프라인 (Gemini 작성)
// 특징:
//  1) 생성형 AI 대중화 이전(ChatGPT 출시 2022-11-30 이전) 태그 또는 --before="2022-11-01" 커밋 고정 및 날짜 검증
//  2) 명시적 오픈소스 라이선스(MIT / CC0-1.0 / Apache-2.0 / BSD-3-Clause)가 확인된 저장소만 등록
//  3) 다중 파일 프로젝트의 로컬 <link rel="stylesheet">를 <style> 인라인으로 병합해 WebSim 단일 HTML과 형식 정합성 확보
//  4) WebSim 크기 분포(1.7KB~46.5KB) 필터 + 출처별 상한(cap) 층화 샘플링 + SHA-256 중복 제거 + dev/test 50:50 분할
//
// 사용법:
//  [목록 확인]       node benchmark/human-collect-Gemini.mjs --list
//  [로컬 폴더 처리]  node benchmark/human-collect-Gemini.mjs --local-root <클론폴더> --out benchmark/samples-human-Gemini
//  [원격 수집 실행]  node benchmark/human-collect-Gemini.mjs --fetch --work-dir <임시클론폴더> --out benchmark/samples-human-Gemini
//  * 주의: --fetch는 git clone으로 외부 파일을 내려받으므로 사용자가 직접 실행하거나 다운로드가 허용된 환경에서만 사용한다.

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from '../guard/rules.mjs';

export const AI_CUTOFF_ISO = '2022-11-30T00:00:00Z';
export const DEFAULT_BEFORE_DATE = '2022-11-01';

// 모든 항목은 공개 GitHub 저장소·명시적 오픈소스 라이선스·2022-11 이전 제작 시점이 확인된 후보만 포함
export const HUMAN_SOURCES = [
  {
    id: '50projects50days',
    repo: 'https://github.com/bradtraversy/50projects50days.git',
    webUrl: 'https://github.com/bradtraversy/50projects50days',
    license: 'MIT',
    category: 'vanilla-miniapp',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['.'],
    excludePatterns: [/^_project_starter_\//i, /node_modules/i],
    cap: 45,
    note: 'Brad Traversy & Florin Pop (2020-2021) 바닐라 HTML+CSS+JS 50개 소형 인터랙티브 앱. WebSim과 성격·크기 최근접.',
  },
  {
    id: 'mdn-css',
    repo: 'https://github.com/mdn/css-examples.git',
    webUrl: 'https://github.com/mdn/css-examples',
    license: 'CC0-1.0',
    category: 'css-layout',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['learn', 'flexbox', 'grid', 'tools', 'editable-samples'],
    excludePatterns: [/node_modules/i, /-start\.html$/i, /unfinished/i],
    cap: 35,
    note: 'MDN 공식 CSS 예제(CC0). 인라인 <style> 단일 HTML 다수 포함.',
  },
  {
    id: 'mdn-dom',
    repo: 'https://github.com/mdn/dom-examples.git',
    webUrl: 'https://github.com/mdn/dom-examples',
    license: 'CC0-1.0',
    category: 'vanilla-miniapp',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['.'],
    excludePatterns: [/node_modules/i],
    cap: 25,
    note: 'MDN 공식 DOM/웹 API 소형 인터랙티브 페이지(CC0).',
  },
  {
    id: 'mdn-learning',
    repo: 'https://github.com/mdn/learning-area.git',
    webUrl: 'https://github.com/mdn/learning-area',
    license: 'CC0-1.0',
    category: 'css-layout',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['css'],
    excludePatterns: [/node_modules/i, /-start\.html$/i, /marking-guide/i],
    cap: 25,
    note: 'MDN Learning Area CSS 완결형 페이지 예제(CC0).',
  },
  {
    id: 'chrome-samples',
    repo: 'https://github.com/GoogleChrome/samples.git',
    webUrl: 'https://github.com/GoogleChrome/samples',
    license: 'Apache-2.0',
    category: 'vanilla-miniapp',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['.'],
    excludePatterns: [/node_modules/i, /^_includes\//i, /^_layouts\//i],
    cap: 25,
    note: 'Google Chrome 팀 웹 API 데모(Apache-2.0, 2014~2022). 스타일 포함 완결 페이지 선별.',
  },
  {
    id: 'bulma-templates',
    repo: 'https://github.com/BulmaTemplates/bulma-templates.git',
    webUrl: 'https://github.com/BulmaTemplates/bulma-templates',
    license: 'MIT',
    category: 'framework-ui',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['templates'],
    excludePatterns: [/node_modules/i],
    cap: 24,
    note: 'Bulma CSS 커뮤니티 실전 페이지 템플릿 ~24종(Admin, Blog, Hero, Kanban, Landing, Login 등, MIT).',
  },
  {
    id: 'adminlte-320',
    repo: 'https://github.com/ColorlibHQ/AdminLTE.git',
    webUrl: 'https://github.com/ColorlibHQ/AdminLTE/tree/v3.2.0',
    license: 'MIT',
    category: 'framework-ui',
    pinType: 'tag',
    pin: 'v3.2.0',
    includeDirs: ['pages'],
    excludePatterns: [/node_modules/i, /^docs\//i],
    cap: 15,
    note: 'AdminLTE v3.2.0 (2022-02-07 고정 태그, MIT). 단일 키트 편중 방지를 위해 15개 상한 적용.',
  },
  {
    id: 'semantic-ui-241',
    repo: 'https://github.com/Semantic-Org/Semantic-UI.git',
    webUrl: 'https://github.com/Semantic-Org/Semantic-UI/tree/2.4.1/examples',
    license: 'MIT',
    category: 'framework-ui',
    pinType: 'tag',
    pin: '2.4.1',
    includeDirs: ['examples'],
    excludePatterns: [/node_modules/i, /^examples\/assets\//i],
    cap: 12,
    note: 'Semantic UI 2.4.1 (2018-10-13 고정 태그, MIT). 인라인 <style> 포함 완결형 레이아웃.',
  },
  {
    id: 'pure-css',
    repo: 'https://github.com/pure-css/pure.git',
    webUrl: 'https://github.com/pure-css/pure',
    license: 'BSD-3-Clause',
    category: 'css-layout',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['site/static/layouts'],
    excludePatterns: [/node_modules/i],
    cap: 8,
    note: 'Yahoo Pure CSS 반응형 레이아웃(Side Menu, Gallery, Blog, Pricing, Landing 등, BSD).',
  },
  {
    id: 'tailwind-starter-kit',
    repo: 'https://github.com/creativetimofficial/tailwind-starter-kit.git',
    webUrl: 'https://github.com/creativetimofficial/tailwind-starter-kit',
    license: 'MIT',
    category: 'tailwind-human',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['Landing Page/html-landing-page', 'Login Page/html-login-page', 'Profile Page/html-profile-page', 'Dashboard Page/html-dashboard-page', '.'],
    excludePatterns: [/node_modules/i, /react|vue|angular/i],
    cap: 6,
    note: 'Creative Tim 2019-2021 인간 제작 Tailwind HTML 페이지(Hard Negative 대조군, MIT).',
  },
  {
    id: 'tailwindtoolbox-landing',
    repo: 'https://github.com/tailwindtoolbox/Landing-Page.git',
    webUrl: 'https://github.com/tailwindtoolbox/Landing-Page',
    license: 'MIT',
    category: 'tailwind-human',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['.'],
    excludePatterns: [/node_modules/i],
    cap: 2,
    note: 'Tailwind Toolbox 2019-2021 인간 제작 Tailwind 랜딩페이지(Hard Negative, MIT).',
  },
  {
    id: 'tailwindtoolbox-admin',
    repo: 'https://github.com/tailwindtoolbox/Admin-Template.git',
    webUrl: 'https://github.com/tailwindtoolbox/Admin-Template',
    license: 'MIT',
    category: 'tailwind-human',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['.'],
    excludePatterns: [/node_modules/i],
    cap: 2,
    note: 'Tailwind Toolbox 2018-2019 인간 제작 Tailwind 대시보드(Hard Negative, MIT).',
  },
  {
    id: 'tailwindtoolbox-minimal-blog',
    repo: 'https://github.com/tailwindtoolbox/Minimal-Blog.git',
    webUrl: 'https://github.com/tailwindtoolbox/Minimal-Blog',
    license: 'MIT',
    category: 'tailwind-human',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['.'],
    excludePatterns: [/node_modules/i],
    cap: 2,
    note: 'Tailwind Toolbox 2018-2019 인간 제작 Tailwind 블로그(Hard Negative, MIT).',
  },
  {
    id: 'tailwindtoolbox-app-landing',
    repo: 'https://github.com/tailwindtoolbox/App-Landing-Page.git',
    webUrl: 'https://github.com/tailwindtoolbox/App-Landing-Page',
    license: 'MIT',
    category: 'tailwind-human',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['.'],
    excludePatterns: [/node_modules/i],
    cap: 2,
    note: 'Tailwind Toolbox 2018-2019 인간 제작 Tailwind 앱 랜딩(Hard Negative, MIT).',
  },
  {
    id: 'tailwindtoolbox-nordic-store',
    repo: 'https://github.com/tailwindtoolbox/Nordic-Store.git',
    webUrl: 'https://github.com/tailwindtoolbox/Nordic-Store',
    license: 'MIT',
    category: 'tailwind-human',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['.'],
    excludePatterns: [/node_modules/i],
    cap: 2,
    note: 'Tailwind Toolbox 2019-2021 인간 제작 Tailwind 스토어(Hard Negative, MIT).',
  },
  {
    id: 'tailwindtoolbox-help-article',
    repo: 'https://github.com/tailwindtoolbox/Help-Article.git',
    webUrl: 'https://github.com/tailwindtoolbox/Help-Article',
    license: 'MIT',
    category: 'tailwind-human',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['.'],
    excludePatterns: [/node_modules/i],
    cap: 2,
    note: 'Tailwind Toolbox 2018-2019 인간 제작 Tailwind 문서 페이지(Hard Negative, MIT).',
  },
  {
    id: 'startbootstrap-agency',
    repo: 'https://github.com/StartBootstrap/startbootstrap-agency.git',
    webUrl: 'https://github.com/StartBootstrap/startbootstrap-agency',
    license: 'MIT',
    category: 'landing-template',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['dist', '.'],
    excludePatterns: [/node_modules/i, /^src\//i],
    cap: 2,
    note: 'Start Bootstrap Agency 인간 제작 원페이지 랜딩(MIT).',
  },
  {
    id: 'startbootstrap-freelancer',
    repo: 'https://github.com/StartBootstrap/startbootstrap-freelancer.git',
    webUrl: 'https://github.com/StartBootstrap/startbootstrap-freelancer',
    license: 'MIT',
    category: 'landing-template',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['dist', '.'],
    excludePatterns: [/node_modules/i, /^src\//i],
    cap: 2,
    note: 'Start Bootstrap Freelancer 인간 제작 포트폴리오(MIT).',
  },
  {
    id: 'startbootstrap-creative',
    repo: 'https://github.com/StartBootstrap/startbootstrap-creative.git',
    webUrl: 'https://github.com/StartBootstrap/startbootstrap-creative',
    license: 'MIT',
    category: 'landing-template',
    pinType: 'before',
    pin: DEFAULT_BEFORE_DATE,
    includeDirs: ['dist', '.'],
    excludePatterns: [/node_modules/i, /^src\//i],
    cap: 2,
    note: 'Start Bootstrap Creative 인간 제작 랜딩(MIT).',
  },
];

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
export const digestHtml = (html) => sha256(html.trim().replaceAll('\r\n', '\n'));

function walkHtmlFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkHtmlFiles(full, out);
    else if (entry.isFile() && /\.html?$/i.test(extname(entry.name))) out.push(full);
  }
  return out;
}

/**
 * 로컬 상대경로 <link rel="stylesheet" href="..."> 태그를 읽어 인라인 <style>로 병합한다.
 * 저장소 루트 바깥으로 탈출하는 경로(path traversal)와 100KB 초과 번들 CSS는 건너뛴다.
 */
export function inlineLocalCss(html, htmlPath, repoRoot, maxCssBytes = 100_000) {
  const htmlDir = dirname(resolve(htmlPath));
  const rootResolved = resolve(repoRoot);
  const inlined = [];
  const linkRe = /<link\b[^>]*>/gi;

  const transformed = html.replace(linkRe, (tag) => {
    if (!/\brel\s*=\s*["']?stylesheet["']?/i.test(tag)) return tag;
    const hrefMatch = tag.match(/\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const rawHref = hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3];
    if (!rawHref) return tag;
    if (/^(?:https?:|\/\/|data:|mailto:|javascript:)/i.test(rawHref)) return tag;

    const cleanHref = rawHref.split(/[?#]/)[0];
    if (!cleanHref.toLowerCase().endsWith('.css')) return tag;

    const cssPath = cleanHref.startsWith('/')
      ? resolve(rootResolved, cleanHref.slice(1))
      : resolve(htmlDir, cleanHref);

    if (!cssPath.startsWith(rootResolved + sep) && cssPath !== rootResolved) return tag;
    if (!existsSync(cssPath)) return tag;

    const st = statSync(cssPath);
    if (!st.isFile() || st.size === 0 || st.size > maxCssBytes) return tag;

    const css = readFileSync(cssPath, 'utf8');
    const relCss = relative(rootResolved, cssPath).replaceAll('\\', '/');
    inlined.push({ href: rawHref, path: relCss, bytes: css.length });
    return `<style>\n${css}\n</style>`;
  });

  return { html: transformed, inlined };
}

/**
 * 완결형 소형 페이지 여부 및 스타일 보유 여부를 검사한다.
 * - Hugo/Jekyll 등 미컴파일 템플릿 구문 제외
 * - WebSim dev 분포(1.7KB~46.5KB)에 맞춘 크기 범위 적용
 */
export function isEligibleHumanPage(html, { minBytes = 1500, maxBytes = 50000 } = {}) {
  const bytes = Buffer.byteLength(html, 'utf8');
  if (bytes < minBytes || bytes > maxBytes) return { ok: false, reason: 'size' };
  if (!/<(?:!doctype\s+html|html\b|body\b)/i.test(html)) return { ok: false, reason: 'not-full-page' };
  if (/\{\{[<%\-]|\{%\s*(?:include|extends|block|for|if)\b/.test(html)) return { ok: false, reason: 'uncompiled-template' };

  const hasInlineStyleTag = /<style\b[^>]*>[\s\S]{30,}?<\/style>/i.test(html);
  const hasInlineStyleAttr = /\bstyle\s*=\s*["'][^"']{10,}["']/i.test(html);
  const hasFrameworkClass = /\bclass\s*=\s*["'][^"']*\b(?:container|grid|flex|btn|card|hero|navbar|columns?|row|col-|bg-|text-|px-|py-|ui\s+)\b/i.test(html);
  if (!hasInlineStyleTag && !hasInlineStyleAttr && !hasFrameworkClass) {
    return { ok: false, reason: 'no-style' };
  }
  return { ok: true, bytes };
}

function runGit(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function fetchAndPinRepo(source, workDir) {
  const repoDir = join(workDir, source.id);
  if (!existsSync(repoDir)) {
    if (source.pinType === 'tag') {
      runGit(['clone', '--depth', '1', '--branch', source.pin, source.repo, repoDir], workDir);
    } else {
      // --before 커밋 탐색을 위해 blobless clone으로 히스토리만 가볍게 가져옴
      runGit(['clone', '--filter=blob:none', '--no-checkout', source.repo, repoDir], workDir);
      const sha = runGit(['rev-list', '-n', '1', `--before=${source.pin}`, 'HEAD'], repoDir);
      if (!sha) throw new Error(`[${source.id}] ${source.pin} 이전 커밋을 찾을 수 없음`);
      runGit(['checkout', sha], repoDir);
    }
  }
  const commitSha = runGit(['rev-parse', 'HEAD'], repoDir);
  const commitDate = runGit(['show', '-s', '--format=%cI', 'HEAD'], repoDir);
  if (new Date(commitDate) >= new Date(AI_CUTOFF_ISO)) {
    throw new Error(`[${source.id}] 커밋 시점(${commitDate})이 AI 기준선(${AI_CUTOFF_ISO}) 이후입니다.`);
  }
  return { repoDir, commitSha, commitDate };
}

function readGitProvenanceIfAvailable(repoDir) {
  if (!existsSync(join(repoDir, '.git'))) return { commitSha: null, commitDate: null };
  try {
    const commitSha = runGit(['rev-parse', 'HEAD'], repoDir);
    const commitDate = runGit(['show', '-s', '--format=%cI', 'HEAD'], repoDir);
    return { commitSha, commitDate };
  } catch {
    return { commitSha: null, commitDate: null };
  }
}

export function collectFromLocalRoot({
  localRoot,
  outDir,
  seed = 'human-v1',
  minBytes = 1500,
  maxBytes = 50000,
  sources = HUMAN_SOURCES,
  provenanceMap = new Map(),
}) {
  const seen = new Set();
  const pickedAll = [];
  const rejectedStats = { size: 0, 'not-full-page': 0, 'uncompiled-template': 0, 'no-style': 0, duplicate: 0, missingSource: 0 };

  for (const src of sources) {
    const repoDir = join(localRoot, src.id);
    if (!existsSync(repoDir)) {
      rejectedStats.missingSource++;
      continue;
    }

    const prov = provenanceMap.get(src.id) ?? readGitProvenanceIfAvailable(repoDir);
    if (prov.commitDate && new Date(prov.commitDate) >= new Date(AI_CUTOFF_ISO)) {
      throw new Error(`[${src.id}] 로컬 저장소 커밋(${prov.commitDate})이 ${AI_CUTOFF_ISO} 이후입니다.`);
    }

    const candidatePaths = new Set();
    for (const relDir of src.includeDirs) {
      for (const f of walkHtmlFiles(join(repoDir, relDir))) candidatePaths.add(f);
    }

    const candidates = [];
    for (const absPath of candidatePaths) {
      const relPath = relative(repoDir, absPath).replaceAll('\\', '/');
      if (src.excludePatterns?.some((re) => re.test(relPath))) continue;

      const rawHtml = readFileSync(absPath, 'utf8');
      const { html, inlined } = inlineLocalCss(rawHtml, absPath, repoDir);
      const check = isEligibleHumanPage(html, { minBytes, maxBytes });
      if (!check.ok) {
        rejectedStats[check.reason] = (rejectedStats[check.reason] ?? 0) + 1;
        continue;
      }

      const id = digestHtml(html);
      if (seen.has(id)) {
        rejectedStats.duplicate++;
        continue;
      }
      seen.add(id);

      const key = sha256(`${seed}:${src.id}:${id}`);
      candidates.push({
        key,
        id,
        html,
        bytes: check.bytes,
        sourceId: src.id,
        repo: src.webUrl,
        license: src.license,
        category: src.category,
        origPath: relPath,
        inlinedCssFiles: inlined.map((x) => x.path),
        inlinedCssCount: inlined.length,
        inlinedCssBytes: inlined.reduce((s, x) => s + x.bytes, 0),
        commitSha: prov.commitSha,
        commitDate: prov.commitDate,
      });
    }

    candidates.sort((a, b) => (a.key < b.key ? -1 : 1));
    const capped = candidates.slice(0, src.cap);
    // 출처별 층화 50:50 분할 (짝수 인덱스 dev, 홀수 인덱스 test)
    capped.forEach((item, idx) => {
      item.split = idx % 2 === 0 ? 'dev' : 'test';
      pickedAll.push(item);
    });
  }

  mkdirSync(join(outDir, 'dev'), { recursive: true });
  mkdirSync(join(outDir, 'test'), { recursive: true });

  const rows = [];
  const devSamples = [];
  const testSamples = [];

  pickedAll.forEach((item, i) => {
    const fileName = `hm-${String(i).padStart(3, '0')}-${item.sourceId}-${item.id.slice(0, 8)}.html`;
    const relOut = `${item.split}/${fileName}`;
    writeFileSync(join(outDir, relOut), item.html, 'utf8');
    const a = analyze(item.html);

    const row = {
      id: `human-${item.sourceId}-${item.id.slice(0, 8)}`,
      file: relOut,
      label: 'human',
      split: item.split,
      source: item.sourceId,
      repo: item.repo,
      license: item.license,
      category: item.category,
      origPath: item.origPath,
      commitSha: item.commitSha,
      commitDate: item.commitDate,
      inlinedCssFiles: item.inlinedCssFiles,
      inlinedCssCount: item.inlinedCssCount,
      inlinedCssBytes: item.inlinedCssBytes,
      bytes: item.bytes,
      sha256: item.id,
      score: a.score,
      rules: a.results.map((r) => r.rule.id),
    };
    rows.push(row);

    const manifestEntry = {
      id: row.id,
      file: relOut,
      label: 'human',
      source: `${item.sourceId} (${item.license})`,
      split: item.split,
      repo: item.repo,
      origPath: item.origPath,
      commitDate: item.commitDate,
    };
    if (item.split === 'dev') devSamples.push(manifestEntry);
    else testSamples.push(manifestEntry);
  });

  writeFileSync(join(outDir, 'index.json'), JSON.stringify({ seed, cutoff: AI_CUTOFF_ISO, count: rows.length, rejectedStats, rows }, null, 2));
  writeFileSync(join(outDir, 'manifest-human-dev.json'), JSON.stringify({ note: 'Pre-AI human control dev split (Gemini collector)', samples: devSamples }, null, 2));
  writeFileSync(join(outDir, 'manifest-human-test.json'), JSON.stringify({ note: 'Pre-AI human control test split (Gemini collector, holdout)', samples: testSamples }, null, 2));

  const sortedBytes = rows.map((r) => r.bytes).sort((a, b) => a - b);
  const medianBytes = sortedBytes.length ? sortedBytes[sortedBytes.length >> 1] : 0;
  const byCategory = {};
  const ruleCount = {};
  for (const r of rows) {
    byCategory[r.category] = (byCategory[r.category] ?? 0) + 1;
    for (const rid of r.rules) ruleCount[rid] = (ruleCount[rid] ?? 0) + 1;
  }

  return {
    saved: rows.length,
    devCount: devSamples.length,
    testCount: testSamples.length,
    outDir,
    medianBytes,
    scoreGt30: rows.filter((r) => r.score > 30).length,
    scoreGt0: rows.filter((r) => r.score > 0).length,
    byCategory,
    ruleCount,
    rejectedStats,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
  };

  if (args.includes('--list')) {
    const summary = HUMAN_SOURCES.map(({ id, webUrl, license, category, pinType, pin, cap }) => ({
      id, webUrl, license, category, pin: `${pinType}:${pin}`, cap,
    }));
    const totalCap = summary.reduce((s, x) => s + x.cap, 0);
    console.log(JSON.stringify({ sourceCount: summary.length, totalCap, aiCutoff: AI_CUTOFF_ISO, sources: summary }, null, 2));
    process.exit(0);
  }

  const outDir = resolve(opt('--out') ?? fileURLToPath(new URL('./samples-human-Gemini', import.meta.url)));
  const seed = opt('--seed') ?? 'human-v1';
  const minBytes = Number(opt('--min-bytes') ?? 1500);
  const maxBytes = Number(opt('--max-bytes') ?? 50000);

  let localRoot = opt('--local-root') ? resolve(opt('--local-root')) : null;
  const provenanceMap = new Map();

  if (args.includes('--fetch')) {
    const workDir = resolve(opt('--work-dir') ?? join(outDir, '_repos'));
    mkdirSync(workDir, { recursive: true });
    for (const src of HUMAN_SOURCES) {
      const { commitSha, commitDate } = fetchAndPinRepo(src, workDir);
      provenanceMap.set(src.id, { commitSha, commitDate });
    }
    localRoot = workDir;
  }

  if (!localRoot) {
    console.error('사용법: node benchmark/human-collect-Gemini.mjs --list | --local-root <DIR> [--out DIR] | --fetch [--work-dir DIR] [--out DIR]');
    process.exit(1);
  }

  const result = collectFromLocalRoot({ localRoot, outDir, seed, minBytes, maxBytes, provenanceMap });
  console.log(JSON.stringify(result, null, 2));
}
