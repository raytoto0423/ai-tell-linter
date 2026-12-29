import {evaluate} from '../policy.mts'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const own=(o,k)=>o&&Object.hasOwn(o,k)?o[k]:undefined
const valid=x=>typeof x==='string'&&!!x.trim()
const uniq=a=>Array.isArray(a)&&a.length>0&&Array.from(a).every(valid)&&new Set(a).size===a.length
export function judge(p,b,a,views){
 const blocks=[],reviews=[]
 const finish=()=>({decision:blocks.length?'block':reviews.length?'review':'pass',autoApply:false,blocks,reviews})
 try{
 const r=evaluate(p,b,a)
 blocks.push(...r.blocks);reviews.push(...r.reviews)
 }catch{reviews.push('invalid')}
 if(!uniq(p?.checks)||!uniq(p?.axes)||!Object.keys(p?.templates??{}).every(valid))reviews.push('schema')
 for(const rule of Object.values(p?.brand??{}))if(!uniq(rule?.allowed)||typeof rule?.locked!=='boolean'&&rule?.locked!==undefined)reviews.push('rule')
 let gain=false
 for(const id of ['pc','mobile']){
 for(const key of ['focus','name','contrast','keyboard','clip','action']){
 const k=id+'.'+key,x=own(b?.tests,k),y=own(a?.tests,k)
 if(!p?.checks?.includes?.(k))reviews.push('required:'+k)
 if(x==='pass'&&y==='fail')blocks.push('failed:'+k)
 else if(x!=='pass'||y!=='pass')reviews.push('unknown:'+k)
 }
 const v=own(views,id)
 if(!v||v.bound!==true){reviews.push('evidence:'+id);continue}
 if(v.newOverflow===true)blocks.push('overflow:'+id)
 if(v.newOverflow!==false||v.complete!==true||v.stable!==true||v.textSame!==true||
 ![v.before,v.after].every(n=>Number.isFinite(n)&&n>=0&&n<=1)){reviews.push('invalid:'+id);continue}
 const d=Math.round(v.before*10000)-Math.round(v.after*10000)
 if(d>=500)gain=true
 if(d<=-500)reviews.push('worse:'+id)
 }
 if(!gain)reviews.push('no-proven-gain')
 return finish()
}
const axes=['shape','type','composition','density','art']
const checks=['pc','mobile'].flatMap(v=>['focus','name','contrast','keyboard','clip','action'].map(k=>v+'.'+k))
const p={axes,checks,brand:{ink:{allowed:['blue'],locked:true,weight:1}},templates:{T:Object.fromEntries(axes.map(k=>[k,'T']))}}
const snap={logicDigest:'A',tests:Object.fromEntries(checks.map(k=>[k,'pass'])),style:{ink:'blue',...Object.fromEntries(axes.map(k=>[k,'X']))}}
const v={bound:true,complete:true,stable:true,textSame:true,newOverflow:false,before:.3,after:.25}
const base={p,b:snap,a:structuredClone(snap),views:{pc:v,mobile:{...v,after:.3}}}
let count=0
function test(name,edit,want,reason){
 const x=structuredClone(base);edit(x)
 const r=judge(x.p,x.b,x.a,x.views)
 assert.equal(r.decision,want,name);assert.equal(r.autoApply,false)
 if(reason)assert([...r.reviews,...r.blocks].includes(reason),name)
 count++
}
test('threshold',()=>{},'pass')
test('below',x=>x.views.pc.after=.2501,'review','no-proven-gain')
test('no-op',x=>x.views.pc.after=.3,'review')
test('mobile',x=>x.views.mobile.after=.35,'review','worse:mobile')
for(const key of ['bound','complete','stable','textSame'])test(key,x=>x.views.mobile[key]=false,'review')
for(const n of [NaN,Infinity,-1,1.1,null,'0'])test('number',x=>x.views.pc.after=n,'review')
test('overflow',x=>x.views.mobile.newOverflow=true,'block')
test('empty',x=>x.views={},'review')
test('locked',x=>x.a.style.ink='red','block','locked:ink')
test('missing',x=>delete x.a.style.ink,'review','missing:ink')
test('soft',x=>{x.p.brand.ink.locked=false;x.a.style.ink='red'},'review','preference:ink')
test('logic',x=>x.a.logicDigest='B','block')
test('duplicate',x=>x.p.checks.push(checks[0]),'review')
test('partial',x=>x.p.checks.pop(),'review')
test('axis',x=>x.p.axes.push('art'),'review')
test('template',x=>delete x.p.templates.T.art,'review')
for(const [i,j,w] of [[3,4,'pass'],[2,4,'review'],[1,3,'pass'],[5,5,'pass']])
 test('similarity '+i+j,x=>{for(const k of axes.slice(0,i))x.b.style[k]='T';for(const k of axes.slice(0,j))x.a.style[k]='T'},w,w==='review'?'convergence:T':null)
for(const k of checks){
 test(k,x=>{x.a.tests[k]='fail';delete x.views.pc},'block','regression:'+k)
 test(k,x=>x.a.tests[k]='skipped','review')
 test(k,x=>delete x.a.tests[k],'review')
 test(k,x=>{x.b.tests[k]='fail';x.a.tests[k]='pass'},'review')
}
const raw=JSON.parse(readFileSync(new URL('./Claude-copyfit-effect.json',import.meta.url)))
for(const site of ['mozilla','stripe','github','linear']){
 const data=raw[site]
 for(const vp of ['pc','mobile']){
 const a=data[vp+'.same'],b=data[vp+'.copyFit']
 assert.equal(a.matches,site==='stripe'?2:1)
 assert.equal(b.matches,a.matches)
 if(['mozilla','stripe'].includes(site))assert.deepEqual(a,b)
 if(site==='github')assert.equal(b.docH-a.docH,vp==='pc'?22:15)
 if(site==='linear')assert.deepEqual([a.lines,b.lines],vp==='pc'?[6,4]:[4,4])
 count++
 }
}
for(const [key,edit] of Object.entries({subset:x=>x.p.checks=['pc.focus'],duplicate:x=>x.p.checks.push('pc.focus'),blank:x=>x.p.templates={' ':x.p.templates.T}})){
 const x=structuredClone(base);edit(x)
 console.log(key,evaluate(x.p,x.b,x.a).decision,'=>',judge(x.p,x.b,x.a,x.views).decision)
}
console.log(count,'cases OK')
