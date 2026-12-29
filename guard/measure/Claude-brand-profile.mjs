// 복원본 4곳에서 정적 디자인 토큰을 뽑아 "브랜드 프로필"(보호 대상)로 저장한다. 자동 적용 없음.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
const require = createRequire('C:/Users/jeje7/Documents/ai-roundtable/package.json');
const { chromium } = require('playwright-core');
const dir = fileURLToPath(new URL('./verify-Claude/', import.meta.url));
const elig = JSON.parse(fs.readFileSync(new URL('./Claude-eligibility.json', import.meta.url)));
const urls = Object.fromEntries(JSON.parse(fs.readFileSync(new URL('./sites.json', import.meta.url))).map((s) => [s.id || s.name, s.url]));
function extract() {
  const top = (m, n = 5) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => ({ v: k, n: v }));
  const bump = (m, k) => k && m.set(k, (m.get(k) || 0) + 1);
  const text = new Map(), bg = new Map(), fonts = new Map(), radii = new Map(), gaps = new Map();
  const vis = [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
  for (const e of vis) {
    const s = getComputedStyle(e);
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) { bump(text, s.color); bump(fonts, s.fontFamily.split(',')[0].replace(/["']/g, '').trim()); }
    if (s.backgroundColor !== 'rgba(0, 0, 0, 0)') bump(bg, s.backgroundColor);
    if (parseFloat(s.borderTopLeftRadius) > 0) bump(radii, s.borderTopLeftRadius);
    const g = parseFloat(s.rowGap); if (g > 0) bump(gaps, g + 'px');
  }
  const sz = (sel) => { const e = document.querySelector(sel); if (!e) return null; const s = getComputedStyle(e); return { size: s.fontSize, weight: s.fontWeight, lh: s.lineHeight, ls: s.letterSpacing }; };
  return { fonts: top(fonts, 3), text: top(text), bg: top(bg), radii: top(radii, 4), gaps: top(gaps, 4),
    scale: { h1: sz('h1'), h2: sz('h2'), p: sz('p'), a: sz('a') } };
}
const browser = await chromium.launch({ channel: 'chrome', headless: true }).catch(() => chromium.launch({ channel: 'msedge', headless: true }));
const out = {};
for (const site of Object.keys(elig)) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const html = fs.readFileSync(dir + site + '-restored.html', 'utf8');
  await page.route(urls[site], (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
  await page.goto(urls[site], { waitUntil: 'load', timeout: 40000 }).catch(() => {});
  await page.waitForTimeout(800);
  out[site] = { scope: elig[site].scope, autoApply: false, tokens: await page.evaluate(extract) };
  await page.context().close();
}
await browser.close();
fs.writeFileSync(new URL('./Claude-brand-profiles.json', import.meta.url), JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(out)) console.log(k, v.tokens.fonts.map((f) => f.v).join('|'), 'h1', v.tokens.scale.h1?.size, 'radii', v.tokens.radii.map((r) => r.v).join(','), 'text', v.tokens.text[0]?.v);
