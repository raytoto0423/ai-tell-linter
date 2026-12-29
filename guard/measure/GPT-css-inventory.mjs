import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
const sites={}
for(const {id} of JSON.parse(read('sites.json'))){
 const raw=read('corpus/'+id+'.txt'),end=raw.lastIndexOf('</html>')
 assert(end>=0,id)
 const html=raw.slice(0,end).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
 const blocks=raw.slice(end+7).split(/^\/\* (https?:\/\/\S+) \*\/\r?$/gm)
 const sheets=[]
 for(let i=1;i<blocks.length;i+=2)sheets.push([blocks[i],blocks[i+1]])
 const inline=Array.from(html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi),m=>m[1])
 const css=[...inline,...sheets.map(x=>x[1])].join('\n').replace(/\/\*[\s\S]*?\*\//g,'')
 const props={}
 for(const [,key,value] of css.matchAll(/(?:^|(?<=[{;]))\s*(font-family|font-size|font-weight|line-height|letter-spacing|color|background-color|border-radius|gap)\s*:\s*([^;{}]{1,180})(?=[;}])/gi)){
 const counts=props[key]??=new Map(),v=value.trim()
 counts.set(v,(counts.get(v)||0)+1)
 }
 const top=Object.fromEntries(Object.entries(props).map(([k,m])=>[k,[...m].sort((a,b)=>b[1]-a[1]).slice(0,8)]))
 sites[id]={external:sheets.map(([url,s])=>[url,Buffer.byteLength(s)]),inline:inline.length,fontFaceRules:(css.match(/@font-face\s*{/gi)||[]).length,top,trainingEligible:false}
 console.log(id,sheets.length,inline.length,Object.keys(top).length)
}
const report={scope:'Approximate CSS declaration counts only. Cascade, active fonts and both viewports unverified.',sites}
const out=new URL('./GPT-css-inventory.json',import.meta.url)
writeFileSync(out,JSON.stringify(report),{flag:'wx'})
assert.deepEqual(JSON.parse(readFileSync(out,'utf8')),report)