import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('C:/Users/jeje7/Documents/ai-roundtable/package.json');
const { chromium } = require('playwright-core');
const html=fs.readFileSync(process.argv[2]||'verify-Claude/linear-restored.html','utf8');
const url='https://linear.app/';
const b=await chromium.launch({channel:'chrome',headless:true}).catch(()=>chromium.launch({channel:'msedge',headless:true}));
const probe=()=>{const h=document.querySelector('h1');const cs=getComputedStyle(h);
 const side=[...document.querySelectorAll('*')].find(e=>e.children.length===0&&e.textContent.trim()==='Documents');
 const rs=getComputedStyle(document.documentElement);
 const vars={};for(const n of ['--font-size-regular','--font-size-small','--font-size-large','--text-title-1-size']) vars[n]=rs.getPropertyValue(n);
 return {h1:cs.fontSize,h1var:h.className,sideFS:side&&getComputedStyle(side).fontSize,rootFS:rs.fontSize,zoom:rs.zoom,
  h1rules:[...document.styleSheets].flatMap(s=>{try{return [...s.cssRules]}catch{return[]}}).length,vars}};
for(const mode of ['live','rest','restJS']){
 const ctx=await b.newContext({viewport:{width:1280,height:800},javaScriptEnabled:mode!=='rest'});
 const p=await ctx.newPage();
 if(mode!=='live') await p.route(url,r=>r.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html}));
 await p.goto(url,{waitUntil:'load',timeout:40000}).catch(()=>{});await p.waitForTimeout(3000);
 console.log(mode,JSON.stringify(await p.evaluate(probe)));
 await ctx.close();
}
await b.close();
