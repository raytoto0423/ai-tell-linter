import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('C:/Users/jeje7/Documents/ai-roundtable/package.json');
const { chromium } = require('playwright-core');
const sites = JSON.parse(fs.readFileSync('sites.json','utf8'));
function restore(raw,url){
  const end=raw.lastIndexOf('</html>');
  const parts=raw.slice(end+7).split(/^\/\* (https?:\/\/\S+) \*\/\r?$/gm);
  const sheets=new Map(); for(let i=1;i<parts.length;i+=2) sheets.set(new URL(parts[i]).href,parts[i+1]);
  let linked=0,missing=0,miss=[];
  const html=raw.slice(0,end+7).replace(/<!--[\s\S]*?-->|<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>|<link\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi,(tag,skip)=>{
    if(skip||tag.startsWith('<!--'))return tag;
    const a=Object.fromEntries([...tag.matchAll(/\s+([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map(([,k,x,y,z])=>[k.toLowerCase(),x??y??z??'']));
    if(!/\bstylesheet\b/i.test(a.rel))return tag;
    const h=a.href||a['data-href']; let key; try{key=new URL(h.replace(/&amp;/gi,'&'),url).href}catch{}
    if(!sheets.has(key)){missing++;miss.push(h);return tag}
    linked++; return '<style media="'+(a.media||'all')+'">'+sheets.get(key).replace(/<\/style/gi,'<\\/style')+'</style>';
  });
  return {html,linked,missing,miss};
}
const b=await chromium.launch({channel:'chrome',headless:true}).catch(()=>chromium.launch({channel:'msedge',headless:true}));
for(const id of process.argv.slice(2)){
  const s=sites.find(x=>x.id===id); const raw=fs.readFileSync(`corpus-full-Claude/${id}.txt`,'utf8');
  const r=restore(raw,s.url); const row={id,linked:r.linked,missing:r.missing,missList:r.miss.slice(0,3)};
  for(const w of [375,1280]){
    const ctx=await b.newContext({viewport:{width:w,height:800},offline:true}); const p=await ctx.newPage();
    await p.setContent(r.html,{waitUntil:'load'}).catch(()=>{});
    row["w"+w]=await p.evaluate(()=>({wide:[...document.body.querySelectorAll("*")].filter(e=>e.getBoundingClientRect().right>innerWidth+2).slice(0,3).map(e=>e.localName+"."+(e.className+"").slice(0,40)+"@"+Math.round(e.getBoundingClientRect().right)),sw:document.documentElement.scrollWidth,text:document.body.innerText.length,sheets:[...document.styleSheets].filter(s=>{try{return s.cssRules.length}catch{return 0}}).length}));
    await ctx.close();
  }
  console.log(JSON.stringify(row));
}
await b.close();
