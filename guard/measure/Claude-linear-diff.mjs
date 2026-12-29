import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('C:/Users/jeje7/Documents/ai-roundtable/package.json');
const { chromium } = require('playwright-core');
const html=fs.readFileSync('verify-Claude/linear-restored.html','utf8');
const url='https://linear.app/';
const b=await chromium.launch({channel:'chrome',headless:true});
const dump=()=>{const o=[];[...document.styleSheets].forEach((s,i)=>{let r;try{r=[...s.cssRules]}catch{return}
 o.push({i,owner:s.ownerNode?s.ownerNode.tagName+':'+(s.ownerNode.getAttribute('data-href')||s.ownerNode.id||''):'adopted',media:s.media.mediaText,rules:r.map(x=>x.cssText)})});
 const h=document.querySelector('h1');return {o,h1cls:h.className,h1html:h.outerHTML.slice(0,300),h1matches:null}};
const res={};
for(const mode of ['live','rest']){
 const ctx=await b.newContext({viewport:{width:1280,height:800},javaScriptEnabled:mode==='live'});
 const p=await ctx.newPage();
 if(mode!=='live') await p.route(url,r=>r.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html}));
 await p.goto(url,{waitUntil:'load',timeout:40000}).catch(()=>{});await p.waitForTimeout(3000);
 res[mode]=await p.evaluate(dump);await ctx.close();
}
const set=new Set(res.rest.o.flatMap(s=>s.rules));
const missing=[];
for(const s of res.live.o){const m=s.rules.filter(r=>!set.has(r));if(m.length)missing.push({owner:s.owner,media:s.media,n:m.length,total:s.rules.length,sample:m.slice(0,6)})}
console.log(res.live.h1cls, res.live.h1html);
console.log(JSON.stringify(missing,null,1).slice(0,6000));
fs.writeFileSync('verify-Claude/linear-missing-rules.json',JSON.stringify(missing,null,1));
await b.close();
