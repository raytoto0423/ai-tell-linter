// 상한(12개) 없이 모든 스타일시트를 모은다. corpus-full-Claude/ 에만 저장 (기존 corpus 보존). 읽기 전용.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
const require = createRequire('C:/Users/jeje7/Documents/ai-roundtable/package.json');
const { chromium } = require('playwright-core');
const ids = process.argv.slice(2);
const SITES = JSON.parse(readFileSync(new URL('./sites.json', import.meta.url), 'utf8')).filter(s => ids.includes(s.id));
const out = new URL('./corpus-full-Claude/', import.meta.url); mkdirSync(out, { recursive: true });
let browser; for (const channel of ['chrome', 'msedge']) { try { browser = await chromium.launch({ channel, headless: true }); break; } catch {} }
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36' });
for (const s of SITES) {
  const page = await ctx.newPage();
  try {
    await page.goto(s.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3000);
    let html = await page.content();
    const hrefs = [...new Set(await page.evaluate(() => [...document.querySelectorAll('link[rel~=stylesheet]')].map(l => l.href || l.dataset.href).filter(Boolean)))];
    let got = 0, fail = 0;
    for (const h of hrefs) { try { const r = await ctx.request.get(h, { timeout: 15000 }); if (r.ok()) { html += `\n/* ${h} */\n` + await r.text(); got++; } else fail++; } catch { fail++; } }
    writeFileSync(new URL(`${s.id}.txt`, out), html);
    console.log('ok', s.id, 'sheets', hrefs.length, 'got', got, 'fail', fail, (html.length / 1024) | 0, 'KB');
  } catch (e) { console.log('FAIL', s.id, String(e.message).split('\n')[0]); }
  await page.close();
}
await browser.close();
