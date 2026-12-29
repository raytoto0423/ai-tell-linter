import {copyFit} from './measure/brand-copyfit.mjs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
// Only this harness appends a single literal style block. Preserve all original bytes.
function sourceDigest(base:string, candidate:string){
  const suffix = candidate.slice(base.length);
  const cssOnly = candidate.startsWith(base) && /^<style>[^<]*<\/style>$/.test(suffix);
  return createHash('sha256').update(cssOnly ? base : candidate).digest('hex');
}
import { readFileSync } from 'node:fs';
import { guardAll, extractStyle } from './guard.ts';
import { extractBrandStyle } from './brand-extract.mts';
const profiles = JSON.parse(readFileSync(new URL('./measure/Claude-brand-profiles.json', import.meta.url),'utf8'));
// 획일화 비교 템플릿(AI 기본 디자인 2종, 같은 페이지 종류=랜딩, 같은 PC 화면). 축 값은 measure/Claude-snapshots.mjs의 렌더링 측정과 같은 집합.
const TEMPLATES={aiHeroCenter:{font:'inter',layout:'center',radius:'round',density:'airy',surface:'gradient'},aiCardGrid:{font:'inter',layout:'grid3',radius:'round',density:'airy',surface:'shadow'}};
// copyFit 렌더링 실측(measure/Claude-copyfit-effect.mjs 결과) → 변경 효과 판정 입력
const fx = JSON.parse(readFileSync(new URL('./measure/Claude-copyfit-effect.json', import.meta.url),'utf8'));
const em=(x:any)=>({matches:x.matches,lines:x.lines,height:x.h,hscroll:x.hscroll,props:{textWrap:x.wrap,marginBottom:x.mb}});
const effectsFor=(name:string,k:string)=>k==='copyFit'&&fx[name]?Object.fromEntries(['pc','mobile'].map(vp=>[vp+'.h1',{before:em(fx[name][vp+'.same']),after:em(fx[name][vp+'.copyFit'])}])):undefined;
const CH=['mobile.cta.click','desktop.nav.keyboard'];
const snaps = JSON.parse(readFileSync(new URL('./measure/Claude-snapshots.json', import.meta.url),'utf8'));
// 렌더링 스냅샷(measure/Claude-snapshots.mjs 결과)을 코드 기반 범주값에 합친다. USE_RENDER=0 이면 이전 방식(정적 추출만)
const USE_RENDER = process.env.USE_RENDER !== '0';
// __tests: measure/Claude-behavior.mjs가 브라우저에서 실제 측정한 모바일 클릭·PC 키보드 결과(USE_TESTS=0이면 미측정=빈 값)
const USE_TESTS = process.env.USE_TESTS !== '0';
const snap=(base:string,c:string, r?:Record<string,any>)=>{ const {__tests, ...rest}=(r||{}) as any; return {style:{...extractStyle(c), ...(USE_RENDER ? rest : {})},logicDigest:sourceDigest(base,c),tests:USE_TESTS ? (__tests||{}) : {}} as any; };
for (const name of Object.keys(profiles)) {
  const p = profiles[name];
  const before = readFileSync(new URL(`./measure/verify-Claude/${name}-restored.html`, import.meta.url),'utf8');
  const t0=Date.now();
  const ex = extractBrandStyle(before, p);
  const ms=Date.now()-t0;
  const variants: Record<string,string> = {
    same: before,
    copyFit: before + copyFit(name),
    aiGeneric: before + `<style>body{font-family:Inter,sans-serif !important;background:linear-gradient(135deg,#6366f1,#8b5cf6) !important} h1{font-family:Inter,sans-serif !important;font-size:72px !important} .x{border-radius:24px}</style>`,
    aiConverge: before + `<style>*{font-family:Inter,sans-serif !important} h1,h2,h1+p,header p{text-align:center !important} section,header,footer{padding-top:96px !important;padding-bottom:96px !important} a,button,input,img,[class*=card],[class*=Card]{border-radius:16px !important} body{background-image:linear-gradient(135deg,#6366f1,#8b5cf6) !important} section,header,main>*{background-image:linear-gradient(135deg,#6366f1,#8b5cf6) !important}</style>`,
    spacingReal: before + `<style>p{margin-bottom:1.25em !important} section,header,footer{padding-top:calc(var(--_x,0px) + 16px) !important;padding-bottom:16px !important} section+section,main>*+*{margin-top:24px !important}</style>`,
  };
  const changed = before.replace(/href="/i,'href="#changed-');
  assert.notEqual(sourceDigest(before,changed),sourceDigest(before,before));
  assert.notEqual(sourceDigest(before,before+'<style></style><script>1</script><style></style>'),sourceDigest(before,before));
  console.log(`\n## ${name} (${(before.length/1e6).toFixed(1)}MB, 추출 ${ms}ms) 추출키: ${Object.keys(ex).join(',')}`);
  console.log(' 프로필 font:', p.tokens.fonts[0].v, '| 추출 font:', ex['font.primary'], '| h1', ex['h1.size'], 'vs', p.tokens.scale.h1.size);
  for (const [k,v] of Object.entries(variants)) {
    assert.equal(sourceDigest(before,v),sourceDigest(before,before));
    const r:any = guardAll({before, after:v, brand:{name,signature:[],allowed:[],forbidden:[]} as any,
      policy:{brand:{},axes:['font','layout','radius','density','surface'],checks:CH,templates:TEMPLATES} as any,
      beforeSnapshot:snap(before,before, snaps[name][k]?.layout ? snaps[name].same : undefined), afterSnapshot:snap(before,v, snaps[name][k]), brandProfile:p, effects:effectsFor(name,k)} as any);
    const sim=(r.policy?.similarities||[]).map((x:any)=>`${x.id} ${x.prior}->${x.current}${x.lost.length?' lost:'+x.lost.join('/'):''}`).join(' | ');
    console.log(' ',k.padEnd(12), r.verdict ?? r.decision, 'B:'+JSON.stringify(r.blocks.slice(0,6))+' R:'+JSON.stringify(r.reviews.slice(0,8)),'\n      sim:',sim);
  }
}
