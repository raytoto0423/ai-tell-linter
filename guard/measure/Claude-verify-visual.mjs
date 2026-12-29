import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('C:/Users/jeje7/Documents/ai-roundtable/package.json');
const { chromium } = require('playwright-core');
const sites = JSON.parse(fs.readFileSync('sites.json','utf8'));
fs.mkdirSync('verify-Claude',{recursive:true});
function absUrls(css,base){return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi,(m,q,u)=>{if(/^(data:|https?:|#|\/\/)/i.test(u))return m;try{return 'url('+q+new URL(u,base).href+q+')'}catch{return m}}).replace(/@import\s+(['"])([^'"]+)\1/gi,(m,q,u)=>{try{return '@import '+q+new URL(u,base).href+q}catch{return m}})}
function restore(raw,url){
  const end=raw.lastIndexOf('</html>');
  const parts=raw.slice(end+7).split(/^\/\* (https?:\/\/\S+) \*\/\r?$/gm);
  const sheets=new Map(); for(let i=1;i<parts.length;i+=2) sheets.set(new URL(parts[i]).href,parts[i+1]);
  let html=raw.slice(0,end+7).replace(/<script\b[\s\S]*?<\/script\s*>/gi,'').replace(/<link\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi,(tag)=>{
    const a=Object.fromEntries([...tag.matchAll(/\s+([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map(([,k,x,y,z])=>[k.toLowerCase(),x??y??z??'']));
    if(!/\bstylesheet\b/i.test(a.rel))return tag;
    let key; try{key=new URL((a.href||a['data-href']).replace(/&amp;/gi,'&'),url).href}catch{}
    if(!sheets.has(key))return tag;
    return '<style media="'+(a.media||'all')+'">'+absUrls(sheets.get(key),key).replace(/<\/style/gi,'<\\/style')+'</style>';
  });
  const rt=process.env.RUNTIME_CSS; // JS가 실행 중 주입하는 <style> 규칙(CSSOM 스냅샷)
  if(rt&&fs.existsSync(rt)) html=html.replace(/<\/head>/i,'<style data-runtime-style>'+fs.readFileSync(rt,'utf8').replace(/<\/style/gi,'<\\/style')+'</style></head>');
  return html.replace(/<head[^>]*>/i,m=>m+`<base href="${url}">`);
}
const probe=()=>({fonts:[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family.replace(/"/g,'')).sort().join('|'),
 imgs:[...document.images].filter(i=>i.complete&&i.naturalWidth>0&&i.getBoundingClientRect().width>0).length,
 imgAll:document.images.length, h:document.documentElement.scrollHeight, sw:document.documentElement.scrollWidth,
 text:document.body.innerText.replace(/\s+/g,' ').trim().length});
const b=await chromium.launch({channel:'chrome',headless:true}).catch(()=>chromium.launch({channel:'msedge',headless:true}));
const diff=async(p1,p2)=>{const pg=await b.newPage();const r=await pg.evaluate(async([a,c])=>{const L=s=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src='data:image/png;base64,'+s});
 const [x,y]=await Promise.all([L(a),L(c)]);const w=Math.min(x.width,y.width),h=Math.min(x.height,y.height);
 const g=i=>{const c=document.createElement('canvas');c.width=w;c.height=h;const t=c.getContext('2d');t.drawImage(i,0,0);return t.getImageData(0,0,w,h).data};
 const A=g(x),B=g(y);let d=0;for(let i=0;i<A.length;i+=4){if(Math.abs(A[i]-B[i])+Math.abs(A[i+1]-B[i+1])+Math.abs(A[i+2]-B[i+2])>60)d++}return d/(w*h)},[p1.toString('base64'),p2.toString('base64')]);await pg.close();return r};
const out=[];
for(const id of process.argv.slice(2)){
  const s=sites.find(x=>x.id===id); const html=restore(fs.readFileSync(`corpus-full-Claude/${id}.txt`,'utf8'),s.url);
  for(const [w,hgt] of [[375,800],[1280,800]]){
    const row={id,w};
    try{
    const c1=await b.newContext({viewport:{width:w,height:hgt},reducedMotion:'reduce'}); const p1=await c1.newPage();
    await p1.goto(s.url,{waitUntil:'load',timeout:40000}).catch(()=>{}); await p1.waitForTimeout(4000);
    row.live=await p1.evaluate(probe); const s1=await p1.screenshot({path:`verify-Claude/${id}-${w}-live.png`});
    const c2=await b.newContext({viewport:{width:w,height:hgt},javaScriptEnabled:false,reducedMotion:'reduce'}); const p2=await c2.newPage(); await p2.route(s.url,r=>r.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html}));
    fs.writeFileSync(`verify-Claude/${id}-restored.html`,html);
    await p2.goto(s.url,{waitUntil:'load',timeout:40000}).catch(()=>{});
    await p2.waitForTimeout(4000);
    row.rest=await p2.evaluate(()=>({fonts:'(js off)'})).catch(()=>({}));
    const s2=await p2.screenshot({path:`verify-Claude/${id}-${w}-restored.png`});
    row.diffTopViewport=+(await diff(s1,s2)).toFixed(3);
    await c1.close();await c2.close();
    // JS-enabled restored for font/img probe (scripts stripped, so safe)
    const c3=await b.newContext({viewport:{width:w,height:hgt}}); const p3=await c3.newPage(); await p3.route(s.url,r=>r.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html}));
    await p3.goto(s.url,{waitUntil:'load',timeout:40000}).catch(()=>{}); await p3.waitForTimeout(3000);
    row.rest=await p3.evaluate(probe); await c3.close();
    }catch(e){row.err=String(e.message).split('\n')[0]}
    console.log(JSON.stringify(row)); out.push(row);
  }
}
fs.writeFileSync('verify-Claude/results.json',JSON.stringify(out,null,1));
await b.close();


