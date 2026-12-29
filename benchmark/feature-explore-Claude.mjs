// dev 전용 특징 탐색: node benchmark/feature-explore-Claude.mjs <websim-dev폴더> <human-dev폴더>
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const load = (d) => readdirSync(d).filter((f) => f.endsWith('.html')).map((f) => readFileSync(join(d, f), 'utf8'));
const ai = load(process.argv[2]), hu = load(process.argv[3]);
const F = {
  green4CAF50: /#4CAF50/i, neonGlow: /text-shadow\s*:[^;]*0\s+0\s+\d+px|box-shadow\s*:[^;]*0\s+0\s+\d+px\s+(?:#0ff|#00ffff|#0f0|#f0f|#ff00ff|rgba\(\s*0\s*,\s*255)/i,
  darkBg: /background(?:-color)?\s*:\s*(?:#(?:0|1)[0-9a-f]{2,5}\b|#000\b|black|rgb\(\s*(?:[0-3]?\d)\s*,)/i,
  linGrad: /linear-gradient/i, sysFont: /font-family\s*:\s*[^;]*(?:Segoe UI|Arial|-apple-system|Roboto)/i,
  softShadow: /box-shadow\s*:\s*0\s+\d+px\s+\d+px\s+rgba\(/i, radius8plus: /border-radius\s*:\s*(?:8|10|12|15|16|20)px/i,
  emojiAny: /\p{Emoji_Presentation}/u, transitionAll: /transition\s*:\s*all/i, hoverTransform: /:hover\s*\{[^}]*transform\s*:\s*(?:translateY|scale)/i,
  maxWidth: /max-width\s*:\s*(?:600|800|1000|1200)px/i, flexCenterBody: /body\s*\{[^}]*display\s*:\s*flex[^}]*justify-content\s*:\s*center/i,
  margin0auto: /margin\s*:\s*0\s+auto/i, cardClass: /class="[^"]*\bcard\b/i, containerClass: /class="[^"]*\bcontainer\b/i,
  backdropBlur: /backdrop-filter/i, rgbaWhite: /rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*0?\.\d+\)/i, keyframes: /@keyframes/i,
  lang: /<html[^>]*lang=/i, viewport: /name=["']viewport["']/i, comment: /<!--[\s\S]*?-->/, cssVars: /--[\w-]+\s*:/,
  centerText: /text-align\s*:\s*center/i, gridAutoFit: /auto-(?:fit|fill)/i, h1: /<h1/i, boxSizing: /box-sizing\s*:\s*border-box/i,
  noMediaQuery: null,
};
F.noMediaQuery = { test: (c) => !/@media/i.test(c) };
const rows = Object.entries(F).map(([k, re]) => { const a = ai.filter((c) => re.test(c)).length / ai.length, h = hu.filter((c) => re.test(c)).length / hu.length; return { k, ai: +a.toFixed(2), hu: +h.toFixed(2), diff: +(a - h).toFixed(2) }; }).sort((x, y) => y.diff - x.diff);
console.log(`ai=${ai.length} human=${hu.length}`); console.table(rows);
