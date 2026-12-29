import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const url = new URL('../ai-tell-linter.html', import.meta.url);
test('mobile viewport and narrow layout', () => {
  const html = readFileSync(url,'utf8');
  assert.ok(!html.includes('\0'));
  assert.match(html,/width=device-width/);
  assert.match(html,/@media\(max-width:599px\)[^@]*overflow-wrap:anywhere/);
});
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const req = createRequire(resolve(process.env.AI_TELL_PLAYWRIGHT_PKG || '.', 'package.json'));
const pw = await import('playwright').catch(() => {
  for (const name of ['playwright-core','playwright']) {
    try { return req(name); } catch {}
  }
  return null;
});
test('both panels fit mobile screens', {skip: !pw}, async () => {
  const browser = await pw!.chromium.launch({headless:true})
    .catch(() => pw.chromium.launch({channel:'chrome',headless:true}))
    .catch(() => pw.chromium.launch({channel:'msedge',headless:true}));
  try {
    const page = await browser.newPage();
    await page.goto(url.href);
    for (const width of [320,390,480]) {
      await page.setViewportSize({width,height:844});
      for (const id of ['guard','lint']) {
        await page.click('#tab-'+id);
        assert.ok(await page.isVisible('#panel-'+id));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
    }
  } finally { await browser.close(); }
});
