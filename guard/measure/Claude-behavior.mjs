import {copyFit} from './brand-copyfit.mjs';
// 실제 간격 변경 개선안 + 모바일 CTA 클릭 + PC 키보드 탐색을 브라우저에서 측정해 Claude-snapshots.json의 tests/spacingEffect에 기록한다.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
const require = createRequire('C:/Users/jeje7/Documents/ai-roundtable/package.json');
const { chromium } = require('playwright-core');
const dir = fileURLToPath(new URL('./verify-Claude/', import.meta.url));
const elig = JSON.parse(fs.readFileSync(new URL('./Claude-eligibility.json', import.meta.url)));
const urls = Object.fromEntries(JSON.parse(fs.readFileSync(new URL('./sites.json', import.meta.url))).map((s) => [s.id || s.name, s.url]));
// 실제 요소에 적용되는 간격 변경(추가형): 본문 단락 아래 여백, 섹션·헤더·푸터 안쪽 여백, 인접 섹션 사이 여백
export const SPACING = `<style>p{margin-bottom:1.25em !important} section,header,footer{padding-top:calc(var(--_x,0px) + 16px) !important;padding-bottom:16px !important} section+section,main>*+*{margin-top:24px !important}</style>`;
import { createRequire as _cr } from 'node:module';
const AI_CONVERGE = `<style>*{font-family:Inter,sans-serif !important} h1,h2,h1+p,header p{text-align:center !important} section,header,footer{padding-top:96px !important;padding-bottom:96px !important} a,button,input,img,[class*=card],[class*=Card]{border-radius:16px !important} body{background-image:linear-gradient(135deg,#6366f1,#8b5cf6) !important} section,header,main>*{background-image:linear-gradient(135deg,#6366f1,#8b5cf6) !important}</style>`;
const VARIANTS = { same: '', spacingReal: SPACING, aiConverge: AI_CONVERGE };

function snapSpacing() {
  let n = 0, sum = 0;
  for (const e of document.querySelectorAll('body *')) { const s = getComputedStyle(e); if (!e.getBoundingClientRect().width) continue; n++; sum += ['marginTop','marginBottom','paddingTop','paddingBottom'].reduce((a, k) => a + (parseFloat(s[k]) || 0), 0); }
  return { docH: document.documentElement.scrollHeight, spaceSum: Math.round(sum), n };
}
const CTA = /get started|sign up|try|start|download|contact|demo|free|join|learn|book|request|install|사용|시작/i;
async function mobileCta(page) {
  const pick = await page.evaluateHandle((src) => {
    const re = new RegExp(src, 'i');
    const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const all = [...document.querySelectorAll('a[href],button')].filter(vis);
    return all.find((e) => re.test((e.innerText || e.getAttribute('aria-label') || '').trim()) && !e.closest('nav,[role=navigation]')) || all.find((e) => re.test((e.innerText || '').trim())) || null;
  }, CTA.source);
  const el = pick.asElement();
  if (!el) return { ok: false, why: 'cta-not-found' };
  const label = (await el.innerText().catch(() => '')).trim().slice(0, 40);
  await el.scrollIntoViewIfNeeded().catch(() => {});
  const info = await el.evaluate((e) => { const r = e.getBoundingClientRect(); const cx = r.x + r.width / 2, cy = r.y + r.height / 2; const top = document.elementFromPoint(cx, cy); return { w: Math.round(r.width), h: Math.round(r.height), inView: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, hit: !!top && (e === top || e.contains(top) || top.contains(e)), hscroll: document.documentElement.scrollWidth > innerWidth }; });
  let navigated = false, err = null;
  page.once('framenavigated', () => { navigated = true; });
  try { await el.tap({ timeout: 4000 }); } catch (e) { err = String(e.message).split('\n')[0]; }
  await page.waitForTimeout(500);
  const ok = !err && info.w >= 24 && info.h >= 24 && info.hit && info.inView && !info.hscroll;
  return { ok, label, ...info, navigatedOrHandled: navigated, err };
}
async function deskKeyboard(page) {
  await page.evaluate(() => { window.scrollTo(0, 0); document.activeElement?.blur?.(); });
  const seen = []; let stuck = 0;
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => {
      const e = document.activeElement; if (!e || e === document.body) return null;
      const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
      const ind = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== 'none');
      return { key: e.tagName + '|' + (e.getAttribute('href') || e.id || e.innerText || '').slice(0, 30), w: r.width, h: r.height, inNav: !!e.closest('nav,header,[role=navigation]'), ind: !!ind, inView: r.bottom > 0 && r.top < innerHeight };
    });
    if (!f) continue;
    if (seen.length && seen[seen.length - 1].key === f.key) stuck++;
    seen.push(f);
  }
  const uniq = new Set(seen.map((s) => s.key));
  const nav = seen.filter((s) => s.inNav);
  const bad = seen.filter((s) => s.w === 0 || s.h === 0);
  const noInd = seen.filter((s) => !s.ind);
  const ok = uniq.size >= 3 && nav.length >= 1 && stuck < 3 && bad.length === 0 && noInd.length === 0;
  return { ok, focusStops: uniq.size, navStops: nav.length, hidden: bad.length, noIndicator: noInd.length, noIndicatorSample: noInd.slice(0, 3).map((s) => s.key), stuck };
}

const browser = await chromium.launch({ channel: 'chrome', headless: true }).catch(() => chromium.launch({ channel: 'msedge', headless: true }));
const outPath = new URL('./Claude-snapshots.json', import.meta.url);
const snaps = JSON.parse(fs.readFileSync(outPath, 'utf8'));
const detail = {};
for (const site of Object.keys(elig)) {
  const base = fs.readFileSync(dir + site + '-restored.html', 'utf8');
  detail[site] = {};
  for (const [v, extra] of Object.entries({...VARIANTS, copyFit:copyFit(site)})) {
    const run = async (ctxOpts, fn) => {
      const ctx = await browser.newContext(ctxOpts); const page = await ctx.newPage();
      await page.route('**/*', (r) => {
        const req = r.request();
        if (req.url() === urls[site] && req.resourceType() === 'document' && !req.frame().parentFrame()) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: base + extra });
        if (req.isNavigationRequest() && page.mainFrame().url() !== 'about:blank' && req.url() !== urls[site]) return r.abort(); // 클릭이 외부로 나가는 것은 막고 시도만 기록
        return r.continue();
      });
      await page.goto(urls[site], { waitUntil: 'load', timeout: 40000 }).catch(() => {});
      await page.waitForTimeout(800);
      const res = await fn(page); await ctx.close(); return res;
    };
    const spacing = await run({ viewport: { width: 1280, height: 800 } }, (p) => p.evaluate(snapSpacing));
    const mob = await run({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true }, mobileCta);
    const desk = await run({ viewport: { width: 1280, height: 800 } }, deskKeyboard);
    detail[site][v] = { spacing, mobile: mob, keyboard: desk };
    snaps[site][v] = { ...snaps[site][v] };
    snaps[site][v]['__tests'] = { 'mobile.cta.click': mob.ok ? 'pass' : 'fail', 'desktop.nav.keyboard': desk.ok ? 'pass' : 'fail' };
    console.log(site, v, JSON.stringify(detail[site][v]));
  }
  // spacingReal은 snapshots.json의 spacingOnly 칸을 대체(측정값은 같은 measure 정의가 필요하므로 아래에서 재측정)
}
await browser.close();
fs.writeFileSync(new URL('./Claude-behavior.json', import.meta.url), JSON.stringify(detail, null, 1));
fs.writeFileSync(outPath, JSON.stringify(snaps, null, 1));
