import fs from 'fs';
const dir = new URL('./Claude-bootstrap-profiles/', import.meta.url);
const files = fs.readdirSync(dir).filter(f=>f.endsWith('.json')&&!f.startsWith('Claude-compare'));
const top=(a,n=3)=>(a||[]).slice(0,n).map(x=>x.v+'×'+x.n).join(', ');
const out=[];
for (const f of files){
  const p=JSON.parse(fs.readFileSync(new URL(f,dir),'utf8')); const t=p.tokens;
  out.push({file:f,fonts:top(t.fonts,2),text:top(t.text,2),bg:top(t.bg,3),radii:top(t.radii,3),h1:t.scale?.h1?`${t.scale.h1.size}/${t.scale.h1.weight}`:'-'});
}
console.table(out);
fs.writeFileSync(new URL('./Claude-token-compare.json',import.meta.url),JSON.stringify(out,null,1));
