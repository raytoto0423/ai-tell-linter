import { createRequire } from 'node:module';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire('C:/Users/jeje7/Documents/ai-roundtable/node_modules/playwright/package.json');
const { chromium } = require('playwright-core');
const src = fs.readFileSync(fileURLToPath(new URL('./Claude-brand-profile.mjs', import.meta.url)), 'utf8');
const body = src.match(/function extract\(\) \{[\s\S]*?\n\}\n/)[0];
const extract = new Function(body + '; return extract;')();
const b = await chromium.launch({ channel: 'chrome', headless: true }).catch(() => chromium.launch({ channel: 'msedge', headless: true }));
for (const n of ['sign-in', 'blog', 'dashboard']) {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await p.goto('file:///' + fileURLToPath(new URL(`./Claude-bootstrap/full-${n}.html`, import.meta.url)).replace(/\\/g, '/'));
  await p.waitForTimeout(500);
  const tokens = await p.evaluate(extract);
  fs.writeFileSync(new URL(`./Claude-bootstrap-profiles/bs-${n}.json`, import.meta.url), JSON.stringify({ tokens }, null, 1));
  console.log(n, tokens.fonts[0]?.v, tokens.radii[0]?.v);
}
await b.close();
