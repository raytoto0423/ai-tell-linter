import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('C:/Users/jeje7/Documents/ai-roundtable/package.json');
const { chromium } = require('playwright-core');
const b=await chromium.launch({channel:'chrome',headless:true});
const ctx=await b.newContext({viewport:{width:1280,height:800}});const p=await ctx.newPage();
await p.goto('https://linear.app/',{waitUntil:'load',timeout:40000}).catch(()=>{});await p.waitForTimeout(4000);
// runtime-injected <style> sheets only (not <link>): serialize CSSOM
const css=await p.evaluate(()=>[...document.styleSheets].filter(s=>s.ownerNode&&s.ownerNode.tagName==='STYLE').map(s=>{try{return [...s.cssRules].map(r=>r.cssText).join('\n')}catch{return''}}).join('\n'));
fs.writeFileSync('verify-Claude/linear-runtime-style.css',css);
console.log('runtime css bytes',css.length);
let html=fs.readFileSync('verify-Claude/linear-restored.html','utf8');
if(!html.includes('data-runtime-style')) html=html.replace(/<\/head>/i,'<style data-runtime-style>'+css.replace(/<\/style/gi,'<\\/style')+'</style></head>');
fs.writeFileSync('verify-Claude/linear-restored-fixed.html',html);
await b.close();
