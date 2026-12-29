import {copyFit} from './brand-copyfit.mjs';
// 복원본 4곳 + 개선안 3종(same/aiGeneric/spacingOnly)을 실제 렌더링해 브랜드 스냅샷 값을 JSON으로 저장한다.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
const require = createRequire('C:/Users/jeje7/Documents/ai-roundtable/package.json');
const { chromium } = require('playwright-core');
const dir = fileURLToPath(new URL('./verify-Claude/', import.meta.url));
const elig = JSON.parse(fs.readFileSync(new URL('./Claude-eligibility.json', import.meta.url)));
const urls = Object.fromEntries(JSON.parse(fs.readFileSync(new URL('./sites.json', import.meta.url))).map((s) => [s.id || s.name, s.url]));
const VARIANTS = {
  same: '',
  aiGeneric: `<style>body{font-family:Inter,sans-serif !important;background:linear-gradient(135deg,#6366f1,#8b5cf6) !important} h1{font-family:Inter,sans-serif !important;font-size:72px !important} .x{border-radius:24px}</style>`,
  // 획일화 수렴 개선안: AI 기본 템플릿(Inter·가운데 정렬 히어로·둥근 모서리·넓은 여백·그라디언트)을 실제 요소에 적용
  aiConverge: `<style>*{font-family:Inter,sans-serif !important} h1,h2,h1+p,header p{text-align:center !important} section,header,footer{padding-top:96px !important;padding-bottom:96px !important} a,button,input,img,[class*=card],[class*=Card]{border-radius:16px !important} body{background-image:linear-gradient(135deg,#6366f1,#8b5cf6) !important} section,header,main>*{background-image:linear-gradient(135deg,#6366f1,#8b5cf6) !important}</style>`,
  spacingReal: `<style>p{margin-bottom:1.25em !important} section,header,footer{padding-top:calc(var(--_x,0px) + 16px) !important;padding-bottom:16px !important} section+section,main>*+*{margin-top:24px !important}</style>`, // 실제 요소에 적용되는 간격 변경(Claude-behavior.mjs와 동일)
};
// 페이지 안에서 실행: guard의 brand 키(font.primary, color.*, radius.px, gap, h1.size …)를 계산된 스타일로 측정
function measure() {
  const mode = (m) => [...m].sort((a, b) => b[1] - a[1])[0]?.[0];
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
  const out = {};
  const h1 = document.querySelector('h1');
  const f = (h1 ? getComputedStyle(h1) : getComputedStyle(document.body)).fontFamily.split(',')[0].replace(/["']/g, '').trim();
  if (f) out['font.primary'] = f;
  // 프로필과 같은 정의: 글자가 있는 요소의 최빈 색/배경(body 한 값이 아님)
  if (text.size) out['color.text'] = mode(text);
  if (bg.size) out['color.bg'] = mode(bg);
  out['radius.px'] = radii.size ? mode(radii) : '0px'; // 둥근 요소가 없으면 각진 모서리 = 0px (brand-policy 규칙)
  if (gaps.size) out['gap'] = mode(gaps);
  for (const el of ['h1', 'h2', 'p', 'a']) { const e = document.querySelector(el); if (!e) continue; const s = getComputedStyle(e); out[el + '.size'] = s.fontSize; out[el + '.weight'] = s.fontWeight; }
  Object.assign(out, axes());
  return out;
}
// 디자인 비교용 5개 축(guard.extractStyle과 같은 값 집합)을 렌더링된 화면에서 측정: font·layout·radius·density·surface
function axes() {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const els = [...document.querySelectorAll('body *')].filter(vis);
  const fam = (getComputedStyle(document.querySelector('h1') || document.body).fontFamily || '').toLowerCase();
  const font = /mono|consolas|courier/.test(fam) ? 'mono' : /^["']?inter\b/.test(fam.trim()) ? 'inter' : /(^|[ ,"'])serif|cormorant|playfair|georgia|times/.test(fam.replace(/sans-serif/g, '')) ? 'serif' : 'sans';
  // layout: 3열 그리드/카드 행 > 표 > 가운데 정렬 히어로 > 좌우 분할
  let grid3 = false;
  for (const e of els) { const s = getComputedStyle(e); if (s.display.includes('grid')) { const c = s.gridTemplateColumns.split(' ').filter((x) => parseFloat(x) > 0); if (c.length === 3 && e.getBoundingClientRect().width > 600) { grid3 = true; break; } } }
  const hs = document.querySelector('h1'); const hr = hs?.getBoundingClientRect();
  const centered = !!hs && getComputedStyle(hs).textAlign === 'center';
  const layout = grid3 ? 'grid3' : els.some((e) => e.tagName === 'TABLE' && e.getBoundingClientRect().width > 400) ? 'table' : centered ? 'center' : 'split';
  // radius: 면이 있는(배경/테두리) 요소 중 최대값. 높이의 절반 이상이면 pill
  let maxR = 0, pill = false;
  for (const e of els) { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); if (r.width < 24 || r.height < 24 || r.width > innerWidth * 0.98) continue;
    const face = s.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(s.borderTopWidth) > 0 || s.backgroundImage !== 'none'; if (!face) continue;
    const px = parseFloat(s.borderTopLeftRadius) || 0; if (px > maxR) maxR = px; if (px >= r.height / 2 - 1 && r.width > r.height * 1.5 && px > 0) pill = true; }
  const radius = pill || maxR >= 999 ? 'pill' : maxR >= 12 ? 'round' : maxR > 2 ? 'soft' : 'sharp';
  // density: 섹션류 요소 세로 안쪽 여백의 중앙값 64px 이상이면 airy
  const pads = els.filter((e) => /^(SECTION|HEADER|FOOTER|MAIN)$/.test(e.tagName) || e.matches('main>*')).map((e) => parseFloat(getComputedStyle(e).paddingTop) || 0).sort((a, b) => a - b);
  const density = pads.length && pads[Math.floor(pads.length / 2)] >= 64 ? 'airy' : 'dense';
  // surface: 큰 요소(가로 300px 이상) 기준 glass > gradient > shadow > flat
  let glass = 0, grad = 0, shadow = 0;
  for (const e of [document.body, ...els]) { const s = getComputedStyle(e); const w = e.getBoundingClientRect().width; if (w < 300) continue;
    if (s.backdropFilter && s.backdropFilter !== 'none') glass++; if (/gradient/.test(s.backgroundImage)) grad++; if (s.boxShadow && s.boxShadow !== 'none') shadow++; }
  const surface = glass >= 1 ? 'glass' : grad >= 1 ? 'gradient' : shadow >= 3 ? 'shadow' : 'flat';
  return { font, layout, radius, density, surface };
}
const browser = await chromium.launch({ channel: 'chrome', headless: true }).catch(() => chromium.launch({ channel: 'msedge', headless: true }));
const out = {};
for (const site of Object.keys(elig)) {
  const base = fs.readFileSync(dir + site + '-restored.html', 'utf8');
  out[site] = {};
  for (const [v, extra] of Object.entries({...VARIANTS, copyFit:copyFit(site)})) {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await page.route(urls[site], (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: base + extra }));
    await page.goto(urls[site], { waitUntil: 'load', timeout: 40000 }).catch(() => {});
    await page.waitForTimeout(800);
    out[site][v] = await page.evaluate(`(() => { const axes = ${axes}; return (${measure})(); })()`);
    await page.context().close();
  }
  console.log(site, JSON.stringify(out[site].same));
}
await browser.close();
fs.writeFileSync(new URL('./Claude-snapshots.json', import.meta.url), JSON.stringify(out, null, 1));
