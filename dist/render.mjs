// 실제 렌더링·기능 회귀 측정기. HTML 파일 또는 URL을 모바일/PC 크기로 열어
// (1) 계산된 스타일 특징 및 브랜드 토큰 (2) 동작·접근성 테스트 결과 (3) 보호 대상 로직 지문을 뽑아
// guard.ts 의 Snapshot 형식으로 돌려준다.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const VIEWPORTS = { mobile: { width: 390, height: 800 }, desktop: { width: 1280, height: 800 } };
const AUDIT_VIEWPORTS = {
  mobile: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1280, height: 800 } },
};

let cachedChromium = null;

function toRequireRoot(p) {
  if (!p) return null;
  const abs = resolve(p);
  try {
    if (existsSync(abs) && statSync(abs).isDirectory()) return resolve(abs, 'package.json');
  } catch {}
  return abs;
}

async function loadChromium() {
  if (cachedChromium) return cachedChromium;
  for (const pkg of ['playwright-core', 'playwright']) {
    try {
      const mod = await import(pkg);
      if (mod?.chromium) { cachedChromium = mod.chromium; return cachedChromium; }
    } catch {}
  }
  const probeRoots = [
    toRequireRoot(process.env.AI_TELL_PLAYWRIGHT_PKG),
    resolve(process.cwd(), 'package.json'),
    ...(process.env.NODE_PATH ? process.env.NODE_PATH.split(process.platform === 'win32' ? ';' : ':').filter(Boolean).map((p) => resolve(p, 'package.json')) : []),
  ].filter(Boolean);
  for (const pkgPath of probeRoots) {
    try {
      const req = createRequire(pkgPath);
      for (const pkg of ['playwright-core', 'playwright']) {
        try {
          const pw = req(pkg);
          if (pw?.chromium) { cachedChromium = pw.chromium; return cachedChromium; }
        } catch {}
      }
    } catch {}
  }
  throw new Error(
    'Playwright가 설치되어 있지 않습니다. 브라우저 렌더링 검증을 사용하려면 `npm install -D playwright-core` 후 `npx playwright-core install chromium`을 실행하거나 AI_TELL_PLAYWRIGHT_PKG 환경변수를 설정하세요.'
  );
}

export async function hasPlaywright() {
  try {
    await loadChromium();
    return true;
  } catch {
    return false;
  }
}

async function launch() {
  const chromium = await loadChromium();
  let last;
  for (const opts of [{ channel: 'chrome', headless: true }, { channel: 'msedge', headless: true }, { headless: true }]) {
    try { return await chromium.launch(opts); } catch (e) { last = e; }
  }
  throw last;
}

function toTargetUrl(target) {
  if (/^https?:\/\//i.test(target) || target.startsWith('file://')) return target;
  return pathToFileURL(resolve(target)).href;
}

/** 페이지 안에서 실행: 계산된 스타일을 범주형 값으로 바꾼다. */
function pageStyle() {
  const q = (s) => document.querySelector(s);
  const cs = (el) => (el ? getComputedStyle(el) : null);
  const body = cs(document.body), h1 = cs(q('h1')), btn = cs(q('button, [role=button]'));
  const fam = (h1?.fontFamily || body.fontFamily).toLowerCase();
  const font = /mono|consolas/.test(fam) ? 'mono' : /inter/.test(fam.split(',')[0]) ? 'inter' : /(^|[ ,"'])serif|georgia|garamond|times/.test(fam.replace(/sans-serif/g, '')) ? 'serif' : 'sans';
  const r = parseFloat(btn?.borderTopLeftRadius || '0');
  const radius = r >= 999 ? 'pill' : r >= 12 ? 'round' : r > 2 ? 'soft' : 'sharp';
  const grid = [...document.querySelectorAll('*')].map((e) => getComputedStyle(e)).find((s) => s.display === 'grid');
  const cols = grid ? grid.gridTemplateColumns.split(' ').length : 0;
  const layout = cols === 3 ? 'grid3' : q('table') ? 'table' : (h1?.textAlign === 'center') ? 'center' : 'split';
  const pad = parseFloat(cs(q('main, section, article') || document.body).paddingTop);
  const density = pad >= 64 ? 'airy' : 'dense';
  const all = [...document.querySelectorAll('*')].map((e) => getComputedStyle(e));
  const surface = all.some((s) => s.backdropFilter && s.backdropFilter !== 'none') ? 'glass'
    : all.some((s) => /gradient/.test(s.backgroundImage)) ? 'gradient'
    : all.some((s) => s.boxShadow && s.boxShadow !== 'none') ? 'shadow' : 'flat';
  return { font, layout, radius, density, surface };
}

/** 페이지 안에서 실행: 렌더링된 브랜드 토큰(글꼴·색·둥글기·간격·스케일)을 최빈값으로 뽑는다. */
function pageBrandTokens() {
  const top = (m, limit = 5) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([v, n]) => ({ v, n }));
  const inc = (m, k) => { if (k) m.set(k, (m.get(k) || 0) + 1); };
  const fonts = new Map(), text = new Map(), bg = new Map(), radii = new Map(), gaps = new Map();
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const cache = new Map();
  // rgb/rgba/oklch/lab/color(display-p3) 등 어떤 CSS 색이든 sRGB [r,g,b,a]로 정규화(캔버스 픽셀 이용)
  const parse = (c) => {
    if (!c) return null;
    if (cache.has(c)) return cache.get(c);
    let out = null;
    const m = c.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
    if (m) {
      let a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      out = [Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3]), a];
    } else if (cx && c !== 'transparent') {
      cx.clearRect(0, 0, 1, 1);
      cx.fillStyle = '#000';
      cx.fillStyle = c;
      cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data;
      out = [d[0], d[1], d[2], d[3] / 255];
    } else if (c === 'transparent') out = [0, 0, 0, 0];
    cache.set(c, out);
    return out;
  };
  const normRgb = (c) => {
    const p = parse(c);
    return p && p[3] > 0 ? `rgb(${p[0]}, ${p[1]}, ${p[2]})` : null;
  };
  const isOpaque = (c) => { const p = parse(c); return !!p && p[3] >= 0.9; };
  const firstFam = (f) => (f || '').split(',')[0].trim().replace(/^["']|["']$/g, '');

  for (const el of [document.documentElement, ...document.querySelectorAll('body, body *')]) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const isRoot = el === document.documentElement;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none') continue;
    if (isOpaque(s.backgroundColor)) {
      const bc = normRgb(s.backgroundColor);
      // 면적 가중: 큰 배경(html/body/섹션)이 작은 버튼 색보다 우선
      if (bc) bg.set(bc, (bg.get(bc) || 0) + 1 + Math.floor((r.width * r.height) / 40000));
    }
    if (isRoot) continue;
    const fam = firstFam(s.fontFamily);
    if (fam) inc(fonts, fam);
    const tc = normRgb(s.color);
    if (tc) inc(text, tc);
    const rad = parseFloat(s.borderTopLeftRadius || '0');
    if (rad > 0) inc(radii, `${+rad.toFixed(2)}px`);
    for (const g of [s.rowGap, s.columnGap]) {
      const gv = parseFloat(g || '0');
      if (gv > 0 && Number.isFinite(gv)) inc(gaps, `${+gv.toFixed(2)}px`);
    }
  }
  const scale = {};
  for (const tag of ['h1', 'h2', 'p', 'a']) {
    const el = [...document.querySelectorAll(tag)].find((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
    });
    if (!el) continue;
    const s = getComputedStyle(el);
    scale[tag] = { size: s.fontSize, weight: s.fontWeight, lh: s.lineHeight, ls: s.letterSpacing };
  }
  const topFonts = top(fonts), topText = top(text), topBg = top(bg), topRadii = top(radii), topGaps = top(gaps);
  const style = {};
  if (topFonts[0]) style['font.primary'] = topFonts[0].v;
  if (topText[0]) style['color.text'] = topText[0].v;
  if (topBg[0]) style['color.bg'] = topBg[0].v;
  style['radius.px'] = topRadii[0]?.v ?? '0px';
  if (topGaps[0]) style['gap'] = topGaps[0].v;
  for (const [el, sc] of Object.entries(scale)) {
    style[`${el}.size`] = sc.size;
    style[`${el}.weight`] = sc.weight;
  }
  return {
    tokens: { fonts: topFonts, text: topText, bg: topBg, radii: topRadii, gaps: topGaps, scale },
    style,
  };
}

/** 보호 대상(이벤트 속성·id·href·form action·type)을 정규화한 문자열 → 해시. 스타일(class/style)은 제외. */
function pageLogic() {
  const rows = [];
  for (const el of document.querySelectorAll('*')) {
    const a = [...el.attributes].filter((x) => /^on/.test(x.name) || ['id', 'href', 'action', 'type', 'name', 'data-testid'].includes(x.name) || /^aria-/.test(x.name))
      .map((x) => `${x.name}=${x.value}`).sort();
    if (a.length) rows.push(`${el.tagName.toLowerCase()}[${a.join(';')}]`);
  }
  return rows.sort().join('\n');
}

/**
 * 픽스처 전용 회귀 측정기 (render.test.ts 하위 호환 유지).
 * @param file 열 HTML 파일의 절대 경로
 * @returns { style, logicDigest, tests, logicText } — style 은 PC 화면 기준
 */
export async function renderSnapshot(file) {
  const browser = await launch();
  const tests = {}; let style = {}, logic = '';
  try {
    for (const [vp, size] of Object.entries(VIEWPORTS)) {
      const ctx = await browser.newContext({ viewport: size });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(toTargetUrl(file));
      if (vp === 'desktop') { style = await page.evaluate(pageStyle); logic = await page.evaluate(pageLogic); }
      tests[`${vp}.overflow`] = (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1 ? 'pass' : 'fail';
      const visible = await page.evaluate(() => {
        const b = document.querySelector('#buy'); if (!b) return false;
        const r = b.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden') return false;
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return b.contains(top);
      });
      tests[`${vp}.visible`] = visible ? 'pass' : 'fail';
      try { await page.click('#buy', { timeout: 1500 }); tests[`${vp}.buy`] = (await page.textContent('#count')).trim() === '1' && !errors.length ? 'pass' : 'fail'; }
      catch { tests[`${vp}.buy`] = 'fail'; }
      if (vp === 'desktop') {
        await page.reload();
        try {
          await page.focus('body');
          for (let i = 0; i < 6; i++) {
            await page.keyboard.press('Tab');
            if (await page.evaluate(() => document.activeElement?.id === 'buy')) break;
          }
          await page.keyboard.press('Enter');
          tests['desktop.keyboard'] = (await page.textContent('#count')).trim() === '1' ? 'pass' : 'fail';
        } catch { tests['desktop.keyboard'] = 'fail'; }
      }
      await ctx.close();
    }
  } finally { await browser.close(); }
  return { style, logicDigest: createHash('sha256').update(logic).digest('hex'), tests, logicText: logic };
}
export const TEST_IDS = ['mobile.buy', 'mobile.overflow', 'mobile.visible', 'desktop.buy', 'desktop.overflow', 'desktop.visible', 'desktop.keyboard'];

/**
 * 범용 페이지 렌더링·접근성·브랜드 토큰 감사기 (임의의 로컬 HTML 파일 또는 URL 지원).
 * - 모바일(375x812)·PC(1280x800) 가로 넘침, JS 런타임 에러, 주 CTA 터치 타겟(>=24px) 및 가림 여부,
 *   PC 키보드 Tab 탐색(outline/box-shadow/border/bg/underline 변화를 모두 포커스 표시로 인정)을 측정한다.
 */
export async function renderAudit(target, opts = {}) {
  const timeout = opts.timeout ?? 25000;
  const widths = opts.extraWidths ?? [];
  if (!Array.isArray(widths) || widths.some(w => !Number.isInteger(w) || w < 1 || w > 8192))
    throw new RangeError('extraWidths must contain integer widths from 1 to 8192');
  const viewports = { ...AUDIT_VIEWPORTS };
  for (const width of widths) viewports['width' + width] = { viewport: { width, height: 800 } };
  const extra = opts.extraViewports ?? [];
  const valid = n => Number.isInteger(n) && n >= 1 && n <= 8192;
  if (!Array.isArray(extra) || extra.some(v => !valid(v?.width) || !valid(v?.height)))
    throw new RangeError('extraViewports requires integer width and height from 1 to 8192');
  for (const { width, height } of extra) {
    const key = 'width' + width + (height === 800 ? '' : 'x' + height);
    viewports[key] = { viewport: { width, height } };
  }
  const maxTabs = opts.maxTabs ?? 15;
  const url = toTargetUrl(target);
  const browser = await launch();
  const tests = {};
  const details = {};
  let style = {};
  let brandTokens = null;
  let logic = '';

  try {
    for (const [vp, ctxOpts] of Object.entries(viewports)) {
      const ctx = await browser.newContext(ctxOpts);
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      let navErr = null, resp = null;
      try { resp = await page.goto(url, { waitUntil: 'load', timeout }); }
      catch (e) { if (e?.name !== 'TimeoutError') navErr = e; }
      const finalUrl = page.url();
      if (navErr || finalUrl.startsWith('chrome-error:') || (resp && resp.status() >= 400)) {
        await ctx.close().catch(() => {});
        const why = navErr ? String(navErr.message || navErr).split('\n')[0] : resp && resp.status() >= 400 ? `HTTP ${resp.status()}` : 'browser error page';
        throw new Error(`renderAudit: failed to load ${target} (${why})`);
      }
      await page.waitForTimeout(opts.waitMs ?? 300);

      const targetW = ctxOpts.viewport.width;
      const overflowPx = await page.evaluate(
        (vw) => Math.max(0, document.documentElement.scrollWidth - vw, document.documentElement.scrollWidth - innerWidth),
        targetW
      );
      tests[`${vp}.overflow`] = overflowPx <= 1 ? 'pass' : 'fail';
      tests[`${vp}.noErrors`] = errors.length === 0 ? 'pass' : 'fail';
      details[vp] = { overflowPx, errors };

      if (vp === 'mobile') {
        const cta = await page.evaluate(() => {
          const vis = (e) => {
            const r = e.getBoundingClientRect();
            const s = getComputedStyle(e);
            return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
          };
          const isSkip = (e) => {
            const r = e.getBoundingClientRect();
            const t = (e.innerText || e.getAttribute('aria-label') || '').trim();
            return r.width <= 2 || r.height <= 2 || /^(skip|바로가기|본문 바로)/i.test(t);
          };
          const all = [...document.querySelectorAll('button, a[href], input[type=submit], [role=button]')].filter(vis);
          const controls = all.filter((e) => !isSkip(e));
          if (!controls.length && all.length) return { found: false };
          if (!controls.length) return { found: false };
          const primary = controls.find((e) => !e.closest('nav, [role=navigation]')) || controls[0];
          primary.scrollIntoView({ block: 'center', inline: 'center' });
          const r = primary.getBoundingClientRect();
          const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          const hit = !!top && (primary === top || primary.contains(top) || top.contains(primary));
          return {
            found: true,
            label: (primary.innerText || primary.getAttribute('aria-label') || primary.tagName).trim().slice(0, 40),
            w: Math.round(r.width),
            h: Math.round(r.height),
            hit,
            ok: r.width >= 24 && r.height >= 24 && hit,
          };
        });
        details.mobile.cta = cta;
        tests['mobile.cta.touch'] = !cta.found ? 'skipped' : cta.ok ? 'pass' : 'fail';
      }

      if (vp === 'desktop') {
        const axesStyle = await page.evaluate(pageStyle);
        const bt = await page.evaluate(pageBrandTokens);
        brandTokens = bt.tokens;
        style = { ...axesStyle, ...bt.style };
        logic = await page.evaluate(pageLogic);

        // 키보드 Tab 탐색 + 포커스 표시(outline/box-shadow/border/bg/text-decoration 변화 모두 감지)
        const kb = await page.evaluate(async (limit) => {
          const focusable = [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')]
            .filter((e) => {
              const r = e.getBoundingClientRect();
              const s = getComputedStyle(e);
              return !e.disabled && r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
            });
          return { focusableCount: focusable.length };
        }, maxTabs);

        if (kb.focusableCount === 0) {
          details.desktop.keyboard = { focusableCount: 0, focusStops: 0, noIndicator: 0 };
          tests['desktop.nav.keyboard'] = 'skipped';
        } else {
          await page.evaluate(() => { window.scrollTo(0, 0); document.activeElement?.blur?.(); });
          const stops = [];
          const steps = Math.min(maxTabs, Math.max(kb.focusableCount, 3));
          for (let i = 0; i < steps; i++) {
            await page.keyboard.press('Tab');
            const info = await page.evaluate(() => {
              let e = document.activeElement;
              while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement;
              if (!e || e === document.body || e === document.documentElement) return null;
              const r = e.getBoundingClientRect();
              const snap = (el) => {
                const s = getComputedStyle(el);
                return {
                  olStyle: s.outlineStyle,
                  olWidth: parseFloat(s.outlineWidth) || 0,
                  shadow: s.boxShadow,
                  border: `${s.borderTopColor}|${s.borderTopWidth}|${s.borderBottomColor}`,
                  bg: s.backgroundColor,
                  dec: s.textDecorationLine,
                };
              };
              // :focus-within 대응: 조상(최대 3단계, 섀도 경계 포함)도 함께 비교
              const chain = [e];
              for (let p = e, n = 0; n < 3; n++) {
                p = p.parentElement || p.getRootNode()?.host;
                if (!p || p === document.body || p === document.documentElement) break;
                chain.push(p);
              }
              const snapAll = () => chain.map(snap);
              const focusedAll = snapAll();
              const focused = focusedAll[0];
              const olOn = (x) => x.olStyle !== 'none' && x.olWidth > 0;
              e.blur();
              const blurredAll = snapAll();
              const blurred = blurredAll[0];
              e.focus({ preventScroll: true });
              const ancestorDiff = focusedAll.slice(1).some((f, i) => {
                const b = blurredAll[i + 1];
                return (olOn(f) && !olOn(b)) || f.shadow !== b.shadow || f.border !== b.border || f.bg !== b.bg;
              });
              const visualDiff = ancestorDiff || (olOn(focused) && !olOn(blurred)) || (olOn(focused) && focused.olWidth !== blurred.olWidth)
                || focused.shadow !== blurred.shadow || focused.border !== blurred.border
                || focused.bg !== blurred.bg || focused.dec !== blurred.dec;
              return {
                key: `${e.tagName}|${e.id || e.getAttribute('href') || (e.innerText || '').trim().slice(0, 24)}`,
                visible: r.width > 0 && r.height > 0,
                indicator: visualDiff,
              };
            });
            if (info) stops.push(info);
          }
          const uniq = new Set(stops.map((s) => s.key));
          const noInd = stops.filter((s) => !s.indicator);
          const hidden = stops.filter((s) => !s.visible);
          const ok = uniq.size >= 1 && noInd.length === 0 && hidden.length === 0;
          details.desktop.keyboard = {
            focusableCount: kb.focusableCount,
            focusStops: uniq.size,
            noIndicator: noInd.length,
            noIndicatorSample: noInd.slice(0, 3).map((s) => s.key),
            hidden: hidden.length,
          };
          tests['desktop.nav.keyboard'] = ok ? 'pass' : 'fail';
        }
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
  }

  return {
    style,
    logicDigest: createHash('sha256').update(logic).digest('hex'),
    tests,
    logicText: logic,
    brandTokens,
    details,
  };
}

export const AUDIT_TEST_IDS = [
  'mobile.overflow',
  'mobile.noErrors',
  'mobile.cta.touch',
  'desktop.overflow',
  'desktop.noErrors',
  'desktop.nav.keyboard',
];

/**
 * 임의의 HTML 파일 또는 URL에서 brand-policy.mts 형식의 Brand Profile JSON을 추출한다.
 * 안전 원칙: autoApply는 항상 false로 초기화한다.
 */
export async function extractRenderedBrandProfile(target, opts = {}) {
  const audit = await renderAudit(target, opts);
  return {
    scope: opts.scope ?? 'rendered-static-tokens',
    autoApply: false,
    source: target,
    tokens: audit.brandTokens,
  };
}
