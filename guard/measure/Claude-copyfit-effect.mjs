// copyFit 규칙이 실제 요소에 매칭되고 제목 줄바꿈/높이를 바꾸는지 측정 (PC 1280, 모바일 375)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import {copyFit} from './brand-copyfit.mjs';
const require = createRequire('C:/Users/jeje7/Documents/ai-roundtable/package.json');
const { chromium } = require('playwright-core');
const dir = fileURLToPath(new URL('./verify-Claude/', import.meta.url));
const urls = Object.fromEntries(JSON.parse(fs.readFileSync(new URL('./sites.json', import.meta.url))).map((s) => [s.id || s.name, s.url]));
const sels = {mozilla:'h1.m24-c-flag-title',github:'h1[class*="Primer_Brand__Heading"]',stripe:'h1.hero-section__title',linear:'h1.Text._1pOi_G_title'};
const browser = await chromium.launch({ channel: 'chrome', headless: true }).catch(() => chromium.launch({ channel: 'msedge', headless: true }));
const out = {};
for (const site of Object.keys(sels)) {
  const base = fs.readFileSync(dir + site + '-restored.html', 'utf8');
  out[site] = {};
  for (const [vp, o] of Object.entries({pc:{viewport:{width:1280,height:800}}, mobile:{viewport:{width:375,height:812},isMobile:true,hasTouch:true}})) {
    for (const v of ['same','copyFit']) {
      const ctx = await browser.newContext(o); const page = await ctx.newPage();
      await page.route('**/*', r => { const q=r.request(); if (q.url()===urls[site] && q.resourceType()==='document' && !q.frame().parentFrame()) return r.fulfill({status:200,contentType:'text/html; charset=utf-8',body: base + (v==='copyFit'?copyFit(site):'')}); return r.continue(); });
      await page.goto(urls[site], {waitUntil:'load',timeout:40000}).catch(()=>{});
      await page.waitForTimeout(800);
      out[site][vp+'.'+v] = await page.evaluate((s) => {
        const els=[...document.querySelectorAll(s)]; const e=els[0];
        if(!e) return {matches:0, hscroll: document.documentElement.scrollWidth>innerWidth};
        const r=e.getBoundingClientRect(); const cs=getComputedStyle(e);
        const range=document.createRange(); range.selectNodeContents(e);
        const lines=new Set([...range.getClientRects()].map(x=>Math.round(x.top))).size;
        return {matches:els.length,h:Math.round(r.height),w:Math.round(r.width),lines,wrap:cs.textWrap,mb:cs.marginBottom,docH:document.documentElement.scrollHeight,hscroll:document.documentElement.scrollWidth>innerWidth,text:e.innerText.slice(0,50)};
      }, sels[site]);
      await ctx.close();
    }
  }
  console.log(site, JSON.stringify(out[site]));
}
await browser.close();
fs.writeFileSync(new URL('./Claude-copyfit-effect.json', import.meta.url), JSON.stringify(out,null,1));
