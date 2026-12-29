// Input from trusted project policy and independent render/test runners.
// Use normalized categorical values, e.g. "desktop.hero.layout": "split".
export type Features = Readonly<Record<string,string>>
export type Rule = { allowed: readonly string[], weight: number, locked?: boolean }
export type Policy = {
  brand: Record<string,Rule>
  axes: readonly string[] // independent style dimensions, exclude functional conventions
  templates: Record<string,Features> // same page type and viewport
  checks: readonly string[] // stable test IDs including viewport and interaction
}
export type Snapshot = {
  style: Features
  logicDigest: string // normalized protected AST including handlers, routes and bindings
  tests: Record<string,'pass'|'fail'|'skipped'>
}
const valid = (v:unknown):v is string => typeof v==='string' && !!v.trim()
function read(obj:Features,key:string){
  return Object.hasOwn(obj,key) && valid(obj[key]) ? obj[key] : undefined
}
export function evaluate(p:Policy,before:Snapshot,after:Snapshot){
  const blocks:string[]=[], reviews:string[]=[]
  const rules=Object.entries(p.brand)
  let total=0, earned=0
  if(!rules.length) reviews.push('brand:empty')
  for(const [id,r] of rules){
    if(!valid(id)||!Number.isSafeInteger(r.weight)||r.weight<1||r.weight>100||
       !r.allowed.length||!r.allowed.every(valid)){
      reviews.push('invalid-rule:'+id)
      continue
    }
    total+=r.weight
    const value=read(after.style,id)
    if(!value) reviews.push('missing:'+id)
    else if(r.allowed.includes(value)) earned+=r.weight
    else if(r.locked) blocks.push('locked:'+id)
    else reviews.push('preference:'+id)
  }
  if(!valid(before.logicDigest)||!valid(after.logicDigest)) reviews.push('logic:missing')
  else if(before.logicDigest!==after.logicDigest) blocks.push('logic:changed')
  if(!p.checks.length||!p.checks.every(valid)) reviews.push('checks:incomplete')
  for(const id of new Set(p.checks)){
    const a=read(before.tests,id), b=read(after.tests,id)
    if(a==='pass'&&b==='fail') blocks.push('regression:'+id)
    else if(a!=='pass'||b!=='pass') reviews.push('unverified:'+id)
  }
  const axes=[...new Set(p.axes)]
  const similarities:{id:string,prior:number,current:number,lost:string[]}[]=[]
  if(axes.length<4||axes.length!==p.axes.length||!axes.every(valid)||
     !Object.keys(p.templates).length) reviews.push('comparison:insufficient')
  else for(const [id,t] of Object.entries(p.templates)){
    if(!axes.every(k=>read(t,k)&&read(before.style,k)&&read(after.style,k))){
      reviews.push('comparison:missing:'+id)
      continue
    }
    const count=(s:Features)=>axes.filter(k=>s[k]===t[k]).length
    const a=count(before.style), b=count(after.style), n=axes.length
    const lost=axes.filter(k=>before.style[k]!==t[k]&&after.style[k]===t[k])
    similarities.push({id,prior:a/n,current:b/n,lost})
    // Provisional thresholds. An already similar, unchanged page is not drift.
    if(5*b>=4*n && 5*(b-a)>=n && lost.length>=2) reviews.push('convergence:'+id)
  }
  const decision=blocks.length?'block':reviews.length?'review':'pass'
  return {decision,autoApply:decision==='pass',blocks,reviews,similarities,
    brandCoverage:total?earned/total:null}
}
