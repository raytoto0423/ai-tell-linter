// 공개 웹사이트의 렌더링된 HTML + 연결된 CSS 를 모아 measure/corpus/*.txt 로 저장한다 (읽기 전용, 로그인·제출 없음).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire('C:/Users/jeje7/Documents/ai-roundtable/package.json');
const { chromium } = require('playwright-core');
export const SITES = JSON.parse((await import('node:fs')).readFileSync(new URL('./sites.json', import.meta.url), 'utf8'));
const out = new URL('./corpus/', import.meta.url); mkdirSync(out, { recursive: true });
let browser; for (const channel of ['chrome', 'msedge']) { try { browser = await chromium.launch({ channel, headless: true }); break; } catch {} }
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36' });
for (const s of SITES) {
  const page = await ctx.newPage();
  try {
    await page.goto(s.url, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForTimeout(2500);
    let html = await page.content();
    const hrefs = await page.evaluate(() => [...document.querySelectorAll('link[rel=stylesheet]')].map((l) => l.href).slice(0, 12));
    for (const h of hrefs) { try { const r = await ctx.request.get(h, { timeout: 10000 }); if (r.ok()) html += `\n/* ${h} */\n` + (await r.text()); } catch {} }
    writeFileSync(new URL(`${s.id}.txt`, out), html);
    console.log('ok', s.id, (html.length / 1024) | 0, 'KB');
  } catch (e) { console.log('FAIL', s.id, String(e.message).split('\n')[0]); }
  await page.close();
}
await browser.close();
